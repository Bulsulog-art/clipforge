import { beforeEach, describe, expect, it, vi } from "vitest";
import { APP_TEXT } from "@/content/dentvideo-app";

/**
 * clinic_saved, the event that makes a clinic's first touch on /admin, falls back to the owner's
 * account first touch when the wizard's tab has no utm tag (G4), and carries the device kind (G5).
 * The real event allow-list runs; the stored rows are captured.
 */

const A = { id: "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e", clinic: "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d" };
const B = { id: "2d0c5e8a-3f4b-4c7d-9eaf-1a2b3c4d5e6f", clinic: "1c9b4d7f-2e3a-4b6c-8d9e-7e6f5a4b3c2d" };
const META = { utm_source: "meta", utm_medium: "paid", utm_campaign: "dv_us_lpv", utm_content: "final" };

type Row = { name: string; props: Record<string, unknown>; clinic_id: string | null };
const rows: Row[] = [];
let user: { id: string; email: string; app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown> };
let clinicId = A.clinic;

vi.mock("@/lib/dentvid/auth", () => ({
  dvSession: async () => ({
    user,
    db: {
      from: () => {
        const q = {
          select: () => q,
          eq: () => q,
          maybeSingle: async () => ({ data: { logo_path: null, profile: null }, error: null }),
          upsert: () => q,
          single: async () => ({ data: { id: clinicId, logo_path: null }, error: null }),
        };
        return q;
      },
    },
  }),
}));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvErrors: async () => APP_TEXT.en.errors, dvLocale: async () => "en" }));
vi.mock("@/lib/rate-limit-server", () => ({ rateLimited: async () => null }));
vi.mock("@/lib/dentvid/geo-ip", async (orig) => ({ ...((await orig()) as object), requestCountry: () => "US" }));
vi.mock("@/lib/dentvid/events-server", async (orig) => {
  const real = (await orig()) as typeof import("@/lib/dentvid/events-server");
  const db = { from: () => ({ insert: (row: Row) => (rows.push(row), Promise.resolve({ error: null })) }) };
  return { ...real, recordEvent: (name: Parameters<typeof real.recordEvent>[0], opts: Parameters<typeof real.recordEvent>[1] = {}) => real.recordEvent(name, { ...opts, db: db as never }) };
});

const profile = { name: "Sample Dental Practice", country: "US", language: "en", services: ["Implants"], tone: "warm", address: "formal", brandColor: "#0f5c5c" };

function as(who: typeof A, app: Record<string, unknown> = {}, meta?: Record<string, unknown>) {
  user = { id: who.id, email: "dr@clinic.example", app_metadata: { product: "dentvideo", ...app }, ...(meta ? { user_metadata: meta } : {}) };
  clinicId = who.clinic;
}

async function save(extra: Record<string, unknown> = {}) {
  const { POST } = await import("./route");
  const res = await POST(new Request("https://dentvideo.com/api/dentvideo/clinic", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ profile, ...extra }) }));
  return res.status;
}

async function saved(n: number) {
  await vi.waitFor(() => expect(rows.filter((r) => r.name === "clinic_saved")).toHaveLength(n));
  return rows.filter((r) => r.name === "clinic_saved");
}

beforeEach(() => {
  rows.length = 0;
});

describe("clinic_saved: the account's first touch and the device", () => {
  it("a clinic saved from a tab without tags (another device) gets the account's first touch, marked as such", async () => {
    as(A, { dv_first_touch: META });
    expect(await save({ attribution: { device: "desktop" } })).toBe(200);
    const [row] = await saved(1);
    expect(row.clinic_id).toBe(A.clinic);
    expect(row.props).toEqual({ ...META, utm_from: "account", device: "desktop", country: "US", language: "en", geo: "US" });
  });

  it("the tab's own tags win, unchanged; a bare referrer is not a tag", async () => {
    as(A, { dv_first_touch: META });
    await save({ attribution: { utm_source: "instagram", utm_medium: "dm", utm_campaign: "tr-launch", device: "mobile" } });
    await save({ attribution: { ref: "mail.google.com", device: "mobile" } });
    const [own, viaRef] = await saved(2);
    expect(own.props).toEqual({ utm_source: "instagram", utm_medium: "dm", utm_campaign: "tr-launch", device: "mobile", country: "US", language: "en", geo: "US" });
    expect(viaRef.props).toEqual({ ...META, utm_from: "account", device: "mobile", country: "US", language: "en", geo: "US" });
  });

  it("no first touch on the account: the event as before (the referrer kept, no marker)", async () => {
    as(A);
    await save({ attribution: { ref: "mail.google.com", device: "tablet" } });
    expect((await saved(1))[0].props).toEqual({ ref: "mail.google.com", device: "tablet", country: "US", language: "en", geo: "US" });
  });

  it("user_metadata, the body and the attribution field cannot set or fake a first touch", async () => {
    as(A, {}, { dv_first_touch: META });
    await save({ dv_first_touch: META, app_metadata: { dv_first_touch: META }, attribution: { utm_from: "account", dv_first_touch: "meta", device: "phone" } });
    expect((await saved(1))[0].props).toEqual({ country: "US", language: "en", geo: "US" });
  });

  it("an unreadable stored first touch is ignored, never stored as is", async () => {
    as(A, { dv_first_touch: { utm_source: "Dr Anna Weber", utm_medium: "x".repeat(200), ref: "evil.example" } });
    await save({});
    expect((await saved(1))[0].props).toEqual({ country: "US", language: "en", geo: "US" });
  });

  it("cross-account: A's first touch never reaches B's clinic", async () => {
    as(A, { dv_first_touch: META });
    await save({});
    as(B);
    await save({});
    as(B, { dv_first_touch: { utm_source: "google", utm_medium: "cpc", utm_campaign: "brand" } });
    await save({});
    const [a, b, b2] = await saved(3);
    expect([a.clinic_id, b.clinic_id, b2.clinic_id]).toEqual([A.clinic, B.clinic, B.clinic]);
    expect(a.props).toMatchObject(META);
    expect(b.props).toEqual({ country: "US", language: "en", geo: "US" });
    expect(b2.props).toEqual({ utm_source: "google", utm_medium: "cpc", utm_campaign: "brand", utm_from: "account", country: "US", language: "en", geo: "US" });
  });
});
