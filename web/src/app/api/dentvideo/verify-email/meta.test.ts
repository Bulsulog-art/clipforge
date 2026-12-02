import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { MemoryKv } from "@/lib/dentvid/verify-email";
import { registrationEventId } from "@/lib/dentvid/meta-capi";

// The code confirm's Meta part (docs/ADS_TRACKING.md §9, security round 2026-12-02 M3a/M3b):
// CompleteRegistration with the hashed email goes only once the code matched, only with the consent
// row the sign-up kept, never in the way of the verification; a withdrawal this browser still holds
// reaches the caller's own account first, and never anyone else's.

const OWNER = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const OTHER = "9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b";
const FBC = `fb.1.${Date.now() - 60_000}.IwAR2F4-dbP0l7Mn1IawQQGCINEz7PYXQvwjNwB_qa2ofrHyiLjcbCRxTDMgk`;

type User = { id: string; email: string; app_metadata: Record<string, unknown> };
let users: Record<string, User>;
let caller: string | null;
let rows: Record<string, { fbc: string | null; fbp: string | null; user_agent: string | null; consented_at: string }>;
let kv: MemoryKv;
const mails: { to: string; text: string }[] = [];
const deletes: { table: string; col: string; val: string }[] = [];
const appWrites: { id: string; app_metadata: Record<string, unknown> }[] = [];
const sent: { url: string; body: Record<string, unknown> }[] = [];
let answer: () => Promise<Response>;

vi.mock("@/lib/dentvid/auth", () => ({ dvSession: async () => ({ user: caller ? users[caller] : null, db: {} }) }));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvLocale: async () => "en" }));
vi.mock("@/lib/rate-limit-server", () => ({ kvStore: () => kv, rateLimited: async () => null }));
vi.mock("@/lib/dentvid/events-server", () => ({ recordEvent: async () => {} }));
vi.mock("@/lib/dentvid/email", () => ({
  sendEmail: async (to: string, msg: { text: string }) => {
    mails.push({ to, text: msg.text });
    return true;
  },
}));
vi.mock("@/lib/dentvid/supabase", () => ({
  DV_SUPABASE_URL: "http://localhost",
  DV_SUPABASE_ANON: "x",
  dvAdmin: () => ({
    from: (table: string) => ({
      select: () => ({ eq: (_col: string, val: string) => ({ maybeSingle: async () => ({ data: rows[val] ?? null, error: null }) }) }),
      delete: () => ({
        eq: async (col: string, val: string) => {
          deletes.push({ table, col, val });
          delete rows[val];
          return { error: null };
        },
      }),
    }),
    auth: {
      admin: {
        getUserById: async (id: string) => ({ data: { user: users[id] ?? null }, error: null }),
        updateUserById: async (id: string, attrs: { app_metadata?: Record<string, unknown> }) => {
          if (attrs.app_metadata) {
            users[id].app_metadata = { ...users[id].app_metadata, ...attrs.app_metadata };
            if ("meta_withdrawn_at" in attrs.app_metadata) appWrites.push({ id, app_metadata: attrs.app_metadata });
          }
          return { data: { user: users[id] }, error: null };
        },
      },
    },
  }),
}));

