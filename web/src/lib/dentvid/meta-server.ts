import type { SupabaseClient } from "@supabase/supabase-js";
import { FBC, FBP, metaPixelId, type MetaSignal } from "./meta-ads";
import { buildMetaEvent, metaCapiConfig, purchaseEventId, registrationEventId, sendMetaEvents, type MetaCapiConfig, type MetaSendResult } from "./meta-capi";
import { DV_LIST_PRICES, dvCurrencyForCountry, type DvPricedTier } from "./pricing";
import { dvUrl } from "./host";
import { isEmailVerified } from "./verify-email";
import { isInternalUser } from "./internal-traffic";

/**
 * The database side of Meta measurement (migration 0029,
 * dentvid_meta_consents) and the server events sent once a new account's
 * address is confirmed and from the Dodo webhook. Service role only; best
 * effort: nothing here throws or blocks a sign-up, a verification or a payment.
 *
 * A row exists only for an account whose browser accepted the Meta prompt
 * before signing up. It holds Meta's own click / browser ids and the browser's
 * user agent (needed for the events sent without that browser), never the
 * email (read from the account when an event is sent, and only once the
 * account proved it receives mail there: security round 2026-12-02 M3a).
 * Deleted 90 days after the click (or the consent), and with the account.
 *
 * A withdrawal (privacy page §3) deletes the row and is recorded on the
 * account (app_metadata.meta_withdrawn_at, server-only); a row older than
 * that record never counts (M3b), whatever deleted or failed to delete it.
 */

export const META_TABLE = "dentvid_meta_consents";

const missing = (e: { code?: string; message?: string } | null | undefined) =>
  !!e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|Could not find the table/i.test(e.message ?? ""));

/** The fbc's own click time (ms), when it has one. */
function fbcTime(fbc: string | undefined): number | null {
  const ms = fbc ? Number(fbc.split(".")[2]) : NaN;
  return Number.isFinite(ms) ? ms : null;
}

/** The app_metadata key recording a withdrawal that reached this account (ISO time, server clock). DentVideo's own key (membership.ts). */
export const META_WITHDRAWN_KEY = "meta_withdrawn_at";

/** The app_metadata to write when a withdrawal reaches the account. */
export function metaWithdrawnAppMetadata(now = new Date()): Record<string, string> {
  return { [META_WITHDRAWN_KEY]: now.toISOString() };
}

/**
 * Does a withdrawal recorded on the account cover this consent (given at or
 * before it)? An unreadable record or consent time counts as withdrawn: the
 * record is ours, so "cannot tell" never means "send".
 */
export function consentWithdrawn(consentedAt: string | null | undefined, app: Record<string, unknown> | null | undefined): boolean {
  const w = app?.[META_WITHDRAWN_KEY];
  if (w === undefined || w === null) return false;
  const wt = typeof w === "string" ? Date.parse(w) : NaN;
  const ct = Date.parse(consentedAt ?? "");
  if (!Number.isFinite(wt) || !Number.isFinite(ct)) return true;
  return ct <= wt;
}

export type MetaWithdrawResult = "applied" | "failed";

/**
 * A withdrawal reaches the account `ownerId` (the signed-in caller, never an
 * id from a request body): its consent row is deleted and the withdrawal is
 * recorded on it, so no event is sent for it again. Either step alone is
 * enough to stop the events: "applied" when at least one held. Never throws.
 */
export async function applyMetaWithdrawal(db: SupabaseClient, ownerId: string, opts: { now?: Date } = {}): Promise<MetaWithdrawResult> {
  let deleted = false;
  let recorded = false;
  try {
    const { error } = await db.from(META_TABLE).delete().eq("owner_id", ownerId);
    deleted = !error || missing(error);
    if (error && !missing(error)) console.warn("[dentvideo meta] withdrawal: row not deleted", error.message);
  } catch (e) {
    console.warn("[dentvideo meta] withdrawal: row not deleted", (e as Error).message);
  }
  try {
    const { error } = await db.auth.admin.updateUserById(ownerId, { app_metadata: metaWithdrawnAppMetadata(opts.now) });
    recorded = !error;
    if (error) console.warn("[dentvideo meta] withdrawal: not recorded on the account", error.message);
  } catch (e) {
    console.warn("[dentvideo meta] withdrawal: not recorded on the account", (e as Error).message);
  }
  return deleted || recorded ? "applied" : "failed";
}

export type MetaSignupResult = "off" | "stored" | "store failed";

/**
 * A new account whose browser accepted the Meta prompt: keep the consent
 * (only with the pixel configured) for CompleteRegistration, sent once the
 * address is confirmed (recordMetaRegistration), and the first payment.
 * Nothing is sent to Meta here: the address is not proven yet (M3a). Returns
 * the CompleteRegistration event id for the browser's own event (no user
 * data), so Meta keeps one of the two.
 */
