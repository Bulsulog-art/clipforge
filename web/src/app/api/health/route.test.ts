import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * GET /api/health?worker=1: an outside monitor's view of the DentVideo
 * worker. 503 when a role went quiet, the Saturday dispatch did not run, the
 * render queue is stuck (nothing running, or one job running for hours) or Liman does not answer; 200 otherwise. Never names
 * a host, key or clinic. Redis and Liman are fakes.
 */

type Hash = Record<string, string>;
const redis = {
  status: "ready" as string,
  hashes: new Map<string, Hash>(),
  strings: new Map<string, string>(),
  lists: new Map<string, string[]>(),
  zsets: new Map<string, string[]>(),
  down: false,
  once: vi.fn(),
  pipeline() {
    const ops: (() => unknown)[] = [];
    const self = this;
    const p = {
      hgetall: (k: string) => (ops.push(() => self.hashes.get(k) ?? {}), p),
      get: (k: string) => (ops.push(() => self.strings.get(k) ?? null), p),
      llen: (k: string) => (ops.push(() => (self.lists.get(k) ?? []).length), p),
      lrange: (k: string, start: number, stop: number) => {
        ops.push(() => {
          const l = self.lists.get(k) ?? [];
          const s = start < 0 ? Math.max(0, l.length + start) : start;
          const e = stop < 0 ? l.length + stop : stop;
          return l.slice(s, e + 1);
        });
        return p;
      },
      zrange: (k: string, start: number, stop: number) => (ops.push(() => (self.zsets.get(k) ?? []).slice(start, stop + 1)), p),
      hget: (k: string, f: string) => (ops.push(() => self.hashes.get(k)?.[f] ?? null), p),
      hmget: (k: string, ...fs: string[]) => (ops.push(() => fs.map((f) => self.hashes.get(k)?.[f] ?? null)), p),
      exec: async () => {
        if (self.down) throw new Error("connect ECONNREFUSED redis.internal.example:6379");
        return ops.map((op) => [null, op()]);
      },
    };
    return p;
  },
};

let limited = false;
let limiterCalls = 0;
vi.mock("@/lib/rate-limit-server", () => ({
  limiterRedis: () => redis,
  rateLimited: async () => (limiterCalls++, limited ? new Response(JSON.stringify({ error: "too many requests" }), { status: 429 }) : null),
}));

let limanError: string | null = null;
let limanThrows = false;
const limanQueries: { table: string; opts: unknown }[] = [];
vi.mock("@/lib/dentvid/supabase", () => ({
  dvAdmin: () => {
    if (limanThrows) throw new Error("DentVideo backend is not configured");
    return {
      from: (table: string) => ({
        select: (_c: string, opts: unknown) => {
          limanQueries.push({ table, opts });
          return { limit: async () => (limanError ? { count: null, error: { message: limanError } } : { count: 12, error: null }) };
        },
      }),
    };
  },
}));
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => ({}) }));

const { GET } = await import("./route");
const { _resetWorkerHealthCache, HEALTH_CACHE_MS } = await import("@/lib/dentvid/worker-health");

const CLINIC = "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d";
const HOST_MAIN = "bulsu-worker-main-7f9c";
const HOST_RENDER = "render-1.liman.internal";
// Sunday 29 Nov 2026, 09:00 UTC: the Saturday 28 Nov 18:00 dispatch was for Monday 30 Nov.
const SUNDAY = new Date("2026-11-29T09:00:00Z");
const DISPATCH_KEY = "dv:ops:dispatch:2026-11-30";

function beat(host: string, roles: string[], ageMs: number, renderConcurrency = 1) {
  return JSON.stringify({ host, pid: 7, version: "abc", startedAt: "2026-11-29T00:00:00Z", at: new Date(Date.now() - ageMs).toISOString(), uptimeSec: 60, roles, renderConcurrency });
}

function healthy() {
  redis.hashes.set("dv:worker:heartbeats", {
    [`${HOST_MAIN}:7`]: beat(HOST_MAIN, ["crons", "dentvid-mail", "generate", "publish"], 20_000, 0),
    [`${HOST_RENDER}:7`]: beat(HOST_RENDER, ["dentvid"], 40_000, 1),
  });
  redis.strings.set(DISPATCH_KEY, JSON.stringify({ at: "2026-11-28T18:00:02Z", jobs: 3, waves: 2, projectedLate: 0 }));
}

