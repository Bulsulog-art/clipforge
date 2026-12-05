import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { checkoutBlock } from "./billing";
import { handleDentvideoEvent } from "./billing-webhook";
import { lookupReturn, parseCheckoutReturn, returnHolds, type CheckoutReturn, type CheckoutReturnStore } from "./checkout-return";

const CLINIC = "11111111-2222-3333-4444-555555555555";
const OWNER = "owner-1";
const NOW = new Date("2026-12-05T12:00:00Z");
const minsAgo = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString();

const ret = (over: Partial<CheckoutReturn> = {}): CheckoutReturn => ({ at: minsAgo(20), subscriptionId: "sub_1", paymentId: "pay_1", status: "active", ...over });

describe("parseCheckoutReturn", () => {
  it("reads Dodo's return parameters and nothing else", () => {
    expect(parseCheckoutReturn({ billing: "success", subscription_id: "sub_1", payment_id: "pay_1", status: "active" })).toMatchObject({ subscriptionId: "sub_1", paymentId: "pay_1", status: "active" });
    // A bare ?billing=success (typed by hand, an old bookmark) is not a return from checkout.
    expect(parseCheckoutReturn({ billing: "success" })).toBeNull();
    expect(parseCheckoutReturn({ billing: "cancel", subscription_id: "sub_1" })).toBeNull();
    // Malformed ids are dropped, never stored.
    expect(parseCheckoutReturn({ billing: "success", subscription_id: "x'; drop table", status: "ACTIVE<script>" })).toBeNull();
  });
});

describe("a return from checkout with no webhook yet", () => {
  const clinic = { plan: "trial", dodo_subscription_id: null };

  it("blocks a second checkout past the 15-minute grace (before this change: allowed)", () => {
    expect(checkoutBlock({ clinic, subs: [], now: NOW })).toBeNull();
    expect(checkoutBlock({ clinic, subs: [], returned: ret({ at: minsAgo(20) }), now: NOW })).toEqual({ code: "confirming" });
    expect(checkoutBlock({ clinic, subs: [], returned: ret({ at: minsAgo(47 * 60) }), now: NOW })).toEqual({ code: "confirming" });
  });

  it("lets go after 48 hours, once resolved, or when Dodo says the payment did not go through", () => {
    expect(checkoutBlock({ clinic, subs: [], returned: ret({ at: minsAgo(49 * 60) }), now: NOW })).toBeNull();
    expect(checkoutBlock({ clinic, subs: [], returned: ret({ resolvedAt: minsAgo(1) }), now: NOW })).toBeNull();
    expect(checkoutBlock({ clinic, subs: [], returned: ret({ status: "failed" }), now: NOW })).toBeNull();
    expect(checkoutBlock({ clinic, subs: [], returned: ret(), returnedLive: "cancelled", now: NOW })).toBeNull();
  });

  it("holds 'processing' but a 'requires_customer_action' return only for an hour", () => {
    expect(returnHolds({ ret: ret({ status: "processing", at: minsAgo(5 * 60) }), plan: "trial", now: NOW })).toBe(true);
    expect(returnHolds({ ret: ret({ status: "requires_customer_action", at: minsAgo(30) }), plan: "trial", now: NOW })).toBe(true);
    expect(returnHolds({ ret: ret({ status: "requires_customer_action", at: minsAgo(90) }), plan: "trial", now: NOW })).toBe(false);
  });

  it("a later ledger row that ended the subscription lifts the hold", () => {
    const subs = [{ dodo_subscription_id: "sub_1", status: "failed", updated_at: minsAgo(5) }] as unknown as Parameters<typeof checkoutBlock>[0]["subs"];
    expect(checkoutBlock({ clinic, subs, returned: ret(), now: NOW })).toBeNull();
  });
});

/* ---------------------------------------------------- live lookup + webhook */

type Clinic = { id: string; owner_id: string; plan: string; plan_tier: string | null; dodo_subscription_id: string | null; plan_renews_at: string | null };

function fakeDb(clinic: Clinic) {
  const updates: Record<string, unknown>[] = [];
  const db = {
    from(table: string) {
      const filters: [string, unknown][] = [];
      let patch: Record<string, unknown> | null = null;
      const q = {
        select: () => q,
        update: (p: Record<string, unknown>) => ((patch = p), q),
        insert: () => q,
        upsert: () => q,
        eq: (k: string, v: unknown) => (filters.push([k, v]), q),
        neq: () => q,
        gte: () => q,
        lt: () => q,
        maybeSingle: async () => ({ data: filters.every(([k, v]) => (clinic as Record<string, unknown>)[k] === v) ? { ...clinic } : null, error: null }),
        then(resolve: (v: unknown) => void) {
          if (table === "dentvid_items") return resolve({ count: 0, error: null });
          if (patch && table === "dentvid_clinics") {
            updates.push(patch);
            Object.assign(clinic, patch);
          }
          return resolve({ error: null });
        },
      };
      return q;
    },
  };
  return { db: db as unknown as SupabaseClient, updates, clinic };
}

const unpaid = (): Clinic => ({ id: CLINIC, owner_id: OWNER, plan: "trial", plan_tier: null, dodo_subscription_id: null, plan_renews_at: null });

const dodoSub = (status = "active") => ({
  subscription_id: "sub_1",
  status,
  product_id: "pdt_0NrVai0xqpQKU8H3Zj3QN",
  next_billing_date: "2027-01-05T00:00:00Z",
  created_at: "2026-12-05T11:40:00Z",
  metadata: { app: "dentvideo", clinic_id: CLINIC, owner_id: OWNER, plan: "practice" },
  customer: { customer_id: "cus_1", email: "owner@example.com" },
});

