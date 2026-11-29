import { reviewDocumentDateSchema, withReviewDocumentDate } from "./review-document-date";
import { activeReviewRubric, parseScoredReview, reviewRatings } from "./review-rubric";
import { reviewPrompt } from "./review-prompt";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Context = { supabase: SupabaseClient<Database>; userId: string };
async function authorize({ supabase, userId }: Context) {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .in("role", ["admin", "editor"]);
  if (error || !data?.length) throw new Error("Konfigurasi AI memerlukan akses admin atau editor.");
}
const connection = z.object({
  id: z.string().uuid().optional(),
  base: z.string().trim().url().max(512),
  key: z.string().trim().max(4096),
});
async function resolve(context: Context, input: z.infer<typeof connection>) {
  await authorize(context);
  const api = await import("./ai-provider.server");
  const base = api.providerBase(input.base);
  let key = input.key;
  let saved: { base_url: string; selected_model: string; status: string } | null = null;
  if (input.id) {
    const { data, error } = await context.supabase
      .from("ai_providers")
      .select("base_url,selected_model,status")
      .eq("id", input.id)
      .single();
    if (error || !data) throw new Error("Penyedia tidak ditemukan.");
    saved = data;
    if (!key && data.base_url.replace(/\/+$/, "") === base) key = await api.readKey(input.id, base);
  }
  return { api, base, key, saved };
}
export const detectModels = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(connection)
  .handler(async ({ context, data }) => {
    const { api, base, key } = await resolve(context, data);
    return api.modelList(base, key);
  });

export const saveProvider = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    connection.extend({
      name: z.string().trim().min(1).max(160),
      model: z.string().min(1).max(256),
      status: z.enum(["Active", "Inactive"]),
    }),
  )
  .handler(async ({ context, data }) => {
    const { api, base, key, saved } = await resolve(context, data);
    const sameConnection = saved && saved.base_url.replace(/\/+$/, "") === base &&
      saved.selected_model === data.model && !data.key;
    const activating = saved?.status !== "Active" && data.status === "Active";
    if ((!sameConnection || activating) && !(await api.modelList(base, key)).includes(data.model))
      throw new Error("Model yang dipilih sudah tidak tersedia.");
    const id = data.id ?? crypto.randomUUID();
    if (data.key) await api.writeKey(id, base, key);
    const row = {
      name: data.name,
      base_url: base,
      selected_model: data.model,
      status: data.status,
    };
    const result = data.id
      ? await context.supabase.from("ai_providers").update(row).eq("id", id).select("id").single()
      : await context.supabase
          .from("ai_providers")
          .insert({ ...row, id })
          .select("id")
          .single();
    if (result.error) {
      if (!data.id && data.key) await api.removeKey(id);
      throw new Error("Konfigurasi penyedia belum tersimpan.");
    }
    return { id };
  });

