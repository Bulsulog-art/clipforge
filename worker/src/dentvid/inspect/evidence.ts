import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { detectPauses, measureLoudness, probeDuration, type Silence } from "../../dental/audio-master.js";
import { scanKnownMistakes } from "../../dental/known-mistakes.js";
import { scanWorkerKnownMistakes } from "../../dental/known-mistakes-worker.js";
import { subtitleCues, type Cue } from "../../dental/subtitles.js";
import { ASPECTS, FPS, sceneOffsets, totalSeconds, type Scene, type ScenePlan } from "../../remotion/scene-plan.js";
import { inspectVideo, type QaReport } from "../../steps/qa.js";
import { transcribeEleven, transcribeLocal } from "../../steps/transcribe.js";
import { audioFindings, type AudioMeasurements, type Heard } from "./audio.js";
import type { InspectConfig } from "./config.js";
import type { Finding } from "./schema.js";

/**
 * Everything the inspector is shown about one rendered video, gathered
 * before the model call: frames of the file, the narration as heard (the
 * local whisper service where one is configured, else ElevenLabs
 * Speech-to-Text, which is paid and counted), the plan it was rendered from,
 * and the measurements and pattern checks the pipeline already has.
 */

export type Frame = { index: number; atSec: number; scene: number; kind: Scene["kind"]; why: "scene" | "interval" | "end"; file: string; width: number; height: number };

export type Subject = {
  plan: ScenePlan;
  videoPath: string;
  /** The narration's length and pauses as measured when it was made (dental/narration-audio.ts). */
  voiceSeconds?: number;
  pauses?: Silence[];
  /** The loudness the render's own guard measured, when it ran. */
  loudness?: { I: number; TP: number };
};

export type EvidenceContext = {
  clinicName?: string;
  country?: string;
  language?: string;
  /** The topic's service and title: the treatment terms the narration must get right. */
  topic?: { title?: string; service?: string };
  /** The post caption, checked by the reviewers before; shown for context. */
  caption?: string;
  hasLogo?: boolean;
  brandColor?: string;
};

export type Evidence = {
  subject: Subject;
  ctx: EvidenceContext;
  durationSec: number;
  frames: Frame[];
  cues: Cue[];
  heard: Heard | null;
  /** Findings of the deterministic checks (source "check"). */
  checks: Finding[];
  /** What the transcription cost (0 on the local service). */
  transcriptUsd?: number;
  /** Plain measurements, for the prompt. */
  facts: Record<string, string | number | boolean | null>;
};

/** Seconds into a scene at which its text has finished animating in. */
const SETTLE_S = 1.0;

/** The scene showing at `t`. */
export function sceneAt(plan: ScenePlan, t: number): number {
  const offsets = sceneOffsets(plan).map((f) => f / FPS);
  let at = 0;
  for (let i = 0; i < offsets.length; i++) if (t >= offsets[i]) at = i;
  return at;
}

/**
 * When to look: once in every scene after its text has settled, then every
 * `everySec` across the whole video, and just before the end. Kept to
 * `max` by dropping interval frames first, never a scene's own frame.
 */
export function frameTimes(plan: ScenePlan, durationSec: number, everySec: number, max: number): { atSec: number; why: Frame["why"] }[] {
  const dur = Math.max(0.2, durationSec);
  const starts = sceneOffsets(plan).map((f) => f / FPS);
  const picks: { atSec: number; why: Frame["why"] }[] = [];
  starts.forEach((s, i) => {
    const end = i + 1 < starts.length ? starts[i + 1] : dur;
    picks.push({ atSec: Math.min(end - 0.15, s + Math.min(SETTLE_S, (end - s) * 0.6)), why: "scene" });
  });
  picks.push({ atSec: Math.max(0, dur - 0.3), why: "end" });
  const interval: { atSec: number; why: Frame["why"] }[] = [];
  for (let t = everySec / 2; t < dur - 0.3; t += everySec) if (!picks.some((p) => Math.abs(p.atSec - t) < 0.4)) interval.push({ atSec: t, why: "interval" });
  const room = Math.max(0, max - picks.length);
  const step = interval.length > room ? interval.length / Math.max(1, room) : 1;
  const kept = room === 0 ? [] : interval.filter((_, i) => Math.floor(i / step) !== Math.floor((i - 1) / step) || i === 0).slice(0, room);
  return [...picks, ...kept]
    .map((p) => ({ ...p, atSec: Math.round(Math.max(0, Math.min(dur - 0.05, p.atSec)) * 100) / 100 }))
    .sort((a, b) => a.atSec - b.atSec)
    .slice(0, Math.max(max, picks.length));
}

