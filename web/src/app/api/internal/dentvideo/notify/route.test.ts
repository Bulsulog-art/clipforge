import { beforeEach, describe, expect, it, vi } from "vitest";

// The worker's notices: "ready" (email + iPhone push) and "running late" (email only).

const CLINIC = "5f1e2d3c-4b5a-4968-8776-655443322110";
let emailResult: { sent: boolean; reason?: string };
let ownerEmail: string | null;
let limitedNow: boolean;
let plan: string;
const push = vi.fn(async () => ({ sent: 1, failed: 0, removed: 0 }));
const readyNotice = vi.fn(async () => emailResult);
/** The real email is built and handed to the sender; only the send itself is faked. */
const sendEmail = vi.fn(async () => true);

/** The clinic and its owner, as the admin client answers them (no week delivered yet). */
const db = {
  from: () => {
    const q = {
      select: () => q,
      eq: () => q,
      in: () => q,
      maybeSingle: async () => ({ data: { owner_id: "owner-1", plan, profile: { name: "Smile & Co", language: "en" } }, error: null }),
      then: (res: (v: unknown) => unknown) => Promise.resolve({ count: 0, error: null }).then(res),
    };
    return q;
  },
  auth: { admin: { getUserById: async () => ({ data: { user: ownerEmail ? { email: ownerEmail } : null } }) } },
};

vi.mock("@/lib/dentvid/supabase", () => ({ dvAdmin: () => db }));
const pausedNotice = vi.fn(async (): Promise<{ sent: boolean; reason?: string }> => ({ sent: true }));
vi.mock("@/lib/dentvid/paused-notice", () => ({ sendPausedNotice: (...a: unknown[]) => pausedNotice(...(a as [])) }));
vi.mock("@/lib/dentvid/internal-auth", () => ({ workerAuthorised: (h: string | null) => h === "Bearer worker" }));
vi.mock("@/lib/dentvid/ready-notice", () => ({ sendReadyNotice: (...a: unknown[]) => readyNotice(...(a as [])) }));
const changeNotice = vi.fn(async () => ({ sent: true }) as { sent: boolean; reason?: string });
vi.mock("@/lib/dentvid/change-notice", () => ({ sendChangeNotice: (...a: unknown[]) => changeNotice(...(a as [])) }));
vi.mock("@/lib/dentvid/apns", () => ({ sendReadyPush: (...a: unknown[]) => push(...(a as [])) }));
vi.mock("@/lib/rate-limit-server", () => ({ rateLimited: async () => (limitedNow ? new Response(JSON.stringify({ error: "too many notices" }), { status: 429 }) : null) }));
vi.mock("@/lib/dentvid/email", async (orig) => ({ ...(await orig<typeof import("@/lib/dentvid/email")>()), sendEmail: (...a: unknown[]) => sendEmail(...(a as [])) }));

async function call(auth: string | null, body: unknown) {
  const { POST } = await import("./route");
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (auth) headers.authorization = auth;
  return POST(new Request("https://dentvideo.com/api/internal/dentvideo/notify", { method: "POST", headers, body: JSON.stringify(body) }));
}

beforeEach(() => {
  push.mockClear();
  readyNotice.mockClear();
  sendEmail.mockClear();
  emailResult = { sent: true };
  ownerEmail = "dr@klinik.example";
  limitedNow = false;
  plan = "active";
});

describe("POST /api/internal/dentvideo/notify: ready", () => {
  const body = { clinicId: CLINIC, kind: "week", ready: 4, flagged: 1 };
  it("emails and pushes the same notice", async () => {
    expect((await call("Bearer worker", body)).status).toBe(200);
    expect(push).toHaveBeenCalledWith(expect.anything(), CLINIC, "week", { ready: 4, flagged: 1 });
  });
  it("still pushes when the email could not go (bounced address, test account)", async () => {
    emailResult = { sent: false, reason: "send failed" };
    await call("Bearer worker", body);
    expect(push).toHaveBeenCalledTimes(1);
  });
  it("pushes nothing for an unknown clinic or without the worker's token", async () => {
    emailResult = { sent: false, reason: "no clinic" };
    expect((await call("Bearer worker", body)).status).toBe(404);
    expect((await call("Bearer nope", body)).status).toBe(401);
    expect(push).not.toHaveBeenCalled();
  });
  it("a test account is a decision, not a failure: it answers with the reason, so the worker does not retry for hours", async () => {
    emailResult = { sent: false, reason: "test account" };
    expect(await (await call("Bearer worker", body)).json()).toEqual({ sent: false, reason: "test account" });
    emailResult = { sent: false, reason: "send failed" };
    expect(await (await call("Bearer worker", body)).json()).toEqual({ sent: false });
  });
  it("a ready notice still needs its counts", async () => {
    expect((await call("Bearer worker", { clinicId: CLINIC, kind: "week" })).status).toBe(400);
    expect(readyNotice).not.toHaveBeenCalled();
  });
});

