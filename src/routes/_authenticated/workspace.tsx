import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";

import { JournalDesk } from "@/components/JournalDesk";
import { journalWorkspaceQueryOptions } from "@/lib/journal.functions";
import { RouteError, RouteNotFound } from "@/components/RouteFeedback";

export const Route = createFileRoute("/_authenticated/workspace")({
  loader: ({ context }) => context.queryClient.ensureQueryData(journalWorkspaceQueryOptions()),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Ruang kerja editorial | Legal Advice JM" },
      { name: "description", content: "Kelola jurnal, naskah, review sejawat, LoA, dan invoice APC." },
      { property: "og:title", content: "Ruang kerja editorial | Legal Advice JM" },
      { property: "og:description", content: "Kelola jurnal ilmiah dan alur penerbitannya." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WorkspacePage,
});

function WorkspacePage() {
  const { data } = useSuspenseQuery(journalWorkspaceQueryOptions());
  return <JournalDesk data={data} />;
}