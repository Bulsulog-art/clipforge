import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The video inspector inside a real week run (jobs.ts makeWeek): every render
 * goes through it before it is stored. Clean videos are stored; a held one is
 * never stored as a video, another topic is made in its place, and the owner
 * is told. Everything external is a fake (the harness of jobs-week.test.ts);
 * the inspector's model call is a scripted double, so nothing is paid for.
 */

// The model client a week run hands produceWeek (jobs.ts): each create() stands for one paid model call.
const fakes = vi.hoisted(() => ({ paidCalls: 0, thumbs: false }));
vi.mock("openai", () => ({
  default: class {
    chat = { completions: { create: async () => (fakes.paidCalls++, { choices: [] }) } };
  },
}));
const produceWeek = vi.fn();
const produceVideo = vi.fn();
vi.mock("../dental/week.js", () => ({ produceWeek, produceVideo }));
vi.mock("../dental/recording.js", () => ({ clipsFromRecording: vi.fn() }));
vi.mock("../remotion/voiceover.js", () => ({ prepareVoiceover: vi.fn() }));
const renderPlan = vi.fn();
vi.mock("../remotion/render-plan.js", () => ({ renderPlan }));
// The narration (TTS) behind each video's render() (jobs.ts): a test makes it fail for one video.
const prepareNarration = vi.fn();
vi.mock("../dental/narration-audio.js", () => ({ prepareNarration }));
vi.mock("../dental/questions.js", () => ({ patientSearches: vi.fn(async () => []) }));
const notifyReady = vi.fn(async () => true);
const sendReadyAtCivilHour = vi.fn(async () => ({ sent: true, at: new Date(), held: false }));
vi.mock("./notify.js", () => ({ notifyReady, sendReadyAtCivilHour }));
// No real ffmpeg: thumbnails fail (they are optional), unless a test turns them on (fakes.thumbs),
// then each one is written as a file and uploaded next to its video.
vi.mock("fluent-ffmpeg", async () => {
  const { writeFileSync } = await import("node:fs");
  const chain = () => {
    const c: Record<string, unknown> = {};
    const on: Record<string, (e?: Error) => void> = {};
    for (const m of ["seekInput", "frames", "size"]) c[m] = () => c;
    c.on = (ev: string, cb: (e?: Error) => void) => ((on[ev] = cb), c);
    c.save = (out: string) => {
      setTimeout(() => {
        if (fakes.thumbs) {
          writeFileSync(out, "jpg");
          on.end?.();
        } else on.error?.(new Error("no ffmpeg"));
      }, 0);
      return c;
    };
    return c;
  };
  const f = Object.assign(() => chain(), { ffprobe: (_f: string, cb: (e: Error) => void) => cb(new Error("no ffprobe")) });
  return { default: f };
});

const CLINIC = "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d";
const OWNER = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const inserted: Record<string, unknown>[] = [];
let uploadFailures = 0;
/** What the clinic already has in dentvid_items (newest week first, as the query orders it). */
let pastItems: Record<string, unknown>[] = [];
const selects: { table: string; cols: string }[] = [];
/** Usable videos the week already has (the idempotency check at the start of a run). */
let usableAlready = 0;
let itemsCountError: { message: string } | null = null;
let insertFailures = 0;
let insertError = "connection terminated unexpectedly";
/** dentvid_clinics reads that still find the clinic; after that it is deleted (-1: never). */
let clinicReadsLeft = -1;
/** Extra dentvid_clinics columns for the paying() read (e.g. review_demo). */
let clinicExtra: Record<string, unknown> = {};
/** The clinic's narrator settings in its stored profile (narratorVoice / narratorVoiceId). */
let voicePick: Record<string, unknown> = {};
const removedKeys: string[] = [];
/** Every storage key an upload succeeded for (videos and thumbnails), to count against what was removed. */
const uploadedKeys: string[] = [];
const orders: { table: string; col: string; ascending: boolean }[] = [];

