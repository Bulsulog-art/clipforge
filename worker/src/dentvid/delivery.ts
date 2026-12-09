import type { SupabaseClient } from "@supabase/supabase-js";
import { logger } from "../logger.js";
import { DENTVID_PRIORITY, FIRST_WEEK_JOB_OPTS, type WeekJobData } from "./job-options.js";
import { activeClinicRows, deliveryWeek, getsWeeks, weekJobId, weekOf, type ClinicRow } from "./schedule.js";
import { clinicTimeZone, mondayMorning } from "./timezone.js";
import { alerts, weekStateKey, type ClinicRef, type DeliverResult, type OpsStore, type OwnerAlert } from "./ops-alert.js";
import { lostNoticeAlert, noticeClinicOnce, supabaseWatchDb, weekOnItsWay, type ClinicNotifier, type DelayNoticeRetry, type WatchQueue } from "./watchdog.js";
import { weekVideosFor } from "./entitlements.js";

/**
 * The delivery watchdog: did every paying clinic actually get its week by
 * Monday 07:00 in its own time zone? (BullMQ job "watchdog-delivery" on the
 * dentvid-mail queue, hourly.)
 *
 * The other watchdogs check promises at fixed moments: the Saturday 19:30
 * check that every clinic has a job, the 15-minute check that a new payer
 * gets its first week. Nothing looked at the deadline itself. A week lost
 * after Saturday 19:30 (Redis restarted without its data, a job removed by
 * hand, a worker that was down all Sunday, a batch longer than the weekend,
 * a week parked by the spend guard) reached Monday morning in silence.
 *
 * For each paying clinic whose deadline passed more than an hour ago (and at
 * most four days ago), the week must be in its library. If it is not:
 *   - the job is put back at the front of the queue, once per clinic and week
 *     (missing → added; failed → retried; completed with nothing → a fresh
 *     run under its own id; waiting behind the batch → to the front);
 *   - the clinic's library says "taking a little longer" (never an error);
 *   - the clinic gets one calm "running late" email (nothing extra charged,
 *     we email when ready, and "queued and on its way" only when the week
 *     really is), once per clinic and week: only on the run that set the
 *     re-queue marker (notifyClinic);
 *   - the owner is told (one email per clinic and week a day).
 * A clinic that started paying after its deadline is the first-week
 * watchdog's, not this one's.
 *
 * Every run also writes the delivery report the daily ops sweep reads
 * (DELIVERY_REPORT_KEY): per paying clinic the last week delivered, and
 * failed / stuck jobs per clinic.
 */

export const DELIVERY_SCHEDULE = { pattern: "41 * * * *", tz: "UTC" } as const;
export const DELIVERY_REPORT_KEY = "dv:ops:delivery";
/** After the deadline, before a missing week counts as late (a Monday 06:58 finish is on time). */
export const LATE_GRACE_MS = 60 * 60_000;
/** How long after its deadline a week keeps being checked (a clinic re-alerted daily meanwhile). */
export const LATE_WINDOW_MS = 4 * 86_400_000;
/** An active job running longer than this is stuck (admin-system.ts STUCK_ACTIVE_MS: a week is ~12 min). */
export const STUCK_ACTIVE_MS = 90 * 60_000;

export type PayingClinic = { id: string; tz: string; /** plan_tier: the week's promised size (entitlements.ts); unset reads as Starter. */ tier?: string | null };

export interface DeliveryDb {
  /** Paying clinics that should get weeks (schedule.ts getsWeeks), with their time zone. */
  payingClinics(): Promise<PayingClinic[]>;
  /** Activations (first payment or back from paused / cancelled) since a time (watchdog.ts firstPayments). */
  activations(since: Date): Promise<{ clinicId: string; paidAt: string }[]>;
  /** Of these clinics, the ones with generated items for the week (failed placeholders do not count). */
  weekMade(clinicIds: string[], week: string): Promise<Set<string>>;
  /**
   * The clinics that asked for no videos that week (skip-weeks.ts, 0044): not due, not late, not behind.
   * Optional (older fakes): without it nobody skipped.
   */
  skipped?(week: string): Promise<Set<string>>;
  /** Last week with a usable generated video, per clinic, looking back to `sinceWeek`. */
  lastDelivered(clinicIds: string[], sinceWeek: string): Promise<Map<string, string>>;
  /** Usable generated videos per clinic for one week (the weekly coverage note's "short"). Optional: without it nobody is "short". */
  weekUsable?(clinicIds: string[], week: string): Promise<Map<string, number>>;
  clinic(clinicId: string): Promise<ClinicRef>;
}

