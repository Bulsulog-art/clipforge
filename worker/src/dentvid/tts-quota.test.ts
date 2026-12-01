import { describe, expect, it, vi } from "vitest";
import { alerts, renderAlert } from "./ops-alert.js";
import { dailyTtsQuotaCheck, elevenQuota, ttsShortfall, WEEKS_PER_MONTH } from "./provider-health.js";

/**
 * The ElevenLabs look-ahead (ops audit 2026-12-02): narration has no fallback,
 * and the free check only said "refused" once the plan's characters were
 * already used up, i.e. after weeks had started failing. Measured that day:
 * Creator plan, 129,774 characters a month, usage-based billing off, about
 * 350-410 characters per narration. No network: fake fetches only.
 */
const NOW = new Date("2026-12-02T00:00:00Z");
const DAY = 86_400_000;
const sub = (used: number, limit: number, resetInDays: number | null) =>
  vi.fn(async () => new Response(JSON.stringify({ character_count: used, character_limit: limit, ...(resetInDays === null ? {} : { next_character_count_reset_unix: Math.floor((NOW.getTime() + resetInDays * DAY) / 1000) }) }), { status: 200 }));
const ENV = { ELEVENLABS_API_KEY: "el-test" };

describe("ttsShortfall", () => {
  const q = (used: number, limit = 129_774, resetInDays: number | null = 23.9) => ({ used, limit, resetsAt: resetInDays === null ? null : new Date(NOW.getTime() + resetInDays * DAY) });

  it("today's plan and a handful of clinics: fine", () => {
    expect(ttsShortfall(q(13_154), 5, NOW, 450, 5)).toBeNull();
  });

  it("the Creator plan carries ~13 clinics a month at 450 characters a narration; 16 paying clinics is a warning even right after a reset", () => {
    expect(Math.floor(129_774 / (5 * 450 * WEEKS_PER_MONTH))).toBe(13);
    const s = ttsShortfall(q(0, 129_774, 30), 16, NOW, 450, 5);
    expect(s).toMatchObject({ clinicsPerMonth: 13, urgent: false, weeks: 5, perBatch: 36_000 });
  });

  it("enough left for the next batch but not until the reset: a warning, with the weeks counted", () => {
    // 4 weekly batches before the reset (23.9 days) x 10 clinics x 5 x 450 = 90,000: 116,620 left covers it.
    expect(ttsShortfall(q(13_154), 10, NOW, 450, 5)).toBeNull();
    const s = ttsShortfall(q(60_000), 10, NOW, 450, 5)!;
    expect(s).toMatchObject({ left: 69_774, need: 90_000, weeks: 4, perBatch: 22_500, urgent: false });
  });

  it("less left than the next batch needs: urgent", () => {
    expect(ttsShortfall(q(120_000), 5, NOW, 450, 5)).toMatchObject({ left: 9_774, perBatch: 11_250, urgent: true });
    expect(ttsShortfall(q(140_000), 1, NOW, 450, 5)).toMatchObject({ left: 0, urgent: true });
  });

  it("no paying clinic, or a reset date unknown: judged on the next batch only; nothing to judge is no alert", () => {
    expect(ttsShortfall(q(129_000), 0, NOW, 450, 5)).toBeNull();
    expect(ttsShortfall(q(100_000, 129_774, null), 5, NOW, 450, 5)).toBeNull();
    expect(ttsShortfall(q(125_000, 129_774, null), 5, NOW, 450, 5)).toMatchObject({ weeks: 1, urgent: true });
  });
});

describe("elevenQuota and the daily look-ahead", () => {
  it("reads the free subscription endpoint with a GET and nothing else", async () => {
    const f = sub(13_154, 129_774, 24);
    expect(await elevenQuota(ENV, f as never)).toEqual({ used: 13_154, limit: 129_774, resetsAt: new Date(Math.floor((NOW.getTime() + 24 * DAY) / 1000) * 1000) });
    const [url, init] = (f.mock.calls as unknown as [string, RequestInit][])[0];
    expect(new URL(url).pathname).toBe("/v1/user/subscription");
    expect(init.method).toBe("GET");
  });

  it("no key, an error or an unusable answer is unknown (null), never a shortage", async () => {
    expect(await elevenQuota({}, sub(0, 1, 1) as never)).toBeNull();
    expect(await elevenQuota(ENV, vi.fn(async () => new Response("{}", { status: 500 })) as never)).toBeNull();
    expect(await elevenQuota(ENV, vi.fn(async () => new Response(JSON.stringify({ character_count: 5 }), { status: 200 })) as never)).toBeNull();
    expect(await elevenQuota(ENV, vi.fn(async () => { throw new Error("fetch failed"); }) as never)).toBeNull();
    const payingClinics = vi.fn(async () => 50);
    expect(await dailyTtsQuotaCheck({ payingClinics, videosPerWeek: 5, env: {}, fetchImpl: sub(0, 1, 1) as never, now: NOW })).toBeNull();
    expect(payingClinics).not.toHaveBeenCalled();
  });

  it("short: the alert's fields, with DENTVID_TTS_CHARS_PER_VIDEO honoured", async () => {
    const r = await dailyTtsQuotaCheck({ payingClinics: async () => 10, videosPerWeek: 5, env: ENV, fetchImpl: sub(60_000, 129_774, 23.9) as never, now: NOW });
    expect(r).toMatchObject({ left: 69_774, need: 90_000, weeks: 4, limit: 129_774, payingClinics: 10, resetsAt: "2026-12-25", urgent: false });
    const fewer = await dailyTtsQuotaCheck({ payingClinics: async () => 10, videosPerWeek: 5, env: { ...ENV, DENTVID_TTS_CHARS_PER_VIDEO: "300" }, fetchImpl: sub(60_000, 129_774, 23.9) as never, now: NOW });
    expect(fewer).toBeNull();
  });

  it("a failing clinic count throws to the caller (which logs nothing and sends nothing)", async () => {
    await expect(dailyTtsQuotaCheck({ payingClinics: async () => { throw new Error("count active clinics: boom"); }, videosPerWeek: 5, env: ENV, fetchImpl: sub(1, 129_774, 3) as never, now: NOW })).rejects.toThrow("boom");
  });
});

describe("ttsQuotaLow alert", () => {
  const base = { left: 9_774, limit: 129_774, need: 11_250, weeks: 1, perBatch: 11_250, payingClinics: 5, clinicsPerMonth: 13, resetsAt: "2026-12-25", urgent: true };

  it("urgent when the next batch is not covered, a warning otherwise; one key, so one email a day", () => {
    const u = alerts.ttsQuotaLow(base);
    expect(u).toMatchObject({ key: "tts_quota_low", severity: "urgent" });
    expect(u.what.join(" ")).toContain("9,774");
    expect(u.what.join(" ")).toContain("no fallback");
    const w = alerts.ttsQuotaLow({ ...base, urgent: false, left: 69_774, need: 90_000, weeks: 4 });
    expect(w).toMatchObject({ key: "tts_quota_low", severity: "warning" });
    expect(w.todo.join(" ")).toMatch(/Upgrade the ElevenLabs plan/);
  });

  it("renders (TR and EN titles) and names no clinic", () => {
    const mail = renderAlert(alerts.ttsQuotaLow(base));
    expect(mail.subject).toMatch(/ElevenLabs/);
    expect(JSON.stringify(alerts.ttsQuotaLow(base))).not.toMatch(/clinic":/);
  });
});
