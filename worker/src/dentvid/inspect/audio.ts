import { SOCIAL_TARGET, type Silence } from "../../dental/audio-master.js";
import { speechRate, speechUnits } from "../../dental/locale.js";
import { speechText } from "../../dental/speech-text.js";
import type { Finding } from "./schema.js";

/**
 * The narration checks (owner priority 2026-12-09: a clinic never gets a
 * wrong sentence or a bad narration). Everything here is deterministic and
 * free: measurements of the finished file (ffmpeg) and a transcript from the
 * local whisper service, compared word by word with the approved script.
 * evidence.ts takes the measurements; this file judges them, so every
 * failure type is tested without audio.
 */

export type HeardWord = { word: string; start: number; end: number };
export type Heard = { language?: string; text: string; words: HeardWord[] };

export type AudioMeasurements = {
  /** Length of the finished video, seconds. */
  durationSec: number;
  /** EBU R128 of the finished file; undefined when it could not be measured. */
  loudness?: { I: number; TP: number };
  /** Silences in the finished audio (start/end seconds), or undefined when not measured (a music bed hides them). */
  silences?: Silence[];
  /** The local transcript of the finished audio; null when there is none. */
  heard: Heard | null;
  /** Why there is no transcript, for the finding. */
  heardError?: string;
};

export type AudioContext = {
  /** The approved narration, as stored on the plan. */
  script: string;
  language: string | undefined;
  /** Words that must come out right: the clinic's name, the treatment. */
  keyTerms?: readonly string[];
  transcriptRequired: boolean;
};

/** Loudness band the owner set: -14 LUFS, one LU either way. */
export const LOUDNESS_TARGET_LUFS = SOCIAL_TARGET.I;
export const LOUDNESS_TOLERANCE_LU = 1;
/** Share of the script's words that may differ before the narration counts as wrong (the transcriber's own slips stay under it). */
export const MAX_WORD_ERROR_RATE = 0.08;
/** This many words in a row missing or added is a dropped or invented phrase, whatever the rate. */
export const MAX_RUN = 2;
/** True peak above this is clipping (the master's ceiling is -1 dBTP). */
export const MAX_TRUE_PEAK_DBTP = -0.5;
/** A pause inside the narration longer than this (the master caps pauses at 0.8 s). */
export const MAX_INNER_SILENCE_S = 1.6;
export const MAX_HEAD_SILENCE_S = 1.5;
/** The video holds its sign-off after the last word; more than this is dead air. */
export const MAX_TAIL_SILENCE_S = 4.5;
/** Less silence than this before the first word or after the last: the word is cut. */
export const MIN_HEAD_S = 0.03;
export const MIN_TAIL_S = 0.1;
/** A burst of sound this short between two silences is a click, not speech (a breath is ~0.14 s). */
export const CLICK_MAX_S = 0.04;
/** Speech rate band, as a share of the language's measured rate (dental/locale.ts). */
export const RATE_BAND: [number, number] = [0.7, 1.35];

const CJK = new Set(["ja", "zh"]);
const lang2 = (l: string | undefined) => (l ?? "").toLowerCase().slice(0, 2);

/** A text as comparable units: lower-cased words without punctuation, or characters for Japanese and Chinese. */
export function words(text: string, language: string | undefined): string[] {
  const l = lang2(language);
  const t = text.normalize("NFKC").toLocaleLowerCase(l || undefined);
  if (CJK.has(l)) return [...t.replace(/[\s\p{P}\p{S}]/gu, "")];
  return t
    .replace(/[’'`´]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(" ")
    .filter(Boolean);
}

function editDistance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
      last = keep;
    }
  }
  return prev[b.length];
}

/** The same word, allowing the transcriber's spelling: one letter off in a word of 5+, two in 9+; a number matches a number word. */
export function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (/^\d+$/.test(a) || /^\d+$/.test(b)) return true;
  const n = Math.max(a.length, b.length);
  if (n < 5) return false;
  return editDistance(a, b) <= (n >= 9 ? 2 : 1);
}

export type WordDiff = {
  expected: number;
  /** Script words not heard, with their position in the script. */
  missing: { word: string; at: number }[];
  /** Heard words that are not in the script, with their time. */
  extra: { word: string; atSec?: number }[];
  /** A script word heard as something else. */
  garbled: { expected: string; heard: string; at: number; atSec?: number }[];
  rate: number;
  longestMissingRun: number;
  longestExtraRun: number;
};

