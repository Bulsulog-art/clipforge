import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP_TEXT } from "@/content/dentvideo-app";
import { ACCOUNT_TEXT } from "@/content/dentvideo-account";

/**
 * POST /api/dentvideo/billing/change-plan moves money: Dodo charges the
 * prorated difference the moment change-plan is called. route.test.ts covers
 * the happy path and the plan rules; this file covers what must never reach
 * Dodo's change-plan call: another clinic's row or subscription, an ended
 * subscription, a malformed body, the rate limit, and a Dodo failure
 * (answered as a calm 502, never as success). HTTP is mocked; nothing is
 * charged.
 */

const OWNER_A = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const OWNER_B = "2d0c5e8a-3f4b-4c7d-9e0f-1a2b3c4d5e6f";
const CLINIC_A = "aaaaaaaa-0000-4000-8000-00000000000a";
const CLINIC_B = "bbbbbbbb-0000-4000-8000-00000000000b";
const STARTER = "pdt_0NrVahwZsINvy3TNz2H35";

type Row = Record<string, unknown>;
let me: string | null;
let rows: Row[];
let leak: boolean;
let limited: boolean;

// The owner's own client: RLS shows only rows with owner_id = the caller, unless `leak` simulates a policy bug.
vi.mock("@/lib/dentvid/auth", () => ({
  dvSession: async () => ({
    user: me ? { id: me } : null,
    db: {
      from: () => {
        const filters: ((r: Row) => boolean)[] = [];
        const q = {
          select: () => q,
          eq: (k: string, v: unknown) => (filters.push((r) => leak || r[k] === v), q),
          maybeSingle: async () => ({ data: rows.find((r) => (leak || r.owner_id === me) && filters.every((f) => f(r))) ?? null, error: null }),
        };
        return q;
      },
    },
  }),
}));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvErrors: async () => APP_TEXT.en.errors, dvLocale: async () => "en" }));
vi.mock("@/lib/rate-limit-server", () => ({
  rateLimited: async () => (limited ? Response.json({ error: "Too many" }, { status: 429 }) : null),
}));

const fetchMock = vi.fn();
const dodo = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const changeCalls = () => fetchMock.mock.calls.filter(([u]) => String(u).endsWith("/change-plan"));