function ffmpeg(args: string[]): Promise<string> {
  return new Promise((resolve, reject) =>
    execFile("ffmpeg", ["-hide_banner", "-nostats", ...args], { maxBuffer: 16 * 1024 * 1024 }, (err, _out, stderr) => (err ? reject(new Error(`ffmpeg: ${String(stderr).trim().split("\n").slice(-2).join(" | ") || err.message}`)) : resolve(String(stderr)))),
  );
}

/** The frame size sent to the model for a plan: `px` on the long side, even numbers. */
export function frameSize(plan: Pick<ScenePlan, "aspect">, px: number): { width: number; height: number } {
  const [w, h] = ASPECTS[plan.aspect];
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return w >= h ? { width: even(px), height: even((px * h) / w) } : { width: even((px * w) / h), height: even(px) };
}

export async function extractFrames(videoPath: string, plan: ScenePlan, times: { atSec: number; why: Frame["why"] }[], dir: string, px: number): Promise<Frame[]> {
  await fs.mkdir(dir, { recursive: true });
  const { width, height } = frameSize(plan, px);
  const frames: Frame[] = [];
  for (const [i, t] of times.entries()) {
    const file = path.join(dir, `f${String(i + 1).padStart(2, "0")}.jpg`);
    await ffmpeg(["-v", "error", "-y", "-ss", t.atSec.toFixed(2), "-i", videoPath, "-frames:v", "1", "-vf", `scale=${width}:${height}`, "-q:v", "4", file]);
    const scene = sceneAt(plan, t.atSec);
    frames.push({ index: i + 1, atSec: t.atSec, scene, kind: plan.scenes[scene].kind, why: t.why, file, width, height });
  }
  return frames;
}

/** Mean luma (0..255) of each sampled frame of the file, one sample every `everySec`. */
export async function lumaSamples(videoPath: string, everySec: number): Promise<{ atSec: number; luma: number }[]> {
  const log = await ffmpeg(["-v", "info", "-i", videoPath, "-an", "-vf", `fps=1/${everySec},signalstats,metadata=print:key=lavfi.signalstats.YAVG`, "-f", "null", "-"]);
  return parseLuma(log);
}

export function parseLuma(log: string): { atSec: number; luma: number }[] {
  const out: { atSec: number; luma: number }[] = [];
  let t: number | null = null;
  for (const line of log.split("\n")) {
    const p = line.match(/pts_time:([\d.]+)/);
    if (p) t = Number(p[1]);
    const y = line.match(/lavfi\.signalstats\.YAVG=([\d.]+)/);
    if (y && t !== null) out.push({ atSec: t, luma: Number(y[1]) });
  }
  return out;
}

/** A frame darker than this (mean luma of 255) reads as a black or dead frame behind the text. */
export const DARK_LUMA = 18;
/** A cut further than this from every pause falls inside a spoken sentence. */
export const CUT_OFF_PAUSE_S = 0.6;

/** The on-screen lines of a plan, hook first. */
export function screenText(plan: ScenePlan): { hook?: string; screen: string[] } {
  const screen: string[] = [];
  let hook: string | undefined;
  for (const s of plan.scenes) {
    if (s.kind === "hook") {
      hook ??= s.text;
      if (s.sub) screen.push(s.sub);
    } else if (s.kind === "statement" || s.kind === "quote" || s.kind === "cta") screen.push(s.text);
    else if (s.kind === "list") screen.push(s.heading, ...s.items);
    else if (s.kind === "stat") screen.push(`${s.value} ${s.label}`, ...(s.context ? [s.context] : []));
    else if (s.kind === "compare") screen.push(`${s.left.label}: ${s.left.text}`, `${s.right.label}: ${s.right.text}`);
    else if (s.kind === "footage" && s.caption) screen.push(s.caption);
  }
  return { hook, screen };
}

const check = (category: Finding["category"], severity: Finding["severity"], problem: string, action: Finding["fix"]["action"], instruction: string, extra: Partial<Finding> = {}): Finding => ({ category, severity, problem, fix: { action, instruction }, source: "check", ...extra });

