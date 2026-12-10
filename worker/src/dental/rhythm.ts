/**
 * Rhythm checks a pattern can make (2026-12-10, script guidance).
 *
 * The Opus judge's notes on the Sonnet narrations were about rhythm, not
 * grammar: "short, even sentences", "slightly list-like" (docs/AUTONOMOUS_PLAN.md,
 * "Text on Claude"). pacing.ts already catches the short end (a low mean, a
 * run of very short sentences, KM-130/KM-137). It does not catch a narration
 * whose sentences are all of medium length and all start the same way: inside
 * every band, and still a list read aloud. Nor one that opens by reading the
 * on-screen hook back, which the narrator prompt forbids but nothing checked
in the references the prompt itself shows.
 *
 *   evenSentences      five or more sentences whose lengths barely vary
 *                      (coefficient of variation under EVEN_CV)
 *   repeatedOpeners    the same first word on three or more sentences
 *                      ("If… If… If…", "You… You… You…"); two is ordinary
 *                      speech ("Le souci… Le café…")
 *   hookReadBack       the first spoken sentence is the on-screen hook again;
 *                      checked on the prompt references only (see below)
 *
 * The first two feed the narrator's one smoothing pass (narrate.ts voiceSlips ->
 * week.ts smootherVoice), which keeps whichever version has fewer slips: they
 * can only help, and never cost a video. Every reference example passes them
 * (script-guidance-2026-12-10.test.ts), so they do not fire on good speech.
 */
import { pacingFor, sentencesForPacing } from "./pacing.js";
import { overlap } from "./style.js";

const lang2 = (l: string | undefined) => (l ?? "").toLowerCase().slice(0, 2);

/**
 * Below this coefficient of variation (stdev / mean of sentence lengths), five or more sentences sound
 * like one length said over and over. Calibrated on the reviewed golden references and the published
 * samples, which sit at 0.07-0.38 (tr-implant-aftercare 0.07 is the lowest): a check that fires on
 * them would rewrite speech a dentist approved, so it only catches what is flatter than all of them.
 * The references in the prompts sit at 0.23 or more: they teach the variation, this only catches the extreme.
 */
export const EVEN_CV = 0.06;
export const EVEN_MIN_SENTENCES = 5;
/** The same first word on this many sentences is a pattern, not speech. */
export const OPENER_REPEATS = 3;

function lengths(narration: string, language: string | undefined): number[] {
  const p = pacingFor(language);
  return sentencesForPacing(narration).map((s) =>
    p.unit === "characters" ? [...s.replace(/[\s\p{P}\p{S}]/gu, "")].length : s.split(/\s+/).filter((x) => /\p{L}|\p{N}/u.test(x)).length,
  );
}

export function evenSentences(narration: string, language: string | undefined): { cv: number; sentences: number } | undefined {
  const ls = lengths(narration, language);
  if (ls.length < EVEN_MIN_SENTENCES) return undefined;
  const mean = ls.reduce((a, b) => a + b, 0) / ls.length;
  if (!mean) return undefined;
  const sd = Math.sqrt(ls.reduce((a, b) => a + (b - mean) ** 2, 0) / ls.length);
  const cv = Math.round((sd / mean) * 100) / 100;
  return cv < EVEN_CV ? { cv, sentences: ls.length } : undefined;
}

