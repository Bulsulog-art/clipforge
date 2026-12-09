import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The hourly run's order and its guards: clinics first, the accounts without a clinic last; never
 * without the worker's token or an email key; a failure in the account reminders never fails the run.
 */
let authorised = true;
let activation: Record<string, unknown> = { due: 0, sent: 0, failed: 0, skipped: {} };
let paying: Record<string, unknown> = { due: 0, sent: 0, failed: 0, skipped: {} };
let accounts: (() => Promise<Record<string, unknown>>) | null = null;
const order: string[] = [];

vi.mock("@/lib/dentvid/supabase", () => ({ dvAdmin: () => ({}) }));
vi.mock("@/lib/dentvid/email", () => ({ sendEmail: async () => true }));
vi.mock("@/lib/dentvid/internal-auth", () => ({ workerAuthorised: () => authorised }));
vi.mock("@/lib/dentvid/nudge-videos", () => ({ supabaseWeekVideos: () => async () => [] }));
vi.mock("@/lib/rate-limit-server", () => ({ rateLimited: async () => null, limitChecks: async () => ({ ok: true }) }));
vi.mock("@/lib/dentvid/lifecycle", () => ({
  lifecycleConfig: () => ({ enabled: true }),
  supabaseLifecycleStore: () => ({}),
  runNudges: async () => (order.push("activation"), activation),
  runPaying: async () => (order.push("paying"), paying),
}));
vi.mock("@/lib/dentvid/account-nudge", () => ({
  supabaseAccountNudgeStore: () => ({}),
  runAccountNudges: async () => (order.push("accounts"), accounts ? accounts() : { due: 1, sent: 1, failed: 0, skipped: {} }),
}));

const { POST } = await import("./route");
const call = () => POST(new Request("https://dentvideo.com/api/internal/dentvideo/lifecycle", { method: "POST", headers: { authorization: "Bearer t" } }));

beforeEach(() => {
  authorised = true;
  activation = { due: 0, sent: 0, failed: 0, skipped: {} };
  paying = { due: 0, sent: 0, failed: 0, skipped: {} };
  accounts = null;
  order.length = 0;
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/internal/dentvideo/lifecycle", () => {
  it("without the worker's token: 401, nothing runs", async () => {
    authorised = false;
    expect((await call()).status).toBe(401);
    expect(order).toEqual([]);
  });
  it("without an email key: nothing is selected or claimed", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    expect(await (await call()).json()).toEqual({ stopped: "no email key" });
    expect(order).toEqual([]);
  });
  it("runs the clinics first and the accounts without a clinic last, and reports each", async () => {
    const body = await (await call()).json();
    expect(order).toEqual(["activation", "paying", "accounts"]);
    expect(body.accounts).toEqual({ due: 1, sent: 1, failed: 0, skipped: {} });
  });
  it("the hour's budget is spent on clinics: the account reminders wait", async () => {
    paying = { due: 3, sent: 1, failed: 0, skipped: {}, stopped: "hourly cap" };
    const body = await (await call()).json();
    expect(order).toEqual(["activation", "paying"]);
    expect(body.accounts).toBeNull();
  });
  it("a failure in the account reminders is logged and the run still answers 200 with the clinics' result", async () => {
    activation = { due: 2, sent: 2, failed: 0, skipped: {} };
    accounts = async () => Promise.reject(new Error("listUsers: timeout"));
    const res = await call();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ sent: 2, accounts: null });
  });
});
