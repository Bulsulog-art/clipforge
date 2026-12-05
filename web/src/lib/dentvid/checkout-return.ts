import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * "This clinic came back from Dodo's checkout": a durable marker (0038,
 * dentvid_checkout_returns) written when the app is opened with
 * ?billing=success and Dodo's own return parameters.
 *
 * Why it exists (audit B1): Dodo redirects the clinic back before the
 * webhook has switched the plan on. Without a marker, a webhook that was
 * late (or never came) left the clinic on the plan picker after 15 minutes,
 * and a second checkout charged it twice. While a marker holds, a new
 * checkout is refused and the app says "we're confirming your payment,
 * please don't pay again".
 *
 * A marker holds until the first of:
 *   - the clinic is active (the webhook or the return lookup switched it on);
 *   - Dodo says the subscription it names ended or failed;
 *   - the subscription ledger records a real event (not "pending"/"active")
 *     after the return: an on-hold or failed first payment is then handled by
 *     the usual rules (billing.ts checkoutBlock);
 *   - RETURN_HOLD_MS have passed (by then the owner has been written to, or
 *     the clinic has; the owner reviews the ledger).
 *
 * Without the table (0038 not applied), the marker lives in Redis for the
 * same time; without either, nothing is recorded (the old 15-minute
 * behaviour of billing-state.ts paymentSeen).
 */

export {
  NOT_PAID,
  RETURN_HOLD_MS,
  RETURN_LOOKUP_EVERY_MS,
  RETURN_STILL_CONFIRMING,
  RETURN_ACTION_HOLD_MS,
  lookupDue,
  parseCheckoutReturn,
  returnHolds,
  type CheckoutReturn,
} from "./checkout-return-rule";
import { NOT_PAID, RETURN_HOLD_MS, lookupDue, type CheckoutReturn } from "./checkout-return-rule";

/* ------------------------------------------------------------------ store */

export interface CheckoutReturnStore {
  /** The clinic's newest return, null if none, undefined when nothing can be read. */
  latest(clinicId: string): Promise<CheckoutReturn | null | undefined>;
  /** Record a return unless one already holds (a refresh or a bookmark never moves its time). */
  record(clinicId: string, r: Omit<CheckoutReturn, "at">, now?: Date): Promise<CheckoutReturn | null>;
  /** Remember that Dodo was asked (throttle) and, optionally, that the return is settled. */
  touch(clinicId: string, ret: CheckoutReturn, patch: { checkedAt?: string; resolvedAt?: string; resolution?: string }): Promise<void>;
}

type PgError = { code?: string; message?: string } | null | undefined;
const missing = (e: PgError) =>
  !!e &&
  (e.code === "42P01" || e.code === "42703" || e.code === "PGRST204" || e.code === "PGRST205" || /relation .* does not exist|Could not find the .* (table|column)/i.test(e.message ?? ""));

type Row = {
  id?: number;
  returned_at: string;
  subscription_id: string | null;
  payment_id: string | null;
  status: string | null;
  last_checked_at: string | null;
  resolved_at: string | null;
};
const fromRow = (r: Row): CheckoutReturn & { id?: number } => ({
  id: r.id,
  at: r.returned_at,
  subscriptionId: r.subscription_id,
  paymentId: r.payment_id,
  status: r.status,
  checkedAt: r.last_checked_at,
  resolvedAt: r.resolved_at,
});

/** The Redis fallback (0038 not applied): one JSON value per clinic, kept RETURN_HOLD_MS. */
type Kv = { get(key: string): Promise<string | null>; set(key: string, value: string, ttlSec: number): Promise<unknown> };
const kvKey = (clinicId: string) => `dv:checkout-return:${clinicId}`;

async function defaultKv(): Promise<Kv | null> {
  try {
    const { webOpsStore } = await import("./ops-server");
    return (await webOpsStore()) as Kv | null;
  } catch {
    return null;
  }
}

let warnedMissing = false;

/**
 * The table (service role: owners cannot read or write it), falling back to
 * Redis when the table is missing. Never throws: a failed write only means
 * the old behaviour.
 */
