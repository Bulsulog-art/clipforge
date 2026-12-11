/**
 * Meta (Facebook / Instagram) ad measurement: the rules shared by the
 * browser (components/dentvid/meta-pixel*.tsx, lib/dentvid/meta-client), the
 * server (lib/dentvid/meta-capi, meta-server) and next.config's CSP.
 * Pure and dependency-free (next.config imports it). docs/ADS_TRACKING.md §9.
 *
 * Privacy rules (privacy policy §2–§5, §7, §8):
 * - the pixel is only considered for a visit from a Meta ad (fbclid in the
 *   URL). Where a prompt is needed (meta-basis.ts: the EU/EEA, the UK,
 *   Switzerland, Türkiye, Montenegro, an unknown country) nothing from Meta
 *   loads, no Meta cookie is set and no request goes to facebook.com /
 *   connect.facebook.net until the visitor accepts it. Elsewhere the pixel
 *   loads without one, only when the link also carries our ads'
 *   utm_medium=paid_social, browser events only; never with Global Privacy
 *   Control, Do Not Track, a decline or the visitor's opt-out;
 * - the answer is kept in this site's own storage (dv-meta-consent) and can be
 *   withdrawn on the privacy page; the click (fbclid) is kept only after
 *   Accept and for at most 90 days, as Google's click ids (ad-click.ts);
 * - internal browsers (owner, QA, e2e) never load the pixel;
 * - the pixel never loads on signed-in or per-clinic pages (the app, admin,
 *   approval and demo links), so no clinic name, video or URL of theirs can
 *   reach Meta;
 * - with NEXT_PUBLIC_META_PIXEL_ID unset all of this is off: no prompt, no
 *   script, no CSP host, no server call.
 */

/** A Meta pixel (dataset) id: digits only. */
const PIXEL_ID = /^\d{6,20}$/;

/** The configured pixel id, or null (unset or malformed = everything off). Inlined into the browser bundle at build. */
export function metaPixelId(raw: string | undefined = process.env.NEXT_PUBLIC_META_PIXEL_ID): string | null {
  const v = (raw ?? "").trim();
  return PIXEL_ID.test(v) ? v : null;
}

/**
 * The CSP additions the pixel needs, only when it is configured: the loader
 * and its config script (connect.facebook.net), and the event beacon, sent as
 * an image or a fetch / sendBeacon to www.facebook.com/tr. Nothing else.
 */
export function metaCspHosts(pixel: string | undefined = process.env.NEXT_PUBLIC_META_PIXEL_ID): { script: string; img: string; connect: string } {
  if (!metaPixelId(pixel)) return { script: "", img: "", connect: "" };
  return { script: "https://connect.facebook.net", img: "https://www.facebook.com", connect: "https://www.facebook.com" };
}

export const META_CONSENT_KEY = "dv-meta-consent";
export const META_CLICK_KEY = "dv-meta-click";
/** Once a browser Purchase/Lead with this id was sent (never twice from one browser). */
export const META_SENT_PREFIX = "dv-meta-sent:";

/** An answer to the prompt is kept this long; after it, the next ad visit asks again. */
export const META_CONSENT_TTL_MS = 180 * 86_400_000;
/** The click (fbclid) is kept 90 days, as Google's (ad-click.ts CLICK_TTL_MS). */
export const META_CLICK_TTL_MS = 90 * 86_400_000;

/**
 * The visitor's answer in this browser. `w`: a withdrawal made on the privacy
 * page that has not reached an account yet (made while signed out, or the
 * server could not be reached). It is applied to the account at the next
 * sign-in or sign-up in this browser (meta-client syncMetaWithdrawal;
 * security round 2026-12-02 M3b), then dropped; the "denied" answer stays.
 */
export type MetaConsent = { v: "granted" | "denied"; at: number; w?: true };
export type MetaClick = { fbclid: string; at: number };

