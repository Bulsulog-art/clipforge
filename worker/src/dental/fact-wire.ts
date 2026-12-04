/**
 * The clinical fact library, wired into the weekly script pipeline (elite
 * pipeline step 5, docs/FACT_LIBRARY.md "How the pipeline uses it").
 *
 * Off unless DENTVID_FACTS=1. When it is on and the video's topic and market
 * have a card, the card's facts go to the strategist, the writer, the
 * narrator and the clinical reviewer as the source of truth (in the per-video
 * user turn, never in the cached system prompts), and a deterministic check
 * (Gate A) compares the script's figures with the card.
 *
 * The rule Gate A is built on: it must never make a video worse than the
 * flag-off pipeline. It acts only on a figure it can positively read (a
 * number with a known unit, in English or Turkish) that positively
 * contradicts the card. Anything it is unsure of is logged, never sent back,
 * dropped or rejected. It never rejects a topic by itself: when a
 * contradiction survives the one fix it may ask for, it drops one sentence if
 * that is safe, and otherwise gives up the card for that topic (flag-off
 * behaviour, the reviewers decide as today).
 *
 * Cards are read only through the library's safe accessors
 * (scriptCardsForService): market-scoped, outcome figures dropped where the
 * market (or here, the clinic's country) excludes them, no reviewer notes,
 * and only dentist-signed cards. No card is signed today, so with the flag on
 * the pipeline still behaves exactly as with the flag off. Unsigned cards are
 * used only with a second, explicit DENTVID_FACTS_UNREVIEWED=1 (logged as a
 * warning every time), or in a test through allowUnreviewedFactCardsForTests.
 *
 * Pure apart from reading the environment; no model calls.
 */
import { hedgeFor, OUTCOME_STAT_EXCLUDED_MARKETS, scriptCardsForService, type FactMarket, type NumericRange, type ResolvedFact, type ScriptCard, type ServiceFamily } from "./facts/index.js";
import { extractFigures, rangeDim, valueFits, type Dim, type Figure } from "./facts/numbers.js";
import { FAMILIES, serviceFamilies } from "./families.js";
import { sentencesForPacing } from "./pacing.js";
import { isUnspaced } from "./locale.js";
import { numberMentions, type Mention } from "./number-mentions.js";
import { referralClosing } from "./script-logic.js";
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

// ---------- market ----------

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

/** Countries whose rules a library market carries: an Arabic clinic there would get the wrong market's facts. */
const RULED_COUNTRIES = new Set([
  "TR", "GB", "UK", "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
]);

/**
 * The library market a clinic's videos use, or null (no facts, the pipeline
 * as before). A language outside its home market is null on purpose: a
 * German clinic in Switzerland is not under the EU amalgam rule, Spanish in
 * Mexico is not EU. Arabic has no market-limited facts and maps everywhere
 * except Türkiye, the EU and the UK, whose rules the ar market does not carry.
 */
export function factMarket(p: Pick<ClinicProfile, "language" | "country">): FactMarket | null {
  const country = (p.country ?? "").toUpperCase();
  if (p.language === "ar") return RULED_COUNTRIES.has(country) ? null : "ar";
  return MARKET_COUNTRIES[p.language]?.[country] ?? null;
}

/** The country each outcome-excluded market stands for: a clinic there never gets outcome figures, whatever its language. */
const MARKET_COUNTRY: Partial<Record<FactMarket, string>> = { tr: "TR", "en-US": "US", "en-GB": "GB", de: "DE", es: "ES", fr: "FR", pl: "PL", ja: "JP" };
const OUTCOME_EXCLUDED_COUNTRIES = new Set(OUTCOME_STAT_EXCLUDED_MARKETS.map((m) => MARKET_COUNTRY[m]).filter((c): c is string => !!c));

/** A card without its outcome figures (and the questions only they answered), for a clinic in an excluded country. */
function forCountry(card: ScriptCard, country: string): ScriptCard | null {
  if (!OUTCOME_EXCLUDED_COUNTRIES.has(country.toUpperCase()) || !card.facts.some((f) => f.outcomeStat)) return card;
  const facts = card.facts.filter((f) => !f.outcomeStat);
  if (!facts.length) return null;
  const live = new Set(facts.map((f) => f.id));
  const patientQuestions = card.patientQuestions
    .map((q) => ({ q: q.q, answeredBy: q.answeredBy.filter((id) => live.has(id)) }))
    .filter((q) => q.answeredBy.length > 0);
  return { ...card, facts, patientQuestions };
}

