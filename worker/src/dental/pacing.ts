/**
 * How a narration paces when a voice reads it (design §3.3), for every
 * language. Every full stop is a falling cadence and a pause: a narration of
 * five-word sentences sounds like a list of facts read out (KM-130, measured
 * on the TR samples), and a cap on sentence length with no floor produces
 * exactly that (KM-138). The bands are means over the whole narration; the
 * longest sentence is a ceiling, not a target.
 *
 * Japanese is counted in characters (no spaces), every other language in
 * words. The Japanese band is provisional: no Japanese narration has been
 * measured against it yet.
 *
 * Pure and dependency-free except for the language's speaking rate.
 */
import { SPEECH_ESTIMATE_TOLERANCE, speechRate, speechSeconds, speechUnits } from "./locale.js";

export type Pacing = {
  /** Mean sentence length, [min, max], in the language's unit. */
  mean: [number, number];
  /** No sentence longer than this. */
  longest: number;
  /** A sentence this short or shorter is "very short"; three in a row is a run. */
  short: number;
  unit: "words" | "characters";
};

const SPACED_WIDE: Pacing = { mean: [9, 15], longest: 22, short: 5, unit: "words" };
const SPACED_LONG_WORDS: Pacing = { mean: [8, 13], longest: 18, short: 5, unit: "words" };

/** Turkish, German and Polish words carry more per word (suffixes, compounds, cases): a lower band. */
export const PACING: Record<string, Pacing> = {
  tr: SPACED_LONG_WORDS,
  de: SPACED_LONG_WORDS,
  pl: SPACED_LONG_WORDS,
  en: SPACED_WIDE,
  es: SPACED_WIDE,
  fr: SPACED_WIDE,
  it: SPACED_WIDE,
  pt: SPACED_WIDE,
  ar: { mean: [8, 14], longest: 22, short: 5, unit: "words" },
  ja: { mean: [18, 45], longest: 70, short: 10, unit: "characters" },
};

export function pacingFor(language: string | undefined): Pacing {
  return PACING[(language ?? "").toLowerCase().slice(0, 2)] ?? SPACED_WIDE;
}

/** A narration's length: 300-480 characters (480 x $0.22 per 1k is the voice's cost ceiling), 22-40 seconds spoken. */
export const NARRATION_CHARS: [number, number] = [300, 480];
export const NARRATION_SECONDS: [number, number] = [22, 40];
/**
 * Japanese packs about three times more into a character. Both ends are the
 * seconds band at the Japanese rate (22 s and 40 s at 5.5 characters a
 * second: 121 and 220), so the character band and the seconds floor cannot
 * disagree. It said 110 while the floor was 121 (KM-171).
 */
export const JA_CHARS: [number, number] = [Math.ceil(NARRATION_SECONDS[0] * speechRate("ja").perSecond), Math.floor(NARRATION_SECONDS[1] * speechRate("ja").perSecond)];

/**
 * The seconds the HARD gate rejects at: the band widened by how far the
 * estimate is trusted (locale.ts SPEECH_ESTIMATE_TOLERANCE). Between 19.8 and
 * 22 s estimated, a narration may well run 22 s when it is voiced (the
 * published tr/beyazlatma-hassasiyet: 46 words, estimated 20.6 s, measured
 * 22.4 s), so it is a warning (pacingProblems) and not a lost video. The
 * writer is still asked for the band itself (narrationRange).
 */
export const NARRATION_SECONDS_HARD: [number, number] = [
  Math.round(NARRATION_SECONDS[0] * (1 - SPEECH_ESTIMATE_TOLERANCE) * 10) / 10,
  Math.round(NARRATION_SECONDS[1] * (1 + SPEECH_ESTIMATE_TOLERANCE) * 10) / 10,
];

/**
 * The characters the ceiling counts. Composed first (a decomposed "ş" is two
 * code points and one letter). Arabic short-vowel marks and the shadda are
 * not counted: a vocalised narration is the same words and the same seconds
 * as the bare one, and it was rejected as too long for marks nobody hears as
 * length (KM-171). The voice does bill them; an Arabic narration is rarely
 * vocalised beyond a word or two.
 */
export function narrationChars(narration: string, language: string | undefined): number {
  const text = narration.trim().normalize("NFC");
  return [...((language ?? "").toLowerCase().slice(0, 2) === "ar" ? text.replace(/\p{Mn}/gu, "") : text)].length;
}

/**
 * Characters a spoken word takes, spaces included, measured on the reviewed
 * references and the published samples (2026-12-07): Turkish 7.0, German 6.3,
 * Polish 6.5, English 5.6, Spanish 5.5, French 5.9. Italian, Portuguese and
 * Arabic are not measured yet and take a middle value.
 */
