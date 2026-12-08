/**
 * Meta ad measurement: when the pixel may run without a prompt, and when it
 * may not run at all (docs/ADS_TRACKING.md §9, privacy policy §3, §4, §8).
 * Browser-side and pure; loaded only with the pixel's own code (meta-client)
 * and the privacy page's control, never with the app.
 *
 * - In the EU/EEA, the UK (with Gibraltar, Jersey, Guernsey and the Isle of
 *   Man), Switzerland, Türkiye and Montenegro, and when the country is
 *   unknown, a visit from a Meta ad is asked first (metaPromptRequired).
 * - Elsewhere (e.g. the US) the pixel loads without a prompt, and only for a
 *   visit from one of our ads (metaPaidVisit: fbclid and
 *   utm_medium=paid_social, which every ad of ours carries) (legitimate
 *   interests, as Google's click ids: ad-click.ts), browser events only: no
 *   Conversions API copy, no hashed email, nothing stored with the account.
 *   The browser remembers the ad visit, not the click id, for 90 days.
 * - Never with Global Privacy Control or Do Not Track on, and never once the
 *   visitor opted out on the privacy page (kept until the site data is cleared).
 */

import { consentRequired } from "./ad-click";
import { META_CLICK_TTL_MS, fbclidFrom } from "./meta-ads";

/** "1": the visitor switched Meta ad measurement off on the privacy page. No expiry. */
export const META_OPTOUT_KEY = "dv-meta-optout";
/** { at }: this browser came from a Meta ad in a country where the pixel runs without a prompt (90 days). */
export const META_NO_PROMPT_KEY = "dv-meta-li";

/**
 * Countries that keep the prompt although the Google click-id rule
 * (ad-click.ts CONSENT_COUNTRIES) does not list them. Türkiye: the pixel
 * sets advertising cookies and sends data abroad, which the privacy policy
 * rests on explicit consent (KVKK md. 9). Montenegro: where the company is
 * established and whose law the privacy policy applies. Gibraltar, Jersey,
 * Guernsey and the Isle of Man: not "GB" in an IP database, with data
 * protection and cookie rules modelled on the UK's.
 */
export const META_PROMPT_EXTRA: ReadonlySet<string> = new Set(["TR", "ME", "GI", "JE", "GG", "IM"]);

/** Must a visitor from this country (ISO code; unknown = yes) accept the prompt before the pixel loads? */
export function metaPromptRequired(country: string | null | undefined): boolean {
  return consentRequired(country) || META_PROMPT_EXTRA.has((country ?? "").trim().toUpperCase());
}

/** What every ad of ours carries in its link (docs/META_LAUNCH.md "URL parameters"). */
export const META_PAID_MEDIUM = "paid_social";

/**
 * Is this landing URL a visit from one of OUR ads? Meta adds fbclid to every
 * link clicked on Facebook or Instagram, also in posts and shares, so fbclid
 * alone does not say "ad". Only this may start the pixel without a prompt
 * (the privacy policy says: only for visitors who come from one of our ads).
 */
export function metaPaidVisit(search: string): boolean {
  try {
    return !!fbclidFrom(search) && new URLSearchParams(search).get("utm_medium")?.trim().toLowerCase() === META_PAID_MEDIUM;
  } catch {
    return false;
  }
}

/**
 * The browser says "do not sell or share / do not track": Global Privacy
 * Control or Do Not Track. The pixel then never loads and no prompt is shown.
 */
export function metaPrivacySignal(nav?: unknown, win?: unknown): boolean {
  try {
    const n = (nav ?? (typeof navigator === "undefined" ? undefined : navigator)) as { globalPrivacyControl?: unknown; doNotTrack?: unknown; msDoNotTrack?: unknown } | undefined;
    const w = (win ?? (typeof window === "undefined" ? undefined : window)) as { doNotTrack?: unknown } | undefined;
    const on = (v: unknown) => v === "1" || v === "yes";
    return n?.globalPrivacyControl === true || on(n?.doNotTrack) || on(n?.msDoNotTrack) || on(w?.doNotTrack);
  } catch {
    return false;
  }
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function local(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Opted out on the privacy page. Storage that cannot be read counts as opted
 * out: an opt-out could not have been kept there, so the pixel stays off.
 */
export function metaOptedOut(s: Store | null = local()): boolean {
  try {
    return !s || s.getItem(META_OPTOUT_KEY) === "1";
  } catch {
    return true;
  }
}

/** Switch Meta ad measurement off in this browser, until its site data is cleared. */
export function writeMetaOptOut(s: Store | null = local()): void {
  try {
    s?.setItem(META_OPTOUT_KEY, "1");
    s?.removeItem(META_NO_PROMPT_KEY);
  } catch {
    // storage blocked: metaOptedOut then reads as opted out anyway
  }
}

/** Did this browser come from a Meta ad, without a prompt, in the last 90 days? */
export function readMetaNoPrompt(s: Store | null = local(), now = Date.now()): { at: number } | null {
  try {
    const raw = s?.getItem(META_NO_PROMPT_KEY);
    if (!raw) return null;
    const at = (JSON.parse(raw) as { at?: unknown } | null)?.at;
    if (typeof at === "number" && Number.isFinite(at) && at <= now + 10 * 60_000 && now - at <= META_CLICK_TTL_MS) return { at };
    s?.removeItem(META_NO_PROMPT_KEY);
    return null;
  } catch {
    return null;
  }
}

/** Remember the ad visit (a newer one restarts the 90 days). Only the time: the click id is not kept without consent. */
export function writeMetaNoPrompt(s: Store | null = local(), now = Date.now()): void {
  try {
    s?.setItem(META_NO_PROMPT_KEY, JSON.stringify({ at: now }));
  } catch {
    // storage blocked
  }
}
