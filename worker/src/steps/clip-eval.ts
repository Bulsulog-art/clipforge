import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Transcript, Word } from "./transcribe.js";
import { leadingFillerCount, opensOnContext, opensOnFiller, wordsIn } from "./moment-rules.js";

/**
 * Offline eval of ClipForge's moment selection.
 *
 * Fixtures (steps/fixtures/clip-eval/*.json) are transcripts written for the
 * eval, with the good clips hand-labelled by sentence range. A fixture is
 * turned into a word-timed transcript (about 2.6 words a second), the
 * selector runs on it, and every chosen clip is checked against what a
 * viewer notices:
 *
 *   hook      the first 2.5 s are not filler and do not point back at context
 *   start     it starts at a sentence start (or right after its filler)
 *   end       its last word is the last word of a sentence
 *   gold      it covers a labelled good clip (IoU >= 0.5)
 *   dupes     two chosen clips overlapping by more than 30%
 *
 * The labels are the author's judgement on synthetic text: a regression and
 * comparison tool, not a measure of real-world virality.
 */

export type Fixture = {
  name: string;
  niche: string;
  punctuated: boolean;
  note?: string;
  sentences: string[];
  gold: { first: number; last: number; note?: string }[];
};

export const FIXTURE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "clip-eval");

export function loadFixtures(dir = FIXTURE_DIR): Fixture[] {
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as Fixture);
}

const WORD_SEC = 0.33;
const WORD_GAP = 0.05;

export type TimedFixture = {
  fixture: Fixture;
  transcript: Transcript;
  /** Start and end time of each sentence. */
  spans: { start: number; end: number; firstWord: number; lastWord: number }[];
};

/** A fixture as a word-timed transcript. Unpunctuated fixtures lose their punctuation and get longer pauses, like whisper-1. */
export function timeFixture(f: Fixture): TimedFixture {
  const words: Word[] = [];
  const spans: TimedFixture["spans"] = [];
  let t = 0.5;
  for (const s of f.sentences) {
    const tokens = s.trim().split(/\s+/);
    const firstWord = words.length;
    const start = t;
    for (const tok of tokens) {
      const word = f.punctuated ? tok : tok.replace(/[.,!?;:…]/g, "");
      words.push({ word, start: t, end: t + WORD_SEC });
      t += WORD_SEC + WORD_GAP;
    }
    spans.push({ start, end: t - WORD_GAP, firstWord, lastWord: words.length - 1 });
    t += f.punctuated ? 0.3 : 0.8;
  }
  return { fixture: f, transcript: { language: "en", text: f.sentences.join(" "), words }, spans };
}

export type ClipCheck = { start: number; end: number; hook: boolean; startOk: boolean; endOk: boolean; gold: number | null };
export type FixtureScore = {
  name: string;
  clips: ClipCheck[];
  hookRate: number;
  startRate: number;
  endRate: number;
  precision: number;
  recall: number;
  dupes: number;
  /** 0–100: half viewer-facing checks, half agreement with the labels (F1). */
  score: number;
};

const iou = (a: { start: number; end: number }, b: { start: number; end: number }) => {
  const inter = Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
  const union = Math.max(a.end, b.end) - Math.min(a.start, b.start);
  return union > 0 ? inter / union : 0;
};

export function scoreFixture(tf: TimedFixture, clips: readonly { start: number; end: number }[]): FixtureScore {
  const { transcript, spans, fixture } = tf;
  const words = transcript.words;
  const gold = fixture.gold.map((g) => ({ start: spans[g.first].start, end: spans[g.last].end }));
  const firstWords = new Set(spans.map((s) => s.firstWord));
  const lastWords = new Set(spans.map((s) => s.lastWord));
  const checks: ClipCheck[] = clips.map((c) => {
    const inside = wordsIn(words, c.start, c.end);
    const opening = wordsIn(words, c.start, c.start + 2.5).map((w) => w.word).join(" ");
    const first = inside[0] ? words.indexOf(inside[0]) : -1;
    const last = inside.at(-1) ? words.indexOf(inside.at(-1)!) : -1;
    // A start right after the sentence's filler words counts as a sentence start.
    const sentence = spans.find((s) => s.firstWord <= first && first <= s.lastWord);
    const fillerSkip = sentence ? leadingFillerCount(words.slice(sentence.firstWord, sentence.lastWord + 1).map((w) => w.word)) : 0;
    const startOk = firstWords.has(first) || (sentence !== undefined && first === sentence.firstWord + fillerSkip);
    const best = gold.map((g, i) => ({ i, v: iou(c, g) })).sort((a, b) => b.v - a.v)[0];
    return {
      start: c.start,
      end: c.end,
      hook: inside.length > 0 && !opensOnFiller(opening) && !opensOnContext(opening),
      startOk,
      endOk: lastWords.has(last),
      gold: best && best.v >= 0.5 ? best.i : null,
    };
  });
  let dupes = 0;
  for (let i = 0; i < clips.length; i++)
    for (let j = i + 1; j < clips.length; j++) {
      const a = clips[i];
      const b = clips[j];
      const inter = Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
      if (inter / Math.min(a.end - a.start, b.end - b.start) > 0.3) dupes++;
    }
  const n = checks.length || 1;
  const rate = (k: keyof Pick<ClipCheck, "hook" | "startOk" | "endOk">) => checks.filter((c) => c[k]).length / n;
  const matched = new Set(checks.map((c) => c.gold).filter((g): g is number => g !== null));
  const precision = checks.filter((c) => c.gold !== null).length / n;
  const recall = matched.size / (gold.length || 1);
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const viewer = (rate("hook") + rate("startOk") + rate("endOk")) / 3;
  const penalty = Math.min(1, dupes * 0.25);
  return {
    name: fixture.name,
    clips: checks,
    hookRate: rate("hook"),
    startRate: rate("startOk"),
    endRate: rate("endOk"),
    precision,
    recall,
    dupes,
    score: checks.length ? Math.round(100 * Math.max(0, 0.5 * viewer + 0.5 * f1 - penalty)) / 1 : 0,
  };
}

/** A dumb cutter for comparison: consecutive fixed-length windows from the start. */
export function naiveWindows(t: Transcript, maxClips: number, sec = 35): { start: number; end: number }[] {
  const end = t.words.at(-1)?.end ?? 0;
  const out: { start: number; end: number }[] = [];
  for (let s = 0; s + sec <= end && out.length < maxClips; s += sec) out.push({ start: s, end: s + sec });
  return out;
}

export function summarize(scores: readonly FixtureScore[]) {
  const avg = (f: (s: FixtureScore) => number) => Math.round((100 * scores.reduce((a, s) => a + f(s), 0)) / (scores.length || 1)) / 100;
  return {
    score: avg((s) => s.score),
    hookRate: avg((s) => s.hookRate),
    startRate: avg((s) => s.startRate),
    endRate: avg((s) => s.endRate),
    precision: avg((s) => s.precision),
    recall: avg((s) => s.recall),
    dupes: scores.reduce((a, s) => a + s.dupes, 0),
  };
}
