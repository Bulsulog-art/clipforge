import type { SupabaseClient } from "@supabase/supabase-js";
import { logger } from "../logger.js";
import { batchWeekJobOpts, DENTVID_PRIORITY, FIRST_WEEK_JOB_OPTS, type WeekJobData } from "./job-options.js";
import { activeClinicRows, deliveryWeek, dispatchKey, getsWeeks, shouldRun, weekJobId, type ClinicRow } from "./schedule.js";
import { skippedAmong, skippedClinics } from "./skip-weeks.js";
import { alerts, thresholds, type ClinicRef, type DeliverResult, type OpsStore, type OwnerAlert } from "./ops-alert.js";
import { notifyDelayChecked, queueDelayNoticeRetry, type DelayKind, type DelayNoticeJob, type NotifyOutcome } from "./notify.js";

/**
 * Watchdogs: the worker checking its own promises, healing what it can and
 * telling the owner what it could not.
 *
 *   Saturday 19:30 UTC  every paying clinic has the coming week's job (the
 *                       dispatch runs at 18:00, schedule.ts). Missing jobs are
 *                       queued now (same ids, so nothing doubles) and the
 *                       owner is told — with the rest of the weekend still
 *                       ahead to make them before Monday morning.
 *   every 15 minutes    a clinic that paid has its first week. At 45 min with
 *                       no videos the week is re-queued once (idempotent job
 *                       id) — or, if it is still waiting behind other work,
 *                       moved to the front of the queue; at 2 h the owner is
 *                       told. The first week outranks the weekly batch
 *                       (job-options.ts), so a Monday payer waits for at most
 *                       the one week already rendering, not for the batch.
 *                       The clinic gets one calm "your first videos are
 *                       taking a little longer" email at the same 2 h mark
 *                       (once per clinic; notifyClinic). A clinic coming
 *                       back from a pause gets the routine "running late"
 *                       email for its comeback week instead (once per week).
 *
 * Time, the database, the queue, the alert and the clinic's email are
 * injected, so the logic is tested with a fake clock and fakes.
 */

/** 90 minutes after the Saturday 18:00 UTC dispatch (schedule.ts DISPATCH_SCHEDULE). */
export const WATCHDOG_SCHEDULE = { pattern: "30 19 * * 6", tz: "UTC" } as const;
export const FIRST_WEEK_SCHEDULE = { pattern: "*/15 * * * *", tz: "UTC" } as const;
/** Paid-clinic markers the web app writes (best effort) next to the payment_succeeded event. */
export const PAID_LIST_KEY = "dv:ops:paid";

export interface WatchDb {
  /** Clinics that should have a week: paying, not paused by the owner, not the App Review demo (schedule.ts getsWeeks). */
  activeClinicIds(): Promise<string[]>;
  /**
   * Activations since a time: payment_succeeded with first = true (a first payment) or
   * activated = true (back from paused / cancelled — owed its week just the same).
   */
  firstPayments(since: Date): Promise<{ clinicId: string; paidAt: string; returning?: boolean }[]>;
  /** A usable generated video (ready / flagged) created since a time. Throws when it cannot be read. */
  deliveredSince(clinicId: string, since: Date): Promise<boolean>;
  /**
   * Of these clinics, the ones with a usable generated video (ready / flagged) for the week. A week
   * whose videos the review all turned down is not delivered. Throws when it cannot be read: an
   * unreadable week is never "not made" (that would re-queue and spend the once-a-week marker).
   */
  weekMade(clinicIds: string[], week: string): Promise<Set<string>>;
  /**
   * The clinics that asked for no videos that week (skip-weeks.ts, 0044): none is owed, so none is
   * missing, late or re-queued. Optional (older fakes): without it nobody skipped.
   */
  skipped?(week: string): Promise<Set<string>>;
  isActive(clinicId: string): Promise<boolean>;
  clinic(clinicId: string): Promise<ClinicRef>;
}

type JobLike = {
  getState(): Promise<string>;
  retry(state?: "failed" | "completed"): Promise<void>;
  opts?: { priority?: number };
  changePriority?(opts: { priority?: number }): Promise<void>;
};
export type WatchQueue = {
  getJob(id: string): Promise<JobLike | undefined | null>;
  add(name: string, data: unknown, opts: Record<string, unknown>): Promise<unknown>;
};