const CHARS_PER_WORD: Record<string, number> = { tr: 7, de: 6.3, pl: 6.5, en: 5.6, es: 5.5, fr: 5.9, it: 5.8, pt: 5.6, ar: 5.6 };

export type NarrationRange = {
  /** Fewest and most speech units (words; Japanese characters) a narration may have. */
  min: number;
  max: number;
  unit: "words" | "characters";
  /** The character ceiling (the voice is billed by the character). */
  chars: number;
};

/**
 * The length a writer is asked for, in the unit the writer counts in. The
 * floor is NARRATION_SECONDS[0] spoken; the ceiling is whichever comes first,
 * NARRATION_SECONDS[1] spoken or the character ceiling. For Turkish that is
 * 50 to 68 words (22 s at the measured 2.23 words a second; 480 characters at
 * 7 a word): the character ceiling binds long before 40 seconds, and a
 * brief that asked for "about 82 words" (a 35-second plan at 2.3 words a
 * second) asked for 570 characters (KM-152).
 *
 * The hard gate (lengthProblem) is this range with the estimate's tolerance
 * on the seconds; the character ceiling is exact.
 */
export function narrationRange(language: string | undefined): NarrationRange {
  const l = (language ?? "").toLowerCase().slice(0, 2);
  const rate = speechRate(language);
  const min = Math.ceil(NARRATION_SECONDS[0] * rate.perSecond);
  const bySeconds = Math.floor(NARRATION_SECONDS[1] * rate.perSecond);
  if (rate.unit === "characters") return { min, max: Math.min(bySeconds, JA_CHARS[1]), unit: "characters", chars: JA_CHARS[1] };
  return { min, max: Math.min(bySeconds, Math.floor(NARRATION_CHARS[1] / (CHARS_PER_WORD[l] ?? 6))), unit: "words", chars: NARRATION_CHARS[1] };
}

/**
 * The part of the range a writer is asked to aim for: a tenth inside each
 * end. A writer asked for "about N words" answers within about a tenth of N,
 * and the old margin (15% of the range's width) left a Turkish plan of 29 s
 * or more asking for 65 words under a ceiling of 68: three words of room,
 * 455 characters asked for against 480 (KM-171). Turkish is now 55 to 61.
 */
export function comfortableRange(language: string | undefined): [number, number] {
  const r = narrationRange(language);
  const [lo, hi] = [Math.ceil((r.min * 11) / 10), Math.floor((r.max * 10) / 11)];
  if (lo <= hi) return [lo, hi];
  const mid = Math.round((r.min + r.max) / 2);
  return [mid, mid];
}

/** How many units to ask the narrator for: the plan's length at the language's rate, kept a tenth inside the range. */
export function narrationTarget(seconds: number, language: string | undefined): number {
  const [lo, hi] = comfortableRange(language);
  return Math.min(hi, Math.max(lo, Math.round(seconds * speechRate(language).perSecond)));
}

export type LengthProblem = { code: "over" | "under"; chars: number; seconds: number; units: number; detail: string };

/**
 * The hard length gate (KM-152), every language: a narration over the
 * character ceiling, or outside NARRATION_SECONDS_HARD spoken (the 22-40 s
 * band, widened by the tenth the estimate is trusted to: KM-171). Until
 * 2026-12-07 this was only logged, and narrations of 543 and 547 characters
 * against a ceiling of 480 went on to be voiced.
 *
 * The lower character bound stays a warning (pacingProblems): a French
 * narration of 277 characters is 22 seconds spoken, and the floor is about
 * how long the video is, which seconds measure.
 */
export function lengthProblem(narration: string, language: string | undefined): LengthProblem | undefined {
  return outsideLength(narration, language, NARRATION_SECONDS_HARD);
}

/**
 * Outside the band the writer was asked for (22-40 s estimated), whether or
 * not the hard gate fires. This is what the one repair edit works on
 * (lengthFix, week.ts fitNarration): a narration estimated at 21 s is asked
 * once for a fuller sentence, and is not rejected if it stays where it is.
 */
export function lengthOffBand(narration: string, language: string | undefined): LengthProblem | undefined {
  return outsideLength(narration, language, NARRATION_SECONDS);
}

function outsideLength(narration: string, language: string | undefined, seconds: [number, number]): LengthProblem | undefined {
  if (!narration.trim()) return undefined;
  const s = pacingStats(narration, language);
  const r = narrationRange(language);
  const units = speechUnits(narration, language);
  // Japanese is counted without spaces and punctuation, like its band.
  const chars = r.unit === "characters" ? units : s.chars;
  const base = { chars, seconds: s.seconds, units };
  if (chars > r.chars) return { code: "over", ...base, detail: `${chars} characters (at most ${r.chars})` };
  if (s.seconds > seconds[1]) return { code: "over", ...base, detail: `about ${s.seconds} s spoken (at most ${NARRATION_SECONDS[1]})` };
  if (s.seconds < seconds[0]) return { code: "under", ...base, detail: `about ${s.seconds} s spoken (at least ${NARRATION_SECONDS[0]})` };
  return undefined;
}

