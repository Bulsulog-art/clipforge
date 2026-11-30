import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import IORedis from "ioredis";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { guardConfig, RedisGuardStore, SpendGuard, type Counter } from "./spend-guard.js";

/**
 * RedisGuardStore is the production spend cap: its Lua script is what stops
 * a runaway loop from spending. Every other test uses MemoryGuardStore (a JS
 * reference); this file runs the real store.
 *
 *   1. Fail closed without Redis (no server needed): a store whose connection
 *      is not ready refuses, and the guard answers store_unavailable, so a
 *      worker started while Redis is down never spends.
 *   2. Against a real, throwaway redis-server (started here on a random port,
 *      killed by PID afterwards; skipped when the binary is not installed):
 *      all-or-nothing reservation, caps, dry runs, TTLs, release floors at
 *      zero, concurrent reservations never overshoot a cap, and SpendGuard
 *      refusing the run that would cross a per-clinic cap.
 *
 * Nothing here calls a paid API.
 */

const DAY = 86400;
const MONDAY = new Date("2026-11-30T06:00:00Z");
const counter = (key: string, by: number, cap: number, ttlSec = DAY): Counter => ({ key, by, cap, ttlSec, reason: "global_daily_usd" });

describe("RedisGuardStore fails closed when Redis is not ready", () => {
  for (const status of ["wait", "connecting", "reconnecting", "end"]) {
    it(`status "${status}": reserve throws, nothing is sent to Redis, and the guard refuses`, async () => {
      const evalSpy = vi.fn();
      const fake = { status, eval: evalSpy, set: vi.fn() } as unknown as IORedis;
      const store = new RedisGuardStore(fake);
      await expect(store.reserve([counter("k", 1, 10)])).rejects.toThrow(`redis ${status}`);
      await expect(store.release([counter("k", 1, 10)])).rejects.toThrow(`redis ${status}`);
      await expect(store.add("k", 1, 10)).rejects.toThrow(`redis ${status}`);
      expect(evalSpy).not.toHaveBeenCalled();

      const guard = new SpendGuard(store, () => guardConfig({}));
      const d = await guard.reserve("week", "clinic-a", { now: MONDAY });
      expect(d).toMatchObject({ ok: false, reason: "store_unavailable" });
      // A release while Redis is down is best effort: false, never a throw.
      expect(await guard.release("week", "clinic-a", { now: MONDAY })).toBe(false);
    });
  }

  it("an eval error (Redis answered with an error) is a refusal, not a pass", async () => {
    const fake = { status: "ready", eval: vi.fn().mockRejectedValue(new Error("NOSCRIPT")), set: vi.fn() } as unknown as IORedis;
    const guard = new SpendGuard(new RedisGuardStore(fake), () => guardConfig({}));
    expect(await guard.reserve("restyle", "clinic-a", { now: MONDAY })).toMatchObject({ ok: false, reason: "store_unavailable" });
  });
});

const hasRedis = spawnSync("redis-server", ["--version"], { stdio: "ignore" }).status === 0;

