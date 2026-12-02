import { describe, it, expect } from "vitest";
import fixtures from "./fixtures.json" with { type: "json" };
import { BACKGROUND_LIBRARY } from "./library.js";
import { NOT_OPENING_BACKGROUND_IDS, RETIRED_BACKGROUND_IDS, STOCK_ROOM_BACKGROUND_IDS, isRetiredBackground } from "../../remotion/scene-plan.js";
import {
  ANY_TOPIC_PHOTOS,
  DENTAL_FALLBACK,
  DENTAL_PHOTOS,
  INSTRUMENT_PHOTOS,
  INSTRUMENT_TOPICS,
  NEVER_OPENS,
  ONLY_FOR,
  ONCE_A_WEEK,
  PHOTO_SETS,
  RETIRED_BACKGROUNDS,
  STOCK_ROOMS,
  TOPIC_EXCLUSIONS,
  WIDE_ROOMS,
  SUGGEST_MAX,
  SUGGEST_MIN,
  backgroundId,
  backgroundSrc,
  defaultBackgrounds,
  excludedPhotos,
  fold,
  matchingBackgrounds,
  speaksForPremises,
  startingBackgrounds,
  strongTopics,
  suggestBackgrounds,
  videoTopics,
  type SuggestInput,
} from "./suggest.js";

const category = (id: string) => BACKGROUND_LIBRARY.find((i) => i.id === id)?.category;
const byName = (name: string) => fixtures.find((f) => f.name === name)!;

/**
 * fixtures.json is shared with web/src/lib/dentvid/backgrounds (the browser
 * preview's copy of this engine); both apps must produce exactly these lists.
 * When the library grows, regenerate the expected lists and look at them.
 */
describe("suggestBackgrounds: shared fixtures", () => {
  for (const f of fixtures) {
    it(f.name, () => {
      expect(suggestBackgrounds(f.input, f.count)).toEqual(f.expected);
    });
  }
});

describe("suggestBackgrounds", () => {
  it("leads a Turkish whitening video with whitening photos", () => {
    const top = suggestBackgrounds(byName("tr whitening").input).slice(0, 4);
    expect(top.every((id) => category(id) === "whitening")).toBe(true);
  });

  it("leads a German implant video with implant photos, from the text alone", () => {
    const { plan } = byName("de implant").input as { plan: unknown };
    const top = suggestBackgrounds({ plan: plan as never }).slice(0, 3);
    expect(top.every((id) => category(id) === "implants")).toBe(true);
  });

  it("maps keywords in other languages (es aligners, fr coffee)", () => {
    expect(category(suggestBackgrounds({ topic: "Alineadores invisibles" })[0])).toBe("aligners");
    expect(["food-01", "whitening-15"]).toContain(suggestBackgrounds({ topic: "Café et taches" })[0]); // a coffee cup
  });

  it("is deterministic", () => {
    const input = byName("tr tartar cleaning").input;
    expect(suggestBackgrounds(input)).toEqual(suggestBackgrounds(JSON.parse(JSON.stringify(input))));
  });

  it("never returns an empty list, duplicates, or unknown ids", () => {
    for (const input of [{}, { topic: "" }, { plan: { scenes: [] } }, { topic: "xyzzy" }]) {
      const ids = suggestBackgrounds(input);
      expect(ids.length).toBeGreaterThanOrEqual(Math.min(SUGGEST_MIN, BACKGROUND_LIBRARY.length));
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(category(id)).toBeDefined();
    }
  });

  it("keeps the count within 10–20", () => {
    expect(suggestBackgrounds({}, 3)).toHaveLength(Math.min(SUGGEST_MIN, BACKGROUND_LIBRARY.length));
    expect(suggestBackgrounds({}, 99)).toHaveLength(Math.min(SUGGEST_MAX, BACKGROUND_LIBRARY.length));
  });

  it("mixes categories when nothing in the video points anywhere", () => {
    const cats = new Set(suggestBackgrounds({}).map(category));
    expect(cats.size).toBeGreaterThan(1);
  });

  it("does not fire a stem inside another word", () => {
    // "steak" contains "tea"; it must not pull the coffee/tea photos forward.
    expect(suggestBackgrounds({ topic: "steak" })).toEqual(suggestBackgrounds({}));
  });
});

describe("helpers", () => {
  it("folds Turkish and German text", () => {
    expect(fold("Diş TAŞI İçin Zähne Größe")).toBe("dis tasi icin zahne grosse");
  });

  it("round-trips src and id, and rejects anything outside the library", () => {
    const id = BACKGROUND_LIBRARY[0].id;
    expect(backgroundSrc(id)).toBe(`/dentvideo/backgrounds/${id}.jpg`);
    expect(backgroundId(backgroundSrc(id))).toBe(id);
    expect(backgroundId("https://evil.example/x.jpg")).toBeUndefined();
    expect(backgroundId("/dentvideo/backgrounds/nope-99.jpg")).toBeUndefined();
  });

  it("starts a video with three photos, four from 45 seconds, dental ones only", () => {
    const ids = suggestBackgrounds({});
    expect(defaultBackgrounds(ids, 30)).toHaveLength(3);
    expect(defaultBackgrounds(ids, 60)).toHaveLength(4);
    expect(defaultBackgrounds(ids, 30).every((id) => DENTAL_PHOTOS.has(id))).toBe(true);
    // The ranked list's dental photos lead, in its order.
    const dental = ids.filter((id) => DENTAL_PHOTOS.has(id));
    expect(defaultBackgrounds(ids, 30).slice(0, Math.min(3, dental.length))).toEqual(dental.slice(0, 3));
  });

  it("is what the web live preview calls, and gives exactly the worker's starting photos", () => {
    const inputs = [
      { topic: "Implant tedavisinin aşamaları", service: "İmplant", language: "tr" },
      { topic: "Diş taşı temizliği", service: "Diş taşı temizliği", language: "tr" },
      { topic: "Beyazlatma sonrası hassasiyet", service: "Diş beyazlatma", language: "tr" },
      { topic: "Caring for clear aligners", service: "Clear aligners", language: "en" },
      { topic: "Was hilft gegen Angst beim Zahnarzt?", service: "Angstpatienten", language: "de" },
    ];
    for (const input of inputs) {
      // live-preview-player.tsx calls startingBackgrounds(input, seconds) since round 3 (the stock-room rule and the
      // topic exclusions live there): the ranked on-topic photos, without what the video never starts with.
      const excluded = excludedPhotos(input);
      const lib = BACKGROUND_LIBRARY.filter((img) => !excluded.has(img.id));
      const relevant = matchingBackgrounds(input, lib);
      const preview = defaultBackgrounds(suggestBackgrounds(input, undefined, lib).filter((id) => relevant.has(id)), 30, lib);
      expect(preview, input.topic).toEqual(startingBackgrounds(input, 30));
      expect(preview.every((id) => DENTAL_PHOTOS.has(id)), input.topic).toBe(true);
    }
  });
});

describe("matchingBackgrounds: only on-topic photos go in by default", () => {
  it("a whitening video matches whitening photos", () => {
    const m = matchingBackgrounds({ topic: "Does whitening damage enamel?", service: "Teeth whitening", language: "en" });
    expect(m.size).toBeGreaterThan(0);
    // "enamel" also (rightly) brings in sensitivity photos; never an unrelated treatment.
    expect([...m].some((id) => category(id) === "whitening")).toBe(true);
    for (const id of m) expect(["whitening", "sensitivity"]).toContain(category(id));
  });
  it("a Turkish implant video matches implant photos", () => {
    const m = matchingBackgrounds({ topic: "İmplant ne kadar sürer?", service: "İmplant", language: "tr" });
    expect([...m].some((id) => category(id) === "implants")).toBe(true);
    expect([...m].every((id) => category(id) !== "whitening")).toBe(true);
  });
  it("a topic with no photos in its category gets none (no unrelated fallback)", () => {
    const m = matchingBackgrounds({ topic: "What happens during a root canal?", service: "Root canal treatment", language: "en" });
    for (const id of m) expect(["whitening", "implants", "aligners"]).not.toContain(category(id));
  });
});

