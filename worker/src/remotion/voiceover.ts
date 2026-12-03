import ffmpeg from "fluent-ffmpeg";
import { synthesizeSpeech } from "../steps/tts.js";
import { DEFAULT_ELEVEN_MODEL, ttsChars, type ElevenConfig, type TtsProvider } from "../dental/elevenlabs.js";
import { FPS, LIMITS, totalSeconds, type ScenePlan } from "./scene-plan.js";

/**
 * Narration for a scene plan.
 *
 * The plan's scene lengths are the model's guess at reading speed; real
 * speech is whatever length it is. Rendered as-is, a narration longer than
 * the video is cut off mid-sentence. So the plan is stretched to the
 * narration, within the renderer's limits. A plan that runs on more than
 * SILENT_END_SLACK past the voice is shortened: first the closing card, which
 * carries the silent tail, down to END_HOLD_SECONDS; then, only if it is still
 * too long, the other cards in proportion (never below MIN_SHRINK of the
 * model's timing for that card, which is what keeps text readable).
 */

/** Seconds of video kept after the last word, so it does not end abruptly. */
export const TAIL_SECONDS = 0.8;

/**
 * A plan longer than the voice by more than this is shortened (F7, 2026-12-03:
 * two videos of a test week ended on 4.3 s and 5.2 s of silence after the last
 * word, because the plan was only ever stretched).
 */
export const SILENT_END_SLACK = 1.0;
/** Shortening never takes a voiced card below this share of the model's timing for it, so text stays readable. */
export const MIN_SHRINK = 0.75;
/** The last card stays at least this long, so the closing line can still be read after the voice ends. */
export const END_HOLD_SECONDS = 2.0;

/**
 * KM-115 (review round 1): squeezing every card by one factor moved cuts that
 * sat on sentence ends into the middle of sentences (v3 of the test week: the
 * crown list left while "and seals the top" was still being said). The
 * surplus sits on the closing card (in the model's plan it covers the silent
 * tail), so it comes off there first; the voiced cards keep the model's timing
 * unless the plan is still more than SILENT_END_SLACK too long, and then lose
 * only what is still over.
 */
function shrinkPlan(plan: ScenePlan, current: number, target: number): ScenePlan {
  const { min, max } = LIMITS.sceneSeconds;
  const round = (n: number) => Math.round(n * 10) / 10;
  const ceil = (n: number) => Math.ceil(n * 10 - 1e-6) / 10;
  const last = plan.scenes.length - 1;
  const scenes = plan.scenes.map((s) => ({ ...s }));
  // The plan ends SILENT_END_SLACK after the target, not on it: the closing card
  // usually starts in the pause after the last word (snapScenesToPauses moves
  // its cut there), and must still be a full card after that (v2 of the test
  // week: its last sentence ran 0.9 s past the model's cut).
  const goal = target + SILENT_END_SLACK;
  // 1. The closing card, down to its reading hold.
  const endFloor = Math.min(scenes[last].seconds, Math.max(min, END_HOLD_SECONDS));
  const fromEnd = Math.max(0, Math.min(current - goal, scenes[last].seconds - endFloor));
  scenes[last].seconds = Math.max(endFloor, ceil(scenes[last].seconds - fromEnd));
  let total = scenes.reduce((a, s) => a + s.seconds, 0);
  // 2. Only what is still too long comes off the voiced cards, in proportion.
  if (total > goal + 0.05 && last > 0) {
    const body = total - scenes[last].seconds;
    const factor = Math.max(MIN_SHRINK, (goal - scenes[last].seconds) / body);
    for (let i = 0; i < last; i++) scenes[i].seconds = Math.min(max, Math.max(min, round(plan.scenes[i].seconds * factor)));
    total = scenes.reduce((a, s) => a + s.seconds, 0);
  }
  if (total < LIMITS.totalSeconds.min || !(total < current)) return plan;
  return { ...plan, scenes } as ScenePlan;
}

