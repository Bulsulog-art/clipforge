/**
 * ClipForge's Dodo subscription ledger (clipforge.dodo_subscriptions,
 * supabase/liman/0028). Security finding N5 in docs/SECURITY.md.
 *
 * A Dodo deactivation (cancelled / on_hold / expired / failed) names an
 * account through metadata user_id or the checkout email, and neither is
 * proof of anything: a stranger can pay one week under a victim's id or
 * address and cancel. So a deactivation downgrades only:
 *   - the user the ledger says the subscription belongs to (not the event),
 *   - if that subscription was active for them before this event,
 *   - and if they have no other active Dodo subscription.
 *
 * A subscription with no ledger row (paid before the ledger, or its row
 * could not be written) is looked up in credit_events: a subscription that
 * granted credits belongs to the user it granted them to. One that never
 * granted anything never upgraded anyone, so its deactivation changes nothing.
 *
 * Before 0028 is applied the table is missing: the webhook then keeps the old
 * behaviour (downgrade the named account) and says so in the log, so nothing
 * 500s in a loop and no activation is lost.
 */

// The supabase-js builder is loosely typed here so tests can pass a small fake.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = { from: (table: string) => any };
type PgError = { code?: string; message?: string } | null | undefined;

export const LEDGER_TABLE = "dodo_subscriptions";

export type LedgerStatus = "active" | "on_hold" | "cancelled" | "expired" | "failed" | "inactive";
export type LedgerRow = { subscription_id: string; user_id: string; status: LedgerStatus };

/** 0028 not applied: the table is unknown, as Postgres or PostgREST reports it. */
export const ledgerMissing = (e: PgError) =>
  !!e &&
  (e.code === "42P01" ||
    e.code === "PGRST205" ||
    /relation .* does not exist|Could not find the .* table/i.test(e.message ?? ""));

export function statusForEvent(type: string): LedgerStatus | null {
  switch (type) {
    case "subscription.active":
    case "subscription.renewed":
      return "active";
    case "subscription.on_hold":
      return "on_hold";
    case "subscription.cancelled":
      return "cancelled";
    case "subscription.expired":
      return "expired";
    case "subscription.failed":
      return "failed";
    default:
      return null;
  }
}

export type Res<T> = { ok: true; value: T } | { ok: false; missing: boolean; error: string };
const fail = (e: PgError | Error): { ok: false; missing: boolean; error: string } => ({
  ok: false,
  missing: ledgerMissing(e as PgError),
  error: (e as { message?: string })?.message ?? "unknown error",
});

async function run<T>(fn: () => Promise<{ data: T; error: PgError }>): Promise<Res<T>> {
  try {
    const { data, error } = await fn();
    return error ? fail(error) : { ok: true, value: data };
  } catch (e) {
    return fail(e as Error);
  }
}

export async function readLedger(db: Db, subscriptionId: string): Promise<Res<LedgerRow | null>> {
  return run(() => db.from(LEDGER_TABLE).select("subscription_id, user_id, status").eq("subscription_id", subscriptionId).maybeSingle());
}

/** Insert the subscription, or update its status; never moves an existing row to another user. */
async function writeLedger(
  db: Db,
  row: { subscription_id: string; user_id: string; status: LedgerStatus; product_id?: string | null; last_event_type: string },
  exists: boolean,
): Promise<Res<null>> {
  const now = new Date().toISOString();
  const update = () =>
    run(() =>
      db
        .from(LEDGER_TABLE)
        .update({ status: row.status, last_event_type: row.last_event_type, updated_at: now, ...(row.product_id ? { product_id: row.product_id } : {}) })
        .eq("subscription_id", row.subscription_id),
    );
  if (exists) return update().then((r) => (r.ok ? { ok: true as const, value: null } : r));
  const ins = await run(() => db.from(LEDGER_TABLE).insert({ ...row, updated_at: now }));
  if (ins.ok) return { ok: true, value: null };
  // Two deliveries for a new subscription at once: the other one inserted it.
  if (/23505|duplicate key/i.test(ins.error)) return update().then((r) => (r.ok ? { ok: true as const, value: null } : r));
  return ins;
}

export type ActivationResult =
  | { kind: "recorded"; userId: string }
  | { kind: "ledger-missing"; userId: string }
  | { kind: "error"; error: string };

/**
 * Record an activation/renewal. The ledger's owner wins over the event's
 * named account, so a later event cannot move a subscription to someone else.
 */
