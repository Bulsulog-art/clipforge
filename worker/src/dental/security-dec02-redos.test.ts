import { describe, expect, it } from "vitest";
import { ADDRESS_MARKERS, addresseeProblems, addressForms, withoutQuotes } from "./addressee";
import { hookDrifts, triggersIn } from "./topic-drift";
import { brandsNotOffered } from "./known-mistakes-worker";

/**
 * Security round 2026-12-02: the checks #290 added (addressee.ts, topic-drift.ts, brand names) run
 * on model output (narration ≤ 1 200, caption ≤ 1 500 characters by schema) and on clinic-written
 * services. They were quadratic on some inputs (M4 in docs/SECURITY.md: a run of opening quotes with
 * no closing one, about 0.2 s per call at 2 000 characters and 3 s at 8 000; the German "Sie" rule
 * on any long sentence; the brand lookup against a long services list). All three are linear now.
 *
 * The old test timed single calls against a fixed bound and failed once under parallel load. These
 * measure how the time GROWS: the same check on 250 and on 16 000 characters (64×). Linear code
 * takes about 64× as long (time ∝ n¹), quadratic about 4 096× (n²); the bound is n^1.5 (512×), so
 * load would have to slow one size 8× more than the other to move a reading across it. The two
 * sizes run alternately, call by call, so a busy machine slows both alike, and a reading over the
 * bound is measured again, longer, before it counts. Measured with four busy loops and three copies
 * of this file running at once on four cores: no false reading; the factor-8 version of this test
 * (bound 3× off linear) did give some under the same load.
 * "the meter" proves the test fails a deliberately quadratic version.
 */

const LANGS = ["en", "tr", "de", "es", "fr", "ja", "ar", "pl"];
const UNITS = ["a ", "„", "\"", "“", "«", "‚", "‘", "dişim ", "my you ", ". ", "Sie du ", "A Sie ", "invisalign ", "oral-", "hot cold ", "水", "بال"];
const SMALL = 250;
const FACTOR = 64;
/** Time ∝ n^x: linear x ≈ 1 (64×), quadratic x ≈ 2 (4 096×). The bound: x = 1.5 (512×). */
const MAX_GROWTH = FACTOR ** 1.5;
/** One call on the big input this slow is already the answer (the linear checks take a few ms there). */
const SLOW_MS = 1000;
/** "grew 64× (n^1.00)" */
const shown = (g: number) => `${g.toFixed(0)}× (n^${(Math.log(g) / Math.log(FACTOR)).toFixed(2)})`;

const make = (unit: string, n: number) => unit.repeat(Math.ceil(n / unit.length)).slice(0, n);

/**
 * How much longer `run` takes on FACTOR× the input. The two sizes alternate call by call for
 * `windowMs`, and each size's time is the mean of its calls: whatever else the machine is doing
 * slows both alike (a burst lands on each in proportion to the time it runs), so the ratio holds.
 */
function growthOnce(run: (s: string) => unknown, small: string, big: string, windowMs: number): { g: number; slow: boolean } {
  let ts = 0;
  let tb = 0;
  let calls = 0;
  const end = performance.now() + windowMs;
  do {
    let t = performance.now();
    run(small);
    ts += performance.now() - t;
    t = performance.now();
    run(big);
    tb += performance.now() - t;
    calls++;
    // A quadratic check takes seconds on the big input: one reading is plenty (and keeps a failing run short).
  } while ((calls < 3 || performance.now() < end) && tb < SLOW_MS);
  return { g: (tb / calls) / Math.max(ts / calls, 1e-4), slow: tb >= SLOW_MS };
}

/**
 * The growth, measured again (longer) when it reads high: a real quadratic reads about 64× every
 * time, while a reading pushed up by the machine's load does not repeat.
 */
function growth(run: (s: string) => unknown, unit: string, retries = 3): number {
  const small = make(unit, SMALL);
  const big = make(unit, SMALL * FACTOR);
  run(small);
  let { g, slow } = growthOnce(run, small, big, 25);
  for (let retry = 1; g >= MAX_GROWTH && !slow && retry <= retries; retry++) {
    const again = growthOnce(run, small, big, 25 * 2 ** retry);
    g = Math.min(g, again.g);
    slow = again.slow;
  }
  return g;
}

// One language at a time: a rule that is quadratic in one language only would be diluted by the
// other seven if they were timed together (the old German "Sie" rule then read 25×, not 76×).
// addresseeProblems runs withoutQuotes, addressForms and personShift (one field is enough: the cards and the
// caption go through the same functions); addressForms alone too, since addresseeProblems runs it once on all
// the text while its own sentence-by-sentence work can hide a slow rule; hookDrifts runs triggersIn.
const CHECKS: [string, (s: string) => unknown][] = [
  ...LANGS.map((l): [string, (s: string) => unknown] => [`addresseeProblems ${l}`, (s) => addresseeProblems({ narration: s }, l, "formal")]),
  ...LANGS.map((l): [string, (s: string) => unknown] => [`addressForms ${l}`, (s) => addressForms(s, l)]),
  ...LANGS.map((l): [string, (s: string) => unknown] => [`hookDrifts ${l}`, (s) => hookDrifts(s, s, l)]),
  ["brandsNotOffered", (s) => brandsNotOffered(s, [s])],
];

