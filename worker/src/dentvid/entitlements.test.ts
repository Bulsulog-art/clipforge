import { describe, expect, it } from "vitest";
import {
  allowedSecondLanguage,
  narrationsPerWeekFor,
  PRACTICE_WEEK_VIDEOS,
  PRACTICE_WEEK_WEIGHT,
  SECOND_LANGUAGES,
  secondLanguageIncluded,
  STARTER_WEEK_VIDEOS,
  weekSecondLanguage,
  weekVideosFor,
  weekWeightFor,
  weeklyNarrations,
} from "./entitlements.js";
import { ELEVEN_VOICES } from "../dental/elevenlabs.js";
import { ttsShortfall } from "./provider-health.js";
import { projectedLate, type BatchEntry } from "./schedule.js";
import { weekDurationSample } from "./capacity.js";
import { guardConfig, TTS_VIDEOS_PER_OP } from "./spend-guard.js";

describe("what each plan makes every week", () => {
  it("Starter 5, Practice 7, Group and anything unknown 5", () => {
    expect(STARTER_WEEK_VIDEOS).toBe(5);
    expect(PRACTICE_WEEK_VIDEOS).toBe(7);
    expect(weekVideosFor("starter")).toBe(5);
    expect(weekVideosFor("practice")).toBe(7);
    expect(weekVideosFor("group")).toBe(5);
    expect(weekVideosFor(null)).toBe(5);
    expect(weekVideosFor("PRACTICE")).toBe(5);
  });

  it("the second language is Practice's only", () => {
    expect(secondLanguageIncluded("practice")).toBe(true);
    for (const t of ["starter", "group", null, undefined, ""]) expect(secondLanguageIncluded(t)).toBe(false);
  });

  it("second languages: exactly those with a native female and male voice (not Italian or Portuguese, which borrow English)", () => {
    expect([...SECOND_LANGUAGES].sort()).toEqual(["ar", "de", "en", "es", "fr", "ja", "pl", "tr"]);
    for (const l of SECOND_LANGUAGES) expect(ELEVEN_VOICES[l]).toBeTruthy();
  });

  it("the pair allow-list: an offered language, never the first one", () => {
    expect(allowedSecondLanguage("en", "es")).toBe(true);
    expect(allowedSecondLanguage("tr", "en")).toBe(true);
    expect(allowedSecondLanguage("de", "tr")).toBe(true);
    expect(allowedSecondLanguage("it", "en")).toBe(true);
    expect(allowedSecondLanguage("en", "en")).toBe(false);
    expect(allowedSecondLanguage("en", "it")).toBe(false);
    expect(allowedSecondLanguage("en", "pt")).toBe(false);
    expect(allowedSecondLanguage("en", undefined)).toBe(false);
    expect(allowedSecondLanguage("en", "xx")).toBe(false);
  });

  it("weekSecondLanguage: the plan must include it and the pair must be allowed", () => {
    expect(weekSecondLanguage("practice", { language: "en", secondLanguage: "es" })).toBe("es");
    expect(weekSecondLanguage("starter", { language: "en", secondLanguage: "es" })).toBeNull();
    expect(weekSecondLanguage("group", { language: "en", secondLanguage: "es" })).toBeNull();
    expect(weekSecondLanguage("practice", { language: "es", secondLanguage: "es" })).toBeNull();
    expect(weekSecondLanguage("practice", { language: "en" })).toBeNull();
  });

  it("narrations a week: Starter 5, Practice 14 (7 videos, each in two languages)", () => {
    expect(narrationsPerWeekFor("starter")).toBe(5);
    expect(narrationsPerWeekFor("group")).toBe(5);
    expect(narrationsPerWeekFor("practice")).toBe(14);
    expect(weeklyNarrations(10, 3)).toBe(7 * 5 + 3 * 14);
    expect(weeklyNarrations(2, 5)).toBe(28);
    expect(weeklyNarrations(0, 0)).toBe(0);
  });
});

