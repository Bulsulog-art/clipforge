"use client";

import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { rememberedLocale } from "@/lib/dentvid/lang-cookie";
import { dirOf, type Locale } from "@/content/dentvideo-locales";
import { ERROR_PAGE_TEXT, errorPageLocale } from "@/content/dentvideo-error";
import { DV_SUPPORT_EMAIL } from "@/lib/dentvid/app-ui";
import { isChunkLoadError, reloadOnce } from "@/lib/chunk-reload";

/**
 * A DentVideo page that failed to render (the database did not answer, a bug): said inside the DentVideo
 * layout, in the page's language. Without this boundary the error went to app/global-error.tsx: an
 * English "Something went wrong" on a Turkish or Arabic clinic's app. A chunk lost to a deploy reloads
 * once, as in global-error.
 */

export default function DentVideoError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [locale, setLocale] = useState<Locale>("en");
  useEffect(() => {
    setLocale(errorPageLocale(document.documentElement.lang, rememberedLocale()));
    if (!isChunkLoadError(error)) return;
    let storage: Storage | null = null;
    try {
      storage = window.sessionStorage;
    } catch {
      storage = null;
    }
    reloadOnce(storage, () => window.location.reload());
  }, [error]);
  const t = ERROR_PAGE_TEXT[locale];
  return (
    <main lang={locale} dir={dirOf(locale)} className="dv mx-auto flex min-h-[60vh] max-w-xl flex-col items-start justify-center px-4 py-16 sm:px-6" data-dv-error>
      <h1 className="dv-display text-[2rem] leading-tight text-dv-ink">{t.title}</h1>
      <p role="alert" className="mt-3 leading-relaxed text-dv-body">
        {t.body}{" "}
        <a href={`mailto:${DV_SUPPORT_EMAIL}`} dir="ltr" className="font-medium text-dv-teal underline-offset-4 hover:underline">
          {DV_SUPPORT_EMAIL}
        </a>
      </p>
      {/* reset() re-renders the segment; the reload is for a page whose data has to be read again. */}
      <button
        type="button"
        onClick={() => {
          reset();
          window.location.reload();
        }}
        className="dv-btn dv-btn-primary mt-6 px-6 py-3"
      >
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        {t.retry}
      </button>
    </main>
  );
}
