import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const roleSchema = z.enum(["admin", "editor", "reviewer", "finance"]);

async function requireAdmin(context: { supabase: any; userId: string }) {
  const { data, error } = await context.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", context.userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) {
    console.error("[Team management] Administrator role lookup failed:", error);
    throw new Error("Pemeriksaan hak Administrator gagal. Periksa akses tabel user_roles dan kebijakan RLS.");
  }
  if (!data) throw new Error("Akun Anda belum memiliki peran Administrator (admin). Hubungi administrator utama untuk mengaktifkannya.");
}

export const getTeamMembers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [profiles, roles] = await Promise.all([
      supabaseAdmin.from("profiles").select("user_id,full_name,email,affiliation,avatar_url,created_at").order("full_name"),
      supabaseAdmin.from("user_roles").select("user_id,role"),
    ]);
    if (profiles.error) {
      console.error("[Team management] Profiles query failed:", profiles.error);
      throw new Error("Data profil pengguna gagal dibaca. Periksa tabel profiles dan konfigurasi Supabase server.");
    }
    if (roles.error) {
      console.error("[Team management] User roles query failed:", roles.error);
      throw new Error("Data peran pengguna gagal dibaca. Periksa tabel user_roles dan konfigurasi Supabase server.");
    }
    const roleMap = new Map<string, string[]>();
    for (const row of roles.data ?? []) {
      roleMap.set(row.user_id, [...(roleMap.get(row.user_id) ?? []), row.role]);
    }
    return (profiles.data ?? []).map((profile) => ({
      ...profile,
      roles: roleMap.get(profile.user_id) ?? [],
    }));
  });

export const setTeamMemberRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    userId: z.string().uuid(),
    role: roleSchema,
    enabled: z.boolean(),
  }))
  .handler(async ({ context, data }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.role === "admin" && !data.enabled) {
      const { count, error } = await supabaseAdmin
        .from("user_roles").select("id", { count: "exact", head: true }).eq("role", "admin");
      if (error || (count ?? 0) <= 1) throw new Error("Administrator terakhir tidak dapat dihapus.");
    }
    if (data.enabled) {
      if (data.role === "reviewer") {
        const { data: profile, error: profileError } = await supabaseAdmin
          .from("profiles").select("full_name,email,affiliation").eq("user_id", data.userId).maybeSingle();
        if (profileError || !profile) throw new Error("Profil pengguna tidak ditemukan.");
        const { data: existingReviewer, error: reviewerLookupError } = await supabaseAdmin
          .from("reviewers").select("id").eq("email", profile.email).maybeSingle();
        if (reviewerLookupError) throw new Error("Data reviewer tidak dapat diperiksa.");
        const reviewerPayload = {
          name: profile.full_name,
          email: profile.email,
          affiliation: profile.affiliation,
          active: true,
        };
        const reviewerResult = existingReviewer
          ? await supabaseAdmin.from("reviewers").update(reviewerPayload).eq("id", existingReviewer.id)
          : await supabaseAdmin.from("reviewers").insert(reviewerPayload);
        if (reviewerResult.error) throw new Error("Profil reviewer tidak dapat disinkronkan.");
      }
      const { error } = await supabaseAdmin.from("user_roles").upsert(
        { user_id: data.userId, role: data.role },
        { onConflict: "user_id,role", ignoreDuplicates: true },
      );
      if (error) throw new Error("Peran pengguna tidak dapat ditambahkan.");
    } else {
      const { error } = await supabaseAdmin.from("user_roles")
        .delete().eq("user_id", data.userId).eq("role", data.role);
      if (error) throw new Error("Peran pengguna tidak dapat dihapus.");
    }
    return { ok: true };
  });



const personnelRoleSchema = z.enum(["reviewer", "editor", "finance", "auditor"]);
const personnelSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string().trim().min(2).max(160),
  role: personnelRoleSchema,
  title: z.string().trim().max(160).optional(),
});
type Personnel = z.infer<typeof personnelSchema> & { source?: "team_personnel" | "reviewers"; email?: string | null; affiliation?: string | null };
const PERSONNEL_SETTING_KEY = "team_personnel";

