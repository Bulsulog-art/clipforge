import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MemoryOpsStore } from "./ops-alert";
import { handleAdminAction, type RouteDeps } from "./admin-action-route";
import type { ActionDeps } from "./admin-actions";
import type { AuditEntry } from "./admin-audit";
import { csrfToken } from "./admin-csrf";
import { checkoutStartedRecently, handleCheckoutReturn, markCheckoutStarted, returnHolds, supabaseCheckoutReturnStore, type CheckoutReturn } from "./checkout-return";

/**
 * The production store of checkout returns (review #334 #1, #2, #3, #8): the table when 0038 is applied,
 * Redis when it is not, and the app page's step on top of it. A fake PostgREST that keeps rows and applies
 * filters, so a write that misses its row shows up as a test failure, not a silent no-op.
 */

const CLINIC = "11111111-2222-3333-4444-555555555555";
const OWNER = "owner-1";
const NOW = new Date("2026-12-05T12:00:00Z");

type Row = Record<string, unknown>;
type Filter = [op: "eq" | "is" | "gte", k: string, v: unknown];

function fakeAdmin(opts: { missing?: boolean; events?: Row[]; subs?: Row[]; clinics?: Row[] } = {}) {
  const rows: Row[] = [];
  const writes: { op: string; table: string; values?: Row; filters: Filter[] }[] = [];
  let n = 0;
  const err = { code: "42P01", message: 'relation "public.dentvid_checkout_returns" does not exist' };
  const match = (r: Row, f: Filter[]) =>
    f.every(([op, k, v]) => (op === "eq" ? r[k] === v : op === "is" ? (r[k] ?? null) === v : String(r[k] ?? "") >= String(v)));
  const db = {
    from(table: string) {
      const f: Filter[] = [];
      let mode: "select" | "insert" | "update" = "select";
      let values: Row = {};
      let returning = false;
      const source = () => (table === "dentvid_checkout_returns" ? rows : table === "dentvid_events" ? (opts.events ?? []) : table === "dentvid_subscriptions" ? (opts.subs ?? []) : table === "dentvid_clinics" ? (opts.clinics ?? []) : []);
      const run = () => {
        if (opts.missing && table === "dentvid_checkout_returns") return { data: null, error: err };
        if (mode === "insert") {
          const row = { id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, ...values, last_checked_at: null, resolved_at: null, resolution: null };
          rows.push(row);
          writes.push({ op: "insert", table, values, filters: [] });
          return { data: returning ? { id: row.id } : null, error: null };
        }
        if (mode === "update") {
          const hit = rows.filter((r) => match(r, f));
          for (const r of hit) Object.assign(r, values);
          writes.push({ op: "update", table, values, filters: [...f] });
          return { data: returning ? hit.map((r) => ({ id: r.id })) : null, error: null };
        }
        const hit = source()
          .filter((r) => match(r, f))
          .sort((a, b) => String(b.returned_at ?? "").localeCompare(String(a.returned_at ?? "")));
        return { data: hit, error: null };
      };
      const q = {
        select: () => ((returning = mode !== "select"), q),
        insert: (v: Row) => ((mode = "insert"), (values = v), q),
        update: (v: Row) => ((mode = "update"), (values = v), q),
        eq: (k: string, v: unknown) => (f.push(["eq", k, v]), q),
        is: (k: string, v: unknown) => (f.push(["is", k, v]), q),
        gte: (k: string, v: unknown) => (f.push(["gte", k, v]), q),
        order: () => q,
        limit: () => q,
        single: async () => run(),
        maybeSingle: async () => {
          const r = run();
          return { data: Array.isArray(r.data) ? (r.data[0] ?? null) : r.data, error: r.error };
        },
        then: (resolve: (v: unknown) => void) => resolve(run()),
      };
      return q;
    },
  };
  return { admin: db as unknown as SupabaseClient, rows, writes };
}

