/**
 * The clinical fact library: the schema.
 *
 * A card is one topic family a clinic's weekly videos can be about (implant
 * healing, whitening sensitivity, a knocked-out tooth…). It holds the facts a
 * script may state, each with its numbers as ranges, how certain it is, and
 * the sources it was read from; what patients in each market actually ask;
 * the warning signs that mean "see the dentist now"; and the wording that has
 * gone wrong before and must not be said.
 *
 * Design: docs/FACT_LIBRARY.md (and the elite pipeline design, §2.1). Not
 * wired into the pipeline yet. Every card has `reviewedBy: null` until a
 * dentist has read it: a card must not gate production before that.
 *
 * Pure and dependency-free (types only), so the web app could mirror it later.
 */

/** Treatment families, named exactly as families.ts FAMILIES names them. */
export type ServiceFamily =
  | "root canal"
  | "implants"
  | "crowns and bridges"
  | "veneers"
  | "whitening"
  | "orthodontics"
  | "cleaning"
  | "check-ups"
  | "gums"
  | "children"
  | "extractions"
  | "fillings and decay"
  | "dentures"
  | "grinding and jaw"
  | "sensitivity"
  | "bad breath";

/** Broad grouping for browsing the library; not a service a clinic offers. */
export type FactTopic =
  | "prevention"
  | "hygiene"
  | "gums"
  | "whitening"
  | "implants"
  | "root-canal"
  | "restorative"
  | "orthodontics"
  | "surgery"
  | "children"
  | "symptoms"
  | "emergencies"
  | "special-groups"
  | "anxiety";

/**
 * The markets patient questions are written for. English is split because
 * patients in the US and the UK ask in different words (cavity / filling,
 * hygienist / cleaning, NHS / insurance).
 */
export const FACT_MARKETS = ["tr", "en-US", "en-GB", "de", "es", "fr", "pl", "ja", "ar"] as const;
export type FactMarket = (typeof FACT_MARKETS)[number];

export const FACT_UNITS = [
  "second",
  "minute",
  "hour",
  "day",
  "week",
  "month",
  "year",
  "age-months",
  "age-years",
  "percent",
  "ppm",
  "times-per-day",
  "times-per-year",
  "hours-per-day",
  "visit",
  /** A multiplier: "about 2 times the odds", "3 times more likely". Never "N in M": that is a Ratio. */
  "times",
  "teeth",
  "cases",
] as const;
export type FactUnit = (typeof FACT_UNITS)[number];

/**
 * How sure the sources are. It decides the hedge, so writers stop stacking
 * qualifiers on established facts and dropping them on variable ones:
 *  - established: say it plainly, no qualifier ("Fluoride toothpaste reduces decay.").
 *  - usually: one frequency word, inside the sentence ("usually", "most people").
 *  - sometimes: say it happens to some people, never as the default.
 *  - uncertain: the evidence is weak or the sources disagree; say so, or leave it out.
 */
export const CERTAINTIES = ["established", "usually", "sometimes", "uncertain"] as const;
export type Certainty = (typeof CERTAINTIES)[number];

/** A number a script may use, always as a range (min = max for a single value). */
export type NumericRange = {
  min: number;
  max: number;
  unit: FactUnit;
  /** What the number measures, in a few words ("time before the final crown"). */
  what: string;
  /**
   * "follow-up": how long a study followed its patients. Not a timing a
   * patient acts on, so it never confirms a script's figure ("every 4 years"
   * is not supported by a trial that ran 4 years). Absent: a timing or amount.
   */
  role?: "follow-up";
  /**
   * The range confirms a figure only in a sentence that matches this
   * (immediate loading "within 1 week" needs "same day" / "immediate" in the
   * sentence, so "implants heal in 1 week" is not confirmed by it).
   */
  onlyWith?: RegExp;
};

/**
 * "N in M people": a proportion said as a fraction. Kept apart from ranges so
 * "2 in 3" can never be read as "2 to 3" (or accepted as "3 in 2").
 */
export type Ratio = {
  count: number;
  outOf: number;
  what: string;
};