/** The checks that need no model: pure, from the measurements. */
export function deterministicFindings(a: {
  plan: ScenePlan;
  ctx: EvidenceContext;
  qa?: QaReport;
  luma?: { atSec: number; luma: number }[];
  pauses?: Silence[];
  audio: AudioMeasurements;
  transcriptRequired: boolean;
}): Finding[] {
  const out: Finding[] = [];
  const { plan } = a;
  // 1. The known-mistakes scanners over the text as rendered (they ran on the draft; a repair must not bring one back).
  const { hook, screen } = screenText(plan);
  const parts = { hook, screen, narration: plan.voiceover?.text };
  const lang = plan.language ?? a.ctx.language;
  for (const h of [...scanKnownMistakes(parts, lang), ...scanWorkerKnownMistakes(parts, lang, undefined, a.ctx.country)])
    out.push(check(h.where === "narration" ? "script" : "text", "major", `Known mistake ${h.id} in the ${h.where}: "${h.line}" (${h.why})`, "rewrite", h.fix.slice(0, 380), /^KM-\d+$/.test(h.id) ? { knownMistake: h.id } : {}));
  // 2. The file: black frames, the wrong shape, no sound.
  if (!a.qa) out.push(check("frames", "blocker", "The rendered file could not be measured.", "rerender", "Render the video again."));
  else {
    const [w, h] = ASPECTS[plan.aspect];
    const { width, height, blackSec, hasAudio, meanVolumeDb } = a.qa.stats;
    if (!width || !height || Math.abs(width / height - w / h) > 0.01) out.push(check("frames", "blocker", `The file is ${width}x${height}, not ${plan.aspect}.`, "rerender", "Render the video again."));
    if (blackSec > 0.5) out.push(check("frames", "major", `${blackSec.toFixed(1)} s of black frames.`, "rerender", "Render the video again."));
    if (plan.voiceover?.text?.trim() && (!hasAudio || meanVolumeDb === null || meanVolumeDb < -45)) out.push(check("audio", "blocker", "The video has a narration script and no audible sound.", "revoice", "Make the narration again and render."));
  }
  // 3. Dark scenes: a frame that is almost black behind its text.
  const dark = (a.luma ?? []).filter((s) => s.luma < DARK_LUMA);
  if (dark.length) out.push(check("frames", "major", `${dark.length} sampled frame${dark.length === 1 ? " is" : "s are"} almost black (first at ${dark[0].atSec.toFixed(1)} s, mean luma ${dark[0].luma.toFixed(0)} of 255).`, plan.backgrounds?.length ? "repick_photo" : "rerender", "Use other photos behind the cards, or render again.", { atSec: dark[0].atSec, scene: sceneAt(plan, dark[0].atSec) }));
  // 4. Cards against the voice: a cut in the middle of a sentence.
  if (a.pauses?.length && plan.scenes.length > 1) {
    const cuts = sceneOffsets(plan).slice(1).map((f) => f / FPS);
    const voiceEnd = Math.max(...a.pauses.map((p) => p.start), 0);
    const off = cuts.filter((c) => c < voiceEnd && !a.pauses!.some((p) => c >= p.start - CUT_OFF_PAUSE_S && c <= p.end + CUT_OFF_PAUSE_S));
    if (off.length > Math.max(1, Math.floor(cuts.length / 3)))
      out.push(check("caption", "major", `${off.length} of ${cuts.length} card changes fall inside a spoken sentence (first at ${off[0].toFixed(1)} s).`, "retime", "Fit the cards to the narration's pauses again.", { atSec: off[0] }));
  }
  // 5. The narration itself.
  if (plan.voiceover?.text?.trim())
    out.push(
      ...audioFindings(a.audio, {
        script: plan.voiceover.text,
        language: lang,
        keyTerms: [a.ctx.clinicName ?? "", a.ctx.topic?.service ?? ""].filter(Boolean),
        transcriptRequired: a.transcriptRequired,
      }),
    );
  return out;
}

export type TranscriptResult = { heard: Heard; engine: "local" | "scribe" | "test"; /** True when the call is billed (ElevenLabs Scribe). */ paid: boolean };

export type EvidenceDeps = {
  /** The transcription. Injected in tests and the dry run (free). */
  transcribe?: (audioPath: string, language: string) => Promise<Heard | null>;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  log?: (msg: string, extra?: Record<string, unknown>) => void;
};

/**
 * The finished audio as heard. ElevenLabs Speech-to-Text (Scribe) is the
 * engine: its key is on the production worker, which has no whisper service.
 * The local faster-whisper service is used instead only where
 * WHISPER_LOCAL_URL is set, and Scribe takes over if it fails. Throws when
 * neither answers: the caller records "no transcript", which holds the video.
 *
 * Scribe is asked for the script's language (its best word accuracy). A
 * narration spoken in another language then comes back as words that do not
 * match the script, which is the word-mismatch finding; only the local
 * service reports a detected language of its own.
 */
