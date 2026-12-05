import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Practice (owner decision 2026-12-02): 7 videos a week instead of 5, and each one again in a
 * second language the clinic picks. Starter is unchanged. The plan is read when the week runs,
 * so a downgrade stops the extras from the next week. A second-language version that fails
 * (review, voice, render, insert) costs that version only, never the first-language week.
 * Everything external is a fake; no paid call is made.
 */

const fakes = vi.hoisted(() => ({ paidCalls: 0 }));
vi.mock("openai", () => ({
  default: class {
    chat = { completions: { create: async () => (fakes.paidCalls++, { choices: [] }) } };
  },
}));
const produceWeek = vi.fn();
vi.mock("../dental/week.js", () => ({ produceWeek }));
const produceTranslation = vi.fn();
vi.mock("../dental/translate.js", () => ({
  produceTranslation,
  // As the real one: same clinic, other language, the clinic's narrator gender, no voice id or closing line.
  secondProfile: (p: Record<string, unknown>, language: string) => {
    const { narratorVoiceId: _i, closingLine: _c, secondLanguage: _s, ...rest } = p;
    return { ...rest, language, narratorVoice: p.narratorVoice ?? "female" };
  },
}));
vi.mock("../dental/recording.js", () => ({ clipsFromRecording: vi.fn() }));
vi.mock("../remotion/voiceover.js", () => ({ prepareVoiceover: vi.fn() }));
const renderPlan = vi.fn();
vi.mock("../remotion/render-plan.js", () => ({ renderPlan }));
const prepareNarration = vi.fn();
vi.mock("../dental/narration-audio.js", () => ({ prepareNarration }));
vi.mock("../dental/questions.js", () => ({ patientSearches: vi.fn(async () => []) }));
const sendReadyAtCivilHour = vi.fn(async () => ({ sent: true, at: new Date(), held: false }));
vi.mock("./notify.js", () => ({ notifyReady: vi.fn(async () => true), sendReadyAtCivilHour }));
vi.mock("fluent-ffmpeg", () => {
  const chain = () => {
    const c: Record<string, unknown> = {};
    const on: Record<string, (e?: Error) => void> = {};
    for (const m of ["seekInput", "frames", "size"]) c[m] = () => c;
    c.on = (ev: string, cb: (e?: Error) => void) => ((on[ev] = cb), c);
    c.save = () => (setTimeout(() => on.error?.(new Error("no ffmpeg")), 0), c);
    return c;
  };
  return { default: Object.assign(() => chain(), { ffprobe: (_f: string, cb: (e: Error) => void) => cb(new Error("no ffprobe")) }) };
});

const CLINIC = "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d";
const OTHER_CLINIC = "7d1e2f3a-4b5c-4d6e-8f9a-0b1c2d3e4f5a";
const OWNER = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const inserted: Record<string, unknown>[] = [];
const uploadedKeys: string[] = [];
const removedKeys: string[] = [];
let tier: string | null = "practice";
let profileExtra: Record<string, unknown> = {};
let usableAlready = 0;
/** Before migration 0031 the kind check refuses "translation" (23514). */
let kindCheckOld = false;
let planState = "active";

function fakeDb() {
  const from = (table: string) => {
    const q: Record<string, unknown> = {};
    q.select = () => q;
    q.eq = () => q;
    q.in = () => ({ then: (res: (v: unknown) => void) => res({ count: usableAlready, error: null }) });
    q.order = () => q;
    q.limit = async () => ({ data: [] });
    q.maybeSingle = async () => ({ data: table === "dentvid_clinics" ? { id: CLINIC, plan: planState, plan_tier: tier, profile: { name: "Sample Dental Practice", country: "US" } } : null, error: null });
    q.single = async () => ({
      data: { id: CLINIC, owner_id: OWNER, profile: { name: "Sample Dental Practice", country: "US", language: "en", services: ["cleanings", "whitening"], ...profileExtra }, logo_path: null },
      error: null,
    });
    q.insert = async (rows: Record<string, unknown>[]) => {
      if (kindCheckOld && rows.some((r) => r.kind === "translation"))
        return { error: { message: 'new row for relation "dentvid_items" violates check constraint "dentvid_items_kind_check"' } };
      inserted.push(...rows);
      return { error: null };
    };
    return q;
  };
  return {
    from,
    storage: {
      from: () => ({
        upload: async (key: string) => (uploadedKeys.push(key), { error: null }),
        remove: async (keys: string[]) => (removedKeys.push(...keys), { error: null }),
      }),
    },
  };
}
vi.mock("@supabase/supabase-js", () => ({ createClient: () => fakeDb() }));