type ListedJob = { id?: string | null; name: string; data?: unknown; processedOn?: number | null; failedReason?: string | null };
export type DeliveryQueue = WatchQueue & {
  getJobs?(types: ("failed" | "active")[], start?: number, end?: number, asc?: boolean): Promise<(ListedJob | undefined)[]>;
};

export type DeliveryDeps = {
  db: DeliveryDb;
  queue: DeliveryQueue;
  store: OpsStore | null;
  alert: (a: OwnerAlert) => Promise<DeliverResult>;
  /** The clinic's "running late" email; defaults to the web app's notice (notify.ts notifyDelayChecked). */
  notifyClinic?: ClinicNotifier;
  /** Where a failed "running late" email goes to be retried (watchdog.ts DelayNoticeRetry). */
  retryNotice?: DelayNoticeRetry;
  now?: Date;
};

export type LateWeek = { clinicId: string; week: string; deadline: string; jobState: string; requeued: boolean; /** The clinic was emailed on this run. */ notified?: boolean };

export type DeliveryReport = {
  at: string;
  payingClinics: number;
  /** Clinics whose deadline for a week has passed (within the window) at this run. */
  due: number;
  delivered: number;
  late: LateWeek[];
  /** Per paying clinic: the last week it got (null: none in the last 8 weeks). */
  lastDelivered: Record<string, string | null>;
  /** Paying clinics whose last delivered week is older than the current Monday's (and that have been paying long enough to be owed it). */
  behind: string[];
  /** Failed dentvid jobs (kept by BullMQ) and active jobs older than STUCK_ACTIVE_MS, per clinic. */
  failedJobs: Record<string, number>;
  stuckJobs: Record<string, number>;
  /** The weekly coverage note, on the run that sent it (R8). */
  coverage?: Coverage;
};

