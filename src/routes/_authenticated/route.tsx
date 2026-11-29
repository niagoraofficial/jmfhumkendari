import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import { readSessionUser } from "@/lib/session-user";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const user = await readSessionUser(() => supabase.auth.getUser());
    if (!user) throw redirect({ to: "/", replace: true });
  },
  component: () => <Outlet />,
});