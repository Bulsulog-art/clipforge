import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  _resetLocalOnce,
  alerts,
  alertsEnabled,
  alertSubject,
  ALERT_LOG_KEY,
  cleanError,
  countSpike,
  deliverAlert,
  digestHasNews,
  MemoryOpsStore,
  mrrDelta,
  renderAlert,
  refusalKind,
  renderDigest,
  resendSender,
  type DigestData,
  type Mail,
  type OwnerAlert,
} from "./ops-alert.js";
import { probeAnthropic, probeElevenLabs } from "./provider-health.js";

const CLINIC = { id: "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d", name: "Gülüş Dental", country: "TR", tier: "practice", email: "dr@gulus.example" };
const NOW = new Date("2026-11-09T07:00:00Z");

let store: MemoryOpsStore;
let sent: Mail[];
const send = async (m: Mail) => (sent.push(m), true);
const deps = (env: Record<string, string> = {}, now = NOW) => ({ store, send, env, now: () => now });

beforeEach(() => {
  store = new MemoryOpsStore();
  sent = [];
  _resetLocalOnce();
});

/** One of each alert, as raised by the system. */
export const SAMPLES: Record<string, OwnerAlert> = {
  weekFailed: alerts.weekFailed({ clinic: CLINIC, week: "2026-11-09", attempts: 4, error: "render timed out after 900s", permanent: false }),
  thinWeek: alerts.thinWeek({ clinic: CLINIC, week: "2026-11-09", usable: 2, wanted: 5, reasons: ["429 Rate limit reached", "mentions a guarantee"] }),
  providerDown: alerts.providerDown({ provider: "OpenAI", reason: "HTTP 429 insufficient_quota", when: "preflight", clinic: CLINIC, week: "2026-11-09" }),
  providerDownDaily: alerts.providerDown({ provider: "ElevenLabs", reason: "character quota used up (100000 of 100000)", when: "daily", fallback: true }),
  dispatchMissing: alerts.dispatchMissing({ week: "2026-11-09", activeClinics: 12, jobs: 0, missing: 12, requeued: 12, reason: "the dispatch never ran" }),
  firstWeekLate: alerts.firstWeekLate({ clinic: CLINIC, paidAt: "2026-11-09T05:00:00.000Z", minutes: 125, requeued: true, jobState: "active" }),
  webhookSignatures: alerts.webhookSignatures({ count: 5, threshold: 5 }),
  webhookError: alerts.webhookError({ event: "subscription.active", error: "update dentvid_clinics: connection refused", clinic: CLINIC }),
  paymentFailed: alerts.customerAtRisk({ clinic: CLINIC, event: "payment.failed", from: "active", to: "active" }),
  onHold: alerts.customerAtRisk({ clinic: CLINIC, event: "subscription.on_hold", from: "active", to: "paused" }),
  cancelled: alerts.customerAtRisk({ clinic: CLINIC, event: "subscription.cancelled", from: "active", to: "cancelled" }),
  cancelledConfirmed: alerts.customerAtRisk({ clinic: CLINIC, event: "subscription.cancelled", from: "active", to: "active until 2026-12-10, then cancelled", cancellationConfirmed: true }),
  emailFailures: alerts.emailFailures({ count: 3, threshold: 3, lastError: "403 domain not verified" }),
  renderSpike: alerts.errorSpike({ kind: "render", count: 5, threshold: 5, sample: "render crashed: Chromium OOM" }),
  serverSpike: alerts.errorSpike({ kind: "5xx", count: 10, threshold: 10, sample: "/api/dentvideo/week" }),
  newPaying: alerts.newPayingClinic({ clinic: CLINIC, interval: "month", returning: false }),
  monitorDown: alerts.monitorDown({
    incident: "signup:2026-11-09T06:45",
    reminder: false,
    checks: [{ label: "Sign-up", since: "2026-11-09T06:45:00.000Z", fails: 2, error: "no session cookie (dv-auth) on the sign-up response", hint: "Try signing up on /start yourself." }],
  }),
  monitorRecovered: alerts.monitorRecovered({ incident: "signup:2026-11-09T06:45", checks: [{ label: "Sign-up", since: "2026-11-09T06:45:00.000Z", minutes: 30 }] }),
  signupBroken: alerts.signupBroken({ step: "server_sign_in", error: "Invalid login credentials" }),
  enqueueFailed: alerts.enqueueFailed({ where: "payment", job: "week", error: "connect ECONNREFUSED", clinic: CLINIC }),
  welcomeNotSent: alerts.welcomeNotSent({ clinic: CLINIC, result: "failed" }),
  recordingFailed: alerts.recordingFailed({ clinic: CLINIC, attempts: 2, error: "OpenAI 500", jobId: "rec:x" }),
  cronFailed: alerts.cronFailed({ job: "watchdog-monday", error: "fetch failed", attempts: 3 }),
  videoDeclinedWrong: alerts.videoDeclined({ clinic: CLINIC, itemId: "item-1", title: "Whitening and enamel", reason: "wrong", note: "The enamel claim is not right." }),
  videoDeclinedNotUs: alerts.videoDeclined({ clinic: CLINIC, itemId: "item-2", title: "Same-day implants", reason: "notUs", note: "We refer implants out." }),
  videoDeclinedBare: alerts.videoDeclined({ clinic: CLINIC, itemId: "item-3", title: null }),
};

