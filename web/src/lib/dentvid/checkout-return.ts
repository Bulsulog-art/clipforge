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
  CHECKOUT_START_WINDOW_MS,
  NOT_PAID,
  RETURN_HOLD_MS,
  RETURN_LOOKUP_EVERY_MS,
  RETURN_STILL_CONFIRMING,
  RETURN_ACTION_HOLD_MS,
  lookupDue,
  parseCheckoutReturn,
  returnHolds,
  sameAttempt,
  type CheckoutReturn,
} from "./checkout-return-rule";
import { CHECKOUT_START_WINDOW_MS, NOT_PAID, RETURN_HOLD_MS, lookupDue, returnHolds, sameAttempt, type CheckoutReturn } from "./checkout-return-rule";

/* ------------------------------------------------------------------ store */

export interface CheckoutReturnStore {
  /** The clinic's newest return, null if none, undefined when nothing can be read. */
  latest(clinicId: string): Promise<CheckoutReturn | null | undefined>;
  /**
   * Record a return, unless it is the payment attempt already recorded (same subscription or payment id,
   * resolved or not: the "confirming" page refreshes the same return URL every few seconds) or another
   * marker still holds (a second tab never moves its time).
   */
  record(clinicId: string, r: Omit<CheckoutReturn, "at">, now?: Date): Promise<CheckoutReturn | null>;
  /** Remember that Dodo was asked (throttle) and, optionally, that the return is settled. Same backend as latest(). */
  touch(clinicId: string, ret: CheckoutReturn, patch: { checkedAt?: string; resolvedAt?: string; resolution?: string }): Promise<void>;
  /** The owner's admin action: settle every open marker of the clinic. Returns how many were open (null: not known). */
  clear(clinicId: string, now?: Date): Promise<number | null>;
}

type PgError = { code?: string; message?: string } | null | undefined;
const missing = (e: PgError) =>
  !!e &&
  (e.code === "42P01" || e.code === "42703" || e.code === "PGRST204" || e.code === "PGRST205" || /relation .* does not exist|Could not find the .* (table|column)/i.test(e.message ?? ""));

type Row = {
  id?: string;
  returned_at: string;
  subscription_id: string | null;
  payment_id: string | null;
  status: string | null;
  last_checked_at: string | null;
  resolved_at: string | null;
  resolution?: string | null;
};
const fromRow = (r: Row): CheckoutReturn => ({
  ...(r.id ? { id: String(r.id) } : {}),
  at: r.returned_at,
  subscriptionId: r.subscription_id,
  paymentId: r.payment_id,
  status: r.status,
  checkedAt: r.last_checked_at,
  resolvedAt: r.resolved_at,
  resolution: r.resolution ?? null,
});

