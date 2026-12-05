import type { DvSubRecord } from "./billing";

/**
 * The pure rule of the checkout-return marker (checkout-return.ts explains it):
 * kept apart so billing.ts (checkoutBlock) can use it without pulling the
 * store, Redis or Dodo into anything else that imports billing.ts.
 */

/** How long a return without an activation blocks a new checkout. */
export const RETURN_HOLD_MS = 48 * 3600_000;
/** The live lookup at Dodo runs at most this often per clinic (the "confirming" page refreshes every few seconds). */
export const RETURN_LOOKUP_EVERY_MS = 20_000;

export type CheckoutReturn = {
  /** When the clinic first came back (ISO). */
  at: string;
  subscriptionId: string | null;
  paymentId: string | null;
  /** Dodo's &status= on the return, lower case ("active", "succeeded", "processing", "requires_customer_action"…). */
  status: string | null;
  /** When Dodo was last asked about it (ISO), or null. */
  checkedAt?: string | null;
  /** Set once it no longer holds (activated, Dodo said it was not paid, not this clinic's, cleared by the owner). */
  resolvedAt?: string | null;
  resolution?: string | null;
  /** The table row's id (uuid) when it came from dentvid_checkout_returns; absent for the Redis fallback. */
  id?: string;
};

/** How recently the clinic must have opened a checkout for a return to count (review #334: a forged link blocks nobody). */
export const CHECKOUT_START_WINDOW_MS = 2 * 3600_000;

/** Is this return the same payment attempt as a marker already recorded (same Dodo subscription or payment)? */
export function sameAttempt(a: Pick<CheckoutReturn, "subscriptionId" | "paymentId">, b: Pick<CheckoutReturn, "subscriptionId" | "paymentId">): boolean {
  return (!!a.subscriptionId && a.subscriptionId === b.subscriptionId) || (!!a.paymentId && a.paymentId === b.paymentId);
}

/** Dodo ids: short opaque tokens (as dodo-account.ts accepts them). */
const ID = /^[A-Za-z0-9_-]{1,80}$/;
const STATUS = /^[a-z_]{1,40}$/;

const one = (v: string | string[] | undefined | null) => (Array.isArray(v) ? v[0] : v) ?? null;
const cleanId = (v: string | string[] | undefined | null) => {
  const s = one(v)?.trim() ?? "";
  return ID.test(s) ? s : null;
};

/** Dodo statuses on a return whose payment is still being worked out (C10): the plan is not on yet. */
/**
 * A return whose bank still wanted a step from the clinic (3-D Secure…): if it was never finished,
 * nothing was charged, so the hold is short. Dodo's word (active) or the webhook ends it sooner.
 */
export const RETURN_ACTION_HOLD_MS = 60 * 60_000;

export const RETURN_STILL_CONFIRMING: ReadonlySet<string> = new Set(["processing", "requires_customer_action", "pending"]);

/**
 * What a ?billing=success return carries, or null when it names neither a
 * Dodo subscription nor a payment (Dodo always sends one; a bookmarked or
 * shared ?billing=success&status=… link is never a marker, so it cannot
 * block anyone's checkout).
 */
export function parseCheckoutReturn(sp: Record<string, string | string[] | undefined>): Omit<CheckoutReturn, "at"> | null {
  if (one(sp.billing) !== "success") return null;
  const subscriptionId = cleanId(sp.subscription_id);
  const paymentId = cleanId(sp.payment_id);
  const raw = one(sp.status)?.trim().toLowerCase() ?? "";
  const status = STATUS.test(raw) ? raw : null;
  if (!subscriptionId && !paymentId) return null;
  return { subscriptionId, paymentId, status };
}

/** Subscription statuses after which a return no longer means "a payment is on its way". */
export const NOT_PAID = new Set(["cancelled", "canceled", "expired", "failed", "requires_payment_method"]);

/**
 * Does this return still block a new checkout? Pure.
 * `live` is Dodo's status of the subscription the return names, when it was asked.
 */
export function returnHolds(args: {
  ret: CheckoutReturn | null | undefined;
  plan: string;
  subs?: DvSubRecord[] | null;
  live?: string | null;
  now?: Date;
}): boolean {
  const { ret, plan } = args;
  if (!ret || ret.resolvedAt || plan === "active") return false;
  const now = (args.now ?? new Date()).getTime();
  const at = Date.parse(ret.at);
  if (!Number.isFinite(at) || now - at > RETURN_HOLD_MS || at - now > 5 * 60_000) return false;
  if (ret.status === "requires_customer_action" && now - at > RETURN_ACTION_HOLD_MS && args.live !== "active") return false;
  if (ret.status && NOT_PAID.has(ret.status)) return false;
  if (args.live && NOT_PAID.has(args.live)) return false;
  // A real event recorded since the return (on hold, failed, cancelled): the usual rules decide.
  for (const r of args.subs ?? []) {
    if (ret.subscriptionId && r.dodo_subscription_id !== ret.subscriptionId) continue;
    const updated = Date.parse(r.updated_at ?? r.last_event_at ?? "");
    if (Number.isFinite(updated) && updated >= at && r.status !== "pending" && r.status !== "active") return false;
  }
  return true;
}

/** May the return lookup ask Dodo now? (Throttled per clinic: the page polls.) */
export function lookupDue(ret: CheckoutReturn, now = new Date()): boolean {
  if (!ret.subscriptionId && !ret.paymentId) return false;
  const last = Date.parse(ret.checkedAt ?? "");
  return !Number.isFinite(last) || now.getTime() - last >= RETURN_LOOKUP_EVERY_MS;
}