process.env.DENTVID_SUPABASE_URL = "http://liman.test";
process.env.DENTVID_SERVICE_ROLE_KEY = "x";

const { configureSpend, runDentvidWeek, _setStoreRetryMs, _setPreflight, videosToMake } = await import("./jobs.js");
const { MemoryGuardStore, SpendGuard, guardConfig } = await import("./spend-guard.js");
const { configureOps } = await import("./ops.js");
const { MemoryOpsStore, _resetLocalOnce } = await import("./ops-alert.js");
const { weekOf } = await import("./schedule.js");

const SPEND_BASE = { LLM_PROVIDER: "openai", DENTVID_ELEVEN_USD_PER_1K_CHARS: "0.03" };
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "jobs-practice-"));
const QA_OK = { ok: true, issues: [] as string[], stats: { durationSec: 30, width: 1080, height: 1920, hasAudio: true, meanVolumeDb: -18, longestSilenceSec: 0.6, blackSec: 0 } };
const PLAN = (t: string) => ({ title: t, aspect: "9:16", theme: "editorial", scenes: [{ kind: "hook", text: t, seconds: 3 }], voiceover: { text: `About ${t}.`, voice: "nova" }, footageIds: [11] });
const ready = (t: string) => {
  const videoPath = path.join(DIR, `${t}.mp4`);
  fs.writeFileSync(videoPath, "");
  return { status: "ready", approval: "pending", topic: { title: t, service: "cleanings", question: "q", hook: "h" }, plan: PLAN(t), copy: { caption: `A caption about ${t}.`, hashtags: ["#teeth", "#dentist", "#smile"] }, checks: {}, videoPath, qa: QA_OK };
};
const titles = (n: number) => Array.from({ length: n }, (_, i) => `topic-${i + 1}`);

/** A version as dental/translate.ts makes it: the plan voiced and rendered through the job's render(). */
const translatedOk = async (deps: { render: (p: unknown, t: unknown) => Promise<string> }, _profile: unknown, language: string, src: { topic: { title: string }; plan: Record<string, unknown> }) => {
  const plan = { ...src.plan, title: `${src.topic.title} (${language})`, language };
  const videoPath = await deps.render(plan, src.topic);
  return { status: "ready", approval: "pending", topic: src.topic, plan, copy: { caption: `Translated caption of ${src.topic.title}.`, hashtags: ["#dientes", "#dentista", "#sonrisa"] }, checks: {}, videoPath, qa: QA_OK };
};

let ops: InstanceType<typeof MemoryOpsStore>;
let mails: { subject: string; text: string }[];
let store: InstanceType<typeof MemoryGuardStore>;

beforeEach(() => {
  _setPreflight(async () => ({ ok: true }));
  vi.clearAllMocks();
  fakes.paidCalls = 0;
  inserted.length = 0;
  uploadedKeys.length = 0;
  removedKeys.length = 0;
  tier = "practice";
  profileExtra = { secondLanguage: "es" };
  usableAlready = 0;
  kindCheckOld = false;
  planState = "active";
  _setStoreRetryMs(0);
  _resetLocalOnce();
  ops = new MemoryOpsStore();
  mails = [];
  configureOps({ store: ops, send: async (m) => (mails.push(m), true), env: {} });
  store = new MemoryGuardStore();
  configureSpend({ guard: new SpendGuard(store, () => guardConfig(SPEND_BASE)), alert: vi.fn(async () => true) });
  produceWeek.mockImplementation(async (_d: unknown, _p: unknown, o: { count: number }) => titles(o.count).map(ready));
  produceTranslation.mockImplementation(translatedOk);
  prepareNarration.mockImplementation(async (plan: unknown, dir: string, language: string) => {
    const voiceoverPath = path.join(dir, `voice-${language}.mp3`);
    fs.writeFileSync(voiceoverPath, "");
    return { plan, voiceoverPath };
  });
  renderPlan.mockImplementation(async (o: { outputPath: string }) => (fs.writeFileSync(o.outputPath, ""), { outputPath: o.outputPath }));
});

