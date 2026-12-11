/**
 * Rate limiting: a sliding-window counter over any counter store (Redis in
 * production, an in-memory map in tests and in the middleware).
 *
 * Sliding window counter (the Cloudflare/Figma approximation): the window is
 * split into fixed buckets; the estimate is this bucket's count plus the
 * previous bucket's count weighted by how much of it still overlaps the
 * window. Two keys per (subject, rule), O(1) per request, and no burst of 2×
 * the limit at a bucket edge as a plain fixed window allows.
 *
 * Requests that are refused still count, so a client hammering a limited
 * route keeps itself limited instead of getting a fresh allowance each
 * window edge.
 *
 * This module is pure (no Redis, no Next imports) so it runs in the Edge
 * middleware, the Node routes and vitest alike.
 */

export type Rule = {
  /** Requests allowed per window. */
  limit: number;
  /** Window length in seconds. */
  windowSec: number;
};

export interface CounterStore {
  /** Atomically add 1 to `key` (creating it at 0) and make it expire after `ttlSec`. Returns the new value. */
  incr(key: string, ttlSec: number): Promise<number>;
  /** The current value of `key`, 0 when missing. */
  get(key: string): Promise<number>;
}

export type LimitResult = { ok: boolean; remaining: number; retryAfterSec: number };

export async function slidingWindow(store: CounterStore, key: string, rule: Rule, nowMs = Date.now()): Promise<LimitResult> {
  const win = rule.windowSec * 1000;
  const bucket = Math.floor(nowMs / win);
  const into = (nowMs % win) / win; // 0..1 through the current bucket
  const [curr, prev] = await Promise.all([
    store.incr(`${key}:${bucket}`, rule.windowSec * 2),
    store.get(`${key}:${bucket - 1}`),
  ]);
  const estimate = prev * (1 - into) + curr;
  if (estimate <= rule.limit) {
    return { ok: true, remaining: Math.max(0, Math.floor(rule.limit - estimate)), retryAfterSec: 0 };
  }
  // When does the estimate fall back under the limit? If this bucket alone
  // is over, not before the next bucket; otherwise as the previous bucket's
  // weight decays.
  let waitMs: number;
  if (curr > rule.limit || prev === 0) waitMs = win - (nowMs % win);
  else waitMs = Math.min(win - (nowMs % win), ((estimate - rule.limit) / prev) * win);
  return { ok: false, remaining: 0, retryAfterSec: Math.max(1, Math.ceil(waitMs / 1000)) };
}

export type Check = { key: string; rule: Rule };

/**
 * Run several limits for one request (per IP, per account, global). All are
 * counted; the request passes only if every one passes. The longest wait wins.
 */
export async function checkAll(store: CounterStore, checks: Check[], nowMs = Date.now()): Promise<LimitResult> {
  const results = await Promise.all(checks.map((c) => slidingWindow(store, c.key, c.rule, nowMs)));
  const failed = results.filter((r) => !r.ok);
  if (!failed.length) return { ok: true, remaining: Math.min(...results.map((r) => r.remaining)), retryAfterSec: 0 };
  return { ok: false, remaining: 0, retryAfterSec: Math.max(...failed.map((r) => r.retryAfterSec)) };
}

/** An in-memory store: tests, and the single-process middleware limiter. Bounded so it cannot grow without end. */
export class MemoryStore implements CounterStore {
  private map = new Map<string, { n: number; exp: number }>();
  constructor(private maxKeys = 50_000, private now: () => number = Date.now) {}

  async incr(key: string, ttlSec: number): Promise<number> {
    return this.incrSync(key, ttlSec);
  }

  incrSync(key: string, ttlSec: number): number {
    const t = this.now();
    const e = this.map.get(key);
    const n = e && e.exp > t ? e.n + 1 : 1;
    this.map.set(key, { n, exp: t + ttlSec * 1000 });
    if (this.map.size > this.maxKeys) this.prune(t);
    return n;
  }

  async get(key: string): Promise<number> {
    return this.getSync(key);
  }

  getSync(key: string): number {
    const e = this.map.get(key);
    return e && e.exp > this.now() ? e.n : 0;
  }

  get size(): number {
    return this.map.size;
  }

