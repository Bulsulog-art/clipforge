"use client";

import { useEffect, useState } from "react";
import { LOGO_TEXT, logoNotes, logoProblemText, logoQualityText, type LogoText } from "@/content/dentvideo-logo";
import { prepareLogo, type LogoProblem, type PreparedLogo } from "@/lib/dentvid/logo-prepare";
import type { Locale } from "@/content/dentvideo-locales";
import type { LogoQuality } from "@/remotion/logo-normalise";
import type { LogoStyle } from "@/remotion/logo-style";

/** The landing teaser's logo state (kept in the teaser, worded and toggled here, off its first load). */
export type LogoState = { reading?: boolean; text?: LogoText; error?: string; prepared?: PreparedLogo; original?: File | null; notes?: string[]; keep?: boolean };

/** LogoStatus for the teaser: the before/after and the way back live here, not in the landing's own code. */
export function TeaserLogoStatus({ st, set, show, locale }: { st: LogoState; set: (s: LogoState) => void; show: (f: File) => void; locale: Locale }) {
  const p = st.prepared;
  return (
    <LogoStatus
      text={LOGO_TEXT[locale]}
      reading={st.reading}
      error={st.error}
      notes={st.notes}
      cleaned={!!p?.cleaned && !!st.original}
      keepBackground={!!st.keep}
      quality={p ? (st.keep ? p.measureOriginal().quality : p.quality) : undefined}
      before={st.original ?? undefined}
      after={p?.file}
      afterStyle={p?.style}
      onToggleBackground={() => {
        const f = st.keep ? p?.file : st.original;
        if (!f) return;
        set({ ...st, keep: !st.keep });
        show(f);
      }}
    />
  );
}

/** Prepares a chosen logo and words the outcome in the visitor's language (the landing loads this lazily). */
export async function readLogo(file: File, locale: Locale, brandColor?: string): Promise<{ text: LogoText; error?: string; problem?: LogoProblem; prepared?: PreparedLogo; original?: File | null; notes: string[] }> {
  const text = LOGO_TEXT[locale];
  const r = await prepareLogo(file, { brandColor });
  if (!r.ok) return { text, error: logoProblemText(text, r.problem), problem: r.problem, notes: [] };
  const original = r.cleaned ? await r.original?.().catch(() => null) : null;
  return { text, prepared: r, original, notes: logoNotes(text, r) };
}

/** An object URL for a file, revoked when it changes or the component goes. */
function useObjectUrl(file: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setUrl(null);
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url;
}

/** The plate the videos put the cleaned logo on (logo-style.ts chipLook), for the "after" thumbnail. */
function plateOf(style: Pick<LogoStyle, "treatment" | "plate"> | undefined): { background: string; padding: string } {
  if (!style || style.treatment === "none") return { background: "transparent", padding: "0" };
  return { background: style.plate ?? (style.treatment === "dark" ? "#0F172A" : "#FFFFFF"), padding: "6px 10px" };
}

const CHECKER = "repeating-conic-gradient(#e5e7eb 0% 25%, #ffffff 0% 50%) 50% / 12px 12px";

/**
 * What happened to the chosen logo, under the fields: reading, why it could
 * not be used (role=alert), or its score with a hint, what was cleaned up
 * (before and after, side by side) and a way back to the original.
 * Shared with the wizard's brand fields and Settings.
 */
export function LogoStatus({
  text,
  reading,
  error,
  notes = [],
  cleaned,
  keepBackground,
  onToggleBackground,
  quality,
  before,
  after,
  afterStyle,
  canRevert = true,
}: {
  text?: LogoText | null;
  reading?: boolean;
  error?: string | null;
  notes?: string[];
  /** A cleaned-up version exists beside the original (before/after and the toggle are shown). */
  cleaned: boolean;
  /** The clinic chose its original file. */
  keepBackground: boolean;
  onToggleBackground: () => void;
  /** The score of the version in use. */
  quality?: Pick<LogoQuality, "score" | "grade" | "reasons" | "fixes"> | null;
  before?: Blob | null;
  after?: Blob | null;
  afterStyle?: Pick<LogoStyle, "treatment" | "plate">;
  /** The original can be kept (migration 0032 is live): else the way back is not offered, as it could not be stored. */
  canRevert?: boolean;
}) {
  const beforeUrl = useObjectUrl(cleaned ? before : null);
  const afterUrl = useObjectUrl(cleaned ? after : null);
  if (reading)
    return (
      <p role="status" className="-mt-2 flex items-center gap-2 text-xs text-dv-muted" data-testid="dv-logo-reading">
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-dv-teal border-t-transparent motion-reduce:animate-none" aria-hidden="true" />
        {text?.reading ?? "…"}
      </p>
    );
  if (error)
    return (
      <p role="alert" className="-mt-2 text-xs font-medium leading-relaxed text-[#8a1f1f]" data-testid="dv-logo-error">
        {error}
      </p>
    );
  if (!text || (!cleaned && !notes.length && !quality)) return null;
  const words = quality ? logoQualityText(text, quality) : null;
  const tone = !quality ? "" : quality.grade === "great" || quality.grade === "good" ? "bg-[#e6f4f1] text-[#0b5d4f]" : quality.grade === "fair" ? "bg-[#fdf3dc] text-[#7a5200]" : "bg-[#fbe9e7] text-[#8a1f1f]";
  const plate = plateOf(afterStyle);
  return (
    <div role="status" className="-mt-2 grid gap-2 text-xs leading-relaxed text-dv-muted" data-testid="dv-logo-notes">
      {words && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1" data-testid="dv-logo-score">
          <span className={`rounded-full px-2 py-0.5 font-semibold ${tone}`}>{words.score}</span>
          <span>{words.hint}</span>
        </p>
      )}
      {cleaned && beforeUrl && afterUrl && (
        <div className="grid max-w-sm grid-cols-2 gap-2" data-testid="dv-logo-before-after">
          <figure className="grid gap-1">
            <figcaption className="font-medium">{text.before}</figcaption>
            <span className="flex h-20 items-center justify-center overflow-hidden rounded-lg border border-black/10 p-2" style={{ background: CHECKER }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL, not an optimisable asset */}
              <img src={beforeUrl} alt="" className="max-h-full max-w-full object-contain" />
            </span>
          </figure>
          <figure className="grid gap-1">
            <figcaption className="font-medium">{text.after}</figcaption>
            <span className="flex h-20 items-center justify-center overflow-hidden rounded-lg p-2" style={{ background: "linear-gradient(160deg, #0b2a33 0%, #1d4f5c 100%)" }}>
              <span className="inline-flex max-h-full max-w-full overflow-hidden rounded-md shadow" style={{ background: plate.background, padding: plate.padding, lineHeight: 0 }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL, not an optimisable asset */}
                <img src={afterUrl} alt="" className="max-h-12 max-w-[7.5rem] object-contain" />
              </span>
            </span>
          </figure>
        </div>
      )}
      {cleaned && !keepBackground && words?.fixes.length ? <p>{[text.cleaned, ...words.fixes].join(" ")}</p> : null}
      {cleaned && canRevert && (
        <p>
          <button type="button" onClick={onToggleBackground} className="font-semibold text-dv-teal underline underline-offset-2 hover:no-underline" data-testid="dv-logo-toggle">
            {keepBackground ? text.useCleaned : text.useOriginal}
          </button>
        </p>
      )}
      {notes.map((n) => (
        <p key={n}>{n}</p>
      ))}
    </div>
  );
}