/** fbclid values are URL-safe; real ones are ~60–250 characters. */
export const FBCLID = /^[A-Za-z0-9_.-]{8,500}$/;
/** _fbc: fb.<subdomain index>.<ms>.<fbclid>. */
export const FBC = /^fb\.\d\.\d{10,13}\.[A-Za-z0-9_.-]{8,500}$/;
/** _fbp: fb.<subdomain index>.<ms>.<random>. */
export const FBP = /^fb\.\d\.\d{10,13}\.[A-Za-z0-9_.-]{4,100}$/;
/** Event ids we make (crypto.randomUUID, or the purchase hash). */
export const META_EVENT_ID = /^[A-Za-z0-9._-]{8,80}$/;

/** The fbclid in a landing URL's query, if any. */
export function fbclidFrom(search: string): string | null {
  try {
    const v = new URLSearchParams(search).get("fbclid")?.trim();
    return v && FBCLID.test(v) ? v : null;
  } catch {
    return null;
  }
}

/** Meta's _fbc format for a click first seen at `at`. */
export function fbcOf(click: MetaClick): string {
  return `fb.1.${Math.round(click.at)}.${click.fbclid}`;
}

/**
 * Pages where the pixel never loads: signed-in and per-clinic pages (the app,
 * admin, approval links, personal demo links, posting, password reset) and
 * dev benches. On dentvideo.com ("/app", "/tr/d/…") and under /dentvideo on
 * the app host.
 */
const BLOCKED = /^(?:\/dentvideo)?(?:\/[a-z]{2})?\/(?:app|admin|approve|d|post|reset|dev|preview-demo|account-deleted|verify-email|demo)(?:\/|$)/;

export function metaAllowedPath(pathname: string): boolean {
  return !BLOCKED.test(pathname || "/");
}

/**
 * Query keys a page may carry while the pixel runs. Meta's pixel sends the
 * whole page address (dl) and the referrer (rl) with every event, so every
 * key is judged (security round 2026-12-02 M1):
 *
 * - QUERY_OK: the ad networks' and the funnel's own keys. They stay in the
 *   address. Besides fbclid and utm_* these are the keys Meta's "URL
 *   parameters" field is filled with from its dynamic values ({{campaign.id}},
 *   {{adset.id}}, {{ad.id}}, their names, {{placement}}, {{site_source_name}}),
 *   and the ids Facebook and Instagram add to a shared link (igshid, igsh,
 *   mibextid). None of them names a clinic or a person.
 * - QUERY_PRIVATE: keys this site (or a signed link) uses for a token, a code
 *   or an address: a personal demo link's token (/start?demo=…), a posting or
 *   reset link's token. The page needs them, so they stay, and the pixel stays
 *   off on that page.
 * - anything else: a key this site does not read (another tool's click id, a
 *   link shortener's tag). It no longer switches the pixel off, and it still
 *   never reaches Meta: the browser takes it out of the address before the
 *   pixel loads or sends anything (meta-client cleanMetaAddress); where that
 *   cannot be done, the pixel stays off as before.
 *
 * A new query key read by a page the pixel may run on must be added to one of
 * the two lists (meta-query-keys.test.ts reads the pages and fails otherwise):
 * left out, it would be taken out of the address for measured visitors.
 */
const QUERY_OK =
  /^(?:fbclid|utm_[a-z_]{1,20}|gclid|gbraid|wbraid|lang|mode|step|next|plan|flow|billing|payment|campaign_id|adset_id|ad_id|campaign_name|adset_name|ad_name|placement|site_source_name|h_ad_id|igshid|igsh|mibextid)$/;
const QUERY_PRIVATE = /^(?:demo|dv_internal|t|v|token|token_hash|access_token|refresh_token|sig|signature|code|otp|key|secret|session|auth|invite|email|e|mail|phone|name|clinic|clinic_id|owner_id|user|user_id|uid|id)$/i;

/** "ok": only allowed keys. "private": a token or personal key (the pixel stays off). "foreign": other keys, to be taken out first. */
export type MetaQueryVerdict = "ok" | "private" | "foreign";