/** Word-by-word alignment of the script with what was heard (edit distance with the tolerant equality above). */
export function diffWords(expected: readonly string[], heard: readonly { word: string; start?: number }[]): WordDiff {
  const n = expected.length;
  const m = heard.length;
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (sameWord(expected[i - 1], heard[j - 1].word) ? 0 : 1));
  const out: WordDiff = { expected: n, missing: [], extra: [], garbled: [], rate: 0, longestMissingRun: 0, longestExtraRun: 0 };
  let i = n;
  let j = m;
  let missRun = 0;
  let extraRun = 0;
  const end = (kind: "m" | "e" | "x") => {
    if (kind !== "m") missRun = 0;
    if (kind !== "e") extraRun = 0;
  };
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (sameWord(expected[i - 1], heard[j - 1].word) ? 0 : 1)) {
      if (!sameWord(expected[i - 1], heard[j - 1].word)) out.garbled.push({ expected: expected[i - 1], heard: heard[j - 1].word, at: i - 1, atSec: heard[j - 1].start });
      end("x");
      i--;
      j--;
    } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
      out.missing.push({ word: expected[i - 1], at: i - 1 });
      end("m");
      out.longestMissingRun = Math.max(out.longestMissingRun, ++missRun);
      i--;
    } else {
      out.extra.push({ word: heard[j - 1].word, atSec: heard[j - 1].start });
      end("e");
      out.longestExtraRun = Math.max(out.longestExtraRun, ++extraRun);
      j--;
    }
  }
  out.missing.reverse();
  out.extra.reverse();
  out.garbled.reverse();
  out.rate = n ? (out.missing.length + out.extra.length + out.garbled.length) / n : m ? 1 : 0;
  return out;
}

/**
 * The script against the transcript: the spoken form (numbers and
 * abbreviations as the voice reads them, dental/speech-text.ts) and the
 * written form are both tried, and the closer one counts, because a
 * transcriber writes "2" for "two" as often as not.
 */
export function compareNarration(script: string, heard: Heard, language: string | undefined): WordDiff {
  const h = heard.words.length
    ? heard.words.flatMap((w) => words(w.word, language).map((x) => ({ word: x, start: w.start })))
    : words(heard.text, language).map((x) => ({ word: x }));
  const spoken = diffWords(words(speechText(script, language), language), h);
  const written = diffWords(words(script, language), h);
  return written.rate < spoken.rate ? written : spoken;
}

const audio = (severity: Finding["severity"], problem: string, action: Finding["fix"]["action"], instruction: string, atSec?: number): Finding => ({
  category: "audio",
  severity,
  ...(atSec !== undefined && Number.isFinite(atSec) ? { atSec: Math.max(0, Math.round(atSec * 10) / 10) } : {}),
  problem,
  fix: { action, instruction },
  source: "check",
});

const REVOICE = "Make the narration again from the approved script and check it again.";

