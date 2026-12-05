/**
 * The clinical fact library (v1). Pure data plus small lookups.
 *
 * NOT wired into the pipeline: every card has `reviewedBy: null` and must be
 * reviewed by a dentist before it gates anything a clinic publishes.
 * See docs/FACT_LIBRARY.md.
 */
import type { Certainty, Fact, FactCard, FactMarket, NumericRange, PatientQuestion, Ratio, ServiceFamily } from "./types.js";
import { PREVENTION_CARDS } from "./cards/prevention.js";
import { GUM_AND_WHITENING_CARDS } from "./cards/gums-whitening.js";
import { IMPLANT_AND_ENDO_CARDS } from "./cards/implants-endo.js";
import { RESTORATIVE_AND_ORTHO_CARDS } from "./cards/restorative-ortho.js";
import { SURGERY_AND_CHILDREN_CARDS } from "./cards/surgery-children.js";
import { CONDITION_AND_EMERGENCY_CARDS } from "./cards/conditions-emergencies.js";

export * from "./types.js";
export { SOURCES, SOURCE_LIST } from "./sources.js";

/**
 * @internal Raw card data: every market's facts, outcome figures and the
 * reviewer-only `evidenceNote`. For tests, docs and review tooling only.
 * Pipeline code (script writer, reviewer, topic picker) must use
 * `scriptCard` / `scriptCardsForService`, which filter by market.
 */
export const FACT_CARDS: readonly FactCard[] = [
  ...PREVENTION_CARDS,
  ...GUM_AND_WHITENING_CARDS,
  ...IMPLANT_AND_ENDO_CARDS,
  ...RESTORATIVE_AND_ORTHO_CARDS,
  ...SURGERY_AND_CHILDREN_CARDS,
  ...CONDITION_AND_EMERGENCY_CARDS,
];

const BY_ID = new Map(FACT_CARDS.map((c) => [c.id, c]));

/** @internal Raw card, not market-filtered. Pipeline code uses `scriptCard`. */
export function getCard(id: string): FactCard | undefined {
  return BY_ID.get(id);
}

/** @internal Raw cards for a service family, not market-filtered. Pipeline code uses `scriptCardsForService`. */
export function cardsForService(family: ServiceFamily): FactCard[] {
  return FACT_CARDS.filter((c) => c.services.includes(family));
}

/** @internal Only cards a dentist has signed off (raw). Empty in v1, on purpose. */
export function reviewedCards(): FactCard[] {
  return FACT_CARDS.filter((c) => c.reviewedBy !== null);
}

/**
 * The one hedge a certainty level calls for, per market. "established" has
 * none: say it plainly. "uncertain" is a phrase that names the weak evidence,
 * and a script should prefer leaving such a fact out.
 */
export const HEDGE_WORDS: Readonly<Record<Certainty, Readonly<Record<FactMarket, string>>>> = {
  established: { tr: "", "en-US": "", "en-GB": "", de: "", es: "", fr: "", pl: "", ja: "", ar: "" },
  usually: {
    tr: "genellikle",
    "en-US": "usually",
    "en-GB": "usually",
    de: "meist",
    es: "normalmente",
    fr: "en général",
    pl: "zwykle",
    ja: "多くの場合",
    ar: "عادةً",
  },
  sometimes: {
    tr: "bazı kişilerde",
    "en-US": "in some people",
    "en-GB": "in some people",
    de: "bei manchen",
    es: "en algunas personas",
    fr: "chez certaines personnes",
    pl: "u niektórych osób",
    ja: "人によっては",
    ar: "لدى بعض الأشخاص",
  },
  uncertain: {
    tr: "araştırmalar henüz net değil",
    "en-US": "the research is not clear yet",
    "en-GB": "the research is not clear yet",
    de: "die Studienlage ist noch unklar",
    es: "la investigación aún no es concluyente",
    fr: "les études ne sont pas encore claires",
    pl: "badania nie dają jeszcze jasnej odpowiedzi",
    ja: "研究ではまだはっきりしていません",
    ar: "الأبحاث لم تحسم ذلك بعد",
  },
};

export function hedgeFor(certainty: Certainty, market: FactMarket): string {
  return HEDGE_WORDS[certainty][market];
}

/**
 * Markets where outcome/survival percentages (`outcomeStat`) are left out of
 * scripts until that market's reviewing dentist says otherwise. TR first: the
 * Turkish health-advertising regulation forbids success promises and
 * misleading statistics, and a study average in a clinic's own video can read
 * as one.
 */
export const OUTCOME_STAT_EXCLUDED_MARKETS: readonly FactMarket[] = ["tr"];

