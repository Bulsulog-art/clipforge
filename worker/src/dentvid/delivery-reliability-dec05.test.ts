import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkWeekDelivery, COVERAGE_KEY, supabaseDeliveryDb, weeklyCoverage, type DeliveryDb, type DeliveryQueue, type PayingClinic } from "./delivery.js";
import { lateNoticeKey, type ClinicNotifier } from "./watchdog.js";
import { MemoryOpsStore, renderAlert, type OwnerAlert } from "./ops-alert.js";
import { PROVIDER_DOWN_KEY, PROVIDER_RECHECK_MS, preflight } from "./provider-health.js";
import { MemoryParkStore, resumeParked, type ResumeQueue } from "./park.js";
import { alertRefusal, guardConfig, MemoryGuardStore, SpendGuard } from "./spend-guard.js";
import { configureOps, flushMissedAlerts, MISSED_ALERTS_KEY, ownerAlert } from "./ops.js";
import { alerts } from "./ops-alert.js";
import { delayNoticeJobId, queueDelayNoticeRetry, readyMailJobId } from "./notify.js";
import { failureAlert } from "./job-failures.js";
import { ensureSchedulers, schedulerPlan, type SchedulerQueue } from "./schedulers.js";
import { everyHour } from "./heartbeat.js";

/**
 * Delivery gaps closed on 2026-12-05 (docs/RELIABILITY.md §3, rows 27-40). Each block names what
 * happened before and proves what happens now. Everything external is a fake; no paid call.
 */

/* ------------------------------------------------------------ B1 */

describe("B1: a week of rejected rows is not 'made'", () => {
  const WEEK = "2026-11-16";
  const MON_0541 = new Date("2026-11-16T05:41:00Z");

  /** dentvid_items as Liman holds it, with the filters supabaseWatchDb.weekMade actually sends applied. */
  function itemsDb(rows: { clinic_id: string; kind: string; week_of: string; status: string }[]) {
    const from = () => {
      const filters: ((r: Record<string, unknown>) => boolean)[] = [];
      const q: Record<string, unknown> = {};
      q.select = () => q;
      q.eq = (c: string, v: unknown) => (filters.push((r) => r[c] === v), q);
      q.in = (c: string, vs: unknown[]) => (filters.push((r) => vs.includes(r[c])), q);
      q.then = (res: (v: unknown) => void) => res({ data: rows.filter((r) => filters.every((f) => f(r))), error: null });
      return q;
    };
    return { from } as never;
  }

  it("five rejected rows: the watchdog sees the week as late, re-queues it once and emails the clinic", async () => {
    // Before: weekMade counted any row, so this week was "delivered" and nobody re-made it.
    const rows = ["a", "b", "c", "d", "e"].map(() => ({ clinic_id: "ist", kind: "generated", week_of: WEEK, status: "rejected" }));
    const weekMade = supabaseDeliveryDb(itemsDb(rows)).weekMade;
    const added: string[] = [];
    const queue: DeliveryQueue = { getJob: async () => null, add: async (_n, _d, o) => (added.push(o.jobId as string), {}) };
    const told: string[] = [];
    const notifyClinic: ClinicNotifier = async (c, w, k) => (told.push(`${c}:${w}:${k}`), { sent: true, retry: false, reason: "sent" });
    const db: DeliveryDb = {
      payingClinics: async () => [{ id: "ist", tz: "Europe/Istanbul" }],
      activations: async () => [],
      weekMade,
      lastDelivered: async () => new Map(),
      clinic: async (id) => ({ id, name: `Clinic ${id}` }),
    };
    const store = new MemoryOpsStore();
    const alert = vi.fn(async () => "sent" as const);
    const r = await checkWeekDelivery({ db, queue, store, alert, notifyClinic, now: MON_0541 });
    expect(r.late).toEqual([expect.objectContaining({ clinicId: "ist", week: WEEK, requeued: true, notified: true })]);
    expect(added).toEqual([`week:ist:${WEEK}`]);
    expect(told).toEqual([`ist:${WEEK}:late`]);
    expect(alert).toHaveBeenCalled();
    // A usable row does count.
    const ok = supabaseDeliveryDb(itemsDb([...rows, { clinic_id: "ist", kind: "generated", week_of: WEEK, status: "flagged" }])).weekMade;
    expect(await ok(["ist"], WEEK)).toEqual(new Set(["ist"]));
  });
});

