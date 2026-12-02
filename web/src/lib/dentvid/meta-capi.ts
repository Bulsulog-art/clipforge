import { createHash } from "node:crypto";
import { metaPixelId } from "./meta-ads";

/**
 * Meta Conversions API (server side), for Lead, CompleteRegistration,
 * Purchase and Subscribe. docs/ADS_TRACKING.md §9.
 *
 * - Off unless both NEXT_PUBLIC_META_PIXEL_ID and META_CAPI_TOKEN are set
 *   (the token is server-only and never logged).
 * - Called only for a visitor who accepted the Meta prompt (the caller checks
 *   the consent signal or the stored consent row).
 * - user_data carries only: the email as a SHA-256 hash of its normalised form
 *   (CompleteRegistration, sent only once the address is confirmed, and the
 *   first payment), Meta's own click / browser ids (fbc, fbp) and the
 *   browser's user agent (Meta requires it for website events). Never a name,
 *   a clinic name, an IP address or anything a clinic made.
 * - Every call is best effort with a short timeout: it never throws, so a Meta
 *   error can never break a sign-up or the Dodo webhook.
 */

export const META_GRAPH_VERSION = "v24.0";
export const META_CAPI_TIMEOUT_MS = 3_000;

export type MetaCapiConfig = { pixelId: string; token: string; testEventCode?: string; version: string };

export function metaCapiConfig(env: Record<string, string | undefined> = process.env): MetaCapiConfig | null {
  const pixelId = metaPixelId(env.NEXT_PUBLIC_META_PIXEL_ID);
  const token = (env.META_CAPI_TOKEN ?? "").trim();
  if (!pixelId || !token) return null;
  const test = (env.META_TEST_EVENT_CODE ?? "").trim();
  const version = /^v\d{2,3}\.0$/.test((env.META_GRAPH_VERSION ?? "").trim()) ? env.META_GRAPH_VERSION!.trim() : META_GRAPH_VERSION;
  return { pixelId, token, version, ...(/^[A-Za-z0-9]{3,40}$/.test(test) ? { testEventCode: test } : {}) };
}

/** Meta's normalisation for an email: trimmed, lower case. */
export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function sha256Hex(s: string): string {
  return createHash("sha256").update(s, "utf8").digest("hex");
}

/** The email as Meta expects it in user_data.em: SHA-256 of the normalised address; null for no address. */
export function hashEmail(email: string | null | undefined): string | null {
  const e = normaliseEmail(email ?? "");
  return e && e.includes("@") ? sha256Hex(e) : null;
}

/**
 * The event id of a clinic's first payment: the same on every webhook replay,
 * so Meta keeps one. A hash of the clinic id (no clinic data, not reversible).
 */
export function purchaseEventId(clinicId: string): string {
  return `dvpay-${sha256Hex(`dentvideo-purchase:${clinicId}`).slice(0, 32)}`;
}

/**
 * The event id of an account's CompleteRegistration: derived from the account
 * id, so the browser's event at sign-up (the server hands it this id) and the
 * server's copy sent once the address is confirmed match, and Meta keeps one.
 * Not reversible, no account data.
 */
export function registrationEventId(ownerId: string): string {
  return `dvreg-${sha256Hex(`dentvideo-registration:${ownerId}`).slice(0, 32)}`;
}

export type MetaEventName = "Lead" | "CompleteRegistration" | "Purchase" | "Subscribe";

export type MetaEventInput = {
  name: MetaEventName;
  eventId: string;
  /** Seconds since epoch. */
  time: number;
  sourceUrl: string;
  email?: string | null;
  fbc?: string;
  fbp?: string;
  userAgent?: string | null;
  value?: number;
  currency?: string;
};

export type MetaServerEvent = {
  event_name: MetaEventName;
  event_time: number;
  event_id: string;
  action_source: "website";
  event_source_url: string;
  user_data: { em?: string[]; fbc?: string; fbp?: string; client_user_agent?: string };
  custom_data?: { value: number; currency: string };
};

/** One server event, exactly what goes to Meta. */
export function buildMetaEvent(e: MetaEventInput): MetaServerEvent {
  const em = hashEmail(e.email);
  const ua = (e.userAgent ?? "").slice(0, 400).trim();
  return {
    event_name: e.name,
    event_time: Math.floor(e.time),
    event_id: e.eventId,
    action_source: "website",
    event_source_url: e.sourceUrl,
    user_data: { ...(em ? { em: [em] } : {}), ...(e.fbc ? { fbc: e.fbc } : {}), ...(e.fbp ? { fbp: e.fbp } : {}), ...(ua ? { client_user_agent: ua } : {}) },
    ...(typeof e.value === "number" && e.currency ? { custom_data: { value: e.value, currency: e.currency } } : {}),
  };
}

export type MetaSendResult = "sent" | "off" | "failed";

/** POST the events to Meta. Never throws; logs a failure without the token. */
export async function sendMetaEvents(
  events: MetaServerEvent[],
  opts: { config?: MetaCapiConfig | null; fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<MetaSendResult> {
  const config = opts.config === undefined ? metaCapiConfig() : opts.config;
  if (!config || !events.length) return "off";
  try {
    const res = await (opts.fetchImpl ?? fetch)(`https://graph.facebook.com/${config.version}/${config.pixelId}/events`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ data: events, access_token: config.token, ...(config.testEventCode ? { test_event_code: config.testEventCode } : {}) }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? META_CAPI_TIMEOUT_MS),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.warn("[dentvideo meta] conversions API refused", res.status, events.map((e) => e.event_name).join(","), detail.slice(0, 300).replaceAll(config.token, "***"));
      return "failed";
    }
    return "sent";
  } catch (e) {
    console.warn("[dentvideo meta] conversions API failed", events.map((ev) => ev.event_name).join(","), (e as Error).message);
    return "failed";
  }
}
