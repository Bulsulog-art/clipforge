import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runChangeNotice, sendChangeNotice, type ChangeNoticeDeps } from "./change-notice.js";
import { changeNoticeJobId, notifyChangeChecked, queueChangeNoticeRetry, READY_MAIL_JOB_OPTS } from "./notify.js";
import { failureAlert } from "./job-failures.js";
import type { OwnerAlert } from "./ops-alert.js";

/**
 * The change-request notice (web kind "change", PR #334): what the worker does with each answer of
 * the web app. Every HTTP call is a fake; nothing is sent.
 */

const job = { clinicId: "c1", requestId: "req-1", outcome: "done" };
const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

let alertsSent: OwnerAlert[];
let queued: unknown[];
const deps = (over: Partial<ChangeNoticeDeps> = {}): ChangeNoticeDeps => ({
  alert: async (a) => alertsSent.push(a),
  clinic: async (id) => ({ id, name: "Sample Dental" }),
  queueRetry: async (j) => (queued.push(j), true),
  ...over,
});

beforeEach(() => {
  alertsSent = [];
  queued = [];
  process.env.WORKER_INTERNAL_TOKEN = "test-token";
  process.env.DENTVIDEO_APP_URL = "https://app.test";
  process.env.DENTVID_WEB_NOTICES = "1";
});
afterEach(() => {
  delete process.env.WORKER_INTERNAL_TOKEN;
  delete process.env.DENTVIDEO_APP_URL;
  delete process.env.DENTVID_WEB_NOTICES;
});

describe("notifyChangeChecked: the POST and how each answer is read", () => {
  it("POSTs {clinicId, kind:'change', requestId} with the internal bearer", async () => {
    const f = reply(200, { sent: true });
    expect(await notifyChangeChecked("c1", "req-1", f as never)).toEqual({ sent: true, retry: false, reason: "sent" });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://app.test/api/internal/dentvideo/notify");
    expect(JSON.parse(String(init.body))).toEqual({ clinicId: "c1", kind: "change", requestId: "req-1" });
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer test-token");
  });

  it.each(["no clinic", "no request", "not finished", "no email", "test account"])("200 {sent:false, reason:'%s'} is final", async (reason) => {
    expect(await notifyChangeChecked("c1", "req-1", reply(200, { sent: false, reason }) as never)).toEqual({ sent: false, retry: false, reason });
  });

  it("200 {sent:false, reason:'send failed'} and a 5xx are retried; a 4xx is not", async () => {
    expect((await notifyChangeChecked("c1", "req-1", reply(200, { sent: false, reason: "send failed" }) as never)).retry).toBe(true);
    expect((await notifyChangeChecked("c1", "req-1", reply(503, {}) as never)).retry).toBe(true);
    expect(await notifyChangeChecked("c1", "req-1", reply(400, { error: "unknown kind" }) as never)).toEqual({ sent: false, retry: false, reason: "HTTP 400 unknown kind" });
  });
});

describe("sendChangeNotice (after the request is marked)", () => {
  it("done: sent, nothing queued, no alert", async () => {
    const r = await sendChangeNotice(job, deps({ notify: async () => ({ sent: true, retry: false, reason: "sent" }) }));
    expect(r.sent).toBe(true);
    expect(queued).toEqual([]);
    expect(alertsSent).toEqual([]);
  });

  it("refused with a final web reason (no email): quiet, no retry, no alert", async () => {
    const r = await sendChangeNotice({ ...job, outcome: "refused (checks)" }, deps({ notify: async () => ({ sent: false, retry: false, reason: "no email" }) }));
    expect(r).toMatchObject({ sent: false, reason: "no email" });
    expect(queued).toEqual([]);
    expect(alertsSent).toEqual([]);
  });

  it("final 4xx (an older web app without kind 'change'): one owner alert, not retried", async () => {
    const r = await sendChangeNotice(job, deps({ notify: (c, id) => notifyChangeChecked(c, id, reply(400, { error: "unknown kind" }) as never) }));
    expect(r).toMatchObject({ sent: false, retry: false, alerted: true });
    expect(queued).toEqual([]);
    expect(alertsSent.map((a) => a.key)).toEqual(["change_notice_failed:req-1"]);
    expect(alertsSent[0].clinic).toMatchObject({ id: "c1" });
  });

  it("5xx: handed to the mail queue, no alert yet", async () => {
    const r = await sendChangeNotice(job, deps({ notify: (c, id) => notifyChangeChecked(c, id, reply(502, {}) as never) }));
    expect(r).toMatchObject({ sent: false, retry: true, queued: true });
    expect(queued).toEqual([job]);
    expect(alertsSent).toEqual([]);
  });

  it("retryable but the queue is gone: the owner is told instead of silence", async () => {
    const r = await sendChangeNotice(job, deps({ notify: async () => ({ sent: false, retry: true, reason: "send failed" }), queueRetry: async () => false }));
    expect(r).toMatchObject({ queued: false, alerted: true });
    expect(alertsSent).toHaveLength(1);
  });

  it("never throws, whatever breaks", async () => {
    const r = await sendChangeNotice(job, deps({ notify: async () => { throw new Error("boom"); }, alert: async () => { throw new Error("no mail"); } }));
    expect(r.sent).toBe(false);
  });
});