const week = weekOf();
const run = () => runDentvidWeek({ clinicId: CLINIC, count: 5, week }, { jobId: "w", attemptsMade: 0, attempts: 4 });
const generated = () => inserted.filter((r) => r.kind === "generated");
const translations = () => inserted.filter((r) => r.kind === "translation");

describe("how many videos a week makes, by plan", () => {
  it("videosToMake: a whole-week job (count 5, as every dispatcher sends) means the plan's week; fewer is a top-up", () => {
    expect(videosToMake(5, 0, 5)).toBe(5);
    expect(videosToMake(5, 0, 7)).toBe(7);
    expect(videosToMake(undefined, 0, 7)).toBe(7);
    expect(videosToMake(5, 5, 7)).toBe(2);
    expect(videosToMake(2, 0, 7)).toBe(2);
    expect(videosToMake(5, 7, 7)).toBe(0);
    // Starter is exactly as before.
    expect(videosToMake(5, 3, 5)).toBe(2);
    expect(videosToMake(5, 5, 5)).toBe(0);
  });

  it("Starter: five videos, no second language even with one set, no Practice budget reserved", async () => {
    tier = "starter";
    const r = await run();
    expect(produceWeek).toHaveBeenCalledTimes(1);
    expect((produceWeek.mock.calls[0][2] as { count: number }).count).toBe(5);
    expect(produceTranslation).not.toHaveBeenCalled();
    expect(generated()).toHaveLength(5);
    expect(translations()).toHaveLength(0);
    expect(r).toMatchObject({ ready: 5 });
    expect(r).not.toHaveProperty("translated");
    expect([...store.values.keys()].some((k) => k.includes(":usd:"))).toBe(true);
    // Only the week's own money: 0.50 (BASE), not the Practice extras.
    expect(store.values.get(`dv:spend:usd:clinic:${CLINIC}:${new Date().toISOString().slice(0, 10)}`)).toBe(50);
  });

  it("Group and an unknown tier: unchanged, five and no second language", async () => {
    for (const t of ["group", null]) {
      inserted.length = 0;
      vi.clearAllMocks();
      produceWeek.mockImplementation(async (_d: unknown, _p: unknown, o: { count: number }) => titles(o.count).map(ready));
      tier = t;
      await run();
      expect((produceWeek.mock.calls[0][2] as { count: number }).count).toBe(5);
      expect(produceTranslation).not.toHaveBeenCalled();
    }
  });

  it("Practice: seven videos, and each one again in the second language, stored as its own labelled item", async () => {
    const r = await run();
    expect((produceWeek.mock.calls[0][2] as { count: number }).count).toBe(7);
    expect(generated()).toHaveLength(7);
    expect(translations()).toHaveLength(7);
    expect(r).toMatchObject({ ready: 7, translated: 7 });
    for (const t of translations()) {
      const topic = t.topic as { translationOf: string; language: string; title: string };
      const source = generated().find((g) => g.id === topic.translationOf);
      expect(source, "points to its first-language video").toBeTruthy();
      expect(topic.language).toBe("es");
      expect(t.week_of).toBe(week);
      expect(t.status).toBe("ready");
      expect(t.approval ?? "pending").toBe("pending");
      expect(String(t.video_path)).toMatch(new RegExp(`^${OWNER}/`));
      // Its own post kit, built from the translated caption.
      expect((t.copy as { caption: string }).caption).toMatch(/^Translated caption/);
    }
    // Every version narrated in Spanish (the clinic's narrator, the Spanish voice), none in English.
    const langs = prepareNarration.mock.calls.map((c) => c[2]);
    expect(langs.filter((l) => l === "es")).toHaveLength(7);
    // The same clips as its first-language video.
    expect(renderPlan.mock.calls.every(([o]) => ((o as { plan: { footageIds?: number[] } }).plan.footageIds ?? []).includes(11))).toBe(true);
    // Week + Practice extras reserved: 0.50 + 0.50.
    expect(store.values.get(`dv:spend:usd:clinic:${CLINIC}:${new Date().toISOString().slice(0, 10)}`)).toBe(100);
    expect(mails).toHaveLength(0);
  });

  it("Practice with the male narrator: the second language's male voice speaks", async () => {
    profileExtra = { secondLanguage: "de", narratorVoice: "male" };
    await run();
    const ids = prepareNarration.mock.calls.map((c) => (c[3] as { eleven: { voiceId: string } }).eleven.voiceId);
    expect(new Set(ids)).toEqual(new Set(["TUKJhQmz3RPYBNAgC5A1"])); // Helmut
  });

  it("Practice without a second language picked: seven videos, no versions", async () => {
    profileExtra = {};
    const r = await run();
    expect(generated()).toHaveLength(7);
    expect(produceTranslation).not.toHaveBeenCalled();
    expect(r).not.toHaveProperty("translated");
  });

  it("a second language that is not allowed (same as the first, or one without a native voice) is ignored", async () => {
    for (const second of ["en", "it", "pt", "xx"]) {
      inserted.length = 0;
      produceTranslation.mockClear();
      profileExtra = { secondLanguage: second };
      await run();
      expect(produceTranslation).not.toHaveBeenCalled();
      expect(generated()).toHaveLength(7);
    }
  });

  it("downgrade: the week after a move to Starter is five, with no versions (the tier is read when the week runs)", async () => {
    await run();
    expect(translations()).toHaveLength(7);
    inserted.length = 0;
    produceTranslation.mockClear();
    tier = "starter";
    const next = await runDentvidWeek({ clinicId: CLINIC, count: 5, week: "2099-01-05" }, { jobId: "w2", attemptsMade: 0, attempts: 4 });
    expect(next).toMatchObject({ ready: 5 });
    expect(translations()).toHaveLength(0);
    expect(produceTranslation).not.toHaveBeenCalled();
  });

  it("cancelled: nothing is made at all, no Practice extras either", async () => {
    planState = "cancelled";
    const r = await run();
    expect(r).toEqual({ ready: 0, flagged: 0, rejected: 0 });
    expect(produceWeek).not.toHaveBeenCalled();
    expect(produceTranslation).not.toHaveBeenCalled();
    expect(store.values.size).toBe(0);
  });

  it("a Practice clinic whose week already has five (it upgraded mid-week): only the two missing are made", async () => {
    usableAlready = 5;
    await run();
    expect((produceWeek.mock.calls[0][2] as { count: number }).count).toBe(2);
    expect(translations()).toHaveLength(2);
  });
});

