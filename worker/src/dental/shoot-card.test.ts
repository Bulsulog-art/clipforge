import { describe, expect, it } from "vitest";
import { shootCardBrief, shootCardFromScript, shootCardProblems, shootCardSystem, type ShootCard } from "./shoot-card.js";
import type { AccuracyResult } from "./accuracy.js";

/**
 * The shoot card's checks (KM-140): the card is derived from the approved
 * script; a deterministic net catches anything it says that the script does
 * not, then the accuracy reviewer reads it once.
 */

const card = (points: string[], closing = "Keep the circles small and gentle.", opening = "Scrubbing hard?"): ShootCard => ({
  opening,
  points,
  closing,
  avoid: ["promises"],
  setup: ["Film vertically"],
  minutes: 2,
});

const EN = { language: "en", country: "US" } as const;
const SCRIPT_EN = "Scrubbing hard? Gentle circles with soft bristles clean well. Most people need about 2 minutes, twice a day.";

describe("shoot card: the net", () => {
  it("a card inside the script passes", () => {
    expect(shootCardProblems(card(["Gentle circles with soft bristles clean well.", "About 2 minutes, twice a day."]), SCRIPT_EN, EN)).toEqual([]);
  });

  it("a number the script does not have, in digits or in words", () => {
    expect(shootCardProblems(card(["Brush for 4 minutes.", "Soft bristles."]), SCRIPT_EN, EN).join(" ")).toMatch(/4 is not in the approved script/);
    expect(shootCardProblems(card(["Brush for three minutes.", "Soft bristles."]), SCRIPT_EN, EN).join(" ")).toMatch(/3 is not in the approved script/);
    const tr = { language: "tr", country: "TR" } as const;
    expect(shootCardProblems(card(["Kaynaşma üç ila altı ay sürer.", "Sabırlı olun."], "Plağı takmaya devam edin."), "Kaynaşma 3-6 ay sürer.", tr)).toEqual([]);
    expect(shootCardProblems(card(["Kaynaşma dokuz ay sürer.", "Sabırlı olun."], "Plağı takmaya devam edin."), "Kaynaşma 3-6 ay sürer.", tr).join(" ")).toMatch(/9 is not/);
  });

  it("a medication, ingredient or brand the script does not name; allowed when the script names it", () => {
    expect(shootCardProblems(card(["If it is sore, take ibuprofen.", "Soft bristles."]), SCRIPT_EN, EN).join(" ")).toMatch(/"ibuprofen" \(a medicine\) is not in the approved script/);
    expect(shootCardProblems(card(["A chlorhexidine rinse helps.", "Soft bristles."]), SCRIPT_EN, EN).join(" ")).toMatch(/chlorhexidine/);
    expect(shootCardProblems(card(["Sensodyne works well.", "Soft bristles."]), SCRIPT_EN, EN).join(" ")).toMatch(/Sensodyne/);
    expect(shootCardProblems(card(["Use the rinse with chlorhexidine as we told you.", "Soft bristles."]), `${SCRIPT_EN} Use the chlorhexidine rinse as told.`, EN)).toEqual([]);
  });

  it("a hard compliance rule (a guarantee)", () => {
    expect(shootCardProblems(card(["Results are guaranteed.", "Soft bristles."]), SCRIPT_EN, EN).length).toBeGreaterThan(0);
  });

  it("Türkiye: a closing that steers to the clinic is sent back", () => {
    const tr = { language: "tr", country: "TR" } as const;
    const s = "Plağı günde uzun süre takın. Sadece suyla takın.";
    expect(shootCardProblems(card(["Plağı uzun süre takın.", "Sadece su için."], "Hemen randevu alın."), s, tr).join(" ")).toMatch(/RG 33075/);
  });
});

const TR = { language: "tr", country: "TR" } as const;
const trCard = (points: string[]) => card(points, "Yumuşak fırça kullanın.", "Hassas dişler?");
const SCRIPT_TR = "Hassas dişler soğukta sızlayabilir. Yumuşak bir fırça ve nazik hareketler yardımcı olur. İki hafta içinde geçmezse diş hekiminize danışın.";
const SCRIPT_SENS = "Sensitive teeth can twinge with cold. Use a soft brush and gentle strokes. If it lasts more than 2 weeks, see your dentist.";
const enCard = (points: string[]) => card(points, "Use a soft brush.", "Sensitive teeth?");