describe.skipIf(!hasRedis)("RedisGuardStore against a real redis-server", () => {
  let server: ChildProcess;
  let redis: IORedis;
  let store: RedisGuardStore;
  const port = 30000 + Math.floor(Math.random() * 20000);

  beforeAll(async () => {
    server = spawn("redis-server", ["--port", String(port), "--bind", "127.0.0.1", "--save", "", "--appendonly", "no"], { stdio: "ignore" });
    redis = new IORedis({ port, host: "127.0.0.1", lazyConnect: true, maxRetriesPerRequest: 1, retryStrategy: (n) => (n > 50 ? null : 100) });
    redis.on("error", () => {}); // connection refused until the server is up; the loop below waits for it
    for (let i = 0; i < 50 && redis.status !== "ready"; i++) {
      await redis.connect().catch(() => new Promise((r) => setTimeout(r, 100)));
    }
    if (redis.status !== "ready") throw new Error(`test redis on ${port} did not start`);
    store = new RedisGuardStore(redis);
  }, 15_000);

  afterAll(async () => {
    await redis?.quit().catch(() => {});
    if (server?.pid) process.kill(server.pid, "SIGTERM");
  });

  beforeEach(async () => {
    await redis.flushall();
  });

  it("reserves every counter when all fit, and sets each key's TTL on first write only", async () => {
    expect(await store.reserve([counter("a", 3, 10, 100), counter("b", 1, 2, 200)])).toBe(-1);
    expect(await redis.mget("a", "b")).toEqual(["3", "1"]);
    expect(await redis.ttl("a")).toBeGreaterThan(90);
    expect(await redis.ttl("b")).toBeGreaterThan(190);
    await redis.expire("a", 50);
    expect(await store.reserve([counter("a", 3, 10, 100)])).toBe(-1);
    // The second write does not push the window out (a counter expires on its own schedule).
    expect(await redis.ttl("a")).toBeLessThanOrEqual(50);
  });

  it("all or nothing: one counter over its cap → its index, and no counter moves", async () => {
    await store.reserve([counter("a", 5, 10), counter("b", 2, 2)]);
    expect(await store.reserve([counter("a", 1, 10), counter("b", 1, 2), counter("c", 1, 5)])).toBe(1);
    expect(await redis.mget("a", "b", "c")).toEqual(["5", "2", null]);
  });

  it("exactly at the cap is allowed; one more is refused", async () => {
    expect(await store.reserve([counter("a", 10, 10)])).toBe(-1);
    expect(await store.reserve([counter("a", 1, 10)])).toBe(0);
    expect(await redis.get("a")).toBe("10");
  });

  it("a dry run checks without adding", async () => {
    expect(await store.reserve([counter("a", 4, 10)], true)).toBe(-1);
    expect(await redis.exists("a")).toBe(0);
    await store.reserve([counter("a", 8, 10)]);
    expect(await store.reserve([counter("a", 4, 10)], true)).toBe(0);
    expect(await redis.get("a")).toBe("8");
  });

  it("release gives back what was reserved and never goes below zero", async () => {
    await store.reserve([counter("a", 3, 10), counter("b", 1, 5)]);
    await store.release([counter("a", 5, 10), counter("b", 1, 5), counter("never", 2, 5)]);
    expect(await redis.mget("a", "b", "never")).toEqual(["0", "0", null]);
  });

  it("add meters without a cap and sets the TTL once", async () => {
    await store.add("m", 1200, 300);
    await store.add("m", 800, 900);
    expect(await redis.get("m")).toBe("2000");
    expect(await redis.ttl("m")).toBeLessThanOrEqual(300);
  });

  it("once: true the first time, false after", async () => {
    expect(await store.once("alert", 60)).toBe(true);
    expect(await store.once("alert", 60)).toBe(false);
  });

  it("50 concurrent reservations against a cap of 7 admit exactly 7 (atomic, no overshoot)", async () => {
    const results = await Promise.all(Array.from({ length: 50 }, () => store.reserve([counter("global", 1, 100), counter("clinic", 1, 7)])));
    expect(results.filter((r) => r === -1)).toHaveLength(7);
    expect(await redis.mget("global", "clinic")).toEqual(["7", "7"]);
  });

  it("SpendGuard on the real store: the 7th week run of one clinic's delivery week is refused; another clinic is unaffected", async () => {
    const guard = new SpendGuard(store, () => guardConfig({}));
    const runs = [];
    for (let i = 0; i < 7; i++) runs.push(await guard.reserve("week", "clinic-a", { now: MONDAY, week: "2026-11-30" }));
    expect(runs.slice(0, 6).every((r) => r.ok)).toBe(true);
    expect(runs[6]).toMatchObject({ ok: false, reason: "clinic_weekly_weeks" });
    expect(await guard.reserve("week", "clinic-b", { now: MONDAY, week: "2026-11-30" })).toMatchObject({ ok: true });
  });

  it("SpendGuard on the real store: the global daily dollar cap stops everyone, and a release reopens it", async () => {
    // $1 a day, $0.50 a restyle: two restyles fit, the third (any clinic) is refused.
    const guard = new SpendGuard(store, () => guardConfig({ DENTVID_DAILY_USD_CAP: "1", DENTVID_COST_RESTYLE_USD: "0.5" }));
    expect(await guard.reserve("restyle", "clinic-a", { now: MONDAY })).toMatchObject({ ok: true });
    expect(await guard.reserve("restyle", "clinic-b", { now: MONDAY })).toMatchObject({ ok: true });
    expect(await guard.reserve("restyle", "clinic-c", { now: MONDAY })).toMatchObject({ ok: false, reason: "global_daily_usd" });
    expect(await guard.release("restyle", "clinic-b", { now: MONDAY })).toBe(true);
    expect(await guard.reserve("restyle", "clinic-c", { now: MONDAY })).toMatchObject({ ok: true });
  });
});
