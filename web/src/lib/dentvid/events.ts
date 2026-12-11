/**
 * DentVideo first-party funnel events: the allow-list and the payload rules. Pure, shared by the
 * browser (events-client), POST /api/dentvideo/event, the server recorders and the tests.
 *
 * Privacy, enforced here: only allow-listed names; per-event prop allow-lists whose values must fit a
 * narrow shape (enum, short slug, host, small int, boolean, ISO country), so free text (an email, a
 * name, a URL path) never gets through; anything still like an email or phone is dropped; no IP,
 * user agent or cookie id is ever part of an event.
 *
 * Internal traffic (internal-traffic, internal-request): props.internal = true from a flagged or
 * automated browser, or set by the server (internal account, bot, our scripts). Only `true` is
 * stored; the admin views leave such events out by default.
 */

export const DV_EVENTS = [
  "landing_view",
  "try_clicked",
  "cta_clicked",
  "preview_seen",
  "preview_started",
  "signup_started",
  "signup_completed",
  "code_verified",
  "clinic_saved",
  "preview_step_viewed",
  "preview_played",
  "preview_completed",
  "plan_viewed",
  "plan_clicked",
  "checkout_opened",
  "payment_succeeded",
  "payment_failed",
  "week_ready",
  "video_approved",
  "video_shared",
  "demo_viewed",
  "demo_preview_played",
  "demo_cta_clicked",
  "checker_used",
  "checker_cta_clicked",
  "checker_shared",
  "meta_consent_shown",
  "meta_consent_answered",
  "preview_failed",
  "sample_played",
  "samples_clicked",
  "landing_engaged",
  "fast_start_viewed",
  "fast_start_submitted",
] as const;
/** Not funnel steps: recorded by the server only, with their own props only. */
export const DV_SERVER_EVENTS = ["video_declined"] as const;
const SERVER: readonly string[] = DV_SERVER_EVENTS;
export type DvEventName = (typeof DV_EVENTS)[number] | (typeof DV_SERVER_EVENTS)[number];

/**
 * Events a browser may send to /api/dentvideo/event. The rest are recorded
 * by the server at the moment they really happen (account created, checkout
 * opened, payment webhook…), so they cannot be forged from a browser.
 */
export const DV_CLIENT_EVENTS: readonly DvEventName[] = [
  "landing_view",
  "try_clicked",
  "cta_clicked",
  "preview_seen",
  "preview_started",
  "signup_started",
  "preview_step_viewed",
  "preview_played",
  "preview_completed",
  "plan_viewed",
  "plan_clicked",
  "video_shared",
  "demo_preview_played",
  "demo_cta_clicked",
  "checker_used",
  "checker_cta_clicked",
  "checker_shared",
  "meta_consent_shown",
  "meta_consent_answered",
  "preview_failed",
  "sample_played",
  "samples_clicked",
  "landing_engaged",
  "fast_start_viewed",
  "fast_start_submitted",
];

/** Browser events that belong to a signed-in clinic: the route looks the clinic up from the session. */
export const DV_CLINIC_CLIENT_EVENTS: readonly DvEventName[] = ["preview_step_viewed", "plan_viewed", "plan_clicked", "video_shared"];

/** Where a call-to-action into the sign-up sits (cta_clicked). */
export const DV_CTA_WHERE = ["hero", "teaser", "pricing", "faq", "header", "guide", "solution", "final", "hero_name"] as const;
export type DvCtaWhere = (typeof DV_CTA_WHERE)[number];

/** landing_engaged buckets: seconds the landing was in view, and the share of it scrolled (%). */
export const DV_ENGAGED_SECONDS = [10, 30, 60] as const;
export const DV_ENGAGED_SCROLL = [50, 90] as const;

export type DvProps = Record<string, string | number | boolean>;

type Rule =
  | { kind: "enum"; values: readonly string[] }
  | { kind: "slug" }
  | { kind: "host" }
  | { kind: "int"; max: number }
  /** One of a few fixed numbers (a coarse bucket), nothing in between. */
  | { kind: "pick"; values: readonly number[] }
  | { kind: "bool" }
  | { kind: "country" }
  /** A demo link's token (lib/dentvid/demos): base62, case kept. */
  | { kind: "token" }
  /** utm_content: a short tag, case kept (it carries a demo token). */
  | { kind: "content" };

