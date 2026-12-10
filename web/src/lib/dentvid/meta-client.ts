import {
  FBC,
  FBP,
  clearMetaWithdrawalPending,
  fbcOf,
  fbclidFrom,
  metaAllowedUrl,
  metaCleanSearch,
  metaMayRun,
  metaPixelId,
  metaWithdrawalPending,
  readMetaClick,
  readMetaConsent,
  storeMetaClick,
  writeMetaWithdrawal,
  META_CLICK_KEY,
  type MetaSignal,
} from "./meta-ads";
import { metaOptedOut, metaPaidVisit, metaPrivacySignal, metaPromptRequired, readMetaNoPrompt, writeMetaNoPrompt, writeMetaOptOut } from "./meta-basis";
import { fetchDvGeo, type DvGeo } from "./geo-client";
import { isInternalClient } from "./internal-flag";

/**
 * The browser side of Meta measurement. Nothing here loads or sends anything
 * unless the pixel is configured, the visit may be measured (metaBasis), the
 * browser is not internal and the page is one the pixel may run on
 * (meta-ads.ts metaAllowedPath). docs/ADS_TRACKING.md §9.
 */

/**
 * Set by startMeta for this page load only: our server said the visitor is in
 * a country where the pixel runs without a prompt, on a visit from a Meta ad.
 */
let noPrompt = false;

/**
 * On what basis may this visit be measured with Meta, if at all?
 * - null: Global Privacy Control or Do Not Track is on, the visitor opted out
 *   or declined, or nothing allows it;
 * - "consent": the visitor accepted the prompt (browser and server events);
 * - "no_prompt": a visit from a Meta ad outside the prompt countries
 *   (legitimate interests): the pixel's browser events only.
 */
export function metaBasis(): "consent" | "no_prompt" | null {
  try {
    if (metaPrivacySignal() || metaOptedOut()) return null;
    const c = readMetaConsent();
    if (c) return c.v === "granted" ? "consent" : null;
    return noPrompt ? "no_prompt" : null;
  } catch {
    return null;
  }
}

type Fbq = ((...args: unknown[]) => void) & { queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown; callMethod?: (...a: unknown[]) => void; disablePushState?: boolean; allowDuplicatePageViews?: boolean };
type MetaWindow = Window & { fbq?: Fbq; _fbq?: Fbq };

export const META_SCRIPT_SRC = "https://connect.facebook.net/en_US/fbevents.js";

/**
 * Take the keys this site does not know out of the page address, so the pixel
 * (which sends the address with every event) never carries them: an ad link
 * with another tool's parameter no longer switches measurement off, and that
 * parameter still does not reach Meta. Allowed keys (fbclid, utm_*, the
 * funnel's own) stay; a private key is never touched (the pixel stays off).
 * True when the address is clean afterwards. The history entry's state is
 * kept, so Next's router is not disturbed. Never throws.
 */
export function cleanMetaAddress(w: Window = window): boolean {
  try {
    const loc = w.location;
    const clean = metaCleanSearch(loc.search ?? "");
    if (clean === null) return false;
    if (clean !== (loc.search ?? "")) w.history.replaceState(w.history.state, "", `${loc.pathname}${clean}${loc.hash ?? ""}`);
    // Read back: a browser that refused the rewrite keeps the pixel off.
    return metaAllowedUrl({ pathname: w.location.pathname, search: w.location.search ?? "" });
  } catch {
    return false;
  }
}

/**
 * May anything be sent to Meta from this page right now? The pixel sends the
 * page address and the referrer with every event, so both must pass the URL
 * rules (no app page, no demo token: security round 2026-12-02 M1). Keys this
 * site does not know are taken out of the address first (cleanMetaAddress),
 * and only once everything else allows the pixel.
 */
export function metaActive(w: Window = window, pixel = metaPixelId()): boolean {
  try {
    const referrer = typeof document === "undefined" ? "" : String(document.referrer ?? "");
    if (!pixel || metaBasis() === null || isInternalClient() || !metaMayRun(w.location, referrer, w.location.hostname)) return false;
    return cleanMetaAddress(w);
  } catch {
    return false;
  }
}

/**
 * Load Meta's pixel (once) and count this page view. Meta's standard loader,
 * written out: a queue stub, then fbevents.js. Its own history tracking is off
 * (we count page views ourselves, on allowed pages only), and so is its
 * automatic configuration (no button or page-metadata collection).
 */