describe("POST /api/internal/dentvideo/notify: a downgraded week (B2)", () => {
  const body = { clinicId: CLINIC, kind: "week", ready: 5, flagged: 0 };
  const downgraded = { promised: 7, made: 5, secondLanguage: true, reason: "spend_guard" };
  it("passes the worker's `downgraded` on to the ready email", async () => {
    expect((await call("Bearer worker", { ...body, downgraded })).status).toBe(200);
    expect(readyNotice).toHaveBeenCalledWith(expect.anything(), CLINIC, "week", { ready: 5, flagged: 0 }, { downgraded });
  });
  it("the live worker's exact shape (#331: secondLanguage is the owed language code or null) reaches the email", async () => {
    readyNotice.mockClear();
    expect((await call("Bearer worker", { ...body, downgraded: { promised: 7, made: 5, secondLanguage: "de", reason: "spend_guard" } })).status).toBe(200);
    expect(readyNotice).toHaveBeenCalledWith(expect.anything(), CLINIC, "week", { ready: 5, flagged: 0 }, { downgraded: { promised: 7, made: 5, secondLanguage: true, reason: "spend_guard" } });
    readyNotice.mockClear();
    await call("Bearer worker", { ...body, downgraded: { promised: 7, made: 5, secondLanguage: null, reason: "spend_guard" } });
    expect(readyNotice).toHaveBeenCalledWith(expect.anything(), CLINIC, "week", { ready: 5, flagged: 0 }, { downgraded: { promised: 7, made: 5, secondLanguage: false, reason: "spend_guard" } });
  });
  it("absent (an older worker): the call is exactly as before", async () => {
    await call("Bearer worker", body);
    expect(readyNotice).toHaveBeenCalledWith(expect.anything(), CLINIC, "week", { ready: 5, flagged: 0 });
  });
  it("malformed: dropped, never a 400, so the email still goes without a wrong count", async () => {
    for (const bad of [{ promised: 7, made: 7, secondLanguage: false, reason: "x" }, { promised: "7", made: 5 }, { promised: 7, made: -1, secondLanguage: false, reason: "x" }, "garbage", null, { promised: 99, made: 5, secondLanguage: false, reason: "x" }]) {
      readyNotice.mockClear();
      expect((await call("Bearer worker", { ...body, downgraded: bad })).status, JSON.stringify(bad)).toBe(200);
      expect(readyNotice).toHaveBeenCalledWith(expect.anything(), CLINIC, "week", { ready: 5, flagged: 0 });
    }
  });
});

describe("POST /api/internal/dentvideo/notify: a change request ended (C4)", () => {
  const REQ = "11111111-2222-4333-8444-555555555555";
  it("sends the change email for this clinic's request, and no push", async () => {
    changeNotice.mockClear();
    expect(await (await call("Bearer worker", { clinicId: CLINIC, kind: "change", requestId: REQ })).json()).toEqual({ sent: true });
    expect(changeNotice).toHaveBeenCalledWith(expect.anything(), CLINIC, REQ);
    expect(push).not.toHaveBeenCalled();
  });
  it("another clinic's request is a final 'no request'; a bad id or no token is refused", async () => {
    changeNotice.mockResolvedValueOnce({ sent: false, reason: "no request" });
    expect(await (await call("Bearer worker", { clinicId: CLINIC, kind: "change", requestId: REQ })).json()).toEqual({ sent: false, reason: "no request" });
    expect((await call("Bearer worker", { clinicId: CLINIC, kind: "change", requestId: "nope" })).status).toBe(400);
    expect((await call("Bearer nope", { clinicId: CLINIC, kind: "change", requestId: REQ })).status).toBe(401);
  });
});

