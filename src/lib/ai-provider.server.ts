import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const knownBases = [
  "https://api.openai.com/v1",
  "https://api.deepseek.com",
  "https://api.deepseek.com/v1",
  "https://openrouter.ai/api/v1",
  "https://api.groq.com/openai/v1",
  "https://generativelanguage.googleapis.com/v1beta/openai",
  "https://partner.api-github.com/v1",
  "https://router.classai.id/v1",
];

const knownAliases = new Map([
  ["https://api.openai.com", "https://api.openai.com/v1"],
  ["https://openrouter.ai", "https://openrouter.ai/api/v1"],
  ["https://api.groq.com", "https://api.groq.com/openai/v1"],
  [
    "https://generativelanguage.googleapis.com",
    "https://generativelanguage.googleapis.com/v1beta/openai",
  ],
  [
    "https://generativelanguage.googleapis.com/v1beta",
    "https://generativelanguage.googleapis.com/v1beta/openai",
  ],
]);

function cleanBase(raw: string) {
  const base = raw.trim().replace(/\/+$/, "");
  const url = URL.parse(base);
  if (!url || !/^https:\/\//i.test(base) || /[?#\\]/.test(base) || url.username || url.password) {
    return;
  }
  return base;
}

export function providerBase(raw: string, extras = process.env["AI_PROVIDER_BASE_URLS"] ?? "") {
  const base = cleanBase(raw);
  if (!base) throw new Error("Masukkan Base URL API HTTPS tanpa kueri, fragmen, atau kredensial.");

  const allowed = new Set([...knownBases, ...extras.split(",").map(cleanBase)]);
  const endpointBase = base.replace(/\/(?:models|chat\/completions)$/, "");
  const resolved = knownAliases.get(endpointBase) ?? endpointBase;
  if (allowed.has(base)) return base;
  if (allowed.has(resolved)) return resolved;

  throw new Error(
    "Base URL belum diizinkan. Tambahkan " +
      resolved +
      " ke AI_PROVIDER_BASE_URLS di Secrets server, lalu terapkan ulang konfigurasi.",
  );
}

const bucket = "journal-provider-secrets";
const storage = () => supabaseAdmin.storage.from(bucket);
async function encryptionKey() {
  const encoded = process.env["AI_PROVIDER_ENCRYPTION_KEY"];
  let bytes: Uint8Array<ArrayBuffer> | undefined;
  try {
    const decoded = Uint8Array.from(atob(encoded ?? ""), (c) => c.charCodeAt(0));
    if (decoded.length === 32) bytes = decoded;
  } catch {
    bytes = undefined;
  }
  // Generated project secrets are long random text rather than Base64; derive a 32-byte key from them.
  if (!bytes && encoded && encoded.length >= 32)
    bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(encoded)));
  if (!bytes) {
    throw new Error(
      "Siapkan AI_PROVIDER_ENCRYPTION_KEY di Secrets server.",
    );
  }
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function secretPath(id: string, base: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(base));
  return (
    id + "/" + Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")
  );
}
export async function readKey(id: string, base: string) {
  const path = await secretPath(id, base);
  const { data, error } = await storage().download(id);
  if (error || !data) {
    if (/not found|does not exist/i.test(error?.message ?? "")) return "";
    throw new Error(
      "Kunci tersimpan belum dapat dibaca. Masukkan kunci atau periksa penyimpanan server.",
    );
  }
  const record = z
    .object({ scope: z.string(), payload: z.string() })
    .parse(JSON.parse(await data.text()));
  if (record.scope !== path) return "";
  const bytes = Uint8Array.from(atob(record.payload), (c) => c.charCodeAt(0));
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.slice(0, 12), additionalData: new TextEncoder().encode(path) },
    await encryptionKey(),
    bytes.slice(12),
  );
  return new TextDecoder().decode(plain);
}
export async function writeKey(id: string, base: string, key: string) {
  const path = await secretPath(id, base);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(path) },
    await encryptionKey(),
    new TextEncoder().encode(key),
  );
  const bytes = new Uint8Array(12 + cipher.byteLength);
  bytes.set(iv);
  bytes.set(new Uint8Array(cipher), 12);
  let info = await supabaseAdmin.storage.getBucket(bucket);
  if (!info.data) {
    await supabaseAdmin.storage.createBucket(bucket, { public: false });
    info = await supabaseAdmin.storage.getBucket(bucket);
  }
  if (!info.data || info.data.public)
    throw new Error("Bucket privat untuk API key belum tersedia.");
  if (
    (
      await storage().upload(
        id,
        JSON.stringify({ scope: path, payload: btoa(String.fromCharCode(...bytes)) }),
        { upsert: true, contentType: "application/json" },
      )
    ).error
  )
    throw new Error("API key tidak dapat disimpan.");
}
export async function removeKey(id: string) {
  const { error } = await storage().remove([id]);
  if (error && !/not found|does not exist/i.test(error.message))
    throw new Error("Kunci lama belum dapat dihapus.");
}

