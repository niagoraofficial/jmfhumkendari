import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useEffect } from "react";
import { Home, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { reportLovableError } from "@/lib/lovable-error-reporting";

export function RouteNotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <p className="text-7xl font-bold text-foreground">404</p>
        <h1 className="mt-4 text-xl font-semibold">Halaman tidak ditemukan</h1>
        <p className="mt-2 text-sm text-muted-foreground">Alamat halaman ini tidak tersedia. Kembali ke halaman utama untuk membuka ruang kerja.</p>
        <Button asChild className="mt-6"><Link to="/"><Home />Halaman utama</Link></Button>
      </div>
    </main>
  );
}

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  useEffect(() => {
    console.error(error);
    reportLovableError(error, { boundary: "route_error_component" });
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">Halaman belum dapat dimuat</h1>
        <p className="mt-2 text-sm text-muted-foreground">Koneksi atau pemeriksaan sesi sedang terganggu. Silakan coba lagi.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button onClick={() => {
            void router.invalidate().then(reset).catch((retryError) => {
              console.error(retryError);
              reset();
            });
          }}><RefreshCw />Coba lagi</Button>
          <Button variant="outline" asChild><Link to="/"><Home />Halaman utama</Link></Button>
        </div>
      </div>
    </main>
  );
}