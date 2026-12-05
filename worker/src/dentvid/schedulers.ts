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
 * heartbeat. BullMQ's upsertJobScheduler is idempotent: the same id and pattern keep the one
 * scheduler and its next run, so repeating it never doubles a job.
 */

export type SchedulerQueueName = "dentvid" | "dentvid-mail" | "crons";
export type Schedule = { pattern: string; tz: string };
export type SchedulerEntry = { queue: SchedulerQueueName; id: string; schedule: Schedule; name: string; opts?: Record<string, unknown> };
export type SchedulerQueue = { upsertJobScheduler(id: string, repeat: Schedule, template: { name: string; data: unknown; opts?: Record<string, unknown> }): Promise<unknown> };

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
 * Create (or keep) every scheduler of the plan. Never throws: one that fails is logged and named
 * in the result, and the next hourly call tries it again.
 */
export async function ensureSchedulers(queues: Record<SchedulerQueueName, SchedulerQueue>, plan: SchedulerEntry[]): Promise<{ ok: string[]; failed: string[] }> {
  const res = { ok: [] as string[], failed: [] as string[] };
  for (const s of plan) {
    try {
      await queues[s.queue].upsertJobScheduler(s.id, s.schedule, { name: s.name, data: {}, ...(s.opts ? { opts: s.opts } : {}) });
      res.ok.push(s.id);
    } catch (e) {
      res.failed.push(s.id);
      logger.error({ err: (e as Error).message, id: s.id }, "dentvid: scheduler setup failed");
    }
  }
  return res;
}