/**
 * Emails a clinic that its week is late (notify.ts notifyDelayChecked). `queued`: the week is
 * really on its way, so the email may say so. Never throws.
 */
export type ClinicNotifier = (clinicId: string, week: string, kind: DelayKind, opts: { queued: boolean }) => Promise<NotifyOutcome>;

/**
 * The sender used when a watchdog is not given one: the web app's notice, except under the
 * test runner. A test that runs a watchdog without injecting notifyClinic (and with
 * WORKER_INTERNAL_TOKEN set by another test) must never post to a real web app, nor wait out
 * the request's timeout.
 */
export function defaultClinicNotifier(env: Record<string, string | undefined> = process.env): ClinicNotifier {
  if (env.VITEST) return async () => ({ sent: false, retry: false, reason: "not sent from a test run" });
  return notifyDelayChecked;
}

/** BullMQ states in which a week is still on its way: queued, at the front, running, or waiting out a retry's backoff. */
const ON_ITS_WAY = new Set(["waiting", "prioritized", "active", "delayed", "waiting-children"]);

/**
 * Is the week really on its way: is one of these jobs (the week's own, or the fresh run a
 * re-queue added under its own id) queued or running? A failed or completed job, a missing
 * one or a queue that cannot answer is not: the "running late" email then makes no "queued"
 * claim.
 */
export async function weekOnItsWay(queue: WatchQueue, jobIds: string[]): Promise<boolean> {
  for (const id of jobIds) {
    const job = await queue.getJob(id).catch(() => null);
    const state = job ? await job.getState().catch(() => "unknown") : "missing";
    if (ON_ITS_WAY.has(state)) return true;
  }
  return false;
}

/**
 * Hands a "running late" email that failed for a passing reason to the dentvid-mail queue, which
 * retries it with backoff and tells the owner after the last attempt (notify.ts
 * queueDelayNoticeRetry, index.ts "delay-notice"). False: it could not be queued.
 */
export type DelayNoticeRetry = (job: DelayNoticeJob) => Promise<boolean>;

export type WatchDeps = {
  db: WatchDb;
  queue: WatchQueue;
  store: OpsStore | null;
  alert: (a: OwnerAlert) => Promise<DeliverResult>;
  /** The clinic's "running late" email; defaults to the web app's notice (notifyDelayChecked). */
  notifyClinic?: ClinicNotifier;
  /** Where a failed "running late" email goes to be retried; defaults to the dentvid-mail queue (notify.ts). */
  retryNotice?: DelayNoticeRetry;
  now?: Date;
  env?: Record<string, string | undefined>;
};

/**
 * One "running late" email per clinic and week, whichever watchdog sees it
 * first (a Saturday-evening payer's first week is also Monday's week the
 * delivery watchdog checks). Set only together with the watchdog's own
 * marker, so it never fires twice.
 */
export const lateNoticeKey = (clinicId: string, week: string) => `dv:ops:late-notice:${clinicId}:${week}`;
export const LATE_NOTICE_TTL_S = 8 * 86_400;
/** The first-week notice: once per clinic (the first-week watchdog looks back 3 days). */
export const firstLateNoticeKey = (clinicId: string) => `dv:ops:first-late-notice:${clinicId}`;
export const FIRST_LATE_NOTICE_TTL_S = 30 * 86_400;

/**
 * Sends the clinic its "running late" email, guarded by the per-week marker
 * (and the caller's own). No store, no email: without the marker it could
 * not be sent only once. `queued` is asked only when the email will go
 * (it reads the queue). Never throws.
 *
 * A send that failed for a passing reason (the web app or Resend down: `retry`) is not tried
 * again by the next watchdog run (the marker is set) but handed to the dentvid-mail queue, which
 * retries it with backoff like the ready email and tells the owner after its last attempt. Before,
 * it was only logged: the dentist heard nothing and nobody knew. If even that hand-over fails, the
 * owner is told now (`onLost`).
 */