describe("shoot card: the review's probes (each one a regression test)", () => {
  const joined = (c: ShootCard, script: string, p: { language: string; country: string }) => shootCardProblems(c, script, p as Parameters<typeof shootCardProblems>[2]).join(" | ");

  it("a generic painkiller, in Turkish and English", () => {
    expect(joined(trCard(["Ağrı olursa ağrı kesici alabilirsiniz.", "Yumuşak fırça."]), SCRIPT_TR, TR)).toMatch(/"ağrı kesici" \(a medicine\)/);
    expect(joined(enCard(["Take a painkiller if it hurts.", "Soft brush."]), SCRIPT_SENS, EN)).toMatch(/"painkiller" \(a medicine\)/);
    for (const [w, l] of [["Schmerzmittel", "de"], ["analgésico", "es"], ["antidolorifico", "it"], ["مسكن", "ar"], ["鎮痛剤", "ja"]] as const)
      expect(joined(card([`${w}.`, "x."]), "Sanft putzen.", { language: l, country: "DE" }), w).toMatch(/a medicine/);
  });

  it("an ingredient or a product: fluoride mouthwash, potassium nitrate", () => {
    const r = joined(trCard(["Florürlü gargara kullanın.", "Yumuşak fırça."]), SCRIPT_TR, TR);
    expect(r).toMatch(/"Florürlü" \(an ingredient\)/);
    expect(r).toMatch(/"gargara" \(a product\)/);
    expect(joined(trCard(["Potasyum nitrat içeren macun.", "Yumuşak fırça."]), SCRIPT_TR, TR)).toMatch(/potasyum nitrat/i);
    expect(joined(enCard(["A potassium nitrate toothpaste.", "Soft brush."]), SCRIPT_SENS, EN)).toMatch(/ingredient/);
  });

  it("a diagnosis and a treatment the script never made", () => {
    const r = joined(trCard(["Hassasiyet diş çürüğünün işaretidir, dolgu gerekir.", "Yumuşak fırça."]), SCRIPT_TR, TR);
    expect(r).toMatch(/"dolgu" \(a treatment\)/);
    expect(r).toMatch(/"çürüğünün" \(a diagnosis\)/);
    // The script says it: the card may too.
    expect(shootCardProblems(trCard(["Bazen dolgu gerekir.", "Yumuşak fırça."]), `${SCRIPT_TR} Bazen dolgu gerekir.`, TR)).toEqual([]);
  });

  it("Turkish certainty: kesin geçer, hiç ağrımaz, garantili, %100", () => {
    const r = joined(trCard(["Birkaç günde kesin geçer, hiç ağrımaz.", "Yumuşak fırça."]), SCRIPT_TR, TR);
    expect(r).toMatch(/"kesin geç"/);
    expect(r).toMatch(/"hiç ağrımaz"/);
    expect(joined(trCard(["Sonuç garantili.", "Yumuşak fırça."]), SCRIPT_TR, TR)).toMatch(/garanti/);
    expect(joined(trCard(["%100 etkili.", "Yumuşak fırça."]), SCRIPT_TR, TR)).toMatch(/certain outcome/);
  });

  it("the same number with another amount or unit: 1 hafta, dos semanas, 2 hours", () => {
    expect(joined(trCard(["1 hafta içinde geçmezse hekiminize gidin.", "Yumuşak fırça."]), SCRIPT_TR, TR)).toMatch(/"1 week" is not what the approved script says|the number 1 is not in the approved script/);
    const es = { language: "es", country: "ES" } as const;
    expect(joined(card(["Si dura dos semanas, consulte.", "Cepillo suave."], "Use un cepillo suave.", "¿Dientes sensibles?"), "¿Dientes sensibles? Use un cepillo suave. Si dura tres semanas, consulte a su dentista.", es)).toMatch(/number 2 is not/);
    expect(joined(enCard(["If it lasts 2 hours, see your dentist.", "Soft brush."]), SCRIPT_SENS, EN)).toMatch(/"2 hours" is not what the approved script says/);
  });

  it("re-review: articles and everyday words are not numbers the script lacks", () => {
    const cases: [string, string, string][] = [
      ["en", "A soft brush is gentler on gums.", "Soft bristles are gentler on gums."],
      ["de", "Eine weiche Bürste ist sanfter.", "Weiche Borsten sind sanfter."],
      ["es", "Un cepillo suave es más suave.", "Las cerdas suaves cuidan las encías."],
      ["tr", "Bir yumuşak fırça diş etini korur.", "Yumuşak kıllar diş etini korur."],
      ["tr", "Diş eti altı temizlenir.", "Diş eti çizgisi nazikçe temizlenir."],
      ["it", "Se sei sensibile, spazzola piano.", "Spazzola piano le gengive."],
      ["fr", "Avec un appareil neuf, brossez doucement.", "Brossez doucement les gencives."],
      ["it", "Sciacqua prima di dormire.", "Sciacqua la sera."],
    ];
    for (const [l, line, script] of cases) {
      const r = shootCardProblems(card([line, line]), script, { language: l, country: "DE" } as Parameters<typeof shootCardProblems>[2]);
      expect(r.filter((x) => /number|amount/.test(x)), `${l}: ${line}`).toEqual([]);
    }
  });

  it("re-review: an age, a unit two words on, a compound", () => {
    expect(joined(trCard(["İlk muayene 1 yaşında olsun.", "Yumuşak fırça."]), "İlk muayene 6 aylıkken olsun.", TR)).toMatch(/not (?:in|what) the approved script/);
    expect(joined(enCard(["Plan the first visit by age 1.", "Soft brush."]), "Plan the first visit at 6 months.", EN)).toMatch(/not (?:in|what) the approved script/);
    expect(joined(enCard(["Wait 2 full days.", "Soft brush."]), SCRIPT_SENS, EN)).toMatch(/"2 days" is not what/);
    expect(joined(trCard(["2 tam gün bekleyin.", "Yumuşak fırça."]), "2 hafta bekleyin.", TR)).toMatch(/"2 days" is not what/);
    const it_ = { language: "it", country: "IT" } as const;
    expect(joined(card(["Aspetta ventiquattro ore.", "Spazzola piano."], "Spazzola piano.", "Denti sensibili?"), "Denti sensibili? Aspetta due ore. Spazzola piano.", it_)).toMatch(/24 is not in the approved script/);
  });

  it("a faithful card passes, in words or digits", () => {
    expect(shootCardProblems(enCard(["If it lasts more than 2 weeks, see your dentist.", "Use a soft brush."]), SCRIPT_SENS, EN)).toEqual([]);
    expect(shootCardProblems(trCard(["İki hafta içinde geçmezse hekiminize danışın.", "Yumuşak bir fırça."]), SCRIPT_TR, TR)).toEqual([]);
  });
});