/** Every narration problem the measurements show. Pure. */
export function audioFindings(m: AudioMeasurements, ctx: AudioContext): Finding[] {
  const out: Finding[] = [];
  const script = ctx.script.trim();
  if (!script) return out;
  const l = lang2(ctx.language);

  // 1. The words.
  if (!m.heard) {
    out.push(
      audio(
        ctx.transcriptRequired ? "blocker" : "minor",
        `The narration could not be compared with the script: no transcript of the finished audio (${m.heardError ?? "no transcription service answered"}).`,
        "none",
        "Check ELEVENLABS_API_KEY and the ElevenLabs Speech-to-Text quota (or WHISPER_LOCAL_URL where a local service is used); the video is checked again on the next run.",
      ),
    );
  } else {
    const heardLang = lang2(m.heard.language);
    if (heardLang && l && heardLang !== l) out.push(audio("blocker", `The narration was heard as "${heardLang}", the script is "${l}": wrong language or an accent switch.`, "revoice", REVOICE));
    const diff = compareNarration(script, m.heard, ctx.language);
    const total = diff.missing.length + diff.extra.length + diff.garbled.length;
    const bad = diff.rate > MAX_WORD_ERROR_RATE || diff.longestMissingRun > MAX_RUN || diff.longestExtraRun > MAX_RUN;
    if (total && bad) {
      const parts = [
        diff.missing.length ? `missing: ${diff.missing.slice(0, 8).map((w) => `"${w.word}"`).join(", ")}` : "",
        diff.extra.length ? `extra: ${diff.extra.slice(0, 8).map((w) => `"${w.word}"`).join(", ")}` : "",
        diff.garbled.length ? `garbled: ${diff.garbled.slice(0, 8).map((w) => `"${w.expected}" heard as "${w.heard}"`).join(", ")}` : "",
      ].filter(Boolean);
      out.push(audio("blocker", `The narration does not say the approved script (${total} of ${diff.expected} words differ; ${parts.join("; ")}).`, "revoice", REVOICE, diff.garbled[0]?.atSec ?? diff.extra[0]?.atSec));
    } else if (total) {
      out.push(audio("minor", `${total} of ${diff.expected} words differ between the script and the transcript, within what the transcriber itself gets wrong.`, "none", "No action."));
    }
    // The first or last word gone is a clipped start or end, however small the rate.
    if (diff.expected > 2) {
      const lost = (at: number) => diff.missing.some((w) => w.at === at) || diff.garbled.some((w) => w.at === at);
      if (lost(0)) out.push(audio("major", "The first word of the narration is missing or cut: clipped start.", "revoice", REVOICE, 0));
      if (lost(diff.expected - 1)) out.push(audio("major", "The last word of the narration is missing or cut: clipped end.", "revoice", REVOICE, m.durationSec));
    }
    // Names and treatment terms must come out right.
    const heardSet = m.heard.words.length ? m.heard.words.flatMap((w) => words(w.word, ctx.language)) : words(m.heard.text, ctx.language);
    const scriptWords = new Set([...words(script, ctx.language), ...words(speechText(script, ctx.language), ctx.language)]);
    const off = [...new Set((ctx.keyTerms ?? []).flatMap((t) => words(t, ctx.language)))]
      .filter((t) => t.length >= 4 && scriptWords.has(t))
      .filter((t) => !heardSet.some((h) => sameWord(t, h)));
    if (off.length) out.push(audio("major", `Not heard as written: ${off.map((t) => `"${t}"`).join(", ")} (the clinic's name or a treatment term, mispronounced or garbled).`, "revoice", REVOICE));
  }

  // 2. The sound.
  const s = m.silences;
  if (s) {
    const head = s[0] && s[0].start <= 0.01 ? s[0].end - s[0].start : 0;
    const lastS = s.at(-1);
    const tail = lastS && lastS.end >= m.durationSec - 0.05 ? lastS.end - lastS.start : 0;
    if (head < MIN_HEAD_S) out.push(audio("major", `The sound starts ${head.toFixed(2)} s into the file: the first word is clipped.`, "revoice", REVOICE, 0));
    if (tail < MIN_TAIL_S) out.push(audio("major", `The sound runs to the very end of the file (${tail.toFixed(2)} s of silence after it): the last word is clipped.`, "revoice", REVOICE, m.durationSec));
    if (head > MAX_HEAD_SILENCE_S) out.push(audio("major", `${head.toFixed(1)} s of silence before the narration starts.`, "revoice", REVOICE, 0));
    if (tail > MAX_TAIL_SILENCE_S) out.push(audio("major", `${tail.toFixed(1)} s of silence after the narration ends.`, "retime", "Fit the cards to the narration's length again.", m.durationSec - tail));
    const inner = s.filter((x) => x.start > 0.01 && x.end < m.durationSec - 0.05);
    const longest = inner.reduce((a, x) => (x.end - x.start > a.end - a.start ? x : a), { start: 0, end: 0 });
    if (longest.end - longest.start > MAX_INNER_SILENCE_S) out.push(audio("major", `${(longest.end - longest.start).toFixed(1)} s of silence inside the narration.`, "revoice", REVOICE, longest.start));
    // A sliver of sound between two silences is a click.
    const clicks: number[] = [];
    for (let i = 1; i < s.length; i++) {
      const gap = s[i].start - s[i - 1].end;
      if (gap > 0 && gap <= CLICK_MAX_S) clicks.push(s[i - 1].end);
    }
    if (clicks.length) out.push(audio("major", `${clicks.length} click${clicks.length === 1 ? "" : "s"} in the narration (a burst of sound under ${CLICK_MAX_S * 1000} ms inside a pause).`, "revoice", REVOICE, clicks[0]));
    // Speech rate, over the stretch from the first word to the last.
    const span = m.durationSec - head - tail;
    if (span > 3) {
      const rate = speechUnits(script, ctx.language) / span;
      const base = speechRate(ctx.language);
      const share = rate / base.perSecond;
      if (share < RATE_BAND[0] || share > RATE_BAND[1])
        out.push(audio("major", `Speech rate ${rate.toFixed(2)} ${base.unit} a second, ${Math.round(share * 100)}% of the language's normal ${base.perSecond}: ${share > 1 ? "rushed, or words are missing" : "dragging, or sound was added"}.`, "revoice", REVOICE));
    }
  }
  if (!m.loudness || !Number.isFinite(m.loudness.I)) {
    out.push(audio("major", "The loudness of the finished file could not be measured.", "rerender", "Render again; the loudness pass measures and corrects the file."));
  } else {
    if (Math.abs(m.loudness.I - LOUDNESS_TARGET_LUFS) > LOUDNESS_TOLERANCE_LU)
      out.push(audio("major", `Loudness ${m.loudness.I.toFixed(1)} LUFS, outside ${LOUDNESS_TARGET_LUFS} ±${LOUDNESS_TOLERANCE_LU}.`, "rerender", "Render again; the loudness pass corrects the file to -14 LUFS."));
    if (Number.isFinite(m.loudness.TP) && m.loudness.TP > MAX_TRUE_PEAK_DBTP)
      out.push(audio("major", `True peak ${m.loudness.TP.toFixed(1)} dBTP: the audio clips (distortion).`, "revoice", REVOICE));
  }
  return out;
}