/* ------------------------------------------------------------ R2 */

describe("R2: a remembered refusal does not hold every week for 6 hours", () => {
  const env = { LLM_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "test-not-a-key", ELEVENLABS_API_KEY: "test-not-a-key" };
  const okFetch = vi.fn(async () => new Response(JSON.stringify({ data: [], subscription: { character_count: 0, character_limit: 100000 } }), { status: 200 }));
  const T0 = new Date("2026-12-05T10:00:00Z");

  beforeEach(() => okFetch.mockClear());

  it("younger than 15 minutes: trusted, no probe", async () => {
    const store = new MemoryOpsStore();
    await store.set(PROVIDER_DOWN_KEY("Anthropic"), JSON.stringify({ at: T0.toISOString(), reason: "credit balance is too low" }), 3600);
    const r = await preflight(store, env, okFetch as never, () => new Date(T0.getTime() + PROVIDER_RECHECK_MS - 1000));
    expect(r).toMatchObject({ ok: false, provider: "Anthropic" });
    expect(okFetch).not.toHaveBeenCalled();
  });

  it("older than 15 minutes: probed again, and a passing probe clears the key", async () => {
    // Before: the key was trusted until its 6-hour TTL ran out, even after the owner topped up.
    const store = new MemoryOpsStore();
    await store.set(PROVIDER_DOWN_KEY("Anthropic"), JSON.stringify({ at: T0.toISOString(), reason: "credit balance is too low" }), 3600);
    const r = await preflight(store, env, okFetch as never, () => new Date(T0.getTime() + PROVIDER_RECHECK_MS + 1000));
    expect(r).toEqual({ ok: true });
    expect(okFetch).toHaveBeenCalled();
    expect(await store.get(PROVIDER_DOWN_KEY("Anthropic"))).toBeNull();
  });

  it("older, and the probe cannot answer: still refused (never 'could not check' read as 'fine')", async () => {
    const store = new MemoryOpsStore();
    await store.set(PROVIDER_DOWN_KEY("Anthropic"), "plain text from before the JSON format", 3600);
    const down = vi.fn(async () => {
      throw new Error("ECONNRESET");
    });
    const r = await preflight(store, env, down as never, () => T0);
    expect(r).toMatchObject({ ok: false, provider: "Anthropic" });
    expect(await store.get(PROVIDER_DOWN_KEY("Anthropic"))).not.toBeNull();
  });

  it("a week parked as provider_down is resumed only once the pre-flight passes", async () => {
    const park = new MemoryParkStore();
    await park.put({ jobId: "week:c1:2026-12-07", name: "week", data: { clinicId: "c1", week: "2026-12-07" }, reason: "provider_down", parkedAt: T0.toISOString() } as never);
    const added: string[] = [];
    const queue: ResumeQueue = { getJob: async () => null, add: async (_n, _d, o) => (added.push(o.jobId as string), {}) };
    const guard = new SpendGuard(new MemoryGuardStore(), () => guardConfig({ LLM_PROVIDER: "openai" }));
    const down = await resumeParked(park, queue, guard, T0, async () => {}, async () => ({ ok: false, provider: "ElevenLabs", reason: "quota" }));
    expect(down).toMatchObject({ resumed: 0, waiting: 1 });
    expect(added).toEqual([]);
    const up = await resumeParked(park, queue, guard, T0, async () => {}, async () => ({ ok: true }));
    expect(up).toMatchObject({ resumed: 1 });
    expect(added).toEqual(["week:c1:2026-12-07"]);
    expect(await park.all()).toEqual([]);
  });
});

/* ------------------------------------------------------------ R3 (spend guard) */