const TIER: Rule = { kind: "enum", values: ["starter", "practice", "group"] };
const INTERVAL: Rule = { kind: "enum", values: ["month", "year"] };
const CURRENCY: Rule = { kind: "enum", values: ["USD", "EUR", "TRY"] };
const LANGUAGE: Rule = { kind: "enum", values: ["en", "de", "es", "fr", "it", "pt", "tr", "ja", "ar", "pl"] };
const PREVIEW_WHERE: Rule = { kind: "enum", values: ["landing", "wizard"] };
const DEMO: Rule = { kind: "token" };
/** Meta consent bar layouts (meta-consent-prompt.tsx CONSENT_LAYOUTS). */
const CONSENT_LAYOUT: Rule = { kind: "enum", values: ["full", "top", "compact"] };

export const DV_EVENT_PROPS: Record<DvEventName, Record<string, Rule>> = {
  landing_view: { utm_source: { kind: "slug" }, utm_medium: { kind: "slug" }, utm_campaign: { kind: "slug" }, ref: { kind: "host" } },
  // "See your preview" (hero, header, last section): down to the no-account preview (#try), not into the sign-up.
  // hero_name: the clinic-name field on the first screen of a paid social visit (lib/dentvid/paid-landing).
  try_clicked: { where: { kind: "enum", values: ["hero", "header", "final", "hero_name"] } },
  cta_clicked: { where: { kind: "enum", values: DV_CTA_WHERE } },
  preview_seen: { where: { kind: "enum", values: ["landing"] } },
  preview_started: { where: PREVIEW_WHERE },
  signup_started: {},
  signup_completed: {},
  // where: the screen the code was entered on. "signup" is the card right after sign-up (the clinic step), "plan" the gate before checkout.
  code_verified: { where: { kind: "enum", values: ["signup", "plan", "app", "fast"] } },
  clinic_saved: { country: { kind: "country" }, language: LANGUAGE, demo: DEMO },
  preview_step_viewed: {},
  preview_played: { where: PREVIEW_WHERE },
  preview_completed: { where: PREVIEW_WHERE },
  plan_viewed: {},
  plan_clicked: { tier: TIER, interval: INTERVAL, where: { kind: "enum", values: ["onboarding", "app", "fast"] } },
  checkout_opened: { tier: TIER, interval: INTERVAL, founding: { kind: "bool" }, via: { kind: "enum", values: ["api", "link"] }, currency: CURRENCY },
  payment_succeeded: {
    tier: TIER,
    interval: INTERVAL,
    first: { kind: "bool" },
    // Switched on from not active (first payment or back from paused / cancelled): the worker's watchdog checks the week came.
    activated: { kind: "bool" },
    event: { kind: "enum", values: ["subscription.active", "subscription.renewed", "subscription.unpaused", "subscription.plan_changed"] },
    // Which channel paid: dodo (web) or apple (the iPhone app).
    source: { kind: "enum", values: ["dodo", "apple"] },
    country: { kind: "country" },
  },
  // First checkout's card declined (billing-webhook atRiskOnly).
  payment_failed: { first: { kind: "bool" }, country: { kind: "country" } },
  week_ready: { kind: { kind: "enum", values: ["week", "recording"] }, ready: { kind: "int", max: 100 }, flagged: { kind: "int", max: 100 } },
  video_approved: {},
  video_shared: { method: { kind: "enum", values: ["share", "download"] } },
  // Personalised demo links (/<lang>/d/<token>): the token names the demo, never the clinic.
  demo_viewed: { demo: DEMO, utm_campaign: { kind: "slug" } },
  demo_preview_played: { demo: DEMO },
  demo_cta_clicked: { demo: DEMO, where: { kind: "enum", values: ["start", "question"] } },
  // The free ad checker (/ad-checker): counts only. The text a dentist pastes never leaves the browser,
  // so no prop here can carry it — how many phrases were flagged, in how many rules, and whether it was clean.
  // banned: how many the chosen market names as not allowed.
  checker_used: { hits: { kind: "int", max: 100 }, rules: { kind: "int", max: 20 }, clean: { kind: "bool" }, banned: { kind: "int", max: 100 }, market: { kind: "country" } },
  // Its call to action under the result: after flagged phrases, or after a clean text.
  checker_cta_clicked: { where: { kind: "enum", values: ["result", "clean"] } },
  // Shared as a link (text in the #fragment), an image or via the share sheet.
  checker_shared: { method: { kind: "enum", values: ["link", "image", "share"] }, market: { kind: "country" } },
  // Meta's consent prompt (Meta only learns of those who accept) and the bar's layout: full (at the foot),
  // top (the same notice at the top, where a bottom bar would cover the hero's button) or compact (top,
  // title and buttons, where even that would).
  meta_consent_shown: { layout: CONSENT_LAYOUT },
  meta_consent_answered: { answer: { kind: "enum", values: ["accepted", "declined"] }, layout: CONSENT_LAYOUT },
  // A preview not shown: plan or fonts did not load, the player could not draw it, the logo was unreadable.
  preview_failed: { where: PREVIEW_WHERE, stage: { kind: "enum", values: ["load", "render", "logo"] } },
  // A landing sample video started (once per video and tab): `video` is its slug.
  sample_played: { where: { kind: "enum", values: ["landing"] }, video: { kind: "slug" } },
  // The hero's "Watch three sample videos" link.
  samples_clicked: { where: { kind: "enum", values: ["hero"] } },
  // Did a landing visitor stay or read on? Coarse buckets only, each at most once per tab and landing
  // (components/dentvid/engagement): seconds of the page in view (10, 30, 60), or how far down it was scrolled (50, 90 %).
  landing_engaged: { seconds: { kind: "pick", values: DV_ENGAGED_SECONDS }, scroll: { kind: "pick", values: DV_ENGAGED_SCROLL } },
  // The reason tag (app-ui DECLINE_REASONS), never the note.
  // The one-screen start (fast-start.tsx): shown, and sent with the plan chosen.
  fast_start_viewed: {},
  fast_start_submitted: { tier: TIER },
  video_declined: { reason: { kind: "enum", values: ["wrong", "notUs", "look", "other"] } },
};