export function metaQueryVerdict(search: string): MetaQueryVerdict {
  try {
    let verdict: MetaQueryVerdict = "ok";
    for (const key of new URLSearchParams(search).keys()) {
      if (QUERY_OK.test(key)) continue;
      if (QUERY_PRIVATE.test(key)) return "private";
      verdict = "foreign";
    }
    return verdict;
  } catch {
    return "private";
  }
}

/** The query with every key that is not allowed taken out ("" or "?a=b"); null when it carries a private key (nothing is rewritten). */
export function metaCleanSearch(search: string): string | null {
  try {
    if (metaQueryVerdict(search) === "private") return null;
    const q = new URLSearchParams(search);
    for (const key of [...new Set(q.keys())]) if (!QUERY_OK.test(key)) q.delete(key);
    const out = q.toString();
    return out ? `?${out}` : "";
  } catch {
    return null;
  }
}

/** One of this site's own hosts (the referrer rules apply to them only). */
function ourHost(h: string, host: string): boolean {
  return h === host || h === "dentvideo.com" || h.endsWith(".dentvideo.com") || h === "clipforge.bulsulabs.com";
}

/**
 * The referrer may be sent: empty, another site's address (theirs, not ours),
 * or one of this site's pages that passes the path rule and carries only
 * allowed keys. A referrer cannot be rewritten, so a foreign key in it keeps
 * the pixel off, like a private one. An unreadable referrer: off.
 */
function referrerAllowed(referrer: string, host: string): boolean {
  if (!referrer) return true;
  try {
    const r = new URL(referrer);
    if (!ourHost(r.hostname.toLowerCase(), host)) return true;
    return metaAllowedPath(r.pathname) && metaQueryVerdict(r.search) === "ok";
  } catch {
    return false;
  }
}

/**
 * May the pixel run on this page exactly as its address stands? Its path is
 * allowed, its query has only allowed keys, and the referrer, when it is one
 * of this site's own pages, passes the same rules (a visitor coming from
 * /d/<token> would otherwise send that address to Meta as the referrer).
 */
export function metaAllowedUrl(loc: { pathname: string; search?: string }, referrer = "", host = ""): boolean {
  return metaAllowedPath(loc.pathname) && metaQueryVerdict(loc.search ?? "") === "ok" && referrerAllowed(referrer, host);
}

/**
 * Could the pixel run on this page once foreign keys are out of its address?
 * As metaAllowedUrl, but a key this site does not know is not a refusal: only
 * a private key, a blocked path or a referrer that fails is.
 */
export function metaMayRun(loc: { pathname: string; search?: string }, referrer = "", host = ""): boolean {
  return metaAllowedPath(loc.pathname) && metaQueryVerdict(loc.search ?? "") !== "private" && referrerAllowed(referrer, host);
}

/** A stored answer, checked: right shape, not from the future, not expired. */
export function validConsent(v: unknown, now = Date.now()): MetaConsent | null {
  if (!v || typeof v !== "object") return null;
  const c = v as Record<string, unknown>;
  if (c.v !== "granted" && c.v !== "denied") return null;
  if (typeof c.at !== "number" || !Number.isFinite(c.at) || c.at > now + 10 * 60_000 || now - c.at > META_CONSENT_TTL_MS) return null;
  return { v: c.v, at: c.at, ...(c.v === "denied" && c.w === true ? { w: true as const } : {}) };
}