export function loadMetaPixel(pixel = metaPixelId(), w: MetaWindow = window as MetaWindow, d: Document = document): boolean {
  if (!pixel || !metaActive(w, pixel)) return false;
  if (w.fbq) return true;
  const n = function (...args: unknown[]) {
    if (n.callMethod) n.callMethod(...args);
    else n.queue!.push(args);
  } as Fbq;
  n.push = n;
  n.loaded = true;
  n.version = "2.0";
  n.queue = [];
  // Before fbevents.js runs: no automatic PageView on pushState (Next's client navigation).
  n.disablePushState = true;
  n.allowDuplicatePageViews = true;
  w.fbq = n;
  w._fbq = n;
  const s = d.createElement("script");
  s.async = true;
  s.src = META_SCRIPT_SRC;
  d.head.appendChild(s);
  n("set", "autoConfig", false, pixel);
  n("init", pixel);
  n("track", "PageView");
  return true;
}

export type MetaStart = "loaded" | "prompt" | "off";

/**
 * A page load (meta-pixel-run.tsx): load the pixel, ask first, or do nothing.
 * - Global Privacy Control / Do Not Track, an opt-out, a decline, an internal
 *   browser, a page the pixel may not run on: nothing, and no prompt.
 * - Accepted before: the pixel loads.
 * - A visit from Facebook or Instagram (fbclid), or a later visit by a
 *   browser that came from one of our ads without a prompt: our server names
 *   the country (one request, shared with the price tags). Outside the prompt
 *   countries the pixel loads, but only for a visit from one of our ads
 *   (fbclid AND utm_medium=paid_social) or that browser's later visits; a
 *   bare fbclid (a post, a share) gets nothing there. In the prompt
 *   countries, or when the country is unknown or the request failed, a visit
 *   with fbclid is asked first and any other visit gets nothing.
 * Never throws.
 */
export async function startMeta(geo: () => Promise<DvGeo | null> = fetchDvGeo): Promise<MetaStart> {
  try {
    noPrompt = false;
    const pixel = metaPixelId();
    if (!pixel || isInternalClient() || metaPrivacySignal() || metaOptedOut()) return "off";
    const fbclid = fbclidFrom(window.location.search);
    const consent = readMetaConsent();
    if (consent?.v === "granted") {
      if (fbclid) storeMetaClick({ fbclid, at: Date.now() });
      return loadMetaPixel(pixel) ? "loaded" : "off";
    }
    if (consent?.v === "denied" || (!fbclid && !readMetaNoPrompt())) return "off";
    if (!metaMayRun(window.location, String(document.referrer ?? ""), window.location.hostname)) return "off";
    const g = await geo().catch(() => null);
    if (g?.country && !metaPromptRequired(g.country)) {
      // Asked again: the visitor may have opted out while the country was looked up.
      if (metaOptedOut() || readMetaConsent()) return "off";
      // Not from one of our ads (fbclid alone is any link on Facebook / Instagram) and no earlier ad visit: nothing.
      const paid = metaPaidVisit(window.location.search);
      if (!paid && !readMetaNoPrompt()) return "off";
      noPrompt = true;
      if (paid) writeMetaNoPrompt();
      return loadMetaPixel(pixel) ? "loaded" : "off";
    }
    return fbclid ? "prompt" : "off";
  } catch {
    return "off";
  }
}

/** A fresh event id, shared by the browser event and its server copy. */
export function newEventId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

/**
 * Send a standard event from the browser; returns its event id, or null when
 * nothing was sent. Never user data: the pixel is initialised without
 * advanced matching and the params never carry an email, a name or a phone
 * (CompleteRegistration goes with `{}`; its server copy, the only one with the
 * hashed email, waits until the address is confirmed: meta-server.ts).
 */
export function metaTrack(name: "PageView" | "ViewContent" | "Lead" | "CompleteRegistration", params: Record<string, string | number> = {}, eventId = newEventId()): string | null {
  try {
    const w = window as MetaWindow;
    if (!metaActive(w) || !w.fbq) return null;
    w.fbq("track", name, params, { eventID: eventId });
    return eventId;
  } catch {
    return null;
  }
}

function cookie(name: string): string | undefined {
  try {
    const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
    return m ? decodeURIComponent(m[1]) : undefined;
  } catch {
    return undefined;
  }
}