/** How far outside the band a narration is, in speech units (0 inside): the smaller one is the better repair. */
export function lengthExcess(narration: string, language: string | undefined): number {
  const p = lengthOffBand(narration, language);
  if (!p) return 0;
  const r = narrationRange(language);
  if (p.code === "under") return Math.max(1, r.min - p.units);
  const overChars = r.unit === "characters" ? p.chars - r.chars : Math.ceil((p.chars - r.chars) / (CHARS_PER_WORD[(language ?? "").toLowerCase().slice(0, 2)] ?? 6));
  return Math.max(1, overChars, p.units - r.max);
}

/**
 * The writer's instruction for a narration outside the band: what it
 * measures now, the range to land in, and what to cut or add. The same
 * narration always gets the same instruction. The range named is a tenth
 * inside the band, so a rewrite that lands a few words off still passes.
 */
export function lengthFix(narration: string, language: string | undefined): string | undefined {
  const p = lengthOffBand(narration, language);
  if (!p) return undefined;
  const r = narrationRange(language);
  const [lo, hi] = comfortableRange(language);
  const now = r.unit === "characters" ? `${p.units} characters, about ${p.seconds} s spoken` : `${p.units} words, ${p.chars} characters, about ${p.seconds} s spoken`;
  const limit = r.unit === "characters" ? `${r.min} to ${r.max} characters` : `${r.min} to ${r.max} words and at most ${r.chars} characters`;
  if (p.code === "over")
    return `the narration is too long: ${now}; the limit is ${limit}. Rewrite it to ${lo}-${hi} ${r.unit}. Cut in this order: a sentence that repeats an earlier one or tells the same steps a second time, then a sentence that would fit any video, then the least useful detail. Keep the opening, the one reason, the warning sign if there is one, and the closing tip; add nothing new (known mistake KM-152)`;
  return `the narration is too short: ${now}; it needs ${limit}. Rewrite it to ${lo}-${hi} ${r.unit}: say one of the points on screen more fully (how long it takes, what the patient feels, what to do meanwhile), in a full sentence joined to the one before it. No filler, no repeated point, nothing that is not on screen (known mistake KM-152)`;
}