async function call(body: unknown) {
  const { POST } = await import("./route");
  const res = await POST(new Request("https://dentvideo.com/api/dentvideo/verify-email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

async function codeFor(): Promise<string> {
  await call({ action: "send" });
  return /\b(\d{3}) (\d{3})\b/.exec(mails[mails.length - 1].text)!.slice(1).join("");
}

const toMeta = () => sent.filter((s) => s.url.startsWith("https://graph.facebook.com/"));

beforeEach(() => {
  users = {
    [OWNER]: { id: OWNER, email: "dr@clinic.example", app_metadata: { product: "dentvideo" } },
    [OTHER]: { id: OTHER, email: "other@clinic-b.example", app_metadata: { product: "dentvideo" } },
  };
  caller = OWNER;
  rows = {
    [OWNER]: { fbc: FBC, fbp: "fb.1.1764500000000.1116446470", user_agent: "UA-signup-browser", consented_at: new Date(Date.now() - 3_600_000).toISOString() },
    [OTHER]: { fbc: null, fbp: "fb.1.1764500000000.2226446470", user_agent: "UA-B", consented_at: new Date(Date.now() - 3_600_000).toISOString() },
  };
  kv = new MemoryKv();
  mails.length = 0;
  deletes.length = 0;
  appWrites.length = 0;
  sent.length = 0;
  answer = async () => new Response('{"events_received":1}', { status: 200 });
  vi.stubEnv("DENTVID_SERVICE_ROLE_KEY", "service-key");
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "123456789012345");
  vi.stubEnv("META_CAPI_TOKEN", "test-token-not-real");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init.body)) });
    return answer();
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("verify-email confirm → Meta CompleteRegistration (M3a)", () => {
  it("before the code matches (sign-up done, wrong code, a resend): nothing goes to Meta", async () => {
    const code = await codeFor();
    expect((await call({ action: "confirm", code: code === "000000" ? "111111" : "000000" })).status).toBe(400);
    await call({ action: "send" });
    expect(toMeta()).toEqual([]);
  });

  it("the code matched: exactly one CompleteRegistration, hashed email, the sign-up browser's ids, the browser's event id", async () => {
    const res = await call({ action: "confirm", code: await codeFor() });
    expect(res).toEqual({ status: 200, body: { ok: true, verified: true, email: "dr@clinic.example" } });
    expect(toMeta()).toHaveLength(1);
    const [event] = toMeta()[0].body.data as Record<string, unknown>[];
    expect(event).toEqual({
      event_name: "CompleteRegistration",
      event_time: expect.any(Number),
      event_id: registrationEventId(OWNER),
      action_source: "website",
      event_source_url: expect.stringMatching(/\/start$/),
      user_data: { em: [createHash("sha256").update("dr@clinic.example").digest("hex")], fbc: FBC, fbp: "fb.1.1764500000000.1116446470", client_user_agent: "UA-signup-browser" },
    });
    expect(JSON.stringify(toMeta())).not.toMatch(/dr@clinic|other@clinic-b|UA-B/);
    // Already verified: confirming again sends nothing more.
    expect((await call({ action: "confirm", code: "123456" })).body).toMatchObject({ verified: true });
    expect(toMeta()).toHaveLength(1);
  });

  it("no consent row (the browser never accepted the prompt), the env unset, or an internal account: verified, nothing sent", async () => {
    delete rows[OWNER];
    expect((await call({ action: "confirm", code: await codeFor() })).body).toMatchObject({ verified: true });
    users[OWNER].app_metadata = { product: "dentvideo" };
    rows[OWNER] = { fbc: FBC, fbp: null, user_agent: "UA", consented_at: new Date(Date.now() - 1000).toISOString() };
    vi.stubEnv("META_CAPI_TOKEN", "");
    expect((await call({ action: "confirm", code: await codeFor() })).body).toMatchObject({ verified: true });
    vi.stubEnv("META_CAPI_TOKEN", "test-token-not-real");
    users[OWNER].app_metadata = { product: "dentvideo", internal: true };
    expect((await call({ action: "confirm", code: await codeFor() })).body).toMatchObject({ verified: true });
    expect(toMeta()).toEqual([]);
  });

  it("a Meta error or a network failure never touches the verification", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    answer = async () => new Response('{"error":{"message":"Invalid OAuth access token"}}', { status: 400 });
    expect(await call({ action: "confirm", code: await codeFor() })).toEqual({ status: 200, body: { ok: true, verified: true, email: "dr@clinic.example" } });
    users[OWNER].app_metadata = { product: "dentvideo" };
    answer = async () => {
      throw new Error("connect ETIMEDOUT");
    };
    expect(await call({ action: "confirm", code: await codeFor() })).toEqual({ status: 200, body: { ok: true, verified: true, email: "dr@clinic.example" } });
    expect(users[OWNER].app_metadata).toMatchObject({ email_verified_for: "dr@clinic.example" });
    warn.mockRestore();
  });
});

describe("verify-email confirm with a withdrawal this browser still holds (M3b)", () => {
  it("the withdrawal reaches the caller's own account first: row deleted, recorded, no event", async () => {
    const res = await call({ action: "confirm", code: await codeFor(), metaWithdrawn: true });
    expect(res.body).toMatchObject({ verified: true });
    expect(deletes).toEqual([{ table: "dentvid_meta_consents", col: "owner_id", val: OWNER }]);
    expect(appWrites.map((w) => w.id)).toEqual([OWNER]);
    expect(toMeta()).toEqual([]);
  });

  it("cross-clinic: a body naming another account changes nothing for it (only the session's own id is used)", async () => {
    await call({ action: "confirm", code: await codeFor(), metaWithdrawn: true, ownerId: OTHER, userId: OTHER });
    expect(deletes.every((d) => d.val === OWNER)).toBe(true);
    expect(appWrites.every((w) => w.id === OWNER)).toBe(true);
    expect(rows[OTHER]).toBeDefined();
    expect(users[OTHER].app_metadata).not.toHaveProperty("meta_withdrawn_at");
  });

  it("a wrong code with the flag: no event can go, nothing is changed here (the sign-in and the next page load apply it)", async () => {
    const code = await codeFor();
    await call({ action: "confirm", code: code === "000000" ? "111111" : "000000", metaWithdrawn: true });
    expect(deletes).toEqual([]);
    expect(toMeta()).toEqual([]);
  });
});
