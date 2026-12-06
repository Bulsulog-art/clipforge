import { describe, expect, it } from "vitest";
import { factsOutsideScript, shootCardBrief, shootCardDrift, shootCardFromScript, shootCardProblems, shootCardSystem, type ShootCard } from "./shoot-card.js";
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

  /** A "revise" whose requested fix is this text. */
  const revise = (fix: string, quote = "x"): AccuracyResult => ({ verdict: "revise", issues: [{ quote, problem: "wrong", fix }] }) as never;
  type Log = { msg: string; extra?: Record<string, unknown> };
  const logger = () => {
    const logs: Log[] = [];
    return { logs, log: (msg: string, extra?: Record<string, unknown>) => void logs.push({ msg, extra }) };
  };

  describe("KM-141: a fix that needs facts the script lacks is not retried", () => {
    const SCRIPT_ALIGN = "Aligners smell off by the evening? Once a day, brush them gently without toothpaste, rinse them, and brush your teeth before they go back in. Use cool water.";
    const align = card(["Once a day, brush your aligners gently, without toothpaste.", "Rinse them in cool water."], "Use cool water.", "Aligners smell off by the evening?");
    const SCRIPT_IMPLANT = "İmplanttan sonra şişlik ilk günlerde biraz artar. Ağzınızı yoğun çalkalamayın ve tükürmeyin. Şişlik bir haftayı geçerse kendi diş hekiminize danışın.";
    const implant = card(["Şişlik ilk günlerde biraz artar.", "Ağzınızı yoğun çalkalamayın ve tükürmeyin."], "Şişlik bir haftayı geçerse kendi diş hekiminize danışın.", "İmplanttan sonra şişlik?");
    const trProfile = { language: "tr", country: "TR", tone: "warm", address: "formal" } as never;

    it("en-aligner-care (E1): 'twice a day' is not in the script, so no second card is paid for", async () => {
      const { c, briefs } = client([align, align]);
      const { logs, log } = logger();
      let reviews = 0;
      const out = await shootCardFromScript(c, profile, topic, SCRIPT_ALIGN, log, async () => (reviews++, revise("Twice a day, when you brush your teeth, brush your aligners gently with a soft toothbrush and cool or lukewarm water.")));
      expect(out).toBeUndefined();
      expect(briefs).toHaveLength(1);
      expect(reviews).toBe(1);
      const skipped = logs.find((l) => l.msg === "shoot card retry skipped");
      expect(skipped?.extra?.needs).toEqual(["2 times"]);
    });

    it("tr-implant-aftercare (E1): '2-3. gün' and '24 saat' are not in the script", async () => {
      for (const fix of ["Şişlik genellikle 2-3. güne kadar artar, sonra azalır.", "İlk 24 saat ağzınızı güçlü çalkalamayın, tükürmeyin ve pipetle içecek içmeyin."]) {
        const { c, briefs } = client([implant, implant]);
        const { logs, log } = logger();
        expect(await shootCardFromScript(c, trProfile, topic, SCRIPT_IMPLANT, log, async () => revise(fix)), fix).toBeUndefined();
        expect(briefs, fix).toHaveLength(1);
        expect(logs.map((l) => l.msg), fix).toContain("shoot card retry skipped");
      }
    });

    it("a medicine or a product the script does not name is not retried either", async () => {
      const { c, briefs } = client([good, good]);
      expect(await shootCardFromScript(c, profile, topic, SCRIPT_SENS, undefined, async () => revise("Tell them to take ibuprofen and use a fluoride mouthwash."))).toBeUndefined();
      expect(briefs).toHaveLength(1);
    });

    it("one fix of several needs a new fact: the whole retry is skipped", async () => {
      const { c, briefs } = client([good, good]);
      const v: AccuracyResult = { verdict: "revise", issues: [{ quote: "a", problem: "p", fix: "Keep the hedge." }, { quote: "b", problem: "p", fix: "Say it passes within 3 days." }] } as never;
      expect(await shootCardFromScript(c, profile, topic, SCRIPT_SENS, undefined, async () => v)).toBeUndefined();
      expect(briefs).toHaveLength(1);
    });

    it("a fix the script can answer is retried, with the script-only instruction, and can pass", async () => {
      const { c, briefs } = client([good, good]);
      const { logs, log } = logger();
      const v = [revise("Say 'more than 2 weeks', as the script does, and keep 'see your dentist'."), verdict("pass")];
      const out = await shootCardFromScript(c, profile, topic, SCRIPT_SENS, log, async () => v.shift()!);
      expect(out).toBeDefined();
      expect(briefs).toHaveLength(2);
      expect(briefs[1]).toMatch(/only what the approved script says/);
      expect(logs.map((l) => l.msg)).not.toContain("shoot card retry skipped");
    });

    it("factsOutsideScript: amounts, numbers and named terms; nothing for a fix inside the script", () => {
      expect(factsOutsideScript("Twice a day, brush them.", SCRIPT_ALIGN, "en")).toEqual(["2 times"]);
      expect(factsOutsideScript("İlk 24 saat çalkalamayın.", SCRIPT_IMPLANT, "tr")).toEqual(["24 hours"]);
      expect(factsOutsideScript("Take ibuprofen.", SCRIPT_SENS, "en")).toEqual(["ibuprofen"]);
      expect(factsOutsideScript("Once a day is right; say 'gently'.", SCRIPT_ALIGN, "en")).toEqual([]);
      expect(factsOutsideScript("See your dentist after 2 weeks.", SCRIPT_SENS, "en")).toEqual([]);
    });
  });

  describe("KM-142: a revised card that drifts from the script is left out", () => {
    const de = { language: "de", country: "DE", tone: "warm", address: "formal" } as never;
    const SCRIPT_DE =
      "Macht Bleaching den Zahnschmelz dünner? Üblicherweise nicht: Bleichgel färbt den Schmelz auf, es trägt ihn nicht ab. Das Gel dringt in den Schmelz ein und hellt Farbstoffe auf. " +
      "Wirklich verlieren Sie Schmelz eher durch Säure und Abrieb, etwa durch Softdrinks. Danach sind kurz empfindliche Zähne normal. Zwei Tage lang meiden Sie bitte Kaffee, Tee und Rotwein. " +
      "Bleibt die Empfindlichkeit länger, sprechen Sie uns bei der nächsten Kontrolle darauf an.";
    const points = ["Das Gel dringt in den Schmelz ein und hellt dort Farbstoffe auf.", "Danach sind kurz empfindliche Zähne normal."];
    const opening = "Macht Bleaching den Zahnschmelz dünner?";
    const first = card(points, "Bleibt die Empfindlichkeit länger, sprechen Sie uns darauf an.", opening);
    /** The closing E1 delivered: pain, urgency and a call to the clinic the video never says. */
    const drifted = card(points, "Bleibt die Empfindlichkeit länger bestehen oder haben Sie nachklingende Schmerzen, melden Sie sich bitte zeitnah bei uns.", opening);
    const faithful = card(points, "Bleibt die Empfindlichkeit länger, sprechen Sie uns bei der nächsten Kontrolle darauf an.", opening);
    const fix = "Den Schluss klarer fassen: wann man sich melden soll.";

    it("de-bleaching-schmelz (E1): the drifted closing is rejected before the second review is paid for", async () => {
      const { c, briefs } = client([first, drifted]);
      const { logs, log } = logger();
      let reviews = 0;
      const out = await shootCardFromScript(c, de, topic, SCRIPT_DE, log, async () => (reviews++, reviews === 1 ? revise(fix) : verdict("pass")));
      expect(out).toBeUndefined();
      expect(briefs).toHaveLength(2);
      expect(reviews).toBe(1);
      const drift = logs.find((l) => l.msg === "shoot card drift");
      expect(JSON.stringify(drift?.extra?.lines)).toMatch(/nachklingende Schmerzen/);
    });

    it("a revised closing that stays inside the script is reviewed and delivered", async () => {
      const { c } = client([first, faithful]);
      const { logs, log } = logger();
      let reviews = 0;
      const out = await shootCardFromScript(c, de, topic, SCRIPT_DE, log, async () => (reviews++, reviews === 1 ? revise(fix) : verdict("pass")));
      expect(out?.closing).toBe(faithful.closing);
      expect(reviews).toBe(2);
      expect(logs.map((l) => l.msg)).not.toContain("shoot card drift");
    });

    it("shootCardDrift: only lines the revise changed are measured; a drifted point counts like a closing", () => {
      expect(shootCardDrift(drifted, first, SCRIPT_DE, "de")).toEqual([drifted.closing]);
      expect(shootCardDrift(faithful, first, SCRIPT_DE, "de")).toEqual([]);
      // The same line, unchanged from the first card, is not this check's business.
      expect(shootCardDrift(drifted, drifted, SCRIPT_DE, "de")).toEqual([]);
      const point = "Bei pochenden Beschwerden nachts sollten Sie sofort unsere Notfallsprechstunde aufsuchen.";
      expect(shootCardDrift(card([points[0], point], first.closing, opening), first, SCRIPT_DE, "de")).toEqual([point]);
    });

    it("shootCardDrift: a paraphrase that keeps the script's words passes; English and Turkish", () => {
      const en = enCard(["If the twinge lasts more than 2 weeks, see your dentist.", "Use a soft brush."]);
      expect(shootCardDrift(enCard(["Should it last more than 2 weeks, your dentist should see it.", "Use a soft brush."]), en, SCRIPT_SENS, "en")).toEqual([]);
      const bad = "Persistent throbbing pain means infection, so call our emergency line immediately tonight.";
      expect(shootCardDrift(enCard([bad, "Use a soft brush."]), en, SCRIPT_SENS, "en")).toEqual([bad]);
      const tr0 = trCard(["Hassas dişler soğukta sızlayabilir.", "Yumuşak bir fırça yardımcı olur."]);
      expect(shootCardDrift(trCard(["Hassas dişleriniz soğukta sızlayabilir.", "Nazik hareketler ve yumuşak bir fırça yardımcı olur."]), tr0, SCRIPT_TR, "tr")).toEqual([]);
      const trBad = "Geceleri zonklayan şiddetli ağrılarda derhal acil servisimize başvurmanız gerekmektedir.";
      expect(shootCardDrift(trCard([trBad, "Yumuşak bir fırça yardımcı olur."]), tr0, SCRIPT_TR, "tr")).toEqual([trBad]);
    });

    it("a first card is not measured: the check only follows a reviewer's revise", async () => {
      const { c } = client([drifted]);
      expect(await shootCardFromScript(c, de, topic, SCRIPT_DE, undefined, async () => verdict("pass"))).toBeDefined();
    });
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
