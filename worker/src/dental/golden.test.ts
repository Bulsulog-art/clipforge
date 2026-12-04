import { describe, expect, it } from "vitest";
import { covered, GOLDEN_LANGUAGES, goldenFindings, loadGolden, numbersOutside } from "./golden.js";
import { numbersInText } from "./number-words.js";

/**
 * The golden set (fixtures/golden/<lang>.json, golden.ts) through every free
 * check: each reference passes all of them, each known-bad variant keeps
 * failing with the findings it is pinned to, and a reference broken on
 * purpose fails (the checks can see what they claim to see).
 */

const SETS = GOLDEN_LANGUAGES.map((l) => loadGolden(l));

describe("golden set: shape", () => {
  it.each(SETS.map((s) => [s.language, s] as const))("%s: eight topics, unique ids, every mustCover phrase a valid pattern", (_l, set) => {
    expect(set.topics).toHaveLength(8);
    expect(new Set(set.topics.map((t) => t.id)).size).toBe(8);
    for (const t of set.topics) {
      expect(t.minCover, t.id).toBeGreaterThan(0);
      expect(t.minCover, t.id).toBeLessThanOrEqual(t.mustCover.length);
      for (const c of t.mustCover) for (const p of c.any) expect(() => new RegExp(p, "iu"), `${t.id} ${c.id}`).not.toThrow();
      for (const m of t.mustNot) expect(() => new RegExp(m.pattern, "iu"), `${t.id} ${m.id}`).not.toThrow();
      for (const b of t.bad) expect(b.expect.length, `${t.id} ${b.source}`).toBeGreaterThan(0);
    }
  });

  it("lists the references no person has approved yet (read them before E1 relies on them)", () => {
    const unreviewed = SETS.flatMap((s) => s.topics.filter((t) => !t.reference.reviewed).map((t) => t.id));
    // Owner-approved: the three TR rewrites; published on the site: en whitening, de Kinder. Flip `reviewed` when a person signs one off.
    expect(unreviewed).toHaveLength(19);
  });
});

describe("golden set: every reference passes every free check", () => {
  for (const set of SETS)
    for (const t of set.topics)
      it(`${t.id}: no findings, ${t.minCover}+ of ${t.mustCover.length} points covered`, () => {
        expect(goldenFindings(t.reference, set, t)).toEqual([]);
        expect(covered(t.reference, t).length).toBeGreaterThanOrEqual(t.minCover);
      });
});

describe("golden set: every known-bad variant keeps failing", () => {
  for (const set of SETS)
    for (const t of set.topics)
      for (const b of t.bad)
        it(`${t.id} ← ${b.source}`, () => {
          const found = goldenFindings(b, set, t);
          for (const e of b.expect) expect(found, e).toContain(e);
        });
});

describe("golden set: a reference broken on purpose fails (mutation)", () => {
  for (const set of SETS) {
    const t = set.topics[0];
    it(`${t.id}: a number outside the topic's ranges`, () => {
      const broken = { ...t.reference, narration: `${t.reference.narration} 99` };
      expect(goldenFindings(broken, set, t)).toContain("numbers");
    });
    it(`${t.id}: only the first sentence left (nothing useful said)`, () => {
      const broken = { scenes: t.reference.scenes.filter((x) => x.kind === "hook"), narration: t.reference.narration.split(/(?<=[.?!])\s/)[0] };
      expect(goldenFindings(broken, set, t)).toContain("cover");
    });
  }
});

describe("numbers in words and digits", () => {
  it.each([
    ["tr", "Kaynaşma çoğu zaman üç ila altı ay sürer.", [3, 6]],
    ["tr", "Plağı günde yirmi iki saat takın, on beş dakika ara verin.", [22, 15]],
    ["tr", "İmplant 10-15 yıl dayanır.", [10, 15]],
    ["tr", "Bir haftayı geçerse hekiminize gösterin.", []],
    ["en", "That usually takes three to six months, sometimes twenty-two weeks.", [3, 6, 22]],
    ["de", "Das dauert meist drei bis sechs Monate, bei manchen zweiundzwanzig Wochen.", [3, 6, 22]],
    ["de", "Ein bis zwei Tage empfindlich.", [2]],
  ] as const)("%s: %s", (lang, text, want) => {
    expect(numbersInText(text, lang)).toEqual(want);
  });

  it("numbersOutside reads the screen too", () => {
    const s = { scenes: [{ kind: "statement", text: "Lasts 10-15 years." }], narration: "It takes three to six months." };
    expect(numbersOutside(s, { numbers: [[3, 6]] }, "en")).toEqual([10, 15]);
  });
});
