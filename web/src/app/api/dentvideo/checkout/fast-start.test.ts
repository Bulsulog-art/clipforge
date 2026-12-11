import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP_TEXT } from "@/content/dentvideo-app";
import { VERIFY_COPY } from "@/content/dentvideo-auth";

// The checkout as the one-screen start (components/dentvid/fast-start.tsx) calls it: { plan, interval, attribution }.
// Success and every failure the screen handles, and that the clinic charged is always the session owner's own.

const OWNER_A = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const CLINIC_A = "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d";
const OWNER_B = "2d0c5e8a-3f4b-4c7d-9e0f-1a2b3c4d5e6f";
const CLINIC_B = "9f8e7d6c-5b4a-4321-8fed-cba987654321";

const CLINICS: Record<string, { id: string; plan: string; profile: { language: string; country: string } }> = {
  [OWNER_A]: { id: CLINIC_A, plan: "trial", profile: { language: "en", country: "GB" } },
  [OWNER_B]: { id: CLINIC_B, plan: "trial", profile: { language: "tr", country: "TR" } },
};

let user: { id: string; email: string; app_metadata?: Record<string, unknown> } | null;
/** Every (column, value) the route filtered the clinics table by. */
let filters: Array<[string, unknown]>;

vi.mock("@/lib/dentvid/auth", () => ({
  dvSession: async () => ({
    user,
    db: {
      from: () => {
        let owner: unknown = null;
        const q = {
          select: () => q,
          eq: (col: string, v: unknown) => {
            filters.push([col, v]);
            if (col === "owner_id") owner = v;
            return q;
          },
          maybeSingle: async () => ({ data: CLINICS[owner as string] ?? null, error: null }),
        };
        return q;
      },
    },
  }),
}));
vi.mock("@/lib/dentvid/locale-server", () => ({
  dvErrors: async () => APP_TEXT.en.errors,
  dvLocale: async (l?: string | null) => l ?? "en",
}));

const verifiedFor = (email: string) => ({ product: "dentvideo", email_verified_at: "2026-12-11T10:00:00.000Z", email_verified_for: email });
const fetchMock = vi.fn();
const FAST_BODY = { plan: "practice", interval: "month", attribution: { utm_source: "meta", utm_medium: "paid_social", device: "mobile" } };

async function call(body: unknown) {
  const { POST } = await import("./route");
  const res = await POST(new Request("https://dentvideo.com/api/dentvideo/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}
const sent = (i: number) => JSON.parse(fetchMock.mock.calls[i][1].body as string) as Record<string, unknown>;
const ok = () => new Response(JSON.stringify({ session_id: "cks_1", checkout_url: "https://checkout.dodopayments.com/session/cks_1" }), { status: 200 });

beforeEach(() => {
  user = { id: OWNER_A, email: "dr@a.example", app_metadata: verifiedFor("dr@a.example") };
  filters = [];
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("DODO_API_KEY", "sk_test");
  vi.stubEnv("DODO_ENVIRONMENT", "live");
  vi.stubEnv("NEXT_PUBLIC_DENTVIDEO_URL", "https://dentvideo.com");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("checkout from the one-screen start", () => {
  it("success: the fast screen's body opens Dodo for the chosen plan, for the signed-in owner's own clinic, in USD for GB", async () => {
    fetchMock.mockResolvedValueOnce(ok());
    const res = await call(FAST_BODY);
    expect(res).toEqual({ status: 200, body: { url: "https://checkout.dodopayments.com/session/cks_1" } });
    expect(filters).toContainEqual(["owner_id", OWNER_A]);
    expect(sent(0)).toMatchObject({
      product_cart: [{ product_id: "pdt_0NrVai0xqpQKU8H3Zj3QN", quantity: 1 }],
      customer: { email: "dr@a.example" },
      metadata: { clinic_id: CLINIC_A, owner_id: OWNER_A, plan: "practice" },
      billing_currency: "USD",
    });
    // The tab's tags are for the funnel event only, never part of what Dodo receives.
    expect(JSON.stringify(sent(0))).not.toContain("paid_social");
  });

  it("starter from the fast screen is the Starter product", async () => {
    fetchMock.mockResolvedValueOnce(ok());
    await call({ ...FAST_BODY, plan: "starter" });
    expect(sent(0)).toMatchObject({ product_cart: [{ product_id: "pdt_0NrVahwZsINvy3TNz2H35", quantity: 1 }] });
  });

  it("unauthenticated (session lost between sign-up and code): 401, nothing reaches Dodo", async () => {
    user = null;
    const res = await call(FAST_BODY);
    expect(res.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("an address not yet confirmed: 403 email_unverified (the screen keeps the code card), nothing reaches Dodo", async () => {
    user = { id: OWNER_A, email: "dr@a.example", app_metadata: { product: "dentvideo" } };
    const res = await call(FAST_BODY);
    expect(res).toMatchObject({ status: 403, body: { code: "email_unverified", error: VERIFY_COPY.en.checkoutBlocked } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("an account whose clinic was not saved yet: 400, nothing reaches Dodo", async () => {
    user = { id: "3e1d6f9b-4a5c-4d8e-8f01-2b3c4d5e6f70", email: "new@c.example", app_metadata: verifiedFor("new@c.example") };
    const res = await call(FAST_BODY);
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("wrong clinic: a body naming another clinic or owner is refused, and nothing reaches Dodo", async () => {
    for (const extra of [{ clinicId: CLINIC_B }, { clinic_id: CLINIC_B }, { ownerId: OWNER_B }]) {
      const res = await call({ ...FAST_BODY, ...extra });
      expect(res.status, JSON.stringify(extra)).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("cross-clinic: B signed in is charged for B's clinic only, even right after A's checkout", async () => {
    fetchMock.mockResolvedValueOnce(ok()).mockResolvedValueOnce(ok());
    await call(FAST_BODY);
    user = { id: OWNER_B, email: "dr@b.example", app_metadata: verifiedFor("dr@b.example") };
    await call(FAST_BODY);
    expect(sent(0)).toMatchObject({ metadata: { clinic_id: CLINIC_A, owner_id: OWNER_A } });
    expect(sent(1)).toMatchObject({ metadata: { clinic_id: CLINIC_B, owner_id: OWNER_B }, billing_currency: "TRY", customer: { email: "dr@b.example" } });
  });

  it("Dodo error: a plain 502 the screen shows with a support line, no URL", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ message: "upstream" }), { status: 500 }));
    const res = await call(FAST_BODY);
    expect(res).toEqual({ status: 502, body: { error: APP_TEXT.en.errors.checkoutFailed } });
  });

  it("Dodo unreachable: the same 502", async () => {
    fetchMock.mockRejectedValueOnce(new Error("network"));
    const res = await call(FAST_BODY);
    expect(res.status).toBe(502);
  });
});
