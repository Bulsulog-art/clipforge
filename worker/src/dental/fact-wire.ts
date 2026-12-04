/**
 * The clinical fact library, wired into the weekly script pipeline (elite
 * pipeline step 5, docs/FACT_LIBRARY.md "How the pipeline uses it").
 *
 * Off unless DENTVID_FACTS=1. When it is on and the video's topic and market
 * have a card, the card's facts go to the strategist, the writer, the
 * narrator and the clinical reviewer as the source of truth (in the per-video
 * user turn, never in the cached system prompts), and a deterministic check
 * (Gate A) holds every figure in the script to the card.
 *
 * Cards are read only through the library's safe accessors (scriptCard,
 * scriptCardsForService): market-scoped, outcome figures dropped where the
 * market excludes them, no reviewer notes, and only dentist-signed cards. No
 * card is signed today, so with the flag on the pipeline still behaves exactly
 * as it does with the flag off. Unsigned cards are used only with a second,
 * explicit DENTVID_FACTS_UNREVIEWED=1 (logged as a warning every time), or in
 * a test through allowUnreviewedFactCardsForTests.
 *
 * Pure apart from reading the environment; no model calls.
 */
import { checkNumbers, hedgeFor, scriptCardsForService, type FactMarket, type ResolvedFact, type ScriptCard, type ServiceFamily } from "./facts/index.js";
import { FAMILIES, serviceFamilies } from "./families.js";
import { splitSentences } from "./claims.js";
import { isUnspaced } from "./locale.js";
import { numberMentions, type Mention } from "./number-mentions.js";
import type { ClinicProfile } from "./profile.js";
import type { Topic } from "./strategist.js";
import type { ScenePlan } from "../remotion/scene-plan.js";
import { screenLines, type RubricScene } from "./rubric.js";

type Env = Record<string, string | undefined>;
type Log = (msg: string, extra?: Record<string, unknown>) => void;

/** DENTVID_FACTS=1 turns the wiring on. Anything else (unset, "0", "true") leaves the pipeline as it was. */
export function factsEnabled(env: Env = process.env): boolean {
  return env.DENTVID_FACTS === "1";
}

let testUnreviewed = false;

/**
 * Test seam: let the wired path use cards no dentist has signed yet, so tests
 * can exercise it with the mocked client. Refuses to run outside vitest, so
 * production code cannot reach unsigned cards this way.
 */
export function allowUnreviewedFactCardsForTests(on: boolean): void {
  if (!process.env.VITEST) throw new Error("allowUnreviewedFactCardsForTests is for tests only");
  testUnreviewed = on;
}

/** Whether unsigned cards may be used: the test seam, or DENTVID_FACTS_UNREVIEWED=1 (warned about on every use). */
function includeUnreviewed(env: Env, log: Log | undefined): boolean {
  if (testUnreviewed) return true;
  if (env.DENTVID_FACTS_UNREVIEWED !== "1") return false;
  (log ?? defaultWarn)("facts: DENTVID_FACTS_UNREVIEWED=1, cards no dentist has signed may feed scripts", { warning: true });
  return true;
}

const defaultWarn: Log = (msg, extra) => {
  void import("../logger.js").then(({ logger }) => logger.warn(extra ?? {}, msg)).catch(() => {});
};

/** EU and UK markets carry facts limited to them (EU amalgam rule, NHS): only map a country where they hold. */
const MARKET_COUNTRIES: Record<string, Partial<Record<string, FactMarket>>> = {
  tr: { TR: "tr" },
  en: { US: "en-US", GB: "en-GB", UK: "en-GB" },
  de: { DE: "de", AT: "de" },
  es: { ES: "es" },
  fr: { FR: "fr", BE: "fr", LU: "fr" },
  pl: { PL: "pl" },
  ja: { JP: "ja" },
};

/**
 * The library market a clinic's videos use, or null (no facts, the pipeline
 * as before). A language outside its home market is null on purpose: a
 * German clinic in Switzerland is not under the EU amalgam rule, Spanish in
 * Mexico is not EU. Arabic has no market-limited facts and maps everywhere.
 */
export function factMarket(p: Pick<ClinicProfile, "language" | "country">): FactMarket | null {
  const country = (p.country ?? "").toUpperCase();
  if (p.language === "ar") return "ar";
  return MARKET_COUNTRIES[p.language]?.[country] ?? null;
}