describe("R3: a spend-guard alert whose send fails does not use up the day's claim", () => {
  it("the claim is released on a failed send, so the next refusal today tells the owner", async () => {
    const store = new MemoryGuardStore();
    const guard = new SpendGuard(store, () => guardConfig({ LLM_PROVIDER: "openai" }));
    const args = { op: "practice" as const, clinicId: "c1", reason: "clinic_daily_usd" as const, detail: "d", parked: true };
    expect(await alertRefusal(guard, args, async () => false)).toBe(false);
    const sent: string[] = [];
    expect(await alertRefusal(guard, args, async (s) => (sent.push(s), true))).toBe(true);
    expect(sent).toHaveLength(1);
    // Sent: the claim holds for the day.
    expect(await alertRefusal(guard, args, async (s) => (sent.push(s), true))).toBe(false);
    expect(sent).toHaveLength(1);
  });
});

/* ------------------------------------------------------------ R4 */

describe("R4: a failed 'running late' email is retried by the mail queue", () => {
  it("queued under its own id with a delay and backoff; false without a queue or when the add throws", async () => {
    const adds: { name: string; opts: Record<string, unknown> }[] = [];
    const q = { add: async (name: string, _d: unknown, opts: Record<string, unknown>) => (adds.push({ name, opts }), {}) };
    expect(await queueDelayNoticeRetry({ clinicId: "c1", week: "2026-12-07", kind: "late", queued: true }, q)).toBe(true);
    expect(adds[0].name).toBe("delay-notice");
    expect(adds[0].opts).toMatchObject({ jobId: delayNoticeJobId("c1", "2026-12-07"), delay: expect.any(Number), attempts: expect.any(Number), backoff: expect.anything() });
    expect(await queueDelayNoticeRetry({ clinicId: "c1", week: "2026-12-07", kind: "late", queued: true }, null)).toBe(false);
    expect(await queueDelayNoticeRetry({ clinicId: "c1", week: "2026-12-07", kind: "late", queued: true }, { add: async () => { throw new Error("redis down"); } })).toBe(false);
  });

  it("the delivery watchdog hands a retryable failure to the queue instead of dropping it", async () => {
    const handed: unknown[] = [];
    const db: DeliveryDb = {
      payingClinics: async () => [{ id: "ist", tz: "Europe/Istanbul" }],
      activations: async () => [],
      weekMade: async () => new Set(),
      lastDelivered: async () => new Map(),
      clinic: async (id) => ({ id, name: `Clinic ${id}` }),
    };
    const queue: DeliveryQueue = { getJob: async () => null, add: async () => ({}) };
    const store = new MemoryOpsStore();
    await checkWeekDelivery({
      db,
      queue,
      store,
      alert: async () => "sent",
      notifyClinic: async () => ({ sent: false, retry: true, reason: "HTTP 503" }),
      retryNotice: async (j) => (handed.push(j), true),
      now: new Date("2026-11-16T05:41:00Z"),
    });
    expect(handed).toEqual([{ clinicId: "ist", week: "2026-11-16", kind: "late", queued: true }]);
    // The claim stays: the watchdog does not email again next hour; the queue owns the retry.
    expect(await store.get(lateNoticeKey("ist", "2026-11-16"))).not.toBeNull();
  });

  it("the owner is alerted after the queue's final failure", () => {
    const f = failureAlert("dentvid-mail", { name: "delay-notice", data: { clinicId: "c1", week: "2026-12-07", kind: "late" }, attemptsMade: 6, opts: { attempts: 6 } }, new Error("HTTP 503"));
    expect(f).toMatchObject({ kind: "ready_email", clinicId: "c1" });
    const a = (f as { build: (c: { id: string }) => OwnerAlert }).build({ id: "c1" });
    expect(a.key).toBe("delay_notice_failed:c1:2026-12-07");
    expect(failureAlert("dentvid-mail", { name: "delay-notice", data: { clinicId: "c1" }, attemptsMade: 2, opts: { attempts: 6 } }, new Error("x"))).toBeNull();
  });
});

/* ------------------------------------------------------------ R7 */