export async function finalTranscript(audioPath: string, language: string, env: Record<string, string | undefined> = process.env, fetchImpl: typeof fetch = fetch, log?: EvidenceDeps["log"]): Promise<TranscriptResult> {
  const url = (env.WHISPER_LOCAL_URL ?? "").trim();
  if (url) {
    try {
      return { heard: await transcribeLocal(url, audioPath, language), engine: "local", paid: false };
    } catch (e) {
      log?.("inspector: the local transcription failed, using ElevenLabs Speech-to-Text", { err: (e as Error).message.slice(0, 160) });
    }
  }
  return { heard: await transcribeEleven(audioPath, language, env, fetchImpl), engine: "scribe", paid: true };
}

/** Gather the evidence for one render: ffmpeg, and one transcription (paid on Scribe; `transcriptUsd` says what it cost). */
export async function gatherEvidence(subject: Subject, ctx: EvidenceContext, cfg: InspectConfig, workDir: string, deps: EvidenceDeps = {}): Promise<Evidence> {
  const { plan, videoPath } = subject;
  const lang = plan.language ?? ctx.language;
  const durationSec = await probeDuration(videoPath).catch(() => totalSeconds(plan));
  const frames = await extractFrames(videoPath, plan, frameTimes(plan, durationSec, cfg.frameEverySec, cfg.maxFrames), path.join(workDir, "frames"), cfg.framePx);
  const qa = await inspectVideo(videoPath, { width: 0, height: 0, expectAudio: !!plan.voiceover?.text?.trim() }).catch(() => undefined);
  const luma = await lumaSamples(videoPath, cfg.frameEverySec).catch(() => undefined);
  // The finished file's own sound: a music bed hides the pauses, so they are only read without one.
  const narrated = !!plan.voiceover?.text?.trim();
  const silences = narrated && (plan.music ?? "none") === "none" ? await detectPauses(videoPath, 0.02).catch(() => undefined) : undefined;
  const loudness = subject.loudness ?? (narrated ? await measureLoudness(videoPath).catch(() => undefined) : undefined);
  let heard: Heard | null = null;
  let heardError: string | undefined;
  let engine: TranscriptResult["engine"] | "none" = "none";
  let transcriptUsd = 0;
  if (narrated) {
    try {
      const wav = path.join(workDir, "final-audio.wav");
      await ffmpeg(["-v", "error", "-y", "-i", videoPath, "-vn", "-ac", "1", "-ar", "16000", wav]);
      const l2 = (lang ?? "en").slice(0, 2);
      if (deps.transcribe) {
        heard = await deps.transcribe(wav, l2);
        engine = "test";
        if (!heard) heardError = "no transcription service answered";
      } else {
        const t = await finalTranscript(wav, l2, deps.env, deps.fetchImpl, deps.log);
        heard = t.heard;
        engine = t.engine;
        // Billed by the length of the audio, whatever came back.
        if (t.paid) transcriptUsd = Math.round((durationSec / 3600) * cfg.scribeUsdPerHour * 10000) / 10000;
        // A transcript with no words of a narrated video is no transcript.
        if (!heard.text.trim() && !heard.words.length) {
          heard = null;
          heardError = "the transcription came back empty";
        }
      }
    } catch (e) {
      heardError = (e as Error).message.slice(0, 160);
    }
  }
  const audio: AudioMeasurements = { durationSec, loudness, silences, heard, heardError };
  const checks = deterministicFindings({ plan, ctx, qa, luma, pauses: subject.pauses, audio, transcriptRequired: cfg.transcriptRequired });
  const cues = subtitleCues(plan.voiceover?.text, subject.voiceSeconds, subject.pauses, lang)?.cues ?? [];
  return {
    subject,
    ctx,
    durationSec,
    frames,
    cues,
    heard,
    checks,
    transcriptUsd,
    facts: {
      durationSec: Math.round(durationSec * 10) / 10,
      loudnessLufs: loudness && Number.isFinite(loudness.I) ? loudness.I : null,
      truePeakDb: loudness && Number.isFinite(loudness.TP) ? loudness.TP : null,
      blackSec: qa?.stats.blackSec ?? null,
      longestSilenceSec: qa?.stats.longestSilenceSec ?? null,
      darkestLuma: luma?.length ? Math.round(Math.min(...luma.map((s) => s.luma))) : null,
      transcript: heard ? engine : "none",
    },
  };
}