/** Redis (the fallback while 0038 is not applied, and the checkout-started stamp). */
export type Kv = { get(key: string): Promise<string | null>; set(key: string, value: string, ttlSec: number): Promise<unknown> };
const kvKey = (clinicId: string) => `dv:checkout-return:${clinicId}`;
const startedKey = (clinicId: string) => `dv:checkout-started:${clinicId}`;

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
 * the old behaviour. A marker lives in one backend: a table row (it has an
 * `id`) is updated in the table, a Redis marker in Redis, so touch() always
 * writes where latest() reads.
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
      if (!v) return null;
      const { id: _id, ...r } = JSON.parse(v) as CheckoutReturn;
      void _id;
      return r;
    } catch {
      return undefined;
    }
  }
  async function kvWrite(clinicId: string, r: CheckoutReturn): Promise<boolean> {
    const s = await kv().catch(() => null);
    if (!s) return false;
    try {
      const { id: _id, ...plain } = r;
      void _id;
      // Kept for the rest of the hold, counted from the return (a touch never extends it).
      const left = Math.ceil((Date.parse(r.at) + RETURN_HOLD_MS - Date.now()) / 1000);
      await s.set(kvKey(clinicId), JSON.stringify(plain), Math.max(60, Math.min(left, Math.ceil(RETURN_HOLD_MS / 1000))));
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
            .select("id, returned_at, subscription_id, payment_id, status, last_checked_at, resolved_at, resolution")
            .eq("clinic_id", clinicId)
            .order("returned_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (!error) {
            if (data) return fromRow(data as Row);
            // Nothing in the table: a marker written to Redis before 0038 was applied still counts (48 h at most).
            return (await kvRead(clinicId)) ?? null;
          }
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
      // The same payment attempt (the page refreshes its return URL): never a second marker, never a new clock,
      // and a settled one stays settled.
      if (prev && sameAttempt(prev, r)) return prev;
      // Another return still holds (a second tab, another attempt): its time is kept.
      if (prev && !prev.resolvedAt && now.getTime() - Date.parse(prev.at) < RETURN_HOLD_MS) return prev;
      const at = now.toISOString();
      const row: CheckoutReturn = { at, subscriptionId: r.subscriptionId, paymentId: r.paymentId, status: r.status, checkedAt: null, resolvedAt: null, resolution: null };
      if (!tableMissing && admin) {
        try {
          const { data, error } = await admin
            .from("dentvid_checkout_returns")
            .insert({
              clinic_id: clinicId,
              returned_at: at,
              subscription_id: r.subscriptionId,
              payment_id: r.paymentId,
              status: r.status,
              params: { subscription_id: r.subscriptionId, payment_id: r.paymentId, status: r.status },
            })
            .select("id")
            .single();
          if (!error) {
            const id = (data as { id?: string } | null)?.id;
            return id ? { ...row, id: String(id) } : row;
          }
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
      if (ret.id) {
        if (!admin) return;
        const upd: Record<string, unknown> = {};
        if (patch.checkedAt) upd.last_checked_at = patch.checkedAt;
        if (patch.resolvedAt) upd.resolved_at = patch.resolvedAt;
        if (patch.resolution) upd.resolution = patch.resolution;
        if (!Object.keys(upd).length) return;
        try {
          const { error } = await admin.from("dentvid_checkout_returns").update(upd).eq("id", ret.id).eq("clinic_id", clinicId);
          if (error && !noteMissing(error)) console.warn("[dentvideo] could not update the checkout return", error.message);
        } catch (e) {
          console.warn("[dentvideo] could not update the checkout return", (e as Error).message);
        }
        return;
      }
      await kvWrite(clinicId, {
        ...ret,
        ...(patch.checkedAt ? { checkedAt: patch.checkedAt } : {}),
        ...(patch.resolvedAt ? { resolvedAt: patch.resolvedAt } : {}),
        ...(patch.resolution ? { resolution: patch.resolution } : {}),
      });
    },
    async clear(clinicId, now = new Date()) {
      const at = now.toISOString();
      let open: number | null = 0;
      if (!tableMissing && admin) {
        try {
          const { data, error } = await admin
            .from("dentvid_checkout_returns")
            .update({ resolved_at: at, resolution: "cleared" })
            .eq("clinic_id", clinicId)
            .is("resolved_at", null)
            .select("id");
          if (error && !noteMissing(error)) {
            console.warn("[dentvideo] could not clear the checkout return", error.message);
            open = null;
          } else if (!error) open = Array.isArray(data) ? data.length : null;
        } catch (e) {
          console.warn("[dentvideo] could not clear the checkout return", (e as Error).message);
          open = null;
        }
      }
      const k = await kvRead(clinicId);
      if (k && !k.resolvedAt) {
        await kvWrite(clinicId, { ...k, resolvedAt: at, resolution: "cleared" });
        if (open !== null) open += 1;
      }
      return open;
    },
  };
  return store;
}

/* ------------------------------------------------- did this clinic pay? */

/** Stamped by /api/dentvideo/checkout when it hands the clinic a checkout URL (Redis, two hours). */
export async function markCheckoutStarted(clinicId: string, now = new Date(), kv: () => Promise<Kv | null> = defaultKv): Promise<void> {
  try {
    await (await kv())?.set(startedKey(clinicId), now.toISOString(), Math.ceil(CHECKOUT_START_WINDOW_MS / 1000));
  } catch {
    /* the events table and the ledger still say it */
  }
}

/**
 * Did this clinic open a checkout in the last two hours? A return is recorded only then (review #334):
 * a ?billing=success link sent by someone else, to a clinic that never paid, blocks nothing.
 * Evidence, any of: the checkout route's Redis stamp, a checkout_opened event (dentvid_events), or a
 * subscription ledger row touched in the window (the webhook already heard of it).
 */
export async function checkoutStartedRecently(
  clinicId: string,
  admin: SupabaseClient | null,
  now = new Date(),
  kv: () => Promise<Kv | null> = defaultKv,
): Promise<boolean> {
  const since = now.getTime() - CHECKOUT_START_WINDOW_MS;
  try {
    const v = await (await kv())?.get(startedKey(clinicId));
    if (v && Date.parse(v) >= since) return true;
  } catch {
    /* next source */
  }
  if (!admin) return false;
  try {
    const { data, error } = await admin
      .from("dentvid_events")
      .select("id")
      .eq("clinic_id", clinicId)
      .eq("name", "checkout_opened")
      .gte("created_at", new Date(since).toISOString())
      .limit(1);
    if (!error && (data?.length ?? 0) > 0) return true;
  } catch {
    /* next source */
  }
  try {
    const { data, error } = await admin.from("dentvid_subscriptions").select("dodo_subscription_id").eq("clinic_id", clinicId).gte("updated_at", new Date(since).toISOString()).limit(1);
    if (!error && (data?.length ?? 0) > 0) return true;
  } catch {
    /* nothing else to ask */
  }
  return false;
}

/* ----------------------------------------------------- the app page's step */

export type ReturnStep = {
  /** The marker the page goes on with (recorded now, or the latest one). */
  returned: CheckoutReturn | null;
  /** The plan after a lookup that switched it on ("active"), else the plan the page read. */
  plan: string;
  lookup: ReturnLookupResult | null;
};

/**
 * What /dentvideo/app does with a return from checkout, kept here so it is tested:
 *   1. ?billing=success with Dodo's ids, and the clinic opened a checkout in the last two hours → record it
 *      (deduped on the ids, so the page's refreshes never re-mark it);
 *   2. otherwise the latest marker;
 *   3. while it holds and the plan is not on, ask Dodo (throttled) and switch the plan on through the
 *      webhook's path; the page then reloads the plan.
 */
export async function handleCheckoutReturn(args: {
  clinic: { id: string; owner_id: string; plan: string };
  fresh: Omit<CheckoutReturn, "at"> | null;
  store: CheckoutReturnStore;
  started: () => Promise<boolean>;
  lookup: (ret: CheckoutReturn) => Promise<ReturnLookupResult>;
  now?: Date;
}): Promise<ReturnStep> {
  const { clinic, store } = args;
  if (clinic.plan === "active") return { returned: null, plan: clinic.plan, lookup: null };
  let returned: CheckoutReturn | null = null;
  if (args.fresh && (await args.started().catch(() => false))) returned = await store.record(clinic.id, args.fresh, args.now);
  if (!returned) returned = (await store.latest(clinic.id).catch(() => null)) ?? null;
  if (!returned || !returnHolds({ ret: returned, plan: clinic.plan, now: args.now })) return { returned, plan: clinic.plan, lookup: null };
  const lookup = await args.lookup(returned);
  return { returned, plan: lookup === "activated" ? "active" : clinic.plan, lookup };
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
  /** The clinic's plan as stored now (after a lost race with the webhook). */
  planNow?: () => Promise<string | null>;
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
    if (String(meta.clinic_id ?? "") !== clinic.id || String(meta.owner_id ?? "").toLowerCase() !== clinic.owner_id.toLowerCase()) {
      // Settled: a link naming someone else's subscription holds nobody (and asks Dodo no more).
      await deps.store.touch(clinic.id, ret, { resolvedAt: now.toISOString(), resolution: "not_ours" }).catch(() => {});
      return "not_ours";
    }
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
    if (r.body.ignored === "not a DentVideo product") {
      await deps.store.touch(clinic.id, ret, { resolvedAt: now.toISOString(), resolution: "not_ours" }).catch(() => {});
      return "not_ours";
    }
    // The webhook may have switched it on a moment before us (its update won; ours changed nothing, or was
    // stale): the clinic's own row is the answer, not our event's body.
    if (deps.planNow && (await deps.planNow().catch(() => null)) === "active") {
      await deps.store.touch(clinic.id, ret, { resolvedAt: now.toISOString(), resolution: "activated" }).catch(() => {});
      return "activated";
    }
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
    planNow: async () => {
      const { data } = await admin.from("dentvid_clinics").select("plan").eq("id", clinic.id).maybeSingle();
      return (data as { plan?: string } | null)?.plan ?? null;
    },
  });
}
