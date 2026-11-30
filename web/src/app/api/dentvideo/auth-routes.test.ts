import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Three small auth routes that had no route-level test:
 *
 *   POST /api/dentvideo/password-reset/exchange  reset-email token → session (and the address marked verified)
 *   POST /api/dentvideo/join                     add DentVideo to the signed-in account (shared Liman)
 *   POST /api/dentvideo/internal                 may this browser be marked internal traffic?
 *
 * Through the real routes and the real server helpers (exchangeRecovery,
 * markEmailVerified, joinDentvideo), with Liman's auth API mocked: success,
 * each failure, and that one account's token never verifies, joins or signs
 * out another account.
 */

const A = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const B = "2d0c5e8a-3f4b-4c7d-9e0f-1a2b3c4d5e6f";
const ADMIN = "3e1d6f9b-4a5c-4d8e-8f1a-2b3c4d5e6f7a";

type User = { id: string; email?: string; app_metadata?: Record<string, unknown> };
let users: Record<string, User>;
let otp: Record<string, string>; // token_hash → user id
let otpDown: boolean;
let updateFails: boolean;
let signOuts: [string, string][];
let updates: [string, Record<string, unknown>][];
let limited: boolean;
let sessionUser: User | null;
let sessionThrows: boolean;

const admin = {
  auth: {
    admin: {
      getUserById: async (id: string) => (users[id] ? { data: { user: { ...users[id] } }, error: null } : { data: { user: null }, error: { message: "not found" } }),
      updateUserById: async (id: string, patch: { app_metadata?: Record<string, unknown> }) => {
        if (updateFails) return { data: null, error: { message: "admin api down" } };
        updates.push([id, patch.app_metadata ?? {}]);
        users[id] = { ...users[id], app_metadata: { ...(users[id].app_metadata ?? {}), ...(patch.app_metadata ?? {}) } };
        return { data: { user: users[id] }, error: null };
      },
      signOut: async (jwt: string, scope: string) => (signOuts.push([jwt, scope]), { error: null }),
    },
  },
};

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      verifyOtp: async ({ token_hash, type }: { token_hash: string; type: string }) => {
        if (otpDown) throw new Error("liman unreachable");
        const id = type === "recovery" ? otp[token_hash] : undefined;
        if (!id) return { data: { session: null, user: null }, error: { message: "invalid or expired" } };
        delete otp[token_hash]; // one use
        return { data: { session: { access_token: `at-${id}`, refresh_token: `rt-${id}` }, user: { ...users[id] } }, error: null };
      },
    },
  }),
}));
vi.mock("@/lib/dentvid/supabase", () => ({
  BUCKET: "dentvid",
  DV_SUPABASE_URL: "https://liman.test",
  DV_SUPABASE_ANON: "anon",
  dvAdmin: () => admin,
  dvServer: () => ({ auth: { getUser: async () => ({ data: { user: sessionUser }, error: null }) } }),
}));
vi.mock("@/lib/dentvid/auth", () => ({
  dvSession: async () => {
    if (sessionThrows) throw new Error("backend down");
    return { db: {}, user: sessionUser };
  },
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], get: () => undefined, set: () => {} }) }));
vi.mock("@/lib/rate-limit-server", () => ({
  rateLimited: async () => (limited ? Response.json({ error: "Too many requests" }, { status: 429 }) : null),
  kvStore: () => null,
}));

const exchange = await import("./password-reset/exchange/route");
const join = await import("./join/route");
const internal = await import("./internal/route");

