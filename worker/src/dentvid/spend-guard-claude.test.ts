import { describe, expect, it } from "vitest";
import { COST_DEFAULTS_CLAUDE, COST_DEFAULTS_OPENAI, costDefaults, guardConfig, MemoryGuardStore, scaledCaps, SpendGuard, TTS_VIDEOS_PER_OP } from "./spend-guard.js";
import { elevenSurchargePerVideoUsd } from "../dental/elevenlabs.js";
import { inspectConfig, SHADOW_RESERVE_USD } from "./inspect/config.js";

/**
 * With text on Claude a video costs more than on the OpenAI models, so the
 * guard budgets more per operation: a clinic's normal Monday must still fit
 * its own cap, and a runaway loop must still be stopped.
 */
// The video inspector adds its own reservation per video; it has its own tests below.
const OFF = { DENTVID_INSPECT: "off" };
const CLAUDE = { ANTHROPIC_API_KEY: "k", ...OFF };

describe("spend guard on Claude", () => {
  it("uses the Claude estimates by default (key or not), the OpenAI ones only with LLM_PROVIDER=openai", () => {
    expect(costDefaults(CLAUDE)).toBe(COST_DEFAULTS_CLAUDE);
    expect(costDefaults({})).toBe(COST_DEFAULTS_CLAUDE);
    expect(costDefaults({ ...CLAUDE, LLM_PROVIDER: "openai" })).toBe(COST_DEFAULTS_OPENAI);
    // Narration at the price already in the base estimates: no surcharge, the base is the estimate.
    const flat = { DENTVID_ELEVEN_USD_PER_1K_CHARS: "0.03" };
    expect(guardConfig({ ...CLAUDE, ...flat }).costUsd).toEqual(COST_DEFAULTS_CLAUDE);
    expect(guardConfig({ ...CLAUDE, ...flat, LLM_PROVIDER: "openai" }).costUsd).toEqual(COST_DEFAULTS_OPENAI);
  });

  it("adds the ElevenLabs narration cost to every operation that narrates (production default)", () => {
    const per = elevenSurchargePerVideoUsd({});
    expect(per).toBeGreaterThan(0.1);
    const c = guardConfig(OFF).costUsd;
    for (const op of Object.keys(c) as (keyof typeof c)[]) expect(c[op]).toBeCloseTo(COST_DEFAULTS_CLAUDE[op] + per * TTS_VIDEOS_PER_OP[op], 2);
    // A cheaper plan rate lowers it.
    expect(guardConfig({ ...OFF, DENTVID_ELEVEN_USD_PER_1K_CHARS: "0.15" }).costUsd.week).toBeLessThan(c.week);
  });

  it("budgets about twice the measured $0.14 of text per video plus TTS, for every paid operation", () => {
    const c = COST_DEFAULTS_CLAUDE;
    expect(c.week).toBeGreaterThanOrEqual(2 * 5 * (0.14 + 0.02));
    expect(c.topup).toBeGreaterThanOrEqual(2 * 3 * (0.14 + 0.02));
    expect(c.change).toBeGreaterThanOrEqual(2 * (0.14 + 0.02));
    for (const op of Object.keys(c) as (keyof typeof c)[]) expect(c[op]).toBeGreaterThanOrEqual(COST_DEFAULTS_OPENAI[op]);
  });

  it("the global daily cap still covers about 40 clinics' Mondays on Claude when the clinic count is unknown", () => {
    const claude = guardConfig(CLAUDE);
    const openai = guardConfig({ LLM_PROVIDER: "openai" });
    // The cap follows the week estimate, ElevenLabs narration included: a fixed $20 would have parked the 13th clinic's week.
    expect(openai.dailyUsd).toBeCloseTo(40 * openai.costUsd.week, 1);
    expect(claude.dailyUsd).toBeCloseTo(40 * claude.costUsd.week, 1);
    expect(claude.dailyUsd).toBeGreaterThan(64);
    expect(guardConfig({ ...CLAUDE, DENTVID_ELEVEN_USD_PER_1K_CHARS: "0.03" }).dailyUsd).toBe(64);
    expect(scaledCaps(claude, null).dailyUsd / claude.costUsd.week).toBeGreaterThanOrEqual(40);
    // The owner's own cap still wins.
    expect(guardConfig({ ...CLAUDE, DENTVID_DAILY_USD_CAP: "25" }).dailyUsd).toBe(25);
  });

  it("an explicit DENTVID_COST_*_USD still wins", () => {
    expect(guardConfig({ ...CLAUDE, DENTVID_COST_WEEK_USD: "2.5" }).costUsd.week).toBe(2.5);
  });

  it("a retrying Monday fits the clinic's daily cap; a runaway does not", async () => {
    const cfg = guardConfig(CLAUDE);
    // 4 attempts, each with a top-up, plus a recording, restyles and the week's changes.
    expect(cfg.clinicDailyUsd).toBeGreaterThanOrEqual(4 * (cfg.costUsd.week + cfg.costUsd.topup) + cfg.costUsd.recording);
    const g = new SpendGuard(new MemoryGuardStore(), () => ({ ...cfg, dailyUsd: 1e6, monthlyUsd: 1e6 }));
    const monday = new Date("2026-11-30T05:00:00Z");
    for (let i = 0; i < 4; i++) {
      expect((await g.reserve("week", "clinic-a", { now: monday, week: "2026-11-30" })).ok).toBe(true);
      expect((await g.reserve("topup", "clinic-a", { now: monday, week: "2026-11-30" })).ok).toBe(true);
    }
    let refused = false;
    for (let i = 0; i < 50 && !refused; i++) refused = !(await g.reserve("topup", "clinic-a", { now: monday, week: "2026-11-30" })).ok;
    expect(refused).toBe(true);
  });
});