const KNOWN_FAMILIES = new Set(FAMILIES.map(([name]) => name));

/** The library families a topic (or a service) is about; "service:<name>" fallbacks have no cards. */
function familiesOf(t: { title?: string; question?: string; service?: string }): ServiceFamily[] {
  return serviceFamilies(t).filter((f): f is ServiceFamily => KNOWN_FAMILIES.has(f));
}

function cardsFor(families: ServiceFamily[], market: FactMarket, country: string, unreviewed: boolean): ScriptCard[] {
  const seen = new Map<string, ScriptCard>();
  for (const f of families)
    for (const c of scriptCardsForService(f, market, { includeUnreviewed: unreviewed })) {
      const k = forCountry(c, country);
      if (k && !seen.has(k.id)) seen.set(k.id, k);
    }
  return [...seen.values()];
}

// ---------- which card ----------

/** Words too common in dental questions to tell two cards apart ("dental", "teeth", "how long"). */
const STOP = new Set([
  "denta", "dentis", "tooth", "teeth", "mouth", "with", "your", "that", "this", "what", "when", "does", "from", "have", "long", "much", "many", "more", "most",
  "they", "them", "then", "than", "will", "shoul", "about", "into", "over", "also", "just", "only", "some", "need", "there", "their", "which",
  "really", "realy", "being", "other", "every", "again", "still", "could", "would", "make", "take", "help", "good", "time", "times",
  "the", "and", "for", "how", "you", "can", "why", "are", "its", "too", "not", "our", "who", "get", "has", "had", "was", "use", "any", "all", "out", "one", "two", "new", "old", "see", "say", "way", "day", "own", "per", "via", "but", "yet", "off", "did", "may", "now",
  "bir", "ile", "mi", "mı", "ne", "da", "de", "ve", "bu", "şu", "çok", "her", "ama", "gibi", "daha", "sizi", "size", "siz", "ben", "var", "yok", "kez", "olm", "ola",
  "için", "olan", "kadar", "sonra", "neden", "nasıl", "gerek", "diş", "dişle", "dişin", "dişi", "dişim", "hekim", "mıdır", "midir", "nedir", "yapıl", "olur",
]);

/** Word stems: lower case, an English plural or verb ending dropped, cut to 5 letters; character pairs in Japanese. */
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
      continue;
    }
    const base = w.length > 5 ? w.replace(/(?:ing|ed|es|ful|ly|s)$/u, "") : w.replace(/s$/u, "");
    const stem = [...base].slice(0, 5).join("");
    if ([...stem].length >= 3 && !STOP.has(stem) && !STOP.has(w)) out.add(stem);
  }
  return out;
}

/** The best card needs at least this many distinct matching stems... */
export const PICK_MIN_STEMS = 2;
/** ...a score of at least this (a stem only this card has, in its title and the topic's, scores 4)... */
export const PICK_MIN_SCORE = 1;
/** ...and this many times the runner-up's score. */
export const PICK_MARGIN = 1.5;
/** Or: one of the card's patient questions shares this much of its stems with the topic (Jaccard)... */
export const PICK_QUESTION = 0.6;
/** ...and leads every other card's best question by this much. */
export const PICK_QUESTION_LEAD = 0.15;

function jaccard(a: Set<string>, b: Set<string>): number {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  const union = a.size + b.size - inter;
  return union ? inter / union : 0;
}

/**
 * The one card a topic is about, among the cards of its treatment families.
 * Scored by the topic's word stems found in the card (title, this market's
 * patient questions, facts), each weighted by how few candidates share it; a
 * stem every candidate has, or a common one ("dental", "teeth"), does not
 * count. The best card needs two matching stems and a clear lead over the
 * next: otherwise no card, and the video is written as before, because the
 * wrong card would hold correct figures to the wrong facts. One candidate
 * still needs two matching stems.
 */
