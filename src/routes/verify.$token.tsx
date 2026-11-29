import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { BadgeCheck, FileQuestion, ShieldCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { verifyPublicDocument } from "@/lib/verification.functions";
import type { Json } from "@/integrations/supabase/types";
import { RouteError, RouteNotFound } from "@/components/RouteFeedback";

const publicVerification = (token: string) => queryOptions({
  queryKey: ["public-verification", token],
  queryFn: () => verifyPublicDocument({ data: { token } }),
});

const verificationFields: { label: string; key: string }[] = [
  { label: "Jenis dokumen", key: "documentType" },
  { label: "Nomor dokumen", key: "documentNumber" },
  { label: "Nama jurnal", key: "journalName" },
  { label: "Judul artikel", key: "articleTitle" },
  { label: "Penulis / tujuan", key: "authors" },
  { label: "Tanggal", key: "issueDate" },
  { label: "Penandatangan", key: "signatoryName" },
  { label: "Peran", key: "signatoryRole" },
  { label: "Status", key: "status" },
];

export const Route = createFileRoute("/verify/$token")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(publicVerification(params.token)),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Verifikasi dokumen | Legal Advice JM" },
      { name: "description", content: "Periksa status dokumen jurnal yang diterbitkan Legal Advice JM." },
      { property: "og:title", content: "Verifikasi dokumen | Legal Advice JM" },
      { property: "og:description", content: "Periksa status dokumen jurnal yang diterbitkan Legal Advice JM." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VerifyDocumentPage,
});

function displayValue(value: Json | undefined): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "Ya" : "Tidak";
  return "—";
}

function VerifyDocumentPage() {
  const result = useSuspenseQuery(publicVerification(Route.useParams().token)).data;
  const record = result && typeof result === "object" && !Array.isArray(result)
    ? result as Record<string, Json | undefined>
    : null;
  const valid = record !== null && !displayValue(record["status"]).toLocaleLowerCase().includes("revoked");

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <section className="w-full max-w-xl overflow-hidden rounded-md border bg-card">
        <div className="h-1.5 bg-primary" />
        <div className="p-6 sm:p-8">
          <div className="mb-6 flex items-start gap-3">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-md bg-secondary text-secondary-foreground">
              {record ? <ShieldCheck className="size-6" /> : <FileQuestion className="size-6" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Legal Advice JM</p>
              <h1 className="mt-1 text-xl font-bold">Verifikasi dokumen</h1>
              <p className="mt-1 text-sm text-muted-foreground">Pemeriksaan status dokumen jurnal</p>
            </div>
            {record && <Badge variant={valid ? "default" : "destructive"} className="shrink-0"><BadgeCheck className="mr-1 size-3.5" />{valid ? "VALID" : "DIBATALKAN"}</Badge>}
          </div>

          {record ? (
            <dl className="divide-y rounded-md border">
              {verificationFields.map(({ label, key }) => (
                <div key={key} className="grid gap-1 px-4 py-3 sm:grid-cols-[150px_1fr] sm:gap-4">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="break-words text-sm font-medium">{displayValue(record[key])}</dd>
                </div>
              ))}
              {record["hash"] && <div className="px-4 py-3"><dt className="text-xs text-muted-foreground">Ringkasan SHA-256</dt><dd className="mt-1 break-all font-mono text-[10px] text-muted-foreground">{displayValue(record["hash"])}</dd></div>}
            </dl>
          ) : (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 p-5 text-center">
              <p className="text-sm font-semibold text-destructive">Dokumen tidak ditemukan</p>
              <p className="mt-1 text-sm text-muted-foreground">Token verifikasi tidak cocok dengan dokumen terdaftar.</p>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t pt-5">
            <p className="text-xs text-muted-foreground">Informasi publik dibatasi pada ringkasan verifikasi.</p>
            <Button variant="outline" onClick={() => window.location.assign("/")}>Buka Legal Advice JM</Button>
          </div>
        </div>
      </section>
    </main>
  );
}