describe("every alert says what happened, which clinic, what was done, what to do", () => {
  it.each(Object.entries(SAMPLES))("%s", (_name, a) => {
    const m = renderAlert(a);
    expect(m.subject).toMatch(/^\[DentVideo\] (ACİL|DİKKAT|GÜZEL HABER): .+ \/ (URGENT|HEADS-UP|GOOD NEWS): /);
    expect(m.subject.length).toBeLessThanOrEqual(180);
    expect(m.text).toMatch(/What happened/);
    expect(m.text).toMatch(/What the system already did/);
    expect(m.text).toMatch(/What you should do/);
    if (a.clinic) {
      expect(m.subject).toContain("Gülüş Dental");
      expect(m.text).toContain(CLINIC.id);
      expect(m.html).toContain(CLINIC.id);
    }
    expect(m.html).toContain('name="viewport"');
    expect(m.html).not.toMatch(/<script/i);
  });

  it("escapes clinic-provided text in HTML", () => {
    const m = renderAlert(alerts.newPayingClinic({ clinic: { id: "x", name: "<img src=x onerror=alert(1)>" }, returning: false }));
    expect(m.html).not.toContain("<img src=x");
    expect(m.html).toContain("&lt;img");
  });

  it("a payment problem suggests writing to the clinic; good news suggests saying hello", () => {
    expect(renderAlert(SAMPLES.paymentFailed).text).toMatch(/friendly note to dr@gulus\.example.*card may have expired/);
    expect(renderAlert(SAMPLES.cancelled).text).toMatch(/Ask dr@gulus\.example why/);
    expect(renderAlert(SAMPLES.newPaying).text).toMatch(/Say hello — dr@gulus\.example/);
    expect(renderAlert(SAMPLES.newPaying).text).toMatch(/practice \(monthly\) from TR/);
  });

  it("errors are cleaned: one line, no keys or bearer tokens, short", () => {
    const e = new Error("401 Incorrect API key provided: sk_live_ABCDEFGHIJKLMNOP\nBearer abc.def.ghi\n" + "x".repeat(400));
    const c = cleanError(e);
    expect(c).not.toMatch(/ABCDEFGHIJKLMNOP|abc\.def\.ghi|\n/);
    expect(c.length).toBeLessThanOrEqual(240);
  });
});