const DAY = 86_400_000;
const addDays = (week: string, n: number) => new Date(Date.parse(`${week}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** The weeks whose deadline may be in the window: this Monday's and, from Saturday evening, the coming one. */
export function candidateWeeks(now: Date): string[] {
  return [...new Set([weekOf(now), deliveryWeek(now), addDays(weekOf(now), -7)])];
}

/** Is a clinic's week due (deadline + grace passed, inside the window)? */
export function isDue(deadline: Date, now: Date): boolean {
  const since = now.getTime() - deadline.getTime();
  return since >= LATE_GRACE_MS && since <= LATE_WINDOW_MS;
}

const clinicOf = (j: ListedJob | undefined) => ((j?.data ?? {}) as { clinicId?: unknown }).clinicId;

export async function checkWeekDelivery(deps: DeliveryDeps): Promise<DeliveryReport> {
  const now = deps.now ?? new Date();
  const clinics = await deps.db.payingClinics();
  const report: DeliveryReport = { at: now.toISOString(), payingClinics: clinics.length, due: 0, delivered: 0, late: [], lastDelivered: {}, behind: [], failedJobs: {}, stuckJobs: {} };

  // Started paying recently: when. A clinic that paid after a deadline was not owed that week by then.
  const activatedAt = new Map<string, number>();
  // Unreadable activations throw (H1): read as "nobody paid lately", every new payer would be "late",
  // re-queued and emailed. The run fails instead, and the cron's retries and alert take it from there.
  for (const a of await deps.db.activations(new Date(now.getTime() - LATE_WINDOW_MS - 7 * DAY))) {
    const t = Date.parse(a.paidAt);
    if (Number.isFinite(t)) activatedAt.set(a.clinicId, Math.max(activatedAt.get(a.clinicId) ?? 0, t));
  }

  // Weeks a clinic skipped are owed nothing. An unreadable list throws: the run fails and the cron retries,
  // rather than calling a skipped week late (a re-queue, an owner alert and a "running late" email).
  const skippedIn = async (week: string) => (deps.db.skipped ? await deps.db.skipped(week) : new Set<string>());
  for (const week of candidateWeeks(now)) {
    const skipped = await skippedIn(week);
    const due = clinics
      .map((c) => ({ ...c, deadline: mondayMorning(week, c.tz) }))
      .filter((c) => !skipped.has(c.id) && isDue(c.deadline, now) && !((activatedAt.get(c.id) ?? 0) > c.deadline.getTime() - LATE_GRACE_MS));
    if (!due.length) continue;
    report.due += due.length;
    const made = await deps.db.weekMade(
      due.map((c) => c.id),
      week,
    );
    for (const c of due) {
      if (made.has(c.id)) {
        report.delivered++;
        continue;
      }
      const late = await handleLate(deps, c.id, week, c.deadline);
      report.late.push(late);
    }
  }

  // The report the daily sweep reads.
  const ids = clinics.map((c) => c.id);
  // A failed read must not make every clinic "behind": the report keeps going, but the coverage
  // note below is skipped this hour (review #6) and the next hour reads again.
  let lastFailed = false;
  const last = ids.length
    ? await deps.db.lastDelivered(ids, addDays(weekOf(now), -56)).catch((e: Error) => {
        lastFailed = true;
        logger.error({ err: e.message }, "dentvid: last delivered weeks could not be read; no coverage note this hour");
        return new Map<string, string>();
      })
    : new Map<string, string>();
  const thisMonday = weekOf(now);
  const skippedNow = await skippedIn(thisMonday);
  for (const c of clinics) {
    const w = last.get(c.id) ?? null;
    report.lastDelivered[c.id] = w;
    // Owed this Monday's week: its deadline has passed and it was paying before then.
    const deadline = mondayMorning(thisMonday, c.tz);
    const owed = now.getTime() - deadline.getTime() >= LATE_GRACE_MS && !((activatedAt.get(c.id) ?? 0) > deadline.getTime() - LATE_GRACE_MS);
    if (owed && !skippedNow.has(c.id) && (!w || w < thisMonday)) report.behind.push(c.id);
  }
  if (deps.queue.getJobs) {
    const paying = new Set(ids);
    for (const j of await deps.queue.getJobs(["failed"], 0, 999).catch(() => [])) {
      const id = clinicOf(j);
      if (typeof id === "string" && paying.has(id)) report.failedJobs[id] = (report.failedJobs[id] ?? 0) + 1;
    }
    for (const j of await deps.queue.getJobs(["active"], 0, 99).catch(() => [])) {
      const id = clinicOf(j);
      if (typeof id === "string" && j?.processedOn && now.getTime() - j.processedOn > STUCK_ACTIVE_MS) report.stuckJobs[id] = (report.stuckJobs[id] ?? 0) + 1;
    }
  }

  report.coverage = (lastFailed ? null : await weeklyCoverage(deps, skippedNow.size ? clinics.filter((c) => !skippedNow.has(c.id)) : clinics, report, activatedAt, now).catch((e: Error) => {
    logger.error({ err: e.message }, "dentvid: weekly coverage note failed");
    return null;
  })) ?? undefined;
  if (!report.coverage) delete report.coverage;

  if (deps.store) await deps.store.set(DELIVERY_REPORT_KEY, JSON.stringify(report), 3 * 86_400).catch(() => {});
  const log = report.late.length || report.behind.length ? logger.warn.bind(logger) : logger.info.bind(logger);
  log(
    { paying: report.payingClinics, due: report.due, delivered: report.delivered, late: report.late.length, behind: report.behind.length, failed: Object.keys(report.failedJobs).length, stuck: Object.keys(report.stuckJobs).length },
    "dentvid: delivery watchdog",
  );
  return report;
}

async function handleLate(deps: DeliveryDeps, clinicId: string, week: string, deadline: Date): Promise<LateWeek> {
  const id = weekJobId(clinicId, week);
  const job = await deps.queue.getJob(id).catch(() => null);
  const state = job ? await job.getState().catch(() => "unknown") : "missing";
  let requeued = false;
  // Once per clinic and week: a second run (or a second worker) does not stack re-queues.
  const fresh = deps.store ? await deps.store.setNx(`dv:ops:late-requeue:${clinicId}:${week}`, 8 * 86_400).catch(() => false) : true;
  if (fresh) {
    const data: WeekJobData = { clinicId, count: 5, week };
    try {
      if (state === "missing") {
        await deps.queue.add("week", data, { jobId: id, ...FIRST_WEEK_JOB_OPTS });
        requeued = true;
      } else if (state === "failed" && job) {
        await job.retry("failed");
        requeued = true;
      } else if (state === "completed") {
        // Ran but left nothing usable (or skipped): a fresh run under its own fixed id.
        await deps.queue.add("week", data, { jobId: `${id}:late`, ...FIRST_WEEK_JOB_OPTS });
        requeued = true;
      } else if ((state === "waiting" || state === "prioritized") && job?.changePriority && job.opts?.priority !== DENTVID_PRIORITY.firstWeek) {
        await job.changePriority({ priority: DENTVID_PRIORITY.firstWeek });
        requeued = true;
      }
    } catch (e) {
      logger.error({ clinicId, week, err: (e as Error).message }, "dentvid: delivery watchdog could not re-queue a late week");
    }
  }
  // An honest note in the library — unless the week already failed for good ("delayed" stays).
  if (deps.store) {
    const key = weekStateKey(clinicId, week);
    const cur = await deps.store.get(key).catch(() => null);
    if (cur !== "delayed") await deps.store.set(key, "retrying", 8 * 86_400).catch(() => {});
  }
  await deps.alert(alerts.weekLate({ clinic: await deps.db.clinic(clinicId).catch(() => ({ id: clinicId })), week, deadline: deadline.toISOString(), jobState: state, requeued })).catch(() => "failed");
  // The dentist hears it from us, once per clinic and week: only on the run that set the
  // marker above (the next hourly runs, and a second worker, find it set). Without a store
  // there is no marker, so no email rather than one an hour. "Queued" only when it is: the
  // re-queue above worked, or the job (or the fresh run under `${id}:late`) is waiting or
  // running. A re-queue that threw leaves a failed or missing week, and the email says so.
  const notified =
    fresh && deps.store
      ? await noticeClinicOnce(deps.store, deps.notifyClinic, clinicId, week, "late", async () => requeued || (await weekOnItsWay(deps.queue, [id, `${id}:late`])), {
          retry: deps.retryNotice,
          onLost: lostNoticeAlert(deps.alert, () => deps.db.clinic(clinicId), week, "late"),
        })
      : false;
  logger.warn({ clinicId, week, state, requeued, notified }, "dentvid: a paying clinic's week is late");
  return { clinicId, week, deadline: deadline.toISOString(), jobState: state, requeued, notified };
}

/* ------------------------------------------------------------ weekly coverage (R8) */

/** Not before Monday 16:00 UTC: by then every market's Monday 07:00 deadline (+ grace) has passed, Americas included. */
export const COVERAGE_EARLIEST_UTC_HOUR = 16;
export const COVERAGE_KEY = (week: string) => `dv:ops:coverage:${week}`;
export type Coverage = { week: string; owed: number; delivered: number; short: string[]; behind: string[] };

/**
 * Once a week, after the last paying clinic's Monday deadline (+ grace, and not before Monday
 * 16:00 UTC): one note to the owner, "N/N clinics delivered; short: …; behind: …", from the same
 * report the hourly run just wrote; and an urgent alert of its own when anyone is behind. Once per
 * week (COVERAGE_KEY), given back when the note did not go out so the next hour sends it. Resolves
 * to the coverage on the run that sent it, else null.
 */
export async function weeklyCoverage(
  deps: Pick<DeliveryDeps, "db" | "store" | "alert">,
  clinics: PayingClinic[],
  report: Pick<DeliveryReport, "behind" | "lastDelivered">,
  activatedAt: Map<string, number>,
  now: Date,
): Promise<Coverage | null> {
  if (!deps.store || !clinics.length) return null;
  const week = weekOf(now);
  const earliest = Date.parse(`${week}T00:00:00Z`) + COVERAGE_EARLIEST_UTC_HOUR * 3_600_000;
  const lastDeadline = Math.max(0, ...clinics.map((c) => mondayMorning(week, c.tz).getTime() + LATE_GRACE_MS));
  if (now.getTime() < Math.max(earliest, lastDeadline) || now.getTime() > Date.parse(`${week}T00:00:00Z`) + LATE_WINDOW_MS) return null;
  if (await deps.store.get(COVERAGE_KEY(week)).catch(() => null)) return null;
  // Built before the week's key is claimed: a read that throws here leaves the key free, so the
  // next hour tries again (review #7; before, the claimed key kept the note away for 8 days).
  // Owed this Monday's week: paying before its deadline (a later payer is the first-week watchdog's).
  const owed = clinics.filter((c) => !((activatedAt.get(c.id) ?? 0) > mondayMorning(week, c.tz).getTime() - LATE_GRACE_MS));
  const behindSet = new Set(report.behind);
  const counts = deps.db.weekUsable && owed.length ? await deps.db.weekUsable(owed.map((c) => c.id), week) : new Map<string, number>();
  const short = owed.filter((c) => !behindSet.has(c.id) && counts.has(c.id) && counts.get(c.id)! < weekVideosFor(c.tier)).map((c) => `${c.id} (${counts.get(c.id)}/${weekVideosFor(c.tier)})`);
  const behind = owed.filter((c) => behindSet.has(c.id)).map((c) => c.id);
  const cov: Coverage = { week, owed: owed.length, delivered: owed.length - behind.length, short, behind };
  if (!(await deps.store.setNx(COVERAGE_KEY(week), 8 * 86_400).catch(() => false))) return null;
  let sent: DeliverResult | "failed" = "failed";
  try {
    sent = await deps.alert(alerts.weeklyCoverage(cov)).catch(() => "failed" as const);
    if (behind.length) await deps.alert(alerts.coverageBehind({ week, behind })).catch(() => "failed");
  } finally {
    if (sent !== "sent" && sent !== "deduped" && sent !== "disabled") await deps.store.del(COVERAGE_KEY(week)).catch(() => {});
  }
  if (sent !== "sent" && sent !== "deduped" && sent !== "disabled") return null;
  logger.info(cov, "dentvid: weekly coverage note");
  return cov;
}

/* ------------------------------------------------------------ Liman */

/** Clinic ids per lastDelivered query: ≤ ~8 weeks × 5 videos each stays under PostgREST's 1000-row cap. */
const LAST_CHUNK = 20;

export function supabaseDeliveryDb(db: SupabaseClient): DeliveryDb {
  const watch = supabaseWatchDb(db);
  return {
    async payingClinics() {
      return (await activeClinicRows<ClinicRow>(db))
        .filter(getsWeeks)
        .map((c) => ({ id: c.id, tz: clinicTimeZone(c.profile?.country, c.profile?.timezone), tier: (c as { plan_tier?: string | null }).plan_tier ?? null }));
    },
    activations: (since) => watch.firstPayments(since),
    weekMade: (ids, week) => watch.weekMade(ids, week),
    skipped: (week) => watch.skipped!(week),
    async lastDelivered(ids, sinceWeek) {
      const out = new Map<string, string>();
      for (let i = 0; i < ids.length; i += LAST_CHUNK) {
        const { data, error } = await db
          .from("dentvid_items")
          .select("clinic_id, week_of")
          .in("clinic_id", ids.slice(i, i + LAST_CHUNK))
          .eq("kind", "generated")
          .in("status", ["ready", "flagged"])
          .gte("week_of", sinceWeek)
          .limit(1000);
        if (error) throw new Error(`last delivered: ${error.message}`);
        for (const r of (data ?? []) as { clinic_id: string; week_of: string | null }[]) {
          if (r.week_of && (!out.has(r.clinic_id) || r.week_of > out.get(r.clinic_id)!)) out.set(r.clinic_id, r.week_of);
        }
      }
      return out;
    },
    async weekUsable(ids, week) {
      const out = new Map<string, number>();
      for (let i = 0; i < ids.length; i += 100) {
        const { data, error } = await db
          .from("dentvid_items")
          .select("clinic_id")
          .in("clinic_id", ids.slice(i, i + 100))
          .eq("kind", "generated")
          .eq("week_of", week)
          .in("status", ["ready", "flagged"])
          .limit(1000);
        if (error) throw new Error(`week usable: ${error.message}`);
        for (const r of (data ?? []) as { clinic_id: string }[]) out.set(r.clinic_id, (out.get(r.clinic_id) ?? 0) + 1);
      }
      return out;
    },
    clinic: (id) => watch.clinic(id),
  };
}
