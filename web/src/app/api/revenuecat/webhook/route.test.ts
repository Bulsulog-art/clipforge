import { beforeEach, describe, expect, it, vi } from "vitest";

// ClipForge's App Store money path. Success: a purchase grants credits and
// Plus. Failure: a failed write is retried (non-2xx), never acknowledged; an
// anonymous purchase is credited through its alias; auto-renew off keeps Plus.

const U = "11111111-2222-4333-8444-555555555555";

const state = {
  profiles: new Set<string>([U]),
  rpcCalls: [] as { fn: string; args: Record<string, unknown> }[],
  updates: [] as { values: Record<string, unknown>; id: unknown }[],
  rpcError: null as { message: string } | null,
  updateError: null as { message: string } | null,
};

vi.mock("@/lib/supabase/server", () => ({
  createServiceClient: () => ({
    from: () => {
      let pendingUpdate: Record<string, unknown> | null = null;
      let eqId: unknown = null;
      const q = {
        select: () => q,
        update: (values: Record<string, unknown>) => {
          pendingUpdate = values;
          return q;
        },
        eq: (_c: string, v: unknown) => {
          eqId = v;
          if (pendingUpdate) {
            state.updates.push({ values: pendingUpdate, id: v });
            return Promise.resolve({ error: state.updateError });
          }
          return q;
        },
        maybeSingle: async () => ({ data: state.profiles.has(String(eqId)) ? { id: eqId } : null, error: null }),
      };
      return q;
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      state.rpcCalls.push({ fn, args });
      return { data: 1, error: state.rpcError };
    },
  }),
}));

process.env.REVENUECAT_WEBHOOK_AUTH = "test-webhook-secret";
const { POST } = await import("./route");

function hook(event: Record<string, unknown>, auth = "Bearer test-webhook-secret") {
  return POST(
    new Request("https://clipforge.bulsulabs.com/api/revenuecat/webhook", {
      method: "POST",
      headers: { authorization: auth, "content-type": "application/json" },
      body: JSON.stringify({ event }),
    }),
  );
}

describe("POST /api/revenuecat/webhook (ClipForge)", () => {
  beforeEach(() => {
    state.profiles = new Set([U]);
    state.rpcCalls.length = 0;
    state.updates.length = 0;
    state.rpcError = null;
    state.updateError = null;
  });

  it("rejects a request without the shared secret", async () => {
    const res = await hook({ type: "INITIAL_PURCHASE", app_user_id: U }, "Bearer wrong");
    expect(res.status).toBe(401);
    expect(state.rpcCalls).toHaveLength(0);
  });

  it("grants the weekly allowance and Plus on a first purchase", async () => {
    const res = await hook({ type: "INITIAL_PURCHASE", app_user_id: U, product_id: "clipforge_plus_weekly", transaction_id: "t1" });
    expect(res.status).toBe(200);
    expect(state.rpcCalls).toEqual([
      { fn: "grant_credits", args: expect.objectContaining({ p_user_id: U, p_amount: 30, p_kind: "subscription_grant", p_reference: "t1" }) },
    ]);
    expect(state.updates).toEqual([{ values: { tier: "starter", revenuecat_app_user_id: U }, id: U }]);
  });

  it("does not acknowledge a purchase whose credit grant failed, so RevenueCat retries", async () => {
    state.rpcError = { message: "connection reset" };
    const res = await hook({ type: "INITIAL_PURCHASE", app_user_id: U, product_id: "clipforge_plus_yearly", transaction_id: "t2" });
    expect(res.status).toBe(500);
    expect(state.updates).toHaveLength(0);
  });

  it("does not acknowledge a top-up whose grant failed", async () => {
    state.rpcError = { message: "timeout" };
    const res = await hook({ type: "NON_RENEWING_PURCHASE", app_user_id: U, product_id: "clipforge_credits_topup", transaction_id: "t3" });
    expect(res.status).toBe(500);
  });

  it("retries when the Plus upgrade write fails after the grant", async () => {
    state.updateError = { message: "db down" };
    const res = await hook({ type: "RENEWAL", app_user_id: U, product_id: "clipforge_plus_weekly", transaction_id: "t4" });
    expect(res.status).toBe(500);
  });

  it("credits a purchase made under an anonymous id through its alias", async () => {
    const res = await hook({
      type: "NON_RENEWING_PURCHASE",
      app_user_id: "$RCAnonymousID:abc",
      aliases: ["$RCAnonymousID:abc", U],
      product_id: "clipforge_credits_topup",
      transaction_id: "t5",
    });
    expect(res.status).toBe(200);
    expect(state.rpcCalls[0].args).toEqual(expect.objectContaining({ p_user_id: U, p_amount: 40, p_kind: "purchase" }));
  });

  it("acknowledges and drops an event that only ever names anonymous ids", async () => {
    const res = await hook({ type: "INITIAL_PURCHASE", app_user_id: "$RCAnonymousID:x", aliases: ["$RCAnonymousID:x"] });
    expect(res.status).toBe(200);
    expect(state.rpcCalls).toHaveLength(0);
  });

  it("asks for a retry when a real user id has no profile yet", async () => {
    const other = "99999999-2222-4333-8444-555555555555";
    const res = await hook({ type: "INITIAL_PURCHASE", app_user_id: other, product_id: "clipforge_plus_weekly" });
    expect(res.status).toBe(503);
    expect(state.rpcCalls).toHaveLength(0);
  });

  it("keeps Plus when auto-renew is switched off (paid period still running)", async () => {
    const res = await hook({ type: "CANCELLATION", app_user_id: U, product_id: "clipforge_plus_yearly", cancel_reason: "UNSUBSCRIBE" });
    expect(res.status).toBe(200);
    expect(state.updates).toHaveLength(0);
  });

  it("keeps Plus during a billing-issue grace period", async () => {
    const res = await hook({ type: "BILLING_ISSUE", app_user_id: U, product_id: "clipforge_plus_weekly" });
    expect(res.status).toBe(200);
    expect(state.updates).toHaveLength(0);
  });

  it("drops to free on EXPIRATION", async () => {
    const res = await hook({ type: "EXPIRATION", app_user_id: U, product_id: "clipforge_plus_weekly" });
    expect(res.status).toBe(200);
    expect(state.updates).toEqual([{ values: { tier: "free" }, id: U }]);
  });

  it("treats an Apple refund (CANCELLATION / CUSTOMER_SUPPORT) of a pack as a claw-back", async () => {
    const res = await hook({
      type: "CANCELLATION",
      app_user_id: U,
      product_id: "clipforge_credits_topup",
      cancel_reason: "CUSTOMER_SUPPORT",
      transaction_id: "t6",
    });
    expect(res.status).toBe(200);
    expect(state.rpcCalls).toEqual([{ fn: "record_refund", args: expect.objectContaining({ p_amount: 40, p_reference: "t6" }) }]);
  });

  it("revokes Plus on a refunded subscription and retries if that write fails", async () => {
    const ok = await hook({ type: "CANCELLATION", app_user_id: U, product_id: "clipforge_plus_weekly", cancel_reason: "CUSTOMER_SUPPORT" });
    expect(ok.status).toBe(200);
    expect(state.updates).toEqual([{ values: { tier: "free" }, id: U }]);

    state.updateError = { message: "db down" };
    const failed = await hook({ type: "CANCELLATION", app_user_id: U, product_id: "clipforge_plus_weekly", cancel_reason: "CUSTOMER_SUPPORT" });
    expect(failed.status).toBe(500);
  });
});
