import type { Segment } from "./score.js";
import type { Word } from "./transcribe.js";

/**
 * The deterministic half of ClipForge's moment selection (steps/select-moments.ts).
 *
 * Whatever picks the spans (Claude, or the heuristic below when Claude is
 * off, over budget or fails), these rules decide what a viewer sees in the
 * first two seconds and the last one:
 *
 *   - a clip never opens on filler ("so, um, yeah") or on a line that points
 *     back at something the viewer never saw ("as I said", "and that's why")
 *   - it ends on a finished sentence, not mid-thought
 *   - two clips never show the same moment twice
 *
 * Pure functions of the transcript, so the eval (steps/clip-eval.ts) and the
 * tests measure exactly what ships.
 */

/** Spoken tokens that carry nothing at the start of a clip. Compared lowercased, punctuation stripped. */
const FILLER = new Set([
  "so", "um", "umm", "uh", "uhh", "erm", "er", "hmm", "yeah", "okay", "ok", "alright", "anyway", "anyways",
  "basically", "and", "but",
]);
/** Filler only when the speaker pauses after it ("Well, ...", "Like, ..."): "Like most founders" is content. */
const FILLER_WITH_COMMA = new Set(["like", "well", "right", "actually", "now", "yes", "look", "listen"]);
/** Two-word fillers. */
const FILLER_PAIRS = new Set(["you know", "i mean", "kind of", "sort of", "all right"]);

/**
 * Openings that need context the clip does not have. Checked on the first
 * words after filler is skipped.
 */
const CONTEXT_OPENER =
  /^(as i (said|mentioned)|like i said|that'?s why|this is why|which (is|means)|because of (that|this)|going back to|on top of that|and then|the other (thing|one)|he said|she said|they said|it was|that was|this one|those)\b/i;

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, "").trim();

/** Number of leading filler tokens in `words` (at most `max`). */
export function leadingFillerCount(words: readonly string[], max = 4): number {
  let i = 0;
  while (i < words.length && i < max) {
    const a = norm(words[i]);
    const pair = i + 1 < words.length ? `${a} ${norm(words[i + 1])}` : "";
    if (FILLER_PAIRS.has(pair)) i += 2;
    else if (a === "" || FILLER.has(a) || (FILLER_WITH_COMMA.has(a) && /,$/.test(words[i].trim()))) i += 1;
    else break;
  }
  return Math.min(i, words.length);
}

/** Does this text open on filler? */
export function opensOnFiller(text: string): boolean {
  return leadingFillerCount(text.trim().split(/\s+/)) > 0;
}

