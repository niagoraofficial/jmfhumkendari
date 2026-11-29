<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Migration architecture
- Resolve private journal logos through the shared document-branding module so headers, watermarks, Word exports, and print output use one source.
- Keep journal data in Cloud with row-level access checks; allow public access only to token-scoped document verification and keep uploaded files private, because the imported API exposed all records without authentication.
- Keep shared journal records behind explicit role-based policies; bind file changes to owners, with editor/admin access only where team workflows require it.
- Share session-result handling between sign-in and the protected gate: absent/expired sessions return to sign-in, transient transport errors retry, and only verified users can enter the workspace.
- Keep /auth as a compatibility redirect to the canonical sign-in page and share route recovery boundaries across root, router defaults, and loader routes so initial-load failures remain recoverable.
- Keep /index as a compatibility redirect to / using an escaped file-route name, so older home links never open a missing page.
- Supply build-only public Cloud connection defaults and validate the resolved browser defines before production builds; hosting may omit VITE variables, and server-only bindings cannot repair a browser bundle without public configuration. Never include privileged keys in these defaults.
- AI settings accept only external OpenAI-compatible providers with their own keys; Lovable AI was removed at the user's request.