const memKv = () => {
  const ops = new MemoryOpsStore();
  return { ops, kv: async () => ops };
};
const fresh = (over: Partial<CheckoutReturn> = {}) => ({ subscriptionId: "sub_1", paymentId: "pay_1", status: "active", ...over });

afterEach(() => vi.restoreAllMocks());

describe("supabaseCheckoutReturnStore, table applied (0038)", () => {
  it("record returns the row's uuid, so touch and resolve write the same row latest() reads", async () => {
    const { admin, rows, writes } = fakeAdmin();
    const { ops, kv } = memKv();
    const store = supabaseCheckoutReturnStore(admin, kv);
    const r = await store.record(CLINIC, fresh(), NOW);
    expect(r?.id).toMatch(/^[0-9a-f-]{36}$/);
    await store.touch(CLINIC, r!, { checkedAt: NOW.toISOString() });
    await store.touch(CLINIC, r!, { resolvedAt: NOW.toISOString(), resolution: "not_paid" });
    // Before this fix: 0 table updates, the patch went to Redis and the row stayed open.
    expect(writes.filter((w) => w.op === "update")).toHaveLength(2);
    expect(rows[0]).toMatchObject({ last_checked_at: NOW.toISOString(), resolved_at: NOW.toISOString(), resolution: "not_paid" });
    expect(await ops.get(`dv:checkout-return:${CLINIC}`)).toBeNull();
    const back = await store.latest(CLINIC);
    expect(back).toMatchObject({ id: r!.id, resolvedAt: NOW.toISOString(), resolution: "not_paid" });
    expect(returnHolds({ ret: back, plan: "trial", now: NOW })).toBe(false);
  });

  it("a refresh of the same return URL never re-marks it, resolved or not; a new payment attempt does", async () => {
    const { admin, rows } = fakeAdmin();
    const store = supabaseCheckoutReturnStore(admin, memKv().kv);
    const first = await store.record(CLINIC, fresh(), NOW);
    const later = new Date(NOW.getTime() + 60_000);
    expect(await store.record(CLINIC, fresh(), later)).toMatchObject({ id: first!.id, at: NOW.toISOString() });
    await store.touch(CLINIC, first!, { resolvedAt: later.toISOString(), resolution: "not_paid" });
    // The page keeps refreshing ?billing=success&subscription_id=sub_1: still one row, still settled.
    const again = await store.record(CLINIC, fresh(), new Date(later.getTime() + 4_000));
    expect(again?.resolvedAt).toBe(later.toISOString());
    expect(rows).toHaveLength(1);
    // Matching on the payment id alone counts as the same attempt too.
    await store.record(CLINIC, fresh({ subscriptionId: null }), new Date(later.getTime() + 8_000));
    expect(rows).toHaveLength(1);
    // A new attempt (a new subscription) after the first was settled: a new marker.
    const next = await store.record(CLINIC, fresh({ subscriptionId: "sub_2", paymentId: "pay_2" }), new Date(later.getTime() + 60_000));
    expect(next?.id).not.toBe(first!.id);
    expect(rows).toHaveLength(2);
  });

  it("clear settles every open marker of the clinic (the owner's admin action), and reports none the second time", async () => {
    const { admin, rows } = fakeAdmin();
    const store = supabaseCheckoutReturnStore(admin, memKv().kv);
    await store.record(CLINIC, fresh(), NOW);
    expect(await store.clear(CLINIC, NOW)).toBe(1);
    expect(rows[0]).toMatchObject({ resolution: "cleared", resolved_at: NOW.toISOString() });
    expect(await store.clear(CLINIC, NOW)).toBe(0);
  });

  it("a Redis marker written before 0038 was applied still holds while the table has no row", async () => {
    const { admin } = fakeAdmin();
    const { ops, kv } = memKv();
    await ops.set(`dv:checkout-return:${CLINIC}`, JSON.stringify({ at: NOW.toISOString(), subscriptionId: "sub_1", paymentId: null, status: "active" }), 3600);
    const back = await supabaseCheckoutReturnStore(admin, kv).latest(CLINIC);
    expect(back).toMatchObject({ subscriptionId: "sub_1" });
    expect(back?.id).toBeUndefined();
  });
});

