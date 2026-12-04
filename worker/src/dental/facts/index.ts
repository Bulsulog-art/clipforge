/**
 * The clinical fact library (v1). Pure data plus small lookups.
 *
 * NOT wired into the pipeline: every card has `reviewedBy: null` and must be
 * reviewed by a dentist before it gates anything a clinic publishes.
 * See docs/FACT_LIBRARY.md.
 */
import type { Certainty, FactCard, FactMarket, ServiceFamily } from "./types.js";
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