describe("R7: an urgent one-time alert muted or failed is in the next hourly summary", () => {
  let store: MemoryOpsStore;
  let sent: { subject: string; text: string }[];
  const thin = () => alerts.thinWeek({ clinic: { id: "c1", name: "Clinic One" }, week: "2026-12-07", usable: 3, wanted: 5, reasons: [] });

  beforeEach(() => {
    store = new MemoryOpsStore();
    sent = [];
  });

  it("a failed send is kept, and the next summary names it; the summary then empties the list", async () => {
    // Before: deliverAlert gave the key back, but a thin week is raised once, so nothing ever came back for it.
    configureOps({ store, send: async () => false, env: {}, now: () => new Date("2026-12-07T10:05:00Z") });
    expect(await ownerAlert(thin())).toBe("failed");
    expect(await store.list(MISSED_ALERTS_KEY)).toHaveLength(1);
    configureOps({ store, send: async (m) => (sent.push(m), true), env: {}, now: () => new Date("2026-12-07T11:00:00Z") });
    expect(await flushMissedAlerts()).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toContain("Clinic One");
    expect(await store.list(MISSED_ALERTS_KEY)).toEqual([]);
    expect(await flushMissedAlerts()).toBe(0);
  });

  it("muted by the hourly cap: kept too; a later raise that went out takes it off the summary", async () => {
    configureOps({ store, send: async (m) => (sent.push(m), true), env: { DENTVID_ALERT_MAX_PER_HOUR: "1" }, now: () => new Date("2026-12-07T10:05:00Z") });
    expect(await ownerAlert(alerts.cronFailed({ job: "digest", error: "x", attempts: 3 }))).toBe("sent");
    expect(await ownerAlert(thin())).toBe("muted");
    expect(await store.list(MISSED_ALERTS_KEY)).toHaveLength(1);
    // The same incident delivered later (another run raised it): nothing left to summarise.
    configureOps({ store, send: async (m) => (sent.push(m), true), env: {}, now: () => new Date("2026-12-07T10:30:00Z") });
    expect(await ownerAlert(thin())).toBe("sent");
    sent.length = 0;
    expect(await flushMissedAlerts()).toBe(0);
    expect(sent).toEqual([]);
  });

  it("a summary that fails itself keeps the list for the next hour; a warning that recurs is not kept", async () => {
    configureOps({ store, send: async () => false, env: {}, now: () => new Date("2026-12-07T10:05:00Z") });
    await ownerAlert(thin());
    await ownerAlert(alerts.cronFailed({ job: "digest", error: "x", attempts: 3 }));
    expect(await flushMissedAlerts()).toBe(0);
    const kept = (await store.list(MISSED_ALERTS_KEY)).map((r) => JSON.parse(r).key);
    expect(kept).toEqual(["thin_week:c1:2026-12-07"]);
  });
});

/* ------------------------------------------------------------ R8 */