export function pickCard(topic: Pick<Topic, "title" | "question" | "service"> & Partial<Pick<Topic, "hook" | "takeaway">>, cards: ScriptCard[], language: string | undefined): ScriptCard | null {
  if (!cards.length) return null;
  const cardStems = cards.map((c) => stems([c.title, ...c.patientQuestions.map((q) => q.q), ...c.facts.map((f) => f.statement)].join(" "), language));
  // A word of the card's own title counts double: "Bleeding gums" is about bleeding gums, the brushing card only mentions them.
  const titleStems = cards.map((c) => stems(c.title, language));
  const df = new Map<string, number>();
  for (const s of cardStems) for (const x of s) df.set(x, (df.get(x) ?? 0) + 1);
  const all = stems([topic.title, topic.question, topic.hook ?? "", topic.takeaway ?? ""].join(" "), language);
  // The topic's title says what it is about; the question and hook add context.
  const topicTitle = stems(topic.title, language);
  const wanted = [...all].filter((x) => cards.length === 1 || (df.get(x) ?? 0) < cards.length);
  const scored = cardStems.map((s, i) => {
    const hits = wanted.filter((x) => s.has(x));
    return { i, hits: hits.length, score: hits.reduce((a, x) => a + ((titleStems[i]!.has(x) ? 2 : 1) * (topicTitle.has(x) ? 2 : 1)) / df.get(x)!, 0) };
  });
  scored.sort((a, b) => b.score - a.score);
  // A card whose own patient question is nearly the topic (stem overlap) wins outright when no other card's question comes close.
  const asked = cards.map((c) => Math.max(0, ...c.patientQuestions.map((q) => jaccard(all, stems(q.q, language)))));
  const byAsked = scored.map((x) => x.i).sort((a, b) => asked[b]! - asked[a]!);
  const [qa, qb] = byAsked;
  if (qa !== undefined && asked[qa]! >= PICK_QUESTION && asked[qa]! - (qb === undefined ? 0 : asked[qb]!) >= PICK_QUESTION_LEAD && (scored.find((x) => x.i === qa)?.hits ?? 0) >= PICK_MIN_STEMS)
    return cards[qa] ?? null;
  const [best, second] = scored;
  if (!best || best.hits < PICK_MIN_STEMS || best.score < PICK_MIN_SCORE) return null;
  if (second && second.score > 0 && best.score < second.score * PICK_MARGIN) return null;
  return cards[best.i] ?? null;
}

/**
 * The card for this video, or null when the flag is off, the market is not
 * mapped, no signed card serves the topic, or the match is not clear. With
 * the flag off nothing is read at all.
 */
export function factCardFor(profile: Pick<ClinicProfile, "language" | "country">, topic: Topic, log?: Log, env: Env = process.env): ScriptCard | null {
  if (!factsEnabled(env)) return null;
  const market = factMarket(profile);
  if (!market) return null;
  const card = pickCard(topic, cardsFor(familiesOf(topic), market, profile.country, includeUnreviewed(env, log)), profile.language);
  if (!card) return null;
  // H4: a hook that contradicts the card cannot be kept word for word and pass: run the topic without the card.
  const hook = figureFindings(topic.hook ?? "", card, profile.language);
  if (hook.enforce.length) {
    log?.("facts: hook contradicts the card, topic runs without it", { topic: topic.title, card: card.id, problems: hook.enforce });
    return null;
  }
  log?.("facts: card", { topic: topic.title, card: card.id, market, reviewed: card.reviewed });
  return card;
}

// ---------- briefs ----------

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
    const role = n.role === "follow-up" ? ", how long the study ran: not a timing to give patients" : "";
    return `${v}${unit === "%" ? "%" : ` ${unit}`} (${n.what}${role})`;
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
 * The doNotSay entries are given as the wording to avoid (the forbidden
 * example), never as their `why`, which often states the right fact.
 */
export function factBrief(card: ScriptCard): string {
  const avoid = card.doNotSay.filter((d) => d.example.trim());
  return [
    `FACT CARD for this topic ("${card.title}", ${card.id}). It is the source of truth for clinical facts: state only these, in the video's language and your own words, and no clinical claim, number, timeframe or percentage that is not on it. The card wins over other clinical references; market, advertising and the known-mistake rules above still apply. Use a figure exactly as the card gives it and inside its range, never one end of a range as the rule, never a figure from anywhere else; a point the card gives no figure for is said without one. Hedge each fact as marked.`,
    `Facts:`,
    ...card.facts.map((f) => factLine(f, card.market)),
    card.patientQuestions.length ? `What patients in this market ask: ${card.patientQuestions.map((q) => `"${q.q}" (${q.answeredBy.join(", ")})`).join("; ")}` : "",
    card.warningSigns.length ? `Warning signs: ${card.warningSigns.map((w) => `${w.sign} (${w.urgency})`).join("; ")}` : "",
    ...avoid.map((d) => `Never say anything like "${d.example}" (reason: ${d.why})`),
  ]
    .filter(Boolean)
    .join("\n");
}

