import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterPaid, FIRST_TOUCH_TIMEOUT_MS, type ActivationDeps, type PaidInput } from "./billing-activation";
import { handleDentvideoEvent } from "./billing-webhook";
import { _resetEventBackoff } from "./events-server";

/**
 * payment_succeeded comes from Dodo's (or Apple's) webhook, whose request carries no campaign tags: it
 * takes the paying clinic's own owner's account first touch (G4). Best effort: a lookup that fails or
 * is slow only means the event goes without it, and never touches the activation.
 */

const A = { id: "11111111-2222-3333-4444-555555555555", owner_id: "owner-a" };
const B = { id: "22222222-3333-4444-5555-666666666666", owner_id: "owner-b" };
const META = { utm_source: "meta", utm_medium: "paid", utm_campaign: "dv_us_lpv", utm_content: "final" };

type Row = { name: string; props: Record<string, unknown>; clinic_id: string | null };

/** Liman's users and the event table; every account lookup is logged. */
function fakeDb(users: Record<string, { app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown> }>) {
  const events: Row[] = [];
  const asked: string[] = [];
  const db = {
    from: (table: string) => ({
      insert: (row: Row) => {
        if (table === "dentvid_events") events.push(row);
        return Promise.resolve({ error: null });
      },
    }),
    auth: {
      admin: {
        getUserById: async (id: string) => {
          asked.push(id);
          return users[id] ? { data: { user: { id, ...users[id] } }, error: null } : { data: { user: null }, error: { message: "User not found" } };
        },
      },
    },
  };
  return { db: db as unknown as SupabaseClient, events, asked };
}

const deps = (over: Partial<ActivationDeps> = {}): ActivationDeps => ({
  enqueueWeek: vi.fn(async () => "queued" as const),
  sendWelcome: vi.fn(async () => "sent"),
  alert: vi.fn(async () => "sent"),
  clinicRef: vi.fn(async (_db: SupabaseClient, id: string) => ({ id })),
  markPaid: vi.fn(async () => {}),
  adConversion: vi.fn(async () => "recorded"),
  metaPurchase: vi.fn(async () => "skipped"),
  ownerInternal: vi.fn(async () => false),
  ...over,
});

const paid = (clinic: { id: string; owner_id: string }): PaidInput => ({ clinic, from: "trial", first: true, tier: "practice", interval: "month", event: "subscription.active", source: "dodo", adConversion: true });

const OWN = { tier: "practice", interval: "month", first: true, activated: true, event: "subscription.active", source: "dodo" };

beforeEach(() => _resetEventBackoff());
afterEach(() => vi.useRealTimers());

