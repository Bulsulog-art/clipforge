import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import IORedis from "ioredis";
import { LIMITS, clientIp } from "@/lib/rate-limit";
import { limiterRedis, rateLimited } from "@/lib/rate-limit-server";
import { dvAdmin } from "@/lib/dentvid/supabase";
import { configProblems, problemLines } from "@/lib/dentvid/config-guard";
import { cachedWorkerHealth, judgeWorkerHealth, readWorkerState, rememberWorkerHealth, type Check, type WorkerHealth, type WorkerState } from "@/lib/dentvid/worker-health";

/**
 * GET /api/health           — shallow check (200 OK, used by Coolify)
 * GET /api/health?deep=1    — exercises each backing service in turn
 * GET /api/health?worker=1  — is the DentVideo worker doing its job, and are
 *                             web and worker configured right? 503 when
 *                             not (lib/dentvid/worker-health.ts): for an
 *                             outside uptime monitor, since every other alarm
 *                             runs inside the worker itself
 *
 * The shallow check stays fast (no I/O) so an uptime monitor pinging
 * every 30s doesn't add load. The deep check is what you wire to
 * pagerduty / status-page; it returns a 200 with subsystem detail
 * even when one piece is down so the status page can colour-code per
 * service instead of "everything is broken".
 *
 * Each subsystem has a 2.5s per-call timeout — total worst-case
 * latency ≤ 10s.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  if (url.searchParams.get("worker") === "1") return workerCheck(req);
  const deep = url.searchParams.get("deep") === "1"
    || url.pathname.endsWith("/deep");

  if (!deep) {
    return NextResponse.json({ ok: true, ts: Date.now() });
  }
  // The deep check calls Supabase, Redis, Anthropic and ElevenLabs: not for anyone to hammer.
  const limited = await rateLimited([{ key: `rl:health:ip:${clientIp(req.headers)}`, rule: LIMITS.healthDeepIp }], () => "too many requests");
  if (limited) return limited;

  const results = await Promise.all([
    checkSupabase(),
    checkRedis(),
    ...(process.env.ANTHROPIC_API_KEY ? [checkAnthropic()] : []),
    ...(process.env.ELEVENLABS_API_KEY ? [checkElevenLabs()] : []),
  ]);
  const subsystems = Object.fromEntries(results.map((r) => [r.name, r]));
  const allOk = results.every((r) => r.ok);

  return NextResponse.json({
    ok: allOk,
    ts: Date.now(),
    subsystems,
  }, { status: 200 });   // always 200 — deep check is informational
}

/**
 * The worker check: heartbeats, the Saturday dispatch, the render queue, the
 * configuration rules of web and worker (lib/dentvid/config-guard.ts) and
 * Liman. A fresh result (15 s) is answered from memory without any read;
 * otherwise it reads Redis and Liman, rate-limited like the deep check.
 * 200 or 503; the body names only the checks (and, for config, environment
 * variable names), never a host, key, value or clinic.
 */
async function workerCheck(req: Request) {
  const now = new Date();
  const fresh = cachedWorkerHealth(now);
  if (fresh) return workerReply(fresh, now);
  const limited = await rateLimited([{ key: `rl:health:worker:ip:${clientIp(req.headers)}`, rule: LIMITS.healthDeepIp }], () => "too many requests");
  if (limited) return limited;
  const [state, database] = await Promise.all([readWorker(now), checkLiman()]);
  // The web app's own configuration rules (pure, no I/O); the worker's arrive in its heartbeats.
  const health = judgeWorkerHealth(state, database, now, problemLines(configProblems("web", process.env)));
  rememberWorkerHealth(now, health);
  return workerReply(health, now);
}