async function readPersonnel(supabaseAdmin: any): Promise<Personnel[]> {
  const { data, error } = await supabaseAdmin
    .from("system_settings")
    .select("value")
    .eq("key", PERSONNEL_SETTING_KEY)
    .maybeSingle();
  if (error) {
    console.error("[Team management] Personnel lookup failed:", error);
    throw new Error("Daftar personel gagal dimuat.");
  }
  if (!Array.isArray(data?.value)) return [];
  return data.value.flatMap((item: unknown) => {
    const parsed = personnelSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

async function writePersonnel(supabaseAdmin: any, personnel: Personnel[]) {
  const { error } = await supabaseAdmin.from("system_settings").upsert({
    key: PERSONNEL_SETTING_KEY,
    value: personnel,
    updated_at: new Date().toISOString(),
  }, { onConflict: "key" });
  if (error) {
    console.error("[Team management] Personnel save failed:", error);
    throw new Error("Data personel gagal disimpan.");
  }
}

export const getPersonnel = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [manualPersonnel, reviewerResult] = await Promise.all([
      readPersonnel(supabaseAdmin),
      supabaseAdmin.from("reviewers").select("id,name,title,email,affiliation,active").eq("active", true).order("name"),
    ]);
    if (reviewerResult.error) {
      console.error("[Team management] Reviewer personnel lookup failed:", reviewerResult.error);
      throw new Error("Daftar personel Reviewer gagal dimuat.");
    }
    const reviewerPersonnel = (reviewerResult.data ?? []).map((reviewer: any) => ({
      id: reviewer.id,
      fullName: reviewer.name,
      title: reviewer.title ?? "",
      role: "reviewer" as const,
      source: "reviewers" as const,
      email: reviewer.email ?? null,
      affiliation: reviewer.affiliation ?? null,
    }));
    const manualReviewerKeys = new Set(manualPersonnel
      .filter((person) => person.role === "reviewer")
      .map((person) => person.fullName.trim().toLocaleLowerCase("id")));
    const uniqueReviewerPersonnel = reviewerPersonnel.filter((person) =>
      !manualReviewerKeys.has(person.fullName.trim().toLocaleLowerCase("id"))
    );
    return [
      ...manualPersonnel.map((person) => ({ ...person, source: "team_personnel" as const })),
      ...uniqueReviewerPersonnel,
    ];
  });

export const addPersonnel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    fullName: z.string().trim().min(2, "Nama lengkap minimal 2 karakter.").max(160),
    role: personnelRoleSchema,
  }))
  .handler(async ({ context, data }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.role === "reviewer") {
      const fullName = data.fullName.trim().replace(/\\s+/g, " ");
      const { data: existing } = await supabaseAdmin.from("reviewers").select("id").ilike("name", fullName).maybeSingle();
      const id = existing?.id ?? crypto.randomUUID();
      const { error } = existing
        ? await supabaseAdmin.from("reviewers").update({ active: true }).eq("id", id)
        : await supabaseAdmin.from("reviewers").insert({ id, name: fullName, email: "", active: true });
      if (error) throw new Error("Reviewer gagal disimpan.");
      return { id, fullName, role: "reviewer" as const };
    }
    const personnel = await readPersonnel(supabaseAdmin);
    const normalizedName = data.fullName.trim().replace(/\\s+/g, " ").toLocaleLowerCase("id");
    if (personnel.some((item) =>
      item.role === data.role &&
      item.fullName.trim().replace(/\\s+/g, " ").toLocaleLowerCase("id") === normalizedName
    )) {
      throw new Error("Personel dengan nama dan peran tersebut sudah terdaftar.");
    }
    const created: Personnel = { id: crypto.randomUUID(), fullName: data.fullName.trim().replace(/\\s+/g, " "), role: data.role };
    await writePersonnel(supabaseAdmin, [...personnel, created]);
    return created;
  });