function fakeDb() {
  const from = (table: string) => {
    const q: Record<string, unknown> = {};
    q.select = (cols?: string) => (selects.push({ table, cols: cols ?? "*" }), q);
    q.eq = () => q;
    // The week's usable-video head count (jobs.ts usableInWeek): awaited straight after .in().
    q.in = () => ({ then: (res: (v: unknown) => void) => res(itemsCountError ? { count: null, error: itemsCountError } : { count: usableAlready, error: null }) });
    q.order = (col: string, o?: { ascending?: boolean }) => (orders.push({ table, col, ascending: o?.ascending !== false }), q);
    q.limit = async () => ({ data: table === "dentvid_items" ? pastItems : [] });
    q.maybeSingle = async () => ({
      data: table === "dentvid_clinics" && clinicReadsLeft-- !== 0 ? { id: CLINIC, plan: "active", plan_tier: "starter", profile: { name: "Gülüş Dental", country: "TR" }, ...clinicExtra } : null,
      error: null,
    });
    q.single = async () => ({
      data: { id: CLINIC, owner_id: OWNER, profile: { name: "Gülüş Dental", country: "TR", language: "tr", services: ["implants", "whitening"], ...voicePick }, logo_path: null },
      error: null,
    });
    q.insert = async (rows: Record<string, unknown>[]) => {
      if (insertFailures-- > 0) return { error: { message: insertError } };
      inserted.push(...rows);
      return { error: null };
    };
    return q;
  };
  const storage = {
    from: () => ({
      upload: async (key: string) => (uploadFailures-- > 0 ? { error: { message: "503 storage unavailable" } } : (uploadedKeys.push(key), { error: null })),
      remove: async (keys: string[]) => (removedKeys.push(...keys), { error: null }),
    }),
  };
  return { from, storage };
}
vi.mock("@supabase/supabase-js", () => ({ createClient: () => fakeDb() }));

process.env.DENTVID_SUPABASE_URL = "http://liman.test";
process.env.DENTVID_SERVICE_ROLE_KEY = "x";

const { configureSpend, runDentvidWeek, _setStoreRetryMs, _setPreflight, __setInspectorForTests } = await import("./jobs.js");
const { MemoryGuardStore, SpendGuard, guardConfig } = await import("./spend-guard.js");
/** The spend guard on the round numbers these tests were written for (spend-guard.test.ts BASE): no ElevenLabs surcharge. */
const SPEND_BASE = { LLM_PROVIDER: "openai", DENTVID_ELEVEN_USD_PER_1K_CHARS: "0.03" };
const { configureOps } = await import("./ops.js");
const { MemoryOpsStore, _resetLocalOnce } = await import("./ops-alert.js");
const { inspectSpendSince } = await import("./inspect/spend.js");
const { TransientWeekError } = await import("./retry.js");

type Pkg = Record<string, unknown>;
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "jobs-inspect-"));
/** A narrated 30-second render, measured as steps/qa.ts measures it (week.ts produceVideo). */
const STATS_OK = { durationSec: 30, width: 1080, height: 1920, hasAudio: true, meanVolumeDb: -18, longestSilenceSec: 0.6, blackSec: 0 };
const QA_OK = { ok: true, issues: [] as string[], stats: STATS_OK };
let ops: InstanceType<typeof MemoryOpsStore>;
let mails: { subject: string; text: string }[];

beforeEach(() => {
  // No network in tests: the providers are fine unless a test says otherwise.
  _setPreflight(async () => ({ ok: true }));
  vi.clearAllMocks();
  fakes.paidCalls = 0;
  fakes.thumbs = false;
  inserted.length = 0;
  uploadFailures = 0;
  usableAlready = 0;
  itemsCountError = null;
  insertFailures = 0;
  insertError = "connection terminated unexpectedly";
  clinicReadsLeft = -1;
  clinicExtra = {};
  voicePick = {};
  removedKeys.length = 0;
  uploadedKeys.length = 0;
  pastItems = [];
  selects.length = 0;
  orders.length = 0;
  _setStoreRetryMs(0);
  _resetLocalOnce();
  ops = new MemoryOpsStore();
  mails = [];
  configureOps({ store: ops, send: async (m) => (mails.push(m), true), env: {} });
  configureSpend({ guard: new SpendGuard(new MemoryGuardStore(), () => guardConfig(SPEND_BASE)), alert: vi.fn(async () => true) });
});


