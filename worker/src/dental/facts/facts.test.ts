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
  OUTCOME_STAT_EXCLUDED_MARKETS,
  checkNumbers,
  factFor,
  factsForMarket,
  hedgeFor,
  reviewedCards,
  scriptCard,
  scriptCards,
  scriptCardsForService,
  type Fact,
  type FactCard,
  type FactMarket,
} from "./index.js";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { FAMILIES } from "../families.js";
import { scanKnownMistakes } from "../known-mistakes.js";
import { scanWorkerKnownMistakes } from "../known-mistakes-worker.js";
import { FEAR_RULE, scanHardRules } from "../hard-rules.js";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ids = (xs: readonly string[]) => z.array(z.string().min(1)).min(1).parse(xs);

const rangeSchema = z
  .object({
    min: z.number().finite(),
    max: z.number().finite(),
    unit: z.enum(FACT_UNITS),
    what: z.string().min(3),
    role: z.literal("follow-up").optional(),
    onlyWith: z.instanceof(RegExp).optional(),
  })
  .strict()
  .refine((r) => r.min <= r.max, "min must not exceed max");

const ratioSchema = z
  .object({ count: z.number().int().positive(), outOf: z.number().int().positive(), what: z.string().min(3) })
  .strict()
  .refine((r) => r.count < r.outOf, "a ratio is N in M with N < M");

const variantSchema = z
  .object({
    statement: z.string().min(20),
    numbers: z.array(rangeSchema).optional(),
    ratios: z.array(ratioSchema).optional(),
    sources: z.array(z.string()).min(1),
  })
  .strict();

const factSchema = z
  .object({
    id: z.string().regex(/^[A-Z]{3}-\d{2}$/),
    statement: z.string().min(20),
    numbers: z.array(rangeSchema).optional(),
    ratios: z.array(ratioSchema).optional(),
    certainty: z.enum(CERTAINTIES),
    individual: z.string().min(5).optional(),
    sources: z.array(z.string()).min(1),
    conflict: z.string().min(10).optional(),
    markets: z.array(z.enum(FACT_MARKETS)).min(1).optional(),
    byMarket: z.record(z.enum(FACT_MARKETS), variantSchema).optional(),
    outcomeStat: z.literal(true).optional(),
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
    patientQuestions: z.record(z.array(z.object({ q: z.string().min(5), answeredBy: z.array(z.string()).min(1) }).strict()).min(1)),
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
  return [
    ...c.facts.flatMap((f) => [f.statement, ...Object.values(f.byMarket ?? {}).map((v) => v!.statement)]),
    ...c.warningSigns.map((w) => w.sign),
    ...c.usefulAngles,
  ];
}

/** A fact's wordings: the default and every market variant, each with its own numbers. */
function wordings(f: Fact) {
  return [
    { statement: f.statement, numbers: f.numbers ?? [], ratios: f.ratios ?? [], sources: f.sources },
    ...Object.values(f.byMarket ?? {}).map((v) => ({ statement: v!.statement, numbers: v!.numbers ?? [], ratios: v!.ratios ?? [], sources: v!.sources })),
  ];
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
  const scaled = (text.toLowerCase().match(/\ba (thousand|million|billion)\b/g) ?? []).map((w) => ({ thousand: 1e3, million: 1e6, billion: 1e9 })[w.slice(2)]!);
  return [...digits, ...named, ...scaled];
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
      for (const f of c.facts)
        for (const w of wordings(f)) {
          ids(w.sources);
          for (const s of w.sources) expect(SOURCES[s], `${f.id} cites ${s}`).toBeDefined();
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
    const cited = new Set(FACT_CARDS.flatMap((c) => [...c.facts.flatMap((f) => wordings(f).flatMap((w) => w.sources)), ...c.warningSigns.flatMap((w) => w.sources)]));
    const unused = SOURCE_LIST.map((s) => s.id).filter((id) => !cited.has(id));
    expect(unused).toEqual([]);
  });
});

