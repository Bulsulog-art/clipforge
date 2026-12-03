import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A signed-in clinic's own browser events (the plan step: plan_viewed, plan_clicked…) fall back to the
 * account's first touch when the tab has no utm tag (G4). Anonymous events never do: there is no
 * account to read, and nothing in the body can stand in for one.
 */

const A = { id: "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e", clinic: "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d" };
const B = { id: "2d0c5e8a-3f4b-4c7d-9eaf-1a2b3c4d5e6f", clinic: "1c9b4d7f-2e3a-4b6c-8d9e-7e6f5a4b3c2d" };
const META = { utm_source: "meta", utm_medium: "paid", utm_campaign: "dv_us_lpv", utm_content: "final" };
const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

type Row = { name: string; props: Record<string, unknown>; clinic_id: string | null };
const inserted: Row[] = [];
let session: { user: { id: string; email: string; app_metadata: Record<string, unknown>; user_metadata?: Record<string, unknown> }; clinic: string } | null = null;

vi.mock("@/lib/dentvid/events-server", async (orig) => ({
  ...(await orig<typeof import("@/lib/dentvid/events-server")>()),
  insertEventRow: async (row: Row) => {
    inserted.push(row);
    return true;
  },
}));
vi.mock("@/lib/rate-limit-server", () => ({ limitChecks: async () => ({ ok: true, remaining: 0, retryAfterSec: 1 }) }));
vi.mock("@/lib/dentvid/geo-ip", async (orig) => ({ ...((await orig()) as object), requestCountry: () => "US" }));
vi.mock("@/lib/dentvid/auth", () => ({
  dvSession: async () => ({
    user: session?.user ?? null,
    db: {
      from: () => {
        const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: session ? { id: session.clinic } : null, error: null }) };
        return q;
      },
    },
  }),
}));

const as = (who: typeof A, app: Record<string, unknown> = {}, meta?: Record<string, unknown>) => {
  session = { user: { id: who.id, email: "dr@clinic.example", app_metadata: { product: "dentvideo", ...app }, ...(meta ? { user_metadata: meta } : {}) }, clinic: who.clinic };
};

async function send(name: string, props: Record<string, unknown> = {}) {
  const { POST } = await import("./route");
  const res = await POST(
    new Request("https://dentvideo.com/api/dentvideo/event", { method: "POST", headers: { "content-type": "application/json", "x-real-ip": "203.0.113.9", "user-agent": SAFARI }, body: JSON.stringify({ name, locale: "en", props }) }),
  );
  expect(res.status).toBe(204);
  return inserted.at(-1)!;
}

beforeEach(() => {
  inserted.length = 0;
  session = null;
});

describe("POST /api/dentvideo/event: the account's first touch on a clinic's own events", () => {
  it("the plan step seen on another device is credited to the account's first touch, with this device", async () => {
    as(A, { dv_first_touch: META });
    const row = await send("plan_viewed", { device: "desktop" });
    expect(row.clinic_id).toBe(A.clinic);
    expect(row.props).toEqual({ ...META, utm_from: "account", device: "desktop", geo: "US" });
    expect((await send("plan_clicked", { tier: "practice", device: "desktop" })).props).toMatchObject({ ...META, utm_from: "account", tier: "practice" });
  });

  it("the tab's own tags win, unchanged", async () => {
    as(A, { dv_first_touch: META });
    expect((await send("plan_viewed", { utm_source: "newsletter", utm_medium: "email", device: "mobile" })).props).toEqual({ utm_source: "newsletter", utm_medium: "email", device: "mobile", geo: "US" });
  });

  it("anonymous events never get one, and a signed-in visitor's landing events are left as they are", async () => {
    expect((await send("landing_view", { device: "mobile" })).props).toEqual({ device: "mobile", geo: "US" });
    expect((await send("plan_viewed", {})).props).toEqual({ geo: "US" });
    as(A, { dv_first_touch: META });
    expect((await send("landing_view", { ref: "google.com" })).props).toEqual({ ref: "google.com", geo: "US" });
  });

  it("the browser cannot claim the marker or a first touch, signed in or not", async () => {
    expect((await send("landing_view", { utm_from: "account", dv_first_touch: "meta", device: "watch" })).props).toEqual({ geo: "US" });
    as(A, {}, { dv_first_touch: META });
    expect((await send("plan_viewed", { utm_from: "account" })).props).toEqual({ geo: "US" });
  });

  it("cross-account: A's first touch never reaches B's events", async () => {
    as(A, { dv_first_touch: META });
    const a = await send("plan_viewed");
    as(B);
    const b = await send("plan_viewed");
    as(B, { dv_first_touch: { utm_source: "google", utm_medium: "cpc" } });
    const b2 = await send("plan_viewed");
    expect([a.clinic_id, b.clinic_id, b2.clinic_id]).toEqual([A.clinic, B.clinic, B.clinic]);
    expect(a.props).toMatchObject(META);
    expect(b.props).toEqual({ geo: "US" });
    expect(b2.props).toEqual({ utm_source: "google", utm_medium: "cpc", utm_from: "account", geo: "US" });
  });
});
