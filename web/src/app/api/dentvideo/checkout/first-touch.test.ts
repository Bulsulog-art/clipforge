import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP_TEXT } from "@/content/dentvideo-app";

/**
 * checkout_opened gets the owner's account first touch when the request carries no utm tag of its own
 * (G4: the checkout opened on another device than the ad), and the device kind the browser sends (G5).
 * The real event allow-list runs; the stored rows are captured.
 */

const A = { id: "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e", clinic: "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d" };
const B = { id: "2d0c5e8a-3f4b-4c7d-9eaf-1a2b3c4d5e6f", clinic: "1c9b4d7f-2e3a-4b6c-8d9e-7e6f5a4b3c2d" };
const META = { utm_source: "meta", utm_medium: "paid", utm_campaign: "dv_us_lpv", utm_content: "final" };
const verified = (email: string) => ({ product: "dentvideo", email_verified_at: "2026-11-01T10:00:00.000Z", email_verified_for: email });

type Row = { name: string; props: Record<string, unknown>; clinic_id: string | null };
const rows: Row[] = [];
let insertFails = false;
let session: { user: { id: string; email: string; app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown> } | null; clinic: Record<string, unknown> | null };

vi.mock("@/lib/dentvid/auth", () => ({
  dvSession: async () => ({
    user: session.user,
    db: {
      from: () => {
        const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: session.clinic, error: null }) };
        return q;
      },
    },
  }),
}));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvErrors: async () => APP_TEXT.en.errors, dvLocale: async (l?: string | null) => l ?? "en" }));
vi.mock("@/lib/dentvid/geo-ip", async (orig) => ({ ...((await orig()) as object), requestCountry: () => "US" }));
vi.mock("@/lib/rate-limit-server", () => ({ rateLimited: async () => null, limitChecks: async () => ({ ok: true, remaining: 0, retryAfterSec: 0 }) }));
// The real recordEvent, writing to a captured table.
vi.mock("@/lib/dentvid/events-server", async (orig) => {
  const real = (await orig()) as typeof import("@/lib/dentvid/events-server");
  const db = {
    from: () => ({
      insert: (row: Row) => {
        if (insertFails) return Promise.reject(new Error("liman down"));
        rows.push(row);
        return Promise.resolve({ error: null });
      },
    }),
  };
  return { ...real, recordEvent: (name: Parameters<typeof real.recordEvent>[0], opts: Parameters<typeof real.recordEvent>[1] = {}) => real.recordEvent(name, { ...opts, db: db as never }) };
});

const fetchMock = vi.fn();
const sent = (i: number) => JSON.parse(fetchMock.mock.calls[i][1].body as string) as Record<string, unknown>;
const ok = () => new Response(JSON.stringify({ session_id: "cks_1", checkout_url: "https://checkout.dodopayments.com/session/cks_1" }), { status: 200 });

function as(who: typeof A, app: Record<string, unknown> = {}, meta?: Record<string, unknown>) {
  const email = `dr@${who === A ? "a" : "b"}.example`;
  session = { user: { id: who.id, email, app_metadata: { ...verified(email), ...app }, ...(meta ? { user_metadata: meta } : {}) }, clinic: { id: who.clinic, plan: "trial", profile: { language: "en", country: "US" } } };
}