describe("a customer at risk: what the clinic was told by email", () => {
  const NONE = "No email was sent to the clinic by DentVideo (Dodo sends its own payment notices).";
  const CARD = "The clinic was emailed what happened and how to update its card (in its language, once per incident); the app shows “update your payment” instead of the plan picker.";
  const CONFIRMED = "The clinic was emailed a confirmation of the end date and how long its library stays (in its language, once).";
  const at = (event: string, to: string, emailed: { clinicEmailed?: boolean; cancellationConfirmed?: boolean } = {}) =>
    alerts.customerAtRisk({ clinic: CLINIC, event, from: "active", to, ...emailed });

  it("a confirmed cancellation says the clinic has its end date and library date in writing, never that no email was sent", () => {
    const a = SAMPLES.cancelledConfirmed;
    expect(a.done[1]).toBe(CONFIRMED);
    const m = renderAlert(a);
    expect(m.text).toContain(CONFIRMED);
    expect(m.text).not.toMatch(/No email was sent|update its card|payment notices/);
  });

  it("the confirmation changes only that line: same key, title, severity and question as the unconfirmed cancellation", () => {
    const plain = at("subscription.cancelled", "active until 2026-12-10, then cancelled");
    const confirmed = SAMPLES.cancelledConfirmed;
    expect(confirmed.key).toBe(`at_risk:${CLINIC.id}:subscription.cancelled`);
    expect(confirmed).toEqual({ ...plain, done: [plain.done[0], CONFIRMED] });
    expect(plain.done[1]).toBe(NONE);
    expect(SAMPLES.cancelled.done[1]).toBe(NONE);
  });

  it("the payment-problem wording is unchanged, and a cancellation confirmation never shows on a payment problem", () => {
    for (const [event, to] of [["payment.failed", "active"], ["subscription.on_hold", "paused"], ["subscription.past_due", "active"]] as const) {
      expect(at(event, to).done[1], event).toBe(NONE);
      expect(at(event, to, { clinicEmailed: true }).done[1], event).toBe(CARD);
      expect(at(event, to, { cancellationConfirmed: true }).done[1], event).toBe(NONE);
      expect(at(event, to, { clinicEmailed: true, cancellationConfirmed: true }).done[1], event).toBe(CARD);
      expect(at(event, to, { cancellationConfirmed: true }).key, event).toBe(`at_risk:${CLINIC.id}:${event}`);
    }
    expect(SAMPLES.onHold.titleEn).toBe("Customer payment failed");
  });
});