describe("R8: the Monday coverage note", () => {
  const WEEK = "2026-12-07";
  const clinics: PayingClinic[] = [
    { id: "ist", tz: "Europe/Istanbul", tier: "starter" },
    { id: "ny", tz: "America/New_York", tier: "practice" },
    { id: "ber", tz: "Europe/Berlin", tier: "starter" },
  ];
  const db = { weekUsable: async () => new Map([["ist", 5], ["ny", 5], ["ber", 0]]) } as unknown as DeliveryDb;

  it("after Monday 16:00 UTC and every clinic's deadline: N/N delivered, short and behind named, and an urgent alert when behind is not empty", async () => {
    const store = new MemoryOpsStore();
    const raised: OwnerAlert[] = [];
    const alert = async (a: OwnerAlert) => (raised.push(a), "sent" as const);
    const now = new Date(`${WEEK}T16:30:00Z`);
    const cov = await weeklyCoverage({ db, store, alert }, clinics, { behind: ["ber"], lastDelivered: {} } as never, new Map(), now);
    expect(cov).toEqual({ week: WEEK, owed: 3, delivered: 2, short: ["ny (5/7)"], behind: ["ber"] });
    expect(raised.map((a) => a.key)).toEqual([`weekly_coverage:${WEEK}`, `coverage_behind:${WEEK}`]);
    expect(raised[1].severity).toBe("urgent");
    expect(renderAlert(raised[0]).text).toMatch(/2\/3 clinics delivered/);
    expect(renderAlert(raised[0]).text).toMatch(/Behind: .*ber/);
    // Once a week.
    expect(await weeklyCoverage({ db, store, alert }, clinics, { behind: [] } as never, new Map(), new Date(`${WEEK}T17:30:00Z`))).toBeNull();
    expect(raised).toHaveLength(2);
  });

  it("all delivered: one note, no urgent alert; before 16:00 UTC nothing", async () => {
    const store = new MemoryOpsStore();
    const raised: OwnerAlert[] = [];
    const alert = async (a: OwnerAlert) => (raised.push(a), "sent" as const);
    expect(await weeklyCoverage({ db, store, alert }, clinics, { behind: [] } as never, new Map(), new Date(`${WEEK}T15:30:00Z`))).toBeNull();
    const cov = await weeklyCoverage({ db: { weekUsable: async () => new Map([["ist", 5], ["ny", 7], ["ber", 5]]) } as never, store, alert }, clinics, { behind: [] } as never, new Map(), new Date(`${WEEK}T16:30:00Z`));
    expect(cov).toMatchObject({ owed: 3, delivered: 3, short: [], behind: [] });
    expect(raised.map((a) => a.key)).toEqual([`weekly_coverage:${WEEK}`]);
  });

  it("a note that did not go out gives its week back, so the next hour sends it", async () => {
    const store = new MemoryOpsStore();
    await weeklyCoverage({ db, store, alert: async () => "failed" }, clinics, { behind: [] } as never, new Map(), new Date(`${WEEK}T16:30:00Z`));
    expect(await store.get(COVERAGE_KEY(WEEK))).toBeNull();
  });
});

/* ------------------------------------------------------------ R9 */

describe("R9: lost schedulers come back within the hour", () => {
  it("the plan names every repeatable job for the worker's roles", () => {
    const plan = schedulerPlan(new Set(["dentvid-mail", "crons"]), { DENTVID_SUPABASE_URL: "http://liman.test" });
    expect(plan.map((s) => s.id).sort()).toEqual(
      [
        "dentvid-billing-reconcile",
        "dentvid-digest",
        "dentvid-lifecycle",
        "dentvid-monday",
        "dentvid-retention",
        "dentvid-synthetic-monitor",
        "dentvid-watchdog-delivery",
        "dentvid-watchdog-first-week",
        "dentvid-watchdog-monday",
      ].sort(),
    );
    expect(schedulerPlan(new Set(["dentvid"]), { DENTVID_SUPABASE_URL: "x" })).toEqual([]);
    expect(schedulerPlan(new Set(["crons"]), { DENTVIDEO_MONITOR: "off" })).toEqual([]);
  });

  it("ensureSchedulers never throws: a failed upsert is named and the rest are created", async () => {
    const made: string[] = [];
    const ok: SchedulerQueue = { upsertJobScheduler: async (id) => void made.push(id) };
    const bad: SchedulerQueue = { upsertJobScheduler: async () => { throw new Error("redis down"); } };
    const plan = schedulerPlan(new Set(["dentvid-mail", "crons"]), { DENTVID_SUPABASE_URL: "x" });
    const r = await ensureSchedulers({ dentvid: bad, "dentvid-mail": ok, crons: ok }, plan);
    expect(r.failed).toEqual(["dentvid-monday"]);
    expect(r.ok).toHaveLength(plan.length - 1);
    expect(made).toContain("dentvid-watchdog-delivery");
  });

  it("everyHour runs its task once an hour from the minute heartbeat, not on every beat, and survives a throw", async () => {
    let runs = 0;
    const tick = everyHour(async () => {
      runs++;
      if (runs === 1) throw new Error("boom");
    }, 3_600_000, 0);
    expect(await tick(60_000)).toBe(false);
    expect(await tick(3_600_000)).toBe(true);
    expect(await tick(3_660_000)).toBe(false);
    expect(await tick(7_200_000)).toBe(true);
    expect(runs).toBe(2);
  });
});