/**
 * Every category the library covers must be reachable from a topic in each
 * of the seven languages — otherwise a clinic writing in that language never
 * gets those photos by default.
 */
const TOPICS: Record<string, Record<string, string>> = {
  cleaning: { en: "Professional cleaning: how often should tartar be removed?", tr: "Diş taşı temizliği ne sıklıkla yapılmalı?", de: "Professionelle Zahnreinigung: Wie oft Zahnstein entfernen?", es: "Limpieza dental: ¿cada cuánto quitar el sarro?", fr: "Détartrage : à quelle fréquence enlever le tartre ?", it: "Pulizia dei denti: ogni quanto rimuovere il tartaro?", pt: "Limpeza dentária: com que frequência remover o tártaro?" },
  rootcanal: { en: "Does a root canal hurt?", tr: "Kanal tedavisi acıtır mı?", de: "Tut eine Wurzelbehandlung weh?", es: "¿Duele una endodoncia?", fr: "Un traitement de canal fait-il mal ?", it: "La devitalizzazione fa male?", pt: "O tratamento de canal dói?" },
  kids: { en: "Your child's first dental visit", tr: "Çocuğunuzun ilk diş hekimi ziyareti", de: "Der erste Zahnarztbesuch Ihres Kindes", es: "La primera visita al dentista de su niño", fr: "La première visite chez le dentiste de votre enfant", it: "La prima visita dal dentista del vostro bambino", pt: "A primeira consulta da sua criança no dentista" },
  hygiene: { en: "How to brush and floss properly", tr: "Dişler nasıl doğru fırçalanır, diş ipi nasıl kullanılır?", de: "Richtig Zähne putzen und Zahnseide benutzen", es: "Cómo cepillarse y usar hilo dental", fr: "Bien se brosser les dents et utiliser le fil dentaire", it: "Come spazzolare i denti e usare il filo interdentale", pt: "Como escovar os dentes e usar fio dental" },
  food: { en: "Sugar, soda and your teeth", tr: "Şeker, gazlı içecekler ve dişleriniz", de: "Zucker, Limonade und Ihre Zähne", es: "El azúcar, los refrescos y sus dientes", fr: "Le sucre, les sodas et vos dents", it: "Lo zucchero, le bibite e i tuoi denti", pt: "O açúcar, os refrigerantes e os seus dentes" },
  sensitivity: { en: "Why are my teeth sensitive to cold?", tr: "Dişlerim soğuğa neden hassas?", de: "Warum sind meine Zähne kälteempfindlich?", es: "¿Por qué mis dientes son sensibles al frío?", fr: "Pourquoi mes dents sont-elles sensibles au froid ?", it: "Perché i miei denti sono sensibili al freddo?", pt: "Porque é que os meus dentes são sensíveis ao frio?" },
  breath: { en: "What causes bad breath?", tr: "Ağız kokusunun nedeni nedir?", de: "Was verursacht Mundgeruch?", es: "¿Qué causa el mal aliento?", fr: "Qu'est-ce qui cause la mauvaise haleine ?", it: "Cosa causa l'alito cattivo?", pt: "O que causa o mau hálito?" },
  clinic: { en: "What happens at your dental appointment", tr: "Diş hekimi randevunuzda neler olur?", de: "Was beim Termin in der Zahnarztpraxis passiert", es: "Qué pasa en su cita con el dentista", fr: "Ce qui se passe à votre rendez-vous chez le dentiste", it: "Cosa succede al tuo appuntamento dal dentista", pt: "O que acontece na sua consulta no dentista" },
  calm: { en: "Afraid of the dentist? How to stay calm", tr: "Diş hekimi korkusu: nasıl sakin kalınır?", de: "Angst vor dem Zahnarzt? So bleiben Sie ruhig", es: "¿Miedo al dentista? Cómo mantener la calma", fr: "Peur du dentiste ? Comment rester calme", it: "Paura del dentista? Come restare calmi", pt: "Medo do dentista? Como manter a calma" },
};

describe("matchingBackgrounds: every category, every language", () => {
  for (const [cat, langs] of Object.entries(TOPICS)) {
    it(`${cat}: matched in en/tr/de/es/fr/it/pt and leads the suggestions`, () => {
      // Since the audit (KM-85) a category can be small (clinic: the treatment room and the chair);
      // what matters is that it is reachable and leads.
      expect(BACKGROUND_LIBRARY.filter((i) => i.category === cat).length).toBeGreaterThanOrEqual(2);
      for (const [language, topic] of Object.entries(langs)) {
        const matched = [...matchingBackgrounds({ topic, language })].map(category);
        expect(matched, `${language}: ${topic}`).toContain(cat);
        expect(category(suggestBackgrounds({ topic, language })[0]), `${language}: ${topic}`).toBe(cat);
      }
    });
  }

  it("service names reach their category on their own", () => {
    const services: [string, string][] = [
      ["Diş taşı temizliği", "cleaning"],
      ["Professionelle Zahnreinigung", "cleaning"],
      ["Kanal tedavisi", "rootcanal"],
      ["Endodoncia", "rootcanal"],
      ["Kinderzahnheilkunde", "kids"],
      ["Odontopediatría", "kids"],
      ["Çocuk diş hekimliği", "kids"],
      ["Traitement de la sensibilité", "sensitivity"],
      ["Halitosis", "breath"],
    ];
    for (const [service, cat] of services) {
      expect([...matchingBackgrounds({ service })].map(category), service).toContain(cat);
    }
  });
});

/**
 * The new pipeline languages (docs/MARKETS.md). One topic per photo category
 * per language, written the way a clinic in that market would title it. The
 * shipped library only holds whitening, implant and aligner photos today, so
 * the other categories are checked against a one-photo-per-category library:
 * the day photos for them are added, these languages already find them.
 */
describe("new languages find every photo category", () => {
  const CATS = ["whitening", "implants", "aligners", "cleaning", "rootcanal", "kids", "sensitivity", "breath", "food", "hygiene", "calm", "clinic"];
  const lib = CATS.map((c) => ({ id: `${c}-01`, category: c, tags: [], luminance: 0.5 }));
  const TOPICS: Record<string, Record<string, string>> = {
    ja: {
      whitening: "ホワイトニングの効果", implants: "インプラントの流れ", aligners: "マウスピース矯正の装着時間",
      cleaning: "歯石とクリーニング", rootcanal: "根管治療とは", kids: "子どもの乳歯ケア", sensitivity: "知覚過敏でしみる",
      breath: "口臭の原因", food: "砂糖と虫歯", hygiene: "歯ブラシとフロスの使い方", calm: "歯医者が怖い・不安", clinic: "歯科医院の定期検診",
    },
    ar: {
      whitening: "تبييض الأسنان", implants: "زراعة الأسنان", aligners: "التقويم الشفاف",
      cleaning: "تنظيف الجير", rootcanal: "علاج العصب", kids: "أسنان الأطفال", sensitivity: "حساسية الأسنان",
      breath: "رائحة الفم", food: "السكر والتسوس", hygiene: "فرشاة الأسنان وخيط الأسنان", calm: "الخوف من طبيب الأسنان", clinic: "موعد في العيادة",
    },
    pl: {
      whitening: "Wybielanie zębów", implants: "Implanty zębowe", aligners: "Nakładki ortodontyczne",
      cleaning: "Skaling i kamień nazębny", rootcanal: "Leczenie kanałowe", kids: "Zęby mleczne u dzieci", sensitivity: "Nadwrażliwość zębów",
      breath: "Nieświeży oddech", food: "Cukier i próchnica", hygiene: "Szczoteczka i nitka", calm: "Strach przed dentystą", clinic: "Wizyta w gabinecie",
    },
  };
  for (const [lang, topics] of Object.entries(TOPICS))
    for (const cat of CATS)
      it(`${lang} ${cat}`, () => {
        expect([...matchingBackgrounds({ topic: topics[cat], language: lang }, lib)]).toContain(`${cat}-01`);
      });

  it("leads with the right shipped photos from a new-language service name", () => {
    expect(category(suggestBackgrounds({ service: "インプラント" })[0])).toBe("implants");
    expect(category(suggestBackgrounds({ service: "تبييض الأسنان" })[0])).toBe("whitening");
    expect(category(suggestBackgrounds({ service: "Nakładki ortodontyczne" })[0])).toBe("aligners");
  });
});