async function call(body: unknown) {
  const { POST } = await import("./route");
  const res = await POST(
    new Request("https://dentvideo.com/api/dentvideo/billing/change-plan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

beforeEach(() => {
  me = OWNER_A;
  leak = false;
  limited = false;
  rows = [
    { id: CLINIC_A, owner_id: OWNER_A, plan: "active", plan_tier: "starter", dodo_subscription_id: "sub_A", profile: { language: "en" } },
    { id: CLINIC_B, owner_id: OWNER_B, plan: "active", plan_tier: "starter", dodo_subscription_id: "sub_B", profile: { language: "en" } },
  ];
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("DODO_API_KEY", "sk_test");
  vi.stubEnv("DODO_ENVIRONMENT", "test");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("change-plan: cross-clinic", () => {
  it("clinic A only ever changes its own subscription (sub_A), never clinic B's", async () => {
    fetchMock.mockResolvedValueOnce(dodo({ subscription_id: "sub_A", status: "active", product_id: STARTER, metadata: { clinic_id: CLINIC_A } })).mockResolvedValueOnce(dodo({}));
    expect((await call({ plan: "practice" })).status).toBe(200);
    expect(fetchMock.mock.calls.map(([u]) => String(u))).toEqual([
      "https://test.dodopayments.com/subscriptions/sub_A",
      "https://test.dodopayments.com/subscriptions/sub_A/change-plan",
    ]);
  });

  it("a body naming clinic B's subscription or clinic id is refused by the schema and changes nothing", async () => {
    for (const body of [
      { plan: "practice", subscription_id: "sub_B" },
      { plan: "practice", clinic_id: CLINIC_B },
    ]) {
      // zod strips unknown keys; whatever survives, the subscription comes from the caller's own row.
      fetchMock.mockResolvedValueOnce(dodo({ subscription_id: "sub_A", status: "active", product_id: STARTER, metadata: { clinic_id: CLINIC_A } })).mockResolvedValueOnce(dodo({}));
      expect((await call(body)).status).toBe(200);
    }
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("sub_B"))).toBe(false);
  });

  it("a stored subscription whose Dodo metadata names another clinic is refused (409) and never changed", async () => {
    fetchMock.mockResolvedValueOnce(dodo({ subscription_id: "sub_A", status: "active", product_id: STARTER, metadata: { clinic_id: CLINIC_B } }));
    expect(await call({ plan: "practice" })).toEqual({ status: 409, body: { error: ACCOUNT_TEXT.en.errors.noSubscription } });
    expect(changeCalls()).toHaveLength(0);
  });

  it("a row of another owner that leaks through a read is ignored (409), and Dodo is never called", async () => {
    leak = true;
    rows = rows.filter((r) => r.id === CLINIC_B);
    expect((await call({ plan: "practice" })).status).toBe(409);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a signed-in account without a clinic has nothing to change (409)", async () => {
    me = "3e1d6f9b-4a5c-4d8e-8f1a-2b3c4d5e6f7a";
    expect((await call({ plan: "practice" })).status).toBe(409);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("change-plan: failures", () => {
  it("401 signed out, before anything else", async () => {
    me = null;
    expect((await call({ plan: "practice" })).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("429 when rate-limited, before any Dodo call", async () => {
    limited = true;
    expect((await call({ plan: "practice" })).status).toBe(429);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("400 for a body that is not JSON or has no plan", async () => {
    expect((await call("not json")).status).toBe(400);
    expect((await call({})).status).toBe(400);
    expect((await call({ plan: "practice", interval: "week" })).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a subscription Dodo reports as ended is refused (409), never revived by a plan change", async () => {
    for (const status of ["cancelled", "expired", "failed"]) {
      fetchMock.mockResolvedValueOnce(dodo({ subscription_id: "sub_A", status, product_id: STARTER, metadata: { clinic_id: CLINIC_A } }));
      expect((await call({ plan: "practice" })).status, status).toBe(409);
    }
    expect(changeCalls()).toHaveLength(0);
  });

  it("a paused or unpaid clinic cannot change plan (409), Dodo is never asked", async () => {
    for (const plan of ["paused", "trial", "cancelled"]) {
      rows[0] = { ...rows[0], plan };
      expect((await call({ plan: "practice" })).status, plan).toBe(409);
    }
    rows[0] = { ...rows[0], plan: "active", dodo_subscription_id: null };
    expect((await call({ plan: "practice" })).status).toBe(409);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Dodo failing to read the subscription is a 502, not a success", async () => {
    fetchMock.mockResolvedValueOnce(dodo({ message: "boom" }, 500));
    expect(await call({ plan: "practice" })).toEqual({ status: 502, body: { error: ACCOUNT_TEXT.en.errors.billingFailed } });
    expect(changeCalls()).toHaveLength(0);
  });

  it("Dodo refusing the change itself is a 502, not a success", async () => {
    fetchMock.mockResolvedValueOnce(dodo({ subscription_id: "sub_A", status: "active", product_id: STARTER, metadata: { clinic_id: CLINIC_A } })).mockResolvedValueOnce(dodo({ message: "card declined" }, 402));
    expect(await call({ plan: "practice" })).toEqual({ status: 502, body: { error: ACCOUNT_TEXT.en.errors.billingFailed } });
  });

  it("a network error reaching Dodo is a 502", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect((await call({ plan: "practice" })).status).toBe(502);
  });

  it("a stored subscription id that could change Dodo's URL path never reaches fetch", async () => {
    rows[0] = { ...rows[0], dodo_subscription_id: "../customers/cus_1" };
    expect((await call({ plan: "practice" })).status).toBe(502);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