/** A piece ending in one of these did not end a sentence ("z. B.", "ca.", "e.g.", "örn."). */
const ABBREVIATION_END =
  /(?:^|[\s(])(?:z\.(?:\s?B\.)?|d\.(?:\s?h\.)?|u\.(?:\s?a\.)?|ca\.|bzw\.|usw\.|evtl\.|ggf\.|inkl\.|sog\.|dr\.|dra\.|prof\.|dt\.|doç\.|uzm\.|e\.g\.|i\.e\.|etc\.|vs\.|approx\.|vb\.|örn\.|yak\.|bkz\.|p\.(?:\s?(?:ej|ex)\.)?|aprox\.|env\.|ecc\.|ad\ses\.|dott\.|np\.|ok\.|itd\.|itp\.|m\.in\.|nr\.)$/iu;

/**
 * A sentence may end inside a quotation: `.“ `, `." `, `.” `, `.» `, `.« `
 * (KM-143). Without the optional closing quote, quoted speech was glued to
 * the sentence after it and measured as one long sentence.
 */
export function sentencesForPacing(text: string): string[] {
  const pieces = text.split(/(?<=[.!?؟…]["“”»«]?)\s+|(?<=[。？！])\s*|\n+/u);
  const out: string[] = [];
  let carry = "";
  for (const p of pieces) {
    const joined = carry ? `${carry} ${p}` : p;
    if (ABBREVIATION_END.test(joined.trim())) carry = joined;
    else {
      out.push(joined);
      carry = "";
    }
  }
  if (carry) out.push(carry);
  return out.map((s) => s.trim()).filter((s) => /\p{L}/u.test(s));
}

const unitsOf = (s: string, p: Pacing) => (p.unit === "characters" ? [...s.replace(/[\s\p{P}\p{S}]/gu, "")].length : s.split(/\s+/).filter((x) => /\p{L}|\p{N}/u.test(x)).length);

export type PacingStats = { sentences: number; lengths: number[]; mean: number; longest: number; run: number; chars: number; seconds: number; questions: number; laterQuestion: boolean };

export function pacingStats(narration: string, language: string | undefined): PacingStats {
  const p = pacingFor(language);
  const sentences = sentencesForPacing(narration);
  const lengths = sentences.map((s) => unitsOf(s, p));
  let run = 0;
  let best = 0;
  for (const n of lengths) {
    run = n <= p.short ? run + 1 : 0;
    best = Math.max(best, run);
  }
  const mean = lengths.length ? lengths.reduce((a, b) => a + b, 0) / lengths.length : 0;
  const questions = sentences.filter((s) => /[?？؟]$/u.test(s)).length;
  return {
    sentences: sentences.length,
    lengths,
    mean: Math.round(mean * 10) / 10,
    longest: Math.max(0, ...lengths),
    run: best,
    chars: narrationChars(narration, language),
    seconds: speechSeconds(narration, language),
    questions,
    laterQuestion: sentences.slice(1).some((s) => /[?？؟]$/u.test(s)),
  };
}

export type PacingProblem = { code: "length" | "seconds" | "mean-low" | "mean-high" | "short-run" | "too-long" | "question"; detail: string };

/**
 * Pacing findings for one narration. Warnings (design §5 step 2):
 * produceVideo logs them, the golden references must have none, and the
 * choppy case (KM-130) already goes to the narrator's extra pass. The length
 * is the exception: over the ceiling or under the floor is a hard gate
 * (lengthProblem, KM-152).
 */
export function pacingProblems(narration: string, language: string | undefined): PacingProblem[] {
  const p = pacingFor(language);
  const s = pacingStats(narration, language);
  const out: PacingProblem[] = [];
  const [lo, hi] = p.unit === "characters" ? JA_CHARS : NARRATION_CHARS;
  if (s.chars < lo || s.chars > hi) out.push({ code: "length", detail: `${s.chars} characters (${lo}-${hi})` });
  if (s.seconds < NARRATION_SECONDS[0] || s.seconds > NARRATION_SECONDS[1]) out.push({ code: "seconds", detail: `about ${s.seconds} s spoken (${NARRATION_SECONDS[0]}-${NARRATION_SECONDS[1]})` });
  if (s.sentences && s.mean < p.mean[0]) out.push({ code: "mean-low", detail: `${s.mean} ${p.unit} a sentence on average (at least ${p.mean[0]})` });
  if (s.mean > p.mean[1]) out.push({ code: "mean-high", detail: `${s.mean} ${p.unit} a sentence on average (at most ${p.mean[1]})` });
  if (s.run >= 3) out.push({ code: "short-run", detail: `${s.run} sentences of ${p.short} ${p.unit} or fewer in a row` });
  if (s.longest > p.longest) out.push({ code: "too-long", detail: `a sentence of ${s.longest} ${p.unit} (at most ${p.longest})` });
  if (s.questions > 1 || s.laterQuestion) out.push({ code: "question", detail: `${s.questions} questions; at most one, in the first sentence` });
  return out;
}

/**
 * The narration is chopped into short statements (KM-130, every measured
 * language since KM-137; Japanese and Arabic log only): on average more than one unit under the language's band
 * over six sentences or more, or three very short sentences in a row.
 */
/**
 * Languages whose band has been measured against real narrations (the golden
 * set and the reference examples). Japanese and Arabic are not yet: their
 * pacing is logged, never sent back to the narrator.
 */
export const PACING_ENFORCED: ReadonlySet<string> = new Set(["tr", "de", "pl", "en", "es", "fr", "it", "pt"]);

export function pacingEnforced(language: string | undefined): boolean {
  return PACING_ENFORCED.has((language ?? "").toLowerCase().slice(0, 2));
}

export function choppy(narration: string, language: string | undefined): { mean: number; run: number; sentences: number } | undefined {
  if (!pacingEnforced(language)) return undefined;
  const p = pacingFor(language);
  const s = pacingStats(narration, language);
  if (s.sentences < 4) return undefined;
  if ((s.sentences >= 6 && s.mean < p.mean[0] - 1) || s.run >= 3) return { mean: s.mean, run: s.run, sentences: s.sentences };
  return undefined;
}

/** The spoken links a language joins related points with (for the narrator's fix). */
export const JOIN_WORDS: Record<string, string> = {
  tr: "çünkü, o yüzden, ama, -ince, -diği için",
  de: "weil, deshalb, aber, und",
  en: "because, so, but, and",
  es: "porque, así que, pero, y",
  fr: "parce que, donc, mais, et",
  it: "perché, quindi, ma, e",
  pt: "porque, então, mas, e",
  pl: "bo, więc, ale, i",
  ar: "لأن، لذلك، لكن، و",
  ja: "〜ので、〜から、〜けど、〜て",
};