/**
 * A week of videos passes options (dental/week.ts produceWeek): the photos
 * the clinic's recent videos used (least recently used first) and a seed for
 * the clinic and the week. Without options nothing changes (above).
 */
describe("defaultBackgrounds / startingBackgrounds with a week's options", () => {
  const TOPIC_ONLY = [...DENTAL_PHOTOS].filter((id) => !ANY_TOPIC_PHOTOS.includes(id));
  const implant = { topic: "İmplant tedavisinin aşamaları", service: "İmplant", language: "tr" };
  const aligner = { topic: "Caring for clear aligners", service: "Clear aligners", language: "en" };
  const brushing = { topic: "How to brush and floss properly", language: "en" };

  it("prefers photos the clinic has not used lately, on-topic first", () => {
    expect(startingBackgrounds(brushing, 60)).toEqual(["hygiene-01", "hygiene-13", "hygiene-26", "hygiene-29"]);
    // Both toothbrush photos used lately: the oldest still opens, the rest are fresh.
    const avoid = new Set(["hygiene-01", "hygiene-13"]);
    expect(startingBackgrounds(brushing, 60, undefined, { avoid, seed: "x" })).toEqual(["hygiene-26", "hygiene-29", "hygiene-42", "hygiene-45"]);
  });

  it("is soft: avoided photos come back last, the least recently used first, and the count never drops", () => {
    const avoid = new Set([...DENTAL_PHOTOS].reverse());
    for (const seconds of [30, 60]) {
      const ids = startingBackgrounds(brushing, seconds, undefined, { avoid, seed: "x" });
      expect(ids).toHaveLength(seconds >= 45 ? 4 : 3);
      for (const id of ids) expect(DENTAL_PHOTOS.has(id)).toBe(true);
    }
    // Everything avoided: the oldest of the topic's own photos opens, then the oldest of the rest.
    const order = ["hygiene-13", "clinic-13", "hygiene-01", "clinic-01", ...DENTAL_PHOTOS];
    expect(startingBackgrounds(brushing, 30, undefined, { avoid: new Set(order), seed: "x" })).toEqual(["hygiene-13", "clinic-13", "hygiene-01"]);
  });

  it("an aligner video keeps an aligner case even when both were used lately", () => {
    const avoid = new Set(["aligners-02", "clinic-01", "aligners-03", "aligners-29"]);
    expect(startingBackgrounds(aligner, 30, undefined, { avoid, seed: "Sample Dental|2026-11-23" })).toEqual(["aligners-02", "kids-01", "hygiene-26"]);
    expect(startingBackgrounds(aligner, 30, undefined, { avoid: new Set(["aligners-02"]), seed: "s" })[0]).toBe("aligners-03");
  });

  it("an implant video has no photo of its own since the audit (KM-85) and opens on the treatment room, never an implant still", () => {
    expect(startingBackgrounds(implant, 30)).toEqual(["clinic-01", "hygiene-13", "clinic-13"]);
    for (const seed of ["s", "Sample Dental|2026-11-23", "Sample Dental|2026-11-30"]) {
      const ids = startingBackgrounds(implant, 60, undefined, { avoid: new Set(["clinic-01"]), seed });
      expect(ids).toHaveLength(4);
      for (const id of ids) expect(DENTAL_PHOTOS.has(id), id).toBe(true);
      expect(ids.some((id) => id.startsWith("implants-")), seed).toBe(false);
    }
  });

  it("rotates the general photos by the seed: stable for one seed, different across weeks, never another topic's treatment photo", () => {
    const pick = (seed: string) => startingBackgrounds({ topic: "xyzzy" }, 30, undefined, { seed });
    expect(pick("Sample Dental|2026-11-23")).toEqual(["kids-01", "hygiene-26", "hygiene-29"]);
    // This seed opened an any-topic video on clinic-07 (an office chair under a camera lens) until the audit.
    expect(pick("Sample Dental|2026-11-30")).toEqual(["kids-01", "hygiene-26", "hygiene-29"]);
    expect(pick("Sample Dental|2026-12-07")).toEqual(["hygiene-42", "clinic-01", "hygiene-13"]);
    expect(pick("Sample Dental|2026-11-23")).toEqual(pick("Sample Dental|2026-11-23"));
    expect(pick("Sample Dental|2026-12-07")).not.toEqual(pick("Sample Dental|2026-11-23"));
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) pick(`seed ${i}`).forEach((id) => seen.add(id));
    // A video about nothing in particular gets the any-topic photos that fit any topic: no instrument, no hygiene-45
    // (ONLY_FOR: they start only the videos they fit).
    const fitsAny = ANY_TOPIC_PHOTOS.filter((id) => !ONLY_FOR[id]);
    expect(seen.size).toBe(new Set(fitsAny).size);
    for (const id of [...TOPIC_ONLY, ...Object.keys(ONLY_FOR)]) expect(seen.has(id), id).toBe(false);
  });

  it("an empty options object and an unknown avoided id change nothing that matters", () => {
    const ids = startingBackgrounds(aligner, 30, undefined, { avoid: new Set(["nope-99", "<script>"]) });
    expect(ids).toEqual(["aligners-02", "aligners-03", "aligners-29"]);
    expect(startingBackgrounds(aligner, 30, undefined, {})).toEqual(ids);
  });

  it("a custom library without the dental photos still gives what it can, never an unknown id", () => {
    const lib = [{ id: "clinic-13", category: "clinic", tags: [], luminance: 0.5 }];
    expect(defaultBackgrounds([], 30, lib, { avoid: new Set(["clinic-13"]), seed: "s" })).toEqual(["clinic-13"]);
    expect(defaultBackgrounds(["whitening-01"], 30, lib, { seed: "s" })).toEqual(["clinic-13"]);
  });
});

/**
 * The audit of 2026-12-02 (KM-85): photos that are AI-wrong or not dental
 * left the library. None may come back through any door.
 */
describe("retired photos (KM-85) can never be chosen", () => {
  const retired = [...RETIRED_BACKGROUNDS];
  // A caller that still holds the old library (a stale copy, a test, a script) must not get them either.
  const stale = [...BACKGROUND_LIBRARY, ...retired.map((id) => ({ id, category: id.split("-")[0], tags: ["clinic", "dentist", "implant", "cleaning", "whitening", "calm"], luminance: 0.6 }))];

  it("the deny-list is the renderer's list, and none of it is in the library or the dental list", () => {
    expect(retired.length).toBe(30);
    expect([...RETIRED_BACKGROUND_IDS].sort()).toEqual(retired.sort());
    for (const id of retired) {
      expect(category(id), id).toBeUndefined();
      expect(DENTAL_PHOTOS.has(id), id).toBe(false);
      expect(backgroundId(backgroundSrc(id)), id).toBeUndefined();
      expect(isRetiredBackground(backgroundSrc(id)), id).toBe(true);
      expect(isRetiredBackground(`r1/${id}.jpg`), id).toBe(true);
    }
    for (const img of BACKGROUND_LIBRARY) expect(isRetiredBackground(backgroundSrc(img.id)), img.id).toBe(false);
  });

  it("clinic-07, the reported office chair, is out of the fallback, the any-topic rotation and every default", () => {
    expect(DENTAL_FALLBACK).not.toContain("clinic-07");
    expect(ANY_TOPIC_PHOTOS).not.toContain("clinic-07");
    expect(defaultBackgrounds([], 30)).toEqual(["clinic-01", "hygiene-13", "clinic-13"]); // the fallback itself is unchanged
    expect(startingBackgrounds({ topic: "xyzzy" }, 30)).toEqual(["clinic-01", "hygiene-13", "clinic-13"]);
  });

  it("is never suggested, matched or started, for any topic, language, seed or library a caller passes", () => {
    const inputs = [...fixtures.map((f) => f.input), ...Object.values(TOPICS).flatMap((langs) => Object.entries(langs).map(([language, topic]) => ({ topic, language }))), {}, { topic: "xyzzy" }];
    for (const input of inputs) {
      for (const lib of [BACKGROUND_LIBRARY, stale]) {
        for (const id of suggestBackgrounds(input, 20, lib)) expect(RETIRED_BACKGROUNDS.has(id), id).toBe(false);
        for (const id of matchingBackgrounds(input, lib)) expect(RETIRED_BACKGROUNDS.has(id), id).toBe(false);
        for (let i = 0; i < 25; i++) {
          const ids = startingBackgrounds(input, 60, lib, { avoid: new Set(retired), seed: `seed ${i}` });
          for (const id of ids) expect(RETIRED_BACKGROUNDS.has(id), id).toBe(false);
        }
      }
      // A ranked list that still names them (an old stored suggestion) does not bring them back.
      expect(defaultBackgrounds([...retired, "clinic-13"], 60, stale).some((id) => RETIRED_BACKGROUNDS.has(id))).toBe(false);
    }
  });
});

