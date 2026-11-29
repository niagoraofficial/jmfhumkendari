import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { BookOpen, LoaderCircle, LockKeyhole, Mail, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { readSessionUser } from "@/lib/session-user";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Masuk ke Legal Advice JM | JurnalDesk AI" },
      { name: "description", content: "Masuk ke ruang kerja editorial Legal Advice JM untuk mengelola jurnal dan naskah ilmiah." },
      { property: "og:title", content: "Masuk ke Legal Advice JM | JurnalDesk AI" },
      { property: "og:description", content: "Akses ruang kerja editorial Legal Advice JM." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SignInPage,
});

function SignInPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void readSessionUser(() => supabase.auth.getUser()).then((user) => {
      if (!active) return;
      if (user) void navigate({ to: "/workspace", replace: true }).catch(() => {
        if (active) setMessage("Ruang kerja belum dapat dibuka. Silakan coba masuk kembali.");
      });
    }).catch(() => {
      if (active) setMessage("Sesi belum dapat diperiksa. Periksa koneksi, lalu masuk kembali.");
    }).finally(() => {
      if (active) setChecking(false);
    });
    return () => { active = false; };
  }, [navigate]);

  const handleEmailSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setMessage("Email atau kata sandi tidak cocok. Pastikan akun sudah diundang dan alamat email telah diverifikasi.");
      setBusy(false);
      return;
    }
    await navigate({ to: "/workspace", replace: true });
    setBusy(false);
  };

  return (
    <main className="min-h-screen bg-background">
      <div className="grid min-h-screen lg:grid-cols-[minmax(0,1.05fr)_minmax(420px,0.95fr)]">
        <section className="relative hidden overflow-hidden editorial-login text-sidebar-foreground lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-10 xl:px-16">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground"><BookOpen className="size-5" /></div>
            <div><p className="text-sm font-bold">Legal Advice JM</p><p className="text-xs text-sidebar-foreground/65">JurnalDesk AI</p></div>
          </div>
          <div className="relative z-10 max-w-xl py-12">
            <div className="mb-5 inline-flex items-center gap-2 rounded-md border border-sidebar-border px-3 py-1.5 text-xs text-sidebar-foreground/80"><ShieldCheck className="size-4 text-sidebar-primary" /> Ruang editorial terverifikasi</div>
            <h1 className="max-w-lg text-4xl font-bold leading-tight">Kelola jurnal ilmiah dengan alur yang tertata.</h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-sidebar-foreground/70">Naskah, review sejawat, surat penerimaan, dan pembayaran APC tersusun dalam satu ruang kerja.</p>
          </div>
          <p className="text-xs text-sidebar-foreground/80">Akses ruang kerja hanya untuk akun yang diundang.</p>
        </section>

        <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8">
          <div className="w-full max-w-[420px]">
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <div className="flex size-10 items-center justify-center rounded-md editorial-cover text-white"><BookOpen className="size-5" /></div>
              <div><p className="text-sm font-bold">Legal Advice JM</p><p className="text-xs text-muted-foreground">JurnalDesk AI</p></div>
            </div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">EDITORIAL WORKSPACE</p>
            <h2 className="mt-2 text-2xl font-bold">Masuk ke akun Anda</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Gunakan akun jurnal yang telah diundang. Email harus diverifikasi sebelum mengakses data.</p>

            {message && <p role="alert" className="mt-5 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">{message}</p>}

            <form onSubmit={handleEmailSignIn} className="mt-7 space-y-4">
              <div><Label htmlFor="sign-in-email" className="mb-1.5 block text-xs font-semibold">Alamat email</Label><div className="relative"><Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="sign-in-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nama@institusi.ac.id" className="pl-9" /></div></div>
              <div><div className="mb-1.5 flex items-center justify-between gap-2"><Label htmlFor="sign-in-password" className="text-xs font-semibold">Kata sandi</Label><Link to="/reset-password" className="text-xs font-medium text-primary hover:underline">Lupa kata sandi?</Link></div><div className="relative"><LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="sign-in-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Masukkan kata sandi" className="pl-9" /></div></div>
              <Button type="submit" className="h-11 w-full" disabled={busy || checking}>
                {busy || checking ? <LoaderCircle className="animate-spin" /> : <LockKeyhole />}
                {checking ? "Memeriksa sesi…" : busy ? "Memproses…" : "Masuk dengan email"}
              </Button>
            </form>

            <p className="mt-7 border-t pt-5 text-center text-xs leading-5 text-muted-foreground">Belum memiliki akses? Minta pengelola jurnal mengundang akun Anda.</p>
          </div>
        </section>
      </div>
    </main>
  );
}