describe("supabaseCheckoutReturnStore, table missing (42P01): Redis", () => {
  it("records, dedupes, touches and resolves in Redis, never in the table", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { admin, writes } = fakeAdmin({ missing: true });
    const { ops, kv } = memKv();
    const store = supabaseCheckoutReturnStore(admin, kv);
    const r = await store.record(CLINIC, fresh(), NOW);
    expect(r).toMatchObject({ subscriptionId: "sub_1" });
    expect(r?.id).toBeUndefined();
    expect(await store.record(CLINIC, fresh(), new Date(NOW.getTime() + 4_000))).toMatchObject({ at: NOW.toISOString() });
    await store.touch(CLINIC, r!, { resolvedAt: NOW.toISOString(), resolution: "not_paid" });
    const stored = JSON.parse((await ops.get(`dv:checkout-return:${CLINIC}`)) ?? "{}");
    expect(stored).toMatchObject({ resolvedAt: NOW.toISOString(), resolution: "not_paid" });
    expect(writes).toHaveLength(0);
    expect(await store.clear(CLINIC, NOW)).toBe(0);
    expect(warn).toHaveBeenCalled();
  });

  it("without the table and without Redis nothing is recorded (the old 15-minute behaviour)", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const store = supabaseCheckoutReturnStore(fakeAdmin({ missing: true }).admin, async () => null);
    expect(await store.record(CLINIC, fresh(), NOW)).toBeNull();
    expect(await store.latest(CLINIC)).toBeUndefined();
  });
});

describe("checkout started recently (review #334 #3)", () => {
  it("the checkout route's stamp, a checkout_opened event or a ledger row in the last two hours; nothing else", async () => {
    const { ops, kv } = memKv();
    expect(await checkoutStartedRecently(CLINIC, fakeAdmin().admin, NOW, kv)).toBe(false);
    await markCheckoutStarted(CLINIC, new Date(NOW.getTime() - 30 * 60_000), kv);
    expect(await checkoutStartedRecently(CLINIC, null, NOW, kv)).toBe(true);
    // Three hours later the stamp no longer counts (Redis would have dropped it; the time is checked too).
    expect(await checkoutStartedRecently(CLINIC, null, new Date(NOW.getTime() + 3 * 3600_000), kv)).toBe(false);
    void ops;
    const recent = new Date(NOW.getTime() - 3600_000).toISOString();
    const old = new Date(NOW.getTime() - 5 * 3600_000).toISOString();
    expect(await checkoutStartedRecently(CLINIC, fakeAdmin({ events: [{ clinic_id: CLINIC, name: "checkout_opened", created_at: recent }] }).admin, NOW, async () => null)).toBe(true);
    expect(await checkoutStartedRecently(CLINIC, fakeAdmin({ events: [{ clinic_id: CLINIC, name: "checkout_opened", created_at: old }] }).admin, NOW, async () => null)).toBe(false);
    expect(await checkoutStartedRecently(CLINIC, fakeAdmin({ events: [{ clinic_id: "other", name: "checkout_opened", created_at: recent }] }).admin, NOW, async () => null)).toBe(false);
    expect(await checkoutStartedRecently(CLINIC, fakeAdmin({ subs: [{ clinic_id: CLINIC, dodo_subscription_id: "sub_1", updated_at: recent }] }).admin, NOW, async () => null)).toBe(true);
  });
});

