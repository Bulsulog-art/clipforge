import type { SupabaseClient } from "@supabase/supabase-js";
import { sanitizeProps, type DvProps } from "./events";
import type { AuthUserLike } from "./membership";

/**
 * The account's first touch (funnel gap G4, 2026-12-03). Server only.
 *
 * The browser keeps a visit's campaign tags for one tab (attribution.ts). A dentist who signs up on a
 * phone inside Instagram and finishes the clinic step later on a desktop, or from an email link, used
 * to take the campaign's credit away from the clinic, its checkout and its payment. So the sign-up
 * keeps the visit's utm tags on the new account:
 *
 *   app_metadata.dv_first_touch = { utm_source?, utm_medium?, utm_campaign?, utm_content?, utm_term? }
 *
 * - Only those five tags, each through the event allow-list's own rule (events.ts: a short slug, or
 *   for utm_content a short tag that keeps its case), so 40 characters at most; never the referrer,
 *   a click id (gclid, fbclid) or anything else. Kept only when one of them names a source
 *   (utm_source, utm_medium or utm_campaign).
 * - Written once: when the account is created (handlers/signup.ts), or when an existing Liman login
 *   joins DentVideo at sign-up (join.ts). Never overwritten afterwards.
 * - In app_metadata, which only the service role writes. user_metadata, which every user can rewrite
 *   (PUT /auth/v1/user), is never read for it, and no later request body can change it.
 * - DentVideo's key (membership DV_APP_METADATA_KEYS): removed with the account, or from a shared login
 *   when it leaves DentVideo, and listed in the account export.
 *
 * Later events of the same account use it as the FALLBACK (withAccountFirstTouch): code_verified,
 * clinic_saved, checkout_opened, payment_succeeded, and the clinic's own browser events (plan step).
 * When the request carries no utm tag of its own (a bare referrer host is not a tag), the event gets
 * the account's tags and utm_from = "account", so the account fallback can be told from the tab. A
 * request that carries tags keeps them: the precedence is unchanged.
 */

export const FIRST_TOUCH_KEY = "dv_first_touch";
export const FIRST_TOUCH_FIELDS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
export type FirstTouch = Partial<Record<(typeof FIRST_TOUCH_FIELDS)[number], string>>;

/** The tags that name a source (admin-metrics sourceOf). utm_term or utm_content alone is no source. */
const SOURCE_FIELDS = ["utm_source", "utm_medium", "utm_campaign"] as const;

/** The utm tags of `raw`, each through the event allow-list's rule; {} when none passes. */
function utmTags(raw: unknown): FirstTouch {
  // signup_completed has no props of its own: its rules are exactly the attribution allow-list.
  const clean = sanitizeProps("signup_completed", raw);
  const out: FirstTouch = {};
  for (const k of FIRST_TOUCH_FIELDS) if (typeof clean[k] === "string") out[k] = clean[k] as string;
  return out;
}

/** The first touch a sign-up's attribution gives the account, or null when no tag names a source. */
export function firstTouchFrom(raw: unknown): FirstTouch | null {
  const tags = utmTags(raw);
  return SOURCE_FIELDS.some((k) => tags[k]) ? tags : null;
}

/** The account's stored first touch: app_metadata only (never user_metadata), checked again on read. */
export function firstTouchOf(user: AuthUserLike): FirstTouch | null {
  const app = user?.app_metadata;
  return app ? firstTouchFrom(app[FIRST_TOUCH_KEY]) : null;
}

/** The app_metadata patch that keeps a first touch: null without one, or when the account already has one (never overwritten). */
export function firstTouchPatch(app: Record<string, unknown> | null | undefined, tags: FirstTouch | null): Record<string, FirstTouch> | null {
  if (!tags) return null;
  if (app && app[FIRST_TOUCH_KEY] !== undefined && app[FIRST_TOUCH_KEY] !== null) return null;
  return { [FIRST_TOUCH_KEY]: tags };
}

/** Do these props carry a utm tag of their own? */
export function hasCampaignTags(props: Record<string, unknown> | null | undefined): boolean {
  return FIRST_TOUCH_FIELDS.some((k) => typeof props?.[k] === "string" && props[k] !== "");
}

/**
 * An event's sanitised props with the account's first touch as the fallback. Unchanged when they
 * carry a utm tag of their own, or when the account has no first touch. Otherwise the account's tags
 * take the place of the request's bare referrer host (a later visit's, not the first), and
 * utm_from = "account" says where they came from. `firstTouch` is checked again here.
 */
export function withAccountFirstTouch(props: DvProps, firstTouch: unknown): DvProps {
  if (hasCampaignTags(props)) return props;
  const tags = firstTouchFrom(firstTouch);
  if (!tags) return props;
  const out: DvProps = { ...props, ...tags, utm_from: "account" };
  delete out.ref;
  return out;
}

/**
 * An owner's stored first touch, for an event whose request is not the owner's (the payment webhook
 * comes from Dodo or Apple). Null when the account cannot be read; never throws.
 */
export async function ownerFirstTouch(db: SupabaseClient, ownerId: string | null | undefined): Promise<FirstTouch | null> {
  if (!ownerId) return null;
  try {
    const { data, error } = await db.auth.admin.getUserById(ownerId);
    return error || !data?.user ? null : firstTouchOf(data.user);
  } catch {
    return null;
  }
}
