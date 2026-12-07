import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { configLines, parseHeartbeats } from "./admin-system";
import { configProblems, dodoRefusal, problemLines } from "./config-guard";
import { CONFIG_DETAIL_MAX, configCheck, judgeWorkerHealth, type WorkerState } from "./worker-health";

/**
 * The configuration guard on the web side. The rules themselves are tested
 * where they are written (worker/src/dentvid/config-guard.test.ts); here: the
 * web copy is the same file, the web app's own rules run, and the health
 * check's `config` verdict (web problems + what fresh worker heartbeats carry).
 */

const here = path.resolve(__dirname);
const worker = path.resolve(here, "../../../../worker/src/dentvid");

describe.runIf(fs.existsSync(worker))("one config guard for web, worker and the pre-deploy script", () => {
  it("web/src/lib/dentvid/config-guard.ts is byte-identical to worker/src/dentvid/config-guard.ts", () => {
    expect(fs.readFileSync(path.join(here, "config-guard.ts"), "utf8")).toBe(fs.readFileSync(path.join(worker, "config-guard.ts"), "utf8"));
  });
});

const NOW = new Date("2026-12-06T12:00:00Z");
const SECRET = "sk_live_must_never_show";

const WEB_OK = {
  NODE_ENV: "production",
  DODO_ENVIRONMENT: "live",
  DODO_API_KEY: SECRET,
  DODO_WEBHOOK_SECRET: SECRET,
  RESEND_API_KEY: SECRET,
  RESEND_WEBHOOK_SECRET: SECRET,
  OWNER_ALERT_EMAIL: "owner@example.com",
  WORKER_INTERNAL_TOKEN: SECRET,
  REDIS_URL: "redis://redis.internal:6379",
  NEXT_PUBLIC_DENTVID_SUPABASE_URL: "https://liman.example",
  NEXT_PUBLIC_DENTVID_SUPABASE_ANON_KEY: "anon",
  DENTVID_SERVICE_ROLE_KEY: SECRET,
};

describe("the web app's own configuration", () => {
  it("a correct production environment has no problems", () => {
    expect(configProblems("web", WEB_OK)).toEqual([]);
  });

  it("DODO_ENVIRONMENT missing: one problem naming it, no value of anything", () => {
    const { DODO_ENVIRONMENT: _gone, ...env } = WEB_OK;
    const lines = problemLines(configProblems("web", env));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("DODO_ENVIRONMENT");
    expect(lines.join()).not.toContain(SECRET);
  });

  it("the Resend key without its webhook secret, the Dodo key without its webhook secret", () => {
    const { RESEND_WEBHOOK_SECRET: _a, DODO_WEBHOOK_SECRET: _b, ...env } = WEB_OK;
    expect(configProblems("web", env).map((p) => p.rule).sort()).toEqual(["dodo-webhook-secret", "resend-webhook-secret"]);
  });

  it("not production (tests, next dev): nothing is judged and Dodo is not refused", () => {
    expect(configProblems("web", { NODE_ENV: "test", DODO_API_KEY: "k" })).toEqual([]);
    expect(dodoRefusal({ NODE_ENV: "development" })).toBeNull();
  });
});

const beat = (over: Record<string, unknown>, ageMs = 20_000) =>
  JSON.stringify({ host: "h", pid: 1, version: "v", startedAt: NOW.toISOString(), at: new Date(NOW.getTime() - ageMs).toISOString(), uptimeSec: 60, roles: ["crons", "dentvid", "dentvid-mail"], renderConcurrency: 1, ...over });
const beats = (all: Record<string, string>) => parseHeartbeats(all, NOW);
const DODO_LINE = "DODO_ENVIRONMENT must be exactly “live” in production (it is not set): otherwise Dodo's test API and test checkout are used";