export function fitPlanToVoice(plan: ScenePlan, voiceSeconds: number): ScenePlan {
  const current = totalSeconds(plan);
  const target = Math.min(LIMITS.totalSeconds.max, voiceSeconds + TAIL_SECONDS);
  if (voiceSeconds > 0 && current > target + SILENT_END_SLACK) return shrinkPlan(plan, current, target);
  if (!(target > current)) return plan;

  const factor = target / current;
  const round = (n: number) => Math.round(n * 10) / 10;
  const clamp = (n: number) => Math.min(LIMITS.sceneSeconds.max, Math.max(LIMITS.sceneSeconds.min, n));
  const scenes = plan.scenes.map((s) => ({ ...s, seconds: clamp(round(s.seconds * factor)) }));

  // Scenes that hit the per-scene ceiling leave time unplaced; give it to
  // the scenes that still have room, so the total still covers the voice.
  let short = target - scenes.reduce((a, s) => a + s.seconds, 0);
  for (let guard = 0; short > 0.05 && guard < 20; guard++) {
    const room = scenes.filter((s) => s.seconds < LIMITS.sceneSeconds.max);
    if (!room.length) break;
    const each = short / room.length;
    for (const s of room) s.seconds = clamp(round(s.seconds + each));
    short = target - scenes.reduce((a, s) => a + s.seconds, 0);
  }
  return { ...plan, scenes } as ScenePlan;
}

/** A stretch of silence in the narration, in seconds from its start (= from frame 0). */
export type Pause = { start: number; end: number };

/** How far a cut may move to land in a pause, seconds. Further than this it is probably the wrong pause. */
export const SNAP_RANGE = 1.0;
/** Pauses shorter than this are breaths inside a sentence, not the gap between two. */
export const MIN_SNAP_PAUSE = 0.2;
/** The cut lands this long before the next words start, so the new card is up as they are heard. */
const CUT_LEAD = 0.15;
/** Seconds of distance one second of pause length is worth when choosing between pauses. */
const LENGTH_WEIGHT = 0.5;
/** Two silences this close together are one pause with a click or a breath in it (TTS leaves ~0.14 s of breath noise mid-pause). */
const BLIP = 0.15;

/** Joins silences split by a blip (a breath, a click) into the one pause they are. Detect with a short minimum (50 ms) and merge here: a 0.5 s pause in three pieces is invisible to a 0.2 s detector. */
export function mergePauses(pauses: Pause[]): Pause[] {
  const out: Pause[] = [];
  for (const p of [...pauses].sort((a, b) => a.start - b.start)) {
    const last = out.at(-1);
    if (last && p.start - last.end < BLIP) last.end = Math.max(last.end, p.end);
    else out.push({ ...p });
  }
  return out;
}

/**
 * Moves each cut between scenes into the nearest pause in the narration.
 *
 * Scene lengths are the model's guess at reading time, stretched in
 * proportion to the real narration (fitPlanToVoice), so a card regularly
 * changed in the middle of a spoken sentence: in the English brushing sample
 * the cut at 14.0 s falls 0.8 s into a phrase and the one at 6.0 s 0.13 s
 * after the next sentence has started (silencedetect on the published mp4,
 * pauses at 12.7-13.2 s and 5.4-5.9 s). The TTS leaves a clear gap between
 * sentences; each cut is moved to the best one near it (within SNAP_RANGE:
 * near, and long rather than short — a "?" inside the hook is a shorter gap
 * than the end of it), just before the next sentence starts, so the card
 * changes when the voice does.
 *
 * Deterministic and conservative: cuts keep their order, each pause is used
 * once, every scene stays within the plan's length limits, the total running
 * time is unchanged, and a cut with no pause near it stays where it was.
 */
