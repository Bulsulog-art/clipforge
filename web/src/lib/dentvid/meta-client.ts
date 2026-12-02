import { FBC, FBP, fbcOf, metaAllowedUrl, metaConsentGranted, metaPixelId, readMetaClick, writeMetaConsent, META_CLICK_KEY, type MetaSignal } from "./meta-ads";
import { isInternalBrowser } from "./internal-flag";

/**
 * The browser side of Meta measurement. Nothing here loads or sends anything
 * unless the pixel is configured, the visitor accepted the prompt, the
 * browser is not internal and the page is one the pixel may run on
 * (meta-ads.ts metaAllowedPath). docs/ADS_TRACKING.md §9.
 */

type Fbq = ((...args: unknown[]) => void) & { queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown; callMethod?: (...a: unknown[]) => void; disablePushState?: boolean; allowDuplicatePageViews?: boolean };
type MetaWindow = Window & { fbq?: Fbq; _fbq?: Fbq };

export const META_SCRIPT_SRC = "https://connect.facebook.net/en_US/fbevents.js";

/**
 * May anything be sent to Meta from this page right now? The pixel sends the
 * page address and the referrer with every event, so both must pass
 * metaAllowedUrl (no app page, no demo token: security round 2026-12-02 M1).
 */
export function metaActive(w: Window = window, pixel = metaPixelId()): boolean {
  try {
    const referrer = typeof document === "undefined" ? "" : String(document.referrer ?? "");
    return !!pixel && metaConsentGranted() && !isInternalBrowser() && metaAllowedUrl(w.location, referrer, w.location.hostname);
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

/** A fresh event id, shared by the browser event and its server copy. */
export function newEventId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

/** Send a standard event from the browser; returns its event id, or null when nothing was sent. */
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

/** What a sign-up carries for the server's CompleteRegistration (null without consent). */
export function metaSignal(eventId = newEventId()): MetaSignal | null {
  if (!metaActive()) return null;
  return { consent: "granted", eventId, ...metaIds() };
}

/** Lead: a logo preview was made. Browser event plus its server copy (same id). Once per tab. */
export function metaLead(): void {
  try {
    if (sessionStorage.getItem("dv-meta-lead")) return;
    const id = metaTrack("Lead", { content_name: "logo_preview" });
    if (!id) return;
    sessionStorage.setItem("dv-meta-lead", "1");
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

/** Withdraw: record the answer, stop the pixel, remove its cookies and the click we held. */
export function withdrawMetaConsent(): void {
  writeMetaConsent("denied");
  try {
    localStorage.removeItem(META_CLICK_KEY);
  } catch {}
  try {
    (window as MetaWindow).fbq?.("consent", "revoke");
  } catch {}
  // Signed in: the Meta ids stored with this account go too (the server deletes only the caller's own row).
  void fetch("/api/dentvideo/meta", { method: "DELETE", credentials: "same-origin", keepalive: true }).catch(() => {});
  const host = window.location.hostname;
  const parent = host.split(".").slice(-2).join(".");
  for (const name of ["_fbp", "_fbc"]) {
    for (const domain of ["", `; domain=${host}`, `; domain=.${parent}`]) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
    }
  }
}
