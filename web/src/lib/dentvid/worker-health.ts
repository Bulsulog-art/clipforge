import type IORedis from "ioredis";
import { HEARTBEAT_KEY, lastDispatch, parseDispatch, parseHeartbeats, type HeartbeatView } from "./admin-system";

/**
 * Is the DentVideo worker doing its job? For an outside uptime monitor
 * (GET /api/health?worker=1): every other alarm runs inside the worker, so a
 * worker that died on a Friday night would stay silent through the weekend
 * and no week would be made.
 *
 * Unhealthy (503) when any of these holds:
 *   heartbeat  no heartbeat younger than 3 minutes (admin-system.ts) covers
 *              one of the roles dentvid (renders), dentvid-mail (emails,
 *              watchdogs) or crons; a dentvid beat must also take renders
 *              (render concurrency above 0)
 *   dispatch   from 60 minutes after the Saturday 18:00 UTC dispatch until
 *              21:00 UTC, the marker for the coming week is missing
 *              (dv:ops:dispatch:<monday>, worker schedule.ts). The dispatch
 *              job waits behind the one render already running and retries
 *              5 and 10 minutes apart, so its marker can be most of an hour
 *              late on a healthy box. After 21:00 the 19:30 dispatch watchdog
 *              (worker watchdog.ts) has queued whatever was missing and told
 *              the owner, without writing the marker: a red light kept up
 *              after that repair would hide the next real outage, so from
 *              then on the heartbeat and queue checks watch the batch.
 *   queue      the oldest waiting or prioritized dentvid job has waited more
 *              than 6 hours while none is active. Its wait starts when it
 *              became due: its add time plus its delay (a scheduler job is
 *              created a week ahead), or when its last attempt started (a
 *              retry), not when it was first added; or a dentvid job has been
 *              running (its current attempt) for more than 2 hours. A week
 *              takes minutes; a job that runs for hours holds the only render
 *              slot while its process still beats and renews its lock, so
 *              neither the heartbeat nor BullMQ's stall check would notice,
 *              and every clinic behind it would miss its Monday
 *   delivery   the hourly delivery watchdog's report (dv:ops:delivery, worker
 *              delivery.ts) is missing or older than 3 hours while a
 *              dentvid-mail worker has been up for more than 3 hours (R9). The
 *              heartbeat only says the process lives; a lost scheduler (Redis
 *              restored, a key removed) stopped the watchdogs in silence. A
 *              worker up for less than that may not have run it yet: no flapping
 *              on every restart.
 *   config     a configuration rule is broken (config-guard.ts): on the web
 *              app itself, judged from its own environment on every check,
 *              or on a worker, which reports its own problems in each
 *              heartbeat. Only fresh beats count, and a beat without the
 *              field (a worker older than the guard, or mid-deploy) is not
 *              judged, so a restart or a rolling deploy does not flap. The
 *              detail names the variables, never a value. Example: the
 *              worker's DODO_API_KEY without DODO_ENVIRONMENT=live, which sent
 *              a month of reconcile lookups to Dodo's test API (C-01)
 *   database   a head count on dentvid_clinics (Liman) fails
 *   Redis      cannot be read at all: none of the above can be known
 *
 * What it says names no hosts, keys, job ids or clinics: only which check
 * failed, in words, for the worker the roles that went quiet, and for config
 * the names of the environment variables to fix.
 */

export const WATCHED_ROLES = ["dentvid", "dentvid-mail", "crons"] as const;
export type WatchedRole = (typeof WATCHED_ROLES)[number];
/** After the Saturday dispatch, how long its marker may take to appear. */
export const DISPATCH_GRACE_MS = 60 * 60_000;
/** The dispatch is checked until Saturday 21:00 UTC (18:00 + 3 h), after the 19:30 dispatch watchdog. */
export const DISPATCH_WATCH_MS = 3 * 3_600_000;
/** A dentvid job waiting longer than this with nothing running means nothing is taking jobs. */
export const QUEUE_WAIT_MAX_MS = 6 * 3_600_000;
/**
 * A dentvid job whose current attempt has run longer than this is stuck. One week measured ~12 min
 * (docs/CAPACITY.md), a 30-minute recording well under an hour; 2 h leaves room for a slow box.
 */
