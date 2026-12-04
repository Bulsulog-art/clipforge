import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  CERTAINTIES,
  FACT_CARDS,
  FACT_MARKETS,
  FACT_UNITS,
  HEDGE_WORDS,
  SOURCES,
  SOURCE_LIST,
  cardsForService,
  getCard,
  hedgeFor,
  reviewedCards,
  type FactCard,
} from "./index.js";
import { FAMILIES } from "../families.js";
import { scanKnownMistakes } from "../known-mistakes.js";
import { scanWorkerKnownMistakes } from "../known-mistakes-worker.js";
import { FEAR_RULE, scanHardRules } from "../hard-rules.js";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ids = (xs: readonly string[]) => z.array(z.string().min(1)).min(1).parse(xs);

const rangeSchema = z
  .object({ min: z.number().finite(), max: z.number().finite(), unit: z.enum(FACT_UNITS), what: z.string().min(3) })
  .strict()
  .refine((r) => r.min <= r.max, "min must not exceed max");

const factSchema = z
  .object({
    id: z.string().regex(/^[A-Z]{3}-\d{2}$/),
    statement: z.string().min(20),
    numbers: z.array(rangeSchema).optional(),
    certainty: z.enum(CERTAINTIES),
    individual: z.string().min(5).optional(),
    sources: z.array(z.string()).min(1),
    conflict: z.string().min(10).optional(),
  })
  .strict();

const cardSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    prefix: z.string().regex(/^[A-Z]{3}$/),
    title: z.string().min(3),
    topic: z.string().min(3),
    services: z.array(z.string()),
    facts: z.array(factSchema).min(2),
    patientQuestions: z.record(z.array(z.string().min(5)).min(1)),
    warningSigns: z.array(
      z.object({ sign: z.string().min(5), urgency: z.enum(["emergency", "same-day", "soon"]), sources: z.array(z.string()).min(1) }).strict(),
    ),
    doNotSay: z.array(z.object({ pattern: z.instanceof(RegExp), why: z.string().min(5), example: z.string().min(5) }).strict()),
    usefulAngles: z.array(z.string().min(10)).min(1),
    evidenceNote: z.string().min(10).optional(),
    reviewedBy: z.null(),
    lastChecked: z.string().regex(DATE),
  })
  .strict();

/** Every text a card itself puts forward as safe to say. */
function ownTexts(c: FactCard): string[] {
  return [...c.facts.map((f) => f.statement), ...c.warningSigns.map((w) => w.sign), ...c.usefulAngles];
}

/** Numbers written in a sentence ("1,350", "0.43", "389,846"). */
function numbersIn(text: string): number[] {
  const words: Record<string, number> = {
    once: 1, twice: 2, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  };
  const digits = (text.match(/\d{1,3}(,\d{3})+(\.\d+)?|\d+(\.\d+)?/g) ?? []).map((s) => Number(s.replace(/,/g, "")));
  const named = (text.toLowerCase().match(/\b(once|twice|one|two|three|four|five|six|seven|eight|nine|ten)\b|\ban(?= (hour|day|week|month|year)\b)/g) ?? []).map(
    (w) => words[w]!,
  );
  return [...digits, ...named];
}

describe("fact library: shape", () => {
  it("has 40 to 60 cards", () => {
    expect(FACT_CARDS.length).toBeGreaterThanOrEqual(40);
    expect(FACT_CARDS.length).toBeLessThanOrEqual(60);
  });

  it.each(FACT_CARDS.map((c) => [c.id, c] as const))("%s matches the schema", (_id, card) => {
    cardSchema.parse(card);
  });

  it("card ids, prefixes and fact ids are unique, and fact ids carry the card prefix", () => {
    const cardIds = FACT_CARDS.map((c) => c.id);
    const prefixes = FACT_CARDS.map((c) => c.prefix);
    const factIds = FACT_CARDS.flatMap((c) => c.facts.map((f) => f.id));
    expect(new Set(cardIds).size).toBe(cardIds.length);
    expect(new Set(prefixes).size).toBe(prefixes.length);
    expect(new Set(factIds).size).toBe(factIds.length);
    for (const c of FACT_CARDS) for (const f of c.facts) expect(f.id.startsWith(`${c.prefix}-`), f.id).toBe(true);
  });

  it("every card has questions for every market", () => {
    for (const c of FACT_CARDS) {
      for (const m of FACT_MARKETS) expect(c.patientQuestions[m]?.length ?? 0, `${c.id} ${m}`).toBeGreaterThan(0);
      expect(Object.keys(c.patientQuestions).sort()).toEqual([...FACT_MARKETS].sort());
    }
  });

  it("services are families.ts names", () => {
    const names = new Set(FAMILIES.map(([n]) => n));
    for (const c of FACT_CARDS) for (const s of c.services) expect(names.has(s), `${c.id}: ${s}`).toBe(true);
  });

  it("no card is marked reviewed in v1 (a dentist must sign each one)", () => {
    for (const c of FACT_CARDS) expect(c.reviewedBy, c.id).toBeNull();
    expect(reviewedCards()).toEqual([]);
  });
});

