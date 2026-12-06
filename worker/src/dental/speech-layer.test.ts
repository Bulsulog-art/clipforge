import { describe, expect, it } from "vitest";
import { speechText, spokenFormProblems } from "./speech-text.js";
import { plCardinal, trCardinal, trOrdinal } from "./spoken-numbers.js";
import { knownAcronyms, LEXICON, respellings } from "./lexicon.js";
import { DEFAULT_ELEVEN_MODEL, elevenRequest, elevenSeed, resolveEleven } from "./elevenlabs.js";
import { clinicVoice } from "./voice.js";
import { choppy, NARRATION_CHARS, PACING, pacingEnforced, pacingProblems, pacingStats, sentencesForPacing } from "./pacing.js";
import { voiceSlips } from "./narrate.js";
import { GOLDEN_LANGUAGES, goldenFindings, loadGolden } from "./golden.js";

/**
 * Speech layer v2 (design §3): what the voice is sent, free and
 * deterministic. Golden outputs per language: a change to any of them is a
 * change to how every clinic's video sounds, so it has to be deliberate.
 */

describe("speech layer: golden normalisation per language", () => {
  it.each([
    // Turkish: suffixes joined to the spoken word, ordinals, buçuk, ranges, ranges with 'ile'.
    ["tr", "Hastaların %80'i memnun.", "Hastaların yüzde sekseni memnun."],
    ["tr", "İyileşme 3–6 ay sürer.", "İyileşme üç ile altı ay sürer."],
    ["tr", "4'e kadar sayın, 3'ü de unutmayın.", "Dörde kadar sayın, üçü de unutmayın."],
    ["tr", "3. gün şişlik azalır, 2. haftada dikişler alınır.", "Üçüncü gün şişlik azalır, ikinci haftada dikişler alınır."],
    ["tr", "Kaynaşma 3,5 ay sürer.", "Kaynaşma üç buçuk ay sürer."],
    ["tr", "Diş taşı 6 ayda bir temizlenir, 40'ından sonra daha sık.", "Diş taşı altı ayda bir temizlenir, kırkından sonra daha sık."],
    ["tr", "Bu 1.500 kişiyi kapsar.", "Bu bin beş yüz kişiyi kapsar."],
    ["tr", "7/24 açığız.", "Yedi gün yirmi dört saat açığız."],
    ["tr", "Invisalign plaklarını 22 saat takın.", "İnvizalayn plaklarını yirmi iki saat takın."],
    // Left as written: times, dates, digits glued to letters.
    ["tr", "Randevu 14:30'da, 12.05.2026 tarihinde.", "Randevu 14:30'da, 12.05.2026 tarihinde."],
    ["tr", "Vitamin B12 ve 3D tarama.", "Vitamin B12 ve 3D tarama."],
    // Polish: case and gender from the noun and the preposition.
    ["pl", "Szyna 2 tygodnie, potem 5 dni przerwy.", "Szyna dwa tygodnie, potem pięć dni przerwy."],
    ["pl", "Po 2 tygodniach ból mija.", "Po dwóch tygodniach ból mija."],
    ["pl", "Myj zęby 2 razy dziennie przez 2 minuty.", "Myj zęby dwa razy dziennie przez dwie minuty."],
    ["pl", "Nie jedz do 2 godzin.", "Nie jedz do dwóch godzin."],
    ["pl", "Z 3 zębami jest problem.", "Z trzema zębami jest problem."],
    ["pl", "Gojenie trwa 2-3 tygodnie.", "Gojenie trwa od dwóch do trzech tygodni."],
    ["pl", "Implant służy 22 lata, czasem 25 lat.", "Implant służy dwadzieścia dwa lata, czasem dwadzieścia pięć lat."],
    ["pl", "2 godziny po zabiegu.", "Dwie godziny po zabiegu."],
    ["pl", "Za 21 dni.", "Za dwadzieścia jeden dni."],
    ["pl", "Około 3 miesięcy.", "Około trzech miesięcy."],
    // Polish left as digits: a range after a preposition, a noun outside the table, a form that does not agree.
    ["pl", "Przez 2-3 tygodnie unikaj twardych rzeczy.", "Przez 2-3 tygodnie unikaj twardych rzeczy."],
    ["pl", "Np. 20 mm, ok. 30% pacjentów.", "Na przykład 20 mm, około 30 procent pacjentów."],
    ["pl", "Do 2 tygodnie.", "Do 2 tygodnie."],
    // The other languages: unchanged digits (ElevenLabs normalises them, apply_text_normalization "on").
    ["de", "Tragen Sie die Schiene 20-22 Stunden, z. B. nachts.", "Tragen Sie die Schiene 20 bis 22 Stunden, zum Beispiel nachts."],
    ["de", "Invisalign-Schienen", "Invisalein-Schienen."],
    ["en", "Brush 2x a day for 2 min.", "Brush 2 times a day for 2 minutes."],
    ["es", "Invisalign 22 horas al día.", "Invisalain 22 horas al día."],
    ["fr", "Env. 2 fois par jour.", "Environ 2 fois par jour."],
    ["it", "Ca. 2 volte al giorno.", "Circa 2 volte al giorno."],
    ["pt", "Aprox. 2 vezes por dia.", "Aproximadamente 2 vezes por dia."],
    ["ar", "مرتين يوميا!", "مرتين يوميا."],
    ["ja", "1日2回、2分ずつ磨きましょう！", "1日2回、2分ずつ磨きましょう。"],
  ] as const)("%s: %s", (lang, input, want) => {
    expect(speechText(input, lang)).toBe(want);
  });

  it("Turkish cardinals and ordinals across the range", () => {
    expect([0, 1, 10, 11, 21, 100, 101, 110, 999, 1000, 2026, 999_999].map(trCardinal)).toEqual([
      "sıfır", "bir", "on", "on bir", "yirmi bir", "yüz", "yüz bir", "yüz on", "dokuz yüz doksan dokuz", "bin", "iki bin yirmi altı",
      "dokuz yüz doksan dokuz bin dokuz yüz doksan dokuz",
    ]);
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 1000].map(trOrdinal)).toEqual([
      "birinci", "ikinci", "üçüncü", "dördüncü", "beşinci", "altıncı", "yedinci", "sekizinci", "dokuzuncu", "onuncu",
      "yirminci", "otuzuncu", "kırkıncı", "ellinci", "altmışıncı", "yetmişinci", "sekseninci", "doksanıncı", "yüzüncü", "bininci",
    ]);
  });

  it("Polish numerals in three cases, feminine two", () => {
    expect(plCardinal(2, "nom")).toBe("dwa");
    expect(plCardinal(2, "nom", true)).toBe("dwie");
    expect(plCardinal(22, "nom", true)).toBe("dwadzieścia dwie");
    expect(plCardinal(2, "gen", true)).toBe("dwóch");
    expect(plCardinal(2, "ins", true)).toBe("dwiema");
    expect(plCardinal(5, "ins")).toBe("pięcioma");
    expect(plCardinal(12, "gen")).toBe("dwunastu");
    expect(plCardinal(21, "gen")).toBe("dwudziestu jeden");
    expect(plCardinal(150, "nom")).toBe("sto pięćdziesiąt");
  });
});

