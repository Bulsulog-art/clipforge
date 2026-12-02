import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP_TEXT } from "@/content/dentvideo-app";
import { registrationEventId } from "@/lib/dentvid/meta-capi";

// The sign-up's Meta part (docs/ADS_TRACKING.md §9): with consent, Meta's ids are kept with the new
// account; nothing goes to Meta until the address is confirmed (security round 2026-12-02 M3a: the address
// may be someone else's), and the sign-up is never in the way.

const upserts: { table: string; row: Record<string, unknown> }[] = [];
let upsertError: { message: string; code?: string } | null = null;
vi.mock("@/lib/dentvid/locale-server", () => ({ dvErrors: async () => APP_TEXT.en.errors, dvLocale: async () => "en" }));
vi.mock("@/lib/dentvid/events-server", () => ({ recordEvent: async () => {} }));
vi.mock("@/lib/dentvid/ad-conversions-server", () => ({ recordSignupClick: async () => "recorded" }));
vi.mock("@/lib/dentvid/ops-server", () => ({ raiseOwnerAlert: async () => "sent" }));
vi.mock("@/lib/dentvid/verify-email-server", () => ({ sendVerificationCode: async () => ({ ok: true }) }));
vi.mock("@/lib/dentvid/email", () => ({ sendEmail: async () => true }));
vi.mock("@/lib/rate-limit-server", () => ({ rateLimited: async () => null, limitChecks: async () => ({ ok: true, remaining: 0, retryAfterSec: 0 }) }));
vi.mock("@/lib/dentvid/join", () => ({ joinDentvideo: async () => true }));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));
vi.mock("@/lib/dentvid/supabase", () => ({
  dvServer: () => ({ auth: { signInWithPassword: async () => ({ error: null }), getUser: async () => ({ data: { user: null } }) } }),
  dvAdmin: () => ({
    auth: { admin: { createUser: async (a: Record<string, unknown>) => ({ data: { user: { id: "new-user", email: a.email } }, error: null }) } },
    from: (table: string) => ({
      upsert: async (row: Record<string, unknown>) => {
        upserts.push({ table, row });
        return { error: upsertError };
      },
    }),
  }),
}));

const calls: { url: string; body: Record<string, unknown> }[] = [];

async function signup(extra: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
  const { POST } = await import("./route");
  const body = { email: " Dr.Smile@Clinic.Example ", password: "longenough", website: "", elapsedMs: 5000, locale: "en", ...extra };
  const res = await POST(
    new Request("https://dentvideo.com/api/dentvideo/signup", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": "203.0.113.9", "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", ...headers },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

const FBC = `fb.1.${Date.now() - 60_000}.IwAR2F4-dbP0l7Mn1IawQQGCINEz7PYXQvwjNwB_qa2ofrHyiLjcbCRxTDMgk`;
const FBP = "fb.1.1764500000000.1116446470";
const consented = { metaAds: { consent: "granted", eventId: "3f0c1d9e-7a7b-4c55-9a43-2b0b7d1c9e11", fbc: FBC, fbp: FBP } };

beforeEach(() => {
  upserts.length = 0;
  upsertError = null;
  calls.length = 0;
  vi.stubEnv("TURNSTILE_SECRET_KEY", "");
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init.body)) });
    return new Response('{"events_received":1}', { status: 200 });
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const on = () => {
  vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "123456789012345");
  vi.stubEnv("META_CAPI_TOKEN", "test-token-not-real");
};

describe("sign-up → Meta", () => {
  it("env unset (production until the ad account exists): nothing stored, nothing sent, no event id, even with a consent signal", async () => {
    vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "");
    vi.stubEnv("META_CAPI_TOKEN", "");
    const res = await signup(consented);
    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty("metaEventId");
    expect(upserts).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("consented: keeps the consent and Meta's ids with the account, sends NOTHING to Meta (the address is unproven), answers the event id for the browser's own event", async () => {
    on();
    const res = await signup(consented);
    expect(res).toMatchObject({ status: 200, body: { ok: true, signedIn: true, metaEventId: registrationEventId("new-user") } });
    expect(upserts).toEqual([
      {
        table: "dentvid_meta_consents",
        row: expect.objectContaining({ owner_id: "new-user", fbc: FBC, fbp: FBP, user_agent: expect.stringContaining("iPhone"), clicked_at: expect.any(String) }),
      },
    ]);
    expect(Object.keys(upserts[0].row)).not.toContain("email");
    // No request to Meta at all, so no hashed address of a stranger can go out from here.
    expect(calls).toEqual([]);
  });

  it("no consent: no signal, a 'denied' signal or a malformed one keeps nothing and answers no event id", async () => {
    on();
    expect((await signup()).body).not.toHaveProperty("metaEventId");
    expect((await signup({ metaAds: { ...consented.metaAds, consent: "denied" } })).body).not.toHaveProperty("metaEventId");
    expect((await signup({ metaAds: { consent: "granted", eventId: "<script>" } })).body).not.toHaveProperty("metaEventId");
    expect(upserts).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("internal traffic (QA address or flagged browser) never reaches Meta", async () => {
    on();
    expect((await signup({ ...consented, email: "qa+meta@bulsulabs.com" })).body).not.toHaveProperty("metaEventId");
    expect((await signup({ ...consented, internal: true })).body).not.toHaveProperty("metaEventId");
    expect(upserts).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("a missing table or a store error never breaks the sign-up", async () => {
    on();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    upsertError = { message: 'relation "dentvid_meta_consents" does not exist', code: "42P01" };
    expect(await signup(consented)).toMatchObject({ status: 200, body: { ok: true, signedIn: true } });
    upsertError = { message: "connection refused" };
    expect(await signup(consented)).toMatchObject({ status: 200, body: { ok: true, signedIn: true } });
    expect(calls).toEqual([]);
    warn.mockRestore();
  });
});