describe("a second-language version that fails costs only itself", () => {
  it("a version the reviewers turn down is not stored; the week and the other versions are; the owner hears once", async () => {
    produceTranslation.mockImplementation(async (deps: never, p: unknown, l: string, src: { topic: { title: string } }) =>
      src.topic.title === "topic-3" ? { status: "rejected", topic: src.topic, stage: "script", reasons: ["mentions a guarantee"] } : translatedOk(deps, p, l, src as never),
    );
    const r = await run();
    expect(generated()).toHaveLength(7);
    expect(translations()).toHaveLength(6);
    expect(r).toMatchObject({ ready: 7, translated: 6 });
    expect(sendReadyAtCivilHour).toHaveBeenCalledTimes(1);
    const alert = mails.filter((m) => /second-language/i.test(m.subject));
    expect(alert).toHaveLength(1);
    expect(alert[0].text).toMatch(/topic-3: turned down by review \(mentions a guarantee\)/);
    expect(alert[0].text).toMatch(/6 of 7/);
  });

  it("H2: a stored video with no caption to translate is named for the owner, not silently skipped", async () => {
    // Before H2 such a source was skipped with no word: the clinic got six versions and nobody knew why.
    produceWeek.mockImplementation(async (_d: unknown, _p: unknown, o: { count: number }) =>
      titles(o.count).map((t) => (t === "topic-2" ? { ...ready(t), copy: { hashtags: [] } } : ready(t))),
    );
    const r = await run();
    expect(generated()).toHaveLength(7);
    expect(r).toMatchObject({ ready: 7, translated: 6 });
    const alert = mails.filter((m) => /second-language/i.test(m.subject));
    expect(alert).toHaveLength(1);
    expect(alert[0].text).toMatch(/topic-2: the stored video has no caption/);
  });

  it("a translation call that throws (API down) leaves the first-language week whole", async () => {
    produceTranslation.mockRejectedValue(new Error("529 overloaded"));
    const r = await run();
    expect(generated()).toHaveLength(7);
    expect(translations()).toHaveLength(0);
    expect(r).toMatchObject({ ready: 7, translated: 0 });
    // Nothing of the failed versions stays in storage: no render happened, nothing was uploaded for them.
    expect(uploadedKeys).toHaveLength(7);
  });

  it("the second-language voice down: two failures stop the rest before they pay for text; the week stands", async () => {
    prepareNarration.mockImplementation(async (plan: unknown, dir: string, language: string) => {
      if (language === "es") throw new Error("elevenlabs tts failed (503)");
      return { plan, voiceoverPath: path.join(dir, "v.mp3") };
    });
    const r = await run();
    expect(generated()).toHaveLength(7);
    expect(translations()).toHaveLength(0);
    // Two versions tried (and their narration retried in place); the other five never started.
    expect(produceTranslation).toHaveBeenCalledTimes(2);
    expect(r).toMatchObject({ ready: 7, translated: 0 });
    expect(mails.find((m) => /second-language/i.test(m.subject))?.text).toMatch(/skipped: the voice could not be made/);
  });

  it("a database without migration 0031 (kind check): the versions are not stored, their files removed, the week is", async () => {
    kindCheckOld = true;
    const r = await run();
    expect(generated()).toHaveLength(7);
    expect(translations()).toHaveLength(0);
    expect(r).toMatchObject({ ready: 7, translated: 0 });
    // Every uploaded version file was removed again; the first-language videos were not.
    const versionKeys = uploadedKeys.slice(7);
    expect(versionKeys.length).toBe(7);
    expect(removedKeys.sort()).toEqual(versionKeys.sort());
    for (const g of generated()) expect(removedKeys).not.toContain(g.video_path);
  });

  it("the spend guard refuses the Practice extras: a Starter-size week is made, no versions, no parking", async () => {
    // The clinic's daily $ cap leaves room for the week (0.50) but not for the extras (0.50 more).
    configureSpend({ guard: new SpendGuard(store, () => ({ ...guardConfig(SPEND_BASE), clinicDailyUsd: 0.6 })), alert: vi.fn(async () => true) });
    const r = await run();
    expect((produceWeek.mock.calls[0][2] as { count: number }).count).toBe(5);
    expect(produceTranslation).not.toHaveBeenCalled();
    expect(r).toMatchObject({ ready: 5 });
  });
});