describe("speech layer: dental-term lexicon", () => {
  it("has an entry for every profile language, and every alias is a real respelling", () => {
    for (const l of ["tr", "de", "es", "en", "fr", "it", "pt", "pl", "ja", "ar"]) expect(LEXICON[l]?.length, l).toBeGreaterThan(0);
    for (const entries of Object.values(LEXICON)) for (const e of entries) if (e.alias) expect(e.alias).not.toBe(e.term);
  });
  it("the respellings speech-text applies come from the lexicon (one list)", () => {
    expect(respellings("tr")).toEqual({ Invisalign: "İnvizalayn" });
    expect(respellings("en")).toEqual({});
    expect(knownAcronyms("de")).toEqual(new Set(["PZR", "KFO", "WHO"]));
  });
});

describe("speech layer: spoken-form lint (KM-139)", () => {
  it.each([
    ["en", "Brush 3,5 minutes, see www.example.com 🙂 and the ADA says IV.", ["unspoken", "unspoken", "decimal", "roman", "acronym"]],
    ["de", "Ein Implantat ist 3.5 mm breit, die PZR dauert eine Stunde.", ["decimal"]],
    ["fr", "Il dure 2,5 ans.", []],
    ["en", "It takes 2.5 years, and 1,000 people asked.", []],
    ["tr", "DSÖ günde 2 kez fırçalamayı önerir, @klinik hesabımıza yazın.", ["unspoken"]],
    ["en", "Use a pea-sized amount = enough.", ["symbol"]],
  ] as const)("%s: %s", (lang, text, codes) => {
    expect(spokenFormProblems(text, lang).map((p) => p.code)).toEqual(codes);
  });

  it("goes to the narrator's extra pass, never blocks", () => {
    const slips = voiceSlips("Whitening takes 3,5 weeks, see www.example.com for more.", { language: "en", address: "informal" });
    expect(slips.some((s) => s.includes("KM-139"))).toBe(true);
  });

  it.each(GOLDEN_LANGUAGES)("%s: no golden reference has a spoken-form finding", (language) => {
    for (const t of loadGolden(language).topics) expect(spokenFormProblems(t.reference.narration, language), t.id).toEqual([]);
  });
});