export async function noticeClinicOnce(
  store: OpsStore | null,
  notify: ClinicNotifier | undefined,
  clinicId: string,
  week: string,
  kind: DelayKind,
  queued: () => Promise<boolean>,
  opts: { retry?: DelayNoticeRetry; onLost?: (reason: string) => Promise<unknown> } = {},
): Promise<boolean> {
  if (!store) return false;
  if (!(await store.setNx(lateNoticeKey(clinicId, week), LATE_NOTICE_TTL_S).catch(() => false))) return false;
  const onItsWay = await queued().catch(() => false);
  const out = await (notify ?? defaultClinicNotifier())(clinicId, week, kind, { queued: onItsWay }).catch((e: Error) => ({ sent: false, retry: true, reason: e.message }) as NotifyOutcome);
  const log = out.sent ? logger.info.bind(logger) : logger.warn.bind(logger);
  log({ clinicId, week, kind, queued: onItsWay, reason: out.reason }, out.sent ? "dentvid: clinic told its week is late" : "dentvid: could not tell the clinic its week is late");
  if (!out.sent && out.retry) {
    const handed = await (opts.retry ?? queueDelayNoticeRetry)({ clinicId, week, kind, queued: onItsWay }).catch(() => false);
    if (handed) logger.warn({ clinicId, week, kind, reason: out.reason }, "dentvid: late notice handed to the mail queue to retry");
    else if (opts.onLost) await Promise.resolve(out.reason).then(opts.onLost).catch(() => {});
  }
  return out.sent;
}

/**
 * The dentvid-mail "delay-notice" job (R4): the retried "running late" email. Its backoff runs for
 * up to ~2.5 h, so it first checks that the week is still missing (review #10): a week delivered
 * meanwhile finishes quietly instead of telling the dentist "late" after "your videos are ready".
 * A read that fails throws (the job retries). A retryable send failure throws too.
 */
export async function runDelayNotice(job: DelayNoticeJob, deps: { weekMade: WatchDb["weekMade"]; notify?: ClinicNotifier }): Promise<NotifyOutcome> {
  const made = await deps.weekMade([job.clinicId], job.week);
  if (made.has(job.clinicId)) {
    logger.info({ clinicId: job.clinicId, week: job.week, kind: job.kind }, "dentvid: late notice dropped: the week was delivered meanwhile");
    return { sent: false, retry: false, reason: "week delivered meanwhile" };
  }
  const r = await (deps.notify ?? defaultClinicNotifier())(job.clinicId, job.week, job.kind, { queued: job.queued === true });
  if (!r.sent && r.retry) throw new Error(`late notice not sent: ${r.reason}`);
  return r;
}

/** The owner alert for a "running late" email that could not even be queued for a retry. */
export function lostNoticeAlert(alert: (a: OwnerAlert) => Promise<unknown>, clinic: () => Promise<ClinicRef>, week: string, kind: DelayKind) {
  return async (reason: string) => alert(alerts.delayNoticeFailed({ clinic: await clinic().catch(() => ({ id: "unknown" })), week, kind, attempts: 1, error: `${reason}; it could not be queued for a retry` }));
}

/* ------------------------------------------------------------ Monday */

export type DispatchCheck = { week: string; active: number; jobs: number; missing: string[]; requeued: number; alerted: boolean };

export async function checkMondayDispatch(deps: WatchDeps): Promise<DispatchCheck> {
  const now = deps.now ?? new Date();
  // The week the dispatch queued: on Saturday evening, the coming Monday's.
  const week = deliveryWeek(now);
  // A clinic that skipped this week is not expected to have a job (skip-weeks.ts).
  const skipped = (await deps.db.skipped?.(week).catch(() => new Set<string>())) ?? new Set<string>();
  const active = (await deps.db.activeClinicIds()).filter((id) => !skipped.has(id));
  const res: DispatchCheck = { week, active: active.length, jobs: 0, missing: [], requeued: 0, alerted: false };
  if (!active.length) return res;

  const marker = deps.store ? await deps.store.get(dispatchKey(week)).catch(() => null) : null;
  const ran = marker ? (JSON.parse(marker) as { jobs?: number }) : null;

  const noJob: string[] = [];
  for (const id of active) {
    const job = await deps.queue.getJob(weekJobId(id, week)).catch(() => null);
    if (job) res.jobs++;
    else noJob.push(id);
  }
  // A clinic whose week is already in the library (e.g. made before its job was cleaned up) is fine.
  const made = noJob.length ? await deps.db.weekMade(noJob, week) : new Set<string>();
  res.missing = noJob.filter((id) => !made.has(id));

  for (const id of res.missing) {
    try {
      // Late already: at the front of the batch, still behind anyone waiting right now.
      const data: WeekJobData = { clinicId: id, count: 5, week, batch: true };
      await deps.queue.add("week", data, { jobId: weekJobId(id, week), ...batchWeekJobOpts(0) });
      res.requeued++;
    } catch (e) {
      logger.error({ clinicId: id, err: (e as Error).message }, "dentvid: watchdog could not queue a week");
    }
  }

  // Spec: the dispatch did not run, or ran with zero jobs while clinics are active, or a clinic has no job.
  const reason = !ran ? "the dispatch never ran" : ran.jobs === 0 ? "the dispatch ran but queued zero jobs" : res.missing.length ? `${res.missing.length} clinic(s) had no job` : "";
  if (reason) {
    await deps.alert(alerts.dispatchMissing({ week, activeClinics: active.length, jobs: res.jobs, missing: res.missing.length, requeued: res.requeued, reason }));
    res.alerted = true;
  }
  logger.info({ ...res, missing: res.missing.length }, "dentvid: monday watchdog");
  return res;
}