/** A fact's wording for one market, where the right advice differs (toothpaste strength, local rules). */
export type MarketVariant = {
  statement: string;
  numbers?: readonly NumericRange[];
  ratios?: readonly Ratio[];
  sources: readonly string[];
};

/** Where a fact comes from. Read and checked on `checked`; a guideline or patient page, or the literature. */
export type FactSource = {
  id: string;
  kind: "guideline" | "patient-page" | "cochrane" | "systematic-review" | "study" | "consensus" | "regulation";
  /** Publisher or journal. */
  body: string;
  title: string;
  /** Full citation: authors, year, journal, volume, pages (or publisher and date for a page). */
  citation: string;
  url: string;
  doi?: string;
  /** What the source itself says that the facts rest on, so the next check is quick. */
  supports: string;
  /** The day the source was read (YYYY-MM-DD). */
  checked: string;
};

export type Fact = {
  /** Stable id, card prefix + number: "IMH-02". */
  id: string;
  /** Plain English, one claim, the way a careful dentist would say it to a patient. */
  statement: string;
  numbers?: readonly NumericRange[];
  /** "N in M" figures said in the statement. */
  ratios?: readonly Ratio[];
  certainty: Certainty;
  /** What varies between patients and why: the one honest hedge, inside the sentence. */
  individual?: string;
  /** Ids in SOURCES. At least one. */
  sources: readonly string[];
  /** Where the sources disagree or are weak: what each says. A script uses the range, never one end as fact. */
  conflict?: string;
  /**
   * Only true in these markets (an NHS rule, an EU law). Absent: every market.
   * A market with an entry in `byMarket` is in scope even when not listed here.
   */
  markets?: readonly FactMarket[];
  /** Replaces statement, numbers and sources for one market (UK toothpaste strength, ...). */
  byMarket?: Partial<Record<FactMarket, MarketVariant>>;
  /**
   * A success, survival or effect percentage from studies (literature averages,
   * not a clinic's results). The statement must frame it as "in studies" or
   * "in trials"; markets in OUTCOME_STAT_EXCLUDED_MARKETS drop it entirely
   * until their reviewing dentist says otherwise.
   */
  outcomeStat?: true;
};

/** A patient question and the facts on the same card that answer it. */
export type PatientQuestion = {
  q: string;
  answeredBy: readonly string[];
};

export type WarningSign = {
  /** What the patient notices, in plain words. */
  sign: string;
  /** emergency: now (emergency service / A&E / ER); same-day: urgent dental appointment; soon: within days, not at the next routine check. */
  urgency: "emergency" | "same-day" | "soon";
  sources: readonly string[];
};

export type DoNotSay = {
  /** English pattern; the writer and checks receive it as a rule, not as an example sentence. */
  pattern: RegExp;
  why: string;
  /** A sentence that must match `pattern` (the test proves the pattern catches it). */
  example: string;
};

export type FactCard = {
  /** Stable, kebab-case: "implant-healing". */
  id: string;
  /** Three-letter fact-id prefix, unique: "IMH". */
  prefix: string;
  title: string;
  topic: FactTopic;
  /** The clinic services this card serves (families.ts names). Empty for general topics any clinic can post. */
  services: readonly ServiceFamily[];
  facts: readonly Fact[];
  /** What patients ask, in their own words, per market. */
  patientQuestions: Readonly<Record<FactMarket, readonly PatientQuestion[]>>;
  warningSigns: readonly WarningSign[];
  doNotSay: readonly DoNotSay[];
  /** Concrete things patients miss and a video can teach (the wait, the temporary tooth, what to do meanwhile). */
  usefulAngles: readonly string[];
  /** Where the evidence was weak or the sources disagreed, for the reviewing dentist. */
  evidenceNote?: string;
  /** The dentist who reviewed the card. null until a person has: the card must not gate production before that. */
  reviewedBy: null | { name: string; registration: string; date: string };
  /** The day the card's sources were last read (YYYY-MM-DD). */
  lastChecked: string;
};