export async function recordActivation(
  db: Db,
  a: { subscriptionId: string; userId: string; productId?: string | null; eventType: string },
): Promise<ActivationResult> {
  const cur = await readLedger(db, a.subscriptionId);
  if (!cur.ok) return cur.missing ? { kind: "ledger-missing", userId: a.userId } : { kind: "error", error: cur.error };
  const owner = cur.value?.user_id ?? a.userId;
  if (cur.value && cur.value.user_id !== a.userId) {
    console.warn("[dodo] activation names another account than the ledger; keeping the ledger's owner", a.subscriptionId);
  }
  const w = await writeLedger(
    db,
    { subscription_id: a.subscriptionId, user_id: owner, status: "active", product_id: a.productId ?? null, last_event_type: a.eventType },
    !!cur.value,
  );
  if (!w.ok) return w.missing ? { kind: "ledger-missing", userId: owner } : { kind: "error", error: w.error };
  return { kind: "recorded", userId: owner };
}

/**
 * What a deactivation does. `record` writes the subscription's new status to
 * the ledger; the caller runs it only AFTER the profile change succeeded, so
 * a failed downgrade leaves the row active and Dodo's retry downgrades again.
 */
export type DeactivationDecision =
  | { kind: "downgrade"; userId: string; record: () => Promise<Res<null>> }
  | { kind: "legacy"; userId: string } // 0028 not applied: old behaviour
  | { kind: "keep"; reason: string; record?: () => Promise<Res<null>> }
  | { kind: "error"; error: string };

/** The user a pre-ledger subscription granted credits to (grant_credits metadata), or null. */
async function grantedTo(db: Db, subscriptionId: string): Promise<Res<string | null>> {
  const r = await run<{ user_id: string }[] | null>(() =>
    db
      .from("credit_events")
      .select("user_id")
      .eq("kind", "subscription_grant")
      .eq("metadata->>subscription_id", subscriptionId)
      .order("created_at", { ascending: true })
      .limit(1),
  );
  if (!r.ok) return r;
  return { ok: true, value: r.value?.[0]?.user_id ?? null };
}

export async function decideDeactivation(
  db: Db,
  d: { subscriptionId: string | null | undefined; eventUserId: string; eventType: string },
): Promise<DeactivationDecision> {
  const status = statusForEvent(d.eventType);
  if (!status || status === "active") return { kind: "keep", reason: "not a deactivation" };
  if (!d.subscriptionId) return { kind: "keep", reason: "no subscription id" };

  const cur = await readLedger(db, d.subscriptionId);
  if (!cur.ok) {
    if (cur.missing) {
      console.warn("[dodo] subscription ledger missing (apply supabase/liman/0028); deactivation uses the event's account", d.subscriptionId);
      return { kind: "legacy", userId: d.eventUserId };
    }
    return { kind: "error", error: cur.error };
  }

  let row = cur.value;
  if (!row) {
    // Pre-ledger subscription, or one whose ledger write failed: who did it pay for?
    const g = await grantedTo(db, d.subscriptionId);
    if (!g.ok) return { kind: "error", error: g.error };
    if (!g.value) {
      console.warn("[dodo] deactivation for a subscription that never paid for anyone; no change", d.eventType, d.subscriptionId);
      return { kind: "keep", reason: "unknown subscription" };
    }
    row = { subscription_id: d.subscriptionId, user_id: g.value, status: "active" };
  }
  if (row.user_id !== d.eventUserId) {
    console.warn("[dodo] deactivation names another account than the subscription's owner; using the owner", d.subscriptionId);
  }
  const owner = row.user_id;
  const record = () => writeLedger(db, { subscription_id: d.subscriptionId!, user_id: owner, status, last_event_type: d.eventType }, !!cur.value);

  if (row.status !== "active") {
    console.warn("[dodo] deactivation for a subscription that was not active; no downgrade", d.eventType, d.subscriptionId);
    return { kind: "keep", reason: "subscription not active", record };
  }

  const others = await run<{ subscription_id: string }[] | null>(() =>
    db.from(LEDGER_TABLE).select("subscription_id").eq("user_id", owner).eq("status", "active").neq("subscription_id", d.subscriptionId).limit(1),
  );
  if (!others.ok) return { kind: "error", error: others.error };
  if ((others.value ?? []).length > 0) {
    console.warn("[dodo] user still has another active subscription; no downgrade", d.subscriptionId);
    return { kind: "keep", reason: "another active subscription", record };
  }
  return { kind: "downgrade", userId: owner, record };
}
