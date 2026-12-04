/**
 * The clinical fact library (v1). Pure data plus small lookups.
 *
 * NOT wired into the pipeline: every card has `reviewedBy: null` and must be
 * reviewed by a dentist before it gates anything a clinic publishes.
 * See docs/FACT_LIBRARY.md.
 */
import type { Certainty, Fact, FactCard, FactMarket, NumericRange, Ratio, ServiceFamily } from "./types.js";
import { PREVENTION_CARDS } from "./cards/prevention.js";
import { GUM_AND_WHITENING_CARDS } from "./cards/gums-whitening.js";
import { IMPLANT_AND_ENDO_CARDS } from "./cards/implants-endo.js";
import { RESTORATIVE_AND_ORTHO_CARDS } from "./cards/restorative-ortho.js";
import { SURGERY_AND_CHILDREN_CARDS } from "./cards/surgery-children.js";
import { CONDITION_AND_EMERGENCY_CARDS } from "./cards/conditions-emergencies.js";

export * from "./types.js";
export { SOURCES, SOURCE_LIST } from "./sources.js";

export const FACT_CARDS: readonly FactCard[] = [
  ...PREVENTION_CARDS,
  ...GUM_AND_WHITENING_CARDS,
  ...IMPLANT_AND_ENDO_CARDS,
  ...RESTORATIVE_AND_ORTHO_CARDS,
  ...SURGERY_AND_CHILDREN_CARDS,
  ...CONDITION_AND_EMERGENCY_CARDS,
];

const BY_ID = new Map(FACT_CARDS.map((c) => [c.id, c]));

export function getCard(id: string): FactCard | undefined {
  return BY_ID.get(id);
}

/** Cards that serve a clinic service family (families.ts name). */
export function cardsForService(family: ServiceFamily): FactCard[] {
  return FACT_CARDS.filter((c) => c.services.includes(family));
}

/** Only cards a dentist has signed off. Empty in v1, on purpose. */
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

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};
const NUM = String.raw`(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)`;
const toNumber = (s: string) => NUMBER_WORDS[s.toLowerCase()] ?? Number(s.replace(/,/g, ""));

export type NumberCheck = { ok: boolean; unmatched: string[] };

/**
 * Do the figures in a sentence agree with a fact? Every "N in M" must be one
 * of the fact's ratios exactly (so "3 in 2" or "1 in 3" fail where the fact
 * says "1 in 4"); every other number must sit inside one of its ranges. A
 * sentence with no figures passes. Deterministic; English figures only.
 */
export function checkNumbers(sentence: string, fact: Pick<ResolvedFact, "numbers" | "ratios">): NumberCheck {
  const unmatched: string[] = [];
  const ratioRe = new RegExp(String.raw`(?<![A-Za-z\d.,])${NUM}\s+(?:in|out of)\s+${NUM}\b`, "gi");
  let rest = sentence;
  for (const m of sentence.matchAll(ratioRe)) {
    const count = toNumber(m[1]!);
    const outOf = toNumber(m[2]!);
    if (!fact.ratios.some((r) => r.count === count && r.outOf === outOf)) unmatched.push(m[0]);
    rest = rest.replace(m[0], " ");
  }
  for (const m of rest.matchAll(/(?<![A-Za-z\d.,])(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?![A-Za-z\d])/g)) {
    const n = toNumber(m[0]);
    if (!fact.numbers.some((r) => n >= r.min && n <= r.max)) unmatched.push(m[0]);
  }
  return { ok: unmatched.length === 0, unmatched };
}