async function checkout(body: Record<string, unknown>) {
  const { POST } = await import("./route");
  fetchMock.mockResolvedValueOnce(ok());
  const res = await POST(new Request("https://dentvideo.com/api/dentvideo/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

/** The checkout_opened rows stored so far (fire-and-forget: wait for the expected count). */
async function opened(n: number) {
  await vi.waitFor(() => expect(rows.filter((r) => r.name === "checkout_opened")).toHaveLength(n));
  return rows.filter((r) => r.name === "checkout_opened");
}

beforeEach(() => {
  rows.length = 0;
  insertFails = false;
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

describe("checkout_opened: the account's first touch and the device", () => {
  it("a checkout from a tab without tags (another device, an email link) is credited to the account's first touch", async () => {
    as(A, { dv_first_touch: META });
    expect((await checkout({ plan: "practice", interval: "month", attribution: { device: "desktop" } })).status).toBe(200);
    const [row] = await opened(1);
    expect(row.clinic_id).toBe(A.clinic);
    expect(row.props).toEqual({ ...META, device: "desktop", tier: "practice", interval: "month", via: "api", currency: "USD", geo: "US", utm_from: "account" });
  });

  it("the tab's own tags win, unchanged (no fallback, no marker)", async () => {
    as(A, { dv_first_touch: META });
    await checkout({ plan: "starter", interval: "month", attribution: { utm_source: "newsletter", utm_medium: "email", device: "mobile" } });
    const [row] = await opened(1);
    expect(row.props).toEqual({ utm_source: "newsletter", utm_medium: "email", device: "mobile", tier: "starter", interval: "month", via: "api", currency: "USD", geo: "US" });
  });

  it("a request from today's UI (plan and interval only) still gets the fallback", async () => {
    as(A, { dv_first_touch: META });
    await checkout({ plan: "practice", interval: "month" });
    expect((await opened(1))[0].props).toMatchObject({ ...META, utm_from: "account" });
  });

  it("the attribution never reaches Dodo, and cannot change the plan or the event's own props", async () => {
    as(A, { dv_first_touch: META });
    const res = await checkout({ plan: "starter", interval: "month", attribution: { tier: "practice", via: "link", interval: "year", utm_source: "newsletter" } });
    expect(res.status).toBe(200);
    expect(JSON.stringify(sent(0))).not.toMatch(/utm_|newsletter|dv_us_lpv|attribution|device/);
    expect(sent(0)).toMatchObject({ product_cart: [{ product_id: "pdt_0NrVahwZsINvy3TNz2H35", quantity: 1 }], metadata: { app: "dentvideo", clinic_id: A.clinic, owner_id: A.id, plan: "starter" } });
    expect((await opened(1))[0].props).toMatchObject({ tier: "starter", interval: "month", via: "api", utm_source: "newsletter" });
  });

  it("a malformed attribution is dropped, never blocks the payment; other unknown fields are still refused", async () => {
    as(A, { dv_first_touch: META });
    for (const attribution of [{ utm_source: "a".repeat(81) }, { device: 1 }, "meta", [META]]) {
      expect((await checkout({ plan: "practice", interval: "month", attribution })).status, JSON.stringify(attribution)).toBe(200);
    }
    // Dropped as a whole: the event falls back to the account's first touch.
    for (const r of await opened(4)) expect(r.props).toMatchObject({ ...META, utm_from: "account" });
    fetchMock.mockReset();
    const { POST } = await import("./route");
    const refused = await POST(new Request("https://dentvideo.com/api/dentvideo/checkout", { method: "POST", body: JSON.stringify({ plan: "practice", interval: "month", utm_source: "meta", dv_first_touch: META }) }));
    expect(refused.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("an event store that fails never touches the checkout", async () => {
    as(A, { dv_first_touch: META });
    insertFails = true;
    expect(await checkout({ plan: "practice", interval: "month" })).toEqual({ status: 200, body: { url: "https://checkout.dodopayments.com/session/cks_1" } });
  });

  it("only the account's own app_metadata counts: user_metadata and the body cannot set a first touch", async () => {
    as(A, {}, { dv_first_touch: META });
    await checkout({ plan: "practice", interval: "month", attribution: { utm_from: "account", dv_first_touch: "meta" } });
    const [row] = await opened(1);
    expect(row.props).toEqual({ tier: "practice", interval: "month", via: "api", currency: "USD", geo: "US" });
  });

  it("cross-account: A's first touch never reaches B's checkout, and B's own stays B's", async () => {
    as(A, { dv_first_touch: META });
    await checkout({ plan: "practice", interval: "month" });
    as(B);
    await checkout({ plan: "practice", interval: "month" });
    as(B, { dv_first_touch: { utm_source: "google", utm_medium: "cpc" } });
    await checkout({ plan: "starter", interval: "month" });
    const [a, b, b2] = await opened(3);
    expect([a.clinic_id, b.clinic_id, b2.clinic_id]).toEqual([A.clinic, B.clinic, B.clinic]);
    expect(a.props).toMatchObject(META);
    expect(b.props).toEqual({ tier: "practice", interval: "month", via: "api", currency: "USD", geo: "US" });
    expect(b2.props).toEqual({ utm_source: "google", utm_medium: "cpc", utm_from: "account", tier: "starter", interval: "month", via: "api", currency: "USD", geo: "US" });
  });
});

describe("checkout_opened: the currency the checkout charges in (per ad market)", () => {
  const inCountry = (country: string) => {
    as(A);
    session.clinic = { ...session.clinic, profile: { language: "en", country } };
  };

  it("GB clinic: USD, IE clinic: EUR, TR clinic: TRY — on the API path, matching what Dodo is asked to bill", async () => {
    for (const [country, currency] of [["GB", "USD"], ["IE", "EUR"], ["TR", "TRY"]] as const) {
      inCountry(country);
      expect((await checkout({ plan: "starter", interval: "month" })).status, country).toBe(200);
    }
    const got = await opened(3);
    expect(got.map((r) => r.props.currency)).toEqual(["USD", "EUR", "TRY"]);
    expect(got.map((r) => r.props.via)).toEqual(["api", "api", "api"]);
    expect([0, 1, 2].map((i) => sent(i).billing_currency)).toEqual(["USD", "EUR", "TRY"]);
  });

  it("the static-link path (no API key) carries the same currency", async () => {
    vi.stubEnv("DODO_API_KEY", "");
    for (const country of ["GB", "IE", "TR"]) {
      inCountry(country);
      expect((await checkout({ plan: "practice", interval: "month" })).status, country).toBe(200);
    }
    const got = await opened(3);
    expect(got.map((r) => [r.props.via, r.props.currency])).toEqual([
      ["link", "USD"],
      ["link", "EUR"],
      ["link", "TRY"],
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("the browser's attribution cannot set the currency", async () => {
    inCountry("IE");
    await checkout({ plan: "starter", interval: "month", attribution: { currency: "TRY" } });
    expect((await opened(1))[0].props.currency).toBe("EUR");
  });
});
