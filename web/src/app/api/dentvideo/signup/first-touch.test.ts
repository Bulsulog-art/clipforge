import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP_TEXT } from "@/content/dentvideo-app";
import { _resetEventBackoff } from "@/lib/dentvid/events-server";

/**
 * POST /api/dentvideo/signup keeps the visit's utm tags on the new account (app_metadata.dv_first_touch,
 * lib/dentvid/first-touch), once, and signup_completed carries the browser's device kind (G4, G5).
 * The real event allow-list, membership rules and join run here; Liman is a fake.
 */

type Login = { id: string; app_metadata: Record<string, unknown>; user_metadata?: Record<string, unknown> };
const created: Record<string, unknown>[] = [];
const updates: { id: string; attrs: Record<string, unknown> }[] = [];
const events: { name: string; props: Record<string, unknown> }[] = [];
/** The login the address already has (another app's, or DentVideo's), and its real password. */
let existing: Login | null = null;
let existingPassword = "";

vi.mock("@/lib/dentvid/locale-server", () => ({ dvErrors: async () => APP_TEXT.en.errors, dvLocale: async () => "en" }));
vi.mock("@/lib/dentvid/geo-ip", async (orig) => ({ ...((await orig()) as object), requestCountry: () => "US" }));
vi.mock("@/lib/dentvid/ad-conversions-server", () => ({ recordSignupClick: async () => "recorded" }));
vi.mock("@/lib/dentvid/ops-server", () => ({ raiseOwnerAlert: async () => "sent" }));
vi.mock("@/lib/dentvid/verify-email-server", () => ({ sendVerificationCode: async () => ({ ok: true }) }));
vi.mock("@/lib/dentvid/email", () => ({ sendEmail: async () => true }));
vi.mock("@/lib/rate-limit-server", () => ({ rateLimited: async () => null, limitChecks: async () => ({ ok: true, remaining: 0, retryAfterSec: 0 }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));
vi.mock("@/lib/dentvid/supabase", () => ({
  dvServer: () => ({
    auth: {
      signInWithPassword: async (c: { password: string }) => ({ error: existing && c.password !== existingPassword ? { message: "Invalid login credentials" } : null }),
      getUser: async () => ({ data: { user: existing ?? { id: "new-user", app_metadata: (created.at(-1)?.app_metadata as Record<string, unknown>) ?? {} } } }),
    },
  }),
  dvAdmin: () => ({
    auth: {
      admin: {
        createUser: async (attrs: Record<string, unknown>) => {
          if (existing) return { data: { user: null }, error: { message: "A user with this email address has already been registered" } };
          created.push(attrs);
          return { data: { user: { id: "new-user", email: attrs.email } }, error: null };
        },
        getUserById: async (id: string) => (existing?.id === id ? { data: { user: existing }, error: null } : { data: { user: null }, error: { message: "User not found" } }),
        updateUserById: async (id: string, attrs: Record<string, unknown>) => {
          updates.push({ id, attrs });
          return { data: { user: null }, error: null };
        },
        generateLink: async () => ({ data: { user: existing, properties: { hashed_token: "hashed" } }, error: null }),
      },
    },
    from: () => ({
      insert: (row: { name: string; props: Record<string, unknown> }) => {
        events.push(row);
        return Promise.resolve({ error: null });
      },
    }),
  }),
}));

const META = { utm_source: "meta", utm_medium: "paid", utm_campaign: "dv_us_lpv", utm_content: "final" };
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Instagram 356.0.0.21.107";

async function signup(extra: Record<string, unknown> = {}) {
  const { POST } = await import("./route");
  const body = { email: "dr@clinic.example", password: "longenough", website: "", elapsedMs: 5000, locale: "en", ...extra };
  const res = await POST(
    new Request("https://dentvideo.com/api/dentvideo/signup", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": "203.0.113.9", "user-agent": UA },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

const appMetadata = () => created[0]?.app_metadata as Record<string, unknown>;

beforeEach(() => {
  created.length = 0;
  updates.length = 0;
  events.length = 0;
  existing = null;
  existingPassword = "";
  _resetEventBackoff();
  vi.stubEnv("TURNSTILE_SECRET_KEY", "");
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("sign-up: the account's first touch", () => {
  it("a new account keeps the visit's utm tags in app_metadata, and signup_completed has them and the device", async () => {
    const res = await signup({ attribution: { ...META, device: "mobile" } });
    expect(res.status).toBe(200);
    expect(created).toHaveLength(1);
    // dv_lang: the language of the form, the only one known before a clinic exists (lib/dentvid/account-nudge.ts).
    expect(appMetadata()).toEqual({ product: "dentvideo", dv_lang: "en", dv_first_touch: META });
    // Never in user_metadata (the user can rewrite that), never anything but the five tags.
    expect(created[0]).not.toHaveProperty("user_metadata");
    await vi.waitFor(() => expect(events).toHaveLength(1));
    expect(events[0].name).toBe("signup_completed");
    expect(events[0].props).toEqual({ ...META, device: "mobile", geo: "US" });
    // The raw user agent is never stored, on the account or the event.
    expect(JSON.stringify([created, events])).not.toMatch(/Mozilla|iPhone OS|Instagram/);
  });

  it("keeps only the five tags: no referrer, device, click id, internal flag or anything else", async () => {
    await signup({ attribution: { ...META, utm_term: "dental-video", ref: "l.instagram.com", device: "tablet", fbclid: "IwAR0abc", gclid: "Cj0KCQiA", dv_first_touch: "x", utm_from: "account" } });
    expect(appMetadata().dv_first_touch).toEqual({ ...META, utm_term: "dental-video" });
    await vi.waitFor(() => expect(events).toHaveLength(1));
    expect(events[0].props).not.toHaveProperty("fbclid");
    expect(events[0].props).not.toHaveProperty("utm_from");
  });

  it("refuses invalid or oversized tags: nothing kept from them, the sign-up itself still works", async () => {
    // 41 to 80 characters pass the body's own limit but not the tag rule.
    const res = await signup({ attribution: { utm_source: "a".repeat(41), utm_medium: "paid social!", utm_campaign: "dr.weber@praxis.de", device: "iPhone 15" } });
    expect(res.status).toBe(200);
    expect(appMetadata()).toEqual({ product: "dentvideo", dv_lang: "en" });
    await vi.waitFor(() => expect(events).toHaveLength(1));
    expect(events[0].props).toEqual({ geo: "US" });
    // Over 80: the request is refused outright (unchanged), and no account is made.
    created.length = 0;
    expect((await signup({ attribution: { utm_source: "a".repeat(81) } })).status).toBe(400);
    expect(created).toHaveLength(0);
  });

  it("no tag naming a source (a referrer, a lone utm_content or utm_term), no first touch", async () => {
    await signup({ attribution: { ref: "google.com", device: "desktop" } });
    await signup({ attribution: { utm_content: "final", utm_term: "dental" } });
    await signup({});
    expect(created.map((c) => c.app_metadata)).toEqual([{ product: "dentvideo", dv_lang: "en" }, { product: "dentvideo", dv_lang: "en" }, { product: "dentvideo", dv_lang: "en" }]);
  });

  it("cannot be set through any other field of the request", async () => {
    await signup({
      app_metadata: { dv_first_touch: META, product: "dentvideo", internal: false },
      user_metadata: { dv_first_touch: META },
      dv_first_touch: META,
      data: { dv_first_touch: META },
      attribution: { dv_first_touch: "meta/paid/dv_us_lpv", utm_from: "account" },
    });
    expect(appMetadata()).toEqual({ product: "dentvideo", dv_lang: "en" });
    expect(Object.keys(created[0]).sort()).toEqual(["app_metadata", "email", "email_confirm", "password"]);
  });

  it("an address that is already a DentVideo account is never written to, whatever the visit's tags", async () => {
    existing = { id: "dv-user", app_metadata: { product: "dentvideo", dv_first_touch: { utm_source: "google", utm_medium: "cpc" } } };
    existingPassword = "longenough";
    const res = await signup({ attribution: META });
    expect(res.body).toMatchObject({ ok: true, existing: true, signedIn: true });
    expect(updates).toEqual([]);
    // Nor when it has none yet (an account from before first touches were kept).
    existing = { id: "dv-user", app_metadata: { product: "dentvideo" } };
    await signup({ attribution: META });
    expect(updates).toEqual([]);
    expect(created).toEqual([]);
  });

  it("another app's login that joins DentVideo here (right password) gets it with the join, unless it already has one", async () => {
    existing = { id: "aires-user", app_metadata: { product: "aires", tenant: "t1" } };
    existingPassword = "longenough";
    expect((await signup({ attribution: { ...META, device: "mobile" } })).body).toMatchObject({ ok: true, existing: true, signedIn: true });
    expect(updates).toEqual([{ id: "aires-user", attrs: { app_metadata: { products: ["dentvideo"], dv_first_touch: META } } }]);
    // A stored one (left over, or written by a join that raced this one) is never replaced.
    updates.length = 0;
    existing = { id: "aires-user", app_metadata: { product: "aires", dv_first_touch: { utm_source: "google" } } };
    await signup({ attribution: META });
    expect(updates).toEqual([{ id: "aires-user", attrs: { app_metadata: { products: ["dentvideo"] } } }]);
    // No tags: the join alone.
    updates.length = 0;
    existing = { id: "aires-user", app_metadata: { product: "aires" } };
    await signup({ attribution: { ref: "google.com" } });
    expect(updates).toEqual([{ id: "aires-user", attrs: { app_metadata: { products: ["dentvideo"] } } }]);
  });

  it("someone signing up with another person's address (wrong password) writes nothing to that account", async () => {
    existing = { id: "victim", app_metadata: { product: "aires" } };
    existingPassword = "the-real-password";
    const res = await signup({ attribution: META, password: "attacker-password" });
    expect(res.body).toEqual({ ok: true, existing: true });
    expect(updates).toEqual([]);
    expect(created).toEqual([]);
  });
});