/** The quote rule as it was (M4): what "the meter" must catch, and the oracle withoutQuotes must equal. */
const QUOTES_REGEX = /"[^"]*"|“[^”]*”|„[^“”]*[“”]|«[^»]*»|‚[^‘’]*[‘’]|‘[^’]*’/gu;
const quadraticWithoutQuotes = (s: string) => s.replace(QUOTES_REGEX, " ");
/** The German formal rule as it was (look-back first, at every position). */
const OLD_DE_FORMAL = /(?<=\p{Ll}[^.!?]*\s)(?:Sie|Ihr|Ihre|Ihren|Ihrem|Ihrer|Ihnen)(?![\p{L}])/u;

/** A small deterministic random source, so a failure can be replayed. */
function rng(seed: number) {
  let x = seed >>> 0;
  return () => ((x = (Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 2 ** 32);
}

describe("#290 checks: time grows linearly with the input", () => {
  it("the meter: a deliberately quadratic version fails it, the linear one passes", () => {
    // One reading, no second chance: the quadratic one must stand out on its own. ("«" is the cheapest
    // of the quadratic quote cases, about 0.1 s a call at 16 000 characters.)
    const quadratic = growth(quadraticWithoutQuotes, "«", 0);
    const linear = growth(withoutQuotes, "«");
    expect(quadratic, `old quote regex grew ${shown(quadratic)}`).toBeGreaterThan(MAX_GROWTH);
    expect(linear, `withoutQuotes grew ${shown(linear)}`).toBeLessThan(MAX_GROWTH);
  }, 60_000);

  it("security: every check, on every adversarial pattern and language, grows linearly with the text", () => {
    // The first offender is enough to fail, and stopping there keeps a failing run to seconds.
    let worst: string | null = null;
    outer: for (const [name, run] of CHECKS) {
      for (const unit of UNITS) {
        const g = growth(run, unit);
        if (g >= MAX_GROWTH) {
          worst = `${name} on ${JSON.stringify(unit)}: ${shown(g)}`;
          break outer;
        }
      }
    }
    expect(worst).toBeNull();
  }, 240_000);

  it("security: and stays fast at the realistic size (2 000 characters, above every schema limit)", () => {
    // A generous ceiling for a catastrophic pattern (seconds); the linear checks take a few milliseconds.
    let slowest = 0;
    for (const u of UNITS) {
      const s = make(u, 2000);
      for (const l of LANGS) {
        for (const f of [() => withoutQuotes(s), () => addressForms(s, l), () => addresseeProblems({ cards: [s], narration: s, caption: s }, l, "formal"), () => triggersIn(s, l), () => hookDrifts(s, s, l), () => brandsNotOffered(s, [s])]) {
          const t0 = performance.now();
          f();
          slowest = Math.max(slowest, performance.now() - t0);
        }
      }
    }
    expect(slowest).toBeLessThan(1500);
  }, 60_000);
});

describe("the linear rewrites change no result", () => {
  it("withoutQuotes equals the old regex on 20 000 random texts", () => {
    const next = rng(20261202);
    const alphabet = ['"', "“", "”", "„", "«", "»", "‚", "‘", "’", "a", "b", " ", "\n", "😀", "ş"];
    for (let i = 0; i < 20_000; i++) {
      const len = Math.floor(next() * 24);
      let s = "";
      for (let j = 0; j < len; j++) s += alphabet[Math.floor(next() * alphabet.length)];
      expect(withoutQuotes(s), JSON.stringify(s)).toBe(quadraticWithoutQuotes(s));
    }
  });

  it("withoutQuotes keeps the examples it was written for", () => {
    expect(withoutQuotes("„Mein Zahn tut weh“, sagen viele.")).toBe(" , sagen viele.");
    expect(withoutQuotes("«Ma dent» et vous")).toBe("  et vous");
    expect(withoutQuotes("„„„ no closing")).toBe("„„„ no closing");
    expect(withoutQuotes("a \"b\" c \"d")).toBe("a   c \"d");
  });

  it("the German formal rule finds the same first word, at the same place, as before, on 20 000 random texts", () => {
    const next = rng(4242);
    const words = ["Sie", "Ihr", "Ihre", "Ihren", "Ihrem", "Ihrer", "Ihnen", "sie", "Sieb", "Ihrs", "a", "A", "Zahn", "ä", "Ä", "x."];
    const seps = [" ", " ", " ", ". ", "! ", "? ", "\n", ", ", ""];
    const de = ADDRESS_MARKERS.de.formal!;
    for (let i = 0; i < 20_000; i++) {
      const n = 1 + Math.floor(next() * 8);
      let s = "";
      for (let j = 0; j < n; j++) s += words[Math.floor(next() * words.length)] + seps[Math.floor(next() * seps.length)];
      const a = s.match(OLD_DE_FORMAL);
      const b = s.match(de);
      expect([b?.[0], b?.index], JSON.stringify(s)).toEqual([a?.[0], a?.index]);
    }
  });

  it("brand names: each name once, offered ones left out, as before", () => {
    expect(brandsNotOffered("Invisalign, INVISALIGN and Sonicare", ["Invisalign aligners"])).toEqual(["Sonicare"]);
    expect(brandsNotOffered("Oral-B or oral b", [])).toEqual(["Oral-B"]);
    expect(brandsNotOffered("Oral-B or oralb", ["Oral-B brushes"])).toEqual([]);
  });
});
