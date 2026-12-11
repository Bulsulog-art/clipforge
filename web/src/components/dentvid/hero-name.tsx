"use client";

import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { trackDv } from "@/lib/dentvid/events-client";
import { dvHref } from "@/lib/dentvid/host";
import { TEASER_KEY } from "@/lib/dentvid/onboarding";
import { fastStartHref } from "@/lib/dentvid/fast-start-href";

/** Window event the landing's preview (teaser.tsx) listens for: detail is the typed clinic name. */
export const HERO_NAME_EVENT = "dv-hero-name";
/** Window event for each keystroke in the first screen's field: detail is the name so far (ClinicBadgeOverlay). */
export const HERO_TYPING_EVENT = "dv-hero-typing";

/**
 * Over the hero's sample video, where every DentVideo video carries the clinic's name or logo (the samples show
 * their demo clinic's there): a white plate with the name the visitor types in the first screen's field, "Your
 * clinic" until then. So the first screen of a visit from our ad (which promises "with your logo") shows the
 * visitor's own clinic on the video, not a demo clinic's. Shown only on a paid social visit (dv-paid-only); the
 * real preview with their name and logo is the next section (#try).
 * Shaped like the sample's own plate (dentvideo-samples.ts `plate`).
 * Sized in the video's own width (cqw), so it covers the demo plate at any phone size. Decorative for screen
 * readers: the field says the same.
 */
export function ClinicBadgeOverlay({ placeholder, plate, className = "", name: given }: { placeholder: string; plate?: BadgePlate; className?: string; name?: string }) {
  const [typed, setName] = useState("");
  const name = given ?? typed;
  useEffect(() => {
    if (given !== undefined) return;
    const on = (e: Event) => {
      const v = (e as CustomEvent<unknown>).detail;
      if (typeof v === "string") setName(v.slice(0, 80));
    };
    window.addEventListener(HERO_TYPING_EVENT, on);
    return () => window.removeEventListener(HERO_TYPING_EVENT, on);
  }, [given]);
  const shown = name.trim() || placeholder;
  // Pill: 7.6 % / 13.2 %, 4.2 % high, to `right` %, drawn 0.6 % larger. Square: right 6.1 %, top 13.1 %, 9.4 % high.
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 [container-type:inline-size] ${className}`} data-clinic-badge={plate?.kind ?? "square"}>
      {plate?.kind === "pill" ? (
        <span
          dir="auto"
          className="absolute left-[7%] top-[12.8%] flex h-[5%] max-w-[86%] items-center rounded-full bg-white px-[3.4cqw] text-[length:max(8px,3.8cqw)] font-bold leading-none text-[#0e1a1a] shadow-[0_1px_4px_rgba(14,26,26,0.16)]"
          style={{ minWidth: `${Math.min(86, plate.right - 7.6 + 1.2)}%` }}
        >
          <span className="truncate">{shown}</span>
        </span>
      ) : (
        <span
          dir="auto"
          className="absolute right-[6.1%] top-[13.1%] flex h-[9.4%] min-w-[17%] max-w-[80%] items-center justify-center truncate rounded-[2.4cqw] bg-white px-[3cqw] text-[length:max(8.5px,4.6cqw)] font-semibold leading-none text-[#0f5c5c] shadow-[0_1px_3px_rgba(0,0,0,0.18)]"
        >
          <span className="truncate">{shown}</span>
        </span>
      )}
    </div>
  );
}

export type BadgePlate = { kind: "pill"; right: number };

/**
 * The clinic-name field on the hero's first screen. On a paid social visit the name rides on the sample video's
 * plate as it is typed (ClinicBadgeOverlay). Sent with a name, it goes on to the one-screen start
 * (/start?flow=fast, fast-start.tsx), which shows it on the sample again and carries it into the account:
 * counted as cta_clicked (where: hero_name). Sent empty, it moves to the landing's own preview (#try) as before
 * (try_clicked, where: hero_name).
 * Without JavaScript it is a plain link-like form to #try.
 */
export function HeroNameForm({
  locale,
  label,
  placeholder,
  cta,
  className = "",
}: {
  locale: string;
  label: string;
  placeholder: string;
  cta: string;
  className?: string;
}) {
  const [name, setName] = useState("");
  return (
    <form
      action="#try"
      className={className}
      data-hero-name
      onSubmit={(e) => {
        e.preventDefault();
        const v = name.trim();
        // A name: on to the one-screen start (fast-start.tsx), which carries it.
        if (v) {
          trackDv("cta_clicked", { locale, props: { where: "hero_name" } });
          carryName(v);
          window.location.assign(dvHref(fastStartHref(locale)));
          return;
        }
        trackDv("try_clicked", { locale, props: { where: "hero_name" } });
        const target = (v ? document.querySelector<HTMLElement>("[data-teaser-preview]") : null) ?? document.getElementById("try");
        if (!target) return;
        window.history.pushState(window.history.state, "", "#try");
        const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        // The preview phone in the middle of the screen: the visitor sees the name on the video, not only the form.
        target.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: v ? "center" : "start" });
        // Without a name, the preview's own field: ready to type.
        if (!v) document.querySelector<HTMLInputElement>("#try input[autocomplete='organization']")?.focus({ preventScroll: true });
      }}
    >
      <label className="dv-hero-name-label block text-sm font-semibold text-dv-ink" htmlFor="dv-hero-name">
        {label}
      </label>
      <div className="mt-1.5 flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
        {/* 16px on touch screens (iOS Safari zooms into smaller fields on focus), as the preview's own field. */}
        <input
          id="dv-hero-name"
          name="clinic"
          value={name}
          onChange={(e) => {
            const v = e.target.value.slice(0, 80);
            setName(v);
            // The plate over the hero video follows as the visitor types.
            window.dispatchEvent(new CustomEvent(HERO_TYPING_EVENT, { detail: v }));
          }}
          placeholder={placeholder}
          autoComplete="organization"
          enterKeyHint="go"
          className="dv-field mt-0 min-w-0 flex-1 text-base [@media(pointer:fine)]:text-sm"
        />
        <button type="submit" className="dv-btn dv-btn-primary shrink-0 text-balance px-6 py-3.5 text-base">
          {cta}
          <ArrowRight className="dv-nudge h-4 w-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}

/** The name for the next screen, beside what the preview left (colour, logo). */
export function carryName(name: string): void {
  try {
    let seed: Record<string, unknown> = {};
    try {
      const prev = JSON.parse(sessionStorage.getItem(TEASER_KEY) ?? "null");
      if (prev && typeof prev === "object" && !Array.isArray(prev)) seed = prev as Record<string, unknown>;
    } catch {}
    sessionStorage.setItem(TEASER_KEY, JSON.stringify({ ...seed, name: name.slice(0, 80) }));
  } catch {}
}
