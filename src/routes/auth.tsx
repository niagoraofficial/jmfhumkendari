import { createFileRoute, redirect } from "@tanstack/react-router";

// Keep the Cloud sign-in entry URL valid; the app's email form lives at /.
export const Route = createFileRoute("/auth")({
  beforeLoad: () => { throw redirect({ to: "/", replace: true }); },
  head: () => ({ meta: [
    { title: "Akses akun | Legal Advice JM" },
    { name: "description", content: "Buka halaman masuk akun Legal Advice JM." },
    { property: "og:title", content: "Akses akun | Legal Advice JM" },
    { property: "og:description", content: "Akses akun editorial Legal Advice JM." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
});