describe("shoot card: the accuracy review after the net", () => {
  const good = enCard(["If it lasts more than 2 weeks, see your dentist.", "Use a soft brush."]);
  const bad = enCard(["Take a painkiller.", "Soft brush."]);
  const profile = { language: "en", country: "US", tone: "warm", address: "informal" } as never;
  const topic = { title: "Sensitivity", hook: "Sensitive teeth?" } as never;
  const verdict = (v: AccuracyResult["verdict"], quote = "x"): AccuracyResult => ({ verdict: v, issues: v === "pass" ? [] : [{ quote, problem: "wrong", fix: "fix it" }] }) as never;
  /** A fake small-model client that returns the cards in order. */
  const client = (cards: ShootCard[]) => {
    const briefs: string[] = [];
    const c = { chat: { completions: { create: async (req: { messages: { role: string; content: string }[] }) => {
      briefs.push(req.messages.at(-1)!.content);
      const next = cards.shift();
      if (!next) throw new Error("no more cards");
      return { choices: [{ message: { content: JSON.stringify(next) } }], usage: { prompt_tokens: 1, completion_tokens: 1 } };
    } } } };
    return { c: c as never, briefs };
  };

  it("pass: the card is kept, after one review", async () => {
    const { c } = client([good]);
    let reviews = 0;
    const out = await shootCardFromScript(c, profile, topic, SCRIPT_SENS, undefined, async () => (reviews++, verdict("pass")));
    expect(out?.points[0]).toBe(good.points[0]);
    expect(reviews).toBe(1);
  });

  it("the net fails first: the reviewer is not asked about a card the net sent back", async () => {
    const { c, briefs } = client([bad, good]);
    const seen: ShootCard[] = [];
    const out = await shootCardFromScript(c, profile, topic, SCRIPT_SENS, undefined, async (k) => (seen.push(k), verdict("pass")));
    expect(out).toBeDefined();
    expect(seen).toHaveLength(1);
    expect(seen[0].points[0]).toBe(good.points[0]);
    expect(briefs[1]).toMatch(/painkiller/);
  });

  it("revise: the reviewer's fix goes into the one retry; a second revise leaves the card out", async () => {
    const a = client([good, good]);
    const v = [verdict("revise", "see your dentist"), verdict("pass")];
    expect(await shootCardFromScript(a.c, profile, topic, SCRIPT_SENS, undefined, async () => v.shift()!)).toBeDefined();
    expect(a.briefs[1]).toContain('"see your dentist": wrong → fix it');
    const b = client([good, good]);
    expect(await shootCardFromScript(b.c, profile, topic, SCRIPT_SENS, undefined, async () => verdict("revise"))).toBeUndefined();
  });

  it("block or a reviewer error: the card is left out, the video is not affected", async () => {
    expect(await shootCardFromScript(client([good, good]).c, profile, topic, SCRIPT_SENS, undefined, async () => verdict("block"))).toBeUndefined();
    const logs: string[] = [];
    const out = await shootCardFromScript(client([good]).c, profile, topic, SCRIPT_SENS, (m) => logs.push(m), async () => { throw new Error("down"); });
    expect(out).toBeUndefined();
    expect(logs).toContain("shoot card accuracy failed");
  });

  it("the prompt no longer tells the model the card is not checked", () => {
    expect(shootCardSystem("US")).not.toMatch(/not checked again/);
  });
});

describe("shoot card: prompts", () => {
  it("the system prompt names no clinic and is the same for every clinic of a market", () => {
    expect(shootCardSystem("US")).toBe(shootCardSystem("us"));
    expect(shootCardSystem("US").startsWith("You turn an approved video script into a filming card")).toBe(true);
    expect(shootCardSystem("TR")).toMatch(/RG 33075/);
    expect(shootCardSystem("US")).not.toMatch(/RG 33075/);
  });

  it("the brief carries the approved script and the previous findings", () => {
    const b = shootCardBrief({ language: "en", tone: "warm", address: "informal" } as const, { title: "Brushing", hook: "Scrubbing hard?" }, SCRIPT_EN, ["the number 4 is not in the approved script"]);
    expect(b).toContain(SCRIPT_EN);
    expect(b).toContain("sent back: the number 4");
  });
});
