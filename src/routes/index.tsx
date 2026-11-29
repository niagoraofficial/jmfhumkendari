import { useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { supabase } from "@/integrations/supabase/client";
import { JOURNAL_IDENTITY } from "@/lib/journal-identity";
import { readSessionUser } from "@/lib/session-user";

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

export function HomePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);

  // The sign-in page is the site's home: an old session never enters the workspace by
  // itself, it only offers the button below so the login page is always seen first.
  useEffect(() => {
    let active = true;
    void readSessionUser(() => supabase.auth.getUser())
      .then((user) => {
        if (active && user) setSignedInEmail(user.email ?? "akun Anda");
      })
      .catch(() => {
        if (active) setSignedInEmail(null);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSigningIn(true);
    setError("");
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) {
      setError("Email atau kata sandi belum sesuai. Silakan coba lagi.");
      setSigningIn(false);
      return;
    }
    await navigate({ to: "/workspace", replace: true });
  }

  async function handleEnterWorkspace() {
    await navigate({ to: "/workspace", replace: true });
  }

  async function handleUseAnotherAccount() {
    setSigningOut(true);
    setError("");
    try {
      await queryClient.cancelQueries();
      queryClient.clear();
      await supabase.auth.signOut();
      setSignedInEmail(null);
      setEmail("");
      setPassword("");
    } catch {
      setError("Tidak dapat keluar dari akun saat ini. Silakan coba lagi.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1.05fr)_minmax(420px,0.95fr)]">
      <section className="editorial-login hidden text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div>
          <p className="text-xs font-semibold tracking-[0.28em] text-white/70 uppercase">
            Beranda
          </p>
          <h1 className="mt-6 font-serif text-4xl leading-tight font-semibold">
            {JOURNAL_IDENTITY.name}
          </h1>
          <p className="mt-3 text-sm text-white/80">{JOURNAL_IDENTITY.publisher}</p>
          <p className="mt-8 max-w-md text-sm text-white/70">
            Kelola jurnal ilmiah dengan alur yang tertata: naskah, telaah sejawat, surat
            penerimaan, tagihan, pembayaran, dan arsip dalam satu ruang kerja.
          </p>
        </div>
        <div className="mt-10 space-y-1.5 text-sm text-white/75">
          <p>{JOURNAL_IDENTITY.address}</p>
          <p>Email: {JOURNAL_IDENTITY.email}</p>
          <p>Website: {JOURNAL_IDENTITY.website}</p>
          <p>E-ISSN: {JOURNAL_IDENTITY.eIssn}</p>
        </div>
      </section>

      <main className="flex items-center justify-center bg-background px-4 py-10 sm:px-6 lg:px-10">
        <div className="w-full max-w-md">
          <div className="mb-6 lg:hidden">
            <p className="text-xs font-semibold tracking-[0.24em] text-primary/80 uppercase">
              Beranda
            </p>
            <p className="mt-2 font-serif text-2xl font-semibold">{JOURNAL_IDENTITY.name}</p>
            <p className="mt-1 text-sm text-muted-foreground">{JOURNAL_IDENTITY.publisher}</p>
          </div>

          {signedInEmail ? (
            <Card>
              <CardHeader>
                <CardTitle className="font-serif">Anda sudah masuk</CardTitle>
                <CardDescription>{signedInEmail}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Button className="w-full" onClick={handleEnterWorkspace}>
                  Masuk ke ruang kerja
                </Button>
                <Button
                  className="w-full"
                  variant="outline"
                  onClick={handleUseAnotherAccount}
                  disabled={signingOut}
                >
                  {signingOut ? "Mengeluarkan…" : "Gunakan akun lain"}
                </Button>
                {error && <p className="text-sm text-destructive">{error}</p>}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="font-serif">Masuk ke ruang kerja editorial</CardTitle>
                <CardDescription>
                  Gunakan akun jurnal Anda untuk melanjutkan pengelolaan artikel dan surat.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="sign-in-email">Email akun</Label>
                    <Input
                      id="sign-in-email"
                      type="email"
                      required
                      autoComplete="username"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="sign-in-password">Kata sandi</Label>
                    <Input
                      id="sign-in-password"
                      type="password"
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                    />
                  </div>
                  {error && <p className="text-sm text-destructive">{error}</p>}
                  <Button type="submit" className="w-full" disabled={signingIn}>
                    {signingIn ? "Memeriksa…" : "Masuk dengan email"}
                  </Button>
                </form>
                <Separator className="my-5" />
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <Link to="/reset-password" className="text-primary hover:underline">
                    Lupa kata sandi
                  </Link>
                  <a
                    href={`mailto:${JOURNAL_IDENTITY.email}`}
                    className="text-muted-foreground hover:underline"
                  >
                    Butuh bantuan?
                  </a>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
