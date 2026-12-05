import type IORedis from "ioredis";
import { logger } from "../logger.js";
import { batchWeekJobOpts, FIRST_WEEK_JOB_OPTS, RECORDING_JOB_OPTS } from "./job-options.js";
import type { RefusalReason, SpendGuard, SpendOp } from "./spend-guard.js";
import type { Preflight } from "./provider-health.js";

/**
 * Parked dentvid jobs: a week or a recording the spend guard refused, a week
 * whose provider pre-flight failed (R2: "provider_down"), and a Practice
 * week's extras the guard refused (R3: op "practice"). They are kept in one
 * Redis hash (field = BullMQ job id) and retried by resumeParked every 15
 * minutes once the guard has room again (and, for provider_down, once the
 * pre-flight passes) — so a paying clinic's Monday week is delayed, never
 * silently dropped. After 7 days a parked job is dropped and the owner told.
 */

export const PARKED_KEY = "dv:parked";
export const PARK_MAX_AGE_MS = 7 * 24 * 3600 * 1000;
/**
 * A week parked as provider_down this long is still waiting on the provider (a long outage, a
 * top-up nobody made): the week is marked delayed and the owner told, once (`overdueAt`). It stays
 * parked, so it still runs by itself when the provider is back (re-review: pre-flight parks no
 * longer count against jobs.ts PROVIDER_DOWN_PARKS, so this is what surfaces a long outage).
 */
export const PROVIDER_DOWN_OVERDUE_MS = 24 * 3600 * 1000;

/** Why a job is parked: a spend-guard refusal, or the providers refusing before the week spent (R2). */
export type ParkReason = RefusalReason | "provider_down";

export type ParkedJob = {
  jobId: string;
  name: "week" | "recording";
  data: { clinicId: string } & Record<string, unknown>;
  reason: ParkReason;
  parkedAt: string;
  /**
   * The budget the resumed run needs on top of its own (`name`): "practice" for a Practice week's
   * extras (jobs.ts R3), checked as well before it is resumed. Unset: only `name`'s.
   */
  also?: Extract<SpendOp, "practice">;
  /** When the owner was told a provider_down week is overdue (PROVIDER_DOWN_OVERDUE_MS); set once. */
  overdueAt?: string;
};

export interface ParkStore {
  put(p: ParkedJob): Promise<void>;
  all(): Promise<ParkedJob[]>;
  remove(jobId: string): Promise<void>;
}

export class RedisParkStore implements ParkStore {
  constructor(private r: IORedis) {}
  async put(p: ParkedJob) {
    if (this.r.status !== "ready") throw new Error(`redis ${this.r.status}`);
    await this.r.hset(PARKED_KEY, p.jobId, JSON.stringify(p));
  }
  async all() {
    const raw = await this.r.hgetall(PARKED_KEY);
    const out: ParkedJob[] = [];
    for (const v of Object.values(raw)) {
      try {
        out.push(JSON.parse(v) as ParkedJob);
      } catch {
        // ignore a corrupt entry
      }
    }
    return out;
  }
  async remove(jobId: string) {
    await this.r.hdel(PARKED_KEY, jobId);
  }
}

export class MemoryParkStore implements ParkStore {
  m = new Map<string, ParkedJob>();
  async put(p: ParkedJob) {
    this.m.set(p.jobId, p);
  }
  async all() {
    return [...this.m.values()];
  }
  async remove(jobId: string) {
    this.m.delete(jobId);
  }
}

/** The slice of a BullMQ Queue resumeParked needs. */
export type ResumeQueue = {
  getJob(id: string): Promise<{ getState(): Promise<string>; retry(state?: "failed" | "completed"): Promise<void> } | undefined | null>;
  add(name: string, data: unknown, opts: Record<string, unknown>): Promise<unknown>;
};

