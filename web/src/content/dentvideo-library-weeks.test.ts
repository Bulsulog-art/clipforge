import { describe, expect, it } from "vitest";
import { LOCALES } from "./dentvideo";
import { fmt } from "./dentvideo-app";
import { LIBRARY_WEEKS_TEXT, libraryWeeksText } from "./dentvideo-library-weeks";
import { weekLabelDate } from "@/lib/dentvid/app-ui";

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const en = LIBRARY_WEEKS_TEXT.en;
/** Every string of a language, a count text by form ("approveReady.other"). */
const flat = (t: object): [string, string][] =>
  Object.entries(t).flatMap(([k, v]) => (typeof v === "string" ? [[k, v] as [string, string]] : Object.entries(v as object).map(([f, s]) => [`${k}.${f}`, s as string] as [string, string])));
const enFlat = new Map(flat(en));

describe("library weeks copy in all eight languages", () => {
  for (const lang of LOCALES) {
    it(`${lang}: same keys and placeholders as English, nothing empty, really translated`, () => {
      const mine = LIBRARY_WEEKS_TEXT[lang];
      expect(Object.keys(mine)).toEqual(Object.keys(en));
      for (const [k, v] of flat(mine)) {
        // Polish has "few" forms English does not: they follow English "other".
        const base = enFlat.get(k) ?? enFlat.get(k.replace(/\.(few|many)$/, ".other")) ?? "";
        expect(v.trim(), `${lang}.${k}`).not.toBe("");
        expect(placeholders(v), `${lang}.${k}`).toEqual(placeholders(base));
        if (lang !== "en") expect(v, `${lang}.${k}`).not.toBe(base);
      }
    });
  }

  // No count: a Starter week brings five, a Practice week seven, and the library line is the same for both.
  it("the next-delivery line names the date and no count of videos, in every language", () => {
    const count: Record<string, RegExp> = { en: /five|seven|\d/, de: /fünf|sieben|\d/, es: /cinco|siete|\d/, tr: /beş|yedi|\d/, fr: /cinq|sept|\d/, ja: /\d|本/, ar: /الخمسة|خمسة|السبعة|سبعة/, pl: /pięć|siedem|\d/ };
    const monday: Record<string, RegExp> = { en: /Monday/, de: /Montag/, es: /lunes/, tr: /Pazartesi/, fr: /lundi/, ja: /（月）/, ar: /الاثنين/, pl: /poniedziałek/ };
    for (const lang of LOCALES) {
      const line = LIBRARY_WEEKS_TEXT[lang].nextDelivery;
      expect(line, lang).toContain("{date}");
      expect(line, lang).not.toMatch(count[lang]);
      expect(line, lang).toMatch(monday[lang]);
      // Filled in, it reads as one sentence with the date in the clinic's own form.
      const filled = fmt(line, { date: weekLabelDate("2026-12-07", lang) });
      expect(filled, lang).not.toMatch(/\{\w+\}/);
      expect(filled, lang).toContain(weekLabelDate("2026-12-07", lang));
    }
  });

  it("plain and calm: no dashes as punctuation, no exclamation marks, no promises", () => {
    const banned = [/[—–]/, /[!！]/, /guarant|garanti|保証|ضمان/i, /free|kostenlos|gratis|ücretsiz|gratuit|darmow|無料|مجان/i];
    for (const lang of LOCALES) for (const [k, v] of flat(LIBRARY_WEEKS_TEXT[lang])) for (const b of banned) expect(v, `${lang}.${k}`).not.toMatch(b);
  });

  it("unknown languages fall back to English", () => {
    expect(libraryWeeksText("xx")).toBe(en);
    expect(libraryWeeksText("tr")).toBe(LIBRARY_WEEKS_TEXT.tr);
  });
});
