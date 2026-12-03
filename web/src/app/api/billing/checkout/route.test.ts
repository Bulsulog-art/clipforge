import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// CF-MW-5 / CF-MW-6: every refusal goes back to Billing with a short code
// (never a raw JSON page), and a member cannot start a second subscription.

const state = {
  user: { id: "u1", email: "x@example.com" } as { id: string; email: string } | null,
  tier: "free",
  dodoThrows: false,
  dodoCalls: 0,
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { tier: state.tier } }) }) }) }),
  }),
}));
vi.mock("@/lib/dodo", () => ({
  dodoProductId: () => "pdt_test",
  createDodoCheckout: async () => {
    state.dodoCalls++;
    if (state.dodoThrows) throw new Error("dodo 500");
    return "https://checkout.dodopayments.com/session/abc";
  },
}));

const { GET } = await import("./route");
const call = (product: string) =>
  GET(new NextRequest(`https://clipforge.bulsulabs.com/api/billing/checkout?product=${product}`));

describe("GET /api/billing/checkout", () => {
  beforeEach(() => {
    state.user = { id: "u1", email: "x@example.com" };
    state.tier = "free";
    state.dodoThrows = false;
    state.dodoCalls = 0;
    process.env.DODO_API_KEY = "k";
  });

  it("a free user choosing a plan is sent to the Dodo checkout", async () => {
    const res = await call("clipforge_plus_yearly");
    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.headers.get("location")).toBe("https://checkout.dodopayments.com/session/abc");
  });

  it("a missing key goes back to Billing with checkout_error=unavailable", async () => {
    delete process.env.DODO_API_KEY;
    const res = await call("clipforge_plus_yearly");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toMatch(/\/dashboard\/billing\?checkout_error=unavailable$/);
  });

  it("a Dodo failure goes back to Billing with checkout_error=failed", async () => {
    state.dodoThrows = true;
    const res = await call("clipforge_plus_yearly");
    expect(res.headers.get("location")).toMatch(/checkout_error=failed$/);
  });

  it("a free user's top-up goes back with plan_required, without calling Dodo", async () => {
    const res = await call("clipforge_credits_topup");
    expect(res.headers.get("location")).toMatch(/checkout_error=plan_required$/);
    expect(state.dodoCalls).toBe(0);
  });

  it("a member cannot start a second subscription", async () => {
    state.tier = "pro";
    const res = await call("clipforge_plus_weekly");
    expect(res.headers.get("location")).toMatch(/checkout_error=already_subscribed$/);
    expect(state.dodoCalls).toBe(0);
  });

  it("a member can still buy a top-up", async () => {
    state.tier = "pro";
    const res = await call("clipforge_credits_topup");
    expect(res.headers.get("location")).toMatch(/dodopayments/);
  });

  it("an unknown product goes back with invalid_product", async () => {
    const res = await call("free_credits");
    expect(res.headers.get("location")).toMatch(/checkout_error=invalid_product$/);
  });

  it("an unauthenticated request still goes to login", async () => {
    state.user = null;
    const res = await call("clipforge_plus_yearly");
    expect(res.headers.get("location")).toMatch(/\/login\?redirect=/);
  });
});