const KNOWN_FAMILIES = new Set(FAMILIES.map(([name]) => name));

/** The library families a topic (or a service) is about; "service:<name>" fallbacks have no cards. */
function familiesOf(t: { title?: string; question?: string; service?: string }): ServiceFamily[] {
  return serviceFamilies(t).filter((f): f is ServiceFamily => KNOWN_FAMILIES.has(f));
}

function cardsFor(families: ServiceFamily[], market: FactMarket, unreviewed: boolean): ScriptCard[] {
  const seen = new Map<string, ScriptCard>();
  for (const f of families) for (const c of scriptCardsForService(f, market, { includeUnreviewed: unreviewed })) if (!seen.has(c.id)) seen.set(c.id, c);
  return [...seen.values()];
}

/** Word stems for matching a topic to a card: the first 5 letters of words of 5 letters or more ("with", "your", "hard" are too common to tell cards apart), or character pairs in Japanese. */
function stems(text: string, language: string | undefined): Set<string> {
  let low: string;
  try {
    low = text.toLocaleLowerCase(language);
  } catch {
    low = text.toLowerCase();
  }
  const out = new Set<string>();
  for (const w of low.split(/[^\p{L}\p{N}]+/u)) {
    if (!w) continue;
    if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(w)) {
      const chars = [...w];
      for (let i = 0; i + 1 < chars.length; i++) out.add(chars[i] + chars[i + 1]);
    } else if ([...w].length >= 5) out.add([...w].slice(0, 5).join(""));
  }
  return out;
}

/**
 * The one card a topic is about, among the cards of its treatment families.
 * Scored by the topic's word stems found in the card (title, this market's
 * patient questions, facts), each weighted by how few candidates share it;
 * a stem every candidate has ("teeth") does not count. The best unique score wins; a tie or no overlap among several cards
 * is no card (the video is written as before), because the wrong card would
 * hold correct figures to the wrong facts. One candidate is used as it is.
 */
export function pickCard(topic: Pick<Topic, "title" | "question" | "service"> & Partial<Pick<Topic, "hook" | "takeaway">>, cards: ScriptCard[], language: string | undefined): ScriptCard | null {
  if (cards.length <= 1) return cards[0] ?? null;
  const cardStems = cards.map((c) => stems([c.title, ...c.patientQuestions.map((q) => q.q), ...c.facts.map((f) => f.statement)].join(" "), language));
  const df = new Map<string, number>();
  for (const s of cardStems) for (const x of s) df.set(x, (df.get(x) ?? 0) + 1);
  const wanted = [...stems([topic.title, topic.question, topic.hook ?? "", topic.takeaway ?? ""].join(" "), language)].filter((x) => (df.get(x) ?? 0) < cards.length);
  // A stem counts 1/(cards that have it): a word only one card has decides more than one most cards share.
  const scores = cardStems.map((s) => wanted.reduce((a, x) => a + (s.has(x) ? 1 / df.get(x)! : 0), 0));
  const best = Math.max(...scores);
  if (best <= 0 || scores.filter((s) => Math.abs(s - best) < 1e-9).length > 1) return null;
  return cards[scores.indexOf(best)] ?? null;
}

/**
 * The card for this video, or null when the flag is off, the market is not
 * mapped, no signed card serves the topic, or the match is ambiguous. With
 * the flag off nothing is read at all.
 */
export function factCardFor(profile: Pick<ClinicProfile, "language" | "country">, topic: Topic, log?: Log, env: Env = process.env): ScriptCard | null {
  if (!factsEnabled(env)) return null;
  const market = factMarket(profile);
  if (!market) return null;
  const card = pickCard(topic, cardsFor(familiesOf(topic), market, includeUnreviewed(env, log)), profile.language);
  if (card) log?.("facts: card", { topic: topic.title, card: card.id, market, reviewed: card.reviewed });
  return card;
}

const UNIT_WORDS: Record<string, string> = {
  "age-months": "months of age",
  "age-years": "years of age",
  "times-per-day": "times a day",
  "times-per-year": "times a year",
  "hours-per-day": "hours a day",
  percent: "%",
};