describe("the queued retry (dentvid-mail 'change-notice')", () => {
  it("is added once per request with the ready email's bounded backoff", async () => {
    const add = vi.fn(async () => ({}));
    expect(await queueChangeNoticeRetry(job, { add })).toBe(true);
    expect(add).toHaveBeenCalledWith("change-notice", job, expect.objectContaining({ jobId: "change-notice:req-1", ...READY_MAIL_JOB_OPTS }));
    expect(changeNoticeJobId("req-1")).toBe("change-notice:req-1");
    expect(READY_MAIL_JOB_OPTS.attempts).toBeLessThanOrEqual(6);
  });

  it("5xx again: throws, so BullMQ retries; sent: returns", async () => {
    await expect(runChangeNotice(job, deps({ notify: async () => ({ sent: false, retry: true, reason: "HTTP 503" }) }))).rejects.toThrow(/HTTP 503/);
    expect((await runChangeNotice(job, deps({ notify: async () => ({ sent: true, retry: false, reason: "sent" }) }))).sent).toBe(true);
  });

  it("a 4xx on a retry: final, one alert, no throw", async () => {
    const r = await runChangeNotice(job, deps({ notify: async () => ({ sent: false, retry: false, reason: "HTTP 404" }) }));
    expect(r.retry).toBe(false);
    expect(alertsSent).toHaveLength(1);
  });

  it("after the last attempt the owner is told (job-failures)", () => {
    const f = failureAlert("dentvid-mail", { name: "change-notice", attemptsMade: 6, opts: { attempts: 6 }, data: job } as never, new Error("change notice not sent: HTTP 503"));
    expect(f).toMatchObject({ kind: "ready_email", clinicId: "c1" });
    const a = (f as { build: (c: { id: string }) => OwnerAlert }).build({ id: "c1" });
    expect(a.key).toBe("change_notice_failed:req-1");
    expect(a.what[0]).toMatch(/6 attempt/);
  });
});

describe("review #12: the paused and change notices wait for DENTVID_WEB_NOTICES=1 (deploy order)", () => {
  it("off (unset or anything but 1): nothing is sent, nothing queued, no owner alert, for both kinds", async () => {
    for (const v of [undefined, "0", "true"]) {
      if (v === undefined) delete process.env.DENTVID_WEB_NOTICES;
      else process.env.DENTVID_WEB_NOTICES = v;
      const f = reply(200, { sent: true });
      expect(await notifyChangeChecked("c1", "req-1", f as never)).toEqual({ sent: false, retry: false, reason: "web notices off" });
      const { notifyPausedChecked, noticeLost } = await import("./notify.js");
      const paused = await notifyPausedChecked("c1", "lapsed", f as never);
      expect(paused).toEqual({ sent: false, retry: false, reason: "web notices off" });
      expect(noticeLost(paused)).toBe(false);
      expect(f).not.toHaveBeenCalled();
      const r = await sendChangeNotice(job, deps());
      expect(r.sent).toBe(false);
    }
    expect(queued).toEqual([]);
    expect(alertsSent).toEqual([]);
  });

  it("on: sent", async () => {
    process.env.DENTVID_WEB_NOTICES = "1";
    const f = reply(200, { sent: true });
    expect((await notifyChangeChecked("c1", "req-1", f as never)).sent).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
  });
});
