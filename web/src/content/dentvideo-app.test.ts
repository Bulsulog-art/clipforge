import { describe, it, expect } from "vitest";
import { APP_TEXT, fmt } from "./dentvideo-app";
import { LOCALES } from "./dentvideo";

function leaves(o: unknown, prefix = ""): [string, unknown][] {
  if (o && typeof o === "object") return Object.entries(o).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k));
  return [[prefix, o]];
}

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");

describe("app dictionary", () => {
  const en = new Map(leaves(APP_TEXT.en));

  it.each(LOCALES)("%s has exactly the English keys, no empty strings, the same placeholders", (l) => {
    // A count label (CountText) may add the forms its language needs ("two": the Arabic dual; "few", "many": Polish, Arabic…).
    const plural = /\.(two|few|many)$/;
    const mine = leaves(APP_TEXT[l]);
    expect(mine.map(([k]) => k).filter((k) => !plural.test(k)).sort()).toEqual([...en.keys()].filter((k) => !plural.test(k)).sort());
    for (const [k, v] of mine) {
      expect(typeof v, k).toBe("string");
      expect((v as string).trim().length, k).toBeGreaterThan(0);
      const base = en.has(k) ? k : k.replace(plural, ".other");
      expect(en.has(base), k).toBe(true);
      // A dual that English does without (Arabic "فيديوهان", two videos) says the number in the word itself.
      if (k.endsWith(".two") && !en.has(k)) continue;
      expect(placeholders(v as string), k).toBe(placeholders(en.get(base) as string));
    }
  });

  it("formats placeholders", () => {
    expect(fmt("week of {date} ({n})", { date: "2026-11-02", n: 3 })).toBe("week of 2026-11-02 (3)");
    expect(fmt("{missing}", {})).toBe("{missing}");
  });
});
