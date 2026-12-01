import { describe, it, expect } from "vitest";
import type { Word } from "./transcribe.js";
import {
  dedupeOverlaps,
  emphasisWords,
  endsCleanly,
  heuristicMoments,
  leadingFillerCount,
  opensOnContext,
  opensOnFiller,
  openingStrength,
  overlapRatio,
  penaltiesFor,
  applyPenalties,
  skipLeadingFiller,
  titleFrom,
  trimToMaximum,
} from "./moment-rules.js";

function timed(text: string, start = 0, gap = 0.05, dur = 0.3): Word[] {
  let t = start;
  return text.split(/\s+/).map((word) => {
    const w = { word, start: t, end: t + dur };
    t += dur + gap;
    return w;
  });
}

describe("filler and context openers", () => {
  it("counts hard fillers and two-word fillers", () => {
    expect(leadingFillerCount(["So,", "um,", "the", "reason"])).toBe(2);
    expect(leadingFillerCount(["you", "know", "what"])).toBe(2);
    expect(leadingFillerCount(["Why", "do", "founders"])).toBe(0);
  });
  it("treats soft fillers as filler only before a pause (comma)", () => {
    expect(leadingFillerCount(["Like,", "nobody", "does"])).toBe(1);
    expect(leadingFillerCount(["Like", "most", "founders"])).toBe(0);
    expect(leadingFillerCount(["Well,", "here"])).toBe(1);
  });
  it("never counts more than four tokens", () => {
    expect(leadingFillerCount(["um", "uh", "so", "yeah", "okay", "here"])).toBe(4);
  });
  it("detects openers that need earlier context", () => {
    expect(opensOnContext("As I said, that was messy.")).toBe(true);
    expect(opensOnContext("So, that's why we changed it.")).toBe(true);
    expect(opensOnContext("Why do most founders undercharge?")).toBe(false);
    expect(opensOnFiller("Um so yeah")).toBe(true);
  });
});

describe("skipLeadingFiller", () => {
  const words = timed("So, um, the real reason is simple and it takes a while to say properly here.");
  it("moves the start to the first real word", () => {
    const m = skipLeadingFiller({ start: 0, end: 10 }, words, 2);
    expect(m.start).toBeCloseTo(words[2].start - 0.1, 5);
  });
  it("keeps the start when the rest would be shorter than minSec", () => {
    expect(skipLeadingFiller({ start: 0, end: 10 }, words, 9.5).start).toBe(0);
  });
});

describe("endsCleanly", () => {
  it("punctuated: the last word must end a sentence", () => {
    const words = [...timed("This is done. And then we"), ...timed("went home.", 3)];
    expect(endsCleanly(words, 0, words[2].end + 0.01)).toBe(true);
    expect(endsCleanly(words, 0, words[5].end + 0.01)).toBe(false);
  });
  it("unpunctuated: a pause after the last word counts", () => {
    const a = timed("this is the first thought here", 0);
    const b = timed("and a second one", a.at(-1)!.end + 0.9);
    const words = [...a, ...b];
    expect(endsCleanly(words, 0, a.at(-1)!.end + 0.05)).toBe(true);
    expect(endsCleanly(words, 0, a[3].end + 0.01)).toBe(false);
  });
});

describe("trimToMaximum and dedupe", () => {
  const segs = [0, 10, 20, 30, 40].map((s) => ({ start: s, end: s + 9.5, text: "x." }));
  it("drops trailing sentences to fit maxSec on a sentence edge", () => {
    expect(trimToMaximum({ start: 0, end: 49.5 }, segs, 20, 35)).toEqual({ start: 0, end: 29.5 });
  });
  it("leaves a span under maxSec alone", () => {
    expect(trimToMaximum({ start: 0, end: 29.5 }, segs, 20, 35)).toEqual({ start: 0, end: 29.5 });
  });
  it("keeps the better of two overlapping clips", () => {
    const kept = dedupeOverlaps([
      { start: 0, end: 30, score: 6 },
      { start: 5, end: 35, score: 8 },
      { start: 40, end: 70, score: 5 },
    ]);
    expect(kept.map((k) => k.score)).toEqual([8, 5]);
    expect(overlapRatio({ start: 0, end: 10 }, { start: 20, end: 30 })).toBe(0);
  });
});

describe("penalties", () => {
  it("deducts for a filler opening and a dangling end", () => {
    const words = timed("Hello there. Um, so we went there and then");
    const p = penaltiesFor(words, words[2].start, words.at(-1)!.end + 0.01);
    expect(p).toMatchObject({ fillerOpen: true, danglingEnd: true });
    expect(applyPenalties(8, p)).toBe(4.5);
    expect(applyPenalties(1, p)).toBe(0);
  });
});

describe("heuristic helpers", () => {
  it("scores a sharp question above a warm-up line", () => {
    expect(openingStrength("Why do most founders undercharge by half?")).toBeGreaterThan(openingStrength("So, um, welcome back to the show everyone."));
  });
  it("picks numbers first, then long content words", () => {
    expect(emphasisWords("We lost four out of 300 customers overnight", 2)).toEqual(["300", "customers"]);
  });
  it("makes a short title without the filler", () => {
    expect(titleFrom("So, um, here is the mistake that almost killed our company last year.")).toBe("Here is the mistake that almost killed…");
  });
});

describe("heuristicMoments", () => {
  it("returns non-overlapping clips inside the length limits", () => {
    const sentences = Array.from({ length: 30 }, (_, i) =>
      i % 7 === 0 ? `Why does step ${i} matter so much for you?` : `This is a normal sentence number ${i} with some words in it.`,
    );
    let t = 0;
    const words: Word[] = [];
    const segments = sentences.map((s) => {
      const ws = timed(s, t);
      words.push(...ws);
      const seg = { start: ws[0].start, end: ws.at(-1)!.end, text: s };
      t = seg.end + 0.3;
      return seg;
    });
    const ms = heuristicMoments({ segments, words, niche: "business", maxClips: 4, minSec: 15, maxSec: 30 });
    expect(ms.length).toBeGreaterThan(0);
    for (const m of ms) {
      expect(m.end - m.start).toBeGreaterThanOrEqual(15);
      expect(m.end - m.start).toBeLessThanOrEqual(30);
      expect(m.hook.length).toBeGreaterThan(3);
    }
    for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) expect(overlapRatio(ms[i], ms[j])).toBeLessThanOrEqual(0.3);
    expect(ms[0].hook.startsWith("Why")).toBe(true);
  });
});