/** Does this text (after any filler) open on a line that needs earlier context? */
export function opensOnContext(text: string): boolean {
  const words = text.trim().split(/\s+/);
  const rest = words.slice(leadingFillerCount(words)).join(" ");
  return CONTEXT_OPENER.test(rest.replace(/[,.;:!?…"]/g, ""));
}

const SENTENCE_END = /[.!?…]["')\]]?$/;

/** Is this transcript punctuated? (OpenAI whisper-1 word timestamps are not; see buildSentenceSegments.) */
export function isPunctuated(words: readonly Word[]): boolean {
  return words.filter((w) => SENTENCE_END.test(w.word.trim())).length >= words.length / 60;
}

/** The words spoken inside [start, end). */
export function wordsIn(words: readonly Word[], start: number, end: number): Word[] {
  return words.filter((w) => w.end > start + 0.01 && w.start < end - 0.01);
}

/** Does the clip end on a finished sentence? Unpunctuated transcripts: a pause of 0.5 s or more after the last word counts. */
export function endsCleanly(words: readonly Word[], start: number, end: number): boolean {
  const inside = wordsIn(words, start, end);
  const last = inside.at(-1);
  if (!last) return false;
  if (isPunctuated(words)) return SENTENCE_END.test(last.word.trim());
  const next = words[words.indexOf(last) + 1];
  return !next || next.start - last.end >= 0.5;
}

/**
 * Move a clip's start past filler words at its opening ("So, um, the real
 * reason..." starts at "the"), as long as at least `minSec` remain. Never
 * moves more than four words.
 */
export function skipLeadingFiller<M extends { start: number; end: number }>(m: M, words: readonly Word[], minSec: number): M {
  const inside = wordsIn(words, m.start, m.end);
  const n = leadingFillerCount(inside.map((w) => w.word));
  if (n === 0 || n >= inside.length) return m;
  const start = Math.max(m.start, inside[n].start - 0.1);
  if (m.end - start < minSec) return m;
  return { ...m, start };
}

/**
 * Drop the trailing sentences of a span that is longer than `maxSec`, so it
 * still ends on a sentence edge. A span that cannot be brought under maxSec
 * on a sentence edge is returned unchanged (and later filtered out).
 */
export function trimToMaximum<M extends { start: number; end: number }>(m: M, segments: readonly Segment[], minSec: number, maxSec: number): M {
  if (m.end - m.start <= maxSec) return m;
  const ends = segments.filter((s) => s.end > m.start && s.end <= m.start + maxSec && s.end - m.start >= minSec);
  const last = ends.at(-1);
  return last ? { ...m, end: last.end } : m;
}

/** Overlap of two spans as a fraction of the shorter one. */
export function overlapRatio(a: { start: number; end: number }, b: { start: number; end: number }): number {
  const inter = Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
  const shorter = Math.min(a.end - a.start, b.end - b.start);
  return shorter > 0 ? inter / shorter : 0;
}

/** Highest score first, dropping any clip that overlaps a better one by more than `maxOverlap`. */
export function dedupeOverlaps<M extends { start: number; end: number; score: number }>(ms: readonly M[], maxOverlap = 0.3): M[] {
  const kept: M[] = [];
  for (const m of [...ms].sort((a, b) => b.score - a.score)) {
    if (kept.every((k) => overlapRatio(k, m) <= maxOverlap)) kept.push(m);
  }
  return kept;
}

/** Deductions applied on top of any model's own judgement. */
export type Penalties = { fillerOpen: boolean; contextOpen: boolean; danglingEnd: boolean };

export function penaltiesFor(words: readonly Word[], start: number, end: number): Penalties {
  const opening = wordsIn(words, start, Math.min(end, start + 2.5)).map((w) => w.word).join(" ");
  return {
    fillerOpen: opensOnFiller(opening),
    contextOpen: opensOnContext(opening),
    danglingEnd: !endsCleanly(words, start, end),
  };
}

export function applyPenalties(score: number, p: Penalties): number {
  const s = score - (p.fillerOpen ? 2 : 0) - (p.contextOpen ? 1.5 : 0) - (p.danglingEnd ? 1.5 : 0);
  return Math.round(Math.max(0, Math.min(10, s)) * 10) / 10;
}

// ---- Deterministic fallback ---------------------------------------------------

const STRONG =
  /\b(never|always|nobody|everyone|secret|mistake|wrong|truth|stop|why|how|biggest|worst|best|only|real reason|nobody tells|most people|changed|fail(ed|ure)?|lost|won|million|thousand|percent)\b/i;
const STOP = new Set(
  "the a an and or but so of to in on at for with is are was were be been it this that you your i me my we our they them he she his her its as from by not no do does did have has had just very really can will would should could what when where which who how why there here then than about into over more most some any all one two".split(
    " ",
  ),
);

/** How strongly a first sentence hooks, 0–10, from its words alone. */
export function openingStrength(sentence: string): number {
  const t = sentence.trim();
  const n = t.split(/\s+/).length;
  let s = 4;
  if (/\?["')]?$/.test(t)) s += 2;
  if (/\d/.test(t)) s += 1.5;
  if (STRONG.test(t)) s += 1.5;
  if (/\byou(r)?\b/i.test(t)) s += 1;
  if (n <= 12) s += 1;
  if (n > 24) s -= 1.5;
  if (opensOnFiller(t)) s -= 3;
  if (opensOnContext(t)) s -= 2.5;
  return Math.max(0, Math.min(10, s));
}

/** Up to `n` words of the text worth highlighting: numbers first, then the longest content words. */
export function emphasisWords(text: string, n = 2): string[] {
  const words = text.split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%]+$/gu, "")).filter(Boolean);
  const numbers = words.filter((w) => /\d/.test(w));
  const content = words
    .filter((w) => !/\d/.test(w) && !STOP.has(w.toLowerCase()) && w.length >= 5)
    .sort((a, b) => b.length - a.length);
  return [...new Set([...numbers, ...content])].slice(0, n);
}

/** A short on-screen title from a sentence: filler removed, at most `maxWords` words. */
export function titleFrom(sentence: string, maxWords = 7): string {
  const words = sentence.trim().split(/\s+/);
  const rest = words.slice(leadingFillerCount(words));
  const cut = rest.slice(0, maxWords).join(" ").replace(/[,;:–—-]+$/, "");
  const t = rest.length > maxWords ? `${cut.replace(/[.!?…]+$/, "")}…` : cut;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export type HeuristicMoment = {
  start: number;
  end: number;
  score: number;
  hook: string;
  caption: string;
  hashtags: string[];
  keywords: string[];
};

/**
 * Moments without any model: every sentence is tried as an opening, the
 * span grows sentence by sentence to about `targetSec` (never past maxSec),
 * and the span is scored on its opening line, its ending and how dense the
 * speech is. Non-overlapping, best first. Used when Claude cannot be used,
 * so a paying user always gets clips.
 */
export function heuristicMoments(input: {
  segments: readonly Segment[];
  words: readonly Word[];
  niche: string;
  maxClips: number;
  minSec: number;
  maxSec: number;
  targetSec?: number;
}): HeuristicMoment[] {
  const { segments, words, minSec, maxSec } = input;
  const target = Math.min(maxSec, Math.max(minSec, input.targetSec ?? 38));
  const candidates: HeuristicMoment[] = [];
  for (let i = 0; i < segments.length; i++) {
    let j = i;
    while (j + 1 < segments.length && segments[j].end - segments[i].start < target && segments[j + 1].end - segments[i].start <= maxSec) j++;
    const start = segments[i].start;
    const end = segments[j].end;
    const dur = end - start;
    if (dur < minSec || dur > maxSec) continue;
    const opening = segments[i].text;
    const body = segments.slice(i, j + 1).map((s) => s.text).join(" ");
    const wps = body.split(/\s+/).length / dur;
    const density = wps >= 1.8 && wps <= 3.8 ? 1 : 0;
    const base = 0.6 * openingStrength(opening) + 0.25 * openingStrength(segments[j].text) + 1.5 * density;
    const m = skipLeadingFiller({ start, end }, words, minSec);
    const score = applyPenalties(base, penaltiesFor(words, m.start, m.end));
    candidates.push({
      start: m.start,
      end: m.end,
      score,
      hook: titleFrom(opening),
      caption: opening.slice(0, 200),
      hashtags: hashtagsFor(input.niche, body),
      keywords: emphasisWords(body.split(/(?<=[.!?…])\s+/).slice(0, 2).join(" ")),
    });
  }
  return dedupeOverlaps(candidates).slice(0, input.maxClips);
}

function hashtagsFor(niche: string, text: string): string[] {
  const tags = [niche === "default" ? "shorts" : niche.toLowerCase().replace(/[^a-z0-9]/g, "")];
  for (const w of emphasisWords(text, 4)) {
    const t = w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    if (t.length >= 4 && !/^\d+$/.test(t) && !tags.includes(t)) tags.push(t);
  }
  return tags.slice(0, 4);
}