describe("speech layer: pacing for every language (KM-137)", () => {
  it("has a band for every profile language; the longer-word languages sit lower", () => {
    for (const l of ["tr", "de", "es", "en", "fr", "it", "pt", "pl", "ja", "ar"]) expect(PACING[l], l).toBeDefined();
    expect(PACING.tr.mean).toEqual([8, 13]);
    expect(PACING.en.mean).toEqual([9, 15]);
    expect(NARRATION_CHARS).toEqual([300, 480]);
  });

  it("decimals do not split a sentence", () => {
    expect(pacingStats("It lasts 3.5 years on average. Then it is checked again.", "en").sentences).toBe(2);
  });

  it("the narrator's fix names the language's own links and band", () => {
    const slips = voiceSlips("Bleeding is common. It comes from plaque. Keep brushing. Go gently. Floss daily. It usually helps.", { language: "en", address: "informal" });
    const fix = slips.find((s) => s.includes("KM-130"))!;
    expect(fix).toContain("because, so, but, and");
    expect(fix).toContain("9 to 15 words, none over 22");
    expect(fix).not.toContain("çünkü");
  });

  it("a choppy narration is caught in every language, a joined one is not", () => {
    expect(choppy("Bleeding is common. It comes from plaque. Keep brushing. Go gently. Floss daily. It usually helps.", "en")).toBeDefined();
    expect(choppy("Bleeding gums are common, and they usually come from plaque along the gumline. Keep brushing gently there, because stopping lets the plaque build up. If it has not settled in two weeks, have it checked.", "en")).toBeUndefined();
  });

  it("finds length, mean, run, ceiling and late-question problems", () => {
    const codes = (t: string, l: string) => pacingProblems(t, l).map((p) => p.code);
    expect(codes("Short. Too short. Very short.", "en")).toEqual(expect.arrayContaining(["length", "seconds", "mean-low", "short-run"]));
    expect(codes(`${"word ".repeat(30).trim()}.`, "de")).toContain("too-long");
    expect(codes("Does it hurt? Usually not. Does it last? Yes.", "en")).toContain("question");
  });

  it("a golden reference broken into short statements fails the golden check", () => {
    const set = loadGolden("en");
    const t = set.topics[0];
    const chopped = { ...t.reference, narration: t.reference.narration.replace(/,\s+/g, ". ").replace(/\s+(and|because|so|but)\s+/g, ". ") };
    expect(goldenFindings(chopped, set, t).some((c) => c.startsWith("pacing:"))).toBe(true);
  });
});