/** The first-touch source tags any event may carry (utm_* slugs, the referring host). */
export const DV_ATTRIBUTION_PROPS: Record<string, Rule> = {
  utm_source: { kind: "slug" },
  utm_medium: { kind: "slug" },
  utm_campaign: { kind: "slug" },
  utm_term: { kind: "slug" },
  utm_content: { kind: "content" },
  ref: { kind: "host" },
};

/** Device kind of a browser event (events-client deviceKind): three values, never the user agent. */
export const DV_DEVICES = ["mobile", "tablet", "desktop"] as const;
export const DV_CONTEXT_PROPS: Record<string, Rule> = { device: { kind: "enum", values: DV_DEVICES } };

const SLUG = /^[a-z0-9][a-z0-9._-]{0,39}$/;
const HOST = /^(?=.{3,80}$)[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const EMAIL = /@|%40/;
const PHONE = /\d[\d\s().-]{6,}\d/;

/** Is this one of our event names? */
export function isDvEvent(name: unknown): name is DvEventName {
  return typeof name === "string" && ((DV_EVENTS as readonly string[]).includes(name) || SERVER.includes(name));
}

function clean(rule: Rule, raw: unknown): string | number | boolean | undefined {
  switch (rule.kind) {
    case "bool":
      return typeof raw === "boolean" ? raw : undefined;
    case "pick":
      return typeof raw === "number" && rule.values.includes(raw) ? raw : undefined;
    case "int":
      return typeof raw === "number" && Number.isInteger(raw) && raw >= 0 && raw <= rule.max ? raw : undefined;
    case "enum":
      return typeof raw === "string" && rule.values.includes(raw) ? raw : undefined;
    case "country": {
      const v = typeof raw === "string" ? raw.trim().toUpperCase() : "";
      return /^[A-Z]{2}$/.test(v) ? v : undefined;
    }
    case "slug": {
      if (typeof raw !== "string") return undefined;
      const v = raw.trim().toLowerCase();
      if (EMAIL.test(v) || PHONE.test(v)) return undefined;
      return SLUG.test(v) ? v : undefined;
    }
    case "token":
      return typeof raw === "string" && /^[A-Za-z0-9]{10,12}$/.test(raw) ? raw : undefined;
    case "content": {
      if (typeof raw !== "string") return undefined;
      const v = raw.trim();
      if (EMAIL.test(v) || PHONE.test(v)) return undefined;
      return /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/.test(v) ? v : undefined;
    }
    case "host": {
      if (typeof raw !== "string") return undefined;
      const v = raw.trim().toLowerCase().replace(/^www\./, "");
      if (EMAIL.test(v)) return undefined;
      return HOST.test(v) ? v : undefined;
    }
  }
}

/** The props of an event reduced to its allow-list; anything else is dropped. */
export function sanitizeProps(name: DvEventName, raw: unknown): DvProps {
  // Every funnel event may carry the tab's first-touch source (lib/dentvid/attribution); the event's own rules win.
  const rules = SERVER.includes(name) ? DV_EVENT_PROPS[name] : { ...DV_ATTRIBUTION_PROPS, ...DV_CONTEXT_PROPS, ...DV_EVENT_PROPS[name] };
  const out: DvProps = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [key, rule] of Object.entries(rules)) {
    const v = clean(rule, (raw as Record<string, unknown>)[key]);
    if (v !== undefined) out[key] = v;
  }
  // Internal traffic (owner, QA, monitor): only ever `true`, on any event.
  if ((raw as Record<string, unknown>).internal === true) out.internal = true;
  return out;
}

