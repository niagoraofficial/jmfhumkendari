import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { JournalWorkspaceData } from "@/lib/journal-domain";

type Journal = JournalWorkspaceData["journals"][number];
type Settings = JournalWorkspaceData["settings"];
type LogoState = { path: string; url: string; loading: boolean; error: string };

function logoPath(settings: Settings, journalId: string): string {
  const setting = settings.find((item) => item.key === `journal_logo:${journalId}`);
  const value = setting?.value;
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  const path = value["storagePath"];
  return typeof path === "string" ? path : "";
}

async function asDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Logo tidak dapat dibaca."));
    };
    reader.onerror = () => reject(new Error("Logo tidak dapat dibaca."));
    reader.readAsDataURL(blob);
  });
}

export function useJournalLogoUrl(settings: Settings, journalId?: string) {
  const path = journalId ? logoPath(settings, journalId) : "";
  const [state, setState] = useState<LogoState>({ path: "", url: "", loading: false, error: "" });

  useEffect(() => {
    let cancelled = false;
    setState({ path, url: "", loading: Boolean(path), error: "" });
    if (!path) return () => { cancelled = true; };

    void supabase.storage.from("journal-logos").download(path)
      .then(async ({ data, error }) => {
        if (error || !data) throw new Error("Logo kop tidak dapat diambil dari penyimpanan.");
        const url = await asDataUrl(data);
        if (!cancelled) setState({ path, url, loading: false, error: "" });
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        console.error("Journal letterhead logo could not be loaded.", reason);
        setState({ path, url: "", loading: false, error: "Logo kop tidak dapat dimuat." });
      });

    return () => { cancelled = true; };
  }, [path]);

  const currentState = state.path === path
    ? state
    : { path, url: "", loading: Boolean(path), error: "" };
  return { ...currentState, logoUrl: currentState.url, hasLogo: Boolean(path) };
}

export function JournalWatermark({ logoUrl }: { logoUrl: string }) {
  if (!logoUrl) return null;

  return (
    <img
      className="document-watermark"
      src={logoUrl}
      alt=""
      aria-hidden="true"
      style={{
        position: "absolute",
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
        width: "min(68%, 5.25in)",
        maxHeight: "5.25in",
        height: "auto",
        objectFit: "contain",
        opacity: 0.25,
        zIndex: 0,
        pointerEvents: "none",
        userSelect: "none",
        printColorAdjust: "exact",
        WebkitPrintColorAdjust: "exact",
      }}
    />
  );
}

export function JournalLetterhead({ journal, settings = [] }: { journal?: Journal; settings?: Settings }) {
  const { logoUrl } = useJournalLogoUrl(settings, journal?.id);

  if (!journal) return null;

  const identity = [journal.publisher, journal.address]
    .filter((item): item is string => Boolean(item?.trim()))
    .map((detail) =>
      detail.replace(/\bSulawesi\s+Tenggara\b/gi, (province) =>
        province.replace(/\s+/, "\u00A0"),
      ),
    );
  const website = journal.website?.trim()
    ? journal.website.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "")
    : "";
  const contact = [
    journal.email ? `Email: ${journal.email}` : "",
    website ? `Website: ${website}` : "",
    journal.e_issn ? `E-ISSN: ${journal.e_issn}` : "",
    journal.p_issn ? `P-ISSN: ${journal.p_issn}` : "",
  ].filter((item): item is string => Boolean(item?.trim()));

  return (
    <header
      className="print-document mb-2 bg-white px-6 py-4 text-black"
      style={{ fontFamily: '"Times New Roman", Times, serif', fontSize: "11px", lineHeight: 1.4 }}
      aria-label={`Kop surat ${journal.name}`}
    >
      <style>{`.journal-letterhead-grid{display:grid;grid-template-columns:clamp(150px,30%,232px) minmax(0,1fr) clamp(150px,30%,232px);align-items:center;gap:14px}.journal-letterhead-logo{width:100%;min-height:112px;display:flex;align-items:center;justify-content:center}.journal-letterhead-logo img{width:100%;height:112px;max-width:228px;max-height:124px;object-fit:contain}.journal-letterhead-details{text-align:center}.journal-letterhead-spacer{min-width:0}.journal-letterhead-contact{text-align:center;font-size:11px;line-height:1.45;margin-top:6px;overflow-wrap:break-word}.journal-letterhead-contact span{white-space:nowrap}@media(max-width:640px){.journal-letterhead-grid{grid-template-columns:minmax(0,1fr);justify-items:center;gap:6px}.journal-letterhead-logo{width:min(78%,240px);min-height:0}.journal-letterhead-logo img{height:auto;max-height:104px}.journal-letterhead-details{width:100%}.journal-letterhead-spacer{display:none}}`}</style>
      <div className="journal-letterhead-grid">
        <div className="journal-letterhead-logo">
          {logoUrl && <img src={logoUrl} alt={`Logo ${journal.name}`} />}
        </div>
        <div className="journal-letterhead-details">
          <h2 style={{ fontSize: "12px", fontWeight: 700, textTransform: "uppercase", margin: 0 }}>{journal.name}</h2>
          {identity.map((detail, index) => (
            <p key={index} style={{ fontSize: "11px", margin: "2px 0", whiteSpace: "pre-wrap" }}>{detail}</p>
          ))}
        </div>
        <div className="journal-letterhead-spacer" aria-hidden="true" />
      </div>
      {contact.length > 0 && (
        <p className="journal-letterhead-contact">
          {contact.map((detail, index) => (
            <span key={index}>{index > 0 && <span>{`  \u2022  `}</span>}{detail}</span>
          ))}
        </p>
      )}
      <div style={{ borderTop: "3px double #111", marginTop: "8px" }} />
    </header>
  );
}