describe("fact library: numbers", () => {
  it("every range's ends are written in its statement", () => {
    for (const c of FACT_CARDS) {
      for (const f of c.facts)
        for (const w of wordings(f)) {
          const said = numbersIn(w.statement);
          for (const r of w.numbers) {
            expect(said, `${f.id} max ${r.max}`).toContain(r.max);
            if (r.min !== 0) expect(said, `${f.id} min ${r.min}`).toContain(r.min);
          }
        }
    }
  });

  it("percentages stay within 0 to 100 and durations are positive", () => {
    for (const c of FACT_CARDS)
      for (const f of c.facts)
        for (const r of wordings(f).flatMap((w) => w.numbers)) {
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

describe("fact library: ratios and the number checker", () => {
  const imc02 = factFor(getCard("implant-care")!.facts.find((f) => f.id === "IMC-02")!, "en-US")!;

  it("every ratio is written as 'N in M' in its statement", () => {
    for (const c of FACT_CARDS)
      for (const f of c.facts)
        for (const w of wordings(f))
          for (const r of w.ratios) {
            const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
            const re = new RegExp(`\\b(${r.count}|${words[r.count]}) in (${r.outOf}|${words[r.outOf]})\\b`, "i");
            expect(w.statement, `${f.id} ${r.count} in ${r.outOf}`).toMatch(re);
          }
  });

  it("no 'N in M' figure is stored as a range", () => {
    for (const c of FACT_CARDS)
      for (const f of c.facts)
        for (const w of wordings(f)) {
          const said = [...w.statement.matchAll(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten) in (\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/gi)];
          if (said.length) expect(w.ratios.length, `${f.id} says "${said[0]![0]}" but has no ratios`).toBeGreaterThanOrEqual(said.length);
        }
  });

  it("accepts the right figures and rejects wrong ones", () => {
    expect(checkNumbers("About 2 in 3 people with implants had mucositis.", imc02).ok).toBe(true);
    expect(checkNumbers("About two in three had mucositis and one in four peri-implantitis.", imc02).ok).toBe(true);
    expect(checkNumbers("63% had mucositis and 25% peri-implantitis.", imc02).ok).toBe(true);
    expect(checkNumbers("About 3 in 2 people had mucositis.", imc02).ok).toBe(false);
    expect(checkNumbers("About 1 in 3 people had peri-implantitis.", imc02).ok).toBe(false);
    expect(checkNumbers("Smokers have 1 to 4 times the risk.", imc02).ok).toBe(false);
    expect(checkNumbers("Mucositis affects 2 to 3 people.", imc02).ok).toBe(false);
    expect(checkNumbers("70% had mucositis.", imc02)).toEqual({ ok: false, unmatched: ["70"] });
    expect(checkNumbers("Gum inflammation around implants is common.", imc02).ok).toBe(true);
  });

  it("every fact's own wording passes the checker for every market it applies in", () => {
    const fails: string[] = [];
    for (const c of FACT_CARDS)
      for (const m of FACT_MARKETS)
        for (const f of factsForMarket(c, m, { allowOutcomeStats: true })) {
          const r = checkNumbers(f.statement, f);
          if (!r.ok) fails.push(`${f.id} ${m}: ${r.unmatched.join(", ")}`);
        }
    expect(fails).toEqual([]);
  });
});

describe("fact library: market scope", () => {
  const bru02 = getCard("brushing-fluoride")!.facts.find((f) => f.id === "BRU-02")!;

  it("adult toothpaste strength resolves per market", () => {
    expect(factFor(bru02, "en-GB")!.numbers[0]).toMatchObject({ min: 1350, max: 1500 });
    expect(factFor(bru02, "en-US")!.numbers[0]).toMatchObject({ min: 1000, max: 1500 });
    expect(factFor(bru02, "tr")!.numbers[0]).toMatchObject({ min: 1000, max: 1500 });
    expect(factFor(bru02, "en-US")!.statement).not.toMatch(/1350/);
    expect(checkNumbers("Use a toothpaste with 1450 ppm fluoride.", factFor(bru02, "en-US")!).ok).toBe(true);
    expect(checkNumbers("Use a toothpaste with 1000 ppm fluoride.", factFor(bru02, "en-GB")!).ok).toBe(false);
  });

  it("UK- and EU-only facts do not reach other markets", () => {
    const byId = new Map(FACT_CARDS.flatMap((c) => c.facts.map((f) => [f.id, f] as const)));
    for (const id of ["CHK-03", "PRG-04", "KVA-01"]) {
      expect(factFor(byId.get(id)!, "en-GB"), id).not.toBeNull();
      for (const m of ["tr", "en-US", "de", "ja"] as FactMarket[]) expect(factFor(byId.get(id)!, m), `${id} ${m}`).toBeNull();
    }
    expect(factFor(byId.get("FIL-02")!, "de")).not.toBeNull();
    expect(factFor(byId.get("FIL-02")!, "en-US")).toBeNull();
    expect(factFor(byId.get("WHT-02")!, "tr")).toBeNull();
  });

  it("every fact applies in at least one market, and every card has facts in every market", () => {
    for (const c of FACT_CARDS) {
      for (const f of c.facts) expect(FACT_MARKETS.some((m) => factFor(f, m, { allowOutcomeStats: true })), f.id).toBe(true);
      for (const m of FACT_MARKETS) expect(factsForMarket(c, m).length, `${c.id} ${m}`).toBeGreaterThan(0);
    }
  });
});

describe("fact library: outcome statistics", () => {
  const all = FACT_CARDS.flatMap((c) => c.facts);
  const outcome = all.filter((f) => f.outcomeStat);

  it("the known survival and effect percentages are flagged", () => {
    const ids = outcome.map((f) => f.id);
    for (const id of ["IML-01", "RCT-05", "RCT-06", "RCC-04", "CRN-03", "BRG-03", "VEN-02", "KVA-02", "KSE-02", "DIA-03", "IMC-02", "SMK-02", "BRX-03", "ANX-01"]) expect(ids).toContain(id);
  });

  it("any statement that reads like a study result is flagged", () => {
    const looksLikeOutcome = /still in (place|use)|fully healed|fewer decayed|got decay .* less often|lowered HbA1c|lost about \d+ times/i;
    for (const f of all) if (looksLikeOutcome.test(f.statement)) expect(f.outcomeStat, f.id).toBe(true);
  });

  it("flagged facts are framed as studies or trials, never as a result", () => {
    for (const f of outcome) expect(f.statement, f.id).toMatch(/\b(in studies|in trials|studies report|in one study)\b/i);
  });

  it("TR leaves them out by default; other markets keep them; the option brings them back", () => {
    expect(OUTCOME_STAT_EXCLUDED_MARKETS).toContain("tr");
    for (const f of outcome) {
      if (f.markets && !f.markets.includes("tr")) continue;
      expect(factFor(f, "tr"), f.id).toBeNull();
      expect(factFor(f, "tr", { allowOutcomeStats: true }), f.id).not.toBeNull();
    }
    for (const f of outcome) if (!f.markets || f.markets.includes("en-US")) expect(factFor(f, "en-US"), f.id).not.toBeNull();
  });
});

describe("fact library: patient questions", () => {
  const BRANDS = /\b(sonicare|oral-?b|invisalign|clearcorrect|smile ?direct|sensodyne|colgate|crest|philips|waterpik|listerine|parodontax|elmex|straumann|nobel ?biocare)\b/i;

  it("name no brands", () => {
    for (const c of FACT_CARDS)
      for (const m of FACT_MARKETS) for (const q of c.patientQuestions[m]) expect(BRANDS.test(q.q), `${c.id} ${m}: ${q.q}`).toBe(false);
  });

  it("are each answered by a fact on the same card that applies in that market", () => {
    const problems: string[] = [];
    for (const c of FACT_CARDS) {
      const own = new Map(c.facts.map((f) => [f.id, f]));
      for (const m of FACT_MARKETS)
        for (const q of c.patientQuestions[m]) {
          for (const id of q.answeredBy) if (!own.has(id)) problems.push(`${c.id} ${m} "${q.q}": ${id} is not on this card`);
          if (!q.answeredBy.some((id) => own.has(id) && factFor(own.get(id)!, m))) problems.push(`${c.id} ${m} "${q.q}": no answering fact applies in ${m}`);
        }
    }
    expect(problems).toEqual([]);
  });
});

describe("fact library: Turkish review sheet", () => {
  it("lists every card and every fact id", () => {
    const sheet = readFileSync(fileURLToPath(new URL("../../../../docs/FACT_LIBRARY_REVIEW_TR.md", import.meta.url)), "utf8");
    for (const c of FACT_CARDS) {
      expect(sheet, c.id).toContain(c.id);
      for (const f of c.facts) expect(sheet, f.id).toContain(f.id);
    }
  });

  it("states only figures its facts hold", () => {
    const sheet = readFileSync(fileURLToPath(new URL("../../../../docs/FACT_LIBRARY_REVIEW_TR.md", import.meta.url)), "utf8");
    const claims = new Map([...sheet.matchAll(/\*\*([A-Z]{3}-\d{2})\*\* \([^)]*\) (.*?)(?=<br>\*\*| \|)/g)].map((m) => [m[1]!, m[2]!]));
    const bad: string[] = [];
    for (const c of FACT_CARDS)
      for (const f of c.facts) {
        const text = claims.get(f.id);
        expect(text, f.id).toBeDefined();
        const numbers = [...(f.numbers ?? []), ...Object.values(f.byMarket ?? {}).flatMap((v) => v!.numbers ?? [])];
        const ratios = [...(f.ratios ?? []), ...Object.values(f.byMarket ?? {}).flatMap((v) => v!.ratios ?? [])];
        const r = checkNumbers(text!, { numbers, ratios });
        if (!r.ok) bad.push(`${f.id}: ${r.unmatched.join(", ")}`);
      }
    expect(bad).toEqual([]);
  });
});

describe("fact library: the pipeline accessor", () => {
  const all = (m: FactMarket) => scriptCards(m, { includeUnreviewed: true });

  it("returns nothing unsigned unless asked", () => {
    expect(scriptCards("en-US")).toEqual([]);
    expect(scriptCard("implant-healing", "en-US")).toBeNull();
    expect(scriptCard("implant-healing", "en-US", { includeUnreviewed: true })).not.toBeNull();
    expect(scriptCardsForService(FACT_CARDS.find((c) => c.services.length)!.services[0]!, "tr", { includeUnreviewed: true }).length).toBeGreaterThan(0);
  });

  it("never carries a card's evidenceNote", () => {
    for (const m of FACT_MARKETS) {
      const text = JSON.stringify(all(m));
      expect(text).not.toContain("evidenceNote");
      for (const c of FACT_CARDS) if (c.evidenceNote) expect(text, `${c.id} ${m}`).not.toContain(c.evidenceNote);
    }
  });

  it("carries no outcome figures for TR, and keeps them where allowed", () => {
    const outcome = FACT_CARDS.flatMap((c) => c.facts).filter((f) => f.outcomeStat);
    expect(outcome.length).toBeGreaterThan(0);
    const tr = all("tr");
    const text = JSON.stringify(tr);
    for (const f of outcome) {
      expect(text, f.id).not.toContain(`"${f.id}"`);
      expect(text, f.id).not.toContain(f.statement);
      for (const r of f.numbers ?? [])
        if (r.unit === "percent") for (const v of [r.min, r.max]) expect(text, `${f.id} ${v}%`).not.toMatch(new RegExp(`(?<![\\d.])${v}\\s?%`));
    }
    for (const c of tr) for (const f of c.facts) expect(f.outcomeStat, f.id).toBe(false);
    const us = JSON.stringify(all("en-US"));
    for (const f of outcome) if (!f.markets || f.markets.includes("en-US")) expect(us, f.id).toContain(`"${f.id}"`);
    expect(JSON.stringify(scriptCards("tr", { includeUnreviewed: true, allowOutcomeStats: true }))).toContain(`"${outcome[0]!.id}"`);
  });

  it("applies market scope and keeps only answerable questions", () => {
    for (const m of FACT_MARKETS)
      for (const c of all(m)) {
        const ids = new Set(c.facts.map((f) => f.id));
        for (const q of c.patientQuestions) {
          expect(q.answeredBy.length, `${c.id} ${m} ${q.q}`).toBeGreaterThan(0);
          for (const id of q.answeredBy) expect(ids.has(id), `${c.id} ${m} ${id}`).toBe(true);
        }
      }
    const usToothpaste = scriptCard("brushing-fluoride", "en-US", { includeUnreviewed: true })!.facts.find((f) => f.id === "BRU-02")!;
    expect(usToothpaste.numbers[0]).toMatchObject({ min: 1000, max: 1500 });
    expect(JSON.stringify(all("en-US"))).not.toContain('"CHK-03"');
  });

  it("is the only way code outside the library reads cards", () => {
    const root = fileURLToPath(new URL("../../", import.meta.url));
    const here = fileURLToPath(new URL("./", import.meta.url));
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) { if (name !== "node_modules") walk(p); continue; }
        if (!/\.tsx?$/.test(name) || p.startsWith(here)) continue;
        const src = readFileSync(p, "utf8");
        if (/dental\/facts/.test(src) && /\b(FACT_CARDS|getCard|cardsForService|reviewedCards)\b/.test(src)) offenders.push(p);
      }
    };
    walk(root);
    expect(offenders).toEqual([]);
  });
});