function figures(f: ResolvedFact): string {
  const ranges = f.numbers.map((n) => {
    const unit = UNIT_WORDS[n.unit] ?? (n.min === 1 && n.max === 1 ? n.unit : `${n.unit}s`);
    const v = n.min === n.max ? `${n.min}` : `${n.min}-${n.max}`;
    return `${v}${unit === "%" ? "%" : ` ${unit}`} (${n.what})`;
  });
  const ratios = f.ratios.map((r) => `${r.count} in ${r.outOf} (${r.what})`);
  return [...ranges, ...ratios].join("; ");
}

function factLine(f: ResolvedFact, market: FactMarket): string {
  const hedge = hedgeFor(f.certainty, market);
  const how =
    f.certainty === "established"
      ? "established: say it plainly"
      : f.certainty === "uncertain"
        ? `uncertain: better left out; if said, say "${hedge}"`
        : `${f.certainty}: one hedge, "${hedge}"`;
  const nums = figures(f);
  return [
    `- ${f.id} (${how}): ${f.statement}`,
    nums ? ` Figures: ${nums}.` : "",
    f.individual ? ` Varies: ${f.individual}` : "",
    f.conflict ? ` Sources differ here: use the range, never one end of it as the rule.` : "",
    f.outcomeStat ? ` A study figure: say it as what studies report, never as this clinic's results.` : "",
  ].join("");
}

/**
 * The card as the writer, narrator and clinical reviewer read it, in the
 * per-video user turn. Statements are the market's own wording; figures are
 * the card's ranges; the questions are this market's. No reviewer notes.
 */
