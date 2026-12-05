import { logger } from "../logger.js";
import { DISPATCH_SCHEDULE } from "./schedule.js";
import { LIFECYCLE_SCHEDULE } from "./lifecycle.js";
import { FIRST_WEEK_SCHEDULE, WATCHDOG_SCHEDULE } from "./watchdog.js";
import { DIGEST_SCHEDULE } from "./digest.js";
import { DELIVERY_SCHEDULE } from "./delivery.js";
import { RECONCILE_SCHEDULE } from "./reconcile.js";
import { RETENTION_SCHEDULE } from "./retention.js";
import { MONITOR_SCHEDULE } from "./synthetic.js";
import { CRON_JOB_OPTS } from "./job-failures.js";

/**
 * Every repeatable DentVideo job, in one list (R9). index.ts used to create them once at start-up:
 * a scheduler lost afterwards (Redis restored from an old snapshot, a FLUSH, a key removed by hand)
 * stayed lost until the next deploy, and with it the Saturday dispatch or the hourly delivery
 * watchdog that would have noticed. Now they are created at start-up and again every hour from the
 * heartbeat. The hourly pass only re-creates a scheduler that getJobScheduler reports missing:
 * BullMQ's upsert removes the scheduler's current job when it is still waiting or delayed and
 * adds the next slot from now, so an unconditional hourly upsert could drop a due run (the
 * Saturday dispatch waiting behind renders, a watchdog behind another mail job). At start-up the
 * upsert is unconditional, as before.
 */

export type SchedulerQueueName = "dentvid" | "dentvid-mail" | "crons";
export type Schedule = { pattern: string; tz: string };
export type SchedulerEntry = { queue: SchedulerQueueName; id: string; schedule: Schedule; name: string; opts?: Record<string, unknown> };
export type SchedulerQueue = {
  upsertJobScheduler(id: string, repeat: Schedule, template: { name: string; data: unknown; opts?: Record<string, unknown> }): Promise<unknown>;
  getJobScheduler(id: string): Promise<unknown>;
  /** BullMQ Queue.getJob: is the scheduler's next run still there (a scheduler record without its job never fires)? */
  getJob?(id: string): Promise<unknown>;
};

/** The id BullMQ (5.x JobScheduler.getSchedulerNextJobId) gives a scheduler's next run. */
export const schedulerNextJobId = (schedulerId: string, next: number) => `repeat:${schedulerId}:${next}`;

/** The schedulers this process owns, by its roles (roles.ts) and env, exactly as index.ts created them before. */
export function schedulerPlan(roles: ReadonlySet<string>, env: Record<string, string | undefined> = process.env): SchedulerEntry[] {
  const out: SchedulerEntry[] = [];
  if (env.DENTVID_SUPABASE_URL && roles.has("dentvid-mail")) {
    out.push({ queue: "dentvid", id: "dentvid-monday", schedule: DISPATCH_SCHEDULE, name: "dispatch", opts: CRON_JOB_OPTS });
    for (const [id, schedule, name] of [
      ["dentvid-lifecycle", LIFECYCLE_SCHEDULE, "lifecycle"],
      ["dentvid-watchdog-monday", WATCHDOG_SCHEDULE, "watchdog-monday"],
      ["dentvid-watchdog-first-week", FIRST_WEEK_SCHEDULE, "watchdog-first-week"],
      ["dentvid-watchdog-delivery", DELIVERY_SCHEDULE, "watchdog-delivery"],
      ["dentvid-digest", DIGEST_SCHEDULE, "digest"],
      ["dentvid-billing-reconcile", RECONCILE_SCHEDULE, "billing-reconcile"],
      ["dentvid-retention", RETENTION_SCHEDULE, "retention"],
    ] as const) {
      out.push({ queue: "dentvid-mail", id, schedule, name, opts: CRON_JOB_OPTS });
    }
  }
  if (roles.has("crons") && env.DENTVIDEO_MONITOR !== "off") out.push({ queue: "crons", id: "dentvid-synthetic-monitor", schedule: MONITOR_SCHEDULE, name: "synthetic-monitor" });
  return out;
}

/**
 * Create every scheduler of the plan (`onlyMissing`: only those BullMQ does not have, the hourly
 * pass). Never throws: one that fails is logged and named in the result, and the next hourly call
 * tries it again. A scheduler whose lookup fails is left alone (an upsert could drop its due job).
 */
export async function ensureSchedulers(
  queues: Record<SchedulerQueueName, SchedulerQueue>,
  plan: SchedulerEntry[],
  opts: { onlyMissing?: boolean } = {},
): Promise<{ ok: string[]; failed: string[]; created: string[] }> {
  const res = { ok: [] as string[], failed: [] as string[], created: [] as string[] };
  for (const s of plan) {
    try {
      if (opts.onlyMissing) {
        const q = queues[s.queue];
        const found = (await q.getJobScheduler(s.id)) as { next?: number } | null | undefined;
        // Present, and its next run is still queued (or the lookup cannot tell): left alone. A record
        // whose next job was removed (by hand in a dashboard, an eviction) would never fire again:
        // it is upserted like a missing one (re-review nit).
        const nextGone = !!found && typeof found.next === "number" && !!q.getJob && !(await q.getJob(schedulerNextJobId(s.id, found.next)));
        if (found && !nextGone) {
          res.ok.push(s.id);
          continue;
        }
        if (nextGone) logger.error({ id: s.id, next: found!.next }, "dentvid: a job scheduler had lost its next job; repairing it");
      }
      await queues[s.queue].upsertJobScheduler(s.id, s.schedule, { name: s.name, data: {}, ...(s.opts ? { opts: s.opts } : {}) });
      res.ok.push(s.id);
      res.created.push(s.id);
      if (opts.onlyMissing) logger.error({ id: s.id }, "dentvid: a job scheduler was missing and has been re-created");
    } catch (e) {
      res.failed.push(s.id);
      logger.error({ err: (e as Error).message, id: s.id }, "dentvid: scheduler setup failed");
    }
  }
  return res;
}