/** The most characters the strategist's fact brief may add to its weekly request. */
export const STRATEGIST_FACTS_MAX = 12_000;

/**
 * For the weekly strategist: the signed cards for the clinic's services, with
 * this market's patient questions and facts, so topics and takeaways stay
 * inside what a card can answer. Capped at STRATEGIST_FACTS_MAX: past it the
 * facts are left out (titles and questions stay), then cards are cut. Empty
 * with the flag off or no cards.
 */
export function strategistFactsBrief(profile: Pick<ClinicProfile, "language" | "country" | "services">, log?: Log, env: Env = process.env): string {
  if (!factsEnabled(env)) return "";
  const market = factMarket(profile);
  if (!market) return "";
  const families = [...new Set(profile.services.flatMap((s) => familiesOf({ service: s })))];
  const cards = cardsFor(families, market, profile.country, includeUnreviewed(env, log));
  if (!cards.length) return "";
  const head = `Fact cards for this clinic's services. Prefer topics a card answers (its patient questions are real ones) and keep each takeaway inside a card's facts: every video is written from its card and held to it.`;
  const line = (c: ScriptCard, withFacts: boolean) =>
    [
      `* ${c.title}:`,
      c.patientQuestions.length ? ` asked: ${c.patientQuestions.map((q) => `"${q.q}"`).join(" ")}` : "",
      withFacts ? ` facts: ${c.facts.map((f) => f.statement).join(" | ")}` : "",
    ].join("");
  const full = [head, ...cards.map((c) => line(c, true))].join("\n");
  if (full.length <= STRATEGIST_FACTS_MAX) return full;
  const lines = [head];
  for (const c of cards) {
    const l = line(c, false);
    if (lines.join("\n").length + 1 + l.length > STRATEGIST_FACTS_MAX) break;
    lines.push(l);
  }
  log?.("facts: strategist brief trimmed", { cards: cards.length, kept: lines.length - 1, chars: full.length });
  return lines.join("\n");
}

// ---------- Gate A: figures against the card ----------

/** Languages whose figures Gate A can read well enough to act on. Elsewhere it only reports. */
const ENFORCED = new Set(["en", "tr"]);
const lang2 = (l: string | undefined) => (l ?? "").toLowerCase().slice(0, 2);

/**
 * A sentence that sends the viewer to a dentist for a warning sign (KM-136):
 * exempt from Gate A and never dropped. Turkish uses the KM-136 detector.
 */
export function isReferral(sentence: string, language: string | undefined): boolean {
  const l = lang2(language);
  if (l === "tr") return !!referralClosing(undefined, sentence, "tr");
  if (l === "en") return EN_TRIGGER.test(sentence) && EN_REFERRAL.test(sentence);
  return false;
}
/** A warning-sign condition: "if it lasts...", "unless it settles...", "still bleeding after...". */
const EN_TRIGGER = /\b(?:if|unless|should it|when it|lasts? (?:more|longer)|still\b.{0,30}\bafter)\b/i;
const EN_REFERRAL =
  /\b(?:get|have)\s+(?:it|them|this|that)\s+(?:checked|looked at|seen)\b|\bsee (?:a|your|the|us)\b(?: dentist)?|\b(?:call|contact|tell|ask|visit) (?:a|your|the|us)\b|\b(?:dentist|us) (?:soon|promptly|right away|straight away)\b/i;

const DAY = 1440;
const YEAR = 365.25 * DAY;
/** Events per year, for each frequency dimension. */
const PER_YEAR: Partial<Record<Dim, number>> = { "per-day": 365.25, "per-week": 365.25 / 7, "per-year": 1 };
const isRate = (d: Dim) => d in PER_YEAR;

type Eligible = { r: NumericRange; dim: Dim; factor: number };

/** The card's ranges that may confirm a figure in this sentence: no study follow-ups, and a range's own condition met. */
function eligible(card: ScriptCard, sentence: string): Eligible[] {
  const out: Eligible[] = [];
  for (const f of card.facts)
    for (const r of f.numbers) {
      if (r.role === "follow-up") continue;
      if (r.onlyWith && !r.onlyWith.test(sentence)) continue;
      const [dim, factor] = rangeDim(r);
      out.push({ r, dim, factor });
    }
  return out;
}

/** Month and year lengths differ by a hair between conventions (twice a year = 6 months): 2% slack. */
const inside = (v: number, min: number, max: number) => v >= min * 0.98 && v <= max * 1.02;

/** An interval range ("every 6 months", "recall interval"): it may be compared with a frequency ("twice a year"). */
const INTERVAL = /interval|recall|every|between|apart/i;