function memStore() {
  const touches: Record<string, unknown>[] = [];
  const store: CheckoutReturnStore = {
    latest: async () => null,
    record: async (_c, r) => ({ at: NOW.toISOString(), ...r }),
    touch: async (_c, _r, patch) => void touches.push(patch),
  };
  return { store, touches };
}

describe("live lookup of a return (DODO_API_KEY set)", () => {
  it("activates exactly once through the webhook path; the webhook that arrives later is a no-op", async () => {
    const { db, clinic, updates } = fakeDb(unpaid());
    const enqueueWeek = vi.fn(async () => "queued" as const);
    const afterPaid = vi.fn(async () => {});
    const deps = { enqueueWeek, afterPaid } as unknown as Parameters<typeof handleDentvideoEvent>[2];
    const { store, touches } = memStore();
    const r = await lookupReturn({ id: CLINIC, owner_id: OWNER, plan: "trial" }, ret(), {
      apiKey: "k",
      getSubscription: async () => dodoSub(),
      activate: (evt, live) => handleDentvideoEvent(db, evt as Parameters<typeof handleDentvideoEvent>[1], { ...deps, dodoStatus: async () => live }),
      store,
      now: () => NOW,
    });
    expect(r).toBe("activated");
    expect(clinic.plan).toBe("active");
    expect(clinic.plan_tier).toBe("practice");
    expect(enqueueWeek).toHaveBeenCalledTimes(1);
    expect(touches.some((t) => t.resolution === "activated")).toBe(true);
    const writes = updates.length;

    // Dodo's own webhook, same subscription, arrives afterwards.
    const late = await handleDentvideoEvent(db, { type: "subscription.active", timestamp: "2026-12-05T11:41:00Z", data: { ...dodoSub(), status: "active" } } as Parameters<typeof handleDentvideoEvent>[1], { ...deps, dodoStatus: async () => "active" });
    expect(late.status).toBe(200);
    expect(enqueueWeek).toHaveBeenCalledTimes(1);
    expect(updates.length).toBe(writes);
  });

  it("a lookup error keeps the block and activates nothing", async () => {
    const { db, clinic } = fakeDb(unpaid());
    const activate = vi.fn((evt: { type: string; data: Record<string, unknown> }, live: string) => handleDentvideoEvent(db, evt as Parameters<typeof handleDentvideoEvent>[1], { dodoStatus: async () => live }));
    const { store, touches } = memStore();
    const r = await lookupReturn({ id: CLINIC, owner_id: OWNER, plan: "trial" }, ret(), {
      apiKey: "k",
      getSubscription: async () => {
        throw new Error("Dodo 503");
      },
      activate,
      store,
      now: () => NOW,
    });
    expect(r).toBe("error");
    expect(activate).not.toHaveBeenCalled();
    expect(clinic.plan).toBe("trial");
    expect(touches.some((t) => t.resolvedAt)).toBe(false);
    expect(checkoutBlock({ clinic: { plan: clinic.plan }, subs: [], returned: ret(), now: NOW })).toEqual({ code: "confirming" });
  });

  it("an activation that fails on our side is an error, not 'activated'", async () => {
    const { store, touches } = memStore();
    const r = await lookupReturn({ id: CLINIC, owner_id: OWNER, plan: "trial" }, ret(), {
      apiKey: "k",
      getSubscription: async () => dodoSub(),
      activate: async () => ({ status: 500, body: { error: "db" } }),
      store,
      now: () => NOW,
    });
    expect(r).toBe("error");
    expect(touches.some((t) => t.resolvedAt)).toBe(false);
  });

  it("another clinic's subscription id in the URL touches nobody", async () => {
    const activate = vi.fn();
    const { store } = memStore();
    const r = await lookupReturn({ id: "99999999-2222-3333-4444-555555555555", owner_id: "owner-2", plan: "trial" }, ret(), {
      apiKey: "k",
      getSubscription: async () => dodoSub(),
      activate,
      store,
      now: () => NOW,
    });
    expect(r).toBe("not_ours");
    expect(activate).not.toHaveBeenCalled();
  });

  it("still processing: the hold stays; failed: the hold is lifted", async () => {
    const activate = vi.fn();
    const a = memStore();
    expect(await lookupReturn({ id: CLINIC, owner_id: OWNER, plan: "trial" }, ret(), { apiKey: "k", getSubscription: async () => dodoSub("pending"), activate, store: a.store, now: () => NOW })).toBe("not_active");
    expect(a.touches.some((t) => t.resolvedAt)).toBe(false);
    const b = memStore();
    expect(await lookupReturn({ id: CLINIC, owner_id: OWNER, plan: "trial" }, ret(), { apiKey: "k", getSubscription: async () => dodoSub("failed"), activate, store: b.store, now: () => NOW })).toBe("not_paid");
    expect(b.touches.some((t) => t.resolution === "not_paid")).toBe(true);
    expect(activate).not.toHaveBeenCalled();
  });

  it("without a key, or asked a moment ago, it does not call Dodo", async () => {
    const getSubscription = vi.fn(async () => dodoSub());
    const { store } = memStore();
    expect(await lookupReturn({ id: CLINIC, owner_id: OWNER, plan: "trial" }, ret(), { apiKey: null, getSubscription, activate: vi.fn(), store, now: () => NOW })).toBe("skipped");
    expect(await lookupReturn({ id: CLINIC, owner_id: OWNER, plan: "trial" }, ret({ checkedAt: new Date(NOW.getTime() - 5_000).toISOString() }), { apiKey: "k", getSubscription, activate: vi.fn(), store, now: () => NOW })).toBe("skipped");
    expect(getSubscription).not.toHaveBeenCalled();
  });
});