/** One check as a fresh read; `cached: true` lets the 15-second memory answer (the caching test). */
const get = (q = "?worker=1", { cached = false } = {}) => {
  if (!cached) _resetWorkerHealthCache();
  return GET(new Request(`https://dentvideo.com/api/health${q}`));
};
async function body(res: Response) {
  const text = await res.text();
  return { text, json: JSON.parse(text) as { ok: boolean; checks: Record<string, { ok: boolean; detail?: string }> } };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(SUNDAY);
  redis.hashes.clear();
  redis.strings.clear();
  redis.lists.clear();
  redis.zsets.clear();
  redis.down = false;
  redis.status = "ready";
  limited = false;
  limiterCalls = 0;
  _resetWorkerHealthCache();
  limanError = null;
  limanThrows = false;
  limanQueries.length = 0;
  vi.spyOn(console, "warn").mockImplementation(() => {});
  healthy();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("GET /api/health?worker=1", () => {
  it("every role beating, the dispatch done, the queue moving, Liman answering: 200", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const { json } = await body(res);
    expect(json.ok).toBe(true);
    expect(Object.values(json.checks).every((c) => c.ok)).toBe(true);
    // The Liman probe is a head count on the clinics table, nothing read.
    expect(limanQueries).toEqual([{ table: "dentvid_clinics", opts: { count: "exact", head: true } }]);
  });

  it("R9: the hourly delivery watchdog silent for more than 3 h on a worker up for more than 3 h: 503; fresh, or a worker just started: 200", async () => {
    // Before: a lost scheduler (Redis restored, a FLUSH) stopped the hourly watchdog with nothing
    // red anywhere; the worker beat and the queue looked idle.
    const longUp = (host: string, roles: string[], renderConcurrency: number) =>
      JSON.stringify({ host, pid: 7, version: "abc", startedAt: "2026-11-28T00:00:00Z", at: new Date(Date.now() - 20_000).toISOString(), uptimeSec: 5 * 3600, roles, renderConcurrency });
    const report = (agoMs: number) => JSON.stringify({ at: new Date(Date.now() - agoMs).toISOString(), payingClinics: 3 });
    redis.hashes.set("dv:worker:heartbeats", {
      [`${HOST_MAIN}:7`]: longUp(HOST_MAIN, ["crons", "dentvid-mail", "generate", "publish"], 0),
      [`${HOST_RENDER}:7`]: longUp(HOST_RENDER, ["dentvid"], 1),
    });
    redis.strings.set("dv:ops:delivery", report(4 * 3_600_000));
    let res = await get();
    expect(res.status).toBe(503);
    const { json } = await body(res);
    expect(json.checks.delivery).toEqual({ ok: false, detail: "the delivery watchdog last reported 4.0 h ago" });
    // Never reported at all, on a worker long up: 503 too.
    redis.strings.delete("dv:ops:delivery");
    res = await get();
    expect(res.status).toBe(503);
    // Reported 40 minutes ago: fine.
    redis.strings.set("dv:ops:delivery", report(40 * 60_000));
    expect((await get()).status).toBe(200);
    // A worker that started a minute ago has not had its first hourly run: not judged.
    healthy();
    redis.strings.delete("dv:ops:delivery");
    expect((await get()).status).toBe(200);
  });

  it("a stale dentvid heartbeat (the render server went quiet 4 minutes ago): 503, naming the role and not the host", async () => {
    redis.hashes.get("dv:worker:heartbeats")![`${HOST_RENDER}:7`] = beat(HOST_RENDER, ["dentvid"], 4 * 60_000);
    const res = await get();
    expect(res.status).toBe(503);
    const { json, text } = await body(res);
    expect(json.ok).toBe(false);
    expect(json.checks.heartbeat).toEqual({ ok: false, detail: "no fresh heartbeat for: dentvid" });
    expect(json.checks.dispatch.ok).toBe(true);
    for (const secret of [HOST_RENDER, HOST_MAIN, "render-1", "liman", "dv:", "bull:", CLINIC]) expect(text).not.toContain(secret);
  });

  it("each watched role counts: dentvid-mail or crons quiet is a 503 too, and a dentvid process without render slots does not cover renders", async () => {
    redis.hashes.set("dv:worker:heartbeats", { [`${HOST_MAIN}:7`]: beat(HOST_MAIN, ["crons", "dentvid", "dentvid-mail"], 10_000, 0) });
    let { json } = await body(await get());
    expect(json.checks.heartbeat.detail).toBe("no fresh heartbeat for: dentvid");
    redis.hashes.set("dv:worker:heartbeats", { [`${HOST_MAIN}:7`]: beat(HOST_MAIN, ["dentvid"], 10_000, 1) });
    ({ json } = await body(await get()));
    expect(json.checks.heartbeat.detail).toBe("no fresh heartbeat for: dentvid-mail, crons");
    // No heartbeat at all: the worker is down.
    redis.hashes.clear();
    const res = await get();
    expect(res.status).toBe(503);
    expect((await body(res)).json.checks.heartbeat.detail).toBe("no fresh heartbeat for: dentvid, dentvid-mail, crons");
  });

  it("past Saturday 19:00 UTC without the dispatch marker for the coming week: 503", async () => {
    vi.setSystemTime(new Date("2026-11-28T19:15:00Z"));
    healthy();
    redis.strings.clear();
    const res = await get();
    expect(res.status).toBe(503);
    const { json, text } = await body(res);
    expect(json.checks.dispatch).toEqual({ ok: false, detail: "the weekly dispatch has not run" });
    expect(text).not.toContain("2026-11-30");
    expect(text).not.toContain("dv:ops");
  });

  it("within 60 minutes of the dispatch the marker may still be on its way (it waits behind a running render and retries); at 19:01 it must be there", async () => {
    const at = async (iso: string, marker?: string) => {
      vi.setSystemTime(new Date(iso));
      healthy(); // heartbeats as fresh as the clock
      redis.strings.clear();
      // The previous week's marker is never what is asked for.
      redis.strings.set("dv:ops:dispatch:2026-11-23", JSON.stringify({ at: "2026-11-21T18:00:01Z", jobs: 3, waves: 2, projectedLate: 0 }));
      if (marker) redis.strings.set(DISPATCH_KEY, marker);
      return (await get()).status;
    };
    expect(await at("2026-11-28T18:50:00Z")).toBe(200);
    expect(await at("2026-11-28T18:59:00Z")).toBe(200);
    expect(await at("2026-11-28T19:01:00Z")).toBe(503);
    // A dispatch that ran late, with nothing to queue, is still a dispatch that ran.
    expect(await at("2026-11-28T19:01:00Z", JSON.stringify({ at: "2026-11-28T18:47:02Z", jobs: 0, waves: 0, projectedLate: 0 }))).toBe(200);
  });

  it("the missing marker is watched until Saturday 21:00 UTC: by then the 19:30 dispatch watchdog has queued the weeks, and a red light kept on would hide the next outage", async () => {
    const at = async (iso: string) => {
      vi.setSystemTime(new Date(iso));
      healthy(); // heartbeats as fresh as the clock
      redis.strings.clear();
      return (await get()).status;
    };
    expect(await at("2026-11-28T20:59:00Z")).toBe(503);
    expect(await at("2026-11-28T21:01:00Z")).toBe(200);
    expect(await at("2026-11-29T09:00:00Z")).toBe(200);
    expect(await at("2026-11-30T23:59:00Z")).toBe(200);
    expect(await at("2026-12-04T12:00:00Z")).toBe(200);
    // Next Saturday is watched again.
    expect(await at("2026-12-05T19:30:00Z")).toBe(503);
  });

  it("a dentvid job waiting more than 6 hours with none running: 503; the same wait behind a running render: 200", async () => {
    const old = SUNDAY.getTime() - 7 * 3_600_000;
    redis.zsets.set("bull:dentvid:prioritized", ["week:a:2026-11-30", "week:b:2026-11-30"]);
    redis.hashes.set("bull:dentvid:week:a:2026-11-30", { timestamp: String(SUNDAY.getTime() - 60_000), data: JSON.stringify({ clinicId: CLINIC }) });
    redis.hashes.set("bull:dentvid:week:b:2026-11-30", { timestamp: String(old) });
    let res = await get();
    expect(res.status).toBe(503);
    const { json, text } = await body(res);
    expect(json.checks.queue).toEqual({ ok: false, detail: "a job has waited 7.0 h with none running" });
    expect(text).not.toContain("week:");
    expect(text).not.toContain(CLINIC);
    redis.lists.set("bull:dentvid:active", ["week:c:2026-11-30"]);
    res = await get();
    expect(res.status).toBe(200);
  });

  it("a dentvid job whose current attempt has run more than 2 hours: 503 (a hung render holds the only slot); under 2 hours, or a retry just started: 200", async () => {
    const H = 3_600_000;
    redis.lists.set("bull:dentvid:active", ["week:a:2026-11-30"]);
    redis.hashes.set("bull:dentvid:week:a:2026-11-30", { timestamp: String(SUNDAY.getTime() - 5 * H), processedOn: String(SUNDAY.getTime() - 1.5 * H), data: JSON.stringify({ clinicId: CLINIC }) });
    expect((await get()).status).toBe(200);
    redis.hashes.set("bull:dentvid:week:a:2026-11-30", { timestamp: String(SUNDAY.getTime() - 5 * H), processedOn: String(SUNDAY.getTime() - 2.5 * H), data: JSON.stringify({ clinicId: CLINIC }) });
    const res = await get();
    expect(res.status).toBe(503);
    const { json, text } = await body(res);
    expect(json.checks.queue).toEqual({ ok: false, detail: "a job has been running for 2.5 h" });
    expect(text).not.toContain("week:");
    expect(text).not.toContain(CLINIC);
    // The same job back for its next attempt: processedOn is the new start.
    redis.hashes.set("bull:dentvid:week:a:2026-11-30", { timestamp: String(SUNDAY.getTime() - 5 * H), processedOn: String(SUNDAY.getTime() - 60_000) });
    expect((await get()).status).toBe(200);
  });

  it("the longest-running of several active jobs counts; an active job without a start time is not judged", async () => {
    const H = 3_600_000;
    redis.lists.set("bull:dentvid:active", ["a", "b", "c"]);
    redis.hashes.set("bull:dentvid:a", { processedOn: String(SUNDAY.getTime() - 10 * 60_000) });
    redis.hashes.set("bull:dentvid:b", { timestamp: String(SUNDAY.getTime() - 9 * H) });
    expect((await get()).status).toBe(200);
    redis.hashes.set("bull:dentvid:c", { processedOn: String(SUNDAY.getTime() - 3 * H) });
    const { json } = await body(await get());
    expect(json.checks.queue).toEqual({ ok: false, detail: "a job has been running for 3.0 h" });
  });

  it("the oldest job of the plain wait list counts too, and a short wait is fine", async () => {
    redis.lists.set("bull:dentvid:wait", ["new", "old"]);
    redis.hashes.set("bull:dentvid:new", { timestamp: String(SUNDAY.getTime() - 60_000) });
    redis.hashes.set("bull:dentvid:old", { timestamp: String(SUNDAY.getTime() - 5 * 3_600_000) });
    expect((await get()).status).toBe(200);
    redis.hashes.set("bull:dentvid:old", { timestamp: String(SUNDAY.getTime() - 6.5 * 3_600_000) });
    expect((await get()).status).toBe(503);
  });

  it("a job waits from when it became due: the week-ahead scheduler job just promoted, or a retry back from its backoff, is not hours old", async () => {
    const H = 3_600_000;
    // The scheduler's Saturday dispatch job: added a week ago with a week's delay, due 10 minutes ago.
    redis.lists.set("bull:dentvid:wait", ["repeat:dentvid-monday:1"]);
    redis.hashes.set("bull:dentvid:repeat:dentvid-monday:1", {
      timestamp: String(SUNDAY.getTime() - 7 * 24 * H),
      opts: JSON.stringify({ delay: 7 * 24 * H - 10 * 60_000, attempts: 3 }),
      // BullMQ sets the hash's own delay to 0 when it promotes a job; the opts keep it.
      delay: "0",
    });
    expect((await get()).status).toBe(200);
    // A week added 8 hours ago whose last attempt started 20 minutes ago (now back from its backoff).
    redis.lists.set("bull:dentvid:wait", ["week:r:2026-11-30"]);
    redis.hashes.set("bull:dentvid:week:r:2026-11-30", { timestamp: String(SUNDAY.getTime() - 8 * H), processedOn: String(SUNDAY.getTime() - 20 * 60_000) });
    expect((await get()).status).toBe(200);
    // The same week never started: it has waited the full 8 hours.
    redis.hashes.set("bull:dentvid:week:r:2026-11-30", { timestamp: String(SUNDAY.getTime() - 8 * H) });
    const res = await get();
    expect(res.status).toBe(503);
    expect((await body(res)).json.checks.queue.detail).toBe("a job has waited 8.0 h with none running");
  });

  it("answers from memory for 15 seconds: no read and no rate limit, so nobody can turn the monitor's checks into 429s", async () => {
    expect((await get("?worker=1", { cached: true })).status).toBe(200);
    expect(limiterCalls).toBe(1);
    expect(limanQueries).toHaveLength(1);
    // Within 15 s, even with the limiter refusing and the render server gone quiet: the remembered answer.
    limited = true;
    redis.hashes.clear();
    vi.setSystemTime(new Date(SUNDAY.getTime() + HEALTH_CACHE_MS - 1));
    const res = await get("?worker=1", { cached: true });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(limiterCalls).toBe(1);
    expect(limanQueries).toHaveLength(1);
    // After that, a fresh read (here refused by the limiter).
    vi.setSystemTime(new Date(SUNDAY.getTime() + HEALTH_CACHE_MS));
    expect((await get("?worker=1", { cached: true })).status).toBe(429);
    limited = false;
    const fresh = await get("?worker=1", { cached: true });
    expect(fresh.status).toBe(503);
    expect((await body(fresh)).json.checks.heartbeat.ok).toBe(false);
  });

  it("Liman not answering the head count: 503, without the error text", async () => {
    limanError = "connect ECONNREFUSED liman.internal.example:8000";
    let res = await get();
    expect(res.status).toBe(503);
    let b = await body(res);
    expect(b.json.checks.database).toEqual({ ok: false, detail: "unreachable" });
    expect(b.text).not.toContain("liman");
    limanThrows = true;
    res = await get();
    expect(res.status).toBe(503);
    b = await body(res);
    expect(b.json.checks.database.ok).toBe(false);
  });

  it("Redis not answering: 503 on every worker check, no host in the body", async () => {
    redis.down = true;
    const res = await get();
    expect(res.status).toBe(503);
    const { json, text } = await body(res);
    expect(json.checks.heartbeat).toEqual({ ok: false, detail: "redis unreachable" });
    expect(json.checks.dispatch.ok).toBe(false);
    expect(json.checks.queue.ok).toBe(false);
    expect(json.checks.database.ok).toBe(true);
    // The web app's own configuration needs no Redis; the worker's cannot be known and is not guessed.
    expect(json.checks.config.ok).toBe(true);
    expect(text).not.toContain("redis.internal");
    expect(text).not.toContain("6379");
  });

  // C-01 (docs/KNOWN_MISTAKES.md): the worker ran a month with DODO_API_KEY and no DODO_ENVIRONMENT
  // and this check stayed green. Now the worker reports its own configuration in each heartbeat.
  const DODO_LINE = "DODO_ENVIRONMENT must be exactly “live” in production (it is not set): otherwise Dodo's test API and test checkout are used";
  const beatWithConfig = (host: string, roles: string[], config: unknown, ageMs = 20_000, pid = 7) =>
    JSON.stringify({ host, pid, version: "abc", startedAt: "2026-11-29T00:00:00Z", at: new Date(Date.now() - ageMs).toISOString(), uptimeSec: 60, roles, renderConcurrency: 1, config });

  it("config: a worker whose heartbeat reports a configuration problem: 503, the config check names the variable, nothing else is red", async () => {
    redis.hashes.set("dv:worker:heartbeats", {
      [`${HOST_MAIN}:7`]: beatWithConfig(HOST_MAIN, ["crons", "dentvid-mail", "dentvid"], [DODO_LINE]),
    });
    const res = await get();
    expect(res.status).toBe(503);
    const { json, text } = await body(res);
    expect(json.ok).toBe(false);
    expect(json.checks.config).toEqual({ ok: false, detail: `worker: ${DODO_LINE}` });
    expect(Object.entries(json.checks).filter(([, c]) => !c.ok).map(([k]) => k)).toEqual(["config"]);
    expect(text).not.toContain(HOST_MAIN);
  });

  it("config: a clean report, and a worker older than the guard (no report at all): 200, so a deploy does not flap", async () => {
    redis.hashes.set("dv:worker:heartbeats", { [`${HOST_MAIN}:7`]: beatWithConfig(HOST_MAIN, ["crons", "dentvid-mail", "dentvid"], []) });
    let res = await get();
    expect(res.status).toBe(200);
    expect((await body(res)).json.checks.config).toEqual({ ok: true });
    healthy(); // beats without a config field
    res = await get();
    expect(res.status).toBe(200);
    expect((await body(res)).json.checks.config).toEqual({ ok: true });
  });

  it("config: the misconfigured process was replaced (its old beat is stale, the new one is clean): 200", async () => {
    redis.hashes.set("dv:worker:heartbeats", {
      [`${HOST_MAIN}:7`]: beatWithConfig(HOST_MAIN, ["crons", "dentvid-mail", "dentvid"], [DODO_LINE], 10 * 60_000, 7),
      [`${HOST_MAIN}:8`]: beatWithConfig(HOST_MAIN, ["crons", "dentvid-mail", "dentvid"], [], 20_000, 8),
    });
    expect((await get()).status).toBe(200);
  });

  it("config: the web app's own production environment is judged too: 503 naming the variable, never a value; fixed: 200", async () => {
    vi.stubEnv("NODE_ENV", "production");
    for (const [k, v] of Object.entries({
      DODO_API_KEY: "sk_live_must_never_show",
      DODO_WEBHOOK_SECRET: "whsec_must_never_show",
      RESEND_API_KEY: "re_must_never_show",
      RESEND_WEBHOOK_SECRET: "whsec_resend_must_never_show",
      OWNER_ALERT_EMAIL: "owner@never-shown.example",
      WORKER_INTERNAL_TOKEN: "token_must_never_show",
      REDIS_URL: "redis://never-shown.internal:6379",
      NEXT_PUBLIC_DENTVID_SUPABASE_URL: "https://never-shown-liman.example",
      NEXT_PUBLIC_DENTVID_SUPABASE_ANON_KEY: "anon_must_never_show",
      DENTVID_SERVICE_ROLE_KEY: "srk_must_never_show",
      NEXT_PUBLIC_SUPABASE_URL: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
    })) vi.stubEnv(k, v);
    vi.stubEnv("DODO_ENVIRONMENT", "");
    try {
      let res = await get();
      expect(res.status).toBe(503);
      const { json, text } = await body(res);
      expect(json.checks.config.ok).toBe(false);
      expect(json.checks.config.detail).toMatch(/^web: DODO_ENVIRONMENT must be exactly “live”/);
      expect(text).not.toMatch(/never[-_]show/);
      expect(text).not.toContain("6379");

      vi.stubEnv("DODO_ENVIRONMENT", "live");
      res = await get();
      expect(res.status).toBe(200);
      expect((await body(res)).json.checks.config).toEqual({ ok: true });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("config: the plain /api/health (Coolify's container check) never turns red on configuration: no restart loop", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DODO_API_KEY", "k");
    vi.stubEnv("DODO_ENVIRONMENT", "");
    try {
      const res = await get("");
      expect(res.status).toBe(200);
      expect(((await res.json()) as { ok: boolean }).ok).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("is rate-limited like the deep check", async () => {
    limited = true;
    expect((await get()).status).toBe(429);
  });

  it("the plain check stays a fast 200 with no worker reads", async () => {
    redis.hashes.clear();
    const res = await get("");
    expect(res.status).toBe(200);
    expect(limanQueries).toEqual([]);
  });
});
