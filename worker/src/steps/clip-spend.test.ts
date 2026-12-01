import { describe, it, expect } from "vitest";
import { MemoryGuardStore } from "../dentvid/spend-guard.js";
import { actualUsd, clipCounters, clipSpendConfig, estimateUsd, expectedOutputTokens, meterClipSpend, reserveClipSpend } from "./clip-spend.js";

const env = { CLIPFORGE_SELECT_JOB_USD: "0.25", CLIPFORGE_LLM_DAILY_USD: "1", CLIPFORGE_USER_DAILY_USD: "0.5" };

describe("estimates", () => {
  it("prices a 90-minute transcript on Sonnet under the default job cap", () => {
    // ~13,500 spoken words with timestamps is about 90k characters.
    const usd = estimateUsd("claude-sonnet-5-5", 90_000, 16);
    expect(usd).toBeGreaterThan(0.1);
    expect(usd).toBeLessThan(0.25);
  });
  it("prices the same job on Haiku at a fraction", () => {
    expect(estimateUsd("claude-haiku-5-5", 90_000, 16)).toBeLessThan(0.02);
  });
  it("never expects more output than the adapter allows", () => {
    expect(expectedOutputTokens(1000)).toBe(16_000);
  });
  it("prices an unknown model at the dearest rate", () => {
    expect(estimateUsd("mystery-model", 10_000, 4)).toBeGreaterThan(estimateUsd("claude-sonnet-5-5", 10_000, 4));
  });
  it("computes real cost from usage", () => {
    expect(actualUsd("claude-sonnet-5-5", { prompt_tokens: 1_000_000, completion_tokens: 100_000 })).toBeCloseTo(3, 5);
    expect(actualUsd("claude-sonnet-5-5", null)).toBe(0);
  });
});

describe("reserveClipSpend", () => {
  it("reserves under every cap", async () => {
    const store = new MemoryGuardStore();
    const d = await reserveClipSpend("u1", 0.1, { env, store });
    expect(d).toEqual({ ok: true, usd: 0.1 });
    expect([...store.values.values()]).toEqual([10, 10]);
  });
  it("refuses a job over the per-job cap without touching the store", async () => {
    const store = new MemoryGuardStore();
    expect(await reserveClipSpend("u1", 0.3, { env, store })).toMatchObject({ ok: false, reason: "job_cap" });
    expect(store.values.size).toBe(0);
  });
  it("refuses once a user's daily cap is used up, other users still pass", async () => {
    const store = new MemoryGuardStore();
    for (let i = 0; i < 2; i++) expect((await reserveClipSpend("u1", 0.2, { env, store })).ok).toBe(true);
    expect(await reserveClipSpend("u1", 0.2, { env, store })).toMatchObject({ ok: false, reason: "user_daily_usd" });
    expect((await reserveClipSpend("u2", 0.2, { env, store })).ok).toBe(true);
  });
  it("refuses once the global daily cap is used up", async () => {
    const store = new MemoryGuardStore();
    for (const u of ["a", "b", "c", "d", "e"]) expect((await reserveClipSpend(u, 0.2, { env, store })).ok).toBe(true);
    expect(await reserveClipSpend("f", 0.2, { env, store })).toMatchObject({ ok: false, reason: "global_daily_usd" });
  });
  it("fails closed without a store or when the store errors", async () => {
    expect(await reserveClipSpend("u1", 0.1, { env, store: null })).toMatchObject({ ok: false, reason: "store_unavailable" });
    const down = new MemoryGuardStore();
    down.down = true;
    expect(await reserveClipSpend("u1", 0.1, { env, store: down })).toMatchObject({ ok: false, reason: "store_unavailable" });
  });
  it("honours the kill switch", async () => {
    expect(await reserveClipSpend("u1", 0.01, { env: { ...env, CLIPFORGE_PAUSE_LLM: "1" }, store: new MemoryGuardStore() })).toMatchObject({ ok: false, reason: "paused" });
  });
  it("uses the defaults when the env is empty or bad", () => {
    expect(clipSpendConfig({ CLIPFORGE_SELECT_JOB_USD: "abc" })).toEqual({ paused: false, jobUsd: 0.25, dailyUsd: 25, userDailyUsd: 1.5 });
  });
  it("keys counters by day and user, separate from DentVideo's", () => {
    const c = clipCounters("u1", 0.011, clipSpendConfig({}), new Date("2026-12-01T10:00:00Z"));
    expect(c.map((x) => x.key)).toEqual(["cf:spend:usd:day:2026-12-01", "cf:spend:usd:user:u1:2026-12-01"]);
    expect(c[0].by).toBe(2);
  });
  it("meters actual spend without failing on a down store", async () => {
    const store = new MemoryGuardStore();
    await meterClipSpend(0.01234, { store, now: new Date("2026-12-01T00:00:00Z") });
    expect(store.values.get("cf:spend:actual:millicents:2026-12-01")).toBe(1234);
    store.down = true;
    await expect(meterClipSpend(0.1, { store })).resolves.toBeUndefined();
  });
});