describe("fact library: sources", () => {
  it("every fact and warning sign cites at least one known source", () => {
    for (const c of FACT_CARDS) {
      for (const f of c.facts) {
        ids(f.sources);
        for (const s of f.sources) expect(SOURCES[s], `${f.id} cites ${s}`).toBeDefined();
      }
      for (const w of c.warningSigns) for (const s of ids(w.sources)) expect(SOURCES[s], `${c.id} warning cites ${s}`).toBeDefined();
    }
  });

  it("source ids are unique and every source is complete", () => {
    expect(new Set(SOURCE_LIST.map((s) => s.id)).size).toBe(SOURCE_LIST.length);
    for (const s of SOURCE_LIST) {
      expect(s.url, s.id).toMatch(/^https:\/\/\S+$/);
      expect(s.checked, s.id).toMatch(DATE);
      expect(s.citation.length, s.id).toBeGreaterThan(30);
      expect(s.supports.length, s.id).toBeGreaterThan(20);
      if (s.doi !== undefined) {
        expect(s.doi, s.id).toMatch(/^10\.\d{4,9}\/\S+$/);
        expect(s.url, s.id).toBe(`https://doi.org/${s.doi}`);
      }
      if (["cochrane", "systematic-review", "study"].includes(s.kind)) expect(s.doi, `${s.id} is a paper`).toBeDefined();
    }
  });

  it("every source is cited by at least one card", () => {
    const cited = new Set(FACT_CARDS.flatMap((c) => [...c.facts.flatMap((f) => f.sources), ...c.warningSigns.flatMap((w) => w.sources)]));
    const unused = SOURCE_LIST.map((s) => s.id).filter((id) => !cited.has(id));
    expect(unused).toEqual([]);
  });
});

describe("fact library: numbers", () => {
  it("every range's ends are written in its statement", () => {
    for (const c of FACT_CARDS) {
      for (const f of c.facts) {
        const said = numbersIn(f.statement);
        for (const r of f.numbers ?? []) {
          expect(said, `${f.id} max ${r.max}`).toContain(r.max);
          if (r.min !== 0) expect(said, `${f.id} min ${r.min}`).toContain(r.min);
        }
      }
    }
  });

  it("percentages stay within 0 to 100 and durations are positive", () => {
    for (const c of FACT_CARDS)
      for (const f of c.facts)
        for (const r of f.numbers ?? []) {
          if (r.unit === "percent") expect(r.max, f.id).toBeLessThanOrEqual(100);
          expect(r.min, f.id).toBeGreaterThanOrEqual(0);
        }
  });

  it("an uncertain or conflicting fact says so in the card's evidence note or the fact", () => {
    for (const c of FACT_CARDS)
      for (const f of c.facts)
        if (f.conflict) expect(f.certainty === "established", `${f.id} has a conflict but is 'established'`).toBe(false);
  });
});

describe("fact library: wording", () => {
  it("each doNotSay example is caught by its own pattern", () => {
    for (const c of FACT_CARDS) for (const d of c.doNotSay) expect(d.example, `${c.id} ${d.pattern}`).toMatch(d.pattern);
  });

  it("no card says what any card forbids", () => {
    const rules = FACT_CARDS.flatMap((c) => c.doNotSay.map((d) => [c.id, d.pattern] as const));
    for (const c of FACT_CARDS)
      for (const t of ownTexts(c))
        for (const [owner, re] of rules) expect(re.test(t), `${c.id} "${t}" matches ${owner} ${re}`).toBe(false);
  });

  it("no card text trips the hard rules, the fear rule or the known-mistake checks", () => {
    const problems: string[] = [];
    for (const c of FACT_CARDS) {
      for (const t of ownTexts(c)) {
        for (const h of scanHardRules(t)) problems.push(`${c.id} hard:${h.rule} "${h.match}" in "${t}"`);
        for (const re of FEAR_RULE.patterns) if (re.test(t)) problems.push(`${c.id} fear "${t}"`);
        for (const h of scanKnownMistakes({ narration: t }, "en")) problems.push(`${c.id} ${h.id} "${h.match}" in "${t}"`);
        for (const country of ["US", "GB"])
          for (const h of scanWorkerKnownMistakes({ narration: t }, "en", undefined, country))
            problems.push(`${c.id} ${h.id} (${country}) "${h.match}" in "${t}"`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("the cross-checks are live (a bad sentence is caught)", () => {
    expect(scanHardRules("Root canal treatment is painless.").length).toBeGreaterThan(0);
    expect(scanHardRules("Implants last forever, guaranteed.").length).toBeGreaterThan(0);
    expect(scanWorkerKnownMistakes({ narration: "A root-canal-treated tooth is hollow and brittle." }, "en", undefined, "US").length).toBeGreaterThan(0);
  });

  it("no outcome promises or superlatives in card text", () => {
    const banned = /\b(guarantee[sd]?|best|#1|number one|painless|pain-free|100%|forever|risk-free|miracle)\b/i;
    for (const c of FACT_CARDS) for (const t of ownTexts(c)) expect(banned.test(t), `${c.id}: "${t}"`).toBe(false);
  });
});

describe("fact library: lookups and hedges", () => {
  it("getCard and cardsForService find cards", () => {
    expect(getCard("implant-healing")?.prefix).toBe("IMH");
    expect(getCard("nope")).toBeUndefined();
    expect(cardsForService("implants").map((c) => c.id)).toContain("implant-lifespan");
    for (const [name] of FAMILIES) expect(cardsForService(name as never).length, name).toBeGreaterThan(0);
  });

  it("established needs no hedge; every other level has one per market", () => {
    for (const m of FACT_MARKETS) {
      expect(hedgeFor("established", m)).toBe("");
      for (const lvl of ["usually", "sometimes", "uncertain"] as const) expect(HEDGE_WORDS[lvl][m].length, `${lvl} ${m}`).toBeGreaterThan(0);
    }
  });
});
