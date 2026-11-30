import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * N5 (docs/SECURITY.md): ClipForge Dodo deactivations. A cancel / hold /
 * expiry / failure used to set profiles.tier = 'free' for whatever account the
 * event named (metadata user_id or the unverified checkout email). Now it only
 * downgrades the owner of the subscription in clipforge.dodo_subscriptions,
 * when it was their active subscription and they have no other one.
 */

type Row = Record<string, unknown>;
type Err = { code?: string; message: string };

/** A small PostgREST stand-in: filters, single/list reads, insert, update, injected errors. */
function fakeDb(rows: Record<string, Row[]>) {
  const fails: { table: string; op: string; error: Err }[] = [];
  const missing = new Set<string>();
  const writes: { table: string; op: string; payload: unknown }[] = [];
  const failFor = (table: string, op: string) => {
    if (missing.has(table)) return { code: "PGRST205", message: `Could not find the table 'clipforge.${table}' in the schema cache` };
    const i = fails.findIndex((f) => f.table === table && f.op === op);
    if (i < 0) return null;
    return fails.splice(i, 1)[0].error;
  };
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let op: "select" | "update" = "select";
    let payload: Row = {};
    let lim = Infinity;
    const matches = () => (rows[table] ?? []).filter((r) => filters.every((f) => f(r)));
    const get = (r: Row, col: string) => {
      const m = /^(\w+)->>(\w+)$/.exec(col);
      return m ? (r[m[1]] as Row | null)?.[m[2]] : r[col];
    };
    const finish = () => {
      const err = failFor(table, op);
      if (err) return { data: null, error: err };
      if (op === "update") {
        writes.push({ table, op, payload });
        for (const r of matches()) Object.assign(r, payload);
        return { data: null, error: null };
      }
      return { data: matches().slice(0, lim).map((r) => ({ ...r })), error: null };
    };
    const q = {
      select: () => q,
      update: (p: Row) => ((op = "update"), (payload = p), q),
      insert: (p: Row) => {
        const err = failFor(table, "insert");
        if (err) return Promise.resolve({ data: null, error: err });
        const list = (rows[table] ??= []);
        if (table === "dodo_subscriptions" && list.some((r) => r.subscription_id === p.subscription_id)) {
          return Promise.resolve({ data: null, error: { code: "23505", message: "duplicate key value violates unique constraint" } });
        }
        writes.push({ table, op: "insert", payload: p });
        list.push({ ...p });
        return Promise.resolve({ data: null, error: null });
      },
      eq: (col: string, v: unknown) => (filters.push((r) => get(r, col) === v), q),
      neq: (col: string, v: unknown) => (filters.push((r) => get(r, col) !== v), q),
      ilike: (col: string, v: unknown) => (filters.push((r) => String(r[col]).toLowerCase() === String(v).toLowerCase()), q),
      order: () => q,
      limit: (n: number) => ((lim = n), q),
      maybeSingle: () => {
        const r = finish();
        if (r.error) return Promise.resolve(r);
        const list = r.data as Row[];
        if (list.length > 1) return Promise.resolve({ data: null, error: { code: "PGRST116", message: "multiple rows" } });
        return Promise.resolve({ data: list[0] ?? null, error: null });
      },
      then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(finish()).then(ok, ko),
    };
    return q;
  };
  const grants: Row[] = [];
  const rpc = (name: string, args: Row) => {
    if (name === "grant_credits") {
      // Like the real RPC: one grant per reference.
      if (!grants.some((g) => g.p_reference === args.p_reference)) {
        grants.push(args);
        (rows.credit_events ??= []).push({ user_id: args.p_user_id, kind: args.p_kind, reference: args.p_reference, metadata: args.p_metadata });
      }
    }
    return Promise.resolve({ data: null, error: null });
  };
  return { rows, fails, missing, writes, grants, client: { from, rpc } };
}

