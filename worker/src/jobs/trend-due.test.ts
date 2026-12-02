import { describe, expect, test } from "vitest";
import { nichesDue, TREND_SNAPSHOT_MAX_AGE_MS } from "./trend-due.js";

const NOW = Date.parse("2026-12-02T06:00:00Z");
const H = 60 * 60 * 1000;

describe("trend snapshots: which niches are due", () => {
  test("a worker restart right after today's run builds nothing (no spend)", () => {
    const latest = new Map([
      ["motivation", new Date(NOW - 1 * H).toISOString()],
      ["business", new Date(NOW - 19 * H).toISOString()],
    ]);
    expect(nichesDue(["motivation", "business"], latest, NOW)).toEqual([]);
  });

  test("a snapshot older than the window, or none at all, is due", () => {
    const latest = new Map<string, string | null>([
      ["motivation", new Date(NOW - 20 * H).toISOString()],
      ["business", new Date(NOW - 3 * 24 * H).toISOString()],
      ["finance", null],
    ]);
    expect(nichesDue(["motivation", "business", "finance", "health"], latest, NOW)).toEqual([
      "motivation",
      "business",
      "finance",
      "health",
    ]);
  });

  test("an unreadable stamp does not block the daily run", () => {
    const latest = new Map([["tech", "not a date"]]);
    expect(nichesDue(["tech"], latest, NOW)).toEqual(["tech"]);
  });

  test("a stamp far in the future (bad clock) does not freeze the niche forever", () => {
    const latest = new Map([
      ["tech", new Date(NOW + 2 * H).toISOString()],
      ["comedy", new Date(NOW + 5 * 24 * H).toISOString()],
    ]);
    expect(nichesDue(["tech", "comedy"], latest, NOW)).toEqual(["comedy"]);
  });

  test("the window is under a day so the 24 h loop never skips a day", () => {
    expect(TREND_SNAPSHOT_MAX_AGE_MS).toBeLessThan(24 * H);
    const latest = new Map([["fitness", new Date(NOW - 24 * H).toISOString()]]);
    expect(nichesDue(["fitness"], latest, NOW)).toEqual(["fitness"]);
  });
});
