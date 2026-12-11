import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryKv } from "@/lib/dentvid/verify-email";

/**
 * code_verified falls back to the account's first touch when the tab has no utm tag (G4) and carries
 * the device kind (G5). Verifying never writes the first touch, and an account that has one is still
 * DentVideo's alone (it can correct a mistyped address). The real event allow-list runs.
 */

const A = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const B = "2d0c5e8a-3f4b-4c7d-9eaf-1a2b3c4d5e6f";
const META = { utm_source: "meta", utm_medium: "paid", utm_campaign: "dv_us_lpv", utm_content: "final" };

type User = { id: string; email: string; app_metadata: Record<string, unknown>; user_metadata?: Record<string, unknown> };
type Row = { name: string; props: Record<string, unknown> };
let user: User | null;
let kv: MemoryKv;
const mails: { to: string; text: string }[] = [];
const updates: { id: string; attrs: Record<string, unknown> }[] = [];
const rows: Row[] = [];

vi.mock("@/lib/dentvid/auth", () => ({ dvSession: async () => ({ user, db: {} }) }));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvLocale: async () => "en" }));
vi.mock("@/lib/rate-limit-server", () => ({ kvStore: () => kv, rateLimited: async () => null }));
vi.mock("@/lib/dentvid/geo-ip", async (orig) => ({ ...((await orig()) as object), requestCountry: () => "US" }));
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
    auth: {
      admin: {
        getUserById: async () => ({ data: { user }, error: null }),
        updateUserById: async (id: string, attrs: { email?: string; app_metadata?: Record<string, unknown> }) => {
          updates.push({ id, attrs });
          if (user && attrs.email) user.email = attrs.email;
          if (user && attrs.app_metadata) user.app_metadata = { ...user.app_metadata, ...attrs.app_metadata };
          return { data: { user }, error: null };
        },
      },
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }),
  }),
}));
vi.mock("@/lib/dentvid/events-server", async (orig) => {
  const real = (await orig()) as typeof import("@/lib/dentvid/events-server");
  const db = { from: () => ({ insert: (row: Row) => (rows.push(row), Promise.resolve({ error: null })) }) };
  return { ...real, recordEvent: (name: Parameters<typeof real.recordEvent>[0], opts: Parameters<typeof real.recordEvent>[1] = {}) => real.recordEvent(name, { ...opts, db: db as never }) };
});

