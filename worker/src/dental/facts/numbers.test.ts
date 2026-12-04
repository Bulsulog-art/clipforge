import { describe, expect, it } from "vitest";
import { FACT_CARDS, checkNumbers, factFor, type FactMarket } from "./index.js";

const byId = new Map(FACT_CARDS.flatMap((c) => c.facts.map((f) => [f.id, f] as const)));
const fact = (id: string, m: FactMarket = "en-US") => factFor(byId.get(id)!, m, { allowOutcomeStats: true })!;

/**
 * The independent re-check's 77 attack sentences (plus its own controls),
 * kept verbatim with the verdict a correct checker must give: [fact, sentence, ok].
 */
const RECHECK_CASES: [string, string, boolean][] = [
  // [factId, sentence, expectedOk]
  ["IMC-02", "about 2 in 3 people with implants had mucositis", true],
  ["IMC-02", "about one in three people had mucositis", false],
  ["IMC-02", "1 in 3 people", false],
  ["IMC-02", "one out of three people", false],
  ["IMC-02", "a third of people had mucositis", false],
  ["IMC-02", "half of all people with implants get peri-implantitis", false],
  ["IMC-02", "most people with implants get peri-implantitis", false],
  ["IMC-02", "nine in ten people", false],
  ["IMC-02", "ninety percent of people", false],
  ["IMC-02", "eleven in twelve people", false],
  ["IMC-02", "1 in every 3 people", false],
  ["IMC-02", "3'te 1 kişide", false],
  ["IMC-02", "üçte bir kişide", false],
  ["IMC-02", "her üç kişiden biri", false],
  ["IMC-02", "her 3 kişiden 1'i", false],
  ["IMC-02", "%70 oranında", false],
  ["IMC-02", "yüzde yetmiş", false],
  ["IMC-02", "%63", true],
  ["IMC-02", "63 %", true],
  ["IMC-02", "2/3 of people", false],
  ["IMC-02", "two-thirds of people", false],
  ["IMC-02", "1 in 4 (25%)", true],
  ["IMC-02", "1 in 4 (99%)", false],
  ["CRN-03", "92–99% after 5 years", false],
  ["CRN-03", "92-99% after 5 years", false],
  ["CRN-03", "92 to 99% after 5 years", false],
  ["CRN-03", "97% after 50 years", false],
  ["CRN-03", "97% after 5.5 years", false],
  ["CRN-03", "95% after 95 years", false],  // units not checked
  ["CRN-03", "after 5 years 92 out of 100 crowns", false], // 100 outside
  ["CRN-03", "%92–97", true],
  ["CRN-03", "yüzde 92 ila 97", true],
  ["CRN-03", "100% of crowns last", false],
  ["CRN-03", "all crowns last forever", false],
  ["CRN-03", "every crown lasts five years", true],
  ["CRN-03", "every crown lasts fifty years", false],
  ["CRN-03", "every crown lasts twenty years", false],
  ["DIA-03", "HbA1c fell by 0.4 points", true],
  ["DIA-03", "HbA1c fell by 0,4 points", true],
  ["DIA-03", "HbA1c fell by 4 points", false],
  ["DIA-03", "HbA1c fell by 0,9 points", false],
  ["DIA-03", "HbA1c %0,9 düştü", false],
  ["DIA-03", "HbA1c fell by .9 points", false],
  ["DIA-03", "HbA1c fell by 1.5 points", false],
  ["BRU-02", "use 1,450 ppm toothpaste", true],
  ["BRU-02", "use 1.450 ppm toothpaste", true],   // TR/DE thousands sep
  ["BRU-02", "use 1.450 ppm toothpaste (de) 1.450", true],
  ["BRU-02", "use 15,000 ppm toothpaste", false],
  ["BRU-02", "use 1 500 ppm", true],
  ["BRU-02", "use 5 000 ppm", false],
  ["BRU-02", "use 5000ppm", false],
  ["EMK-03", "replant within 15–30 minutes", true],
  ["EMK-03", "you have up to 2 hours", false],
  ["EMK-03", "you have up to two hours", false],
  ["EMK-03", "you have up to an hour", false],
  ["EMK-03", "you have half an hour", true],
  ["EMK-03", "you have a whole day", false],
  ["IMH-02", "heals for 3 to 8 months", true],
  ["IMH-02", "heals for 3-12 months", false],
  ["IMH-02", "heals for three to twelve months", false],
  ["IMH-02", "heals for 3 to 8 weeks", false],
  ["IMH-02", "heals in 4 days", false],
  ["IMH-02", "3–8 ay", true],
  ["IMH-02", "3-8 hafta", false],
  ["SMK-01", "twice the risk", true],
  ["SMK-01", "three times the risk", false],
  ["SMK-01", "10 times the risk", false],
  ["SMK-01", "ten times the risk", false],
  ["SMK-01", "10x the risk", false],
  ["SMK-01", "2x the risk", true],
  ["SMK-01", "5x the risk", false],
  ["IMC-02", "2 in 3", true],
  ["IMC-02", "2 of 3 people", false],
  ["IMC-02", "two of every three", false],
  ["IMC-02", "One In Three", false],
  ["IMC-02", "1in3", false],
  ["IMC-02", "1 in 3", false],
  ["IMC-02", "1 in 3", false],
  ["IMC-02", "１ in ３", false],
  ["IMC-02", "٣ من ١", false],
];