export function snapScenesToPauses(plan: ScenePlan, pauses: Pause[]): ScenePlan {
  const n = plan.scenes.length;
  if (n < 2) return plan;
  const { min, max } = LIMITS.sceneSeconds;
  const total = plan.scenes.reduce((a, s) => a + s.seconds, 0);
  const cuts: number[] = [];
  let acc = 0;
  for (const s of plan.scenes.slice(0, -1)) cuts.push((acc += s.seconds));

  // Where a cut would go for each pause: late in the gap, but never in its first half.
  const targets = mergePauses(pauses)
    .filter((p) => p.end - p.start >= MIN_SNAP_PAUSE && p.start > 0 && p.end < total)
    .map((p) => ({ at: Math.max((p.start + p.end) / 2, p.end - CUT_LEAD), length: p.end - p.start }))
    .sort((a, b) => a.at - b.at);
  // A longer pause is more likely the end of a sentence than a comma or a "?"
  // inside one: it wins over a nearer short one unless that is much nearer.
  const cost = (t: { at: number; length: number }, cut: number) => Math.abs(t.at - cut) - LENGTH_WEIGHT * t.length;
  const used = new Set<number>();

  const snapped: number[] = [];
  let prev = 0;
  for (const [k, cut] of cuts.entries()) {
    // Room the scenes still to come need, so a cut never squeezes them under the minimum.
    const after = n - 1 - k;
    const lo = prev + min;
    // ...nor leaves the next scene, if its own cut stays put, under the minimum.
    const hi = Math.min(prev + max, total - after * min, (cuts[k + 1] ?? total) - min);
    let best: number | undefined;
    for (const [j, t] of targets.entries()) {
      if (used.has(j) || t.at < lo || t.at > hi || Math.abs(t.at - cut) > SNAP_RANGE) continue;
      if (best === undefined || cost(t, cut) < cost(targets[best], cut)) best = j;
    }
    let at = cut;
    if (best !== undefined) {
      used.add(best);
      at = targets[best].at;
    }
    at = Math.min(Math.max(at, lo), hi);
    snapped.push(at);
    prev = at;
  }
  const last = total - prev;
  if (last < min - 1e-9 || last > max + 1e-9) return plan;

  // Seconds on the frame grid, so rounding never drifts the total.
  const grid = (t: number) => Math.round(t * FPS) / FPS;
  const edges = [0, ...snapped.map(grid), grid(total)];
  const scenes = plan.scenes.map((s, i) => ({ ...s, seconds: Math.round((edges[i + 1] - edges[i]) * 1000) / 1000 }));
  if (scenes.some((s) => s.seconds < min - 1e-9 || s.seconds > max + 1e-9)) return plan;
  return { ...plan, scenes } as ScenePlan;
}

export function probeSeconds(file: string): Promise<number> {
  return new Promise((resolve, reject) =>
    ffmpeg.ffprobe(file, (err, data) => (err ? reject(err) : resolve(Number(data.format.duration ?? 0)))),
  );
}

/**
 * Speak the plan's voiceover and return the audio plus a plan timed to it.
 * No voiceover in the plan → the plan unchanged and no audio.
 *
 * ElevenLabs only (no OpenAI since 2026-12-01). A failed synthesis is tried
 * `tries` times in all (default 2: one retry), then this throws
 * "narration failed on ElevenLabs after N tries: …" and the caller fails the
 * video (a silent video is never made); there is no fallback provider.
 */
export type VoiceOptions = {
  /**
   * DentVideo's ElevenLabs settings (dental/elevenlabs.ts resolveEleven).
   * Without them (ClipForge) the plan's voice label is mapped to an
   * ElevenLabs voice (steps/tts.ts clipforgeVoiceId).
   */
  eleven?: ElevenConfig;
  /** Synthesis attempts in all; default 2. The week run retries in its own loop and passes 1. */
  tries?: number;
  /** Called after a failed attempt that will be tried again. */
  onRetry?: (err: Error, attempt: number) => void;
  /** Tests: the HTTP client and environment ElevenLabs is called with. */
  elevenFetch?: typeof fetch;
  elevenEnv?: Record<string, string | undefined>;
};

export const VOICE_TRIES = 2;

export type Voiceover = {
  plan: ScenePlan;
  voiceoverPath?: string;
  voiceSeconds?: number;
  /** "elevenlabs:<model>". */
  voiceModel?: string;
  /** Which provider spoke, and how many characters it was sent (metering). */
  ttsProvider?: TtsProvider;
  ttsChars?: number;
};

