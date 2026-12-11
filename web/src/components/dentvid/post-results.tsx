"use client";

import { useState } from "react";
import { ChevronRight, Loader2 } from "lucide-react";
import type { Locale } from "@/content/dentvideo-locales";
import type { RetentionText } from "@/content/dentvideo-retention";
import { fillText } from "@/lib/dentvid/fill-text";
import { useRetentionText } from "./retention-text";
import type { PostResults } from "@/lib/dentvid/post-results";

/**
 * Under a posted video: the clinic's own numbers for it (lib/dentvid/post-results.ts).
 * Two fields typed in by hand, saved on their own. The summary line shows
 * exactly what was typed, in the clinic's own number format.
 */
export const resultsSummary = (locale: Locale, t: RetentionText["results"], r: PostResults): string => {
  const nf = new Intl.NumberFormat(locale === "ar" ? "en-US" : locale);
  return r.mentions === null ? fillText(t.summary, { views: nf.format(r.views) }) : fillText(t.summaryMentions, { views: nf.format(r.views), mentions: nf.format(r.mentions) });
};

/** PUT (or DELETE with null) the results; the server's answer, or null when the request itself failed. */
export async function sendResults(itemId: string, body: { views: string; mentions: string } | null, send: typeof fetch = (...a) => fetch(...a)): Promise<{ ok: boolean; results?: PostResults | null; error?: string } | null> {
  try {
    const res = await send(`/api/dentvideo/items/${itemId}/results`, body ? { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : { method: "DELETE" });
    const data = (await res.json().catch(() => ({}))) as { results?: PostResults | null; error?: string };
    return { ok: res.ok, results: data.results, error: data.error };
  } catch {
    return null;
  }
}

export function PostResultsRow(props: { itemId: string; locale: Locale; initial: PostResults | null }) {
  const t = useRetentionText()?.results;
  return t ? <PostResultsForm {...props} t={t} /> : null;
}

function PostResultsForm({ itemId, locale, initial, t }: { itemId: string; locale: Locale; initial: PostResults | null; t: RetentionText["results"] }) {
  const [saved, setSaved] = useState<PostResults | null>(initial);
  const [views, setViews] = useState(initial ? String(initial.views) : "");
  const [mentions, setMentions] = useState(initial?.mentions != null ? String(initial.mentions) : "");
  const [state, setState] = useState<{ kind: "idle" | "busy" } | { kind: "ok" | "error"; text: string }>({ kind: "idle" });
  const busy = state.kind === "busy";

  async function submit(body: { views: string; mentions: string } | null) {
    if (busy) return;
    // The same rule as the server, said before a request is made.
    if (body && (!/^\d{1,10}$/.test(body.views.trim()) || (body.mentions.trim() !== "" && !/^\d{1,6}$/.test(body.mentions.trim())))) {
      setState({ kind: "error", text: t.invalid });
      return;
    }
    setState({ kind: "busy" });
    const res = await sendResults(itemId, body);
    if (!res || !res.ok) {
      setState({ kind: "error", text: res?.error || t.failed });
      return;
    }
    setSaved(res.results ?? null);
    if (!res.results) {
      setViews("");
      setMentions("");
    }
    setState({ kind: "ok", text: res.results ? t.saved : t.removed });
  }

  const field = "dv-field mt-1.5 w-full";
  return (
    <details className="group/results border-t border-dv-line text-sm" data-post-results>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-dv-teal sm:px-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 [overflow-wrap:anywhere]">{saved ? resultsSummary(locale, t, saved) : t.add}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-dv-muted transition-transform group-open/results:rotate-90 rtl:-scale-x-100 rtl:group-open/results:-rotate-90" aria-hidden="true" />
      </summary>
      <form
        className="px-3 pb-4 sm:px-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit({ views, mentions });
        }}
      >
        <p className="text-xs leading-relaxed text-dv-muted">{t.lead}</p>
        <div className="mt-3 grid grid-cols-1 gap-3">
          <label className="block text-sm font-medium text-dv-ink">
            {t.views}
            <input inputMode="numeric" pattern="[0-9]*" maxLength={10} required value={views} onChange={(e) => setViews(e.target.value)} className={field} data-field="views" dir="ltr" />
          </label>
          <label className="block text-sm font-medium text-dv-ink">
            {t.mentions}
            <input inputMode="numeric" pattern="[0-9]*" maxLength={6} value={mentions} onChange={(e) => setMentions(e.target.value)} className={field} data-field="mentions" dir="ltr" />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="submit" disabled={busy} className="dv-btn dv-btn-secondary min-h-11 px-4 py-2 text-sm !text-dv-teal">
            {busy && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {busy ? t.saving : t.save}
          </button>
          {saved && (
            <button type="button" disabled={busy} onClick={() => void submit(null)} className="min-h-11 text-sm text-dv-muted underline underline-offset-4 hover:text-dv-ink">
              {t.remove}
            </button>
          )}
        </div>
        <p role="status" className={`mt-2 text-sm ${state.kind === "error" ? "text-[#8a1f1f]" : "text-dv-muted"}`}>
          {state.kind === "ok" || state.kind === "error" ? state.text : ""}
        </p>
      </form>
    </details>
  );
}
