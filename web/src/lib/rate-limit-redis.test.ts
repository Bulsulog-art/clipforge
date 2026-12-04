import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import IORedis from "ioredis";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { LIMITS } from "./rate-limit";
import { checkCode, issueCode, VERIFY_RULES } from "./dentvid/verify-email";

/**
 * The web's brakes against a REAL redis-server under parallel requests (security round 2026-12-03,
 * "checked and found safe"). Every other limiter test uses the in-memory store; the questions here
 * are the ones a script asks of production: do N requests sent at once get more than the limit, and
 * do N parallel guesses at an email code get more than five tries? Started on a random port, killed
 * afterwards; skipped when redis-server is not installed. Nothing here calls a paid API.
 */

const hasRedis = spawnSync("redis-server", ["--version"], { stdio: "ignore" }).status === 0;

describe.skipIf(!hasRedis)("web limits on a real Redis, under parallel requests", () => {
  let server: ChildProcess;
  let admin: IORedis;
  const port = 30000 + Math.floor(Math.random() * 20000);
  let rls: typeof import("./rate-limit-server");

  beforeAll(async () => {
    server = spawn("redis-server", ["--port", String(port), "--bind", "127.0.0.1", "--save", "", "--appendonly", "no"], { stdio: "ignore" });
    admin = new IORedis({ port, host: "127.0.0.1", lazyConnect: true, maxRetriesPerRequest: 1, retryStrategy: (n) => (n > 50 ? null : 100) });
    admin.on("error", () => {});
    for (let i = 0; i < 50 && admin.status !== "ready"; i++) {
      await admin.connect().catch(() => new Promise((r) => setTimeout(r, 100)));
    }
    if (admin.status !== "ready") throw new Error(`test redis on ${port} did not start`);
    // The limiter reads REDIS_URL on first use, as in production.
    process.env.REDIS_URL = `redis://127.0.0.1:${port}`;
    rls = await import("./rate-limit-server");
  }, 15_000);

  afterAll(async () => {
    await rls?.limiterRedis()?.quit().catch(() => {});
    await admin?.quit().catch(() => {});
    if (server?.pid) process.kill(server.pid, "SIGTERM");
    delete process.env.REDIS_URL;
  });

  beforeEach(async () => {
    await admin.flushall();
  });

  it("60 sign-ups sent at once from one address: exactly the per-IP limit (5) gets through", async () => {
    const ip = "203.0.113.7";
    const checks = [
      { key: `rl:signup:ip:${ip}`, rule: LIMITS.signupIp },
      { key: `rl:signup:ipday:${ip}`, rule: LIMITS.signupIpDay },
    ];
    const results = await Promise.all(Array.from({ length: 60 }, () => rls.limitChecks(checks)));
    expect(results.filter((r) => r.ok)).toHaveLength(LIMITS.signupIp.limit);
    // Refused requests still count: the next one is refused too.
    expect((await rls.limitChecks(checks)).ok).toBe(false);
  });

  it("40 code sends at once for one account: exactly the per-account hourly limit (6) gets through", async () => {
    const checks = [{ key: "rl:verify:send:user:u-1", rule: LIMITS.verifySendUser }];
    const results = await Promise.all(Array.from({ length: 40 }, () => rls.limitChecks(checks)));
    expect(results.filter((r) => r.ok)).toHaveLength(LIMITS.verifySendUser.limit);
  });

  it("40 wrong guesses at an email code sent at once: at most four count as 'wrong', and the right code is dead after", async () => {
    const kv = rls.kvStore();
    const T0 = Date.now();
    const SECRET = "test-secret-not-a-real-one";
    await issueCode(kv, { userId: "u-1", email: "dr@clinic.example", secret: SECRET, now: T0, rand: () => 424242 });
    const guess = (code: string) => checkCode(kv, { userId: "u-1", email: "dr@clinic.example", code, secret: SECRET, now: T0 + 1000 });
    const burst = await Promise.all(Array.from({ length: 40 }, (_, i) => guess(String(100000 + i))));
    expect(burst.filter((r) => !r.ok && r.reason === "wrong").length).toBeLessThanOrEqual(VERIFY_RULES.maxAttempts - 1);
    expect((await guess("424242")).ok).toBe(false);
  });

  it("a right code inside a parallel burst of ten is refused (it is past the fifth try)", async () => {
    const kv = rls.kvStore();
    const T0 = Date.now();
    const SECRET = "test-secret-not-a-real-one";
    await issueCode(kv, { userId: "u-2", email: "dr2@clinic.example", secret: SECRET, now: T0, rand: () => 777777 });
    const guess = (code: string) => checkCode(kv, { userId: "u-2", email: "dr2@clinic.example", code, secret: SECRET, now: T0 + 1000 });
    const burst = await Promise.all([...Array.from({ length: 9 }, (_, i) => guess(String(200000 + i))), guess("777777")]);
    expect(burst.some((r) => r.ok)).toBe(false);
  });
});
