import { describe, expect, it } from "vitest";
import { scanWorkerKnownMistakes } from "./known-mistakes-worker";

/**
 * Security round 2026-12-01: the worker-only known-mistake rules (#244, KM-46/47/53) run on model
 * output and on clinic-written topics. Worst case measured at about 15 ms for 8 000 characters in
 * every field; the bound below is generous so a slow CI box does not flake, but a catastrophic
 * backtracking pattern (seconds) fails it.
 */
describe("known-mistakes-worker: no catastrophic backtracking", () => {
  const units = ["a ", "aa", "water ", "a-", "بال", "水", "only ", "sugar ", " ​", "aligner ", "no ", ".", "!?"];
  it("security: adversarial 8 000-character fields scan quickly in every language", () => {
    let worst = 0;
    for (const u of units) {
      const s = u.repeat(Math.ceil(8000 / u.length)).slice(0, 8000);
      for (const text of [s, `${s}!`, `aligners in ${s} only water`]) {
        const t0 = performance.now();
        for (const l of ["en", "ar", "ja", "tr", "de", "es", "fr"]) {
          scanWorkerKnownMistakes({ hook: text, screen: [text], narration: text, caption: text }, l, text);
        }
        worst = Math.max(worst, performance.now() - t0);
      }
    }
    expect(worst).toBeLessThan(1500);
  });
});