describe("the dental list and the fallback hold approved photos only", () => {
  it("every fallback and any-topic photo is in DENTAL_PHOTOS, and the fallback opens on the treatment room", () => {
    expect(DENTAL_FALLBACK[0]).toBe("clinic-01");
    for (const id of [...DENTAL_FALLBACK, ...ANY_TOPIC_PHOTOS]) expect(DENTAL_PHOTOS.has(id), id).toBe(true);
    for (const id of DENTAL_PHOTOS) expect(category(id), id).toBeDefined();
    // The treatment's own objects stay behind their own topic.
    for (const id of ["aligners-02", "aligners-03"]) expect(ANY_TOPIC_PHOTOS).not.toContain(id);
    // The cut-crystal whitening tray is no longer a default (ambiguous since the ad gate review).
    expect(DENTAL_PHOTOS.has("whitening-01")).toBe(false);
  });

  it("a brushing video opens on a toothbrush, not on the children's toothbrushes a weak match pulled into the ranking", () => {
    // "kinder to your gums" hits the German stem "kinder" (children); the first dental photo of the ranking is a toothbrush.
    const input = { topic: "Brushing too hard . Can I brush too hard?", plan: { voiceover: { text: "Gentle circles with soft bristles are kinder to your gums." } }, service: "Check-ups", language: "en" };
    for (const seed of ["s", "Sample Dental|2026-11-23", "Sample Dental|2026-11-30"]) {
      const ids = startingBackgrounds(input, 30, undefined, { avoid: new Set(["hygiene-01", "hygiene-13"]), seed });
      expect(ids[0], seed).toMatch(/^hygiene-/);
    }
  });
});

/**
 * Round 3 (2026-12-02): 17 real stock photos (Pexels), approved by an
 * independent full-size review with rules of its own: one room and one brush
 * set photographed several ways (at most one of each per video), a dark photo
 * that never opens a video and comes at most once a week, and a real
 * practice's room that must never sit under words presenting it as the
 * clinic's own (KM-67). A second independent review of the samples made with
 * them added: never a stock room in the last slot (behind the sign-off with
 * the clinic's logo and name), one treatment room per video, one
 * mirror-and-probe photo, no instrument close-up behind whitening,
 * dental-anxiety or children's videos, whole words for the premises phrases.
 */
