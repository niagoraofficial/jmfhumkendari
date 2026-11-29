import { createFileRoute } from "@tanstack/react-router";

import { HomePage } from "@/components/HomeEntryPoint";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Legal Advice Journal of Law | Masuk ke Ruang Kerja Editorial" },
    {
      name: "description",
      content:
        "Beranda Legal Advice Journal of Law, Universitas Muhammadiyah Kendari: masuk ke ruang kerja editorial untuk naskah, surat penerimaan, tagihan, dan arsip jurnal.",
    },
    {
      property: "og:title",
      content: "Legal Advice Journal of Law | Masuk ke Ruang Kerja Editorial",
    },
    {
      property: "og:description",
      content:
        "Masuk ke ruang kerja editorial Legal Advice Journal of Law, Universitas Muhammadiyah Kendari.",
    },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: HomePage,
});