describe("speech layer: ElevenLabs request", () => {
  const cfg = { voiceId: "Nhs7eitvQWFTQBsf0yiT", model: DEFAULT_ELEVEN_MODEL };
  const body = (c: Parameters<typeof elevenRequest>[1]) => JSON.parse(elevenRequest("Merhaba.", c, "k").init.body);

  it("DentVideo on eleven_multilingual_v2: apply_text_normalization 'on', and the seed when given (snapshot)", () => {
    expect(body({ ...cfg, normalize: true, seed: 123 })).toEqual({
      text: "Merhaba.",
      model_id: "eleven_multilingual_v2",
      voice_settings: { stability: 0.6, similarity_boost: 0.8, style: 0, use_speaker_boost: true },
      apply_text_normalization: "on",
      seed: 123,
    });
  });

  it("turbo/flash v2.5 and v3 keep the API's default normalisation (on is Enterprise-only / unverified there)", () => {
    for (const model of ["eleven_turbo_v2_5", "eleven_flash_v2_5", "eleven_v3"]) expect(body({ ...cfg, normalize: true, model }).apply_text_normalization, model).toBeUndefined();
    expect(resolveEleven("ja", "female", {}).model).toBe("eleven_v3");
  });

  it("normalisation is opt-in: without normalize (ClipForge) the request is unchanged, even on v2", () => {
    expect(body(cfg).apply_text_normalization).toBeUndefined();
    expect(body({ ...cfg, normalize: false }).apply_text_normalization).toBeUndefined();
    expect(clinicVoice({ language: "tr", narratorVoice: "female" as const }, {}).eleven.normalize).toBe(true);
  });

  it("the model, voices and stability are unchanged", () => {
    expect(DEFAULT_ELEVEN_MODEL).toBe("eleven_multilingual_v2");
    expect(body(cfg).voice_settings.stability).toBe(0.6);
  });

  it("an out-of-range seed is not sent", () => {
    for (const seed of [-1, 1.5, 2 ** 32]) expect(body({ ...cfg, seed }).seed, String(seed)).toBeUndefined();
  });

  it("the seed is stable for one clinic and week, different for another, inside 0..4294967295", () => {
    const a = elevenSeed("clinic-1|2026-12-07");
    expect(elevenSeed("clinic-1|2026-12-07")).toBe(a);
    expect(elevenSeed("clinic-1|2026-12-14")).not.toBe(a);
    expect(elevenSeed("clinic-2|2026-12-07")).not.toBe(a);
    for (const k of ["", "x", "clinic-1|2026-12-07", "ü".repeat(500)]) {
      const s = elevenSeed(k);
      expect(Number.isInteger(s) && s >= 0 && s <= 0xffffffff, k).toBe(true);
    }
  });

  it("clinicVoice carries the week's seed when given one, and none otherwise", () => {
    const profile = { language: "tr", narratorVoice: "female" as const };
    expect(clinicVoice(profile, {}, undefined, "c1|2026-12-07").eleven.seed).toBe(elevenSeed("c1|2026-12-07"));
    expect(clinicVoice(profile, {}).eleven.seed).toBeUndefined();
  });
});

