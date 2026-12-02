import { describe, expect, it } from "vitest";
import { addresseeProblems, addressForms, withoutQuotes } from "./addressee";
import { hookDrifts, triggersIn } from "./topic-drift";
import { brandsNotOffered } from "./known-mistakes-worker";

/**
 * Security round 2026-12-02: the checks #290 added (addressee.ts, topic-drift.ts, brand names) run
 * on model output (narration ≤ 1 200, caption ≤ 1 500 characters by schema) and on clinic-written
 * services. Nothing is exponential, but the quote and person rules in addressee.ts are QUADRATIC on
 * a run of opening quotes with no closing one: measured about 0.2 s for 2 000 characters, 0.8 s for
 * 4 000 and 3 s for 8 000 per addresseeProblems call. Model output never gets that long (schema
 * limits), so this is recorded, not fixed (docs/SECURITY.md, round 2026-12-02). The test pins the
 * realistic size: 2 000 characters (above every schema limit) in each field, each call well under the
 * bound below (generous so a slow CI box does not flake; a catastrophic pattern takes seconds).
 */
describe("#290 checks: no catastrophic backtracking", () => {
  const units = ["a ", "„", "\"", "“", "«", "‚", "‘", "dişim ", "my you ", ". ", "Sie du ", "invisalign ", "oral-", "hot cold ", "水", "بال"];
  it("security: adversarial 2 000-character inputs are checked quickly in every language", () => {
    let worst = 0;
    const time = (f: () => unknown) => {
      const t0 = performance.now();
      f();
      worst = Math.max(worst, performance.now() - t0);
    };
    for (const u of units) {
      const s = u.repeat(Math.ceil(2000 / u.length)).slice(0, 2000);
      for (const l of ["en", "tr", "de", "es", "fr", "ja", "ar", "pl"]) {
        time(() => withoutQuotes(s));
        time(() => addressForms(s, l));
        time(() => addresseeProblems({ cards: [s], narration: s, caption: s }, l, "formal"));
        time(() => triggersIn(s, l));
        time(() => hookDrifts(s, s, l));
        time(() => brandsNotOffered(s, [s]));
      }
    }
    expect(worst).toBeLessThan(1500);
  });
});
