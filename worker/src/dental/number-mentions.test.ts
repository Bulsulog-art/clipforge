import { describe, expect, it } from "vitest";
import { asciiDigits, kanjiValue, numberMentions } from "./number-mentions.js";

/** The shoot card's number check (KM-140) counts every number a card states, in all ten languages. */
const ns = (t: string, l: string) => numberMentions(t, l).map((m) => (m.unit ? `${m.n} ${m.unit}` : String(m.n)));

describe("numberMentions", () => {
  it("counts one: 1, bir, a, ein, one", () => {
    expect(ns("1 hafta", "tr")).toEqual(["1 week"]);
    expect(ns("bir hafta", "tr")).toEqual(["1 week"]);
    expect(ns("a week", "en")).toEqual(["1 week"]);
    expect(ns("one week", "en")).toEqual(["1 week"]);
    expect(ns("eine Woche", "de")).toEqual(["1 week"]);
  });

  it("halves and ordinals: yarım, half, üçüncü, üçte", () => {
    expect(ns("yarım saat", "tr")).toEqual(["0.5 hour"]);
    expect(ns("half an hour", "en")[0]).toBe("0.5 hour");
    expect(ns("half an hour", "en")).toHaveLength(1);
    expect(ns("üçüncü gün", "tr")).toEqual(["3 day"]);
    expect(ns("üçte bir", "tr")).toEqual(["3", "1"]);
    expect(ns("üç buçuk ay", "tr")).toEqual(["3.5 month"]);
  });

  it("number words in every supported language", () => {
    expect(ns("iki hafta", "tr")).toEqual(["2 week"]);
    expect(ns("two weeks", "en")).toEqual(["2 week"]);
    expect(ns("zwei Wochen", "de")).toEqual(["2 week"]);
    expect(ns("dos semanas", "es")).toEqual(["2 week"]);
    expect(ns("tres semanas", "es")).toEqual(["3 week"]);
    expect(ns("deux semaines", "fr")).toEqual(["2 week"]);
    expect(ns("due settimane", "it")).toEqual(["2 week"]);
    expect(ns("duas semanas", "pt")).toEqual(["2 week"]);
    expect(ns("dwa tygodnie", "pl")).toEqual(["2 week"]);
    expect(ns("أسبوعين", "ar")).toEqual(["2 week"]);
    expect(ns("二週間", "ja")).toEqual(["2 week"]);
  });

  it("Arabic-Indic, full-width and kanji digits", () => {
    expect(asciiDigits("٣ ۴ ３")).toBe("3 4 3");
    expect(ns("٣ أسابيع", "ar")).toEqual(["3 week"]);
    expect(ns("３週間", "ja")).toEqual(["3 week"]);
    expect(kanjiValue("二十五")).toBe(25);
    expect(kanjiValue("十")).toBe(10);
    expect(ns("三週間と二十五日", "ja")).toEqual(["3 week", "25 day"]);
    expect(ns("一緒に磨きましょう", "ja")).toEqual([]);
  });

  it("number with its unit, also across a range", () => {
    expect(ns("2 hours", "en")).toEqual(["2 hour"]);
    expect(ns("2 weeks", "en")).toEqual(["2 week"]);
    expect(ns("3-6 ay", "tr")).toEqual(["3 month", "6 month"]);
    expect(ns("üç ila altı ay", "tr")).toEqual(["3 month", "6 month"]);
    expect(ns("%100 ve yüzde 20", "tr")).toEqual(["100 percent", "20 percent"]);
    expect(ns("twice a day", "en")[0]).toBe("2 times");
  });

  it("Turkish yüz is 100 only in a number context", () => {
    expect(ns("Yüzünüzü yıkayın", "tr")).toEqual([]);
    expect(ns("yüz yüze konuşalım", "tr")).toEqual([]);
    expect(ns("yüz elli kişi", "tr")).toEqual(["150"]);
    expect(ns("iki yüz", "tr")).toEqual(["200"]);
    expect(ns("yüz 20", "tr")).toEqual(["100", "20"]);
  });
});

describe("numberMentions: articles and everyday words (re-review)", () => {
  it.each([
    ["en", "A soft brush is gentler on gums."],
    ["de", "Eine weiche Bürste ist sanfter zum Zahnfleisch."],
    ["es", "Un cepillo suave cuida las encías."],
    ["tr", "Bir yumuşak fırça diş etini korur."],
    ["tr", "Diş eti altı temizlenir."],
    ["it", "Se sei sensibile, spazzola piano."],
    ["fr", "Avec un appareil neuf, brossez doucement."],
    ["it", "Sciacqua prima di dormire."],
    ["pl", "Drugi sposób to nić."],
  ])("%s: %s states no number", (l, t) => {
    expect(numberMentions(t, l)).toEqual([]);
  });

  it("they still count with a unit or next to a number", () => {
    expect(ns("a week", "en")).toEqual(["1 week"]);
    expect(ns("altı ay", "tr")).toEqual(["6 month"]);
    expect(ns("sei mesi", "it")).toEqual(["6 month"]);
    expect(ns("üçte bir", "tr")).toEqual(["3", "1"]);
    expect(ns("a few days", "en")).toEqual([]);
  });
});

describe("numberMentions: age, lookahead and compounds (re-review)", () => {
  it("age is a unit, after or before the number", () => {
    expect(ns("İlk muayene 1 yaşında", "tr")).toEqual(["1 age"]);
    expect(ns("first visit by age 1", "en")).toEqual(["1 age"]);
    expect(ns("mit 3 Jahren", "de")).toEqual(["3 year"]);
  });

  it("the unit one or two words on", () => {
    expect(ns("2 full days", "en")).toEqual(["2 day"]);
    expect(ns("2 tam gün", "tr")).toEqual(["2 day"]);
  });

  it("compound number words", () => {
    expect(ns("veinticuatro horas", "es")).toEqual(["24 hour"]);
    expect(ns("treinta y dos dientes", "es")).toEqual(["32"]);
    expect(ns("sesenta", "es")).toEqual(["60"]);
    expect(ns("vingt-quatre heures", "fr")).toEqual(["24 hour"]);
    expect(ns("quatre-vingt-dix", "fr")).toEqual(["90"]);
    expect(ns("ventiquattro ore", "it")).toEqual(["24 hour"]);
    expect(ns("quarantotto ore", "it")).toEqual(["48 hour"]);
    expect(ns("vinte e dois dias", "pt")).toEqual(["22 day"]);
    expect(ns("czterdzieści dni", "pl")).toEqual(["40 day"]);
    expect(ns("dwadzieścia cztery godziny", "pl")).toEqual(["24 hour"]);
    expect(ns("vierundzwanzig Stunden", "de")).toEqual(["24 hour"]);
    expect(ns("achtzehn Monate", "de")).toEqual(["18 month"]);
    expect(ns("sechzig", "de")).toEqual(["60"]);
    expect(ns("iki-üç gün", "tr")).toEqual(["2 day", "3 day"]);
    expect(ns("the second day", "en")).toEqual(["2 day"]);
    expect(ns("wait a second", "en")).toEqual(["1 second"]);
  });

  it("Spanish 'once' is eleven, not 'one time'", () => {
    expect(ns("once meses", "es")).toEqual(["11 month"]);
  });
});
