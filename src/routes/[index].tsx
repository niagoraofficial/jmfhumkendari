import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/index")({
  beforeLoad: () => { throw redirect({ to: "/", replace: true }); },
  head: () => ({ meta: [
    { title: "Halaman utama | Legal Advice JM" },
    { name: "description", content: "Kembali ke halaman masuk Legal Advice Journal of Law." },
    { property: "og:title", content: "Halaman utama | Legal Advice JM" },
    { property: "og:description", content: "Halaman masuk ruang kerja editorial Legal Advice Journal of Law." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
});