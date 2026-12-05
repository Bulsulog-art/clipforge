import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ScenePlan } from "../remotion/scene-plan.js";

vi.mock("../remotion/voiceover.js", async (orig) => ({
  ...(await orig<typeof import("../remotion/voiceover.js")>()),
  prepareVoiceover: vi.fn(),
}));
vi.mock("./audio-master.js", () => ({ masterNarration: vi.fn(), mixNarrationWithMusic: vi.fn(), detectPauses: vi.fn() }));

const { prepareVoiceover, fitPlanToVoice, MIN_SHRINK } = await import("../remotion/voiceover.js");
const { masterNarration, mixNarrationWithMusic, detectPauses } = await import("./audio-master.js");
const { prepareNarration, speechPlan } = await import("./narration-audio.js");

const plan = (text?: string): ScenePlan =>
  ({
    title: "t",
    aspect: "9:16",
    theme: "sunrise",
    music: "none",
    scenes: [
      { kind: "hook", text: "Hook", seconds: 5 },
      { kind: "cta", text: "Ask us", seconds: 5 },
    ],
    ...(text ? { voiceover: { text, voice: "nova" } } : {}),
  }) as ScenePlan;

const tts = vi.mocked(prepareVoiceover);
const master = vi.mocked(masterNarration);
const mix = vi.mocked(mixNarrationWithMusic);
const pauses = vi.mocked(detectPauses);

beforeEach(() => {
  tts.mockReset();
  master.mockReset();
  mix.mockReset();
  pauses.mockReset();
  pauses.mockResolvedValue([]);
  tts.mockImplementation(async (p) => ({ plan: p, voiceoverPath: "/w/voiceover.loud.mp3", voiceSeconds: 9, voiceModel: "tts-1-hd" }));
  master.mockImplementation(async (_in, out) => ({ path: out, seconds: 14, gainDb: 3, before: { I: -17, TP: -1, LRA: 3, thresh: -27 } }));
});

describe("speechPlan", () => {
  it("replaces only the narration text", () => {
    const p = speechPlan(plan("Plakları günde 20-22 saat takın!"), "tr");
    expect(p.voiceover?.text).toBe("Plakları günde yirmi ile yirmi iki saat takın.");
    expect(p.scenes).toEqual(plan().scenes);
  });
  it("no narration → unchanged", () => {
    const p = plan();
    expect(speechPlan(p, "tr")).toBe(p);
  });
});