  private prune(t: number) {
    for (const [k, v] of this.map) if (v.exp <= t) this.map.delete(k);
    // Still too big (a flood of distinct keys): drop the oldest insertions.
    if (this.map.size > this.maxKeys) {
      let drop = this.map.size - Math.floor(this.maxKeys * 0.9);
      for (const k of this.map.keys()) {
        if (drop-- <= 0) break;
        this.map.delete(k);
      }
    }
  }
}

/**
 * The client's IP as seen by our reverse proxy.
 *
 * - `cf-connecting-ip` only when TRUST_CF_CONNECTING_IP=1, i.e. once the
 *   origin accepts traffic from Cloudflare only (otherwise anyone can send
 *   the header and pick their own bucket).
 * - the LAST x-forwarded-for hop: the one our proxy appended; the first
 *   entries are whatever the client sent.
 * - else `x-real-ip` (no proxy that appends, e.g. a local run).
 *
 * The same rule as geo-ip.ts clientIpForGeo. `x-real-ip` used to come first:
 * Traefik sets it to the peer only for an untrusted peer; with
 * forwardedHeaders.insecure (or a broad trustedIPs) it keeps the value the
 * client sent, and every per-IP limit (sign-in, sign-up, codes, resets)
 * became a fresh bucket per request (security round night 3, S2).
 */
export function clientIp(h: { get(name: string): string | null }, env: Record<string, string | undefined> = process.env): string {
  if (env.TRUST_CF_CONNECTING_IP === "1") {
    const cf = h.get("cf-connecting-ip")?.trim();
    if (cf) return cf;
  }
  const xff = h.get("x-forwarded-for");
  if (xff) {
    const hops = xff.split(",").map((s) => s.trim()).filter(Boolean);
    if (hops.length) return hops[hops.length - 1];
  }
  const real = h.get("x-real-ip")?.trim();
  if (real) return real;
  return "unknown";
}

const MIN = 60;
const HOUR = 3600;
const DAY = 86400;

/**
 * Every per-route limit in one place (see docs/SECURITY.md). Generous for a
 * real clinic, tight for a script. Keys: rl:<name>:<ip|user|clinic|global>:<id>.
 */