export const draftFromProvider = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      articleId: z.string().min(1),
      language: z.enum(["id", "en"]),
      depth: z.enum(["light", "moderate", "deep"]),
      providerId: z.string().uuid(),
      reviewerRole: z.enum(["reviewer_1", "reviewer_2"]),
      reviewerName: z.string().trim(),
      reviewDate: reviewDocumentDateSchema.optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    await authorize(context);
    const api = await import("./ai-provider.server");
    const { data: provider } = await context.supabase
      .from("ai_providers")
      .select("id,base_url,selected_model")
      .eq("id", data.providerId)
      .eq("status", "Active")
      .single();
    const { data: article } = await context.supabase
      .from("articles")
      .select("title,abstract,journal_id")
      .eq("id", data.articleId)
      .single();
    if (!provider || !article?.abstract?.trim())
      throw new Error("Pilih penyedia aktif dan artikel yang memiliki abstrak.");
    const { data: templates, error: templateError } = await context.supabase
      .from("templates")
      .select("id,type,name,active,fields,journal_id,created_at")
      .eq("type", "review")
      .eq("active", true);
    if (templateError) throw new Error("Template review aktif tidak dapat dibaca.");
    const { questions } = activeReviewRubric(templates ?? [], article.journal_id);
    const base = api.providerBase(provider.base_url);
    const key = await api.readKey(provider.id, base);
    const result = await api.providerRequest(base, key, "chat/completions", {
      model: provider.selected_model,
      messages: [
        {
          role: "system",
          content: [
            reviewPrompt(data.language, data.depth),
            "Balas hanya dengan objek JSON yang mempunyai kunci summary dan items.",
            'Format: {"summary":"ringkasan","items":[{"number":1,"rating":"Baik","note":"alasan"}]}.',
            "Isi satu item untuk setiap nomor pertanyaan. Gunakan tepat satu label berikut: " +
              reviewRatings.join(", ") +
              ".",
            "Jika abstrak tidak memberikan bukti yang cukup, pilih Cukup dan jelaskan informasi apa yang belum tersedia. Jangan mengklaim telah menjalankan Turnitin atau meninjau naskah lengkap.",
            "Pertahankan label rating dalam bahasa Indonesia. Gunakan bahasa yang diminta untuk ringkasan dan keterangan.",
          ].join("\n"),
        },
        {
          role: "user",
          content: JSON.stringify({
            title: article.title,
            abstract: article.abstract,
            questions: questions.map((question, index) => ({ number: index + 1, question })),
          }),
        },
      ],
    }, "review");
    const parsed = z
      .object({
        choices: z
          .array(z.object({ message: z.object({ content: z.string().trim().min(1) }) }))
          .min(1),
      })
      .safeParse(result);
    if (!parsed.success)
      throw new Error("Model tidak mengembalikan teks review. Pilih model chat.");
    const usage = z
      .object({
        prompt_tokens: z.number().int().nonnegative(),
        completion_tokens: z.number().int().nonnegative(),
        total_tokens: z.number().int().nonnegative(),
      })
      .safeParse(result.usage);
    let usageNotice = "";
    if (usage.success) {
      const { error } = await context.supabase.from("ai_usage_logs").insert({
        ...usage.data,
        model_name: provider.selected_model,
        feature_used: "Review judul dan abstrak",
      });
      if (error) usageNotice = "Catatan token gagal disimpan.";
    } else {
      usageNotice = "Penyedia tidak melaporkan jumlah token.";
    }
    const review = parseScoredReview(parsed.data.choices[0]!.message.content, questions);
    const { error: saveError } = await context.supabase.from("reviews").insert({
      article_id: data.articleId,
      reviewer_type: data.reviewerRole,
      reviewer_name: data.reviewerName || null,
      depth: data.depth,
      language: data.language,
      status: "Draft",
      items: data.reviewDate ? withReviewDocumentDate(review.items, data.reviewDate) : review.items,
      strengths: [],
      weaknesses: [],
      general_comments: review.feedback,
      final_recommendation: "Pending reviewer assessment",
    });
    if (saveError)
      throw new Error("Penilaian AI lengkap, tetapi draf review tidak dapat disimpan.");
    return { itemCount: review.items.length, usageNotice };
  });

export const deleteProvider = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    await authorize(context);
    const { data: row } = await context.supabase
      .from("ai_providers")
      .select("base_url,selected_model,status")
      .eq("id", data.id)
      .single();
    if (!row) throw new Error("Penyedia tidak ditemukan.");
    const api = await import("./ai-provider.server");
    await api.removeKey(data.id);
    const { error } = await context.supabase.from("ai_providers").delete().eq("id", data.id);
    if (error) throw new Error("Penyedia belum dapat dihapus.");
    return { ok: true };
  });

export const testProviderModel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(connection.extend({ model: z.string().min(1).max(256) }))
  .handler(async ({ context, data }) => {
    const { api, base, key } = await resolve(context, data);
    const response = await api.providerRequest(base, key, "chat/completions", {
      model: data.model,
      messages: [{ role: "user", content: "Reply with OK." }],
    });
    if (
      !z
        .object({
          choices: z
            .array(z.object({ message: z.object({ content: z.string().trim().min(1) }) }))
            .min(1),
        })
        .safeParse(response).success
    )
      throw new Error("Model belum mengembalikan balasan teks yang valid.");
    return { ok: true };
  });