function opener(sentence: string, language: string | undefined): string | undefined {
  if (lang2(language) === "ja") return undefined; // no spaces: the first "word" is the whole clause
  const first = sentence.trim().split(/\s+/)[0] ?? "";
  const w = first.toLocaleLowerCase().replace(/[^\p{L}\p{N}']/gu, "");
  return w || undefined;
}

export function repeatedOpeners(narration: string, language: string | undefined): { word: string; count: number } | undefined {
  // Distinct sentences only: a sentence said twice word for word is repetition, which
  // style.ts repeatedSentences and the length gate deal with, not a rhythm pattern.
  const distinct = [...new Set(sentencesForPacing(narration).map((s) => s.trim()))];
  const firsts = distinct.map((s) => opener(s, language));
  const counts = new Map<string, number>();
  for (const f of firsts) if (f) counts.set(f, (counts.get(f) ?? 0) + 1);
  for (const [word, count] of counts) if (count >= OPENER_REPEATS) return { word, count };
  return undefined;
}

const norm = (s: string) => s.toLocaleLowerCase().replace(/[\s\p{P}\p{S}]/gu, "");

/**
 * The first spoken sentence is the on-screen hook said again (nearly word for word).
 * It guards the references in the prompts (examples.ts), which Sonnet imitates, and is not a
 * repair trigger: two reviewed golden references (tr-aligner-drinks, tr-implant-aftercare)
 * open by saying their hook, so on the output it would rewrite approved speech.
 */
export function hookReadBack(narration: string, hook: string | undefined, language?: string): boolean {
  const h = (hook ?? "").trim();
  // A two-sentence hook ("Rinsing after you brush? Not so fast.") is compared with the narration's first two.
  const k = Math.max(1, sentencesForPacing(h).length);
  const first = sentencesForPacing(narration).slice(0, k).join(" ");
  if (!h || !first) return false;
  const nh = norm(h);
  const nf = norm(first);
  if (nh.length >= 6 && (nf.startsWith(nh) || (nf.includes(nh) && nh.length / nf.length > 0.7))) return true;
  // Unspaced scripts have no words to compare; the containment above is the check.
  if (lang2(language) === "ja") return false;
  return overlap(first, h) >= 0.8;
}

/** The rhythm slips, as fixes for the narrator (one smoothing pass). */
export function rhythmFixes(narration: string, language: string | undefined): string[] {
  const out: string[] = [];
  const even = evenSentences(narration, language);
  if (even)
    out.push(
      `the ${even.sentences} sentences are all about the same length, so it sounds like a list read aloud — vary it: one short line that lands a point, then a longer one that carries the reason, joined the way people speak`,
    );
  const rep = repeatedOpeners(narration, language);
  if (rep)
    out.push(
      `${rep.count} sentences start with "${rep.word}" — start them differently, or join two of them into one sentence`,
    );
  return out;
}

/**
 * KM-199 (A/B 2026-12-10, ja): a Japanese narration sentence in plain form
 * ("冷たい水がしみて、あれっと思った。", "ざらざらする。"): on a dentist's
 * voice-over it sounds like talking to oneself. Polite endings (ます, です,
 * ください, ね, よ, か…) and noun endings (体言止め) pass; what is caught is a
 * sentence that ends on a plain verb or adjective.
 */
const JA_POLITE_END = /(?:ます|ました|ません|ましょう|です|でした|でしょう|ください|ね|よ|か|な|の|けど|から|ので|て|って)$/u;
const JA_PLAIN_END = /(?:[たださくぐすつぬぶむるう]|[^くさ]い)$/u;
// The scene set in plain form and handed to the listener at once ("何回もゆすぐ。よくありますよね。",
// "ざらざらする。そんなことはありませんか。") is ordinary spoken Japanese: the next sentence checks with the listener.
const JA_CHECKS_WITH_LISTENER = /(?:よね|ませんか|でしょう|ですよね)[。！？!?]?$/u;
export function japanesePlainForm(narration: string, language: string | undefined): string[] {
  if (lang2(language) !== "ja") return [];
  const sentences = narration
    .split(/(?<=[。！？!?])/u)
    .map((s) => s.trim())
    .filter(Boolean);
  return sentences.filter((s, i) => {
    const bare = s.replace(/[。！？!?、」』）)\s]+$/u, "");
    if (!bare.length || JA_POLITE_END.test(bare) || !JA_PLAIN_END.test(bare)) return false;
    return !JA_CHECKS_WITH_LISTENER.test(sentences[i + 1] ?? "");
  });
}