import type { Inspection } from "./inspect/inspector.js";
import type { Finding } from "./inspect/schema.js";

const PLAN = { title: "t", aspect: "9:16", theme: "editorial", music: "none", language: "tr", scenes: [{ kind: "hook", text: "Diş eti kanaması normal değildir", seconds: 3 }, { kind: "cta", text: "Randevu alın.", seconds: 3 }], voiceover: { text: "Diş eti kanaması normal değildir. Randevu alın.", voice: "nova" } };
const clean = (): Inspection => ({ clean: true, findings: [], usd: 0.08 });
const bad = (action: Finding["fix"]["action"], problem: string): Inspection => ({ clean: false, usd: 0.08, findings: [{ category: "imagery", severity: "major", problem, fix: { action, instruction: `Fix: ${problem}` }, source: "model" }] });

/** What the inspector says about each render, by topic title; called in order per topic (the last answer repeats). */
let verdicts: Record<string, Inspection[]>;
let inspected: string[];
let anthropicCalls = 0;

/** produceWeek as the real one uses the job's render(): one render per topic, a ready package with the file it returned. */
const weekOfTopics = (titles: string[]) => async (deps: { render: (plan: unknown, topic: { title: string }) => Promise<string> }) => {
  const out: Pkg[] = [];
  for (const title of titles) {
    try {
      const videoPath = await deps.render(PLAN, { title });
      out.push({ status: "ready", approval: "pending", topic: { title }, plan: PLAN, copy: {}, checks: {}, videoPath, qa: QA_OK });
    } catch (e) {
      out.push({ status: "rejected", topic: { title }, stage: "script", reasons: [], error: (e as Error).message });
    }
  }
  return out;
};

function inspectorOn(env: Record<string, string | undefined> = {}, real = false) {
  __setInspectorForTests(
    { DENTVID_INSPECT: "enforce", ...env },
    {
      evidence: async (subject: { videoPath: string }, ctx: unknown) => ({ subject, ctx, durationSec: 6, frames: [], cues: [], heard: null, checks: [], facts: {} }) as never,
      api: () => (anthropicCalls++, { messages: { create: async () => Promise.reject(new Error("no network in tests")) } }) as never,
      ...(real
        ? {}
        : {
            inspect: async (_api: unknown, e: { ctx: { topic?: { title?: string } } }) => {
              const topic = e.ctx.topic?.title ?? "?";
              inspected.push(topic);
              const list = verdicts[topic] ?? [clean()];
              const n = inspected.filter((t) => t === topic).length;
              return list[Math.min(n - 1, list.length - 1)];
            },
          }),
    },
  );
}
beforeEach(() => {
  verdicts = {};
  inspected = [];
  anthropicCalls = 0;
  produceVideo.mockReset();
  prepareNarration.mockImplementation(async (plan: unknown, dir: string) => {
    const voiceoverPath = path.join(dir, "voice.mp3");
    fs.writeFileSync(voiceoverPath, "");
    return { plan, voiceoverPath, voiceSeconds: 6, ttsProvider: "elevenlabs", ttsChars: 400, pauses: [] };
  });
  renderPlan.mockImplementation(async (o: { outputPath: string; plan: { title?: string }; workDir: string }) => {
    fs.writeFileSync(o.outputPath, "");
    return { outputPath: o.outputPath, footageIds: [], loudness: { before: { I: -14, TP: -1.5 }, after: { I: -14, TP: -1.5 }, corrected: false } };
  });
  inspectorOn();
});
afterAll(() => __setInspectorForTests());

const tracked = weekOfTopics;