describe("a dentist declined a video", () => {
  it("one alert per video, urgent only when something is wrong or unclear", () => {
    expect(SAMPLES.videoDeclinedWrong).toMatchObject({ key: "declined:item-1", severity: "urgent" });
    expect(SAMPLES.videoDeclinedNotUs).toMatchObject({ key: "declined:item-2", severity: "warning" });
    expect(SAMPLES.videoDeclinedBare).toMatchObject({ key: "declined:item-3", severity: "warning" });
    for (const reason of ["look", "other"] as const) expect(alerts.videoDeclined({ clinic: CLINIC, itemId: "x", title: "t", reason }).severity).toBe("warning");
  });

  it("says what happened, which clinic with its admin link, what the system did and what to do", () => {
    const m = renderAlert(SAMPLES.videoDeclinedWrong);
    expect(m.subject).toBe("[DentVideo] ACİL: Diş hekimi bir videoda hata olduğunu söylüyor / URGENT: A dentist says a video is wrong or unclear — Gülüş Dental");
    expect(m.text).toContain("The dentist declined “Whitening and enamel” in the app, with the reason “Something is wrong or unclear”.");
    expect(m.text).toContain("Their words: “The enamel claim is not right.”");
    expect(m.text).toContain(`Admin: https://dentvideo.com/admin/clinic/${CLINIC.id}`);
    expect(m.html).toContain(`https://dentvideo.com/admin/clinic/${CLINIC.id}`);
    expect(m.text).toMatch(/Next Monday's planning reads it/);
    expect(m.text).toMatch(/No email went to the clinic/);
    expect(m.text).toMatch(/Reply to the dentist in their language \(dr@gulus\.example\)/);
    expect(m.text).toMatch(/triage it into docs\/KNOWN_MISTAKES\.md/);
    // Only a [wrong] decline asks for a known-mistakes triage; only [notUs] mentions resting the service.
    expect(renderAlert(SAMPLES.videoDeclinedNotUs).text).not.toMatch(/KNOWN_MISTAKES/);
    expect(renderAlert(SAMPLES.videoDeclinedNotUs).text).toMatch(/rest that service for a while/);
    expect(renderAlert(SAMPLES.videoDeclinedWrong).text).not.toMatch(/rest that service/);
    const bare = renderAlert(SAMPLES.videoDeclinedBare).text;
    expect(bare).toContain("The dentist declined “(untitled video)” in the app, without choosing a reason.");
    expect(bare).toContain("They wrote no note.");
    expect(bare).toContain("Reason: none chosen");
  });

  it("the dentist's words are escaped in HTML, kept to one line in the text, and never reach the subject", () => {
    const a = alerts.videoDeclined({ clinic: CLINIC, itemId: "i", title: "T", reason: "other", note: "<script>alert(1)</script>\nSecond line " + "x".repeat(600) });
    const m = renderAlert(a);
    expect(m.html).not.toMatch(/<script/i);
    expect(m.html).toContain("&lt;script&gt;");
    expect(m.subject).not.toContain("script");
    const line = m.text.split("\n").find((l) => l.startsWith("- Their words:"))!;
    expect(line).toContain("Second line");
    expect(line.length).toBeLessThan(440);
  });

  it("declines have their own hourly budget: a week of declines never mutes an urgent alert", async () => {
    const decline = (i: number) => alerts.videoDeclined({ clinic: CLINIC, itemId: `burst-${i}`, title: `Video ${i}`, reason: i % 2 ? "notUs" : "look" });
    const results = [];
    for (let i = 0; i < 9; i++) results.push(await deliverAlert(deps(), decline(i)));
    // Six declines are emailed, the seventh brings one note, the rest go to the digest only.
    expect(results).toEqual(["sent", "sent", "sent", "sent", "sent", "sent", "muted", "muted", "muted"]);
    expect(sent).toHaveLength(7);
    expect(sent[6].subject).toMatch(/Many videos declined this hour, the rest are in the digest/);
    expect(sent[6].subject).not.toMatch(/Too many alerts/);
    expect(sent[6].text).toMatch(/Other alerts are not affected/);
    expect(sent[6].text).toMatch(/Open \/dentvideo\/admin to read the declines/);
    // Every decline is in the digest's log, the muted ones too.
    const logged = (await store.list(ALERT_LOG_KEY("2026-11-09"))).map((e) => JSON.parse(e).key);
    for (let i = 0; i < 9; i++) expect(logged).toContain(`declined:burst-${i}`);
    // The shared budget is untouched: an urgent alert for another clinic still goes out.
    expect(await deliverAlert(deps(), SAMPLES.weekFailed)).toBe("sent");
    expect(sent.at(-1)!.subject).toBe(alertSubject(SAMPLES.weekFailed));
    // An urgent [wrong] decline over the budget is muted too, but never with the shared "too many alerts" note.
    expect(await deliverAlert(deps(), SAMPLES.videoDeclinedWrong)).toBe("muted");
    expect(sent.filter((m) => /Too many alerts/.test(m.subject))).toEqual([]);
  });

  it("a full shared budget does not stop a decline, and the declines budget follows its env setting", async () => {
    const env = { DENTVID_ALERT_MAX_PER_HOUR: "2", DENTVID_ALERT_DECLINES_PER_HOUR: "1" };
    for (let i = 0; i < 4; i++) await deliverAlert(deps(env), { ...SAMPLES.renderSpike, key: `ops-${i}` });
    expect(sent.map((m) => m.subject).filter((s) => /Too many alerts/.test(s))).toHaveLength(1);
    expect(await deliverAlert(deps(env), SAMPLES.videoDeclinedWrong)).toBe("sent");
    expect(await deliverAlert(deps(env), SAMPLES.videoDeclinedNotUs)).toBe("muted");
    // Next hour the declines budget starts again, and the muted decline can be raised again.
    expect(await deliverAlert(deps(env, new Date("2026-11-09T08:02:00Z")), SAMPLES.videoDeclinedNotUs)).toBe("sent");
  });

  it("is delivered once per video per day", async () => {
    for (let i = 0; i < 3; i++) await deliverAlert(deps(), SAMPLES.videoDeclinedWrong);
    await deliverAlert(deps(), SAMPLES.videoDeclinedNotUs);
    expect(sent.map((m) => m.subject)).toEqual([alertSubject(SAMPLES.videoDeclinedWrong), alertSubject(SAMPLES.videoDeclinedNotUs)]);
  });
});

describe("delivery: one email per incident per day, never a storm", () => {
  it("de-duplicates by incident key per UTC day", async () => {
    for (let i = 0; i < 5; i++) await deliverAlert(deps(), SAMPLES.weekFailed);
    expect(sent).toHaveLength(1);
    // Another clinic's week is another incident.
    await deliverAlert(deps(), alerts.weekFailed({ clinic: { id: "other" }, week: "2026-11-09", attempts: 4, error: "x", permanent: false }));
    expect(sent).toHaveLength(2);
    // The next day the same incident may be reported again.
    expect(await deliverAlert(deps({}, new Date("2026-11-10T07:00:00Z")), SAMPLES.weekFailed)).toBe("sent");
    expect(sent).toHaveLength(3);
  });

  it("caps alerts per hour: past the cap one 'muted' note, then silence until the next hour", async () => {
    const results = [];
    for (let i = 0; i < 20; i++) results.push(await deliverAlert(deps({ DENTVID_ALERT_MAX_PER_HOUR: "3" }), { ...SAMPLES.renderSpike, key: `k${i}` }));
    expect(results.filter((r) => r === "sent")).toHaveLength(3);
    expect(results.filter((r) => r === "muted")).toHaveLength(17);
    expect(sent).toHaveLength(4);
    expect(sent[3].subject).toMatch(/Too many alerts/);
    // Next hour: back to normal.
    expect(await deliverAlert(deps({ DENTVID_ALERT_MAX_PER_HOUR: "3" }, new Date("2026-11-09T08:01:00Z")), { ...SAMPLES.renderSpike, key: "later" })).toBe("sent");
  });

  it("kill switch DENTVID_OWNER_ALERTS=off: nothing sent", async () => {
    for (const v of ["off", "OFF", "0", "false"]) {
      expect(alertsEnabled({ DENTVID_OWNER_ALERTS: v })).toBe(false);
      expect(await deliverAlert(deps({ DENTVID_OWNER_ALERTS: v }), SAMPLES.newPaying)).toBe("disabled");
    }
    expect(alertsEnabled({})).toBe(true);
    expect(sent).toEqual([]);
  });

  it("Redis down: still at most one email per key (in-process gate), never throws", async () => {
    store.down = true;
    for (let i = 0; i < 5; i++) await deliverAlert(deps(), SAMPLES.emailFailures);
    expect(sent).toHaveLength(1);
  });

  it("an alert whose email failed is not swallowed for the day: the next raise sends it", async () => {
    let up = false;
    const flaky = Object.assign(async (m: { subject: string; text: string; html: string }) => (up ? (sent.push(m), true) : false), { configured: true });
    expect(await deliverAlert({ store, send: flaky, now: () => NOW }, SAMPLES.weekFailed)).toBe("failed");
    up = true;
    expect(await deliverAlert({ store, send: flaky, now: () => NOW }, SAMPLES.weekFailed)).toBe("sent");
    expect(await deliverAlert({ store, send: flaky, now: () => NOW }, SAMPLES.weekFailed)).toBe("deduped");
    expect(sent).toHaveLength(1);
    // Logged once for the digest, not once per attempt.
    expect((await store.list(ALERT_LOG_KEY("2026-11-09"))).length).toBe(1);
  });

  it("an incident muted by the hourly cap is delivered when raised again next hour", async () => {
    const env = { DENTVID_ALERT_MAX_PER_HOUR: "1" };
    await deliverAlert(deps(env), { ...SAMPLES.renderSpike, key: "first" });
    expect(await deliverAlert(deps(env), SAMPLES.weekFailed)).toBe("muted");
    expect(await deliverAlert(deps(env, new Date("2026-11-09T08:05:00Z")), SAMPLES.weekFailed)).toBe("sent");
  });

  it("no transport configured: the key is kept (no point retrying every raise)", async () => {
    const none = Object.assign(async () => false, { configured: false });
    expect(await deliverAlert({ store, send: none, now: () => NOW }, SAMPLES.onHold)).toBe("failed");
    expect(await deliverAlert({ store, send: none, now: () => NOW }, SAMPLES.onHold)).toBe("deduped");
  });

  it("a failing transport reports 'failed' and never throws", async () => {
    const r = await deliverAlert({ store, send: async () => { throw new Error("boom"); }, now: () => NOW }, SAMPLES.onHold);
    expect(r).toBe("failed");
  });

  it("logs every alert raised (even de-duplicated ones are logged once) for the digest", async () => {
    await deliverAlert(deps(), SAMPLES.newPaying);
    await deliverAlert(deps(), SAMPLES.newPaying);
    await deliverAlert(deps(), SAMPLES.onHold);
    const log = (await store.list(ALERT_LOG_KEY("2026-11-09"))).map((l) => JSON.parse(l));
    expect(log.map((l) => l.title)).toEqual(["New paying clinic", "Customer payment failed"]);
  });
});

describe("spike counting", () => {
  it("trips exactly once when the hourly count reaches the threshold", async () => {
    const trips = [];
    for (let i = 0; i < 12; i++) trips.push((await countSpike(store, "5xx", 10, NOW)).tripped);
    expect(trips.filter(Boolean)).toHaveLength(1);
    expect(trips.indexOf(true)).toBe(9);
    // A new hour starts a new count.
    expect((await countSpike(store, "5xx", 1, new Date("2026-11-09T08:00:00Z"))).tripped).toBe(true);
  });
  it("no store → never trips", async () => {
    expect(await countSpike(null, "x", 1)).toEqual({ count: 0, tripped: false });
  });
});

describe("resend transport", () => {
  it("posts html + text to OWNER_ALERT_EMAIL only", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    const s = resendSender({ OWNER_ALERT_EMAIL: "owner@example.com", RESEND_API_KEY: "re_test" }, f as unknown as typeof fetch);
    expect(s.configured).toBe(true);
    expect(await s(renderAlert(SAMPLES.newPaying))).toBe(true);
    const body = JSON.parse(((f.mock.calls[0] as unknown[])[1] as RequestInit).body as string);
    expect(body.to).toEqual(["owner@example.com"]);
    expect(body.html).toContain("<!doctype html>");
    expect(body.text).toContain("What happened");
  });
  it("without a recipient or key: false, no request", async () => {
    const f = vi.fn();
    expect(await resendSender({ RESEND_API_KEY: "re_x" }, f as unknown as typeof fetch)(renderAlert(SAMPLES.newPaying))).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
});

export const DIGEST: DigestData = {
  period: "Sun 8 Nov 08:30 → Mon 9 Nov 08:30 (Istanbul)",
  signups: 4,
  newPaying: [
    { name: "Gülüş Dental", tier: "practice", country: "TR" },
    { name: "Zahnarztpraxis Weber", tier: "starter", country: "DE" },
  ],
  mrrUsd: 1286,
  mrrPrevUsd: 1188,
  paying: 21,
  churned: [{ name: "Clínica Sol", to: "paused" }],
  weeksDelivered: 19,
  weeksFailed: 1,
  videosReady: 91,
  emailsSent: 37,
  emailsFailed: 0,
  alerts: [
    { at: "2026-11-09T07:00:00.000Z", severity: "urgent", title: "A paying clinic's week failed", clinic: "Clínica Sol" },
    { at: "2026-11-08T14:12:00.000Z", severity: "good", title: "New paying clinic", clinic: "Gülüş Dental" },
  ],
};

describe("daily digest", () => {
  it("has every number, the new clinics, the MRR delta and the alerts", () => {
    const m = renderDigest(DIGEST);
    expect(m.subject).toBe("[DentVideo] Günlük özet / Daily digest — 2 yeni müşteri / new paying, MRR $1286 (+$98)");
    for (const s of ["New sign-ups: 4", "New paying: 2", "MRR: $1286 (+$98)", "Paying clinics: 21", "Weeks delivered: 19 (91 videos)", "Weeks failed: 1", "Emails sent: 37", "Alerts raised: 2"]) {
      expect(m.text).toContain(s);
    }
    expect(m.text).toContain("Gülüş Dental — practice, TR");
    expect(m.text).toContain("Clínica Sol → paused");
    expect(m.text).toContain("07:00 UTC A paying clinic's week failed — Clínica Sol");
  });
  it("is only sent when something happened", () => {
    const quiet: DigestData = { ...DIGEST, signups: 0, newPaying: [], churned: [], mrrPrevUsd: 1286, weeksDelivered: 0, weeksFailed: 0, videosReady: 0, emailsSent: 0, alerts: [] };
    expect(digestHasNews(quiet)).toBe(false);
    expect(digestHasNews({ ...quiet, signups: 1 })).toBe(true);
    expect(digestHasNews({ ...quiet, mrrPrevUsd: 1300 })).toBe(true);
  });
  it("MRR delta: unknown on the first digest, signed otherwise", () => {
    expect(mrrDelta({ ...DIGEST, mrrPrevUsd: null })).toBe("—");
    expect(mrrDelta({ ...DIGEST, mrrUsd: 100, mrrPrevUsd: 149 })).toBe("−$49");
    expect(mrrDelta({ ...DIGEST, mrrUsd: 100, mrrPrevUsd: 100 })).toBe("±$0");
  });
});

/**
 * The provider alert names the kind of refusal (2026-12-02): a rejected key was titled "balance or
 * quota", which sends the owner to top up an account whose key is the problem. The reasons below
 * are the ones the free checks and the refused calls really produce (provider-health.ts, retry.ts).
 */
describe("providerDown: a rejected key is not a used-up balance", () => {
  const anthropic = (status: number, error: Record<string, string>) =>
    probeAnthropic({ ANTHROPIC_API_KEY: "k" }, (async () => new Response(JSON.stringify({ type: "error", error }), { status })) as unknown as typeof fetch);
  const eleven = (status: number, body: unknown = {}) =>
    probeElevenLabs({ ELEVENLABS_API_KEY: "k" }, (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch);
  const reasonOf = async (p: Promise<{ state: string; reason?: string }>) => {
    const r = await p;
    expect(r.state).toBe("refused");
    return (r as { reason: string }).reason;
  };
  const down = (provider: "Anthropic" | "ElevenLabs", reason: string) => alerts.providerDown({ provider, reason, when: "preflight", clinic: CLINIC, week: "2026-12-07" });

  it("401 / 403 from Anthropic's free check: 'API key rejected', and the fix is a new key, not a top-up", async () => {
    for (const [status, error] of [
      [401, { type: "authentication_error", message: "invalid x-api-key" }],
      [403, { type: "permission_error", message: "Your API key does not have permission to use the specified resource." }],
    ] as const) {
      const reason = await reasonOf(anthropic(status, error));
      expect(refusalKind(reason), reason).toBe("auth");
      const a = down("Anthropic", reason);
      expect(a.titleEn).toBe("Anthropic is refusing: API key rejected");
      expect(a.titleTr).toBe("Anthropic API anahtarını reddediyor");
      expect(renderAlert(a).subject).not.toMatch(/balance|quota|bakiye|kota/i);
      expect(a.todo[0]).toMatch(/new key/);
      expect(a.todo[0]).toContain("ANTHROPIC_API_KEY");
      expect(a.todo[0]).toMatch(/Topping up does not fix this/);
      expect(a.facts).toContainEqual(["Reason", reason]);
    }
  });

  it("credit and billing refusals keep 'balance or quota' (and the key the alert always had)", async () => {
    const credit = await reasonOf(anthropic(400, { type: "invalid_request_error", message: "Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits." }));
    for (const reason of [credit, "HTTP 402 billing_error", "HTTP 429 insufficient_quota", "refused on a recent call: 429 You exceeded your current quota", "refused on a recent call: 400 credit balance is too low"]) {
      expect(refusalKind(reason), reason).toBe("quota");
      const a = down("Anthropic", reason);
      expect(a.titleEn).toBe("Anthropic is refusing: balance or quota");
      expect(a.key).toBe("provider_down:anthropic");
      expect(a.todo[0]).toMatch(/^Top up/);
    }
  });

  it("a refusal remembered from a real call is read the same way", () => {
    expect(refusalKind("refused on a recent call: 401 {\"type\":\"error\",\"error\":{\"type\":\"authentication_error\",\"message\":\"invalid x-api-key\"}}")).toBe("auth");
    // dental/elevenlabs.ts and remotion/voiceover.ts wording. ElevenLabs answers a used-up quota with a 401 too.
    expect(refusalKind('refused on a recent call: narration failed on ElevenLabs after 2 tries: elevenlabs tts failed (401): {"detail":{"status":"invalid_api_key","message":"Invalid API key"}}')).toBe("auth");
    expect(refusalKind('refused on a recent call: narration failed on ElevenLabs after 2 tries: elevenlabs tts failed (401): {"detail":{"status":"quota_exceeded","message":"This request exceeds your quota of 129774."}}')).toBe("quota");
  });

  it("ElevenLabs: a bad key, a used-up quota and a missing key are three different alerts", async () => {
    const bad = await reasonOf(eleven(401));
    const used = await reasonOf(eleven(200, { character_count: 129_774, character_limit: 129_774 }));
    const missing = await reasonOf(probeElevenLabs({}, (async () => new Response("{}")) as unknown as typeof fetch));
    expect([bad, used, missing].map(refusalKind)).toEqual(["auth", "quota", "missing"]);
    const [a, q, m] = [bad, used, missing].map((r) => down("ElevenLabs", r));
    expect(a.titleEn).toBe("ElevenLabs is refusing: API key rejected");
    expect(a.todo[0]).toContain("ELEVENLABS_API_KEY");
    expect(q.titleEn).toBe("ElevenLabs is refusing: balance or quota");
    expect(m.titleEn).toBe("ElevenLabs: API key not set");
    expect(m.todo[0]).toMatch(/^Set ELEVENLABS_API_KEY on the worker/);
    // One email per provider, kind and day: a bad key does not hide an empty balance the same day.
    expect(new Set([a.key, q.key, m.key]).size).toBe(3);
  });

  it("a reason that names neither says only that the provider refuses", () => {
    const a = down("Anthropic", "HTTP 418 teapot");
    expect(refusalKind("HTTP 418 teapot")).toBe("other");
    expect(a.titleEn).toBe("Anthropic is refusing requests");
    expect(a.todo[0]).toMatch(/billing, quota, API key/);
  });

  it("the daily check's alert carries the same title", async () => {
    const reason = await reasonOf(anthropic(401, { type: "authentication_error", message: "invalid x-api-key" }));
    expect(alerts.providerDown({ provider: "Anthropic", reason, when: "daily" }).titleEn).toBe("Anthropic is refusing: API key rejected");
  });
});