export async function prepareVoiceover(plan: ScenePlan, workDir: string, opts: VoiceOptions = {}): Promise<Voiceover> {
  const text = plan.voiceover?.text?.trim();
  if (!text) return { plan };
  const tries = Math.max(1, opts.tries ?? VOICE_TRIES);
  const model = opts.eleven?.model ?? DEFAULT_ELEVEN_MODEL;
  let audioPath: string | undefined;
  let last: Error | undefined;
  for (let n = 1; n <= tries && !audioPath; n++) {
    try {
      audioPath = (
        await synthesizeSpeech({
          text,
          voiceId: plan.voiceover?.voice ?? "nova",
          eleven: opts.eleven,
          workDir,
          label: "voiceover",
          env: opts.elevenEnv,
          fetchImpl: opts.elevenFetch,
        })
      ).audioPath;
    } catch (e) {
      last = e as Error;
      if (n < tries) opts.onRetry?.(last, n);
    }
  }
  if (!audioPath) throw new Error(`narration failed on ElevenLabs after ${tries} ${tries === 1 ? "try" : "tries"}: ${last?.message ?? "unknown error"}`);
  const loud = await normalizeLoudness(audioPath);
  const voiceSeconds = await probeSeconds(loud);
  return { plan: fitPlanToVoice(plan, voiceSeconds), voiceoverPath: loud, voiceSeconds, voiceModel: `elevenlabs:${model}`, ttsProvider: "elevenlabs", ttsChars: ttsChars(text) };
}

/** Narration target: a little under the platforms' ~-14 so music and peaks keep headroom. */
export const LOUDNESS = { I: -16, TP: -1.5, LRA: 11 } as const;

export type LoudnormMeasure = {
  input_i: string;
  input_tp: string;
  input_lra: string;
  input_thresh: string;
  target_offset: string;
};

/** Pull loudnorm's `print_format=json` block out of ffmpeg's stderr. */
export function parseLoudnormJson(stderr: string): LoudnormMeasure | null {
  const m = stderr.match(/\{[^{}]*"input_i"[^{}]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as Record<string, unknown>;
    const keys = ["input_i", "input_tp", "input_lra", "input_thresh", "target_offset"] as const;
    // Silence measures as -inf, which the second pass rejects.
    if (!keys.every((k) => Number.isFinite(Number(j[k])))) return null;
    return Object.fromEntries(keys.map((k) => [k, String(j[k])])) as LoudnormMeasure;
  } catch {
    return null;
  }
}

/** The loudnorm filter: linear two-pass when a measurement is given, dynamic one-pass otherwise. */
export function loudnormFilter(m?: LoudnormMeasure | null): string {
  const base = `loudnorm=I=${LOUDNESS.I}:TP=${LOUDNESS.TP}:LRA=${LOUDNESS.LRA}`;
  if (!m) return base;
  return (
    `${base}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}` +
    `:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`
  );
}

function measureLoudness(input: string): Promise<LoudnormMeasure | null> {
  return new Promise((resolve) => {
    try {
      ffmpeg(input)
        .audioFilters(`${loudnormFilter()}:print_format=json`)
        .noVideo()
        .format("null")
        .on("end", (_out: string | null, err: string | null) => resolve(parseLoudnormJson(err ?? "")))
        .on("error", () => resolve(null))
        .save("-");
    } catch {
      resolve(null);
    }
  });
}

/**
 * TTS comes out quiet (the OpenAI voices used until 2026-12 measured -26 and
 * -20 LUFS on 2026-11-08); Reels/TikTok/Shorts play at about -14, so
 * unnormalised narration sounds noticeably quieter than the videos around it
 * in a feed. Bring it to -16 LUFS (true peak -1.5 dB).
 *
 * Two-pass: measure first, then apply one linear gain, which keeps the
 * voice's natural dynamics (one-pass loudnorm pumps on short clips). If the
 * measurement fails it falls back to one pass. Fail-soft: if the encode
 * fails the original file is used. Sample rate is pinned to 48 kHz because
 * loudnorm resamples to 192 kHz internally.
 */
export async function normalizeLoudness(input: string): Promise<string> {
  const out = input.replace(/(\.[a-z0-9]+)?$/i, ".loud.mp3");
  const measured = await measureLoudness(input);
  return new Promise((resolve) => {
    try {
      ffmpeg(input)
        .audioFilters(loudnormFilter(measured))
        .audioCodec("libmp3lame")
        .audioBitrate("160k")
        .audioFrequency(48000)
        .on("end", () => resolve(out))
        .on("error", () => resolve(input))
        .save(out);
    } catch {
      resolve(input);
    }
  });
}