function workerReply(health: WorkerHealth, now: Date) {
  return NextResponse.json(
    { ok: health.ok, ts: now.getTime(), checks: health.checks },
    { status: health.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}

async function readWorker(now: Date): Promise<WorkerState | null> {
  try {
    const redis = limiterRedis();
    if (!redis) return null;
    return await withTimeout(readWorkerState(redis, now), 2500);
  } catch (e) {
    probeError(e);
    return null;
  }
}

/** A head count on dentvid_clinics: Liman answers and the table is there. */
async function checkLiman(): Promise<Check> {
  try {
    const probe = Promise.resolve(dvAdmin().from("dentvid_clinics").select("id", { count: "exact", head: true }).limit(1));
    const { error } = await withTimeout(probe, 2500);
    if (error) throw new Error(error.message);
    return { ok: true };
  } catch (e) {
    return { ok: false, detail: probeError(e) };
  }
}

type Probe = { name: string; ok: boolean; latencyMs: number; detail?: string };

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout after ${ms}ms`)), ms);
    p.then((v) => { clearTimeout(t); resolve(v); },
           (e) => { clearTimeout(t); reject(e); });
  });
}

async function checkSupabase(): Promise<Probe> {
  const start = Date.now();
  try {
    const svc = createServiceClient();
    // Tiny head request — counts rows without pulling any data. If RLS
    // or auth is broken this returns an error fast. The filter builder
    // is awaitable but not a real Promise<T> until .then() fires, so we
    // wrap it in a thenable to make withTimeout happy.
    const probe = Promise.resolve(
      svc.from("profiles").select("id", { head: true, count: "exact" }).limit(1),
    );
    await withTimeout(probe, 2500);
    return { name: "supabase", ok: true, latencyMs: Date.now() - start };
  } catch (e) {
    return {
      name: "supabase", ok: false, latencyMs: Date.now() - start,
      // Not the raw message: this endpoint is public, and errors can name hosts.
      detail: probeError(e),
    };
  }
}

async function checkRedis(): Promise<Probe> {
  const start = Date.now();
  const url = process.env.REDIS_URL;
  if (!url) {
    return { name: "redis", ok: false, latencyMs: 0, detail: "REDIS_URL not set" };
  }
  // Use a one-shot client so the health route doesn't keep a long-lived
  // connection. Connection pool for the actual queue lives in lib/queue.ts.
  const client = new IORedis(url, {
    maxRetriesPerRequest: 1,
    connectTimeout: 2500,
    lazyConnect: true,
  });
  try {
    await withTimeout(client.connect(), 2500);
    const pong = await withTimeout(client.ping(), 1500);
    return {
      name: "redis", ok: pong === "PONG", latencyMs: Date.now() - start,
      detail: pong === "PONG" ? undefined : `unexpected reply: ${pong}`,
    };
  } catch (e) {
    return {
      name: "redis", ok: false, latencyMs: Date.now() - start,
      // Not the raw message: this endpoint is public, and errors can name hosts.
      detail: probeError(e),
    };
  } finally {
    client.disconnect();
  }
}

/**
 * Anthropic (the worker's text provider: scripts, reviews, captions). Listed
 * only where a key is set, so a web app without one is not reported as down.
 * GET /v1/models is free. OpenAI is no longer probed: nothing uses it since
 * 2026-12-01.
 */
async function checkAnthropic(): Promise<Probe> {
  const start = Date.now();
  try {
    const res = await withTimeout(
      fetch("https://api.anthropic.com/v1/models", {
        headers: { "x-api-key": process.env.ANTHROPIC_API_KEY ?? "", "anthropic-version": "2023-06-01" },
      }),
      2500,
    );
    return {
      name: "anthropic", ok: res.ok, latencyMs: Date.now() - start,
      detail: res.ok ? undefined : `HTTP ${res.status}`,
    };
  } catch (e) {
    return { name: "anthropic", ok: false, latencyMs: Date.now() - start, detail: probeError(e) };
  }
}

/**
 * ElevenLabs (the worker's narration and transcription fallback). Listed only
 * where a key is set, like Anthropic. GET /v1/models is free (no characters).
 */
async function checkElevenLabs(): Promise<Probe> {
  const start = Date.now();
  try {
    const res = await withTimeout(
      fetch("https://api.elevenlabs.io/v1/models", {
        headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY ?? "" },
      }),
      2500,
    );
    return {
      name: "elevenlabs", ok: res.ok, latencyMs: Date.now() - start,
      detail: res.ok ? undefined : `HTTP ${res.status}`,
    };
  } catch (e) {
    return { name: "elevenlabs", ok: false, latencyMs: Date.now() - start, detail: probeError(e) };
  }
}

function probeError(e: unknown): string {
  const msg = (e as Error)?.message ?? String(e);
  console.warn("[health] probe failed", msg);
  return /timeout/i.test(msg) ? "timeout" : "unreachable";
}