describe("prepareNarration", () => {
  it("speaks the normalised text, masters it, and keeps the narrator's words in the plan", async () => {
    const r = await prepareNarration(plan("Hastaların %80'i memnun!"), "/w", "tr", { eleven: { voiceId: "ZgndNiUCwSn9oAFrs6rJ", model: "eleven_multilingual_v2" } });
    expect(tts.mock.calls[0][0].voiceover?.text).toBe("Hastaların yüzde sekseni memnun.");
    expect(r.plan.voiceover?.text).toBe("Hastaların %80'i memnun!");
    expect(r.voiceoverPath).toBe("/w/voiceover.master.wav");
    expect(r.mastered).toBe(true);
    expect(r.voiceModel).toBe("tts-1-hd");
  });
  it("stretches the plan to the mastered length (slower speech is longer)", async () => {
    const r = await prepareNarration(plan("Brush twice a day."), "/w", "en");
    expect(r.voiceSeconds).toBe(14);
    expect(r.plan.scenes.reduce((a, s) => a + s.seconds, 0)).toBeGreaterThanOrEqual(14);
  });
  it("moves the cut between scenes into the pause between two sentences of the mastered voice", async () => {
    // Plan stretched to 14.8 s (two 7.4 s scenes); the voice pauses between sentences at 6.1-6.6 s.
    pauses.mockResolvedValueOnce([{ start: 6.1, end: 6.6 }]);
    const r = await prepareNarration(plan("First sentence. Second one."), "/w", "en");
    expect(pauses).toHaveBeenCalledWith("/w/voiceover.master.wav");
    expect(r.plan.scenes[0].seconds).toBeCloseTo(6.45, 1);
    expect(r.plan.scenes.reduce((a, s) => a + s.seconds, 0)).toBeCloseTo(14.8, 1);
  });
  it("a failed pause detection keeps the stretched timing", async () => {
    pauses.mockRejectedValueOnce(new Error("no silencedetect"));
    const onMasterError = vi.fn();
    const r = await prepareNarration(plan("Floss daily."), "/w", "en", { onMasterError });
    expect(r.voiceoverPath).toBe("/w/voiceover.master.wav");
    expect(r.plan.scenes[0].seconds).toBeCloseTo(7.4, 1);
    expect(onMasterError).toHaveBeenCalled();
  });
  it("uses the language's tempo for an old tts-1-hd voice, none for another model (ElevenLabs keeps its pace)", async () => {
    await prepareNarration(plan("Brush twice a day."), "/w", "es");
    expect(master.mock.calls[0][2]?.tempo).toBe(0.92);
    tts.mockImplementationOnce(async (p) => ({ plan: p, voiceoverPath: "/w/voiceover.loud.mp3", voiceSeconds: 9, voiceModel: "elevenlabs:eleven_multilingual_v2" }));
    await prepareNarration(plan("Cepíllate dos veces al día."), "/w", "es");
    expect(master.mock.calls[1][2]?.tempo).toBe(1);
    await prepareNarration(plan("Günde iki kez fırçalayın."), "/w", "tr");
    expect(master.mock.calls[2][2]?.tempo).toBe(1);
  });
  it("a mastering failure keeps the plain voice and reports it", async () => {
    master.mockRejectedValueOnce(new Error("ffmpeg died"));
    const onMasterError = vi.fn();
    const r = await prepareNarration(plan("Floss daily."), "/w", "en", { onMasterError });
    expect(r.voiceoverPath).toBe("/w/voiceover.loud.mp3");
    expect(r.mastered).toBeUndefined();
    expect(onMasterError).toHaveBeenCalledWith(expect.objectContaining({ message: "ffmpeg died" }));
    expect(r.plan.voiceover?.text).toBe("Floss daily.");
  });
  it("mixes music under the mastered voice when given, and survives a mix failure", async () => {
    mix.mockImplementationOnce(async (_v, _m, out) => ({ path: out, seconds: 14.2, gainDb: 0, before: { I: -14, TP: -2, LRA: 3, thresh: NaN } }));
    const r = await prepareNarration(plan("Floss daily."), "/w", "en", { musicPath: "/w/music.mp3" });
    expect(mix.mock.calls[0].slice(0, 3)).toEqual(["/w/voiceover.master.wav", "/w/music.mp3", "/w/voiceover.mix.wav"]);
    expect(r.voiceoverPath).toBe("/w/voiceover.mix.wav");

    mix.mockRejectedValueOnce(new Error("bad track"));
    const onMasterError = vi.fn();
    const r2 = await prepareNarration(plan("Floss daily."), "/w", "en", { musicPath: "/w/music.mp3", onMasterError });
    expect(r2.voiceoverPath).toBe("/w/voiceover.master.wav");
    expect(onMasterError).toHaveBeenCalled();
  });
  it("no narration: no TTS output, nothing mastered", async () => {
    tts.mockImplementationOnce(async (p) => ({ plan: p }));
    const r = await prepareNarration(plan(), "/w", "en");
    expect(r.voiceoverPath).toBeUndefined();
    expect(master).not.toHaveBeenCalled();
  });
  it("a TTS failure still rejects (the job's own fallback renders without voice)", async () => {
    tts.mockRejectedValueOnce(new Error("quota"));
    await expect(prepareNarration(plan("Floss daily."), "/w", "en")).rejects.toThrow("quota");
  });
});