/** A stored click, checked (90 days). */
export function validMetaClick(v: unknown, now = Date.now()): MetaClick | null {
  if (!v || typeof v !== "object") return null;
  const c = v as Record<string, unknown>;
  if (typeof c.fbclid !== "string" || !FBCLID.test(c.fbclid)) return null;
  if (typeof c.at !== "number" || !Number.isFinite(c.at) || c.at > now + 10 * 60_000 || now - c.at > META_CLICK_TTL_MS) return null;
  return { fbclid: c.fbclid, at: Math.min(c.at, now) };
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function local(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function readJson<T>(s: Store | null, key: string, check: (v: unknown) => T | null): T | null {
  try {
    const raw = s?.getItem(key);
    if (!raw) return null;
    const v = check(JSON.parse(raw));
    if (!v) s?.removeItem(key);
    return v;
  } catch {
    return null;
  }
}

export function readMetaConsent(s: Store | null = local(), now = Date.now()): MetaConsent | null {
  return readJson(s, META_CONSENT_KEY, (v) => validConsent(v, now));
}

/** True only for a stored, unexpired Accept. */
export function metaConsentGranted(s: Store | null = local(), now = Date.now()): boolean {
  return readMetaConsent(s, now)?.v === "granted";
}

export function readMetaClick(s: Store | null = local(), now = Date.now()): MetaClick | null {
  return readJson(s, META_CLICK_KEY, (v) => validMetaClick(v, now));
}

/** Record the answer. A decline (or a withdrawal) also drops the click we held. */
export function writeMetaConsent(v: MetaConsent["v"], s: Store | null = local(), now = Date.now()): void {
  try {
    s?.setItem(META_CONSENT_KEY, JSON.stringify({ v, at: now }));
    if (v === "denied") s?.removeItem(META_CLICK_KEY);
  } catch {
    // storage blocked: nothing is kept, so the pixel will not load on the next page either
  }
}

/**
 * Withdraw (privacy page §3): the answer becomes "denied", the click goes, and
 * the withdrawal is marked for the account (`w`) until the server confirms it
 * reached one (clearMetaWithdrawalPending).
 */
export function writeMetaWithdrawal(s: Store | null = local(), now = Date.now()): void {
  try {
    s?.setItem(META_CONSENT_KEY, JSON.stringify({ v: "denied", at: now, w: true }));
    s?.removeItem(META_CLICK_KEY);
  } catch {
    // storage blocked: the withdrawal still reaches a signed-in account (meta-client withdrawMetaConsent)
  }
}

/** A withdrawal made in this browser that has not reached an account yet. */
export function metaWithdrawalPending(s: Store | null = local(), now = Date.now()): boolean {
  return readMetaConsent(s, now)?.w === true;
}

/** The account has the withdrawal: keep the "denied" answer, drop the mark. */
export function clearMetaWithdrawalPending(s: Store | null = local(), now = Date.now()): void {
  const c = readMetaConsent(s, now);
  if (!c?.w) return;
  try {
    s?.setItem(META_CONSENT_KEY, JSON.stringify({ v: "denied", at: c.at }));
  } catch {
    // storage blocked
  }
}

/** Keep the click, only with consent (a newer click replaces an older one). */
export function storeMetaClick(click: MetaClick, s: Store | null = local(), now = Date.now()): void {
  try {
    if (metaConsentGranted(s, now) && validMetaClick(click, now)) s?.setItem(META_CLICK_KEY, JSON.stringify(click));
  } catch {
    // storage blocked
  }
}

/**
 * What the browser sends with a sign-up (and the Lead call) so the server can
 * report the same event to the Conversions API: only after Accept (never for
 * a visit measured without a prompt).
 */
export type MetaSignal = { consent: "granted"; eventId: string; fbc?: string; fbp?: string };

/** A posted signal, checked; null when absent, malformed or without consent. */
export function validMetaSignal(v: unknown): MetaSignal | null {
  if (!v || typeof v !== "object") return null;
  const s = v as Record<string, unknown>;
  if (s.consent !== "granted") return null;
  if (typeof s.eventId !== "string" || !META_EVENT_ID.test(s.eventId)) return null;
  const fbc = typeof s.fbc === "string" && FBC.test(s.fbc) ? s.fbc : undefined;
  const fbp = typeof s.fbp === "string" && FBP.test(s.fbp) ? s.fbp : undefined;
  return { consent: "granted", eventId: s.eventId, ...(fbc ? { fbc } : {}), ...(fbp ? { fbp } : {}) };
}