export async function recordMetaSignup(
  db: SupabaseClient,
  a: { ownerId: string; signal: MetaSignal; userAgent: string | null; now?: Date },
  opts: { pixelId?: string | null } = {},
): Promise<{ stored: MetaSignupResult; eventId: string | null }> {
  const pixel = opts.pixelId === undefined ? metaPixelId() : opts.pixelId;
  if (!pixel) return { stored: "off", eventId: null };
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
  return { stored, eventId: registrationEventId(a.ownerId) };
}

type ConsentRow = { fbc: string | null; fbp: string | null; user_agent: string | null; consented_at: string | null };
type AccountRow = { email?: string | null; app_metadata?: Record<string, unknown> | null };

/** The owner's consent row (null: none, or migration 0029 not applied), or "failed". */
async function consentRow(db: SupabaseClient, ownerId: string): Promise<ConsentRow | null | "failed"> {
  const { data, error } = await db.from(META_TABLE).select("fbc, fbp, user_agent, consented_at").eq("owner_id", ownerId).maybeSingle();
  if (error) {
    if (missing(error)) return null;
    console.warn("[dentvideo meta] consent lookup failed", error.message);
    return "failed";
  }
  return (data as ConsentRow | null) ?? null;
}

/** A row a withdrawal already covers is deleted when seen (best effort). */
async function dropWithdrawn(db: SupabaseClient, ownerId: string): Promise<void> {
  try {
    await db.from(META_TABLE).delete().eq("owner_id", ownerId);
  } catch {
    // the record on the account keeps it from counting anyway
  }
}

export type MetaRegistrationResult = MetaSendResult | "no consent" | "unverified" | "withdrawn";

/**
 * CompleteRegistration, from the server: only once the account proved it
 * receives mail at its address (the email code, or a reset link opened from
 * the mailbox: handlers/verify-email.ts, verify-email-server.ts
 * exchangeRecovery), only with the consent row its browser left at sign-up,
 * never for an internal account or after a withdrawal. The email goes as a
 * SHA-256 hash; the event id is the one the browser used at sign-up.
 * Security round 2026-12-02 M3a. Never throws.
 */
export async function recordMetaRegistration(
  db: SupabaseClient,
  ownerId: string,
  opts: { config?: MetaCapiConfig | null; fetchImpl?: typeof fetch; now?: Date } = {},
): Promise<MetaRegistrationResult> {
  const config = opts.config === undefined ? metaCapiConfig() : opts.config;
  if (!config) return "off";
  try {
    const row = await consentRow(db, ownerId);
    if (row === "failed") return "failed";
    if (!row) return "no consent";
    const { data, error } = await db.auth.admin.getUserById(ownerId);
    const user = (error ? null : (data?.user ?? null)) as AccountRow | null;
    if (!user?.email || !isEmailVerified(user)) return "unverified";
    if (isInternalUser(user)) return "off";
    if (consentWithdrawn(row.consented_at, user.app_metadata)) {
      await dropWithdrawn(db, ownerId);
      return "withdrawn";
    }
    const now = opts.now ?? new Date();
    return await sendMetaEvents(
      [
        buildMetaEvent({
          name: "CompleteRegistration",
          eventId: registrationEventId(ownerId),
          time: now.getTime() / 1000,
          sourceUrl: dvUrl("/dentvideo/start"),
          email: user.email,
          fbc: row.fbc && FBC.test(row.fbc) ? row.fbc : undefined,
          fbp: row.fbp && FBP.test(row.fbp) ? row.fbp : undefined,
          userAgent: row.user_agent,
        }),
      ],
      { config, fetchImpl: opts.fetchImpl },
    );
  } catch (e) {
    console.warn("[dentvideo meta] registration event failed", (e as Error).message);
    return "failed";
  }
}

export type MetaPurchaseResult = MetaSendResult | "no consent" | "no price" | "no email" | "withdrawn";

/**
 * A clinic's first web payment (billing-activation.ts, never internal, never
 * an App Store purchase): Purchase and Subscribe with the plan's list price
 * in the clinic's currency (pricing.ts), if its owner accepted the Meta prompt
 * and has not withdrawn since. The hashed email only for a confirmed address
 * (checkout requires one; M3a).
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
    const row = await consentRow(db, clinic.owner_id);
    if (row === "failed") return "failed";
    if (!row) return "no consent";
    const { data: got } = await db.auth.admin.getUserById(clinic.owner_id);
    const user = (got?.user ?? null) as AccountRow | null;
    if (!user?.email) return "no email";
    if (consentWithdrawn(row.consented_at, user.app_metadata)) {
      await dropWithdrawn(db, clinic.owner_id);
      return "withdrawn";
    }
    const email = isEmailVerified(user) ? user.email : null;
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