describe("R3: Practice extras refused by the spend guard are not lost", () => {
  it("the alert keeps the promised size (5 of 7), names the 2 missing videos and the versions, the week is marked downgraded, the extras are parked", async () => {
    // Before R3 the alert compared against five, so a Practice week of five said nothing at all,
    // and the clinic, who pays for seven and a second language, was simply given less.
    const { MemoryParkStore } = await import("./park.js");
    const { DOWNGRADED_WEEK_KEY } = await import("./downgrade.js");
    const { extrasJobId } = await import("./jobs.js");
    const park = new MemoryParkStore();
    configureSpend({ guard: new SpendGuard(store, () => ({ ...guardConfig(SPEND_BASE), clinicDailyUsd: 0.6 })), alert: vi.fn(async () => true), park });
    const r = await run();
    expect(r).toMatchObject({ ready: 5 });
    // The thin-week alert, against the plan's seven, naming what is missing.
    const thin = mails.filter((m) => /5 of 7/.test(m.text));
    expect(thin).toHaveLength(1);
    expect(thin[0].text.match(/Practice extra video \d/g)).toHaveLength(2);
    expect(thin[0].text).toMatch(/second-language/i);
    expect(thin[0].text).toMatch(/\bes\b/);
    // The field the web reads.
    const mark = JSON.parse((await ops.get(DOWNGRADED_WEEK_KEY(CLINIC, week)))!);
    expect(mark).toMatchObject({ promised: 7, made: 5, secondLanguage: "es" });
    // The ready email carries it too.
    expect(sendReadyAtCivilHour).toHaveBeenCalledWith(expect.objectContaining({ counts: expect.objectContaining({ ready: 5, downgraded: expect.objectContaining({ promised: 7, made: 5 }) }) }));
    // The extras wait in the park under their own job id, resumed when the guard allows (park.ts).
    const parked = await park.all();
    expect(parked.map((p) => p.jobId)).toEqual([extrasJobId(CLINIC, week)]);
    expect(parked[0]).toMatchObject({ also: "practice", data: { clinicId: CLINIC, week } });
  });

  it("review #3: the parked extras run, refused again, reserves no week and leaks nothing; it stays parked", async () => {
    const { MemoryParkStore } = await import("./park.js");
    const { extrasJobId } = await import("./jobs.js");
    const park = new MemoryParkStore();
    // Room for a week's 0.50 but not for the Practice 0.50 on top of it.
    configureSpend({ guard: new SpendGuard(store, () => ({ ...guardConfig(SPEND_BASE), clinicDailyUsd: 0.6 })), alert: vi.fn(async () => true), park });
    usableAlready = 5;
    store.values.set(`dv:spend:usd:clinic:${CLINIC}:${new Date().toISOString().slice(0, 10)}`, 50); // the week's own run spent today
    const r = await runDentvidWeek({ clinicId: CLINIC, count: 5, week }, { jobId: extrasJobId(CLINIC, week), attemptsMade: 0, attempts: 4 });
    expect(r).toMatchObject({ ready: 0 });
    expect(produceWeek).not.toHaveBeenCalled();
    // Before: a week was reserved and never given back on every 15-minute resume.
    expect(store.values.get(`dv:spend:ops:week:${CLINIC}:${week}`) ?? 0).toBe(0);
    expect(store.values.get(`dv:spend:usd:clinic:${CLINIC}:${new Date().toISOString().slice(0, 10)}`)).toBe(50);
    expect((await park.all()).map((p) => p.jobId)).toEqual([extrasJobId(CLINIC, week)]);
  });

  it("re-review: the extras run makes only the 2 extras (and their versions) on the Practice budget, even when the Starter part is short", async () => {
    // Before: with 3 usable videos the extras run made 4 (videosToMake(5, 3, 7)) plus versions against
    // a Practice-only reservation, so the guard under-counted about two week-videos.
    const { extrasJobId } = await import("./jobs.js");
    usableAlready = 3;
    const r = await runDentvidWeek({ clinicId: CLINIC, count: 5, week }, { jobId: extrasJobId(CLINIC, week), attemptsMade: 0, attempts: 4 });
    expect((produceWeek.mock.calls[0][2] as { count: number }).count).toBe(2);
    expect(generated()).toHaveLength(2);
    expect(translations()).toHaveLength(2);
    expect(r).toMatchObject({ ready: 2 });
    // No week budget taken by the extras run.
    expect(store.values.get(`dv:spend:ops:week:${CLINIC}:${week}`) ?? 0).toBe(0);
  });

  it("re-review nit: an extras run whose first real call is refused gives its Practice reservation back and stays parked as extras", async () => {
    const { MemoryParkStore } = await import("./park.js");
    const { extrasJobId, SpendRefusedError } = await import("./jobs.js");
    const park = new MemoryParkStore();
    configureSpend({ guard: new SpendGuard(store, () => guardConfig(SPEND_BASE)), alert: vi.fn(async () => true), park });
    usableAlready = 5;
    produceWeek.mockRejectedValueOnce(new Error('narration failed on ElevenLabs after 1 try: elevenlabs tts failed (401): {"detail":{"status":"quota_exceeded"}}'));
    const err = await runDentvidWeek({ clinicId: CLINIC, count: 5, week }, { jobId: extrasJobId(CLINIC, week), attemptsMade: 0, attempts: 4 }).catch((e) => e);
    expect(err).toBeInstanceOf(SpendRefusedError);
    expect([...store.values.entries()].filter(([k, v]) => k.includes(CLINIC) && v !== 0)).toEqual([]);
    expect((await park.all()).map((p) => [p.jobId, p.also])).toEqual([[extrasJobId(CLINIC, week), "practice"]]);
  });

  it("a full Practice week clears an earlier downgrade mark", async () => {
    const { DOWNGRADED_WEEK_KEY } = await import("./downgrade.js");
    await ops.set(DOWNGRADED_WEEK_KEY(CLINIC, week), JSON.stringify({ promised: 7, made: 5, secondLanguage: "es", reason: "x" }), 60);
    await run();
    expect(await ops.get(DOWNGRADED_WEEK_KEY(CLINIC, week))).toBeNull();
  });
});

describe("cross-clinic: a version belongs to its own clinic and owner", () => {
  it("every stored version carries the week's clinic and owner, and points only to that clinic's videos", async () => {
    await run();
    const own = new Set(generated().map((g) => g.id));
    for (const t of translations()) {
      expect(t.clinic_id).toBe(CLINIC);
      expect(t.clinic_id).not.toBe(OTHER_CLINIC);
      expect(t.owner_id).toBe(OWNER);
      expect(own.has((t.topic as { translationOf: string }).translationOf)).toBe(true);
    }
  });
});
