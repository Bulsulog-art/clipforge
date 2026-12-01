import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { APP_TEXT } from "@/content/dentvideo-app";

// The sign-up's Meta part (docs/ADS_TRACKING.md §9): consent-gated CompleteRegistration to the
// Conversions API with the browser's event id, the email only as a hash, and never in the way of the sign-up.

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
let metaAnswer: () => Promise<Response> = async () => new Response('{"events_received":1}', { status: 200 });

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
  metaAnswer = async () => new Response('{"events_received":1}', { status: 200 });
  vi.stubEnv("TURNSTILE_SECRET_KEY", "");
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init.body)) });
    return metaAnswer();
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

describe("sign-up → Meta Conversions API", () => {
  it("env unset (production until the ad account exists): nothing stored, nothing sent, even with a consent signal", async () => {
    vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "");
    vi.stubEnv("META_CAPI_TOKEN", "");
    expect((await signup(consented)).status).toBe(200);
    expect(upserts).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("consented: stores the consent for the payment event and sends CompleteRegistration with the browser's event id and the hashed email only", async () => {
    on();
    const res = await signup(consented);
    expect(res).toMatchObject({ status: 200, body: { ok: true, signedIn: true } });
    expect(upserts).toEqual([
      {
        table: "dentvid_meta_consents",
        row: expect.objectContaining({ owner_id: "new-user", fbc: FBC, fbp: FBP, user_agent: expect.stringContaining("iPhone"), clicked_at: expect.any(String) }),
      },
    ]);
    expect(Object.keys(upserts[0].row)).not.toContain("email");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://graph.facebook.com/v24.0/123456789012345/events");
    const [event] = calls[0].body.data as Record<string, unknown>[];
    const hash = createHash("sha256").update("dr.smile@clinic.example").digest("hex");
    expect(event).toEqual({
      event_name: "CompleteRegistration",
      event_time: expect.any(Number),
      event_id: consented.metaAds.eventId,
      action_source: "website",
      event_source_url: expect.stringMatching(/\/start$/),
      user_data: { em: [hash], fbc: FBC, fbp: FBP, client_user_agent: expect.stringContaining("iPhone") },
    });
    // Never the address itself, the password, or an IP.
    const sent = JSON.stringify(calls[0].body);
    expect(sent).not.toMatch(/clinic\.example|longenough|203\.0\.113/i);
  });

  it("no consent: no signal, a 'denied' signal or a malformed one sends nothing", async () => {
    on();
    await signup();
    await signup({ metaAds: { ...consented.metaAds, consent: "denied" } });
    await signup({ metaAds: { consent: "granted", eventId: "<script>" } });
    expect(upserts).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("internal traffic (QA address or flagged browser) never reaches Meta", async () => {
    on();
    await signup({ ...consented, email: "qa+meta@bulsulabs.com" });
    await signup({ ...consented, internal: true });
    expect(upserts).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("a Meta API error, a network failure or a missing table never breaks the sign-up", async () => {
    on();
    metaAnswer = async () => new Response('{"error":{"message":"Invalid OAuth access token"}}', { status: 400 });
    expect(await signup(consented)).toMatchObject({ status: 200, body: { ok: true, signedIn: true } });
    metaAnswer = async () => {
      throw new Error("connect ETIMEDOUT");
    };
    expect(await signup(consented)).toMatchObject({ status: 200, body: { ok: true, signedIn: true } });
    upsertError = { message: 'relation "dentvid_meta_consents" does not exist', code: "42P01" };
    expect(await signup(consented)).toMatchObject({ status: 200, body: { ok: true, signedIn: true } });
    // The event is still sent when only the store failed.
    expect(calls).toHaveLength(3);
  });
});
