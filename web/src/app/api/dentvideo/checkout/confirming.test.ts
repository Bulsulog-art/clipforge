import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP_TEXT } from "@/content/dentvideo-app";
import { MemoryOpsStore } from "@/lib/dentvid/ops-alert";
import { _setOpsForTests } from "@/lib/dentvid/ops-server";

/**
 * POST /api/dentvideo/checkout while a return from checkout is unconfirmed (journey B1, review #334 #8):
 * the API refuses a second checkout with `confirming`, lets go once Dodo says the first one failed, and
 * stamps "checkout started" so the app may record the return that follows. No Supabase service role here
 * (adminOrNull → null), so the marker lives in the Redis fallback: an in-memory ops store.
 */

const OWNER = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const CLINIC = "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d";
const verified = { product: "dentvideo", email_verified_at: "2026-11-01T10:00:00.000Z", email_verified_for: "dr@clinic.example" };

let clinic: Record<string, unknown>;
vi.mock("@/lib/dentvid/auth", () => ({
  dvSession: async () => ({
    user: { id: OWNER, email: "dr@clinic.example", app_metadata: verified },
    db: {
      from: () => {
        const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: clinic, error: null }) };
        return q;
      },
    },
  }),
}));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvErrors: async () => APP_TEXT.en.errors, dvLocale: async (l?: string | null) => l ?? "en" }));
vi.mock("@/lib/rate-limit-server", () => ({ rateLimited: async () => null, limitChecks: async () => ({ ok: true, remaining: 0, retryAfterSec: 0 }) }));
vi.mock("@/lib/dentvid/billing-state", async (orig) => ({ ...((await orig()) as object), adminOrNull: async () => null }));

const fetchMock = vi.fn();
let ops: MemoryOpsStore;

async function call() {
  const { POST } = await import("./route");
  const res = await POST(new Request("https://dentvideo.com/api/dentvideo/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ plan: "practice", interval: "month" }) }));
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

const marker = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ at: new Date(Date.now() - 20 * 60_000).toISOString(), subscriptionId: "sub_new", paymentId: "pay_1", status: "active", checkedAt: null, resolvedAt: null, ...over });
const dodo = (status: string) => new Response(JSON.stringify({ subscription_id: "sub_new", status }), { status: 200 });
const opened = () => new Response(JSON.stringify({ session_id: "cks_1", checkout_url: "https://checkout.dodopayments.com/session/cks_1" }), { status: 200 });

beforeEach(() => {
  clinic = { id: CLINIC, plan: "trial", dodo_subscription_id: null, profile: { language: "en", country: "DE" } };
  ops = new MemoryOpsStore();
  _setOpsForTests(ops);
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("DODO_API_KEY", "sk_test");
  vi.stubEnv("DODO_ENVIRONMENT", "live");
  vi.stubEnv("NEXT_PUBLIC_DENTVIDEO_URL", "https://dentvideo.com");
});
afterEach(() => {
  _setOpsForTests(undefined);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("POST /api/dentvideo/checkout with an unconfirmed return", () => {
  it("refuses a second checkout with 'confirming' while Dodo still has the first one pending", async () => {
    await ops.set(`dv:checkout-return:${CLINIC}`, marker(), 3600);
    fetchMock.mockResolvedValueOnce(dodo("pending"));
    const res = await call();
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("confirming");
    expect(String(res.body.error)).toContain("hello@dentvideo.com");
    expect(String(res.body.error)).not.toMatch(/\{\w+\}/);
    // Only the lookup of the returned subscription; no checkout was opened.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/subscriptions\/sub_new$/);
  });

  it("lets the clinic pay again once Dodo says that payment failed", async () => {
    await ops.set(`dv:checkout-return:${CLINIC}`, marker(), 3600);
    fetchMock.mockResolvedValueOnce(dodo("failed")).mockResolvedValueOnce(opened());
    expect((await call()).status).toBe(200);
  });

  it("a settled marker (cleared by the owner, or not this clinic's) blocks nothing, and Dodo is not asked about it", async () => {
    await ops.set(`dv:checkout-return:${CLINIC}`, marker({ resolvedAt: new Date().toISOString(), resolution: "cleared" }), 3600);
    fetchMock.mockResolvedValueOnce(opened());
    expect((await call()).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("opening a checkout stamps 'checkout started' for two hours; a refused one does not", async () => {
    fetchMock.mockResolvedValueOnce(opened());
    expect((await call()).status).toBe(200);
    const stamp = await ops.get(`dv:checkout-started:${CLINIC}`);
    expect(stamp && Date.now() - Date.parse(stamp)).toBeLessThan(5_000);

    const other = new MemoryOpsStore();
    _setOpsForTests(other);
    await other.set(`dv:checkout-return:${CLINIC}`, marker(), 3600);
    fetchMock.mockResolvedValueOnce(dodo("pending"));
    expect((await call()).status).toBe(409);
    expect(await other.get(`dv:checkout-started:${CLINIC}`)).toBeNull();
  });
});