export const updatePersonnel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    id: z.string().uuid(),
    source: z.enum(["team_personnel", "reviewers"]).default("team_personnel"),
    fullName: z.string().trim().min(2, "Nama lengkap minimal 2 karakter.").max(160),
    role: personnelRoleSchema,
    title: z.string().trim().max(160).optional(),
  }))
  .handler(async ({ context, data }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const fullName = data.fullName.trim().replace(/\\s+/g, " ");
    if (data.source === "reviewers") {
      if (data.role !== "reviewer") throw new Error("Peran data Reviewer tidak dapat diubah dari sini.");
      const { error } = await supabaseAdmin.from("reviewers").update({ name: fullName, title: data.title?.trim() || null }).eq("id", data.id);
      if (error) throw new Error("Nama Reviewer gagal diperbarui.");
      return { ok: true };
    }
    const personnel = await readPersonnel(supabaseAdmin);
    const index = personnel.findIndex((item) => item.id === data.id);
    if (index < 0) throw new Error("Personel tidak ditemukan.");
    const duplicate = personnel.some((item, itemIndex) =>
      itemIndex !== index &&
      item.role === data.role &&
      item.fullName.trim().replace(/\\s+/g, " ").toLocaleLowerCase("id") === fullName.toLocaleLowerCase("id")
    );
    if (duplicate) throw new Error("Personel dengan nama dan peran tersebut sudah terdaftar.");
    const next = [...personnel];
    const existing = next[index];
    if (!existing) throw new Error("Personel tidak ditemukan.");
    if (data.role === "reviewer") {
      const { error } = await supabaseAdmin.from("reviewers").upsert({ id: existing.id, name: fullName, title: data.title?.trim() || existing.title || null, email: "", active: true });
      if (error) throw new Error("Reviewer gagal disimpan.");
      await writePersonnel(supabaseAdmin, next.filter((item) => item.id !== existing.id));
      return { ok: true };
    }
    next[index] = { ...existing, fullName, role: data.role, ...(data.title !== undefined ? { title: data.title.trim() } : {}) };
    await writePersonnel(supabaseAdmin, next);
    return { ok: true };
  });

export const deletePersonnel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), source: z.enum(["team_personnel", "reviewers"]).default("team_personnel") }))
  .handler(async ({ context, data }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.source === "reviewers") {
      const { error } = await supabaseAdmin.from("reviewers").update({ active: false }).eq("id", data.id);
      if (error) throw new Error("Personel Reviewer tidak dapat dinonaktifkan.");
      return { ok: true };
    }
    const personnel = await readPersonnel(supabaseAdmin);
    const next = personnel.filter((item) => item.id !== data.id);
    if (next.length === personnel.length) throw new Error("Personel tidak ditemukan.");
    await writePersonnel(supabaseAdmin, next);
    return { ok: true };
  });

export const setJournalSigner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    journalId: z.string().uuid(),
    role: z.enum(["editor", "finance"]),
    userId: z.string().uuid(),
  }))
  .handler(async ({ context, data }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: journal, error: journalError }, { data: memberRole, error: roleError }, { data: profile, error: profileError }] = await Promise.all([
      supabaseAdmin.from("journals").select("id").eq("id", data.journalId).maybeSingle(),
      supabaseAdmin.from("user_roles").select("user_id").eq("user_id", data.userId).eq("role", data.role).maybeSingle(),
      supabaseAdmin.from("profiles").select("full_name").eq("user_id", data.userId).maybeSingle(),
    ]);
    if (journalError || !journal) throw new Error("Jurnal tidak ditemukan.");
    if (roleError || !memberRole || profileError || !profile) throw new Error("Pengguna belum memiliki peran yang sesuai.");
    const update = data.role === "editor"
      ? await supabaseAdmin.from("journals").update({ manager_name: profile.full_name }).eq("id", data.journalId)
      : await supabaseAdmin.from("journals").update({ finance_name: profile.full_name }).eq("id", data.journalId);
    if (update.error) throw new Error("Penandatangan jurnal tidak dapat disimpan.");
    return { ok: true, signerName: profile.full_name };
  });