export function supabaseCheckoutReturnStore(admin: SupabaseClient | null, kv: () => Promise<Kv | null> = defaultKv): CheckoutReturnStore {
  let tableMissing = !admin;
  const noteMissing = (e: PgError) => {
    if (!missing(e)) return false;
    tableMissing = true;
    if (!warnedMissing) {
      warnedMissing = true;
      console.warn("[dentvideo] dentvid_checkout_returns missing: apply supabase/liman/0038_dentvid_checkout_returns.sql (using Redis meanwhile)");
    }
    return true;
  };
  async function kvRead(clinicId: string): Promise<CheckoutReturn | null | undefined> {
    const s = await kv().catch(() => null);
    if (!s) return undefined;
    try {
      const v = await s.get(kvKey(clinicId));
      return v ? (JSON.parse(v) as CheckoutReturn) : null;
    } catch {
      return undefined;
    }
  }
  async function kvWrite(clinicId: string, r: CheckoutReturn): Promise<boolean> {
    const s = await kv().catch(() => null);
    if (!s) return false;
    try {
      await s.set(kvKey(clinicId), JSON.stringify(r), Math.ceil(RETURN_HOLD_MS / 1000));
      return true;
    } catch {
      return false;
    }
  }
  const store: CheckoutReturnStore = {
    async latest(clinicId) {
      if (!tableMissing && admin) {
        try {
          const { data, error } = await admin
            .from("dentvid_checkout_returns")
            .select("id, returned_at, subscription_id, payment_id, status, last_checked_at, resolved_at")
            .eq("clinic_id", clinicId)
            .order("returned_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (!error) return data ? fromRow(data as Row) : null;
          if (!noteMissing(error)) {
            console.warn("[dentvideo] could not read the checkout return", error.message);
            return undefined;
          }
        } catch (e) {
          console.warn("[dentvideo] could not read the checkout return", (e as Error).message);
          return undefined;
        }
      }
      return kvRead(clinicId);
    },
    async record(clinicId, r, now = new Date()) {
      const prev = await store.latest(clinicId);
      // One marker per payment attempt: a refresh, a bookmark or a second tab never restarts the clock.
      if (prev && !prev.resolvedAt && now.getTime() - Date.parse(prev.at) < RETURN_HOLD_MS) return prev;
      const at = now.toISOString();
      const row = { at, subscriptionId: r.subscriptionId, paymentId: r.paymentId, status: r.status, checkedAt: null, resolvedAt: null };
      if (!tableMissing && admin) {
        try {
          const { error } = await admin.from("dentvid_checkout_returns").insert({
            clinic_id: clinicId,
            returned_at: at,
            subscription_id: r.subscriptionId,
            payment_id: r.paymentId,
            status: r.status,
            params: { subscription_id: r.subscriptionId, payment_id: r.paymentId, status: r.status },
          });
          if (!error) return row;
          if (!noteMissing(error)) {
            console.warn("[dentvideo] could not record the checkout return", error.message);
            return null;
          }
        } catch (e) {
          console.warn("[dentvideo] could not record the checkout return", (e as Error).message);
          return null;
        }
      }
      return (await kvWrite(clinicId, row)) ? row : null;
    },
    async touch(clinicId, ret, patch) {
      const id = (ret as { id?: number }).id;
      if (!tableMissing && admin && id !== undefined) {
        const upd: Record<string, unknown> = {};
        if (patch.checkedAt) upd.last_checked_at = patch.checkedAt;
        if (patch.resolvedAt) upd.resolved_at = patch.resolvedAt;
        if (patch.resolution) upd.resolution = patch.resolution;
        if (!Object.keys(upd).length) return;
        try {
          const { error } = await admin.from("dentvid_checkout_returns").update(upd).eq("id", id).eq("clinic_id", clinicId);
          if (error && !noteMissing(error)) console.warn("[dentvideo] could not update the checkout return", error.message);
        } catch (e) {
          console.warn("[dentvideo] could not update the checkout return", (e as Error).message);
        }
        return;
      }
      const { id: _id, ...plain } = ret as CheckoutReturn & { id?: number };
      void _id;
      await kvWrite(clinicId, { ...plain, ...(patch.checkedAt ? { checkedAt: patch.checkedAt } : {}), ...(patch.resolvedAt ? { resolvedAt: patch.resolvedAt } : {}) });
    },
  };
  return store;
}

/* ----------------------------------------------------------- live lookup */

export type ReturnLookupResult =
  /** Dodo says active and the shared activation path switched the clinic on (or it already was). */
  | "activated"
  /** Dodo has not activated it yet (processing…): the hold stays. */
  | "not_active"
  /** Dodo says it ended or failed: the hold is lifted, the usual rules decide. */
  | "not_paid"
  /** The subscription is not this clinic's (another clinic's id in the URL), or not a DentVideo one. */
  | "not_ours"
  /** Dodo or our database could not be asked: the hold stays, nothing is activated. */
  | "error"
  /** No key, no id, or asked a moment ago. */
  | "skipped";

export type ReturnLookupDeps = {
  apiKey: string | null;
  getSubscription: (id: string) => Promise<{ subscription_id?: string; status?: string | null; product_id?: string | null; next_billing_date?: string | null; metadata?: Record<string, unknown> | null; customer?: Record<string, unknown> | null; discount_id?: string | null; created_at?: string | null }>;
  getPayment?: (id: string) => Promise<{ subscription_id?: string | null }>;
  /**
   * The activation path the webhook uses (billing-webhook.ts handleDentvideoEvent), handed a
   * subscription.active event built from Dodo's own record of the subscription.
   */
  activate: (evt: { type: string; data: Record<string, unknown>; timestamp?: string }, liveStatus: string) => Promise<{ status: number; body: Record<string, unknown> }>;
  store: CheckoutReturnStore;
  now?: () => Date;
};

/**
 * Ask Dodo about the subscription a return names and, when it is active,
 * switch the clinic on through the webhook's own path. Idempotent with the
 * webhook: the event carries the same data Dodo's webhook does, so whichever
 * arrives second finds the clinic already active with the same subscription
 * and changes nothing (applyTransition returns null: no second welcome,
 * no second first week, no second owner alert).
 */
export async function lookupReturn(clinic: { id: string; owner_id: string; plan: string }, ret: CheckoutReturn, deps: ReturnLookupDeps): Promise<ReturnLookupResult> {
  const now = deps.now?.() ?? new Date();
  if (!deps.apiKey || clinic.plan === "active" || !lookupDue(ret, now)) return "skipped";
  await deps.store.touch(clinic.id, ret, { checkedAt: now.toISOString() }).catch(() => {});
  let subscriptionId = ret.subscriptionId;
  try {
    if (!subscriptionId && ret.paymentId && deps.getPayment) subscriptionId = (await deps.getPayment(ret.paymentId)).subscription_id ?? null;
    if (!subscriptionId) return "skipped";
    const sub = await deps.getSubscription(subscriptionId);
    const meta = sub.metadata ?? {};
    // Only this clinic's own checkout: an id pasted from someone else's return never touches either clinic.
    if (String(meta.clinic_id ?? "") !== clinic.id || String(meta.owner_id ?? "").toLowerCase() !== clinic.owner_id.toLowerCase()) return "not_ours";
    const status = String(sub.status ?? "");
    if (NOT_PAID.has(status)) {
      await deps.store.touch(clinic.id, ret, { resolvedAt: now.toISOString(), resolution: "not_paid" }).catch(() => {});
      return "not_paid";
    }
    if (status !== "active") return "not_active";
    const data: Record<string, unknown> = {
      subscription_id: subscriptionId,
      product_id: sub.product_id ?? null,
      status: "active",
      next_billing_date: sub.next_billing_date ?? null,
      metadata: meta,
      customer: sub.customer ?? null,
      discount_id: sub.discount_id ?? null,
    };
    // The subscription's own creation time, not "now": a webhook that arrives later is then never
    // newer by accident of our clock, only equal in content (and so a no-op).
    const created = sub.created_at && Number.isFinite(Date.parse(sub.created_at)) ? new Date(Date.parse(sub.created_at)).toISOString() : undefined;
    const r = await deps.activate({ type: "subscription.active", data, ...(created ? { timestamp: created } : {}) }, status);
    if (r.status !== 200) return "error";
    if (r.body.plan === "active") {
      await deps.store.touch(clinic.id, ret, { resolvedAt: now.toISOString(), resolution: "activated" }).catch(() => {});
      return "activated";
    }
    if (r.body.ignored === "not a DentVideo product") return "not_ours";
    return "not_active";
  } catch (e) {
    console.warn("[dentvideo billing] return lookup failed", (e as Error).message);
    return "error";
  }
}

/** The production wiring of lookupReturn (Dodo's API, the webhook's handler). */
export async function liveReturnLookup(admin: SupabaseClient, clinic: { id: string; owner_id: string; plan: string }, ret: CheckoutReturn, store: CheckoutReturnStore): Promise<ReturnLookupResult> {
  const [{ dodoApiKey, dodoGetSubscription, dodoGetPayment }, { handleDentvideoEvent }] = await Promise.all([import("./dodo-account"), import("./billing-webhook")]);
  const apiKey = dodoApiKey();
  return lookupReturn(clinic, ret, {
    apiKey,
    getSubscription: (id) => dodoGetSubscription({ apiKey: apiKey ?? "" }, id),
    getPayment: (id) => dodoGetPayment({ apiKey: apiKey ?? "" }, id),
    activate: (evt, live) => handleDentvideoEvent(admin, evt as Parameters<typeof handleDentvideoEvent>[1], { dodoStatus: async () => live }),
    store,
  });
}
