import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkWeekDelivery, COVERAGE_KEY, supabaseDeliveryDb, weeklyCoverage, type DeliveryDb, type DeliveryQueue, type PayingClinic } from "./delivery.js";
import { FIRST_PAYMENTS_PAGE, lateNoticeKey, runDelayNotice, supabaseWatchDb, type ClinicNotifier } from "./watchdog.js";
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
    const from = (table: string) => {
      // Only dentvid_items has rows here: nobody skipped the week (dentvid_skip_weeks, 0047).
      const filters: ((r: Record<string, unknown>) => boolean)[] = table === "dentvid_items" ? [] : [() => false];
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

  it("review #9: an alert noted while the summary is being sent is kept for the next one, not deleted unsent", async () => {
    configureOps({ store, send: async () => false, env: {}, now: () => new Date("2026-12-07T10:05:00Z") });
    await ownerAlert(thin());
    const late = JSON.stringify({ at: "2026-12-07T11:00:01.000Z", key: "week_failed:c2:2026-12-07", title: "Week failed", clinic: "Clinic Two", what: "x" });
    configureOps({
      store,
      // Another process notes a missed alert while this summary is in flight.
      send: async (m) => (await store.push(MISSED_ALERTS_KEY, late, 3 * 86_400, 100), sent.push(m), true),
      env: {},
      now: () => new Date("2026-12-07T11:00:00Z"),
    });
    expect(await flushMissedAlerts()).toBe(1);
    expect(await store.list(MISSED_ALERTS_KEY)).toEqual([late]);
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

describe("R8 error paths (review #6, #7)", () => {
  const WEEK = "2026-12-07";
  const now = new Date(`${WEEK}T16:30:00Z`);
  const clinics: PayingClinic[] = [{ id: "ist", tz: "Europe/Istanbul", tier: "starter" }];

  it("#6: lastDelivered failing does not make everyone 'behind': no coverage note, the week's key stays free", async () => {
    const store = new MemoryOpsStore();
    const raised: OwnerAlert[] = [];
    const db: DeliveryDb = {
      payingClinics: async () => clinics,
      activations: async () => [],
      weekMade: async () => new Set(["ist"]),
      lastDelivered: async () => {
        throw new Error("liman down");
      },
      weekUsable: async () => new Map([["ist", 5]]),
      clinic: async (id) => ({ id, name: id }),
    };
    const r = await checkWeekDelivery({ db, queue: { getJob: async () => null, add: async () => ({}) }, store, alert: async (a) => (raised.push(a), "sent"), now });
    expect(r.coverage).toBeUndefined();
    expect(raised.filter((a) => /coverage/.test(a.key))).toEqual([]);
    expect(await store.get(COVERAGE_KEY(WEEK))).toBeNull();
  });

  it("#7: weekUsable throwing leaves the key free, so the next hour sends the note", async () => {
    const store = new MemoryOpsStore();
    const raised: OwnerAlert[] = [];
    const alert = async (a: OwnerAlert) => (raised.push(a), "sent" as const);
    const broken = { weekUsable: async () => { throw new Error("liman down"); } } as unknown as DeliveryDb;
    await expect(weeklyCoverage({ db: broken, store, alert }, clinics, { behind: [] } as never, new Map(), now)).rejects.toThrow("liman down");
    expect(await store.get(COVERAGE_KEY(WEEK))).toBeNull();
    const ok = { weekUsable: async () => new Map([["ist", 5]]) } as unknown as DeliveryDb;
    expect(await weeklyCoverage({ db: ok, store, alert }, clinics, { behind: [] } as never, new Map(), new Date(`${WEEK}T17:30:00Z`))).toMatchObject({ owed: 1, delivered: 1 });
    expect(raised.map((a) => a.key)).toEqual([`weekly_coverage:${WEEK}`]);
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
    const ok: SchedulerQueue = { upsertJobScheduler: async (id) => void made.push(id), getJobScheduler: async () => undefined };
    const bad: SchedulerQueue = { upsertJobScheduler: async () => { throw new Error("redis down"); }, getJobScheduler: async () => undefined };
    const plan = schedulerPlan(new Set(["dentvid-mail", "crons"]), { DENTVID_SUPABASE_URL: "x" });
    const r = await ensureSchedulers({ dentvid: bad, "dentvid-mail": ok, crons: ok }, plan);
    expect(r.failed).toEqual(["dentvid-monday"]);
    expect(r.ok).toHaveLength(plan.length - 1);
    expect(made).toContain("dentvid-watchdog-delivery");
  });

  it("review #2: the hourly pass leaves an existing scheduler alone (an upsert would drop its due job) and re-creates only a missing one", async () => {
    // BullMQ's upsert removes the scheduler's job while it is still waiting or delayed and adds the
    // next slot from now: this fake keeps that behaviour, so an hourly upsert would lose the due run.
    const schedulers = new Map<string, { due: boolean }>([["dentvid-monday", { due: true }]]);
    const upserts: string[] = [];
    const q: SchedulerQueue = {
      getJobScheduler: async (id) => schedulers.get(id),
      upsertJobScheduler: async (id) => {
        upserts.push(id);
        schedulers.set(id, { due: false });
      },
    };
    const plan = schedulerPlan(new Set(["dentvid-mail"]), { DENTVID_SUPABASE_URL: "x" });
    const r = await ensureSchedulers({ dentvid: q, "dentvid-mail": q, crons: q }, plan, { onlyMissing: true });
    expect(schedulers.get("dentvid-monday")).toEqual({ due: true });
    expect(upserts).not.toContain("dentvid-monday");
    expect(r.created.sort()).toEqual(plan.map((p) => p.id).filter((id) => id !== "dentvid-monday").sort());
    // A lookup that fails is not an upsert either.
    const flaky: SchedulerQueue = { getJobScheduler: async () => { throw new Error("redis down"); }, upsertJobScheduler: async (id) => void upserts.push(`flaky:${id}`) };
    const f = await ensureSchedulers({ dentvid: flaky, "dentvid-mail": flaky, crons: flaky }, plan, { onlyMissing: true });
    expect(f.failed).toHaveLength(plan.length);
    expect(upserts.some((u) => u.startsWith("flaky:"))).toBe(false);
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

/* ------------------------------------------------------------ review #10 */

describe("review #10: a retried late email checks the week is still missing", () => {
  const job = { clinicId: "ist", week: "2026-11-16", kind: "late" as const, queued: true };

  it("the week was delivered while the email waited: nothing is sent, the job ends quietly", async () => {
    // Before: the dec05 handler sent "running late" up to ~2.5 h after the first try, even after "your videos are ready".
    const notify = vi.fn<ClinicNotifier>(async () => ({ sent: true, retry: false, reason: "sent" }));
    const r = await runDelayNotice(job, { weekMade: async () => new Set(["ist"]), notify });
    expect(notify).not.toHaveBeenCalled();
    expect(r).toEqual({ sent: false, retry: false, reason: "week delivered meanwhile" });
  });

  it("still missing: sent; a retryable failure throws so BullMQ retries; a final one does not", async () => {
    const weekMade = async () => new Set<string>();
    const ok = vi.fn<ClinicNotifier>(async () => ({ sent: true, retry: false, reason: "sent" }));
    expect((await runDelayNotice(job, { weekMade, notify: ok })).sent).toBe(true);
    expect(ok).toHaveBeenCalledWith("ist", "2026-11-16", "late", { queued: true });
    await expect(runDelayNotice(job, { weekMade, notify: async () => ({ sent: false, retry: true, reason: "HTTP 503" }) })).rejects.toThrow(/HTTP 503/);
    expect(await runDelayNotice(job, { weekMade, notify: async () => ({ sent: false, retry: false, reason: "no email" }) })).toMatchObject({ sent: false, reason: "no email" });
  });

  it("the week cannot be read: throws (retried), never sends blind", async () => {
    const notify = vi.fn<ClinicNotifier>(async () => ({ sent: true, retry: false, reason: "sent" }));
    await expect(runDelayNotice(job, { weekMade: async () => { throw new Error("week made: db down"); }, notify })).rejects.toThrow(/db down/);
    expect(notify).not.toHaveBeenCalled();
  });
});

/* ------------------------------------------------------------ review #11 */

describe("review #11: firstPayments reads every payment in the window and filters in JS", () => {
  type Row = { clinic_id: string; name: string; props: Record<string, unknown>; created_at: string };
  /** dentvid_events with the calls the query builder receives recorded; .or() is not offered. */
  function eventsDb(rows: Row[], maxRows = Infinity) {
    const calls: string[] = [];
    const from = () => {
      let lo = 0;
      let hi = Infinity;
      const filters: ((r: Row) => boolean)[] = [];
      const q: Record<string, unknown> = {};
      q.select = () => q;
      q.eq = (c: keyof Row, v: unknown) => (filters.push((r) => r[c] === v), q);
      q.gte = (c: keyof Row, v: string) => (filters.push((r) => String(r[c]) >= v), q);
      q.order = (c: string) => (calls.push(`order ${c}`), q);
      q.limit = (n: number) => ((hi = n - 1), q);
      q.range = (a: number, b: number) => (calls.push(`range ${a}-${b}`), (lo = a), (hi = b), q);
      q.then = (res: (v: unknown) => void) => res({ data: rows.filter((r) => filters.every((f) => f(r))).slice(lo, Math.min(hi + 1, lo + maxRows)), error: null });
      return q;
    };
    return { db: { from } as never, calls };
  }

  it("a new payer behind more than a page of renewals is still found; no .or() filter is sent", async () => {
    // Before: .or(props->>first…) (never run against Liman; the fake offers no .or, so the old code throws here)
    // and a 500-row limit.
    const since = "2026-11-28T00:00:00.000Z";
    const renewals: Row[] = Array.from({ length: FIRST_PAYMENTS_PAGE + 200 }, (_, i) => ({ clinic_id: `r${i}`, name: "payment_succeeded", props: { first: false }, created_at: "2026-12-04T10:00:00.000Z" }));
    const fresh: Row = { clinic_id: "new", name: "payment_succeeded", props: { first: true }, created_at: "2026-12-01T09:00:00.000Z" };
    const back: Row = { clinic_id: "back", name: "payment_succeeded", props: { activated: true }, created_at: "2026-12-02T09:00:00.000Z" };
    const { db, calls } = eventsDb([...renewals, fresh, back, { ...fresh, clinic_id: "old", created_at: "2026-11-01T00:00:00.000Z" }]);
    const got = await supabaseWatchDb(db).firstPayments(new Date(since));
    expect(got.map((p) => p.clinicId).sort()).toEqual(["back", "new"]);
    expect(got.find((p) => p.clinicId === "back")?.returning).toBe(true);
    expect(got.find((p) => p.clinicId === "new")?.returning).toBe(false);
    // Until an empty page (re-review nit): 1000, then the 202 left, then nothing.
    expect(calls.filter((c) => c.startsWith("range"))).toEqual([`range 0-${FIRST_PAYMENTS_PAGE - 1}`, `range ${FIRST_PAYMENTS_PAGE}-${2 * FIRST_PAYMENTS_PAGE - 1}`, `range 1202-${1202 + FIRST_PAYMENTS_PAGE - 1}`]);
  });

  it("re-review nit: a server that caps pages below 1000 rows still yields every payment, ordered with an id tiebreak", async () => {
    // Before: a short page ended the read, so with max-rows 100 only the newest 100 payments were seen.
    const rows: Row[] = Array.from({ length: 250 }, (_, i) => ({ clinic_id: `r${i}`, name: "payment_succeeded", props: { first: false }, created_at: "2026-12-04T10:00:00.000Z" }));
    rows.push({ clinic_id: "new", name: "payment_succeeded", props: { first: true }, created_at: "2026-12-01T09:00:00.000Z" });
    const { db, calls } = eventsDb(rows, 100);
    const got = await supabaseWatchDb(db).firstPayments(new Date("2026-11-28T00:00:00Z"));
    expect(got.map((p) => p.clinicId)).toEqual(["new"]);
    expect(calls.filter((c) => c.startsWith("range"))).toHaveLength(4);
    expect(calls).toContain("order id");
  });

  it("a read error is thrown; the cron-failed alert it leads to is sent once a day", async () => {
    const db = { from: () => { const q: Record<string, unknown> = {}; for (const k of ["select", "eq", "gte", "order", "range"]) q[k] = () => q; q.then = (res: (v: unknown) => void) => res({ data: null, error: { message: "boom" } }); return q; } } as never;
    await expect(supabaseWatchDb(db).firstPayments(new Date())).rejects.toThrow(/activations: boom/);
    const a = failureAlert("dentvid-mail", { name: "watchdog-first-week", attemptsMade: 3, opts: { attempts: 3 }, data: {} } as never, new Error("activations: boom"));
    expect(a).toMatchObject({ kind: "cron", alert: { key: "cron_failed:watchdog-first-week" } });
    // ops-alert dedupes per key and UTC day: the 15-minute cron failing all day sends one alert.
    const { deliverAlert } = await import("./ops-alert.js");
    const store = new MemoryOpsStore();
    const sent: string[] = [];
    const send = async (m: { subject: string }) => (sent.push(m.subject), true);
    const alert = (a as { alert: OwnerAlert }).alert;
    const at = (iso: string) => ({ store, send, env: {}, now: () => new Date(iso) });
    const first = await deliverAlert(at("2026-12-05T10:00:00Z"), alert);
    const again = await deliverAlert(at("2026-12-05T10:15:00Z"), alert);
    expect([first, again]).toEqual(["sent", "deduped"]);
  });
});

/* ------------------------------------------------------------ re-review */

describe("re-review: a scheduler whose next job is gone is repaired", () => {
  it("record present but its next run removed: upserted; record and next run present: left alone", async () => {
    // Before: getJobScheduler found the record, so the hourly pass skipped it and it never fired again.
    const jobs = new Set<string>(["repeat:dentvid-monday:1000"]);
    const upserts: string[] = [];
    const q: SchedulerQueue = {
      getJobScheduler: async (id) => ({ next: id === "dentvid-monday" ? 1000 : 2000 }),
      getJob: async (id) => (jobs.has(id) ? { id } : undefined),
      upsertJobScheduler: async (id) => void upserts.push(id),
    };
    const plan = schedulerPlan(new Set(["dentvid-mail"]), { DENTVID_SUPABASE_URL: "x" });
    const r = await ensureSchedulers({ dentvid: q, "dentvid-mail": q, crons: q }, plan, { onlyMissing: true });
    expect(upserts).not.toContain("dentvid-monday");
    expect([...upserts].sort()).toEqual(plan.map((p) => p.id).filter((id) => id !== "dentvid-monday").sort());
    expect([...r.created].sort()).toEqual([...upserts].sort());
    // A next-job lookup that fails is not an upsert.
    const flaky: SchedulerQueue = { ...q, getJob: async () => { throw new Error("redis down"); }, upsertJobScheduler: async (id) => void upserts.push(`flaky:${id}`) };
    const f = await ensureSchedulers({ dentvid: flaky, "dentvid-mail": flaky, crons: flaky }, plan, { onlyMissing: true });
    expect(f.failed).toHaveLength(plan.length);
    expect(upserts.some((u) => u.startsWith("flaky:"))).toBe(false);
  });
});

describe("re-review: a week parked on a refusing provider for a day is surfaced, and still resumes", () => {
  const guard = () => new SpendGuard(new MemoryGuardStore(), () => guardConfig({}));
  const T0 = new Date("2026-12-05T06:00:00Z");
  const queue = (): ResumeQueue & { added: string[] } => {
    const added: string[] = [];
    return { added, getJob: async () => null, add: async (_n, _d, o) => void added.push(o.jobId as string) };
  };

  it("past 24 h: marked overdue once (the week delayed, the owner told), kept parked; resumed once the providers answer", async () => {
    const store = new MemoryParkStore();
    await store.put({ jobId: "week:c1:2026-12-07", name: "week", data: { clinicId: "c1", week: "2026-12-07" }, reason: "provider_down", parkedAt: T0.toISOString() });
    const overdue: string[] = [];
    const onOverdue = async (p: { jobId: string }) => void overdue.push(p.jobId);
    const down = async () => ({ ok: false as const, provider: "Anthropic" as const, reason: "credit" });
    const q = queue();
    // 23 h: nothing yet.
    await resumeParked(store, q, guard(), new Date(T0.getTime() + 23 * 3600_000), async () => {}, down, onOverdue);
    expect(overdue).toEqual([]);
    // 25 h, twice: told once.
    const r = await resumeParked(store, q, guard(), new Date(T0.getTime() + 25 * 3600_000), async () => {}, down, onOverdue);
    await resumeParked(store, q, guard(), new Date(T0.getTime() + 26 * 3600_000), async () => {}, down, onOverdue);
    expect(r).toMatchObject({ overdue: 1, waiting: 1 });
    expect(overdue).toEqual(["week:c1:2026-12-07"]);
    expect((await store.all())[0].overdueAt).toBeDefined();
    expect(q.added).toEqual([]);
    // The providers answer again: it runs by itself.
    await resumeParked(store, q, guard(), new Date(T0.getTime() + 30 * 3600_000), async () => {}, async () => ({ ok: true }), onOverdue);
    expect(q.added).toEqual(["week:c1:2026-12-07"]);
    expect(await store.all()).toEqual([]);
  });

  it("only provider_down parks: a spend-guard park is not 'overdue' (it has its own 7-day drop)", async () => {
    const store = new MemoryParkStore();
    await store.put({ jobId: "week:c2:2026-12-07", name: "week", data: { clinicId: "c2", week: "2026-12-07" }, reason: "clinic_daily_usd" as never, parkedAt: T0.toISOString() });
    const overdue: string[] = [];
    await resumeParked(store, queue(), guard(), new Date(T0.getTime() + 48 * 3600_000), async () => {}, undefined, async (p) => void overdue.push(p.jobId));
    expect(overdue).toEqual([]);
  });

  it("the owner alert names the clinic, the job and how long", () => {
    const a = alerts.parkedOverdue({ clinic: { id: "c1", name: "Sample Dental" }, jobId: "week:c1:2026-12-07", week: "2026-12-07", parkedAt: T0.toISOString(), hours: 25 });
    expect(a).toMatchObject({ key: "parked_overdue:week:c1:2026-12-07", severity: "urgent" });
    expect(renderAlert(a).text).toMatch(/25 h/);
  });
});