export async function providerRequest(
  base: string,
  key: string,
  route: "models" | "chat/completions",
  body?: object,
  purpose?: "review",
) {
  const url = providerBase(base);
  const requestKey = key;
  if (!requestKey) throw new Error("API key belum diisi. Masukkan API key penyedia terlebih dahulu.");

  const timeoutMs = purpose === "review" ? 180_000 : body ? 60_000 : 12_000;
  const signal = AbortSignal.timeout(timeoutMs);
  const transportError = () => signal.aborted
    ? new Error(`Waktu tunggu aplikasi habis setelah ${timeoutMs / 1000} detik saat menunggu respons penyedia.`)
    : new Error("Server aplikasi gagal terhubung ke penyedia AI. Periksa Base URL dan koneksi penyedia.");
  const response = await fetch(url + "/" + route, {
    method: body ? "POST" : "GET",
    headers: {
      ...(requestKey ? { Authorization: "Bearer " + requestKey } : {}),
      "Content-Type": "application/json",
    },
    redirect: "error",
    cache: "no-store",
    signal,
    ...(body ? { body: JSON.stringify(body) } : {}),
  }).catch(() => {
    throw transportError();
  });
  if (!response.ok) {
    if ([408, 504, 524].includes(response.status))
      throw new Error(`Penyedia atau gateway menghentikan permintaan karena batas waktunya (HTTP ${response.status}).`);
    const reason = await providerReason(response, requestKey);
    const detail = reason ? " Pesan penyedia: " + reason : "";
    if ([401, 403].includes(response.status))
      throw new Error("Penyedia menolak akses (HTTP " + response.status + ")." + detail);
    if (response.status === 400 && /api key/i.test(reason))
      throw new Error("API key tidak valid untuk penyedia ini." + detail);
    throw new Error(
      "Permintaan ke penyedia gagal (HTTP " +
        response.status +
        "). Periksa Base URL, kuota, atau model." +
        detail,
    );
  }
  return response.json().catch((error: unknown) => {
    if (signal.aborted || error instanceof TypeError) throw transportError();
    throw new Error("Penyedia mengembalikan respons yang tidak valid.");
  });
}
async function providerReason(response: Response, key: string) {
  const text = await response.text().catch(() => "");
  let message = text;
  try {
    const parsed = JSON.parse(text);
    const root = Array.isArray(parsed) ? parsed[0] : parsed;
    message = root?.error?.message ?? root?.message ?? text;
  } catch {}
  return String(message).split(key).join("***").replace(/\s+/g, " ").trim().slice(0, 240);
}
export async function modelList(base: string, key: string) {
  const result = z
    .object({
      data: z.array(
        z.object({ id: z.string().min(1), supported_surfaces: z.unknown().optional() }),
      ),
    })
    .safeParse(await providerRequest(base, key, "models"));
  if (!result.success || !result.data.data.length)
    throw new Error("Endpoint /models belum memberikan daftar model kompatibel OpenAI.");
  const models = result.data.data;
  return [...new Set(models.map((model) => model.id))].sort();
}
