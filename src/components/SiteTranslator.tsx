import { useEffect, useState } from "react";
import { Languages } from "lucide-react";

declare global {
  interface Window {
    google?: { translate?: { TranslateElement: new (opts: object, id: string) => unknown } };
    googleTranslateInit?: () => void;
  }
}

const COOKIE = "googtrans";

function currentLanguage() {
  const match = document.cookie.match(/(?:^|; )googtrans=([^;]+)/);
  return match && decodeURIComponent(match[1] ?? "").endsWith("/en") ? "en" : "id";
}

function setLanguage(lang: "id" | "en") {
  const host = window.location.hostname;
  const domains = ["", host, "." + host.split(".").slice(-2).join(".")];
  for (const domain of domains) {
    const d = domain ? `; domain=${domain}` : "";
    document.cookie = lang === "en"
      ? `${COOKIE}=/id/en; path=/${d}`
      : `${COOKIE}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d}`;
  }
  window.location.reload();
}

/** Keeps React stable when the translator swaps text nodes. */
function guardDom() {
  const proto = Node.prototype as Node & { __guarded?: boolean };
  if (proto.__guarded) return;
  proto.__guarded = true;
  const remove = proto.removeChild;
  proto.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) return child;
    return remove.call(this, child) as T;
  };
  const insert = proto.insertBefore;
  proto.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
    if (ref && ref.parentNode !== this) return insert.call(this, node, null) as T;
    return insert.call(this, node, ref) as T;
  };
}

export function SiteTranslator() {
  const [lang, setLang] = useState<"id" | "en">("id");

  useEffect(() => {
    const active = currentLanguage();
    setLang(active);
    if (active !== "en") return;
    guardDom();
    window.googleTranslateInit = () => {
      if (window.google?.translate)
        new window.google.translate.TranslateElement({ pageLanguage: "id", includedLanguages: "en", autoDisplay: false }, "google_translate_element");
    };
    const script = document.createElement("script");
    script.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateInit";
    script.async = true;
    document.body.appendChild(script);
  }, []);

  return (
    <>
      <div id="google_translate_element" style={{ display: "none" }} />
      <button
        type="button"
        translate="no"
        className="notranslate no-print fixed bottom-4 right-4 z-[60] inline-flex items-center gap-1.5 rounded-full border bg-background/95 px-3 py-2 text-xs font-semibold shadow-md"
        aria-label={lang === "en" ? "Kembali ke Bahasa Indonesia" : "Translate to English"}
        onClick={() => setLanguage(lang === "en" ? "id" : "en")}
      >
        <Languages className="size-4" />
        {lang === "en" ? "ID · Bahasa Indonesia" : "EN · English"}
      </button>
    </>
  );
}
