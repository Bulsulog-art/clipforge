import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import fixtures from "./fixtures.json";
import { BACKGROUND_LIBRARY } from "./library";
import { INSTRUMENT_PHOTOS, backgroundSrc, defaultBackgrounds, startingBackgrounds, suggestBackgrounds, videoTopics, type SuggestInput } from "./suggest";

/**
 * The browser preview ranks photos with this copy of the worker's engine
 * (worker/src/dentvid/backgrounds). Same fixtures, same answers — and, in the
 * monorepo, the same source.
 */
describe("suggestBackgrounds (web copy): shared fixtures", () => {
  for (const f of fixtures) {
    it(f.name, () => {
      expect(suggestBackgrounds(f.input, f.count)).toEqual(f.expected);
    });
  }
});

/**
 * A week's options (the worker's produceWeek passes them; the live preview
 * does not): the same answers as the worker's suggest.test.ts, so the two
 * copies rotate a week identically.
 */
describe("defaultBackgrounds / startingBackgrounds with a week's options (web copy)", () => {
  const implant = { topic: "İmplant tedavisinin aşamaları", service: "İmplant", language: "tr" };
  const brushing = { topic: "How to brush and floss properly", language: "en" };

  it("without options: the live preview's list, unchanged", () => {
    expect(startingBackgrounds(brushing, 60)).toEqual(["hygiene-01", "hygiene-13", "hygiene-26", "hygiene-29"]);
    // The treatment room first (KM-85: clinic-07, an office chair under a camera lens, is retired).
    expect(defaultBackgrounds([], 30)).toEqual(["clinic-01", "hygiene-13", "clinic-13"]);
  });

  it("avoids recent photos softly and rotates by the seed, exactly as the worker does", () => {
    expect(startingBackgrounds(brushing, 60, undefined, { avoid: new Set(["hygiene-01", "hygiene-13"]), seed: "x" })).toEqual(["hygiene-26", "hygiene-29", "hygiene-42", "hygiene-45"]);
    expect(startingBackgrounds(implant, 30, undefined, { avoid: new Set(["clinic-01", "hygiene-13"]), seed: "Sample Dental|2026-11-23" })).toEqual(["kids-01", "hygiene-26", "hygiene-29"]);
    expect(startingBackgrounds({ topic: "xyzzy" }, 30, undefined, { seed: "Sample Dental|2026-11-23" })).toEqual(["kids-01", "hygiene-26", "hygiene-29"]);
    expect(startingBackgrounds({ topic: "xyzzy" }, 30, undefined, { seed: "Sample Dental|2026-12-07" })).toEqual(["hygiene-42", "clinic-01", "hygiene-13"]);
    // The topic rules hold in the browser too: no instrument behind a whitening video, no stock room last.
    for (const seed of ["a", "b", "c", "d"]) {
      const ids = startingBackgrounds({ topic: "Coffee after whitening", service: "Teeth whitening", language: "en" }, 50, undefined, { seed });
      expect(ids.some((id) => ["cleaning-40", "cleaning-41", "cleaning-42", "clinic-44", "clinic-46"].includes(id)), ids.join(" ")).toBe(false);
      expect(ids).toHaveLength(4);
    }
  });
});

/**
 * KM-99 (second independent review, 2026-12-02): these titles, with a realistic script, got a drill or the
 * instrument tray in every week and in the live preview, because the stems missed their words. The web copy
 * (the live preview) must keep them away exactly as the worker does.
 */
describe("KM-99: no instrument behind an anxiety, whitening or children's video the stems used to miss (web copy)", () => {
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
    // Third review: these got a drill through the script's leading category (check-up words, "nervios" ~ "nervio").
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
  const seeds = Array.from({ length: 200 }, (_, i) => `Clinic ${i}|2027-01-${String((i % 28) + 1).padStart(2, "0")}`);
  for (const [topic, lang, title, lines, service] of MISSED) {
    it(title, () => {
      const input: SuggestInput = {
        plan: { title, scenes: [{ kind: "hook", text: lines[0] }, ...lines.slice(1).map((t) => ({ kind: "statement", text: t }))], voiceover: { text: lines.join(" ") } },
        topic: `${title} . ${title} . ${lines[0]}`,
        service,
        language: lang,
      };
      expect(videoTopics(input)).toContain(topic);
      const kept = new Set([...INSTRUMENT_PHOTOS, ...(topic === "kids" ? ["hygiene-45"] : [])]);
      for (const seconds of [30, 60]) {
        // The live preview (no week options) and 200 weeks.
        for (const ids of [startingBackgrounds(input, seconds), ...seeds.map((seed) => startingBackgrounds(input, seconds, undefined, { avoid: new Set(), seed }))])
          expect(ids.filter((id) => kept.has(id)), ids.join(" ")).toEqual([]);
      }
    });
  }
});

const here = path.resolve(__dirname);
const workerDir = path.resolve(here, "../../../../../worker/src/dentvid/backgrounds");

describe.runIf(fs.existsSync(workerDir))("web and worker copies are identical", () => {
  const read = (dir: string, f: string) => fs.readFileSync(path.join(dir, f), "utf8").replace(/from "(\.\/[^"]+)\.js"/g, 'from "$1"');
  for (const f of ["suggest.ts", "library.ts", "fixtures.json"]) {
    it(f, () => {
      expect(read(here, f)).toBe(read(workerDir, f));
    });
  }
});

describe("every library photo ships in public/", () => {
  it.each(BACKGROUND_LIBRARY.map((i) => i.id))("%s", (id) => {
    const file = path.resolve(here, "../../../../public", backgroundSrc(id).slice(1));
    expect(fs.statSync(file).size).toBeGreaterThan(20_000);
    expect(fs.statSync(file).size).toBeLessThanOrEqual(92 * 1024);
  });
});
