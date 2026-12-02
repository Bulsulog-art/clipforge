import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let limited = false;
vi.mock("@/lib/rate-limit-server", () => ({ limitChecks: async () => ({ ok: !limited, remaining: 0, retryAfterSec: 0 }) }));
let sessionUser: { id: string } | null = null;
vi.mock("@/lib/dentvid/auth", () => ({ dvSession: async () => ({ user: sessionUser, db: {} }) }));
const deletes: { table: string; col: string; val: string }[] = [];
const appWrites: { id: string; app_metadata: Record<string, unknown> }[] = [];
let deleteError: { message: string } | null = null;
let updateError: { message: string } | null = null;
vi.mock("@/lib/dentvid/supabase", () => ({
  dvAdmin: () => ({
    from: (table: string) => ({
      delete: () => ({
        eq: async (col: string, val: string) => {
          deletes.push({ table, col, val });
          return { error: deleteError };
        },
      }),
    }),
    auth: {
      admin: {
        updateUserById: async (id: string, attrs: { app_metadata: Record<string, unknown> }) => {
          appWrites.push({ id, app_metadata: attrs.app_metadata });
          return { data: null, error: updateError };
        },
      },
    },
  }),
}));

const sent: { url: string; body: Record<string, unknown> }[] = [];
let answer: () => Promise<Response> = async () => new Response("{}", { status: 200 });
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const FBC = `fb.1.${Date.now() - 60_000}.IwAR2F4-dbP0l7Mn1IawQQGCINEz7PYXQvwjNwB_qa2ofrHyiLjcbCRxTDMgk`;
const lead = { event: "Lead", path: "/tr", consent: "granted", eventId: "0b7c1e7e-1f6a-4d0e-9c43-3a9b5d6f7e81", fbc: FBC, fbp: "fb.1.1764500000000.1116446470" };

async function post(body: unknown, headers: Record<string, string> = {}) {
  const { POST } = await import("./route");
  const res = await POST(new Request("https://dentvideo.com/api/dentvideo/meta", { method: "POST", headers: { "user-agent": UA, "x-real-ip": "203.0.113.7", ...headers }, body: JSON.stringify(body) }));
  return res.status;
}

beforeEach(() => {
  limited = false;
  sessionUser = null;
  deletes.length = 0;
  appWrites.length = 0;
  deleteError = null;
  updateError = null;
  sent.length = 0;
  answer = async () => new Response("{}", { status: 200 });
  vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "123456789012345");
  vi.stubEnv("META_CAPI_TOKEN", "test-token-not-real");
  vi.stubEnv("NEXT_PUBLIC_DENTVIDEO_URL", "https://dentvideo.com");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init.body)) });
    return answer();
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("POST /api/dentvideo/meta (server copy of the browser Lead)", () => {
  it("env unset: 204, nothing sent", async () => {
    vi.stubEnv("META_CAPI_TOKEN", "");
    expect(await post(lead)).toBe(204);
    vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "");
    vi.stubEnv("META_CAPI_TOKEN", "x");
    expect(await post(lead)).toBe(204);
    expect(sent).toEqual([]);
  });

  it("with consent: one Lead with the browser's event id, Meta's ids and the user agent; no email, no IP", async () => {
    expect(await post(lead)).toBe(204);
    expect(sent).toHaveLength(1);
    const [e] = sent[0].body.data as Record<string, unknown>[];
    expect(e).toEqual({
      event_name: "Lead",
      event_time: expect.any(Number),
      event_id: lead.eventId,
      action_source: "website",
      event_source_url: "https://dentvideo.com/tr",
      user_data: { fbc: FBC, fbp: lead.fbp, client_user_agent: UA },
    });
    expect(JSON.stringify(sent)).not.toContain("203.0.113.7");
  });

  it("no consent, another event name, junk, a bot, our own scripts or the rate limit: nothing sent, still 204", async () => {
    expect(await post({ ...lead, consent: "denied" })).toBe(204);
    expect(await post({ ...lead, consent: undefined })).toBe(204);
    expect(await post({ ...lead, event: "Purchase" })).toBe(204);
    expect(await post({ ...lead, eventId: "<script>" })).toBe(204);
    expect(await post("not json")).toBe(204);
    expect(await post(lead, { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" })).toBe(204);
    expect(await post(lead, { "x-dv-internal": "1" })).toBe(204);
    limited = true;
    expect(await post(lead)).toBe(204);
    expect(sent).toEqual([]);
  });

  it("a Meta error never surfaces to the browser", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    answer = async () => new Response('{"error":{}}', { status: 500 });
    expect(await post(lead)).toBe(204);
    answer = async () => {
      throw new Error("ETIMEDOUT");
    };
    expect(await post(lead)).toBe(204);
    warn.mockRestore();
  });
});

describe("DELETE /api/dentvideo/meta (a withdrawal reaches the signed-in account: security round 2026-12-02 M3b)", () => {
  it("signed out: 401, nothing deleted or recorded (the browser keeps the withdrawal for the next sign-in)", async () => {
    const { DELETE } = await import("./route");
    expect((await DELETE()).status).toBe(401);
    expect(deletes).toEqual([]);
    expect(appWrites).toEqual([]);
  });

  it("signed in: 204, the caller's own row deleted and the withdrawal recorded on the caller's own account only", async () => {
    const { DELETE } = await import("./route");
    sessionUser = { id: "owner-a" };
    expect((await DELETE()).status).toBe(204);
    expect(deletes).toEqual([{ table: "dentvid_meta_consents", col: "owner_id", val: "owner-a" }]);
    expect(appWrites).toEqual([{ id: "owner-a", app_metadata: { meta_withdrawn_at: expect.stringMatching(/^\d{4}-\d\d-\d\dT/) } }]);
  });

  it("cross-clinic: clinic A's withdrawal never touches clinic B (no request field can name another account)", async () => {
    const { DELETE } = await import("./route");
    sessionUser = { id: "owner-a" };
    await DELETE();
    sessionUser = { id: "owner-b" };
    await DELETE();
    expect(deletes.map((d) => d.val)).toEqual(["owner-a", "owner-b"]);
    expect(appWrites.map((w) => w.id)).toEqual(["owner-a", "owner-b"]);
    // DELETE takes no request at all: the session is the only input.
    expect(DELETE.length).toBe(0);
  });

  it("one of the two steps failing is still a withdrawal (either stops every event); both failing: 503 so the browser tries again", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { DELETE } = await import("./route");
    sessionUser = { id: "owner-a" };
    deleteError = { message: "connection reset" };
    expect((await DELETE()).status).toBe(204);
    deleteError = null;
    updateError = { message: "admin API down" };
    expect((await DELETE()).status).toBe(204);
    deleteError = { message: "connection reset" };
    expect((await DELETE()).status).toBe(503);
    warn.mockRestore();
  });
});
