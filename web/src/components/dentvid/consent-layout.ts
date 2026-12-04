import { useLayoutEffect, useState, type RefObject } from "react";

/**
 * Where an ad-consent prompt sits (Meta's bar, the Google Ads card): it must not cover the page's main
 * button on screen. In Instagram's in-app browser (393 × 672) Meta's full bar hid 37 of the hero button's
 * 51 px, at 375 × 560 all of it; the Google card covered it in every language in Safari on an iPhone
 * (393 × 659). Full at the bottom; else the same full notice at the top, over the header (the first layer
 * keeps naming the cookies, the hashed email and the withdrawal: it is what the visitor consents to); only
 * if that still covers the button, compact at the top (the title, Details, Privacy and the two equal
 * buttons; the text stays for screen readers and one tap away). Mobile pass 2026-12-03.
 */
export const CONSENT_LAYOUTS = ["full", "top", "compact"] as const;
export type ConsentLayout = (typeof CONSENT_LAYOUTS)[number];
type Box = { top: number; bottom: number };

/** The next layout to try when the prompt (`bar`) covers the button, or null to keep this one. */
export function nextConsentLayout(layout: ConsentLayout, button: Box | null, bar: Box, vh: number): ConsentLayout | null {
  if (!button || button.bottom <= 0 || button.top >= vh) return null;
  if (button.bottom <= bar.top + 0.5 || button.top >= bar.bottom - 0.5) return null;
  return layout === "full" ? "top" : layout === "top" ? "compact" : null;
}

/** The first of the page's main buttons on screen. */
function buttonOnScreen(): Box | null {
  for (const el of document.querySelectorAll("main .dv-btn-primary")) {
    const r = el.getBoundingClientRect();
    if (r.height > 0 && r.bottom > 0 && r.top < window.innerHeight) return r;
  }
  return null;
}

/**
 * The bar's frame: flush with the bottom (`full`) or the top (`top`, `compact`) of a phone, a card in a corner from sm up.
 * At the top its lower edge fades out instead of casting a shadow: it ends wherever the page's first lines
 * happen to be (half an eyebrow line in Japanese at 375 × 560), and a hard edge showed cut letters.
 */
export function consentBarClass(layout: ConsentLayout): string {
  const edge =
    layout !== "full"
      ? "fixed inset-x-0 top-0 z-50 border-b pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-4 after:bg-gradient-to-b after:from-white after:to-white/0 sm:top-4 sm:after:hidden"
      : "fixed inset-x-0 bottom-0 z-50 border-t pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-6px_24px_rgba(0,0,0,0.08)] sm:bottom-4";
  return `${edge} border-dv-line bg-white px-4 sm:inset-x-auto sm:end-4 sm:max-w-md sm:rounded-2xl sm:border-0 sm:p-4 sm:shadow-lg sm:ring-1 sm:ring-dv-line`;
}

/** Accept and Decline: the same look and weight, each a full 44 px tap. */
export const CONSENT_BUTTON =
  "inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-white px-4 text-sm font-semibold text-dv-ink ring-1 ring-dv-edge transition hover:bg-dv-sand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dv-teal";

/** The prompt's layout, settled before its first paint (one step per pass); `settled` once it is final. */
export function useConsentLayout(ref: RefObject<HTMLElement | null>): { layout: ConsentLayout; settled: boolean } {
  const [layout, setLayout] = useState<ConsentLayout>("full");
  const [settled, setSettled] = useState(false);
  useLayoutEffect(() => {
    if (settled || !ref.current) return;
    const next = nextConsentLayout(layout, buttonOnScreen(), ref.current.getBoundingClientRect(), window.innerHeight);
    if (next) setLayout(next);
    else setSettled(true);
  }, [layout, settled, ref]);
  return { layout, settled };
}