describe("spend guard: a Practice week's extras are budgeted", () => {
  it("the Practice op covers 9 more narrations (2 videos + 7 versions) and its cost is on top of the week's", () => {
    expect(TTS_VIDEOS_PER_OP.week + TTS_VIDEOS_PER_OP.practice).toBe(14);
    const cfg = guardConfig({ DENTVID_INSPECT: "off" });
    expect(cfg.costUsd.practice).toBeGreaterThan(0);
    // With the ElevenLabs surcharge at the default rate (0.30 / 1k, 450 chars): 1.80 + 9 × 0.12.
    expect(cfg.costUsd.practice).toBeCloseTo(1.8 + 9 * 0.45 * (0.3 - 0.03), 2);
    // A retrying Practice clinic is not parked on its own daily cap for the extras.
    expect(cfg.clinicDailyUsd).toBeGreaterThanOrEqual(4 * (cfg.costUsd.week + cfg.costUsd.topup + cfg.costUsd.practice));
    expect(guardConfig({ DENTVID_INSPECT: "off", DENTVID_COST_PRACTICE_USD: "2.5" }).costUsd.practice).toBe(2.5);
  });
});

describe("ElevenLabs quota look-ahead sized by plan", () => {
  const now = new Date("2026-12-02T00:00:00Z");
  const q = (used: number, limit = 129_774) => ({ used, limit, resetsAt: new Date("2026-12-30T00:00:00Z") });

  it("the Creator plan (129,774 a month) carries 13 Starter clinics or 4 Practice clinics at 450 characters a narration", () => {
    const s = ttsShortfall(q(129_000), 1, now, 450, 5)!;
    expect(s.clinicsPerMonth).toBe(13);
    expect(s.practiceClinicsPerMonth).toBe(4);
  });

  it("5 Practice clinics: fine as Starter clinics, but short once each needs 14 narrations a week", () => {
    expect(ttsShortfall(q(0), 5, now, 450, 5)).toBeNull();
    const s = ttsShortfall(q(0), 5, now, 450, 5, weeklyNarrations(5, 5))!;
    expect(s).not.toBeNull();
    expect(s.narrationsPerWeek).toBe(70);
    expect(s.perBatch).toBe(70 * 450);
    expect(s.urgent).toBe(false);
  });

  it("urgent when the characters left do not cover the next batch of a Practice-heavy mix", () => {
    const s = ttsShortfall(q(129_774 - 10_000), 3, now, 450, 5, weeklyNarrations(3, 2))!;
    // 1 × 5 + 2 × 14 = 33 narrations × 450 = 14,850 > 10,000 left
    expect(s.perBatch).toBe(14_850);
    expect(s.urgent).toBe(true);
  });
});

describe("capacity: a Practice week weighs more on the render box", () => {
  const MON = new Date("2026-12-07T07:00:00Z");
  const now = new Date("2026-12-05T18:00:00Z");
  const entry = (id: string, weight?: number): BatchEntry => ({ clinicId: id, tz: "UTC", deadline: MON, hoursToDeadline: 37, priority: 137, ...(weight ? { weight } : {}) });

  it("Starter-only batches project exactly as before", () => {
    const batch = Array.from({ length: 200 }, (_, i) => entry(`s${i}`));
    // 37 h × 60 / 12 min = 185 fit; 15 late.
    expect(projectedLate(batch, 12, now)).toHaveLength(15);
  });

  it("the same number of Practice clinics fills the box PRACTICE_WEEK_WEIGHT (2.8) × sooner", () => {
    expect(weekWeightFor("practice")).toBe(PRACTICE_WEEK_WEIGHT);
    expect(weekWeightFor("starter")).toBe(1);
    const batch = Array.from({ length: 100 }, (_, i) => entry(`p${i}`, PRACTICE_WEEK_WEIGHT));
    // 185 Starter-week units / 2.8 = 66 Practice weeks fit; 34 late.
    expect(projectedLate(batch, 12, now)).toHaveLength(34);
  });

  it("a measured Practice week is recorded in Starter-week minutes", () => {
    const job = { name: "week", processedOn: 0, finishedOn: 28 * 60_000 };
    expect(weekDurationSample(job, { ready: 5, flagged: 0 }, 5)).toBe(28);
    expect(weekDurationSample(job, { ready: 7, flagged: 0, translated: 7 }, 5)).toBeCloseTo(10, 6);
    expect(weekDurationSample(job, { ready: 5, flagged: 0, translated: 0 }, 5)).toBeCloseTo(10, 6);
  });
});