describe("speech layer: the review's probes (each one a regression test)", () => {
  it.each([
    // TR times: "." is a decimal mark only before exactly one digit.
    ["tr", "Randevunuz 15.30'da.", "Randevunuz 15.30'da."],
    ["tr", "Açık saatler 9.00-18.00.", "Açık saatler 9.00-18.00."],
    ["tr", "Kontrol 12.05'te.", "Kontrol 12.05'te."],
    ["tr", "İyileşme 3.5 ay sürer.", "İyileşme üç buçuk ay sürer."],
    // Phone numbers and grouped digits stay as written.
    ["tr", "Bizi 0532 123 45 67 numarasından arayın.", "Bizi 0532 123 45 67 numarasından arayın."],
    ["tr", "Bizi +90 532 123 45 67 numarasından arayın.", "Bizi +90 532 123 45 67 numarasından arayın."],
    ["tr", "Ücret 1 500 lira.", "Ücret 1 500 lira."],
    ["tr", "Sıra 05 numarada.", "Sıra 05 numarada."],
    // TR ",5" with a suffix: back-vowel suffixes after buçuk.
    ["tr", "Süre 3,5'e çıkar.", "Süre üç buçuğa çıkar."],
    ["tr", "Süre 3,5'ten kısa.", "Süre üç buçuktan kısa."],
    ["tr", "3,5'i geçmez.", "Üç buçuğu geçmez."],
    ["tr", "Ayda 3,5'te kalır.", "Ayda üç buçukta kalır."],
    // An ordinal is not read as a cardinal: "2. Molar".
    ["tr", "Sorun 2. Molar dişte.", "Sorun 2. Molar dişte."],
    ["tr", "Toplam 3.", "Toplam üç."],
    // PL: ranges with en and em dash convert fully or not at all.
    ["pl", "Po 2–3 tygodniach ból mija.", "Po 2–3 tygodniach ból mija."],
    ["pl", "Co 3–6 miesięcy kontrola.", "Co 3–6 miesięcy kontrola."],
    ["pl", "Co 3—6 miesięcy kontrola.", "Co 3—6 miesięcy kontrola."],
    ["pl", "Gojenie trwa 2–3 tygodnie.", "Gojenie trwa od dwóch do trzech tygodni."],
    // PL genitive prepositions; instrumental first.
    ["pl", "W ciągu 2 tygodni ból mija.", "W ciągu dwóch tygodni ból mija."],
    ["pl", "Z 5 zębami jest problem.", "Z pięcioma zębami jest problem."],
    ["pl", "U 3 dni pacjentów.", "U trzech dni pacjentów."],
    ["pl", "Oprócz 2 dni przerwy.", "Oprócz dwóch dni przerwy."],
    ["pl", "Wśród 5 zębów jeden boli.", "Wśród pięciu zębów jeden boli."],
    // PL grouped digits and phone numbers stay.
    ["pl", "Mamy 2 500 zębów.", "Mamy 2 500 zębów."],
    ["pl", "Zadzwoń: +48 22 123 45 67.", "Zadzwoń: +48 22 123 45 67."],
  ])("%s: %s", (lang, input, expected) => {
    expect(speechText(input, lang)).toBe(expected);
  });

  it("a list marker is stripped only in a real list (2+ numbered lines); a lone '2. Molar' keeps its number", () => {
    expect(speechText("2. Molar dişte sorun var.", "tr")).toBe("2. Molar dişte sorun var.");
    expect(speechText("Giriş.\n2. Molar dişte sorun var.\nSonra.", "tr")).toBe("Giriş. 2. Molar dişte sorun var. Sonra.");
    expect(speechText("2. Molar is sore.", "en")).toBe("2. Molar is sore.");
    expect(speechText("1. Fırçalayın.\n2. İp kullanın.", "tr")).toBe("Fırçalayın. İp kullanın.");
    expect(speechText("1) Fırça\n2) İp", "tr")).toBe("Fırça. İp.");
    expect(speechText("1. Brush.\n\n2. Floss.", "en")).toBe("Brush. Floss.");
    expect(speechText("- Brush.\n- Floss.", "en")).toBe("Brush. Floss.");
  });

  it("Italian 'ad es.' and 'per es.' are read once, not 'ad ad esempio'", () => {
    expect(speechText("Usa, ad es. il filo.", "it")).toBe("Usa, ad esempio il filo.");
    expect(speechText("Per es. lo spazzolino.", "it")).toBe("Per esempio lo spazzolino.");
    expect(speechText("Es. il filo.", "it")).toBe("Ad esempio il filo.");
  });

  it("pacing does not split after an abbreviation", () => {
    expect(sentencesForPacing("Das dauert ca. 30 Minuten, z. B. bei Kindern.")).toHaveLength(1);
    expect(sentencesForPacing("Das heißt, d. h. vorsichtig, bzw. sanft putzen.")).toHaveLength(1);
    expect(sentencesForPacing("Dr. Kaya sagt es. Usw. ist kein Satzende.")).toHaveLength(2);
    expect(sentencesForPacing("Use e.g. floss, i.e. a thread.")).toHaveLength(1);
    // "es" is a word in German and Spanish: only Italian "ad es." is an abbreviation.
    expect(sentencesForPacing("Lo es. Es normal.")).toHaveLength(2);
    expect(sentencesForPacing("Spesso, ad es. dopo il caffè, fa male.")).toHaveLength(1);
    expect(sentencesForPacing("Sıcak içecekler, örn. çay, vb. içecekler sızlatabilir.")).toHaveLength(1);
  });

  it("pacing splits after a closing quote (KM-143): quoted child speech is not glued to the next sentence", () => {
    const de = "Sagen Sie: „Der Zahnarzt zählt jetzt die Zähne.“ Danach darf Ihr Kind den Spiegel halten.";
    expect(sentencesForPacing(de)).toEqual(["Sagen Sie: „Der Zahnarzt zählt jetzt die Zähne.“", "Danach darf Ihr Kind den Spiegel halten."]);
    expect(sentencesForPacing('Say: "The dentist counts your teeth." Then hand over the mirror.')).toHaveLength(2);
    expect(sentencesForPacing("Say: “Open wide!” Then hand over the mirror.")).toHaveLength(2);
    expect(sentencesForPacing("Sagen Sie: »Wir zählen die Zähne.« Danach ist es vorbei.")).toHaveLength(2);
    expect(sentencesForPacing("Dites : « On compte les dents ? » Ensuite, c'est fini.")).toHaveLength(2);
    // The glued pair read as one 15-word sentence: over the German ceiling's mean, and it hid a short run.
    expect(pacingStats(de, "de").lengths).toEqual([8, 7]);
  });

  it("pacing: a quote that does not end a sentence, or an abbreviation before one, does not split", () => {
    expect(sentencesForPacing("Das Wort „Karies“ klingt schlimmer, als es ist.")).toHaveLength(1);
    expect(sentencesForPacing('The word "decay" sounds worse than it is.')).toHaveLength(1);
    expect(sentencesForPacing("Das dauert ca. 30 Minuten, z. B. bei Kindern.")).toHaveLength(1);
    expect(sentencesForPacing("Erst putzen. Dann spülen.")).toHaveLength(2);
  });

  it("Japanese and Arabic pacing is unmeasured: logged only, never a narrator pass", () => {
    expect(pacingEnforced("ja")).toBe(false);
    expect(pacingEnforced("ar")).toBe(false);
    const ja = "痛いです。冷たいです。磨きます。優しく。毎日。続けます。";
    const ar = "الألم شائع. يأتي من البلاك. استمر. بلطف. كل يوم. يساعد.";
    expect(choppy(ja, "ja")).toBeUndefined();
    expect(choppy(ar, "ar")).toBeUndefined();
    expect(choppy("Bleeding is common. It comes from plaque. Keep brushing. Go gently. Floss daily. It usually helps.", "en")).toBeDefined();
  });

  it("the sentence rule and the TR band use the mean band, not longest - 4 (KM-138)", () => {
    const tr = PACING.tr;
    expect(tr.mean[1]).not.toBe(tr.longest - 4);
  });
});
