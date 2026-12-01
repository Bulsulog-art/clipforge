import type { SupabaseClient } from "@supabase/supabase-js";
import { FBC, FBP, metaPixelId, type MetaSignal } from "./meta-ads";
import { buildMetaEvent, metaCapiConfig, purchaseEventId, sendMetaEvents, type MetaCapiConfig, type MetaSendResult } from "./meta-capi";
import { DV_LIST_PRICES, dvCurrencyForCountry, type DvPricedTier } from "./pricing";
import { dvUrl } from "./host";

/**
 * The database side of Meta measurement (migration 0029,
 * dentvid_meta_consents) and the server events sent from the sign-up and the
 * Dodo webhook. Service role only; best effort: nothing here throws or
 * blocks a sign-up or a payment.
 *
 * A row exists only for an account whose browser accepted the Meta prompt
 * before signing up. It holds Meta's own click / browser ids and the browser's
 * user agent (needed for the payment event, which has no browser), never the
 * email (that is read from the account when the payment event is sent).
 * Deleted 90 days after the click (or the consent), and with the account.
 */

export const META_TABLE = "dentvid_meta_consents";

const missing = (e: { code?: string; message?: string } | null | undefined) =>
  !!e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|Could not find the table/i.test(e.message ?? ""));

/** The fbc's own click time (ms), when it has one. */
function fbcTime(fbc: string | undefined): number | null {
  const ms = fbc ? Number(fbc.split(".")[2]) : NaN;
  return Number.isFinite(ms) ? ms : null;
}

export type MetaSignupResult = "off" | "stored" | "store failed";

/**
 * A new account whose browser accepted the Meta prompt: keep the consent for
 * the later payment event (only with the pixel configured) and send
 * CompleteRegistration with the browser's event id, so Meta keeps one of the two.
 */
export async function recordMetaSignup(
  db: SupabaseClient,
  a: { ownerId: string; email: string; signal: MetaSignal; userAgent: string | null; now?: Date },
  opts: { config?: MetaCapiConfig | null; fetchImpl?: typeof fetch; pixelId?: string | null } = {},
): Promise<{ stored: MetaSignupResult; sent: MetaSendResult }> {
  const pixel = opts.pixelId === undefined ? metaPixelId() : opts.pixelId;
  if (!pixel) return { stored: "off", sent: "off" };
  const now = a.now ?? new Date();
  let stored: MetaSignupResult = "stored";
  try {
    const clicked = fbcTime(a.signal.fbc);
    const { error } = await db.from(META_TABLE).upsert(
      {
        owner_id: a.ownerId,
        fbc: a.signal.fbc ?? null,
        fbp: a.signal.fbp ?? null,
        user_agent: a.userAgent ? a.userAgent.slice(0, 400) : null,
        consented_at: now.toISOString(),
        clicked_at: clicked && clicked <= now.getTime() ? new Date(clicked).toISOString() : null,
      },
      { onConflict: "owner_id", ignoreDuplicates: true },
    );
    if (error) {
      stored = "store failed";
      console.warn("[dentvideo meta] consent not stored", missing(error) ? "missing table (apply migration 0029)" : error.message);
    }
  } catch (e) {
    stored = "store failed";
    console.warn("[dentvideo meta] consent not stored", (e as Error).message);
  }
  const sent = await sendMetaEvents(
    [
      buildMetaEvent({
        name: "CompleteRegistration",
        eventId: a.signal.eventId,
        time: now.getTime() / 1000,
        sourceUrl: dvUrl("/dentvideo/start"),
        email: a.email,
        fbc: a.signal.fbc,
        fbp: a.signal.fbp,
        userAgent: a.userAgent,
      }),
    ],
    { config: opts.config, fetchImpl: opts.fetchImpl },
  );
  return { stored, sent };
}

type ConsentRow = { fbc: string | null; fbp: string | null; user_agent: string | null };

export type MetaPurchaseResult = MetaSendResult | "no consent" | "no price" | "no email";

/**
 * A clinic's first web payment (billing-activation.ts, never internal, never
 * an App Store purchase): Purchase and Subscribe with the plan's list price
 * in the clinic's currency (pricing.ts), if its owner accepted the Meta prompt.
 */
export async function recordMetaPurchase(
  db: SupabaseClient,
  clinic: { id: string; owner_id: string },
  tier: string | null,
  opts: { config?: MetaCapiConfig | null; fetchImpl?: typeof fetch; now?: Date } = {},
): Promise<MetaPurchaseResult> {
  const config = opts.config === undefined ? metaCapiConfig() : opts.config;
  if (!config) return "off";
  try {
    if (tier !== "starter" && tier !== "practice") return "no price";
    const { data, error } = await db.from(META_TABLE).select("fbc, fbp, user_agent").eq("owner_id", clinic.owner_id).maybeSingle();
    if (error) {
      if (!missing(error)) console.warn("[dentvideo meta] consent lookup failed", error.message);
      return missing(error) ? "no consent" : "failed";
    }
    if (!data) return "no consent";
    const row = data as ConsentRow;
    const { data: user } = await db.auth.admin.getUserById(clinic.owner_id);
    const email = user?.user?.email;
    if (!email) return "no email";
    const { data: c } = await db.from("dentvid_clinics").select("profile").eq("id", clinic.id).maybeSingle();
    const currency = dvCurrencyForCountry((c as { profile?: { country?: string } } | null)?.profile?.country);
    const value = DV_LIST_PRICES[tier as DvPricedTier][currency];
    const base = purchaseEventId(clinic.id);
    const now = opts.now ?? new Date();
    const common = {
      time: now.getTime() / 1000,
      sourceUrl: dvUrl("/dentvideo/app"),
      email,
      fbc: row.fbc && FBC.test(row.fbc) ? row.fbc : undefined,
      fbp: row.fbp && FBP.test(row.fbp) ? row.fbp : undefined,
      userAgent: row.user_agent,
      value,
      currency,
    };
    return await sendMetaEvents(
      [buildMetaEvent({ ...common, name: "Purchase", eventId: base }), buildMetaEvent({ ...common, name: "Subscribe", eventId: `${base}-sub` })],
      { config, fetchImpl: opts.fetchImpl },
    );
  } catch (e) {
    console.warn("[dentvideo meta] purchase event failed", (e as Error).message);
    return "failed";
  }
}