/** A fact as it applies in one market: the market's wording, numbers and sources. */
export type ResolvedFact = {
  id: string;
  market: FactMarket;
  statement: string;
  numbers: readonly NumericRange[];
  ratios: readonly Ratio[];
  certainty: Certainty;
  individual?: string;
  sources: readonly string[];
  conflict?: string;
  outcomeStat: boolean;
};

export type MarketOptions = {
  /** Keep outcome/survival percentages even where the market excludes them by default. */
  allowOutcomeStats?: boolean;
};

/** The fact for one market, or null when it does not apply there. */
export function factFor(fact: Fact, market: FactMarket, opts: MarketOptions = {}): ResolvedFact | null {
  const variant = fact.byMarket?.[market];
  if (!variant && fact.markets && !fact.markets.includes(market)) return null;
  const outcomeStat = fact.outcomeStat === true;
  if (outcomeStat && !opts.allowOutcomeStats && OUTCOME_STAT_EXCLUDED_MARKETS.includes(market)) return null;
  return {
    id: fact.id,
    market,
    statement: variant?.statement ?? fact.statement,
    numbers: variant ? (variant.numbers ?? []) : (fact.numbers ?? []),
    ratios: variant ? (variant.ratios ?? []) : (fact.ratios ?? []),
    certainty: fact.certainty,
    ...(fact.individual ? { individual: fact.individual } : {}),
    sources: variant?.sources ?? fact.sources,
    ...(fact.conflict ? { conflict: fact.conflict } : {}),
    outcomeStat,
  };
}

/** A card's facts for one market, in order. */
export function factsForMarket(card: FactCard, market: FactMarket, opts: MarketOptions = {}): ResolvedFact[] {
  return card.facts.map((f) => factFor(f, market, opts)).filter((f): f is ResolvedFact => f !== null);
}

export { checkNumbers, type NumberCheck } from "./numbers.js";

// ---------- the pipeline's one entry point ----------

/** A card as the pipeline may see it in one market. */
export type ScriptCard = {
  id: string;
  title: string;
  topic: FactCard["topic"];
  services: FactCard["services"];
  market: FactMarket;
  /** Facts that apply in this market, with its wording; outcome figures dropped where the market excludes them. */
  facts: readonly ResolvedFact[];
  /** This market's questions, each still answered by a fact above. */
  patientQuestions: readonly PatientQuestion[];
  warningSigns: FactCard["warningSigns"];
  doNotSay: FactCard["doNotSay"];
  usefulAngles: FactCard["usefulAngles"];
  reviewed: boolean;
};

export type ScriptOptions = MarketOptions & {
  /** Include cards no dentist has signed yet. Off by default: unreviewed cards must not feed production. */
  includeUnreviewed?: boolean;
};

function toScriptCard(card: FactCard, market: FactMarket, opts: ScriptOptions): ScriptCard | null {
  if (card.reviewedBy === null && !opts.includeUnreviewed) return null;
  const facts = factsForMarket(card, market, opts);
  if (facts.length === 0) return null;
  const live = new Set(facts.map((f) => f.id));
  const patientQuestions = card.patientQuestions[market]
    .map((q) => ({ q: q.q, answeredBy: q.answeredBy.filter((id) => live.has(id)) }))
    .filter((q) => q.answeredBy.length > 0);
  // evidenceNote and lastChecked are for the reviewing dentist and are left out on purpose.
  return {
    id: card.id,
    title: card.title,
    topic: card.topic,
    services: card.services,
    market,
    facts,
    patientQuestions,
    warningSigns: card.warningSigns,
    doNotSay: card.doNotSay,
    usefulAngles: card.usefulAngles,
    reviewed: card.reviewedBy !== null,
  };
}

/**
 * The card for one market, as the script writer, reviewer and topic picker
 * may use it: market-scoped facts and variants, outcome figures removed where
 * the market excludes them, no reviewer notes, and (by default) only cards a
 * dentist has signed. null when the card is unknown, unsigned or empty there.
 */
export function scriptCard(id: string, market: FactMarket, opts: ScriptOptions = {}): ScriptCard | null {
  const card = BY_ID.get(id);
  return card ? toScriptCard(card, market, opts) : null;
}

/** `scriptCard` for every card serving a clinic service family. */
export function scriptCardsForService(family: ServiceFamily, market: FactMarket, opts: ScriptOptions = {}): ScriptCard[] {
  return FACT_CARDS.filter((c) => c.services.includes(family))
    .map((c) => toScriptCard(c, market, opts))
    .filter((c): c is ScriptCard => c !== null);
}

/** `scriptCard` for every card (general topics included). */
export function scriptCards(market: FactMarket, opts: ScriptOptions = {}): ScriptCard[] {
  return FACT_CARDS.map((c) => toScriptCard(c, market, opts)).filter((c): c is ScriptCard => c !== null);
}