export const ACTIVE_RUN_MAX_MS = 2 * 3_600_000;
/** Ids read from the queue for the oldest-job check (its oldest and its next to run). */
export const QUEUE_SAMPLE = 100;

/** The delivery report older than this (it is written every hour at :41) means the watchdog stopped. */
export const DELIVERY_REPORT_MAX_AGE_MS = 3 * 3_600_000;
/** …judged only once a dentvid-mail worker has been up this long (one that just started has not run it yet). */
export const DELIVERY_UPTIME_MIN_MS = 3 * 3_600_000;
export const DELIVERY_REPORT_KEY = "dv:ops:delivery";

export type Check = { ok: boolean; detail?: string };
export type WorkerHealth = {
  ok: boolean;
  checks: { heartbeat: Check; dispatch: Check; queue: Check; delivery: Check; config: Check; database: Check };
};

/** The most the config check says: the endpoint is public and its body should stay small. */
export const CONFIG_DETAIL_MAX = 1200;

/**
 * The config check: the web app's own problems (config-guard.ts configProblems, as lines) plus
 * those every fresh worker heartbeat carries. Stale beats and beats without the field are skipped.
 */
export function configCheck(webProblems: string[], beats: HeartbeatView[]): Check {
  const worker = [...new Set(beats.filter((b) => !b.stale).flatMap((b) => b.config ?? []))];
  const lines = [...webProblems.map((l) => `web: ${l}`), ...worker.map((l) => `worker: ${l}`)];
  if (!lines.length) return { ok: true };
  const detail = lines.join("; ");
  return { ok: false, detail: detail.length > CONFIG_DETAIL_MAX ? `${detail.slice(0, CONFIG_DETAIL_MAX)}…` : detail };
}

/** What the checks read from Redis; null when Redis could not be read. */
export type WorkerState = {
  heartbeats: HeartbeatView[];
  /** The raw dispatch marker of the most recent Saturday batch. */
  dispatchMarker: string | null;
  /** Epoch ms since which the longest-waiting dentvid job has waited (waitingSince), null when none waits. */
  oldestWaitingAt: number | null;
  active: number;
  /** Epoch ms when the longest-running active dentvid job's current attempt started (processedOn), null when none is known. */
  longestActiveSince?: number | null;
  /** Epoch ms of the delivery watchdog's last report (its `at`); null when there is none; undefined when not read. */
  deliveryReportAt?: number | null;
};

/** The watched roles that no fresh heartbeat covers. */
export function quietRoles(beats: HeartbeatView[]): WatchedRole[] {
  const fresh = beats.filter((b) => !b.stale);
  return WATCHED_ROLES.filter(
    (role) =>
      !fresh.some(
        // A process with the dentvid role but no render slots (DENTVID_RENDER_CONCURRENCY=0) makes no videos.
        (b) => b.roles.includes(role) && (role !== "dentvid" || b.renderConcurrency === null || b.renderConcurrency > 0),
      ),
  );
}

/**
 * The delivery watchdog check (R9): its report must be younger than DELIVERY_REPORT_MAX_AGE_MS, once
 * the longest-running fresh dentvid-mail process has been up for DELIVERY_UPTIME_MIN_MS. Unknown
 * uptime or no such process: not judged here (the heartbeat check already reports a quiet role).
 */
export function deliveryCheck(state: Pick<WorkerState, "heartbeats" | "deliveryReportAt">, now: Date): Check {
  if (state.deliveryReportAt === undefined) return { ok: true };
  const uptimes = state.heartbeats.filter((b) => !b.stale && b.roles.includes("dentvid-mail") && typeof b.uptimeSec === "number").map((b) => b.uptimeSec! * 1000);
  if (!uptimes.length || Math.max(...uptimes) <= DELIVERY_UPTIME_MIN_MS) return { ok: true };
  if (state.deliveryReportAt === null) return { ok: false, detail: "the delivery watchdog has not reported" };
  const age = now.getTime() - state.deliveryReportAt;
  return age > DELIVERY_REPORT_MAX_AGE_MS ? { ok: false, detail: `the delivery watchdog last reported ${(age / 3_600_000).toFixed(1)} h ago` } : { ok: true };
}