describe("POST /api/internal/dentvideo/notify: running late", () => {
  it("kind 'late' sends the 'running late' email through delay-notice, and no push", async () => {
    const res = await call("Bearer worker", { clinicId: CLINIC, kind: "late", week: "2026-11-16" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent: true });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const [to, msg, opts] = sendEmail.mock.calls[0] as unknown as [string, { subject: string }, { log: { kind: string }; idempotencyKey: string }];
    expect(to).toBe("dr@klinik.example");
    expect(msg.subject).toBe("This week's videos are running late");
    expect(opts.log.kind).toBe("week_late");
    expect(opts.idempotencyKey).toBe(`dentvideo-week-late-${CLINIC}-2026-11-16`);
    expect(readyNotice).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });
  it("says 'queued' only when the worker says the week is queued; without the flag it does not", async () => {
    await call("Bearer worker", { clinicId: CLINIC, kind: "late", week: "2026-11-16", queued: true });
    await call("Bearer worker", { clinicId: CLINIC, kind: "late", week: "2026-11-16", queued: false });
    await call("Bearer worker", { clinicId: CLINIC, kind: "late", week: "2026-11-16" });
    const texts = sendEmail.mock.calls.map((c) => (c as unknown as [string, { text: string }])[1].text);
    expect(texts[0]).toContain("They are queued and on their way");
    for (const t of texts.slice(1)) {
      expect(t).toContain("We have been alerted and are on it");
      expect(t).not.toContain("queued");
    }
    expect((await call("Bearer worker", { clinicId: CLINIC, kind: "late", week: "2026-11-16", queued: "yes" })).status).toBe(400);
  });
  it("a clinic that no longer gets weeks is not emailed, and the worker is told that is final", async () => {
    plan = "cancelled";
    expect(await (await call("Bearer worker", { clinicId: CLINIC, kind: "late", week: "2026-11-16", queued: true })).json()).toEqual({ sent: false, reason: "not active" });
    expect(sendEmail).not.toHaveBeenCalled();
  });
  it("kind 'first-late' sends the first-week wording", async () => {
    await call("Bearer worker", { clinicId: CLINIC, kind: "first-late", week: "2026-11-16" });
    expect((sendEmail.mock.calls[0] as unknown as [string, { subject: string }])[1].subject).toBe("Your first videos are taking a little longer");
  });
  it("a test account is skipped, with a final reason", async () => {
    ownerEmail = "e2e-42@bulsulabs.com";
    const res = await call("Bearer worker", { clinicId: CLINIC, kind: "late", week: "2026-11-16" });
    expect(await res.json()).toEqual({ sent: false, reason: "test account" });
    ownerEmail = null;
    expect(await (await call("Bearer worker", { clinicId: CLINIC, kind: "late", week: "2026-11-16" })).json()).toEqual({ sent: false, reason: "no email" });
    expect(sendEmail).not.toHaveBeenCalled();
  });
  it("needs the worker's token, a uuid and a real week; shares the ready notice's rate limits", async () => {
    expect((await call(null, { clinicId: CLINIC, kind: "late", week: "2026-11-16" })).status).toBe(401);
    expect((await call("Bearer nope", { clinicId: CLINIC, kind: "late", week: "2026-11-16" })).status).toBe(401);
    expect((await call("Bearer worker", { clinicId: "not-a-uuid", kind: "late", week: "2026-11-16" })).status).toBe(400);
    expect((await call("Bearer worker", { clinicId: CLINIC, kind: "late", week: "16 Nov" })).status).toBe(400);
    expect((await call("Bearer worker", { clinicId: CLINIC, kind: "soon" })).status).toBe(400);
    limitedNow = true;
    expect((await call("Bearer worker", { clinicId: CLINIC, kind: "late", week: "2026-11-16" })).status).toBe(429);
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

describe("POST /api/internal/dentvideo/notify: paused (billing reconcile, RELIABILITY R10)", () => {
  it("routes the worker's pause to the clinic's paused email, with the reason", async () => {
    pausedNotice.mockClear();
    const res = await call("Bearer worker", { clinicId: CLINIC, kind: "paused", reason: "lapsed" });
    expect(await res.json()).toEqual({ sent: true });
    expect(pausedNotice).toHaveBeenCalledWith(db, CLINIC, "lapsed");
    expect(readyNotice).not.toHaveBeenCalled();
  });
  it("a clinic no longer paused, or an email already sent, is a final answer (the worker does not retry)", async () => {
    pausedNotice.mockResolvedValueOnce({ sent: false, reason: "not paused" });
    expect(await (await call("Bearer worker", { clinicId: CLINIC, kind: "paused", reason: "on_hold" })).json()).toEqual({ sent: false, reason: "not paused" });
    pausedNotice.mockResolvedValueOnce({ sent: false, reason: "app store" });
    expect(await (await call("Bearer worker", { clinicId: CLINIC, kind: "paused", reason: "lapsed" })).json()).toEqual({ sent: false, reason: "app store" });
    pausedNotice.mockResolvedValueOnce({ sent: false, reason: "deduped" });
    expect(await (await call("Bearer worker", { clinicId: CLINIC, kind: "paused", reason: "on_hold" })).json()).toEqual({ sent: false, reason: "deduped" });
    pausedNotice.mockResolvedValueOnce({ sent: false });
    expect(await (await call("Bearer worker", { clinicId: CLINIC, kind: "paused", reason: "on_hold" })).json()).toEqual({ sent: false });
  });
  it("refuses an unknown reason, a missing token, and a clinic id that is not a uuid", async () => {
    pausedNotice.mockClear();
    expect((await call("Bearer worker", { clinicId: CLINIC, kind: "paused", reason: "cancelled" })).status).toBe(400);
    expect((await call("Bearer worker", { clinicId: CLINIC, kind: "paused" })).status).toBe(400);
    expect((await call("Bearer worker", { clinicId: "other-clinic", kind: "paused", reason: "lapsed" })).status).toBe(400);
    expect((await call("Bearer nope", { clinicId: CLINIC, kind: "paused", reason: "lapsed" })).status).toBe(401);
    expect(pausedNotice).not.toHaveBeenCalled();
  });
});
