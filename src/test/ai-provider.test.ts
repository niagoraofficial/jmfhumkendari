// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  modelList,
  providerBase,
  providerRequest,
  readKey,
  writeKey,
} from "@/lib/ai-provider.server";

const objects = vi.hoisted(() => new Map<string, string>());
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    storage: {
      getBucket: async () => ({ data: { public: false } }),
      from: () => ({
        upload: async (id: string, data: string) => {
          objects.set(id, data);
          return {};
        },
        download: async (id: string) => ({ data: new Blob([objects.get(id) ?? ""]) }),
      }),
    },
  },
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  objects.clear();
});
describe("Konfigurasi AI", () => {
  it("memberi review 180 detik dan mengenali timeout saat membaca isi respons", async () => {
    const controller = new AbortController();
    const deadline = vi.spyOn(AbortSignal, "timeout").mockReturnValue(controller.signal);
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      json: async () => {
        controller.abort();
        throw controller.signal.reason;
      },
    })));
    try {
      await expect(providerRequest("https://api.openai.com/v1", "key", "chat/completions", {}, "review"))
        .rejects.toThrow("180 detik");
      expect(deadline).toHaveBeenCalledWith(180_000);
    } finally {
      deadline.mockRestore();
    }
  });
  it("membedakan timeout gateway dari gangguan koneksi server", async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 504 }))
      .mockRejectedValueOnce(new TypeError("fetch failed"));
    vi.stubGlobal("fetch", request);
    const review = () => providerRequest("https://api.openai.com/v1", "key", "chat/completions", {}, "review");
    await expect(review()).rejects.toThrow("HTTP 504");
    await expect(review()).rejects.toThrow("gagal terhubung");
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("mengambil dan mengurutkan model dari penyedia", async () => {
    const request = vi
      .fn()
      .mockResolvedValue(Response.json({ data: [{ id: "z" }, { id: "a" }, { id: "z" }] }));
    vi.stubGlobal("fetch", request);
    expect(await modelList(" https://api.openai.com/v1/models/ ", "test-only")).toEqual(["a", "z"]);
    expect(request).toHaveBeenCalledWith(
      "https://api.openai.com/v1/models",
      expect.objectContaining({
        redirect: "error",
        headers: expect.objectContaining({ Authorization: "Bearer test-only" }),
      }),
    );
  });
  it("mengambil daftar model penyedia mitra tanpa konfigurasi Base URL di server", async () => {
    vi.stubEnv("AI_PROVIDER_BASE_URLS", "");
    const request = vi.fn().mockResolvedValue(Response.json({ data: [{ id: "partner-model" }] }));
    vi.stubGlobal("fetch", request);

    expect(await modelList("https://partner.api-github.com/v1", "partner-key")).toEqual([
      "partner-model",
    ]);
    expect(request).toHaveBeenCalledWith(
      "https://partner.api-github.com/v1/models",
      expect.objectContaining({
        redirect: "error",
        headers: expect.objectContaining({ Authorization: "Bearer partner-key" }),
      }),
    );
  });
  it("menghapus garis miring terakhir pada Base URL ClassAI", () => {
    vi.stubEnv("AI_PROVIDER_BASE_URLS", "");
    expect(providerBase("https://router.classai.id/v1/")).toBe("https://router.classai.id/v1");
  });
  it("tidak lagi menerima alamat Lovable AI pada pengaturan AI", () => {
    vi.stubEnv("AI_PROVIDER_BASE_URLS", "");
    expect(() => providerBase("https://ai.gateway.lovable.dev/v1")).toThrow("belum diizinkan");
  });
  it("menolak URL tak dikenal sebelum mengirim kunci", async () => {
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    await expect(
      providerRequest("https://example.org/v1", "test-only", "models"),
    ).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
    expect(providerBase("https://generativelanguage.googleapis.com/v1beta/")).toMatch(/openai$/);
  });
  it("menerima alamat bawaan dan endpoint dari Base URL khusus yang diizinkan", () => {
    expect(providerBase("https://openrouter.ai/")).toBe("https://openrouter.ai/api/v1");
    expect(
      providerBase("https://example.org/api/v1/chat/completions", " https://example.org/api/v1/ "),
    ).toBe("https://example.org/api/v1");
    expect(() =>
      providerBase("https://example.org/api/v2/models", "https://example.org/api/v1"),
    ).toThrow("https://example.org/api/v2");
    expect(() => providerBase("https://api.openai.com/v1?")).toThrow("tanpa kueri");
  });
  it("merahasiakan isi pesan kesalahan penyedia", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("secret-test", { status: 401 })));
    await expect(modelList("https://api.openai.com/v1", "test-only")).rejects.toThrow(
      "Penyedia menolak akses",
    );
  });
  it("mengenkripsi kunci dan mengikatnya ke alamat penyedia", async () => {
    vi.stubEnv("AI_PROVIDER_ENCRYPTION_KEY", btoa("x".repeat(32)));
    await writeKey("id", "https://api.openai.com/v1", "sample-secret");
    expect(objects.get("id")).not.toContain("sample-secret");
    expect(await readKey("id", "https://api.openai.com/v1")).toBe("sample-secret");
    expect(await readKey("id", "https://api.deepseek.com")).toBe("");
  });
});