type Verdict = "ok" | "contradicts" | "unsure";

/**
 * One figure against the card:
 *  - ok: some eligible range holds it (durations converted; a frequency and an
 *    interval compared as reciprocals, "twice a year" = every 6 months);
 *  - contradicts: it has a known unit, the card has ranges of that kind, and
 *    none holds it; or it is a bare "zero" (zero risk);
 *  - unsure: no unit, an unknown unit, a vague word, or nothing on the card
 *    of that kind. Unsure figures are only logged.
 */
function judge(fig: Figure, sentence: string, card: ScriptCard): Verdict {
  if (fig.kind === "vague") return "unsure";
  const ranges = eligible(card, sentence);
  if (fig.kind === "ratio") {
    const ratios = card.facts.flatMap((f) => f.ratios);
    if (!ratios.length) return "unsure";
    return ratios.some((r) => r.count === fig.count && r.outOf === fig.outOf) ? "ok" : "contradicts";
  }
  if (!fig.unit) return fig.value === 0 ? "contradicts" : "unsure";
  const dim = fig.unit.dim;
  if (isRate(dim)) {
    const perYear = fig.value * PER_YEAR[dim]!;
    const rates = ranges.filter((e) => isRate(e.dim));
    const intervals = ranges.filter((e) => e.dim === "duration" && INTERVAL.test(e.r.what));
    if (rates.some((e) => inside(perYear, e.r.min * PER_YEAR[e.dim]!, e.r.max * PER_YEAR[e.dim]!))) return "ok";
    if (perYear > 0 && intervals.some((e) => inside(YEAR / perYear, e.r.min * e.factor, e.r.max * e.factor))) return "ok";
    return rates.length || intervals.length ? "contradicts" : "unsure";
  }
  const same = ranges.filter((e) => e.dim === dim);
  if (same.some((e) => valueFits(fig, e.r))) return "ok";
  if (dim === "duration") {
    // "every 6 months" against a "twice a year" fact.
    const minutes = fig.value * fig.unit.factor;
    const rates = ranges.filter((e) => isRate(e.dim));
    if (minutes > 0 && rates.some((e) => inside(YEAR / minutes, e.r.min * PER_YEAR[e.dim]!, e.r.max * PER_YEAR[e.dim]!))) return "ok";
  }
  return same.length ? "contradicts" : "unsure";
}

export type FigureProblem = { sentence: string; figures: string[] };
export type FigureFindings = {
  /** Positively read figures that contradict the card: acted on (EN and TR only). */
  enforce: FigureProblem[];
  /** Everything else worth a log line: unsure figures, and contradictions in report-only languages. */
  report: FigureProblem[];
};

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
 * Gate A's reading of a text: per sentence, the figures that contradict the
 * card and the ones it is unsure of. Referral sentences (KM-136) are exempt.
 * English and Turkish are read by the fact library's own reader; other
 * languages through number-mentions.ts, written out in English, and only
 * reported: their frequencies, decimals and fractions are not read reliably
 * yet ("zweimal täglich", "1.450 ppm", "ein halbes Jahr").
 */
export function figureFindings(text: string, card: ScriptCard, language: string | undefined): FigureFindings {
  const out: FigureFindings = { enforce: [], report: [] };
  const enforced = ENFORCED.has(lang2(language));
  for (const sentence of sentencesForPacing(text)) {
    if (isReferral(sentence, language)) continue;
    const contradict: string[] = [];
    const unsure: string[] = [];
    const phrases = enforced ? [sentence] : numberMentions(sentence, language).map((m) => (m.unit ? MENTION_UNIT[m.unit](m.n) : `${m.n}`));
    for (const phrase of phrases)
      for (const fig of extractFigures(phrase)) {
        const v = judge(fig, enforced ? sentence : phrase, card);
        const label = enforced ? fig.text : phrase;
        if (v === "contradicts") contradict.push(label);
        else if (v === "unsure") unsure.push(label);
      }
    if (contradict.length) (enforced ? out.enforce : out.report).push({ sentence, figures: [...new Set(contradict)] });
    if (unsure.length) out.report.push({ sentence, figures: [...new Set(unsure)] });
  }
  return out;
}

/** The figures that contradict the card, in Gate A's enforced languages (a test and logging helper). */
export function unverifiedFigures(text: string, card: ScriptCard, language?: string): FigureProblem[] {
  return figureFindings(text, card, language ?? "en").enforce;
}