const videos = () => inserted.filter((r) => r.video_path);
const held = () => inserted.filter((r) => r.status === "rejected" && typeof r.error === "string" && (r.error as string).startsWith("held by the video inspector"));

describe("the inspector in a week run", () => {
  it("five clean videos: all five stored, each inspected once, no alert, spend metered", async () => {
    produceWeek.mockImplementationOnce(tracked(["a", "b", "c", "d", "e"]));
    const r = await runDentvidWeek({ clinicId: CLINIC, count: 5 }, { jobId: "w", attemptsMade: 0, attempts: 4 });
    expect(r).toMatchObject({ ready: 5 });
    expect(videos()).toHaveLength(5);
    expect(inspected.sort()).toEqual(["a", "b", "c", "d", "e"]);
    expect(mails).toEqual([]);
    const spent = await inspectSpendSince(ops, Date.now() - 60_000);
    expect(spent.inspections).toBe(5);
    expect(spent.usd).toBeCloseTo(0.4, 4);
  });

  it("a fixable video is repaired, inspected again and stored; the clinic gets the repaired file", async () => {
    verdicts.b = [bad("rerender", "A black frame at 2.0 s"), clean()];
    produceWeek.mockImplementationOnce(tracked(["a", "b", "c", "d", "e"]));
    const r = await runDentvidWeek({ clinicId: CLINIC, count: 5 }, { jobId: "w", attemptsMade: 0, attempts: 4 });
    expect(r).toMatchObject({ ready: 5 });
    expect(videos()).toHaveLength(5);
    expect(inspected.filter((t) => t === "b")).toHaveLength(2);
    expect(renderPlan.mock.calls.map(([o]) => path.basename((o as { outputPath: string }).outputPath)).filter((f) => f === "video-fix1.mp4")).toHaveLength(1);
    expect(mails).toEqual([]);
  });

  it("a narration that is wrong is made again once, with another seed, and the paid call is metered", async () => {
    verdicts.a = [{ clean: false, usd: 0.08, findings: [{ category: "audio", severity: "blocker", problem: "The narration does not say the approved script", fix: { action: "revoice", instruction: "Make it again." }, source: "check" }] }, clean()];
    produceWeek.mockImplementationOnce(tracked(["a", "b", "c", "d", "e"]));
    const r = await runDentvidWeek({ clinicId: CLINIC, count: 5 }, { jobId: "w", attemptsMade: 0, attempts: 4 });
    expect(r).toMatchObject({ ready: 5 });
    expect(prepareNarration).toHaveBeenCalledTimes(6);
    const seeds = prepareNarration.mock.calls.map((c) => JSON.stringify(c[3]));
    expect(new Set(seeds).size).toBe(2);
    const spent = await inspectSpendSince(ops, Date.now() - 60_000);
    expect(spent.revoices).toBe(1);
  });

  it("an unfixable video is held: not stored as a video, another topic is made in its place, the owner is alerted", async () => {
    verdicts.c = [bad("none", "The clinic's logo is cut off in every frame")];
    produceWeek.mockImplementationOnce(tracked(["a", "b", "c", "d", "e"])).mockImplementationOnce(tracked(["f"]));
    const r = await runDentvidWeek({ clinicId: CLINIC, count: 5 }, { jobId: "w", attemptsMade: 0, attempts: 4 });
    expect(produceWeek).toHaveBeenCalledTimes(2);
    expect((produceWeek.mock.calls[1] as [unknown, unknown, { count: number }])[2].count).toBe(1);
    expect(r).toMatchObject({ ready: 5, toppedUp: 1 });
    expect(videos()).toHaveLength(5);
    // The held one is kept for the owner only: no file, no findings a clinic would read, the reason in `error`.
    expect(held()).toHaveLength(1);
    expect(held()[0].video_path ?? null).toBeNull();
    expect(held()[0].findings).toEqual([]);
    expect(held()[0].error).toMatch(/no automatic fix: The clinic's logo is cut off/);
    expect(mails).toHaveLength(1);
    expect(mails[0].subject + mails[0].text).toMatch(/denetim|inspector/i);
    expect(mails[0].text).toContain("logo is cut off");
  });

  it("held and no replacement passes either: four clean videos are delivered, never the bad one, and the short week is reported", async () => {
    verdicts.c = [bad("none", "Watermark in a frame")];
    verdicts.f = [bad("none", "Watermark in a frame")];
    produceWeek.mockImplementationOnce(tracked(["a", "b", "c", "d", "e"])).mockImplementationOnce(tracked(["f"]));
    const r = await runDentvidWeek({ clinicId: CLINIC, count: 5 }, { jobId: "w", attemptsMade: 0, attempts: 4 });
    expect(r).toMatchObject({ ready: 4 });
    expect(videos()).toHaveLength(4);
    expect(held()).toHaveLength(2);
    expect(mails.length).toBeGreaterThanOrEqual(2);
  });

  it("the spend cap: a video that needs more than the cap allows is held", async () => {
    inspectorOn({ DENTVID_INSPECT_USD_CAP: "0.15" });
    verdicts.a = [bad("rerender", "A black frame"), clean()];
    produceWeek.mockImplementationOnce(tracked(["a", "b", "c", "d", "e"])).mockImplementationOnce(tracked(["f"]));
    const r = await runDentvidWeek({ clinicId: CLINIC, count: 5 }, { jobId: "w", attemptsMade: 0, attempts: 4 });
    expect(inspected.filter((t) => t === "a")).toHaveLength(1);
    expect(held()).toHaveLength(1);
    expect(held()[0].error).toMatch(/spend cap reached/);
    expect(r).toMatchObject({ ready: 5, toppedUp: 1 });
  });

  it("a text finding goes through the writer and reviewers again; the rewritten video is inspected and stored", async () => {
    verdicts.b = [bad("rewrite", "Typo on card 2"), clean()];
    produceWeek.mockImplementationOnce(tracked(["a", "b", "c", "d", "e"]));
    let seenDeps: { render: (plan: unknown, topic: { title: string }) => Promise<string> } | undefined;
    produceVideo.mockImplementationOnce(async (deps: typeof seenDeps, _profile: unknown, topic: { title: string }, _used: unknown, _week: unknown, change: { note: string }) => {
      seenDeps = deps;
      expect(change.note).toBe("Fix: Typo on card 2");
      const [pkg] = await tracked([topic.title])(deps!);
      return pkg;
    });
    const r = await runDentvidWeek({ clinicId: CLINIC, count: 5 }, { jobId: "w", attemptsMade: 0, attempts: 4 });
    expect(produceVideo).toHaveBeenCalledTimes(1);
    expect(seenDeps).toBeTruthy();
    expect(r).toMatchObject({ ready: 5 });
    expect(videos()).toHaveLength(5);
    expect(held()).toHaveLength(0);
    expect(mails).toEqual([]);
  });

  it("Claude cannot be reached: nothing is delivered unchecked; the week is retried and the owner is alerted", async () => {
    inspectorOn({}, true);
    // The real inspectWithClaude over evidence with no frames and a client that fails: every video is "not inspected".
    produceWeek.mockImplementation(tracked(["a", "b", "c", "d", "e"]));
    await expect(runDentvidWeek({ clinicId: CLINIC, count: 5 }, { jobId: "w", attemptsMade: 0, attempts: 4 })).rejects.toBeInstanceOf(TransientWeekError);
    expect(videos()).toHaveLength(0);
    expect(mails.length).toBeGreaterThanOrEqual(1);
    expect(mails.map((m) => m.text).join(" ")).toMatch(/not inspected/);
    produceWeek.mockReset();
  });

  it("LLM_PROVIDER=openai: no Anthropic client is made, every video is held", async () => {
    inspectorOn({ LLM_PROVIDER: "openai" }, true);
    produceWeek.mockImplementation(tracked(["a", "b", "c", "d", "e"]));
    await expect(runDentvidWeek({ clinicId: CLINIC, count: 5 }, { jobId: "w", attemptsMade: 0, attempts: 4 })).rejects.toBeInstanceOf(TransientWeekError);
    expect(anthropicCalls).toBe(0);
    expect(videos()).toHaveLength(0);
    produceWeek.mockReset();
  });

  it("shadow mode: a week with a bad video is delivered exactly as without the inspector, and the owner gets one digest", async () => {
    inspectorOn({ DENTVID_INSPECT: "shadow" });
    verdicts.c = [bad("none", "The clinic's logo is cut off in every frame")];
    verdicts.d = [{ clean: false, usd: 0.08, findings: [{ category: "audio", severity: "blocker", problem: "The narration does not say the approved script", fix: { action: "revoice", instruction: "Make it again." }, source: "check" }] }];
    produceWeek.mockImplementationOnce(tracked(["a", "b", "c", "d", "e"]));
    const r = await runDentvidWeek({ clinicId: CLINIC, count: 5 }, { jobId: "w", attemptsMade: 0, attempts: 4 });
    expect(r).toMatchObject({ ready: 5, toppedUp: 0 });
    expect(videos()).toHaveLength(5);
    expect(held()).toHaveLength(0);
    // Nothing was repaired or re-voiced: one narration and one render per video, no top-up.
    expect(produceWeek).toHaveBeenCalledTimes(1);
    expect(prepareNarration).toHaveBeenCalledTimes(5);
    expect(renderPlan).toHaveBeenCalledTimes(5);
    expect(inspected.sort()).toEqual(["a", "b", "c", "d", "e"]);
    // The files stored are the ones first rendered.
    expect(renderPlan.mock.calls.every(([o]) => path.basename((o as { outputPath: string }).outputPath) === "video.mp4")).toBe(true);
    expect(mails).toHaveLength(1);
    expect(mails[0].subject).toMatch(/shadow mode/);
    expect(mails[0].text).toMatch(/5 videos inspected .*3 clean, 2 would have been repaired or held, 0 could not be inspected/);
    expect(mails[0].text).toContain("logo is cut off");
    expect((await inspectSpendSince(ops, Date.now() - 60_000)).inspections).toBe(5);
  });

  it("shadow is the default when DENTVID_INSPECT is not set: findings never change a delivery", async () => {
    inspectorOn({ DENTVID_INSPECT: undefined });
    verdicts.a = [bad("none", "Watermark in a frame")];
    produceWeek.mockImplementationOnce(tracked(["a", "b", "c", "d", "e"]));
    const r = await runDentvidWeek({ clinicId: CLINIC, count: 5 }, { jobId: "w", attemptsMade: 0, attempts: 4 });
    expect(r).toMatchObject({ ready: 5 });
    expect(videos()).toHaveLength(5);
    expect(held()).toHaveLength(0);
  });

  it("shadow mode with Claude down: the week is delivered all the same", async () => {
    inspectorOn({ DENTVID_INSPECT: "shadow" }, true);
    produceWeek.mockImplementationOnce(tracked(["a", "b", "c", "d", "e"]));
    const r = await runDentvidWeek({ clinicId: CLINIC, count: 5 }, { jobId: "w", attemptsMade: 0, attempts: 4 });
    expect(r).toMatchObject({ ready: 5 });
    expect(videos()).toHaveLength(5);
    expect(mails[0].text).toMatch(/5 could not be inspected/);
  });

  it("switched off: renders are stored as before and nothing is inspected", async () => {
    __setInspectorForTests({ DENTVID_INSPECT: "off" });
    produceWeek.mockImplementationOnce(tracked(["a", "b", "c", "d", "e"]));
    const r = await runDentvidWeek({ clinicId: CLINIC, count: 5 }, { jobId: "w", attemptsMade: 0, attempts: 4 });
    expect(r).toMatchObject({ ready: 5 });
    expect(inspected).toEqual([]);
  });
});
