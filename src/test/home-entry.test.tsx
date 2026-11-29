import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getUser, signOut, signInWithPassword, navigate } = vi.hoisted(() => ({
  getUser: vi.fn(),
  signOut: vi.fn(),
  signInWithPassword: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getUser, signOut, signInWithPassword } },
}));

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  const LinkStub = ({ children, to }: { children?: ReactNode; to?: unknown }) => (
    <a href={String(to)}>{children}</a>
  );
  return {
    ...actual,
    useNavigate: () => navigate,
    Link: LinkStub,
  } as unknown as typeof actual;
});

import { HomePage } from "@/components/HomeEntryPoint";

function renderHome() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <HomePage />
    </QueryClientProvider>,
  );
}

const sessionUser = { data: { user: { email: "editor@umkendari.ac.id" } }, error: null };
const noSession = { data: { user: null }, error: null };

describe("Halaman utama (masuk)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    navigate.mockResolvedValue(undefined);
    signOut.mockResolvedValue({ error: null });
    signInWithPassword.mockResolvedValue({ error: null });
  });

  it("menampilkan form masuk ketika tidak ada sesi", async () => {
    getUser.mockResolvedValue(noSession);
    renderHome();

    expect(await screen.findByLabelText("Email akun")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Masuk ke ruang kerja" })).not.toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("menawarkan tombol masuk ruang kerja tanpa otomatis berpindah ketika sesi lama ada", async () => {
    getUser.mockResolvedValue(sessionUser);
    renderHome();

    expect(await screen.findByText("editor@umkendari.ac.id")).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Masuk ke ruang kerja" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Email akun")).not.toBeInTheDocument();
  });

  it("masuk ruang kerja hanya setelah tombol ditekan", async () => {
    getUser.mockResolvedValue(sessionUser);
    renderHome();

    const button = await screen.findByRole("button", { name: "Masuk ke ruang kerja" });
    fireEvent.click(button);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/workspace", replace: true }));
  });

  it("keluar dari akun ketika pengguna memilih akun lain", async () => {
    getUser.mockResolvedValue(sessionUser);
    renderHome();

    const button = await screen.findByRole("button", { name: "Gunakan akun lain" });
    fireEvent.click(button);

    await waitFor(() => expect(signOut).toHaveBeenCalled());
    expect(await screen.findByLabelText("Email akun")).toBeInTheDocument();
  });

  it("menampilkan identitas jurnal pada beranda", async () => {
    getUser.mockResolvedValue(noSession);
    renderHome();

    expect((await screen.findAllByText("Legal Advice Journal of Law")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Universitas Muhammadiyah Kendari").length).toBeGreaterThan(0);
  });
});
