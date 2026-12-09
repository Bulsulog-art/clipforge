"use client";

import { useState } from "react";
import { CalendarOff, Loader2 } from "lucide-react";
import { fmt as fillText } from "@/content/dentvideo-app";
import type { SkipWeeksView, SkipWeekView } from "@/lib/dentvid/skip-weeks";

/**
 * Settings → "Skip a week" (lib/dentvid/skip-weeks.ts): the next weeks, each
 * with one button. The sentence under the lead says what a skipped week means
 * for the bill, always visible: the subscription keeps running and nothing is
 * credited or refunded. All text arrives as props in the one language shown.
 */
export function SkipWeeks({ view }: { view: SkipWeeksView }) {
  const t = view.text;
  const [weeks, setWeeks] = useState<SkipWeekView[]>(view.weeks);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const date = (week: string) => new Intl.DateTimeFormat(view.locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${week}T00:00:00Z`));

  async function set(week: string, skip: boolean) {
    if (busy) return;
    setBusy(week);
    setNote(null);
    try {
      const res = await fetch("/api/dentvideo/skip-weeks", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ week, skip }) });
      const body = (await res.json().catch(() => ({}))) as { weeks?: SkipWeekView[]; error?: string; message?: string };
      if (res.ok && body.weeks) {
        setWeeks(body.weeks);
        setNote({ text: body.message ?? t.saved, bad: false });
      } else setNote({ text: body.error ?? t.failed, bad: true });
    } catch {
      setNote({ text: t.failed, bad: true });
    }
    setBusy(null);
  }

  return (
    <section aria-labelledby="dv-skip-weeks" data-section="skip-weeks">
      <h2 id="dv-skip-weeks" className="flex items-center gap-2 text-xl font-semibold text-dv-ink">
        <CalendarOff className="h-5 w-5 shrink-0 text-dv-muted" aria-hidden="true" />
        {t.title}
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-dv-muted">{t.body}</p>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-dv-ink" data-skip-billing>
        {t.billing}
      </p>
      <ul className="mt-4 divide-y divide-dv-line rounded-2xl border border-dv-line bg-white">
        {weeks.map((w) => (
          <li key={w.week} className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3" data-week={w.week} data-skipped={w.skipped ? "" : undefined}>
            <span className="min-w-0 text-sm text-dv-ink">
              {fillText(t.weekOf, { date: date(w.week) })}
              {w.skipped && <span className="ms-2 inline-flex rounded-full bg-dv-sand px-2 py-0.5 text-xs font-medium text-dv-body">{t.skipped}</span>}
            </span>
            <button type="button" disabled={busy !== null} onClick={() => set(w.week, !w.skipped)} className="dv-btn dv-btn-secondary min-h-11 shrink-0 px-4 py-2 text-sm !text-dv-teal disabled:opacity-60">
              {busy === w.week && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              {w.skipped ? t.keep : t.skip}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-3 max-w-2xl text-xs leading-relaxed text-dv-muted">{fillText(t.limit, view.limits)}</p>
      <p role="status" className={`mt-2 min-h-5 text-sm ${note?.bad ? "text-[#8a1f1f]" : "text-dv-muted"}`}>
        {note?.text ?? ""}
      </p>
    </section>
  );
}