describe("round 3 stock photos: sets, the opening photo, once a week, stock rooms (KM-67)", () => {
  const SEEDS = Array.from({ length: 60 }, (_, i) => `Sample Dental|week ${i}`);
  const clinicTopic = { topic: "What happens at your dental appointment", service: "Check-ups", language: "en" };
  const cleaningTopic = { topic: "Professional cleaning: how often should tartar be removed?", service: "Hygienist cleaning", language: "en" };
  const brushing = { topic: "How to brush and floss properly", language: "en" };
  const INPUTS = [clinicTopic, cleaningTopic, brushing, { topic: "xyzzy" }, ...fixtures.map((f) => f.input)];
  const runs = () =>
    INPUTS.flatMap((input) => [
      startingBackgrounds(input, 30),
      startingBackgrounds(input, 60),
      ...SEEDS.map((seed) => startingBackgrounds(input, 30, undefined, { seed })),
      ...SEEDS.map((seed) => startingBackgrounds(input, 60, undefined, { seed, avoid: new Set(["clinic-01", "hygiene-01", "hygiene-13"]) })),
    ]);

  it("the rules name approved library photos only, and the renderer's never-open list is the engine's", () => {
    for (const id of [...PHOTO_SETS.flat(), ...STOCK_ROOMS, ...WIDE_ROOMS, ...NEVER_OPENS, ...ONCE_A_WEEK, ...Object.values(TOPIC_EXCLUSIONS).flatMap((x) => [...x])]) {
      expect(DENTAL_PHOTOS.has(id), id).toBe(true);
      expect(category(id), id).toBeDefined();
    }
    expect([...NOT_OPENING_BACKGROUND_IDS].sort()).toEqual([...NEVER_OPENS].sort());
    for (const id of WIDE_ROOMS) expect(STOCK_ROOMS.has(id), id).toBe(true);
    expect([...STOCK_ROOMS].sort()).toEqual(["clinic-40", "clinic-41", "clinic-42", "clinic-43"]);
    expect(PHOTO_SETS[0]).toEqual(["clinic-01", ...STOCK_ROOMS]);
    expect(PHOTO_SETS[1]).toEqual(["hygiene-42", "hygiene-43", "hygiene-44"]);
    expect(PHOTO_SETS[2]).toEqual(["cleaning-41", "cleaning-42"]);
  });

  it("a video shows at most one photo of each set (one treatment room, one brush set, one mirror and probe)", () => {
    // A ranked list full of one room and one brush set: one of each, topped up from the fallback, whose
    // treatment room clinic-01 would be a second room.
    expect(defaultBackgrounds(["clinic-40", "clinic-41", "clinic-42", "hygiene-42", "hygiene-43", "clinic-13"], 60)).toEqual(["hygiene-42", "clinic-40", "clinic-13", "hygiene-13"]);
    // The same mirror and probe on blue and on black: one of them.
    expect(defaultBackgrounds(["cleaning-41", "cleaning-42", "cleaning-40"], 30)).toEqual(["cleaning-41", "cleaning-40", "clinic-01"]);
    for (const ids of runs()) for (const set of PHOTO_SETS) expect(ids.filter((id) => set.includes(id)).length, ids.join(" ")).toBeLessThanOrEqual(1);
  });

  it("cleaning-42 (dark) never opens a video, and alone it is not used at all", () => {
    expect(defaultBackgrounds(["cleaning-42", "cleaning-40"], 30)).toEqual(["cleaning-40", "cleaning-42", "clinic-01"]);
    const lib = [{ id: "cleaning-42", category: "cleaning", tags: [], luminance: 0.09 }];
    expect(defaultBackgrounds(["cleaning-42"], 30, lib)).toEqual([]);
    let seen = 0;
    for (const ids of runs()) {
      expect(NEVER_OPENS.has(ids[0]), ids.join(" ")).toBe(false);
      if (ids.includes("cleaning-42")) seen++;
    }
    expect(seen).toBeGreaterThan(0); // it is used, just never first
  });

  it("cleaning-42 comes at most once a week: once in the clinic's recent photos it is left out, not only put last", () => {
    for (const input of INPUTS)
      for (const seed of SEEDS) {
        const ids = startingBackgrounds(input, 60, undefined, { seed, avoid: new Set(["cleaning-42"]) });
        expect(ids, `${input.topic} ${seed}`).not.toContain("cleaning-42");
        expect(ids).toHaveLength(4);
      }
    // Everything else avoided too: the count holds without it.
    const all = new Set([...DENTAL_PHOTOS]);
    expect(startingBackgrounds(cleaningTopic, 30, undefined, { seed: "s", avoid: all })).not.toContain("cleaning-42");
    expect(startingBackgrounds(cleaningTopic, 30, undefined, { seed: "s", avoid: all })).toHaveLength(3);
  });

  it("a wide stock room opens a video only when nothing else can: a close-up makes the hook", () => {
    expect(defaultBackgrounds(["clinic-41", "clinic-44", "hygiene-13"], 30)).toEqual(["clinic-44", "clinic-41", "hygiene-13"]);
    // clinic-42 is the same room as clinic-41: the set rule keeps one of them, and a toothbrush opens.
    expect(defaultBackgrounds(["clinic-41", "clinic-42", "hygiene-13"], 30)).toEqual(["hygiene-13", "clinic-41", "clinic-13"]);
    // Nothing else to open with: the room opens; it never closes a video, but alone, with nothing to take the last
    // slot instead, it stays rather than leave the video without a photo.
    const lib = [{ id: "clinic-41", category: "clinic", tags: [], luminance: 0.7 }, { id: "cleaning-42", category: "cleaning", tags: [], luminance: 0.09 }];
    expect(defaultBackgrounds(["clinic-41", "cleaning-42"], 30, lib)).toEqual(["clinic-41", "cleaning-42"]);
    expect(defaultBackgrounds(["clinic-41"], 30, lib.slice(0, 1))).toEqual(["clinic-41"]);
    // With another photo to open on, the room would only close the video: it is left out.
    const two = [lib[0], { id: "hygiene-13", category: "hygiene", tags: [], luminance: 0.6 }];
    expect(defaultBackgrounds(["clinic-41"], 30, two)).toEqual(["hygiene-13"]);
    expect(defaultBackgrounds(["clinic-43", "clinic-13"], 30)).toEqual(["clinic-13", "clinic-43", "hygiene-13"]);
    for (const ids of runs()) expect(WIDE_ROOMS.has(ids[0]), ids.join(" ")).toBe(false);
  });

  it("KM-67: words that speak for the clinic's own premises are recognised in every pipeline language", () => {
    const own = [
      "Come and see us at our clinic.",
      "In our practice the hygienist does it.",
      "Kliniğimizde ilk muayene ücretsiz değildir.",
      "In unserer Praxis dauert das 30 Minuten.",
      "En nuestra clínica lo hacemos así.",
      "Au cabinet, notre cabinet vous reçoit.",
      "Nel nostro studio lo facciamo così.",
      "Na nossa clínica fazemos assim.",
      "W naszym gabinecie robimy to tak.",
      "当院では対応しています。",
      "في عيادتنا نفعل ذلك.",
    ];
    for (const topic of own) expect(speaksForPremises({ topic }), topic).toBe(true);
    const plain = [
      "Ask your dentist at your next check-up.", "What happens at your dental appointment", "Diş hekiminize sorun.", "Fragen Sie Ihre Zahnärztin.", "hour", "tour of the mouth",
      // Whole words, and no phrase that is also ordinary speech (independent review, 2026-12-02).
      "Here at home, brush twice a day.", "At our age the gums recede a little.", "Our clinical guidelines say so.",
      "Kamień zbiera się u nasady zęba.", "Próchnica u nastolatków.", "Unsere Praxisempfehlung: zweimal täglich.",
    ];
    for (const topic of plain) expect(speaksForPremises({ topic }), topic).toBe(false);
    // The scenes and the narration count too, not only the topic.
    expect(speaksForPremises({ topic: "Check-ups", plan: { scenes: [{ kind: "cta", text: "Visit us for a check-up." }] } })).toBe(true);
    expect(speaksForPremises({ topic: "Check-ups", plan: { voiceover: { text: "Bei uns geht das schnell." } } })).toBe(true);
    // A whole phrase still counts before punctuation, at the end, and in Polish, Japanese and Arabic.
    for (const topic of ["Zapraszamy: u nas to szybkie.", "Tak jest u nas", "Come and see us!", "当院では", "بعيادتنا"]) expect(speaksForPremises({ topic }), topic).toBe(true);
  });

  it("KM-67: a video that speaks for the clinic's premises never starts with a stock room; one that does not may", () => {
    const ours = { ...clinicTopic, plan: { scenes: [{ kind: "cta", text: "Come and see us at our clinic." }] } };
    // A check-up video opens on clinic-01; the clinic used it lately, so a stock room takes the one room slot.
    expect(startingBackgrounds(clinicTopic, 60, undefined, { seed: "s", avoid: new Set(["clinic-01"]) }).some((id) => STOCK_ROOMS.has(id))).toBe(true);
    for (const seconds of [30, 60]) {
      expect(startingBackgrounds(ours, seconds).some((id) => STOCK_ROOMS.has(id))).toBe(false);
      for (const seed of SEEDS) {
        const ids = startingBackgrounds(ours, seconds, undefined, { seed, avoid: new Set(["clinic-01", "clinic-13"]) });
        expect(ids.some((id) => STOCK_ROOMS.has(id)), ids.join(" ")).toBe(false);
        expect(ids).toHaveLength(seconds >= 45 ? 4 : 3);
      }
    }
  });

  it("the reviewer's topics: instruments open a cleaning video, the room shots stay behind clinic topics", () => {
    expect(category(startingBackgrounds(cleaningTopic, 30)[0])).toBe("cleaning");
    for (const id of STOCK_ROOMS) expect(ANY_TOPIC_PHOTOS).not.toContain(id);
    for (const id of ["hygiene-43", "hygiene-46"]) expect(ANY_TOPIC_PHOTOS).not.toContain(id);
    for (const id of ["clinic-44", "clinic-46", "cleaning-40", "cleaning-41", "cleaning-42", "hygiene-42", "hygiene-44", "hygiene-45"])
      expect(ANY_TOPIC_PHOTOS).toContain(id);
    // Retired by the second review: the dropper bottle and charcoal bristles, the "salt shaker" floss, the C8+ unit.
    for (const id of ["hygiene-40", "hygiene-41", "clinic-45"]) {
      expect(RETIRED_BACKGROUNDS.has(id), id).toBe(true);
      expect(ANY_TOPIC_PHOTOS, id).not.toContain(id);
      expect(DENTAL_PHOTOS.has(id), id).toBe(false);
    }
  });

  /** The reviewer's probe: these topics, 60 seeds, 30 s and 50 s, without and with a clinic's recent photos to avoid. */
  const PROBE: [SuggestInput, string[]][] = [
    [{ topic: "Coffee after whitening", service: "Teeth whitening", language: "en" }, ["whitening"]],
    [{ topic: "Whitening myths, busted", language: "en" }, ["whitening"]],
    [{ topic: "Bleaching: Mythen im Check", service: "Bleaching", language: "de" }, ["whitening"]],
    [{ topic: "Biały uśmiech na ślub? Wybielanie warto zaplanować wcześniej", language: "pl" }, ["whitening"]],
    [{ topic: "Dental anxiety: what helps", language: "en" }, ["calm"]],
    [{ topic: "Was hilft gegen Angst beim Zahnarzt?", language: "de" }, ["calm"]],
    [{ topic: "歯医者が怖い方へ", language: "ja" }, ["calm"]],
    [{ topic: "Kids' first toothbrush", service: "Kids' dentistry", language: "en" }, ["kids"]],
    [{ topic: "Pierwsza wizyta dziecka u dentysty", language: "pl" }, ["kids"]],
    [{ topic: "Asoma el primer diente: ¿ya lo cepillas?", language: "es" }, ["kids"]],
    [{ topic: "What happens at a check-up", service: "Check-ups", language: "en" }, []],
    [{ topic: "Was passiert bei der Kontrolle?", language: "de" }, []],
    [{ topic: "¿Qué pasa en una revisión?", language: "es" }, []],
    [{ topic: "Kontrol muayenesinde neler olur?", language: "tr" }, []],
    [{ topic: "Professional cleaning: how often should tartar be removed?", service: "Hygienist cleaning", language: "en" }, []],
    [{ topic: "İmplant tedavisinin aşamaları", service: "İmplant", language: "tr" }, []],
    [{ topic: "Bleeding gums: when to come in", language: "en" }, []],
    [{ topic: "The right way to brush", language: "en" }, []],
  ];
  const AVOID = new Set(["clinic-01", "hygiene-01", "hygiene-13", "clinic-13", "hygiene-26", "hygiene-29"]);
  const probe = (input: SuggestInput) =>
    [undefined, AVOID].flatMap((avoid) =>
      [30, 50].flatMap((seconds) => SEEDS.map((seed) => ({ seconds, ids: startingBackgrounds(input, seconds, undefined, { seed, ...(avoid ? { avoid: new Set(avoid) } : {}) }) }))),
    );

  it("the topics a photo is kept from are found by name or by what the video is mostly about, in every language", () => {
    for (const [input, topics] of PROBE) expect(videoTopics(input), input.topic).toEqual(topics);
    // A cleaning video that mentions coffee stains in passing is still a cleaning video.
    expect(videoTopics({ topic: "Tartar and coffee stains: what a cleaning removes", service: "Hygienist cleaning", language: "en" })).toEqual([]);
    // The service alone is enough.
    expect(videoTopics({ topic: "Your questions answered", service: "Diş beyazlatma", language: "tr" })).toEqual(["whitening"]);
    expect([...excludedPhotos({ topic: "Kids' first toothbrush" })].sort()).toEqual([...INSTRUMENT_PHOTOS, "hygiene-45"].sort());
    // A check-up is no strong signal for instruments (KM-99): check-up words lean to cleaning, they do not name it.
    expect([...excludedPhotos({ topic: "Was passiert bei der Kontrolle?" })].sort()).toEqual(Object.keys(ONLY_FOR).sort());
  });

  it("no instrument close-up behind a whitening, dental-anxiety or children's video, no hygiene-45 behind a children's one, and every video still fills", () => {
    let runs = 0;
    for (const [input, topics] of PROBE) {
      const kept = new Set(topics.flatMap((t) => [...TOPIC_EXCLUSIONS[t]]));
      const seen = new Set<string>();
      for (const { seconds, ids } of probe(input)) {
        runs++;
        expect(ids, `${input.topic} ${seconds}s`).toHaveLength(seconds >= 45 ? 4 : 3);
        for (const id of ids) {
          expect(kept.has(id), `${input.topic}: ${ids.join(" ")}`).toBe(false);
          seen.add(id);
        }
      }
      // No pool so small that a week repeats one look: at least six photos across the probe.
      expect(seen.size, input.topic).toBeGreaterThanOrEqual(6);
    }
    expect(runs).toBe(PROBE.length * 240);
    // A cleaning video keeps its instruments; with every dental photo avoided the count still holds.
    expect(startingBackgrounds(PROBE[14][0], 30).some((id) => INSTRUMENT_PHOTOS.has(id))).toBe(true);
    for (const [input] of PROBE) expect(startingBackgrounds(input, 50, undefined, { seed: "s", avoid: new Set(DENTAL_PHOTOS) }), input.topic).toHaveLength(4);
  });

  it("the renderer's stock-room list is the engine's (shownPhotos never ends a clinic's own order on one)", () => {
    expect([...STOCK_ROOM_BACKGROUND_IDS].sort()).toEqual([...STOCK_ROOMS].sort());
  });

  /**
   * KM-99 (second independent review, 2026-12-02): the topic exclusions depended on stems, and these titles, with a
   * realistic script, got a drill (clinic-44/46) or the tray (cleaning-40) in 200 of 200 weeks and in the live
   * preview. Now an allow-list (ONLY_FOR) decides, and the stems know these words too. The last seven (third review)
   * got one through the script's leading category: check-up words lean to cleaning, and "nervios" matched the
   * root-canal "nervio"; now only the service or the title opens the allow-list.
   */
  const MISSED: [string, string, string, string[], string?][] = [
    ["calm", "en", "Scared of the dentist? You're not alone", ["Feeling scared before a dental visit is common.", "Tell the team how you feel.", "Agree on a stop signal.", "Short visits can help you build trust."]],
    ["calm", "en", "Dental phobia: small steps that help", ["Dental phobia keeps many people away for years.", "Start with a check-up only.", "Agree on a stop signal.", "Bring headphones if it helps."]],
    ["calm", "en", "Worried about your next dental visit?", ["Many adults feel worried before a visit.", "Tell the team at the start.", "Ask what each step will feel like.", "You can take breaks."]],
    ["calm", "de", "Zahnarztangst: Was wirklich hilft", ["Viele Erwachsene gehen ungern zum Zahnarzt.", "Sagen Sie dem Team, wie es Ihnen geht.", "Vereinbaren Sie ein Handzeichen für eine Pause.", "Kurze Termine können Vertrauen aufbauen."]],
    ["calm", "pl", "Lęk przed dentystą – od czego zacząć?", ["Lęk przed dentystą jest częsty.", "Powiedz zespołowi, co czujesz.", "Ustalcie znak przerwy.", "Krótka pierwsza wizyta może pomóc."]],
    ["calm", "ja", "歯医者が苦手な方へ", ["歯医者が苦手な方は少なくありません。", "最初に気持ちを伝えてください。", "手を挙げる合図を決めましょう。", "短い予約から始めることもできます。"]],
    ["whitening", "en", "How to get whiter teeth safely", ["Store kits and dentist treatments differ.", "Gels can make teeth sensitive for a while.", "Your dentist checks fillings and enamel first.", "Ask which option fits your teeth."]],
    ["whitening", "de", "Zahnaufhellung: Was Sie vorher wissen sollten", ["Vor der Behandlung prüft die Zahnärztin Füllungen und Zahnfleisch.", "Empfindliche Zähne sind danach häufig.", "Das hält meist einige Tage an.", "Fragen Sie in Ihrer Praxis nach der passenden Methode."]],
    ["whitening", "ja", "歯を白くしたい人へ", ["歯の色が気になる方へ。", "市販品と歯科医院の方法は違います。", "しみることがありますが多くは一時的です。", "まずは歯科医院で相談しましょう。"]],
    ["whitening", "ar", "أسنان بيضاء بطريقة آمنة", ["الأسنان البيضاء هدف شائع.", "المنتجات المنزلية تختلف عن العيادة.", "قد تحدث حساسية مؤقتة.", "اسأل طبيب أسنانك أولاً."]],
    ["kids", "ja", "こどもの歯みがき、何歳から？", ["歯が生えたら歯みがきを始めましょう。", "仕上げみがきは保護者が行います。", "フッ素について歯科医院で相談を。", "楽しく続けることが大切です。"]],
    ["kids", "ja", "赤ちゃんの最初の歯", ["最初の歯は生後6か月ごろに生えることが多いです。", "ガーゼでやさしく拭きます。", "1歳までに一度歯科医院へ。", "気になることは歯科医院で相談を。"]],
    ["kids", "en", "Halloween candy and your child's teeth", ["Halloween means a lot of candy.", "Sticky sweets stay on teeth longer.", "Eat treats with a meal, then brush.", "Ask your dentist about sealants."]],
    ["calm", "es", "¿Nervios antes de ir al dentista?", ["Sentir nervios antes de la consulta es normal.", "Cuéntale al equipo cómo te sientes.", "Acordad una señal para parar.", "Las visitas cortas ayudan a ganar confianza."], "Odontología general"],
    ["calm", "fr", "Nerveux avant le dentiste ?", ["Être nerveux avant un rendez-vous est fréquent.", "Dites à l'équipe ce que vous ressentez.", "Convenez d'un signe pour faire une pause.", "Une première visite courte peut aider."], "Soins dentaires"],
    ["calm", "fr", "Vous redoutez la visite chez le dentiste ?", ["Beaucoup d'adultes redoutent la visite.", "Dites à l'équipe ce que vous ressentez.", "Convenez d'un signe pour faire une pause.", "Une visite courte, puis une autre visite."], "Soins dentaires"],
    ["calm", "en", "Gag reflex? Your check-up can still be easy", ["Many people gag during a check-up.", "Tell the team before the check-up starts.", "Breathing through your nose helps.", "Short check-ups are fine."], "Check-ups"],
    ["kids", "en", "Your little one's first check-up", ["The first check-up is short and friendly.", "Sit with them in the chair.", "Praise them afterwards.", "Ask about fluoride varnish at the check-up."], "Check-ups"],
    ["kids", "fr", "Première visite chez le dentiste : la préparer avec votre petit", ["La première visite est courte.", "Parlez-lui de la visite avec des mots simples.", "Restez à côté de lui.", "Félicitez-le après la visite."], "Soins dentaires"],
    ["calm", "en", "Nerves before the dentist? Here is what helps", ["Lots of adults feel shaky before a visit.", "Say how you feel when you arrive.", "Slow breathing settles the body.", "Short visits build trust."], "General dentistry"],
    ["calm", "en", "Steady your nerves before your appointment", ["Your heart may race when you book.", "Tell the receptionist you feel tense.", "Choose a quiet morning slot.", "Bring headphones and music."], "Check-ups"],
    ["calm", "en", "Lost your nerve at the last visit?", ["It happens to many adults.", "Tell the team what went wrong.", "Agree on a stop signal.", "Start again with a short visit."], "General dentistry"],
    ["calm", "en", "First-visit nerves: what helps", ["New patients often feel uneasy.", "Tell the team how you feel.", "Ask what each step will feel like.", "You can take breaks."], "General dentistry"],
    ["calm", "fr", "Les nerfs à vif avant le dentiste ?", ["Avoir les nerfs à vif avant un rendez-vous est courant.", "Parlez-en à l'équipe.", "Respirez lentement par le nez.", "Un rendez-vous court peut aider."], "Soins dentaires"],
    ["calm", "pl", "Nerwowo przed wizytą u dentysty?", ["Wiele osób denerwuje się przed wizytą.", "Powiedz zespołowi, jak się czujesz.", "Umówcie się na znak do przerwy.", "Krótkie wizyty budują zaufanie."], "Stomatologia zachowawcza"],
    ["calm", "pl", "Nerwy przed wizytą? To normalne", ["Nerwy przed wizytą zna wiele osób.", "Powiedz zespołowi, co czujesz.", "Ustalcie znak przerwy.", "Krótka wizyta może pomóc."], "Przegląd"],
    ["calm", "ja", "神経質な方の歯医者の受け方", ["待合室でドキドキするのは自然なことです。", "気持ちをスタッフに伝えましょう。", "合図を決めておきましょう。", "短い予約から始められます。"], "一般歯科"],
    ["calm", "ar", "هل تشعر بالعصبية قبل زيارة طبيب الأسنان؟", ["يشعر كثير من البالغين بالتوتر قبل الموعد.", "أخبر الفريق بما تشعر به.", "اتفقوا على إشارة للتوقف.", "الزيارات القصيرة تبني الثقة."], "طب الأسنان العام"],
    ["calm", "ar", "العصبية قبل زيارة طبيب الأسنان", ["العصبية قبل الموعد أمر شائع.", "أخبر الفريق بما تشعر به.", "تنفس ببطء.", "ابدأ بزيارة قصيرة."], "فحص دوري"],
    ["whitening", "en", "Brighter smile for the wedding? Start with a check-up", ["A brighter smile starts with a check-up.", "The dentist checks fillings first.", "Then you choose a method.", "Book the check-up early."], "Check-ups"],
  ];
  const missedInput = (title: string, lang: string, lines: string[], service?: string): SuggestInput => ({
    plan: { title, scenes: [{ kind: "hook", text: lines[0] }, ...lines.slice(1).map((t) => ({ kind: "statement", text: t }))], voiceover: { text: lines.join(" ") } },
    topic: `${title} . ${title} . ${lines[0]}`,
    service,
    language: lang,
  });

  it("KM-99: titles the stems used to miss get no instrument (and a children's one no hygiene-45), in the preview and in 200 weeks", () => {
    const seeds = Array.from({ length: 200 }, (_, i) => `Clinic ${i}|2027-01-${String((i % 28) + 1).padStart(2, "0")}`);
    for (const [topic, lang, title, lines, service] of MISSED) {
      const input = missedInput(title, lang, lines, service);
      // The stems find them now…
      expect(videoTopics(input), title).toContain(topic);
      // …and the allow-list keeps the drill away even if they did not: neither the service nor the title names
      // scaling, implants or root canal, whatever the script leans to.
      expect([...strongTopics(input)].filter((t) => INSTRUMENT_TOPICS.has(t)), title).toEqual([]);
      const kept = new Set([...INSTRUMENT_PHOTOS, ...(topic === "kids" ? ["hygiene-45"] : [])]);
      const runs = [30, 60].flatMap((seconds) => [
        startingBackgrounds(input, seconds),
        ...seeds.map((seed) => startingBackgrounds(input, seconds, undefined, { avoid: new Set(), seed })),
        ...seeds.slice(0, 40).map((seed) => startingBackgrounds(input, seconds, undefined, { avoid: new Set(["clinic-01", "hygiene-01", "hygiene-13", "clinic-13"]), seed })),
      ]);
      for (const ids of runs) {
        expect(ids.filter((id) => kept.has(id)), `${title}: ${ids.join(" ")}`).toEqual([]);
        expect(ids.length, title).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("fails safe: without a sensitive topic, an instrument is out unless the service or the title names its treatment", () => {
    // Every input the tests know of, plus generic ones whose script leans to cleaning or root canal without naming it.
    const generic: SuggestInput[] = [
      { topic: "What happens at a check-up", service: "Check-ups", plan: { scenes: [{ kind: "statement", text: "At the check-up the dentist looks at plaque, tartar and gums." }] } },
      { topic: "Was passiert bei der Kontrolle?", plan: { scenes: [{ kind: "statement", text: "Bei der Kontrolle sieht die Zahnärztin nach Zahnstein und Belag." }] } },
      { topic: "Toothache at night: what to do", service: "General dentistry", plan: { scenes: [{ kind: "statement", text: "Pain when lying down is common; a nerve can be inflamed." }] } },
      { topic: "Wisdom tooth pain", service: "Oral surgery" },
      { topic: "Dentist visit tips" },
      { topic: "Zzz qqq" },
    ];
    const inputs = [...generic, ...fixtures.map((f) => f.input as SuggestInput), ...PROBE.map(([i]) => i), ...MISSED.map(([, l, t, lines, sv]) => missedInput(t, l, lines, sv))];
    let open = 0;
    let closed = 0;
    let sensitive = 0;
    // Inputs whose topic names a treatment on purpose (e.g. an implant video for anxious patients) are left out.
    const namedTreatments = ["mplant", "leaning", "olish", "anal", "Wurzel", "Implant"];
    for (const input of inputs) {
      if (videoTopics(input).length) {
        // A whitening, anxiety or children's input: its everyday words never name a treatment ("nerves", "nerfs",
        // "nerwy", 神経質, العصبية are not the root-canal nerve), so no strong signal opens the instruments.
        if (!input.service && ![...namedTreatments].some((w) => (input.topic ?? "").includes(w))) {
          expect([...strongTopics(input)].filter((t) => INSTRUMENT_TOPICS.has(t)), `${input.topic}`).toEqual([]);
          sensitive++;
        }
        continue;
      }
      const strong = [...strongTopics(input)].some((t) => INSTRUMENT_TOPICS.has(t));
      const ex = excludedPhotos(input);
      for (const id of INSTRUMENT_PHOTOS) expect(ex.has(id), `${input.topic} (${input.service ?? "no service"}): ${id}`).toBe(!strong);
      if (strong) open++;
      else closed++;
    }
    expect(open).toBeGreaterThan(0);
    expect(sensitive).toBeGreaterThanOrEqual(20);
    expect(closed).toBeGreaterThanOrEqual(generic.length);
    // The generic ones, by name: check-up words, pain words and a nerve in the script never open it.
    for (const input of generic) for (const id of INSTRUMENT_PHOTOS) expect(excludedPhotos(input).has(id), `${input.topic}: ${id}`).toBe(true);
    // A strong signal does: the service, or the treatment named in the title.
    for (const input of [
      { topic: "Your questions answered", service: "Hygienist cleaning" },
      { topic: "Deep cleaning for gum disease", service: "Periodontal therapy" },
      { topic: "Teeth cleaning: what to expect" },
      { topic: "Scale and polish: what happens" },
      { topic: "Zahnimplantate: Ablauf" },
      { topic: "Wurzelbehandlung: Was passiert?" },
      { topic: "Root canal treatment: what happens" },
      { topic: "İmplant tedavisinin aşamaları" },
    ] as SuggestInput[])
      for (const id of INSTRUMENT_PHOTOS) expect(excludedPhotos(input).has(id), `${input.topic}: ${id}`).toBe(false);
    // "nervous", "nerveux", "nervios", "nervös" are not the root-canal nerve; "Nerv" and "nervio" as words are.
    for (const t of ["Nervous before the dentist", "Nerveux avant le rendez-vous", "Los nervios antes de la cita", "Nervös vor dem Termin"]) {
      expect(strongTopics({ topic: t }).has("rootcanal"), t).toBe(false);
      expect(videoTopics({ topic: t }), t).toContain("calm");
    }
    for (const t of ["Der Nerv im Zahn", "El nervio del diente"]) expect(strongTopics({ topic: t }).has("rootcanal"), t).toBe(true);
  });

  it("a sensitive topic in the title wins over a treatment; in the hook or the script alone it does not", () => {
    const sp = ["Don't worry: a scale and polish is quick.", "The hygienist removes hard deposits.", "Your teeth are smoothed afterwards.", "Most people need it every six months."];
    const withService = missedInput("Scale and polish: what happens", "en", sp, "Scale & polish");
    const titleOnly = missedInput("Scale and polish: what happens", "en", sp);
    expect(videoTopics(withService)).toContain("calm"); // "worry" in the hook
    for (const input of [withService, titleOnly]) for (const id of INSTRUMENT_PHOTOS) expect(excludedPhotos(input).has(id), id).toBe(false);
    const calmTitle = missedInput("Nervous about your scale and polish?", "en", sp, "Scale & polish");
    for (const id of INSTRUMENT_PHOTOS) expect(excludedPhotos(calmTitle).has(id), id).toBe(true);
    for (const id of INSTRUMENT_PHOTOS) expect(excludedPhotos({ topic: "Implants for anxious patients", service: "Dental implants" }).has(id), id).toBe(true);
    // Calm words in an implant script (anaesthesia "keeps you comfortable") are weak: the implant keeps its instruments.
    const implant = missedInput("Dental implants: the steps", "en", ["An implant replaces a missing root.", "Modern anaesthesia keeps you comfortable and relaxed.", "It heals into the bone.", "A calm, step-by-step process."], "Dental implants");
    for (const id of INSTRUMENT_PHOTOS) expect(excludedPhotos(implant).has(id), id).toBe(false);
    // The perio case: deep cleaning under a periodontal service gets its instruments, in a week too.
    const perio = missedInput("Deep cleaning for gum disease", "en", ["Deep cleaning goes below the gumline.", "It treats gum disease early.", "Numbing keeps it comfortable.", "Good brushing keeps the result."], "Periodontal therapy");
    expect(startingBackgrounds(perio, 50).some((id) => INSTRUMENT_PHOTOS.has(id))).toBe(true);
    // hygiene-45 (charcoal-looking bristles, a big dollop) only behind brushing, cleaning, sensitivity and breath videos.
    expect(excludedPhotos({ topic: "How to brush properly" }).has("hygiene-45")).toBe(false);
    expect(excludedPhotos({ topic: "Teeth whitening and enamel" }).has("hygiene-45")).toBe(true);
    expect(excludedPhotos({ topic: "Halloween" }).has("hygiene-45")).toBe(true);
    // Spanish "bebe" is also "drinks": it keeps photos away (title only) but does not rank children's photos.
    expect(videoTopics({ topic: "Los primeros dientes de tu bebé" })).toContain("kids");
    expect(suggestBackgrounds({ topic: "Café: si bebe café, enjuague con agua" }).slice(0, 4).some((id) => id.startsWith("kids-"))).toBe(false);
    // Polish "białko" (protein) is not white teeth; Arabic white spots are not whitening.
    expect(videoTopics({ topic: "Białko w diecie a zęby" })).not.toContain("whitening");
    expect(videoTopics({ topic: "بقع بيضاء على الأسنان" })).not.toContain("whitening");
    expect(videoTopics({ topic: "Białe zęby przed ślubem" })).toContain("whitening");
  });

  it("the published samples keep their picks: instruments behind the tartar, cleaning and implant samples", () => {
    const tartar = { topic: "Diş taşı temizliği", service: "Diş taşı temizliği", language: "tr" };
    const implant = { topic: "İmplant tedavisinin aşamaları", service: "İmplant", language: "tr" };
    // Each with the photos its rendered sample shows (sample-photos.json): all allowed for its topic.
    const samples: [SuggestInput, string[]][] = [
      [tartar, ["cleaning-40", "cleaning-41"]],
      [implant, ["clinic-44", "clinic-46"]],
      [{ topic: "Limpieza dental profesional", service: "Limpieza dental", language: "es" }, ["cleaning-40", "cleaning-41"]],
      [{ topic: "Le détartrage", service: "Détartrage", language: "fr" }, ["hygiene-45", "cleaning-41", "cleaning-40"]],
    ];
    for (const [input, shown] of samples) {
      const weeks = SEEDS.map((seed) => startingBackgrounds(input, 60, undefined, { seed }));
      expect(weeks.some((ids) => ids.some((id) => INSTRUMENT_PHOTOS.has(id))), input.topic).toBe(true);
      for (const id of shown) expect(excludedPhotos(input).has(id), `${input.topic}: ${id}`).toBe(false);
    }
  });

  it("KM-67: a stock room never closes a video, where the sign-off shows the clinic's logo and name", () => {
    // Ranked last: it trades places with the photo before it, never with the opener.
    expect(defaultBackgrounds(["hygiene-13", "clinic-13", "clinic-42"], 30)).toEqual(["hygiene-13", "clinic-42", "clinic-13"]);
    expect(defaultBackgrounds(["clinic-44", "clinic-42"], 60)).toEqual(["clinic-44", "clinic-42", "hygiene-13", "clinic-13"]);
    // The reviewer found 60 of 120 check-up and anxiety videos ending on clinic-40; now none, in any probe topic or run.
    for (const [input] of PROBE) for (const { ids } of probe(input)) expect(STOCK_ROOMS.has(ids[ids.length - 1]), `${input.topic}: ${ids.join(" ")}`).toBe(false);
    for (const ids of runs()) expect(STOCK_ROOMS.has(ids[ids.length - 1]), ids.join(" ")).toBe(false);
  });

  it("one treatment room per video: never clinic-01 with a stock room, never two mirror-and-probe photos", () => {
    for (const [input] of PROBE)
      for (const { ids } of probe(input)) {
        expect(ids.filter((id) => PHOTO_SETS[0].includes(id)).length, ids.join(" ")).toBeLessThanOrEqual(1);
        expect(ids.filter((id) => PHOTO_SETS[2].includes(id)).length, ids.join(" ")).toBeLessThanOrEqual(1);
      }
  });
});