describe("the health check's config verdict", () => {
  it("nothing wrong anywhere: ok", () => {
    expect(configCheck([], beats({ a: beat({ config: [] }) }))).toEqual({ ok: true });
  });

  it("a fresh worker beat carrying a problem: not ok, the detail names the variable and says it is the worker's", () => {
    const c = configCheck([], beats({ a: beat({ config: [DODO_LINE] }) }));
    expect(c.ok).toBe(false);
    expect(c.detail).toBe(`worker: ${DODO_LINE}`);
  });

  it("the web app's own problem: not ok, marked web; both sides: both listed", () => {
    expect(configCheck(["REDIS_URL must be set"], beats({ a: beat({ config: [] }) }))).toEqual({ ok: false, detail: "web: REDIS_URL must be set" });
    const both = configCheck(["REDIS_URL must be set"], beats({ a: beat({ config: [DODO_LINE] }) }));
    expect(both.detail).toBe(`web: REDIS_URL must be set; worker: ${DODO_LINE}`);
  });

  it("no flapping: a beat without the field (a worker older than the guard, or mid-deploy) is not judged", () => {
    expect(configCheck([], beats({ a: beat({}) }))).toEqual({ ok: true });
    expect(beats({ a: beat({}) })[0].config).toBeUndefined();
  });

  it("no flapping: a stale beat's problem is history (the fixed worker restarted under a new pid)", () => {
    const all = { old: beat({ pid: 1, config: [DODO_LINE] }, 10 * 60_000), fresh: beat({ pid: 2, config: [] }) };
    expect(configCheck([], beats(all))).toEqual({ ok: true });
  });

  it("two worker processes with the same problem say it once; one good and one bad process is still bad", () => {
    const same = configCheck([], beats({ a: beat({ pid: 1, config: [DODO_LINE] }), b: beat({ pid: 2, config: [DODO_LINE] }) }));
    expect(same.detail).toBe(`worker: ${DODO_LINE}`);
    expect(configCheck([], beats({ a: beat({ pid: 1, config: [] }), b: beat({ pid: 2, config: [DODO_LINE] }) })).ok).toBe(false);
  });

  it("what a heartbeat may put on a public endpoint: text lines only, bounded, no markup", () => {
    expect(configLines("nope")).toBeUndefined();
    expect(configLines([1, null, "ok", { a: 1 }])).toEqual(["ok"]);
    expect(configLines(Array.from({ length: 50 }, (_, i) => `l${i}`))).toHaveLength(20);
    expect(configLines([`<script>x</script>\n${"y".repeat(500)}`])![0]).not.toMatch(/[<>\n]/);
    expect(configLines(["y".repeat(500)])![0]).toHaveLength(300);
    const long = configCheck([], beats({ a: beat({ config: Array.from({ length: 20 }, (_, i) => `${i} ${"z".repeat(280)}`) }) }));
    expect(long.detail!.length).toBeLessThanOrEqual(CONFIG_DETAIL_MAX + 1);
  });
});

describe("judgeWorkerHealth with the config check", () => {
  const state = (config?: string[]): WorkerState => ({
    heartbeats: beats({ a: beat(config ? { config } : {}) }),
    dispatchMarker: null,
    oldestWaitingAt: null,
    active: 0,
  });
  // A Sunday noon: the dispatch window is closed, so only config can fail here.
  const database = { ok: true };

  it("healthy with a clean worker config", () => {
    const h = judgeWorkerHealth(state([]), database, NOW, []);
    expect(h.ok).toBe(true);
    expect(h.checks.config).toEqual({ ok: true });
  });

  it("a misconfigured worker alone turns the whole check red", () => {
    const h = judgeWorkerHealth(state([DODO_LINE]), database, NOW, []);
    expect(h.ok).toBe(false);
    expect(h.checks.config.ok).toBe(false);
    expect(h.checks.heartbeat.ok).toBe(true);
    expect(h.checks.config.detail).toContain("DODO_ENVIRONMENT");
  });

  it("a misconfigured web app alone turns it red too, even when Redis cannot be read", () => {
    expect(judgeWorkerHealth(state([]), database, NOW, ["x"]).ok).toBe(false);
    const down = judgeWorkerHealth(null, database, NOW, ["DODO_ENVIRONMENT must be exactly “live”"]);
    expect(down.checks.config).toEqual({ ok: false, detail: "web: DODO_ENVIRONMENT must be exactly “live”" });
    expect(judgeWorkerHealth(null, database, NOW).checks.config).toEqual({ ok: true });
  });
});