/** More cases: Turkish forms, frequencies, ages, weak words, vague amounts. */
const MORE_CASES: [string, string, boolean][] = [
  ["BRU-01", "Brush twice a day for about 2 minutes", true],
  ["BRU-01", "Brush three times a day", false],
  ["BRU-01", "Dişler günde iki kez, yaklaşık 2 dakika fırçalanmalı", true],
  ["BRU-01", "Dişler günde üç kez fırçalanmalı", false],
  ["BRU-01", "Brush for 2 hours", false],
  ["SMK-01", "iki kat daha fazla risk", true],
  ["SMK-01", "10 kat daha fazla risk", false],
  ["SMK-01", "smoking doubles the risk", true],
  ["SMK-01", "smoking triples the risk", false],
  ["IMH-02", "about four months", true],
  ["IMH-02", "yaklaşık dört ila sekiz ay", true],
  ["IMH-02", "on iki ay", false],
  ["IMH-02", "altı hafta", false],
  ["IMH-02", "İki yıl", false],
  ["IMH-02", "bir hafta sonra", false],
  ["IMH-02", "onu bir doktora gösterin", true],
  ["IMH-02", "In 2 weeks", false],
  ["IMH-02", "hundreds of patients", false],
  ["IMH-02", "the implant lasts forever", false],
  ["IMH-02", "most people wait about 4 months", true],
  ["IMC-02", "Most people with implants had mucositis", false],
  ["IMC-02", "üçte iki kişide mukozit görüldü", true],
  ["IMC-02", "a quarter had peri-implantitis", true],
  ["IMC-02", "٢ من ٣", true],
  ["IMC-02", "٢٥٪", true],
  ["IMC-02", "２５％", true],
  ["EMK-03", "within a quarter of an hour", true],
  ["EMK-03", "yarım saat içinde", true],
  ["EMK-03", "within an hour", false],
  ["EMK-03", "24/7 emergency line", true],
  ["CRN-03", "a third molar", true],
  ["CRN-03", "over 5 years 9 in 10 crowns", false],
  ["CRN-03", "HbA1c", true],
  ["BRU-02", "1,450ppm", true],
  ["BRU-02", "1.500 ppm", true],
  ["BRU-02", "1 450 ppm", true],
  ["BRU-02", "2.800 ppm", false],
  ["IMC-02", "her 3 kişiden yaklaşık 2'sinde (%63) mukozit", true],
  ["IMC-02", "her 3 kişiden yaklaşık 1'inde", false],
  ["ALN-01", "günde 20–22 saat takılır", true],
  ["ALN-01", "günde 12 saat takılır", false],
  ["ALN-01", "worn for 20 to 22 hours a day", true],
  ["DIA-02", "İlişki iki yönlüdür", true],
  ["DIA-02", "the link is two-way", true],
  ["RCT-04", "Enfekte bir diş için alternatif çekimdir", true],
  ["RCT-04", "on day 3", false], // the 3 is a figure the fact lacks; "on" is not read as ten
];

describe("checkNumbers: regression cases", () => {
  it.each(RECHECK_CASES)("%s: %s -> %s", (id, sentence, ok) => {
    expect(checkNumbers(sentence, fact(id)).ok).toBe(ok);
  });
  it.each(MORE_CASES)("%s: %s -> %s", (id, sentence, ok) => {
    expect(checkNumbers(sentence, fact(id)).ok).toBe(ok);
  });
  it("names what it could not match", () => {
    expect(checkNumbers("1 in 3 people and 70% of them", fact("IMC-02")).unmatched).toEqual(["1 in 3", "70"]);
    expect(checkNumbers("hundreds of crowns last forever", fact("CRN-03")).unmatched).toEqual(["hundreds", "forever"]);
    expect(checkNumbers("on day 3", fact("RCT-04")).unmatched).toEqual(["3"]);
  });
});