// KM-115 review round 1: the saved Maple Grove test week (qweek), run through the production
// path (fit to the loud mp3 inside prepareVoiceover, fit to the master, snap to its pauses).
describe("prepareNarration: a plan longer than its voice keeps its cards on the voice", () => {
  const long = (secs: number[]): ScenePlan =>
    ({ ...plan("Words."), scenes: secs.map((seconds, i) => ({ kind: "statement", text: `Card ${i}`, seconds })) }) as ScenePlan;
  const cutsOf = (p: ScenePlan) => p.scenes.slice(0, -1).reduce<number[]>((a, s) => [...a, (a.at(-1) ?? 0) + s.seconds], []);
  const run = async (model: number[], loud: number, mastered: number, silences: { start: number; end: number }[]) => {
    tts.mockImplementationOnce(async (p) => ({ plan: fitPlanToVoice(p, loud), voiceoverPath: "/w/voiceover.loud.mp3", voiceSeconds: loud, voiceModel: "elevenlabs:eleven_multilingual_v2" }));
    master.mockImplementationOnce(async (_in, out) => ({ path: out, seconds: mastered, gainDb: 0, before: { I: -17, TP: -1, LRA: 3, thresh: -27 } }));
    pauses.mockResolvedValueOnce(silences);
    return prepareNarration(long(model), "/w", "en");
  };

  it("v3 (28.5 s plan, 23.67 s voice): every cut stays in a pause between two sentences", async () => {
    const v3Pauses = [
      [0, 0.199], [3.366, 4.045], [5.794, 6.072], [7.244, 7.897], [8.61, 8.723], [9.644, 9.892], [12.353, 12.937], [14.209, 14.262],
      [15.855, 16.13], [16.229, 16.282], [17.595, 17.872], [18.896, 18.95], [19.002, 19.771], [21.939, 22.227], [23.286, 23.671],
    ].map(([start, end]) => ({ start, end }));
    // Where one sentence ends and the next begins (subtitle cues of the saved week).
    const sentenceEnds = [[3.366, 4.045], [7.244, 7.897], [12.353, 12.937], [18.896, 19.771], [23.286, 23.671]];
    const r = await run([3.5, 4, 6, 6, 4, 5], 23.4, 23.671, v3Pauses);
    const cuts = cutsOf(r.plan);
    expect(cuts).toHaveLength(5);
    for (const c of cuts) expect(sentenceEnds.some(([a, b]) => c >= a && c <= b), `cut at ${c.toFixed(2)} s`).toBe(true);
    // The silent closing card is what got shorter.
    const total = r.plan.scenes.reduce((a, s) => a + s.seconds, 0);
    expect(total).toBeLessThanOrEqual(23.671 + 0.8 + 1.05);
    expect(r.plan.scenes.at(-1)!.seconds).toBeGreaterThanOrEqual(1.9);
  });

  it("v2 (25.5 s plan, 21.58 s voice): no cut lands where the voice is speaking", async () => {
    const v2Pauses = [
      [0, 0.187], [0.969, 1.023], [1.486, 1.546], [2.77, 3.52], [5.498, 5.587], [7.53, 7.884], [10.737, 11.472], [12.31, 12.66],
      [13.766, 14.229], [15.235, 15.359], [17.367, 18.181], [19.237, 19.389], [21.192, 21.582],
    ].map(([start, end]) => ({ start, end }));
    const r = await run([3.5, 4, 7, 6, 5], 21.48, 21.582, v2Pauses);
    for (const c of cutsOf(r.plan)) expect(v2Pauses.some((p) => p.end - p.start >= 0.2 && c >= p.start && c <= p.end), `cut at ${c.toFixed(2)} s`).toBe(true);
  });

  it("a narration far shorter than the plan: the readability floor holds against the model's timing, not twice", async () => {
    const model = [3, 6, 7, 6, 4, 4];
    const r = await run(model, 15, 15, []);
    for (const [i, s] of r.plan.scenes.slice(0, -1).entries()) expect(s.seconds).toBeGreaterThanOrEqual(MIN_SHRINK * model[i] - 0.05);
    expect(r.plan.scenes.at(-1)!.seconds).toBeGreaterThanOrEqual(2);
    expect(r.plan.scenes.reduce((a, s) => a + s.seconds, 0)).toBeGreaterThanOrEqual(15 + 0.8);
  });
});