/* ------------------------------------------------------------ first week */

export type FirstWeekCheck = { checked: number; requeued: string[]; alerted: string[]; /** Clinics emailed about their late week this run ("first-late", or "late" for one coming back). */ notified: string[] };

const MIN = 60_000;

export async function checkFirstWeeks(deps: WatchDeps): Promise<FirstWeekCheck> {
  const now = deps.now ?? new Date();
  const t = thresholds(deps.env ?? process.env);
  const res: FirstWeekCheck = { checked: 0, requeued: [], alerted: [], notified: [] };
  const since = new Date(now.getTime() - 3 * 86_400_000);

  // Payments from the events table, plus the web app's Redis markers (either may be missing).
  const paid = new Map<string, string>();
  const returning = new Set<string>();
  const add = (clinicId: string, paidAt: string, back?: boolean) => {
    if (!clinicId || Number.isNaN(Date.parse(paidAt)) || Date.parse(paidAt) < since.getTime()) return;
    const prev = paid.get(clinicId);
    if (!prev || paidAt > prev) {
      paid.set(clinicId, paidAt);
      if (back) returning.add(clinicId);
      else returning.delete(clinicId);
    }
  };
  // Unreadable (Liman down): the web app's Redis markers below still count, and the run fails at
  // the end so the cron's retries and its failure alert (job-failures.ts) see it. Never "no payments".
  let readError: Error | null = null;
  for (const p of await deps.db.firstPayments(since).catch((e: Error) => ((readError = e), []))) add(p.clinicId, p.paidAt, p.returning);
  if (deps.store) {
    for (const raw of await deps.store.list(PAID_LIST_KEY).catch(() => [] as string[])) {
      try {
        const p = JSON.parse(raw) as { clinicId: string; paidAt: string; returning?: boolean };
        add(p.clinicId, p.paidAt, p.returning === true);
      } catch {
        // ignore
      }
    }
  }

  for (const [clinicId, paidAt] of paid) {
    const minutes = Math.floor((now.getTime() - Date.parse(paidAt)) / MIN);
    if (minutes < t.firstWeekRequeueMin) continue;
    res.checked++;
    try {
      if (await deps.db.deliveredSince(clinicId, new Date(paidAt))) continue;
    } catch (e) {
      // Unreadable: not "nothing delivered". Left for the next run; the re-queue marker stays unused.
      readError = e as Error;
      continue;
    }
    if (!(await deps.db.isActive(clinicId))) continue;

    // Same week the web app queued at payment (web/src/lib/dentvid/week-job.ts).
    const week = deliveryWeek(new Date(paidAt));
    const data: WeekJobData = { clinicId, count: 5, week };
    // A clinic that already has this week's videos (made before it cancelled and came back,
    // or by the Monday run) is delivered: re-queuing would make the same week twice.
    let made: Set<string>;
    try {
      made = await deps.db.weekMade([clinicId], week);
    } catch (e) {
      // Unreadable: skip this run rather than re-queue a week that may be in the library, and keep
      // the once-per-payment marker for a run that can read it (H1).
      readError = e as Error;
      logger.error({ clinicId, week, err: (e as Error).message }, "dentvid: first-week watchdog could not read the week");
      continue;
    }
    if (made.has(clinicId)) continue;
    const id = weekJobId(clinicId, week);
    const job = await deps.queue.getJob(id).catch(() => null);
    const state = job ? await job.getState().catch(() => "unknown") : "missing";
    let requeued = false;
    // Once per payment: the marker makes a second watchdog run (or a second worker) a no-op.
    const fresh = deps.store ? await deps.store.setNx(`dv:ops:fw-requeue:${clinicId}:${paidAt}`, 7 * 86_400).catch(() => false) : false;
    if (fresh) {
      if (state === "missing") {
        await deps.queue.add("week", data, { jobId: id, ...FIRST_WEEK_JOB_OPTS });
        requeued = true;
      } else if (state === "failed" && job) {
        await job.retry("failed");
        requeued = true;
      } else if (state === "completed") {
        // Ran but left nothing usable (or skipped): a fresh run under its own fixed id.
        await deps.queue.add("week", data, { jobId: `${id}:requeue`, ...FIRST_WEEK_JOB_OPTS });
        requeued = true;
      } else if ((state === "waiting" || state === "prioritized") && job?.changePriority && job.opts?.priority !== DENTVID_PRIORITY.firstWeek) {
        // Still waiting behind other work (queued before priorities existed,
        // or as a batch week): to the front, without a second job.
        await job.changePriority({ priority: DENTVID_PRIORITY.firstWeek });
        requeued = true;
      }
      // active / delayed / already at the front: on its way — re-queuing would not make it faster.
      if (requeued) {
        res.requeued.push(clinicId);
        logger.warn({ clinicId, minutes, state }, "dentvid: first week re-queued");
      }
    }
    if (minutes >= t.firstWeekAlertMin) {
      const wasRequeued = requeued || (deps.store ? (await deps.store.get(`dv:ops:fw-requeue:${clinicId}:${paidAt}`).catch(() => null)) !== null : false);
      const r = await deps.alert(alerts.firstWeekLate({ clinic: await deps.db.clinic(clinicId), paidAt, minutes, requeued: wasRequeued, jobState: state, returning: returning.has(clinicId) }));
      if (r === "sent") res.alerted.push(clinicId);
      // The dentist was told "you can close this page": a calm note instead of silence.
      //   - A new clinic: once ever, in first-week words.
      //   - A clinic coming back from a pause is not new ("your first videos" would be wrong):
      //     the routine "running late" words, once for its comeback week. The delivery watchdog
      //     skips that week when the clinic came back after its deadline, so this is its only note.
      // Either way the shared per-week marker keeps it to one email with the delivery watchdog's.
      // "Queued and on its way" only when it is: this run re-queued it, or its job (or the
      // re-queue's fresh run) is waiting or running. A failed run used up its one re-queue.
      const back = returning.has(clinicId);
      const ours = back || (deps.store ? await deps.store.setNx(firstLateNoticeKey(clinicId), FIRST_LATE_NOTICE_TTL_S).catch(() => false) : false);
      const kind = back ? "late" : "first-late";
      const notice = { retry: deps.retryNotice, onLost: lostNoticeAlert(deps.alert, () => deps.db.clinic(clinicId), week, kind) };
      if (ours && (await noticeClinicOnce(deps.store, deps.notifyClinic, clinicId, week, kind, async () => requeued || (await weekOnItsWay(deps.queue, [id, `${id}:requeue`])), notice))) {
        res.notified.push(clinicId);
      }
    }
  }
  // A read that failed: the run did what it could; failing now lets the cron's retries and alert see it.
  if (readError) throw new Error(`first-week watchdog: Liman could not be read: ${(readError as Error).message}`);
  return res;
}