const post = (body: unknown) =>
  new Request("https://dentvideo.com/api/dentvideo/password-reset/exchange", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.7" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const res = async (r: Response) => ({ status: r.status, body: (await r.json()) as Record<string, unknown> });

beforeEach(() => {
  users = {
    [A]: { id: A, email: "a@clinic.example", app_metadata: { provider: "email", product: "dentvideo" } },
    [B]: { id: B, email: "b@clinic.example", app_metadata: { provider: "email", product: "dentvideo" } },
  };
  otp = { "hash-for-a-000": A };
  otpDown = false;
  updateFails = false;
  signOuts = [];
  updates = [];
  limited = false;
  sessionUser = null;
  sessionThrows = false;
  delete process.env.DENTVIDEO_ADMIN_USER_IDS;
  delete process.env.DENTVIDEO_INTERNAL_EMAILS;
});

describe("POST /api/dentvideo/password-reset/exchange", () => {
  it("exchanges A's token for A's session, marks A's address verified and ends A's other sessions — B untouched", async () => {
    const r = await res(await exchange.POST(post({ token_hash: "hash-for-a-000" })));
    expect(r).toEqual({ status: 200, body: { access_token: `at-${A}`, refresh_token: `rt-${A}`, verified: true } });
    expect(updates.map(([id]) => id)).toEqual([A]);
    expect(updates[0][1]).toMatchObject({ email_verified_for: "a@clinic.example", email_verified_via: "reset" });
    expect(signOuts).toEqual([[`at-${A}`, "others"]]);
    expect(users[B].app_metadata).toEqual({ provider: "email", product: "dentvideo" });
  });

  it("the token works once: a replay is 400 and returns no session", async () => {
    await exchange.POST(post({ token_hash: "hash-for-a-000" }));
    const again = await res(await exchange.POST(post({ token_hash: "hash-for-a-000" })));
    expect(again).toEqual({ status: 400, body: { error: "invalid" } });
  });

  it("an already-verified account keeps its other sessions (nothing was squatted)", async () => {
    users[A].app_metadata = { ...users[A].app_metadata, email_verified_at: "2026-11-01T00:00:00Z", email_verified_for: "a@clinic.example" };
    const r = await res(await exchange.POST(post({ token_hash: "hash-for-a-000" })));
    expect(r.body.verified).toBe(true);
    expect(signOuts).toEqual([]);
    expect(updates).toEqual([]);
  });

  it("an account another Liman app made gets DentVideo added (the mailbox proved it)", async () => {
    users[A].app_metadata = { provider: "email", product: "studio" };
    await exchange.POST(post({ token_hash: "hash-for-a-000" }));
    expect(users[A].app_metadata?.products).toEqual(["dentvideo"]);
  });

  it("400 for a malformed body, an unknown token or a too-short one — no session, nothing written", async () => {
    for (const body of ["not json", {}, { token_hash: "short" }, { token_hash: "x".repeat(201) }, { token_hash: "unknown-hash-123" }]) {
      const r = await res(await exchange.POST(post(body)));
      expect(r.status, JSON.stringify(body)).toBe(400);
      expect(r.body.access_token).toBeUndefined();
    }
    expect(updates).toEqual([]);
    expect(signOuts).toEqual([]);
  });

  it("502 when Liman cannot be reached, never a session", async () => {
    otpDown = true;
    expect(await res(await exchange.POST(post({ token_hash: "hash-for-a-000" })))).toEqual({ status: 502, body: { error: "failed" } });
  });

  it("the session still goes back when marking verified fails, but says verified: false (checkout keeps asking for the code)", async () => {
    updateFails = true;
    const r = await res(await exchange.POST(post({ token_hash: "hash-for-a-000" })));
    expect(r.status).toBe(200);
    expect(r.body.verified).toBe(false);
  });

  it("429 when rate-limited, before the token is used", async () => {
    limited = true;
    expect((await exchange.POST(post({ token_hash: "hash-for-a-000" }))).status).toBe(429);
    expect(otp["hash-for-a-000"]).toBe(A);
  });
});

describe("POST /api/dentvideo/join", () => {
  it("401 without a session, and nothing is written", async () => {
    const r = await res(await join.POST());
    expect(r).toEqual({ status: 401, body: { error: "unauthorised" } });
    expect(updates).toEqual([]);
  });

  it("a DentVideo account: no-op", async () => {
    sessionUser = users[A];
    expect(await res(await join.POST())).toEqual({ status: 200, body: { ok: true, joined: false } });
    expect(updates).toEqual([]);
  });

  it("an account another app made joins DentVideo — only the session's own account, never another", async () => {
    users[A].app_metadata = { provider: "email", product: "studio", products: ["studio"] };
    users[B].app_metadata = { provider: "email", product: "studio" };
    sessionUser = users[A];
    expect(await res(await join.POST())).toEqual({ status: 200, body: { ok: true, joined: true } });
    expect(updates).toEqual([[A, { products: ["studio", "dentvideo"] }]]);
    expect(users[B].app_metadata).toEqual({ provider: "email", product: "studio" });
  });

  it("502 when the admin API refuses, not a false success", async () => {
    users[A].app_metadata = { provider: "email" };
    sessionUser = users[A];
    updateFails = true;
    expect(await res(await join.POST())).toEqual({ status: 502, body: { error: "failed" } });
  });
});

describe("POST /api/dentvideo/internal", () => {
  it("403 signed out, for an ordinary clinic, and when the backend fails", async () => {
    expect((await internal.POST()).status).toBe(403);
    sessionUser = users[A];
    expect(await res(await internal.POST())).toEqual({ status: 403, body: { internal: false } });
    sessionThrows = true;
    expect((await internal.POST()).status).toBe(403);
  });

  it("an admin id from DENTVIDEO_ADMIN_USER_IDS, or an internal account, is internal", async () => {
    process.env.DENTVIDEO_ADMIN_USER_IDS = ADMIN;
    sessionUser = { id: ADMIN, email: "owner@example.com" };
    expect(await res(await internal.POST())).toEqual({ status: 200, body: { internal: true } });
    sessionUser = { id: B, email: "b@clinic.example", app_metadata: { internal: true } };
    expect((await internal.POST()).status).toBe(200);
  });

  it("a user who writes internal: true into their own user_metadata is not internal", async () => {
    sessionUser = { id: A, email: "a@clinic.example", ...({ user_metadata: { internal: true } } as object) };
    expect((await internal.POST()).status).toBe(403);
  });
});
