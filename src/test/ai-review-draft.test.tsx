import { render, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { PeerReviewExportForm } from "@/components/PeerReviewExportForm";
import { draftFromProvider } from "@/lib/ai-provider.functions";
import { reviewDocumentDate } from "@/lib/review-document-date";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  providerRequest: vi.fn(),
  insertReview: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    middleware: () => ({
      inputValidator: (validator: { parse: (data: unknown) => unknown }) => ({
        handler:
          (handler: (input: unknown) => unknown) =>
          ({ data }: { data: unknown }) =>
            handler({
              data: validator.parse(data),
              context: { supabase: { from: mocks.from }, userId: "editor-test" },
            }),
      }),
    }),
  }),
}));

vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/ai-provider.server", () => ({
  providerBase: (base: string) => base,
  readKey: async () => "",
  providerRequest: mocks.providerRequest,
}));

const providerId = "713eedb8-06e2-4a51-8203-5ab188094267";
const questions = ["Apakah tujuan penelitian jelas?", "Apakah metode dijelaskan?"];
const request = {
  data: {
    articleId: "ART-01",
    providerId,
    depth: "moderate",
    language: "id",
    reviewerRole: "reviewer_2",
    reviewerName: "Reviewer Uji",
    reviewDate: "2026-11-24",
  },
} as const;

beforeEach(() => {
  vi.clearAllMocks();
  const query = (data: unknown) => {
    const chain = {
      select: () => chain,
      eq: () => chain,
      in: async () => ({ data }),
      single: async () => ({ data }),
      then: (resolve: (result: { data: unknown }) => void) => resolve({ data }),
    };
    return chain;
  };
  mocks.insertReview.mockResolvedValue({ error: null });
  mocks.from.mockImplementation((table: string) => {
    if (table === "user_roles") return query([{ role: "editor" }]);
    if (table === "ai_providers")
      return query({
        id: providerId,
        base_url: "https://api.example.test/v1",
        selected_model: "review-model",
      });
    if (table === "articles")
      return query({
        title: "Judul uji",
        abstract: "Tujuan tersedia. Metode tidak dijelaskan.",
        journal_id: "journal-1",
      });
    if (table === "templates")
      return query([
        {
          id: "active-rubric",
          name: "Template jurnal aktif",
          type: "review",
          active: true,
          journal_id: "journal-1",
          created_at: "2026-01-01",
          fields: { manualDocument: { questions } },
        },
      ]);
    if (table === "reviews") return { insert: mocks.insertReview };
    throw new Error(`Tabel tidak terduga: ${table}`);
  });
});

it("mengirim pertanyaan template aktif dan menyimpan hasil yang tampil pada ekspor", async () => {
  mocks.providerRequest.mockResolvedValueOnce({
    choices: [
      {
        message: {
          content: JSON.stringify({
            summary: "Ringkasan review",
            items: [
              { number: 2, rating: "Cukup", note: "Metode belum dijelaskan di abstrak." },
              { number: 1, rating: "Sangat Baik", note: "Tujuan dinyatakan dengan jelas." },
            ],
          }),
        },
      },
    ],
  });

  const result = await draftFromProvider(request);
  expect(result.itemCount).toBe(2);
  expect(mocks.providerRequest.mock.calls[0]?.[4]).toBe("review");
  const payload = mocks.providerRequest.mock.calls[0]?.[3];
  expect(JSON.parse(payload.messages[1].content).questions).toEqual(
    questions.map((question, index) => ({ number: index + 1, question })),
  );
  expect(mocks.insertReview).toHaveBeenCalledOnce();
  const saved = mocks.insertReview.mock.calls[0]?.[0];
  expect(saved).toMatchObject({
    reviewer_type: "reviewer_2",
    status: "Draft",
    article_id: "ART-01",
  });
  const { getAllByRole, getByText } = render(
    <PeerReviewExportForm
      title="Judul uji"
      date={reviewDocumentDate(saved.items, "2026-11-28T12:00:00Z")}
      eIssn=""
      items={saved.items}
      comments={saved.general_comments}
      recommendation={saved.final_recommendation}
    />,
  );
  expect(getByText(/2026-11-24/)).toBeInTheDocument();
  expect(saved.items.reviewDate).toBe("2026-11-24");
  const rows = getAllByRole("row");
  expect(within(rows[3]!).getByText("Tujuan dinyatakan dengan jelas.")).toBeInTheDocument();
  expect(within(rows[3]!).getAllByText("√")).toHaveLength(1);
  expect(within(rows[4]!).getByText("Metode belum dijelaskan di abstrak.")).toBeInTheDocument();
  expect(within(rows[4]!).getAllByText("√")).toHaveLength(1);
});

it("menolak jawaban dengan keterangan kosong tanpa menyimpan draf", async () => {
  mocks.providerRequest.mockResolvedValueOnce({
    choices: [
      {
        message: {
          content: JSON.stringify({
            summary: "Ringkasan review",
            items: [
              { number: 1, rating: "Baik", note: " " },
              { number: 2, rating: "Cukup", note: "Data terbatas." },
            ],
          }),
        },
      },
    ],
  });
  await expect(draftFromProvider(request)).rejects.toThrow("satu nilai dan keterangan");
  expect(mocks.insertReview).not.toHaveBeenCalled();
});