/* ------------------------------------------------------------ Liman */

/** firstPayments reads the window in pages of this size (review #11); PostgREST caps a page at 1000. */
export const FIRST_PAYMENTS_PAGE = 1000;
/**
 * Pages read at most (each up to FIRST_PAYMENTS_PAGE rows, fewer if the server caps it lower): far
 * beyond any real volume in the look-back window; past it the run fails loudly.
 */
export const FIRST_PAYMENTS_MAX_PAGES = 200;

export function supabaseWatchDb(db: SupabaseClient): WatchDb {
  return {
    async activeClinicIds() {
      // "*": admin_paused_at (0010) may not exist yet. A clinic the owner paused gets no
      // week from the dispatch, so it must not count as "missing" here either.
      return (await activeClinicRows<ClinicRow>(db)).filter(getsWeeks).map((r) => r.id);
    },
    async firstPayments(since) {
      // Renewals are payment_succeeded too, so the first/activated filter matters (H1). It runs here
      // in JS, not as a PostgREST .or() on props->> (review #11): that filter was never run against
      // Liman, and a wrong one fails every run or silently matches nothing. Instead every payment in
      // the window is read, page by page, so no number of renewals can push a new payer off a cap.
      const rows: { clinic_id: unknown; props: unknown; created_at: unknown }[] = [];
      let from = 0;
      for (let page = 0; ; page++) {
        if (page >= FIRST_PAYMENTS_MAX_PAGES) throw new Error(`activations: more than ${FIRST_PAYMENTS_MAX_PAGES} pages of payments since ${since.toISOString()}; not all could be read`);
        const { data, error } = await db
          .from("dentvid_events")
          .select("clinic_id, props, created_at")
          .eq("name", "payment_succeeded")
          .gte("created_at", since.toISOString())
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, from + FIRST_PAYMENTS_PAGE - 1);
        if (error) throw new Error(`activations: ${error.message}`);
        // Until an empty page, not a short one: Liman's PostgREST max-rows may be below the page size,
        // and then every page is "short" though more rows follow (re-review nit). The id tiebreak keeps
        // rows with the same created_at in one order across pages.
        if (!data?.length) break;
        rows.push(...data);
        from += data.length;
      }
      return rows
        .filter((r) => {
          const p = r.props as { first?: unknown; activated?: unknown } | null;
          return r.clinic_id && (p?.first === true || p?.activated === true);
        })
        .map((r) => ({
          clinicId: r.clinic_id as string,
          paidAt: new Date(r.created_at as string).toISOString(),
          returning: (r.props as { first?: unknown } | null)?.first !== true,
        }));
    },
    async deliveredSince(clinicId, since) {
      const { count, error } = await db
        .from("dentvid_items")
        .select("id", { count: "exact", head: true })
        .eq("clinic_id", clinicId)
        .eq("kind", "generated")
        .in("status", ["ready", "flagged"])
        .gte("created_at", since.toISOString());
      if (error) throw new Error(`delivered since: ${error.message}`);
      return (count ?? 0) > 0;
    },
    async weekMade(clinicIds, week) {
      // Only a usable video counts (B1), as in lastDelivered and jobs.ts usableInWeek: a week whose
      // videos the review all turned down is stored as "rejected" rows and the clinic has nothing.
      // Before, any row but a failed placeholder counted, so such a week was "delivered" and never re-made.
      const { data, error } = await db.from("dentvid_items").select("clinic_id").in("clinic_id", clinicIds).eq("kind", "generated").eq("week_of", week).in("status", ["ready", "flagged"]);
      if (error) throw new Error(`week made: ${error.message}`);
      const made = new Set((data ?? []).map((r) => r.clinic_id as string));
      // A week the clinic skipped (skip-weeks.ts, 0044) is settled too: nothing is owed for it, so the
      // first-week watchdog, the delivery watchdog and a retried "running late" email all leave it alone.
      // An unreadable list throws, like the read above: never "not skipped", which would re-queue the week.
      for (const id of await skippedAmong(db, clinicIds, week)) made.add(id);
      return made;
    },
    skipped: (week) => skippedClinics(db, week),
    async isActive(clinicId) {
      // Paused by the owner counts as not active: no re-queue, no "first week late" alert.
      const { data } = await db.from("dentvid_clinics").select("*").eq("id", clinicId).maybeSingle();
      const row = data as { plan?: string; admin_paused_at?: string | null } | null;
      return !!row && shouldRun({ plan: row.plan ?? "", admin_paused_at: row.admin_paused_at });
    },
    async clinic(clinicId) {
      const { data } = await db.from("dentvid_clinics").select("id, profile, plan_tier").eq("id", clinicId).maybeSingle();
      const p = ((data as { profile?: { name?: string; country?: string } } | null)?.profile ?? {}) as { name?: string; country?: string };
      return { id: clinicId, name: p.name ?? null, country: p.country ?? null, tier: (data as { plan_tier?: string } | null)?.plan_tier ?? null };
    },
  };
}