/** Meta's ids for this browser: the stored click (else the pixel's _fbc cookie) and _fbp. */
export function metaIds(): { fbc?: string; fbp?: string } {
  const click = readMetaClick();
  const fbc = click ? fbcOf(click) : cookie("_fbc");
  const fbp = cookie("_fbp");
  return { ...(fbc && FBC.test(fbc) ? { fbc } : {}), ...(fbp && FBP.test(fbp) ? { fbp } : {}) };
}

/**
 * What a sign-up carries (null without consent, so also for a visit measured
 * without a prompt): the consent and Meta's ids,
 * kept with the account for the server events sent once the address is
 * confirmed (CompleteRegistration) and at the first payment.
 */
export function metaSignal(eventId = newEventId()): MetaSignal | null {
  if (!metaActive() || metaBasis() !== "consent") return null;
  return { consent: "granted", eventId, ...metaIds() };
}

/**
 * Lead: the preview was started (a logo chosen or a clinic name typed). Once per tab. The browser event, plus its
 * server copy (same id) only after Accept: a visit measured without a prompt
 * sends nothing through our server.
 */
export function metaLead(): void {
  try {
    if (sessionStorage.getItem("dv-meta-lead")) return;
    const id = metaTrack("Lead", { content_name: "logo_preview" });
    if (!id) return;
    sessionStorage.setItem("dv-meta-lead", "1");
    if (metaBasis() !== "consent") return;
    const signal: MetaSignal = { consent: "granted", eventId: id, ...metaIds() };
    void fetch("/api/dentvideo/meta", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ event: "Lead", path: window.location.pathname, ...signal }),
      keepalive: true,
      credentials: "same-origin",
    }).catch(() => {});
  } catch {
    // never break the page
  }
}

export const META_SYNC_TIMEOUT_MS = 3_000;

/** "applied": the signed-in account has the withdrawal; "pending": not yet (signed out, or the server could not be reached). */
export type MetaWithdrawalSync = "none" | "applied" | "pending";

/**
 * DELETE /api/dentvideo/meta: the server deletes the SIGNED-IN caller's own
 * consent row and records the withdrawal on that account. 204 = done; 401
 * (signed out) or anything else = not done. Never throws.
 */
async function withdrawForAccount(): Promise<boolean> {
  try {
    const signal = typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(META_SYNC_TIMEOUT_MS) : undefined;
    const res = await fetch("/api/dentvideo/meta", { method: "DELETE", credentials: "same-origin", keepalive: true, ...(signal ? { signal } : {}) });
    return res.status === 204;
  } catch {
    return false;
  }
}

/**
 * A withdrawal made in this browser while signed out reaches the account:
 * called right after a sign-in, a sign-up or a password reset in this browser
 * (before the next screen, so before anything else can be sent for the
 * account), and on a page load with a session if an earlier try failed.
 * Security round 2026-12-02 M3b. Never throws.
 */
export async function syncMetaWithdrawal(): Promise<MetaWithdrawalSync> {
  if (!metaWithdrawalPending()) return "none";
  if (!(await withdrawForAccount())) return "pending";
  clearMetaWithdrawalPending();
  return "applied";
}

/**
 * Withdraw or opt out (privacy page §3): record it, switch Meta measurement
 * off in this browser until its site data is cleared (dv-meta-optout), stop
 * the pixel, remove its cookies and the click we held. Signed in, it reaches the account at once; signed out, at the next
 * sign-in or sign-up in this browser (syncMetaWithdrawal).
 */
export async function withdrawMetaConsent(): Promise<MetaWithdrawalSync> {
  noPrompt = false;
  writeMetaWithdrawal();
  writeMetaOptOut();
  try {
    localStorage.removeItem(META_CLICK_KEY);
  } catch {}
  try {
    (window as MetaWindow).fbq?.("consent", "revoke");
  } catch {}
  const host = window.location.hostname;
  const parent = host.split(".").slice(-2).join(".");
  for (const name of ["_fbp", "_fbc"]) {
    for (const domain of ["", `; domain=${host}`, `; domain=.${parent}`]) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
    }
  }
  // Sent even when this browser's storage is blocked (no mark could be kept): a signed-in account still gets it.
  if (!(await withdrawForAccount())) return "pending";
  clearMetaWithdrawalPending();
  return "applied";
}