export async function resumeParked(
  store: ParkStore,
  queue: ResumeQueue,
  guard: SpendGuard,
  now = new Date(),
  /** A parked job given up on: the owner must hear (index.ts alerts and marks the week delayed). Never throws into the loop. */
  onDrop: (p: ParkedJob) => Promise<void> = async () => {},
  /** The providers' pre-flight (provider-health.ts), for weeks parked as "provider_down"; asked once per call. */
  preflight?: () => Promise<Preflight>,
  /** A provider_down week parked past PROVIDER_DOWN_OVERDUE_MS: mark it delayed and tell the owner (once). Never throws into the loop. */
  onOverdue: (p: ParkedJob) => Promise<void> = async () => {},
): Promise<{ resumed: number; dropped: number; waiting: number; overdue?: number }> {
  let pre: Preflight | null = null;
  let resumed = 0;
  let dropped = 0;
  let waiting = 0;
  let overdue = 0;
  for (const p of await store.all()) {
    if (now.getTime() - Date.parse(p.parkedAt) > PARK_MAX_AGE_MS) {
      logger.error({ jobId: p.jobId, reason: p.reason }, "dentvid: parked job dropped after 7 days");
      await store.remove(p.jobId);
      dropped++;
      // Before: only a log line — a paying clinic's week vanished without anyone being told.
      await onDrop(p).catch((e) => logger.error({ jobId: p.jobId, err: (e as Error).message }, "dentvid: parked drop alert failed"));
      continue;
    }
    if (p.reason === "provider_down" && !p.overdueAt && now.getTime() - Date.parse(p.parkedAt) > PROVIDER_DOWN_OVERDUE_MS) {
      // Marked first, so a failing alert is not repeated every 15 minutes (the alert has its own retry path).
      try {
        await store.put({ ...p, overdueAt: now.toISOString() });
        overdue++;
        await onOverdue(p).catch((e) => logger.error({ jobId: p.jobId, err: (e as Error).message }, "dentvid: overdue parked week alert failed"));
      } catch (e) {
        logger.error({ jobId: p.jobId, err: (e as Error).message }, "dentvid: could not mark a parked week overdue");
      }
    }
    // Only a check: the job reserves for real when it runs, against the same counters (a week's
    // runs count against the Monday it delivers, spend-guard.ts countersFor).
    const week = p.name === "week" && typeof p.data.week === "string" ? p.data.week : undefined;
    // A Practice week's extras (R3, `also`) reserve only the Practice budget when they run (jobs.ts).
    const d = p.also ? await guard.reserve(p.also, p.data.clinicId, { dryRun: true, now }) : await guard.reserve(p.name, p.data.clinicId, { dryRun: true, now, ...(week ? { week } : {}) });
    if (!d.ok) {
      waiting++;
      continue;
    }
    if (p.reason === "provider_down") {
      // Back on the queue only once the providers would take the week (the free check, R2).
      pre ??= preflight ? await preflight().catch(() => ({ ok: true }) as Preflight) : { ok: true };
      if (!pre.ok) {
        waiting++;
        continue;
      }
    }
    const job = await queue.getJob(p.jobId);
    if (job) {
      const state = await job.getState();
      if (state === "failed") await job.retry("failed");
      else if (state === "completed") await job.retry("completed");
      // waiting / active / delayed: already on its way
    } else {
      // Back with the priority it was queued with: a batch week behind anyone waiting, everything else in front.
      const opts = p.name === "week" ? ((p.data as { batch?: boolean }).batch ? batchWeekJobOpts(0) : FIRST_WEEK_JOB_OPTS) : RECORDING_JOB_OPTS;
      await queue.add(p.name, p.data, { jobId: p.jobId, ...opts });
    }
    await store.remove(p.jobId);
    resumed++;
  }
  if (resumed || dropped || overdue) logger.info({ resumed, dropped, waiting, overdue }, "dentvid: parked jobs");
  return { resumed, dropped, waiting, ...(overdue ? { overdue } : {}) };
}