describe("the app page's step (handleCheckoutReturn)", () => {
  const clinic = { id: CLINIC, owner_id: OWNER, plan: "trial" };

  it("a real return (ids, a checkout opened) is recorded, looked up, and the plan reloaded when it was switched on", async () => {
    const { admin, rows } = fakeAdmin();
    const store = supabaseCheckoutReturnStore(admin, memKv().kv);
    const lookup = vi.fn(async () => "activated" as const);
    const step = await handleCheckoutReturn({ clinic, fresh: fresh(), store, started: async () => true, lookup, now: NOW });
    expect(rows).toHaveLength(1);
    expect(lookup).toHaveBeenCalledWith(expect.objectContaining({ id: rows[0].id }));
    expect(step).toMatchObject({ plan: "active", lookup: "activated" });
  });

  it("a forged link (no checkout opened by this clinic) records nothing and holds nobody", async () => {
    const { admin, rows } = fakeAdmin();
    const store = supabaseCheckoutReturnStore(admin, memKv().kv);
    const lookup = vi.fn(async () => "skipped" as const);
    const step = await handleCheckoutReturn({ clinic, fresh: fresh(), store, started: async () => false, lookup, now: NOW });
    expect(rows).toHaveLength(0);
    expect(step.returned).toBeNull();
    expect(lookup).not.toHaveBeenCalled();
  });

  it("an active clinic, or a settled marker, asks Dodo nothing", async () => {
    const { admin } = fakeAdmin();
    const store = supabaseCheckoutReturnStore(admin, memKv().kv);
    const lookup = vi.fn(async () => "skipped" as const);
    expect((await handleCheckoutReturn({ clinic: { ...clinic, plan: "active" }, fresh: fresh(), store, started: async () => true, lookup, now: NOW })).returned).toBeNull();
    const r = await store.record(CLINIC, fresh(), NOW);
    await store.touch(CLINIC, r!, { resolvedAt: NOW.toISOString(), resolution: "not_ours" });
    const step = await handleCheckoutReturn({ clinic, fresh: fresh(), store, started: async () => true, lookup, now: NOW });
    expect(step.returned?.resolution).toBe("not_ours");
    expect(lookup).not.toHaveBeenCalled();
  });

  it("a lookup that finds nothing yet keeps the plan as read (the page shows 'confirming')", async () => {
    const store = supabaseCheckoutReturnStore(fakeAdmin().admin, memKv().kv);
    const step = await handleCheckoutReturn({ clinic, fresh: fresh(), store, started: async () => true, lookup: async () => "not_active", now: NOW });
    expect(step).toMatchObject({ plan: "trial", lookup: "not_active" });
    expect(returnHolds({ ret: step.returned, plan: step.plan, now: NOW })).toBe(true);
  });
});