const fixLine = (p: FigureProblem) => `"${p.sentence}" says ${p.figures.map((x) => `"${x}"`).join(", ")}, which the fact card contradicts`;

/** On-screen lines whose figures contradict the card, as fixes for the writer. */
export function screenFigureProblems(plan: ScenePlan, card: ScriptCard, language?: string, log?: Log): string[] {
  const lines = screenLines(plan.scenes as unknown as RubricScene[]);
  const found = lines.map((l) => figureFindings(l, card, language));
  const report = found.flatMap((f) => f.report);
  if (report.length) log?.("facts: screen figures not checked", { card: card.id, report });
  return found
    .flatMap((f) => f.enforce)
    .map((p) => `on screen ${fixLine(p)} — use the card's own figure inside its range, or say the point without a number (fact card)`);
}

/** Gate A's extra model calls for one video: at most one in all (a re-plan, a narrator fix or a caption rewrite). */
export type GateBudget = { left: number };
export const GATE_EXTRA_CALLS = 1;
export const gateBudget = (): GateBudget => ({ left: GATE_EXTRA_CALLS });

/** Openers that point back at the sentence before: dropping that sentence would leave them dangling. */
const DANGLING =
  /^(?:that|this|these|those|it|so|which|then|bu|bunu|bunun|bunlar|buna|bundan|şu|o yüzden|bu yüzden|böylece|das|dies|diese|deshalb|dadurch|eso|esto|esta|por eso|cela|ceci|c'est|donc|to|dlatego|tak|それ|この|そのため|هذا|لذلك|ذلك)(?![\p{L}])/iu;

/** The shortest share of the text a drop may leave. */
export const DROP_KEEPS = 0.8;

/**
 * The text without the one sentence that carries a contradicting figure, or
 * null when that is not safe: more than one sentence to drop, a referral, a
 * dangling opener after it, less than 80% of the text left, or nothing left.
 */
export function safeDrop(text: string, problems: FigureProblem[], language: string | undefined): string | null {
  const sentences = sentencesForPacing(text);
  const drop = new Set(problems.map((p) => p.sentence));
  if (drop.size !== 1) return null;
  const i = sentences.findIndex((s) => drop.has(s));
  if (i < 0 || isReferral(sentences[i]!, language)) return null;
  const next = sentences[i + 1];
  if (next && DANGLING.test(next.trim())) return null;
  const kept = sentences.filter((_, k) => k !== i).join(isUnspaced(language) ? "" : " ");
  if (!kept.trim() || kept.length < text.trim().length * DROP_KEEPS) return null;
  return kept;
}

export type GateResult = { text: string; dropCard: boolean };

/**
 * Gate A on one text (narration or caption). A contradicting figure goes back
 * for one fix if the video's budget allows. If it is still there, the one
 * sentence carrying it is dropped when safeDrop allows; otherwise the text is
 * kept as it is and the card is given up for this topic (`dropCard`), so the
 * reviewers judge it the way they would with the flag off. Never rejects.
 */
export async function factLockedText(
  what: "narration" | "caption",
  text: string,
  card: ScriptCard,
  language: string | undefined,
  rewrite: (fix: string) => Promise<string>,
  budget: GateBudget,
  log?: Log,
  topic?: string,
): Promise<GateResult> {
  const first = figureFindings(text, card, language);
  if (first.report.length) log?.(`facts: ${what} figures not checked`, { topic, card: card.id, report: first.report });
  if (!first.enforce.length) return { text, dropCard: false };
  log?.(`facts: ${what} figures contradict the card`, { topic, card: card.id, problems: first.enforce });
  let base = text;
  let left = first.enforce;
  if (budget.left > 0) {
    budget.left--;
    const fix = `${what}: ${first.enforce.map(fixLine).join("; ")} — use the card's own figure inside its range, or say that point without a number; change nothing else`;
    const second = await rewrite(fix).catch(() => text);
    if (second.trim()) {
      base = second;
      left = figureFindings(base, card, language).enforce;
      if (!left.length) return { text: base, dropCard: false };
    }
  }
  const dropped = safeDrop(base, left, language);
  if (dropped !== null) {
    log?.(`facts: ${what} sentence dropped for a figure the card contradicts`, { topic, card: card.id, dropped: left });
    return { text: dropped, dropCard: false };
  }
  log?.(`facts: card given up for this topic (${what} figure still off the card, no safe drop)`, { topic, card: card.id, problems: left });
  return { text: base, dropCard: true };
}