export function judgeWorkerHealth(state: WorkerState | null, database: Check, now: Date, webConfigProblems: string[] = []): WorkerHealth {
  if (!state) {
    const down = { ok: false, detail: "redis unreachable" };
    // The web app's own configuration needs no Redis: still judged. The worker's cannot be known.
    return { ok: false, checks: { heartbeat: down, dispatch: down, queue: down, delivery: down, config: configCheck(webConfigProblems, []), database } };
  }
  const quiet = quietRoles(state.heartbeats);
  const heartbeat: Check = quiet.length ? { ok: false, detail: `no fresh heartbeat for: ${quiet.join(", ")}` } : { ok: true };

  const last = lastDispatch(now);
  const since = now.getTime() - last.at.getTime();
  const due = since >= DISPATCH_GRACE_MS && since < DISPATCH_WATCH_MS;
  const dispatch: Check = !due || parseDispatch(state.dispatchMarker) ? { ok: true } : { ok: false, detail: "the weekly dispatch has not run" };

  const waitedMs = state.oldestWaitingAt === null ? 0 : now.getTime() - state.oldestWaitingAt;
  const runningMs = state.longestActiveSince == null ? 0 : now.getTime() - state.longestActiveSince;
  const queue: Check =
    state.active === 0 && waitedMs > QUEUE_WAIT_MAX_MS
      ? { ok: false, detail: `a job has waited ${(waitedMs / 3_600_000).toFixed(1)} h with none running` }
      : state.active > 0 && runningMs > ACTIVE_RUN_MAX_MS
        ? { ok: false, detail: `a job has been running for ${(runningMs / 3_600_000).toFixed(1)} h` }
        : { ok: true };

  const delivery = deliveryCheck(state, now);
  const config = configCheck(webConfigProblems, state.heartbeats);
  return { ok: heartbeat.ok && dispatch.ok && queue.ok && delivery.ok && config.ok && database.ok, checks: { heartbeat, dispatch, queue, delivery, config, database } };
}

/**
 * Since when a job in the wait or prioritized list has been waiting, from its
 * BullMQ hash fields: the later of when it became due (timestamp + opts.delay;
 * BullMQ sets the hash's own "delay" to 0 when it promotes a delayed job, the
 * opts keep it) and when its last attempt started (processedOn, for a retry
 * back from its backoff). Null when the hash has no usable timestamp.
 */
export function waitingSince(fields: { timestamp?: unknown; opts?: unknown; processedOn?: unknown }): number | null {
  const ts = Number(fields.timestamp);
  if (!Number.isFinite(ts) || ts <= 0) return null;
  let delay = 0;
  if (typeof fields.opts === "string") {
    try {
      const d = Number((JSON.parse(fields.opts) as { delay?: unknown } | null)?.delay);
      if (Number.isFinite(d) && d > 0) delay = d;
    } catch {
      // Unreadable options: the add time is the best guess.
    }
  }
  const started = Number(fields.processedOn);
  return Math.max(ts + delay, Number.isFinite(started) && started > 0 ? started : 0);
}

type Reply = [Error | null, unknown];

async function ready(r: IORedis): Promise<boolean> {
  if (r.status === "ready") return true;
  await new Promise<void>((resolve) => {
    const onReady = () => {
      clearTimeout(t);
      resolve();
    };
    // Gone on a timeout too: a Redis that stays down must not collect one listener per health check.
    const t = setTimeout(() => {
      r.off("ready", onReady);
      resolve();
    }, 800);
    r.once("ready", onReady);
  });
  return (r.status as string) === "ready";
}

const value = (reply: Reply | undefined) => {
  if (!reply || reply[0]) throw reply?.[0] ?? new Error("missing reply");
  return reply[1];
};