describe("payment_succeeded: the owner's first touch", () => {
  it("carries the paying clinic's owner's tags, marked as the account's, beside its own props", async () => {
    const f = fakeDb({ "owner-a": { app_metadata: { product: "dentvideo", dv_first_touch: META } } });
    const r = await afterPaid(f.db, deps(), paid(A));
    expect(r).toEqual({ firstWeek: "queued", welcomeEmail: "sent" });
    await vi.waitFor(() => expect(f.events).toHaveLength(1));
    expect(f.events[0]).toMatchObject({ name: "payment_succeeded", clinic_id: A.id });
    expect(f.events[0].props).toEqual({ ...OWN, ...META, utm_from: "account" });
    // Looked up once, for this clinic's own owner.
    expect(f.asked).toEqual(["owner-a"]);
  });

  it("an owner without one (or with one only in user_metadata): the event as before", async () => {
    const f = fakeDb({ "owner-a": { app_metadata: { product: "dentvideo" }, user_metadata: { dv_first_touch: META } } });
    await afterPaid(f.db, deps(), paid(A));
    await vi.waitFor(() => expect(f.events).toHaveLength(1));
    expect(f.events[0].props).toEqual(OWN);
  });

  it("cross-account: each clinic's payment gets its own owner's tags, never another's", async () => {
    const f = fakeDb({ "owner-a": { app_metadata: { dv_first_touch: META } }, "owner-b": { app_metadata: { product: "dentvideo" } } });
    await afterPaid(f.db, deps(), paid(B));
    await afterPaid(f.db, deps(), paid(A));
    await vi.waitFor(() => expect(f.events).toHaveLength(2));
    const byClinic = Object.fromEntries(f.events.map((e) => [e.clinic_id, e.props]));
    expect(byClinic[B.id]).toEqual(OWN);
    expect(byClinic[A.id]).toEqual({ ...OWN, ...META, utm_from: "account" });
    expect(f.asked).toEqual(["owner-b", "owner-a"]);
  });

  it("a failed lookup: the payment is recorded without tags, and the activation goes on unchanged", async () => {
    const f = fakeDb({});
    const d = deps({ ownerFirstTouch: vi.fn(async () => Promise.reject(new Error("liman down"))) });
    const r = await afterPaid(f.db, d, paid(A));
    expect(r).toEqual({ firstWeek: "queued", welcomeEmail: "sent" });
    expect(d.enqueueWeek).toHaveBeenCalledWith(f.db, A.id);
    expect(d.adConversion).toHaveBeenCalled();
    await vi.waitFor(() => expect(f.events).toHaveLength(1));
    expect(f.events[0].props).toEqual(OWN);
    // The default lookup on a client that cannot read users at all: the same.
    const noAuth = { from: f.db.from } as unknown as SupabaseClient;
    expect(await afterPaid(noAuth, deps(), paid(A))).toEqual({ firstWeek: "queued", welcomeEmail: "sent" });
  });

  it("a lookup that hangs is given up after FIRST_TOUCH_TIMEOUT_MS: the week is still queued, the event still recorded", async () => {
    vi.useFakeTimers();
    const f = fakeDb({});
    const d = deps({ ownerFirstTouch: () => new Promise(() => {}) });
    let done = false;
    const run = afterPaid(f.db, d, paid(A)).then((r) => ((done = true), r));
    await vi.advanceTimersByTimeAsync(FIRST_TOUCH_TIMEOUT_MS - 1);
    expect(done).toBe(false);
    expect(d.enqueueWeek).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(await run).toEqual({ firstWeek: "queued", welcomeEmail: "sent" });
    expect(f.events.map((e) => e.props)).toEqual([OWN]);
  });

  it("through the Dodo webhook: the clinic row's owner is looked up; an event naming another owner is ignored before any lookup", async () => {
    const clinic = { id: A.id, owner_id: "owner-a", plan: "trial", plan_tier: null, dodo_subscription_id: null, plan_renews_at: null };
    const users = { "owner-a": { app_metadata: { dv_first_touch: META } }, "owner-b": { app_metadata: { dv_first_touch: { utm_source: "google", utm_medium: "cpc" } } } };
    const f = fakeDb(users);
    // The webhook reads and updates dentvid_clinics too: a minimal builder over the one clinic row.
    const db = {
      ...f.db,
      auth: (f.db as unknown as { auth: unknown }).auth,
      from(table: string) {
        if (table === "dentvid_events") return f.db.from(table);
        const filters: [string, unknown][] = [];
        let patch: Record<string, unknown> | null = null;
        const q = {
          select: () => q,
          update: (p: Record<string, unknown>) => ((patch = p), q),
          insert: () => q,
          upsert: () => q,
          eq: (k: string, v: unknown) => (filters.push([k, v]), q),
          neq: () => q,
          maybeSingle: async () => ({ data: filters.every(([k, v]) => (clinic as Record<string, unknown>)[k] === v) ? { ...clinic } : null, error: null }),
          then(resolve: (v: unknown) => void) {
            if (table === "dentvid_items") return resolve({ count: 0, error: null });
            if (patch) Object.assign(clinic, patch);
            return resolve({ error: null });
          },
        };
        return q;
      },
    } as unknown as SupabaseClient;
    const evt = (owner: string) => ({
      type: "subscription.active",
      data: {
        subscription_id: "sub_1",
        product_id: "pdt_0NrVai0xqpQKU8H3Zj3QN",
        status: "active",
        next_billing_date: "2026-12-08T00:00:00Z",
        metadata: { app: "dentvideo", clinic_id: A.id, owner_id: owner, plan: "practice" },
      },
    });
    // Another owner's id on this clinic's payment: refused as suspicious, nobody's account is read.
    expect((await handleDentvideoEvent(db, evt("owner-b"), deps())).status).toBe(200);
    expect(f.asked).toEqual([]);
    expect(f.events).toEqual([]);
    expect(clinic.plan).toBe("trial");
    // The clinic's own owner: looked up by the row's owner id, and the payment carries that account's tags.
    expect((await handleDentvideoEvent(db, evt("owner-a"), deps())).status).toBe(200);
    await vi.waitFor(() => expect(f.events.filter((e) => e.name === "payment_succeeded")).toHaveLength(1));
    expect(f.asked).toEqual(["owner-a"]);
    expect(f.events.find((e) => e.name === "payment_succeeded")!.props).toMatchObject({ ...META, utm_from: "account" });
  });
});
