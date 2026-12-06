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
import { speechRate, speechUnits } from "./locale.js";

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
/** Japanese packs about three times more into a character. */
const JA_CHARS: [number, number] = [110, 220];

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
    chars: [...narration.trim()].length,
    seconds: Math.round((speechUnits(narration, language) / speechRate(language).perSecond) * 10) / 10,
    questions,
    laterQuestion: sentences.slice(1).some((s) => /[?？؟]$/u.test(s)),
  };
}

export type PacingProblem = { code: "length" | "seconds" | "mean-low" | "mean-high" | "short-run" | "too-long" | "question"; detail: string };

/**
 * Pacing findings for one narration. Warnings for now (design §5 step 2):
 * produceVideo logs them, the golden references must have none, and the
 * choppy case (KM-130) already goes to the narrator's extra pass.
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