export const LIMITS = {
  // Creating accounts. Per IP (and per /24 or /64 network) is the brake on bot
  // sign-ups; the global ceiling is only a backstop against a distributed
  // flood — set high so one attacker cannot lock real clinics out (it used to
  // be 200/h, which a few hundred proxies could exhaust all day).
  // Optional Turnstile (lib/dentvid/turnstile) adds a human check on top.
  signupIp: { limit: 5, windowSec: 10 * MIN },
  signupIpDay: { limit: 10, windowSec: DAY },
  signupNetDay: { limit: 40, windowSec: DAY },
  signupEmail: { limit: 3, windowSec: HOUR },
  signupGlobal: { limit: 1500, windowSec: HOUR },
  // "Forgot password" mail per address; a repeated sign-up for an existing
  // DentVideo address mails the same link and counts here too.
  resetEmail: { limit: 3, windowSec: HOUR },
  resetEmailDay: { limit: 6, windowSec: DAY },
  // Email ownership codes (lib/dentvid/verify-email): each send is an email,
  // each confirm a guess at a 6-digit code (5 tries per code on top of this).
  verifySendUser: { limit: 6, windowSec: HOUR },
  verifySendEmail: { limit: 4, windowSec: HOUR },
  verifySendEmailDay: { limit: 10, windowSec: DAY },
  verifySendIp: { limit: 20, windowSec: HOUR },
  verifySendGlobal: { limit: 300, windowSec: HOUR },
  verifyConfirmUser: { limit: 15, windowSec: 10 * MIN },
  verifyConfirmIp: { limit: 60, windowSec: 10 * MIN },
  verifyChangeUser: { limit: 3, windowSec: HOUR },
  // Opens a Dodo checkout session (an outbound API call each).
  checkoutUser: { limit: 10, windowSec: 10 * MIN },
  checkoutIp: { limit: 30, windowSec: HOUR },
  // Queues a recording job (transcription + render). The worker's spend guard has the hard caps.
  recordingUser: { limit: 6, windowSec: HOUR },
  recordingUserDay: { limit: 5, windowSec: DAY },
  // Background photos → a re-render with TTS.
  restyleUser: { limit: 6, windowSec: 10 * MIN },
  restyleUserDay: { limit: 10, windowSec: DAY },
  // "Make this week" button.
  weekUser: { limit: 10, windowSec: HOUR },
  // Approve / reject an item (cheap DB write).
  itemsUser: { limit: 120, windowSec: 10 * MIN },
  // "Suggest a topic" (a DB row; the clinic can have 5 waiting at most) and its list.
  // Picking five topic ideas, taking one back and picking another is one sitting (2026-12-06): the
  // hourly limit covers that; the 5-waiting cap is what bounds the rows.
  topicRequestUser: { limit: 20, windowSec: HOUR },
  topicRequestUserDay: { limit: 40, windowSec: DAY },
  // "Show all photos" under one video: a single owner-scoped read.
  photosListUser: { limit: 60, windowSec: 10 * MIN },
  // "Who chooses the topics?" and the topics to leave out: one small row per clinic.
  topicPrefsUser: { limit: 30, windowSec: HOUR },
  // The week's posting times as a calendar file: a read of at most seven rows.
  calendarUser: { limit: 60, windowSec: HOUR },
  // The numbers a clinic types in for a posted video: one small row per video.
  postResultsUser: { limit: 120, windowSec: HOUR },
  // The second recipient of the Monday email: each change sends one confirmation email to a new address.
  recipientUser: { limit: 6, windowSec: HOUR },
  recipientUserDay: { limit: 12, windowSec: 24 * HOUR },
  // The confirm / stop links in the second recipient's emails (signed, no login).
  recipientLinkIp: { limit: 30, windowSec: 10 * MIN },
  // The clinic's own caption text: a few saves per video while wording it; the checks are code, no model.
  captionEditUser: { limit: 40, windowSec: 10 * MIN },
  // "Ask for a change" queues a paid re-make of one video: 3 a week per clinic is the
  // real cap (route + worker spend guard); these only stop a script hammering the route.
  changeRequestUser: { limit: 6, windowSec: 10 * MIN },
  changeRequestUserDay: { limit: 10, windowSec: DAY },
  // A subtitle file is built from stored cues (one DB read).
  subtitlesUser: { limit: 60, windowSec: 10 * MIN },
  // A signed upload URL (logo / recording): lists the owner folder for the quota.
  uploadUrlUser: { limit: 30, windowSec: 10 * MIN },
  // Save the clinic profile (DB write + storage).
  clinicUser: { limit: 30, windowSec: 10 * MIN },
  // Self-serve account (DentVideo settings): billing portal / plan change call Dodo;
  // an export signs a URL for every stored file; deletion is rare by nature.
  billingUser: { limit: 10, windowSec: 10 * MIN },
  accountExportUser: { limit: 3, windowSec: HOUR },
  accountExportUserDay: { limit: 10, windowSec: DAY },
  accountDeleteUser: { limit: 5, windowSec: HOUR },
  // The iPhone app (api/dentvideo/mobile/v1): password sign-in per IP and per address (a brake on
  // guessing; Liman has its own limits behind it), token refresh per IP, device registration per user.
  mobileSignInIp: { limit: 10, windowSec: 10 * MIN },
  mobileSignInEmail: { limit: 5, windowSec: 10 * MIN },
  mobileSignInEmailDay: { limit: 30, windowSec: DAY },
  mobileRefreshIp: { limit: 60, windowSec: 10 * MIN },
  mobileReadUser: { limit: 240, windowSec: 10 * MIN },
  mobileDevicesUser: { limit: 20, windowSec: 10 * MIN },
  // Worker → "your week is ready" email. Even a leaked token cannot mail-bomb.
  notifyClinic: { limit: 6, windowSec: HOUR },
  notifyGlobal: { limit: 300, windowSec: HOUR },
  // Owner admin panel actions (api/dentvideo/admin/action): a human clicking, never a script.
  adminAction: { limit: 30, windowSec: 10 * 60 },
  // First-party funnel events (POST /api/dentvideo/event): a few per page view
  // (landing_view, preview_started, a preview_step_viewed per wizard step,
  // plan_clicked). Anonymous traffic gets a tighter per-IP and per-event
  // budget; a signed-in clinic's events are counted per IP as before but not
  // against the anonymous global ceiling, so a flood of fake landing views
  // cannot crowd out the paying funnel on the dashboard.
  eventIp: { limit: 30, windowSec: 10 * MIN },
  eventIpName: { limit: 12, windowSec: 10 * MIN },
  eventGlobal: { limit: 5_000, windowSec: HOUR },
  eventClinicGlobal: { limit: 5_000, windowSec: HOUR },
  // Meta Lead copies (POST /api/dentvideo/meta): one per tab and logo preview; each one is a call to Meta.
  metaLeadIp: { limit: 5, windowSec: 10 * MIN },
  metaLeadGlobal: { limit: 1_000, windowSec: HOUR },
  // Personalised demo links (/d/<token>): a view counts at most once an hour
  // per address and demo, so a reload or a link-preview bot does not inflate
  // it; the logo is served from the private bucket (one storage read each).
  demoViewIpToken: { limit: 1, windowSec: HOUR },
  demoViewIp: { limit: 30, windowSec: 10 * MIN },
  demoViewGlobal: { limit: 3_000, windowSec: HOUR },
  demoLogoIp: { limit: 60, windowSec: 10 * MIN },
  // The owner creating demos (each may fetch one logo URL).
  demoAdminUser: { limit: 60, windowSec: HOUR },
  // The automated sales agent creating demos by bearer token (api/dentvideo/agent/demos);
  // each may fetch one logo URL. Caps a leaked token at 60 demo rows an hour.
  demoAgent: { limit: 60, windowSec: HOUR },
  // Lifecycle reminders (welcome is once per clinic). A hard ceiling on
  // reminder emails per hour, whatever the scheduler finds due.
  lifecycleGlobal: { limit: 100, windowSec: HOUR },
  // The hourly worker call itself.
  lifecycleRun: { limit: 6, windowSec: HOUR },
  // Unsubscribe links (signed, no login).
  unsubscribeIp: { limit: 30, windowSec: 10 * MIN },
  // Payment provider; a handful of IPs, retries included.
  dodoWebhookIp: { limit: 600, windowSec: MIN },
  // RevenueCat (App Store purchases in the iPhone app): the same shape of traffic.
  revenuecatWebhookIp: { limit: 600, windowSec: MIN },
  // Resend delivery events (bounces, spam reports, delays) for DentVideo's emails: Svix-signed.
  resendWebhookIp: { limit: 600, windowSec: MIN },
  // "This address is right" on the email banner: a person clicks it once.
  emailStatusUser: { limit: 10, windowSec: HOUR },
  // The iPhone app's sign-up: the web's sign-up limits apply too (same keys); this is the app's own ceiling.
  mobileSignupGlobal: { limit: 300, windowSec: HOUR },
  // ClipForge "Try again" (POST /api/jobs/[id]/retry): a retry of a refunded job runs without a charge
  // (consume_credits is idempotent per job id), through transcription and paid model calls. A person
  // retries a failure or two; this only stops a script looping it (round 2026-12-03).
  jobRetryUser: { limit: 10, windowSec: HOUR },
  jobRetryUserDay: { limit: 30, windowSec: DAY },
  // ClipForge caption translation (POST /api/clips/[clipId]/translate): each one is a paid model call,
  // and a failed one is refunded, so a loop costs the caller nothing. A person translates a clip into
  // a few languages (round 2026-12-03, re-review). One tap is one clip and one language, and a clips job
  // makes up to 12 clips: 40 an hour fits a whole job in two languages (24 taps; at 20 the 21st was
  // refused, re-review 2); the day cap still stops a loop.
  translateUser: { limit: 40, windowSec: HOUR },
  translateUserDay: { limit: 60, windowSec: DAY },
  // /api/health?deep=1 makes outbound calls (Supabase, Redis, Anthropic, ElevenLabs).
  healthDeepIp: { limit: 10, windowSec: MIN },
} satisfies Record<string, Rule>;

/**
 * The network an address belongs to, for limits a botnet on neighbouring
 * addresses should share: the /24 for IPv4, the /64 for IPv6. Anything else
 * (e.g. "unknown") is returned as is.
 */
export function networkOf(ip: string): string {
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/.exec(ip);
  if (v4) return `${v4[1]}.${v4[2]}.${v4[3]}.0/24`;
  if (ip.includes(":")) {
    const mapped = /^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/i.exec(ip);
    if (mapped) return networkOf(mapped[1]);
    const [head, tail] = ip.toLowerCase().split("::");
    const left = head ? head.split(":") : [];
    const right = tail !== undefined && tail ? tail.split(":") : [];
    const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
    if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return ip;
    return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/64`;
  }
  return ip;
}

/** The cheap global limit the middleware applies to every /api/* request, per IP. */
export const API_GLOBAL_PER_IP: Rule = { limit: 300, windowSec: MIN };
