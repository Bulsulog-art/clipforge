import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DELIVERY_NOTICES } from "@/content/dentvideo-delivery-notices";
import { downgradeText, parseWeekDowngrade } from "./week-downgrade";

/**
 * Contract with the worker (#331, live): worker/src/dentvid/downgrade.ts defines the `downgraded` value it
 * POSTs to the notify route and writes to Redis (dv:weekdowngrade:<clinic>:<week>). Re-review N1: the worker
 * sends `secondLanguage: string | null` (the owed language code), and an earlier web parser wanted a boolean,
 * so every real downgrade parsed as null and B2 never showed.
 */

// Copied from worker/src/dentvid/downgrade.ts on main (8f2771d). The first test fails if the worker changes it.
const WORKER_TYPE_LINE = "export type WeekDowngrade = { promised: number; made: number; secondLanguage: string | null; reason: string };";
type WorkerWeekDowngrade = { promised: number; made: number; secondLanguage: string | null; reason: string };

describe("week downgrade: the worker's exact shape", () => {
  it("the worker still declares the shape this test copies", () => {
    const src = readFileSync(join(__dirname, "../../../../worker/src/dentvid/downgrade.ts"), "utf8");
    expect(src).toContain(WORKER_TYPE_LINE);
  });

  // As jobs.ts builds it: { promised, made: delivered, secondLanguage: owedLanguage, reason: downgrade.reason }.
  const owed: WorkerWeekDowngrade = { promised: 7, made: 5, secondLanguage: "de", reason: "spend_guard" };
  const none: WorkerWeekDowngrade = { promised: 7, made: 5, secondLanguage: null, reason: "spend_guard" };

  it("a second language still owed (a code) parses, as the POST body and as the Redis JSON", () => {
    for (const v of [owed, JSON.parse(JSON.stringify(owed)), JSON.stringify(owed)]) {
      expect(parseWeekDowngrade(v)).toEqual({ promised: 7, made: 5, secondLanguage: true, reason: "spend_guard" });
    }
  });

  it("no second language owed (null) parses too", () => {
    expect(parseWeekDowngrade(JSON.stringify(none))).toEqual({ promised: 7, made: 5, secondLanguage: false, reason: "spend_guard" });
  });

  it("a boolean (the earlier draft of the contract) is still read", () => {
    expect(parseWeekDowngrade({ ...owed, secondLanguage: true })?.secondLanguage).toBe(true);
    expect(parseWeekDowngrade({ ...owed, secondLanguage: false })?.secondLanguage).toBe(false);
    expect(parseWeekDowngrade({ ...owed, secondLanguage: "" })?.secondLanguage).toBe(false);
  });

  it("the banner then says the extras follow, in every language, and never that they are not replaced", () => {
    const parsed = parseWeekDowngrade(JSON.stringify(owed));
    expect(parsed).not.toBeNull();
    for (const [locale, n] of Object.entries(DELIVERY_NOTICES)) {
      const text = downgradeText(locale, parsed!);
      expect(text, locale).toContain(n.downgrade.second);
      expect(text, locale).toMatch(/5/);
      expect(text, locale).toMatch(/7/);
      expect(text, locale).not.toMatch(/\{\w+\}/);
    }
    expect(downgradeText("en", parsed!)).toBe("This week: 5 of 7 so far; the rest follow. The second-language versions follow too.");
  });
});