/** Reads what judgeWorkerHealth needs (read-only). Throws when Redis does not answer. */
export async function readWorkerState(redis: IORedis, now: Date): Promise<WorkerState> {
  if (!(await ready(redis))) throw new Error("redis not ready");
  const p = redis.pipeline();
  p.hgetall(HEARTBEAT_KEY);
  p.get(`dv:ops:dispatch:${lastDispatch(now).week}`);
  p.llen("bull:dentvid:active");
  // BullMQ pushes new jobs on the left of the wait list and takes them from the right: the oldest are last.
  p.lrange("bull:dentvid:wait", -QUEUE_SAMPLE, -1);
  // Prioritized jobs in the order they will run; the weekly batch is queued all at once.
  p.zrange("bull:dentvid:prioritized", 0, QUEUE_SAMPLE - 1);
  // The jobs running now (one per render slot), for how long their current attempt has run.
  p.lrange("bull:dentvid:active", 0, QUEUE_SAMPLE - 1);
  // The hourly delivery watchdog's report (worker delivery.ts), for when it last ran.
  p.get(DELIVERY_REPORT_KEY);
  const res = ((await p.exec()) ?? []) as Reply[];
  const heartbeats = parseHeartbeats(value(res[0]) as Record<string, string> | null, now);
  const dispatchMarker = (value(res[1]) as string | null) ?? null;
  const active = Number(value(res[2]) ?? 0) || 0;
  const ids = [...new Set([...((value(res[3]) as string[] | null) ?? []), ...((value(res[4]) as string[] | null) ?? [])])];
  // Optional reply: a Redis or fake without it still answers the other checks.
  const activeIds = [...new Set(((res[5] && !res[5][0] ? res[5][1] : null) as string[] | null) ?? [])];
  // Optional too: without the reply the delivery check is not judged (undefined).
  const deliveryReportAt = res[6] && !res[6][0] ? reportAt(res[6][1] as string | null) : undefined;

  let oldestWaitingAt: number | null = null;
  let longestActiveSince: number | null = null;
  if (ids.length || activeIds.length) {
    const q = redis.pipeline();
    for (const id of ids) q.hmget(`bull:dentvid:${id}`, "timestamp", "opts", "processedOn");
    for (const id of activeIds) q.hget(`bull:dentvid:${id}`, "processedOn");
    const replies = ((await q.exec()) ?? []) as Reply[];
    for (const [err, reply] of replies.slice(0, ids.length)) {
      if (err || !Array.isArray(reply)) continue;
      const [timestamp, opts, processedOn] = reply as (string | null)[];
      const t = waitingSince({ timestamp, opts, processedOn });
      if (t !== null && (oldestWaitingAt === null || t < oldestWaitingAt)) oldestWaitingAt = t;
    }
    for (const [err, reply] of replies.slice(ids.length)) {
      const started = err ? NaN : Number(reply);
      if (Number.isFinite(started) && started > 0 && (longestActiveSince === null || started < longestActiveSince)) longestActiveSince = started;
    }
  }
  return { heartbeats, dispatchMarker, oldestWaitingAt, active, longestActiveSince, deliveryReportAt };
}

/** The report's `at` in epoch ms; null when there is no report or it cannot be read (written by our own worker: unreadable is not "fine"). */
function reportAt(raw: string | null): number | null {
  if (!raw) return null;
  try {
    const t = Date.parse((JSON.parse(raw) as { at?: string }).at ?? "");
    return Number.isFinite(t) ? t : null;
  } catch {
    return null;
  }
}

/**
 * The last judged result, for HEALTH_CACHE_MS: a monitor (or anyone) asking
 * more often costs no reads at all, and is answered before the rate limit, so
 * someone sharing the monitor's address cannot turn its checks into 429s.
 */
export const HEALTH_CACHE_MS = 15_000;
let cached: { at: number; health: WorkerHealth } | null = null;

export function cachedWorkerHealth(now: Date): WorkerHealth | null {
  if (!cached) return null;
  const age = now.getTime() - cached.at;
  return age >= 0 && age < HEALTH_CACHE_MS ? cached.health : null;
}

export function rememberWorkerHealth(now: Date, health: WorkerHealth): void {
  cached = { at: now.getTime(), health };
}

/** For tests. */
export function _resetWorkerHealthCache(): void {
  cached = null;
}