export function factBrief(card: ScriptCard): string {
  return [
    `FACT CARD for this topic ("${card.title}", ${card.id}). It is the source of truth: state only these clinical facts, in the video's language and your own words, and no clinical claim, number, timeframe or percentage that is not on it (where it differs from any general reference above, the card wins). Use a figure exactly as the card gives it and inside its range, never one end of a range as the rule, never a figure from anywhere else; a point the card gives no figure for is said without one. Hedge each fact as marked.`,
    `Facts:`,
    ...card.facts.map((f) => factLine(f, card.market)),
    card.patientQuestions.length ? `What patients in this market ask: ${card.patientQuestions.map((q) => `"${q.q}" (${q.answeredBy.join(", ")})`).join("; ")}` : "",
    card.warningSigns.length ? `Warning signs: ${card.warningSigns.map((w) => `${w.sign} (${w.urgency})`).join("; ")}` : "",
    card.doNotSay.length ? `Never say: ${card.doNotSay.map((d) => d.why).join(" ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * For the weekly strategist: the signed cards for the clinic's services, with
 * this market's patient questions and facts, so topics and takeaways stay
 * inside what a card can answer. Empty with the flag off or no cards.
 */
export function strategistFactsBrief(profile: Pick<ClinicProfile, "language" | "country" | "services">, log?: Log, env: Env = process.env): string {
  if (!factsEnabled(env)) return "";
  const market = factMarket(profile);
  if (!market) return "";
  const families = [...new Set(profile.services.flatMap((s) => familiesOf({ service: s })))];
  const cards = cardsFor(families, market, includeUnreviewed(env, log));
  if (!cards.length) return "";
  return [
    `Fact cards for this clinic's services. Prefer topics a card answers (its patient questions are real ones) and keep each takeaway inside a card's facts: every video is written from its card and held to it.`,
    ...cards.map((c) =>
      [
        `* ${c.title}:`,
        c.patientQuestions.length ? ` asked: ${c.patientQuestions.map((q) => `"${q.q}"`).join(" ")}` : "",
        ` facts: ${c.facts.map((f) => f.statement).join(" | ")}`,
      ].join(""),
    ),
  ].join("\n");
}

// ---------- Gate A: figures against the card ----------

export type FigureProblem = { sentence: string; figures: string[] };

const MENTION_UNIT: Record<NonNullable<Mention["unit"]>, (n: number) => string> = {
  day: (n) => `${n} days`,
  week: (n) => `${n} weeks`,
  month: (n) => `${n} months`,
  year: (n) => `${n} years`,
  hour: (n) => `${n} hours`,
  minute: (n) => `${n} minutes`,
  second: (n) => `${n} seconds`,
  times: (n) => `${n} times`,
  percent: (n) => `${n} percent`,
  age: (n) => `age ${n}`,
};

/**
 * What checkNumbers reads for one sentence. It reads English and Turkish
 * number words itself; in every other language it would see digits only, so
 * there the figures are found by number-mentions.ts (number words, kanji,
 * Arabic duals, each with its unit) and each is handed to checkNumbers
 * written out in English ("3 weeks", "age 7"), which stays the range check.
 */
function figurePhrases(sentence: string, language: string | undefined): string[] {
  const lang = (language ?? "").toLowerCase().slice(0, 2);
  if (lang === "en" || lang === "tr" || !lang) return [sentence];
  return numberMentions(sentence, language).map((m) => (m.unit ? MENTION_UNIT[m.unit](m.n) : `${m.n}`));
}

/**
 * Sentences with a figure no fact on the card allows. A figure passes when
 * checkNumbers accepts it against at least one fact of the card; a sentence
 * fails with the figures every fact rejects. A sentence with no figures passes.
 */
export function unverifiedFigures(text: string, card: ScriptCard, language?: string): FigureProblem[] {
  const out: FigureProblem[] = [];
  for (const sentence of splitSentences(text)) {
    // A figure found by number-mentions is reported as its English phrase ("2 years"), which says more than "2".
    const failed = figurePhrases(sentence, language).flatMap((phrase) => {
      const off = figuresOffCard(phrase, card);
      return off.length && phrase !== sentence ? [phrase] : off;
    });
    if (failed.length) out.push({ sentence, figures: [...new Set(failed)] });
  }
  return out;
}

/** The figures in one phrase that every fact of the card rejects. */
function figuresOffCard(phrase: string, card: ScriptCard): string[] {
  let left: string[] | null = null;
  for (const f of card.facts) {
    const r = checkNumbers(phrase, f);
    if (r.ok) return [];
    left = left === null ? r.unmatched : left.filter((x) => r.unmatched.includes(x));
  }
  return left ?? [];
}

const fixLine = (p: FigureProblem) => `"${p.sentence}" says ${p.figures.map((x) => `"${x}"`).join(", ")}, which no fact on the card gives`;

/** On-screen lines whose figures the card does not give: fixes for the writer, before any reviewer is paid. */
export function screenFigureProblems(plan: ScenePlan, card: ScriptCard, language?: string): string[] {
  const lines = screenLines(plan.scenes as unknown as RubricScene[]);
  return lines
    .flatMap((l) => unverifiedFigures(l, card, language))
    .map((p) => `on screen ${fixLine(p)} — use the card's own figure inside its range, or say the point without a number (fact card)`);
}

/** The same for the caption (hashtags aside). */
export function captionFigureProblems(caption: string, card: ScriptCard, language?: string): string[] {
  return unverifiedFigures(caption, card, language).map((p) => `caption ${fixLine(p)} — use the card's own figure inside its range, or leave the number out (fact card)`);
}

function withoutSentences(text: string, drop: Set<string>, language: string | undefined): string {
  return splitSentences(text)
    .filter((s) => !drop.has(s))
    .join(isUnspaced(language) ? "" : " ");
}

/**
 * Gate A for the narration. A figure the card does not give goes back to the
 * narrator's fix pass once. If the result still has one, every sentence that
 * carries such a figure is dropped from the narration (logged): the voice
 * never says an unverified number. What is left still goes through the
 * deterministic checks and both reviewers; a narration cut too short is sent
 * back by narrationProblems like any other.
 */
export async function factLockedNarration(
  text: string,
  card: ScriptCard,
  language: string | undefined,
  rewrite: (fix: string) => Promise<string>,
  log?: Log,
  topic?: string,
): Promise<string> {
  const first = unverifiedFigures(text, card, language);
  if (!first.length) return text;
  log?.("facts: narration figures off the card", { topic, card: card.id, problems: first });
  const fix = `narration: ${first.map(fixLine).join("; ")} — use the card's own figure inside its range, or say that point without a number; change nothing else`;
  const second = await rewrite(fix).catch(() => text);
  const base = second.trim() ? second : text;
  const left = unverifiedFigures(base, card, language);
  if (!left.length) return base;
  log?.("facts: sentences dropped for figures off the card", { topic, card: card.id, dropped: left });
  return withoutSentences(base, new Set(left.map((p) => p.sentence)), language);
}