describe("admin route: clear_checkout_return (re-review N2)", () => {
  const ADMIN = "7d3f1c2a-9b8e-4f6d-a1c2-3e4f5a6b7c8d";
  const SESSION = "1f2e3d4c-5b6a-4978-8a9b-0c1d2e3f4a5b";
  const SECRET = "test-secret-at-least-16";
  const OTHER = "99999999-8888-4777-8666-555555555555";
  const viewer = { id: ADMIN, email: "owner@dentvideo.com", sessionId: SESSION, csrf: csrfToken(ADMIN, SESSION, SECRET) };
  const form = (o: Record<string, string> = {}) =>
    new URLSearchParams({ action: "clear_checkout_return", clinicId: CLINIC, csrf: viewer.csrf, confirm: "yes", back: `/admin/clinic/${CLINIC}`, ...o }).toString();
  const req = (body: string) =>
    new Request("https://dentvideo.com/api/dentvideo/admin/action", {
      method: "POST",
      headers: { origin: "https://dentvideo.com", "sec-fetch-site": "same-origin", host: "dentvideo.com", "content-type": "application/x-www-form-urlencoded" },
      body,
    });
  const flash = (res: Response) => new URL(res.headers.get("location")!, "https://x").searchParams.get("flash");

  /** The route as production wires it: the real store's clear() over a fake PostgREST and an in-memory Redis. */
  async function setup() {
    const f = fakeAdmin({ clinics: [{ id: CLINIC, plan: "trial" }, { id: OTHER, plan: "trial" }] });
    const { ops, kv } = memKv();
    const store = supabaseCheckoutReturnStore(f.admin, kv);
    const old = new Date(NOW.getTime() - 30 * 60_000);
    await store.record(CLINIC, fresh(), old);
    await store.record(OTHER, fresh({ subscriptionId: "sub_other", paymentId: "pay_other" }), old);
    const audits: AuditEntry[] = [];
    const actions = vi.fn(
      (): ActionDeps => ({
        db: f.admin,
        dentvid: { add: async () => undefined, getJob: async () => null } as unknown as ActionDeps["dentvid"],
        queueFor: () => ({ getJob: async () => null }) as unknown as ReturnType<ActionDeps["queueFor"]>,
        sendReady: async () => ({ sent: false, reason: "send failed" }) as Awaited<ReturnType<ActionDeps["sendReady"]>>,
        clearCheckoutReturn: (clinicId) => store.clear(clinicId),
      }),
    );
    const r: RouteDeps = {
      viewer: async () => viewer,
      allowedOrigins: ["https://dentvideo.com"],
      env: { DENTVIDEO_ADMIN_CSRF_SECRET: SECRET },
      limit: async () => true,
      actions,
      audit: async (e) => (audits.push(e), "stored"),
    };
    return { f, ops, store, r, audits, actions };
  }
  const open = (rows: Row[], clinic: string) => rows.filter((x) => x.clinic_id === clinic && x.resolved_at == null).length;

  it("a forged or missing CSRF token is refused: nothing runs, nothing is settled, nothing is audited", async () => {
    const { f, r, audits, actions } = await setup();
    expect(flash(await handleAdminAction(req(form({ csrf: "forged" })), r))).toBe("bad_csrf");
    expect(flash(await handleAdminAction(req(form({ csrf: "" })), r))).toBe("bad_csrf");
    expect(flash(await handleAdminAction(req(form({ csrf: csrfToken(ADMIN, "another-session-id-1", SECRET) })), r))).toBe("bad_csrf");
    expect(actions).not.toHaveBeenCalled();
    expect(audits).toEqual([]);
    expect(open(f.rows, CLINIC)).toBe(1);
  });

  it("settles only that clinic's markers, writes an audit row, and the clinic may pay again", async () => {
    const { f, store, r, audits } = await setup();
    const res = await handleAdminAction(req(form()), r);
    expect(res.status).toBe(303);
    expect(flash(res)).toBe("return_cleared");
    expect(open(f.rows, CLINIC)).toBe(0);
    expect(f.rows.find((x) => x.clinic_id === CLINIC)).toMatchObject({ resolution: "cleared" });
    // Another clinic's hold is untouched.
    expect(open(f.rows, OTHER)).toBe(1);
    expect(f.rows.find((x) => x.clinic_id === OTHER)).toMatchObject({ resolved_at: null, resolution: null });
    const clearWrite = f.writes.find((w) => w.op === "update" && w.values?.resolution === "cleared");
    expect(clearWrite?.filters).toEqual(expect.arrayContaining([["eq", "clinic_id", CLINIC], ["is", "resolved_at", null]]));
    expect(audits).toEqual([expect.objectContaining({ adminId: ADMIN, action: "clear_checkout_return", clinicId: CLINIC, outcome: "ok", params: { clinicId: CLINIC } })]);
    const after = await store.latest(CLINIC);
    expect(after && returnHolds({ ret: after, plan: "trial", now: NOW })).toBe(false);
  });

  it("a second clear has nothing to settle: refused and audited as such", async () => {
    const { r, audits } = await setup();
    await handleAdminAction(req(form()), r);
    expect(flash(await handleAdminAction(req(form()), r))).toBe("no_return_hold");
    expect(audits[1]).toMatchObject({ action: "clear_checkout_return", outcome: "refused", detail: expect.stringContaining("no_return_hold") });
  });
});