let cloud = fakeDb({});
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => cloud.client }));
vi.mock("@/lib/dentvid/supabase", () => ({ dvAdmin: () => ({}) }));
vi.mock("@/lib/queue", () => ({ dentvidQueue: { add: async () => {} } }));

const SECRET = "whsec_" + Buffer.from("test-secret-for-dodo-webhooks").toString("base64");
process.env.DODO_WEBHOOK_SECRET = SECRET;
process.env.DODO_PRODUCT_PLUS_WEEKLY = "pdt_cf_week";

let n = 0;
function signed(event: unknown) {
  const body = JSON.stringify(event);
  const id = `msg_ledger_${++n}`;
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = createHmac("sha256", Buffer.from(SECRET.replace(/^whsec_/, ""), "base64")).update(`${id}.${ts}.${body}`).digest("base64");
  return new Request("https://dentvideo.com/api/dodo/webhook", {
    method: "POST",
    headers: { "webhook-id": id, "webhook-timestamp": ts, "webhook-signature": `v1,${sig}`, "content-type": "application/json" },
    body,
  });
}

async function post(event: unknown) {
  const { POST } = await import("./route");
  const res = await POST(signed(event));
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

const VICTIM = "2d0c5e8a-3f4b-4c7d-9e0f-1a2b3c4d5e6f";
const ATTACKER = "3e1d6f9b-4a5c-4d8e-8f1a-2b3c4d5e6f70";

const ev = (type: string, sub: string, meta: Record<string, unknown> = { user_id: VICTIM }, extra: Record<string, unknown> = {}) => ({
  type,
  data: { subscription_id: sub, product_id: "pdt_cf_week", previous_billing_date: "2026-11-08T10:00:00Z", metadata: meta, ...extra },
});

const tierOf = (id: string) => cloud.rows.profiles.find((p) => p.id === id)?.tier;
const ledger = (sub: string) => (cloud.rows.dodo_subscriptions ?? []).find((r) => r.subscription_id === sub);

beforeEach(() => {
  cloud = fakeDb({
    profiles: [
      { id: VICTIM, email: "victim@x.example", tier: "free" },
      { id: ATTACKER, email: "attacker@x.example", tier: "free" },
    ],
    dodo_subscriptions: [],
    credit_events: [],
  });
});

describe("N5: ClipForge Dodo deactivations go through the subscription ledger", () => {
  // Proof of concept: before the fix this downgraded the victim.
  it("security: a stranger's subscription cancelled under the victim's id does not downgrade the victim", async () => {
    await post(ev("subscription.active", "sub_victim"));
    expect(tierOf(VICTIM)).toBe("starter");
    // The attacker never paid for this subscription under the victim (no ledger row, no grant).
    const res = await post(ev("subscription.cancelled", "sub_attacker"));
    expect(res.status).toBe(200);
    expect(tierOf(VICTIM)).toBe("starter"); // before the fix: "free"
    expect(res.body).toMatchObject({ unchanged: "unknown subscription" });
  });

  it("security: the same attack through the unverified checkout email", async () => {
    await post(ev("subscription.active", "sub_victim"));
    const res = await post(ev("subscription.cancelled", "sub_attacker", {}, { customer: { email: "victim@x.example" } }));
    expect(res.status).toBe(200);
    expect(tierOf(VICTIM)).toBe("starter");
  });

  it("security: a stranger who paid one week under the victim and cancels leaves the victim's own plan alone", async () => {
    await post(ev("subscription.active", "sub_victim"));
    await post(ev("subscription.active", "sub_attacker")); // the attacker pays a week under the victim's id
    expect(ledger("sub_attacker")).toMatchObject({ user_id: VICTIM, status: "active" });
    const res = await post(ev("subscription.cancelled", "sub_attacker"));
    expect(res.body).toMatchObject({ unchanged: "another active subscription" });
    expect(tierOf(VICTIM)).toBe("starter");
    expect(ledger("sub_attacker")?.status).toBe("cancelled");
    expect(ledger("sub_victim")?.status).toBe("active");
  });

  it("security: a deactivation naming another account acts on the ledger's owner, never on the named account", async () => {
    await post(ev("subscription.active", "sub_attacker", { user_id: ATTACKER }));
    cloud.rows.profiles.find((p) => p.id === VICTIM)!.tier = "starter";
    await post(ev("subscription.cancelled", "sub_attacker", { user_id: VICTIM }));
    expect(tierOf(VICTIM)).toBe("starter");
    expect(tierOf(ATTACKER)).toBe("free");
  });

  it("security: a later activation naming another account cannot move a subscription in the ledger", async () => {
    await post(ev("subscription.active", "sub_attacker", { user_id: ATTACKER }));
    await post(ev("subscription.renewed", "sub_attacker", { user_id: VICTIM }, { previous_billing_date: "2026-11-15T10:00:00Z" }));
    expect(ledger("sub_attacker")?.user_id).toBe(ATTACKER);
    expect(cloud.grants.every((g) => g.p_user_id === ATTACKER)).toBe(true);
  });

  it("the user's own cancel downgrades them", async () => {
    await post(ev("subscription.active", "sub_victim"));
    const res = await post(ev("subscription.cancelled", "sub_victim"));
    expect(res.status).toBe(200);
    expect(tierOf(VICTIM)).toBe("free");
    expect(ledger("sub_victim")).toMatchObject({ status: "cancelled", last_event_type: "subscription.cancelled" });
  });

  it("on_hold downgrades, and the same subscription recovering re-activates", async () => {
    await post(ev("subscription.active", "sub_victim"));
    await post(ev("subscription.on_hold", "sub_victim"));
    expect(tierOf(VICTIM)).toBe("free");
    await post(ev("subscription.active", "sub_victim", { user_id: VICTIM }, { previous_billing_date: "2026-11-15T10:00:00Z" }));
    expect(tierOf(VICTIM)).toBe("starter");
    expect(ledger("sub_victim")?.status).toBe("active");
  });

  it("activation writes the ledger", async () => {
    const res = await post(ev("subscription.active", "sub_victim"));
    expect(res.status).toBe(200);
    expect(ledger("sub_victim")).toMatchObject({ user_id: VICTIM, status: "active", product_id: "pdt_cf_week", last_event_type: "subscription.active" });
  });

  it("a replayed cancel is harmless: the second one changes nothing, even after the user re-subscribes elsewhere", async () => {
    await post(ev("subscription.active", "sub_victim"));
    await post(ev("subscription.cancelled", "sub_victim"));
    // The user comes back through the App Store (RevenueCat sets the tier).
    cloud.rows.profiles.find((p) => p.id === VICTIM)!.tier = "starter";
    const res = await post(ev("subscription.cancelled", "sub_victim"));
    expect(res.body).toMatchObject({ unchanged: "subscription not active" });
    expect(tierOf(VICTIM)).toBe("starter");
  });

  it("a replayed activation grants once and keeps one ledger row", async () => {
    await post(ev("subscription.active", "sub_victim"));
    await post(ev("subscription.active", "sub_victim"));
    expect(cloud.grants).toHaveLength(1);
    expect(cloud.rows.dodo_subscriptions.filter((r) => r.subscription_id === "sub_victim")).toHaveLength(1);
  });

  it("pre-ledger subscriber (no row, credits granted before): their own cancel still downgrades", async () => {
    cloud.rows.profiles.find((p) => p.id === VICTIM)!.tier = "starter";
    cloud.rows.credit_events.push({ user_id: VICTIM, kind: "subscription_grant", reference: "dodo:sub:sub_old:initial", metadata: { provider: "dodo", subscription_id: "sub_old" } });
    const res = await post(ev("subscription.cancelled", "sub_old"));
    expect(res.status).toBe(200);
    expect(tierOf(VICTIM)).toBe("free");
    expect(ledger("sub_old")).toMatchObject({ user_id: VICTIM, status: "cancelled" });
  });

  it("security: pre-ledger subscriber, stranger's never-paid subscription under their id: no downgrade", async () => {
    cloud.rows.profiles.find((p) => p.id === VICTIM)!.tier = "starter";
    cloud.rows.credit_events.push({ user_id: VICTIM, kind: "subscription_grant", reference: "dodo:sub:sub_old:initial", metadata: { provider: "dodo", subscription_id: "sub_old" } });
    await post(ev("subscription.failed", "sub_attacker"));
    await post(ev("subscription.cancelled", "sub_attacker"));
    expect(tierOf(VICTIM)).toBe("starter");
  });

  it("ledger write error on activation: credits and tier are kept, 500 so Dodo retries, the retry records it without a second grant", async () => {
    cloud.fails.push({ table: "dodo_subscriptions", op: "insert", error: { code: "08006", message: "connection failure" } });
    const r1 = await post(ev("subscription.active", "sub_victim"));
    expect(r1.status).toBe(500);
    expect(tierOf(VICTIM)).toBe("starter");
    expect(cloud.grants).toHaveLength(1);
    const r2 = await post(ev("subscription.active", "sub_victim"));
    expect(r2.status).toBe(200);
    expect(cloud.grants).toHaveLength(1);
    expect(ledger("sub_victim")?.status).toBe("active");
  });

  it("ledger read error on a cancel: 500 and no downgrade; the retry downgrades", async () => {
    await post(ev("subscription.active", "sub_victim"));
    cloud.fails.push({ table: "dodo_subscriptions", op: "select", error: { code: "08006", message: "connection failure" } });
    const r1 = await post(ev("subscription.cancelled", "sub_victim"));
    expect(r1.status).toBe(500);
    expect(tierOf(VICTIM)).toBe("starter");
    const r2 = await post(ev("subscription.cancelled", "sub_victim"));
    expect(r2.status).toBe(200);
    expect(tierOf(VICTIM)).toBe("free");
  });

  it("ledger write error after the downgrade: 500, and the retry still finds the subscription active and completes", async () => {
    await post(ev("subscription.active", "sub_victim"));
    cloud.fails.push({ table: "dodo_subscriptions", op: "update", error: { code: "08006", message: "connection failure" } });
    const r1 = await post(ev("subscription.cancelled", "sub_victim"));
    expect(r1.status).toBe(500);
    expect(ledger("sub_victim")?.status).toBe("active");
    const r2 = await post(ev("subscription.cancelled", "sub_victim"));
    expect(r2.status).toBe(200);
    expect(tierOf(VICTIM)).toBe("free");
    expect(ledger("sub_victim")?.status).toBe("cancelled");
  });

  it("a failed downgrade is not recorded as done: 500, ledger stays active, the retry downgrades", async () => {
    await post(ev("subscription.active", "sub_victim"));
    cloud.fails.push({ table: "profiles", op: "update", error: { message: "timeout" } });
    const r1 = await post(ev("subscription.cancelled", "sub_victim"));
    expect(r1.status).toBe(500);
    expect(ledger("sub_victim")?.status).toBe("active");
    await post(ev("subscription.cancelled", "sub_victim"));
    expect(tierOf(VICTIM)).toBe("free");
  });

  describe("before 0028 is applied (table missing)", () => {
    beforeEach(() => {
      cloud.missing.add("dodo_subscriptions");
    });

    it("activation still grants and upgrades, and answers 200 (no retry loop)", async () => {
      const res = await post(ev("subscription.active", "sub_victim"));
      expect(res.status).toBe(200);
      expect(cloud.grants).toHaveLength(1);
      expect(tierOf(VICTIM)).toBe("starter");
    });

    it("a cancel keeps the old behaviour and answers 200", async () => {
      await post(ev("subscription.active", "sub_victim"));
      const res = await post(ev("subscription.cancelled", "sub_victim"));
      expect(res.status).toBe(200);
      expect(tierOf(VICTIM)).toBe("free");
    });
  });
});