describe("spend guard: the video inspector is in every estimate", () => {
  const base = guardConfig({ ANTHROPIC_API_KEY: "k", DENTVID_INSPECT: "off" });
  const ops = Object.keys(base.costUsd) as (keyof typeof base.costUsd)[];

  it("off, or text on OpenAI (the inspector is Claude-only and holds nothing there): nothing is added", () => {
    expect(guardConfig({ LLM_PROVIDER: "openai" }).costUsd).toEqual(guardConfig({ LLM_PROVIDER: "openai", DENTVID_INSPECT: "off" }).costUsd);
    expect(guardConfig({ LLM_PROVIDER: "openai", DENTVID_INSPECT: "on" }).costUsd).toEqual(guardConfig({ LLM_PROVIDER: "openai", DENTVID_INSPECT: "off" }).costUsd);
  });

  it("shadow (the default when the variable is unset): one inspection per narrated video", () => {
    const shadow = guardConfig({ ANTHROPIC_API_KEY: "k" });
    expect(guardConfig({ ANTHROPIC_API_KEY: "k", DENTVID_INSPECT: "shadow" }).costUsd).toEqual(shadow.costUsd);
    for (const op of ops) expect(shadow.costUsd[op]).toBeCloseTo(base.costUsd[op] + SHADOW_RESERVE_USD * TTS_VIDEOS_PER_OP[op], 2);
    expect(shadow.costUsd.week).toBeCloseTo(base.costUsd.week + 5 * SHADOW_RESERVE_USD, 2);
  });

  it("on: the repair worst case, the per-video cap, for every narrated video of the week", () => {
    const env = { ANTHROPIC_API_KEY: "k", DENTVID_INSPECT: "on" };
    const on = guardConfig(env);
    const cap = inspectConfig(env).usdCap;
    for (const op of ops) expect(on.costUsd[op]).toBeCloseTo(base.costUsd[op] + cap * TTS_VIDEOS_PER_OP[op], 2);
    expect(on.costUsd.week).toBeCloseTo(base.costUsd.week + 5 * cap, 2);
    // A lower cap lowers the reservation with it.
    expect(guardConfig({ ...env, DENTVID_INSPECT_USD_CAP: "0.5" }).costUsd.week).toBeCloseTo(base.costUsd.week + 5 * 0.5, 2);
    // The caps that follow the week estimate grow with it, so a normal Monday is not parked.
    expect(on.dailyUsd).toBeCloseTo(40 * on.costUsd.week, 1);
    expect(on.clinicDailyUsd).toBeGreaterThanOrEqual(4 * (on.costUsd.week + on.costUsd.topup));
  });
});