const LOCALE = /^[a-z]{2}$/;

export function sanitizeLocale(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const l = v.trim().toLowerCase().slice(0, 2);
  return LOCALE.test(l) && (LANGUAGE as { values: readonly string[] }).values.includes(l) ? l : null;
}

export type DvEventRow = { name: DvEventName; locale: string | null; props: DvProps; clinic_id: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A row ready to insert, or null if the name is not allowed. `geo` (from
 * requestCountry in geo-ip.ts, set by the server — never taken from a browser's body) is
 * stored as props.geo on any event, so the dashboard can split the funnel
 * by country before a clinic has told us its own.
 */
export function buildEventRow(input: { name: unknown; locale?: unknown; props?: unknown; clinicId?: unknown; geo?: unknown; internal?: boolean }): DvEventRow | null {
  if (!isDvEvent(input.name)) return null;
  const props = sanitizeProps(input.name, input.props);
  const geo = clean({ kind: "country" }, input.geo);
  if (typeof geo === "string") props.geo = geo;
  // The server knows the account: an internal one tags the event whatever the props said.
  if (input.internal === true) props.internal = true;
  return {
    name: input.name,
    locale: sanitizeLocale(input.locale),
    props,
    clinic_id: typeof input.clinicId === "string" && UUID.test(input.clinicId) ? input.clinicId : null,
  };
}

/** Largest accepted request body for /api/dentvideo/event, in bytes. */
export const DV_EVENT_MAX_BYTES = 1024;

/**
 * Parse a browser event body: { name, locale?, props? }. Only client events
 * pass; the clinic id is never taken from the browser.
 */
export function parseClientEvent(text: string, geo?: string): DvEventRow | null {
  if (!text || text.length > DV_EVENT_MAX_BYTES) return null;
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  if (!body || typeof body !== "object") return null;
  const b = body as { name?: unknown; locale?: unknown; props?: unknown };
  if (!isDvEvent(b.name) || !DV_CLIENT_EVENTS.includes(b.name)) return null;
  return buildEventRow({ name: b.name, locale: b.locale, props: b.props, geo });
}

/** The referrer's host when it is another site (our own pages are not a source). */
export function externalReferrerHost(referrer: string, ownHost: string): string | undefined {
  try {
    const h = new URL(referrer).hostname.toLowerCase().replace(/^www\./, "");
    const own = ownHost.toLowerCase().replace(/^www\./, "");
    return h && h !== own ? h : undefined;
  } catch {
    return undefined;
  }
}