async function call(body: unknown) {
  const { POST } = await import("./route");
  const res = await POST(new Request("https://dentvideo.com/api/dentvideo/verify-email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}
const lastCode = () => /\b(\d{3}) (\d{3})\b/.exec(mails[mails.length - 1].text)!.slice(1).join("");

/** Send a code to `who` and confirm it with this attribution; the code_verified row. */
async function verify(who: User, attribution?: Record<string, string>) {
  user = who;
  await call({ action: "send" });
  const res = await call({ action: "confirm", code: lastCode(), ...(attribution ? { attribution } : {}) });
  expect(res).toMatchObject({ status: 200, body: { verified: true } });
  await vi.waitFor(() => expect(rows.filter((r) => r.name === "code_verified").length).toBeGreaterThan(0));
  return rows.pop()!;
}

beforeEach(() => {
  user = null;
  kv = new MemoryKv();
  mails.length = 0;
  updates.length = 0;
  rows.length = 0;
  vi.stubEnv("DENTVID_SERVICE_ROLE_KEY", "service-key");
  vi.stubEnv("RESEND_API_KEY", "re_test");
});
afterEach(() => vi.unstubAllEnvs());

describe("code_verified: the account's first touch and the device", () => {
  it("a code confirmed from a tab without tags (the email opened on a laptop) gets the account's first touch", async () => {
    const row = await verify({ id: A, email: "dr@a.example", app_metadata: { product: "dentvideo", dv_first_touch: META } }, { device: "desktop" });
    expect(row.props).toEqual({ ...META, utm_from: "account", device: "desktop", geo: "US" });
  });

  it("the tab's own tags win, unchanged", async () => {
    const row = await verify({ id: A, email: "dr@a.example", app_metadata: { product: "dentvideo", dv_first_touch: META } }, { utm_source: "meta", utm_medium: "paid", utm_campaign: "dv_tr_lpv", device: "mobile" });
    expect(row.props).toEqual({ utm_source: "meta", utm_medium: "paid", utm_campaign: "dv_tr_lpv", device: "mobile", geo: "US" });
  });

  it("verifying writes only the verified markers: the first touch is never rewritten or removed", async () => {
    const who: User = { id: A, email: "dr@a.example", app_metadata: { product: "dentvideo", dv_first_touch: META } };
    await verify(who, { utm_source: "google", utm_medium: "cpc", utm_campaign: "brand" });
    expect(updates.length).toBeGreaterThan(0);
    for (const u of updates) expect(u.attrs.app_metadata ?? {}).not.toHaveProperty("dv_first_touch");
    expect(who.app_metadata.dv_first_touch).toEqual(META);
  });

  it("an account with a first touch is still DentVideo's alone: it can correct a mistyped address", async () => {
    user = { id: A, email: "dr@a.exmaple", app_metadata: { provider: "email", providers: ["email"], product: "dentvideo", dv_first_touch: META } };
    const changed = await call({ action: "change", email: "dr@a.example" });
    expect(changed).toMatchObject({ status: 200, body: { ok: true, email: "dr@a.example" } });
    expect(updates).toEqual([{ id: A, attrs: { email: "dr@a.example", email_confirm: true } }]);
  });

  it("user_metadata cannot stand in for it, and the attribution cannot fake the marker", async () => {
    const row = await verify({ id: A, email: "dr@a.example", app_metadata: { product: "dentvideo" }, user_metadata: { dv_first_touch: META } }, { utm_from: "account", device: "laptop" });
    expect(row.props).toEqual({ geo: "US" });
  });

  it("cross-account: A's first touch never reaches B's event", async () => {
    const a = await verify({ id: A, email: "dr@a.example", app_metadata: { product: "dentvideo", dv_first_touch: META } });
    const b = await verify({ id: B, email: "dr@b.example", app_metadata: { product: "dentvideo" } });
    expect(a.props).toMatchObject(META);
    expect(b.props).toEqual({ geo: "US" });
  });
});

describe("code_verified: which screen the code was entered on (funnel QA 2026-12-09)", () => {
  /** Send a code and confirm it with this extra body; the code_verified row and the answer. */
  async function confirmWith(extra: Record<string, unknown>) {
    user = { id: A, email: "dr@a.example", app_metadata: { product: "dentvideo" } };
    await call({ action: "send" });
    const res = await call({ action: "confirm", code: lastCode(), ...extra });
    await vi.waitFor(() => expect(rows.filter((r) => r.name === "code_verified").length).toBeGreaterThan(0));
    return { res, row: rows.pop()! };
  }

  it("the card right after sign-up is counted as where: signup, the plan step's gate as where: plan, beside the tab's tags", async () => {
    const early = await confirmWith({ where: "signup", attribution: { utm_source: "meta", utm_medium: "paid_social", utm_campaign: "us-meta-dentists-01", device: "mobile" } });
    expect(early.res).toMatchObject({ status: 200, body: { verified: true } });
    expect(early.row.props).toEqual({ utm_source: "meta", utm_medium: "paid_social", utm_campaign: "us-meta-dentists-01", device: "mobile", where: "signup", geo: "US" });
    const gate = await confirmWith({ where: "plan" });
    expect(gate.row.props).toEqual({ where: "plan", geo: "US" });
  });

  it("the one-screen start's code card is counted as where: fast (fast-start.tsx)", async () => {
    const fast = await confirmWith({ where: "fast", attribution: { utm_source: "meta", utm_medium: "paid_social" } });
    expect(fast.res).toMatchObject({ status: 200, body: { verified: true } });
    expect(fast.row.props).toEqual({ utm_source: "meta", utm_medium: "paid_social", where: "fast", geo: "US" });
  });

  it("an older page that sends no screen, or a made-up one, still confirms; the event simply has no where", async () => {
    const none = await confirmWith({});
    expect(none.res).toMatchObject({ status: 200, body: { verified: true } });
    expect(none.row.props).toEqual({ geo: "US" });
    const odd = await confirmWith({ where: "<script>" });
    expect(odd.res).toMatchObject({ status: 200, body: { verified: true } });
    expect(odd.row.props).toEqual({ geo: "US" });
    // The attribution cannot smuggle a where of its own past the body's enum either.
    const smuggled = await confirmWith({ attribution: { where: "admin" } });
    expect(smuggled.row.props).toEqual({ geo: "US" });
  });

  it("a wrong code on the early card is refused as anywhere else, and nothing is counted", async () => {
    user = { id: A, email: "dr@a.example", app_metadata: { product: "dentvideo" } };
    await call({ action: "send" });
    const res = await call({ action: "confirm", code: lastCode() === "000000" ? "111111" : "000000", where: "signup" });
    expect(res).toMatchObject({ status: 400, body: { reason: "wrong" } });
    expect(rows.filter((r) => r.name === "code_verified")).toEqual([]);
    expect(user.app_metadata).not.toHaveProperty("email_verified_at");
  });
});
