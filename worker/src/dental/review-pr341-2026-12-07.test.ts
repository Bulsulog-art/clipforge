/**
 * The independent review of PR #341 (2026-12-07): what it found and fixed.
 * docs/KNOWN_MISTAKES.md KM-163 to KM-170 (KM-170: KM-152, KM-157 and KM-160
 * revisited). No network and no paid calls.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { overHedged } from "./claims.js";
import { EXAMPLES } from "./examples.js";
import { GOLDEN_LANGUAGES, loadGolden } from "./golden.js";
import { enUrgencyWord, scanWorkerKnownMistakes } from "./known-mistakes-worker.js";
import { SPOKEN_CUES, voiceSlips } from "./narrate.js";
import { speechRate } from "./locale.js";
import { lengthProblem, NARRATION_SECONDS_HARD, narrationRange, pacingProblems, pacingStats } from "./pacing.js";
import { BRUSHING_PLAN, US_CLINIC } from "./pipeline-fake.js";
import type { ClinicProfile } from "./profile.js";
import { repeatedSentences } from "./repetition.js";
import type { Topic } from "./strategist.js";
import { calmFixNote, narrationLengthProblems, narrationProblems, scriptBriefParts, scriptProblems } from "./week.js";
import type { ScenePlan } from "../remotion/scene-plan.js";

const fixture = (name: string) => JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8")) as unknown;
const codes = (parts: Parameters<typeof scanWorkerKnownMistakes>[0], language = "tr") => [...new Set(scanWorkerKnownMistakes(parts, language).map((h) => h.code))];
const tr = (narration: string) => codes({ narration });
const en = (narration: string) => codes({ narration }, "en");
const words = (n: number, w = "kelime") => `${Array.from({ length: n }, () => w).join(" ")}.`;

// ---------------------------------------------------------------------------

describe("KM-168: the reference narrations the narrator is shown are inside the gate they teach", () => {
  /** What the narrator saw before this review: over the 480-character ceiling it was then asked to keep. */
  const BEFORE: Record<string, number> = {
    "tr-root-canal-temporary": 526,
    "es-acid-then-brush": 519,
    "mx-bruxism-guard": 498,
    "de-bleeding-gums": 551,
    "de-tongue-morning-breath": 518,
  };

  it("every reference narration is inside the length gate, with the margin the brief itself asks for", () => {
    for (const e of EXAMPLES) {
      expect(lengthProblem(e.narration, e.language), e.id).toBeUndefined();
      const r = narrationRange(e.language);
      const s = pacingStats(e.narration, e.language);
      const units = r.unit === "characters" ? s.chars : e.narration.split(/\s+/).length;
      expect(units, e.id).toBeGreaterThanOrEqual(r.min);
      expect(units, e.id).toBeLessThanOrEqual(r.max);
    }
  });

  it("the five that were over are now well under the ceiling, in words and in characters", () => {
    for (const [id, before] of Object.entries(BEFORE)) {
      const e = EXAMPLES.find((x) => x.id === id)!;
      const chars = pacingStats(e.narration, e.language).chars;
      expect(before, id).toBeGreaterThan(480);
      // "Comfortably": at least 30 characters and four words of room.
      expect(chars, id).toBeLessThanOrEqual(450);
      expect(e.narration.split(/\s+/).length, id).toBeLessThanOrEqual(narrationRange(e.language).max - 4);
      expect(e.narration.split(/\s+/).length, id).toBeGreaterThanOrEqual(narrationRange(e.language).min + 4);
    }
  });

  it("they pace like speech, do not over-hedge, do not repeat themselves and have no voice slip", () => {
    for (const e of EXAMPLES) {
      expect(pacingProblems(e.narration, e.language).map((p) => p.code), e.id).toEqual([]);
      expect(overHedged(e.narration, e.language), e.id).toBeUndefined();
      expect(repeatedSentences(e.narration, e.language), e.id).toEqual([]);
      expect(voiceSlips(e.narration, { language: e.language, address: e.address }), e.id).toEqual([]);
    }
  });

  it("they pass the script checks a clinic's video goes through", () => {
    for (const e of EXAMPLES) {
      const plan = { title: e.title, scenes: e.scenes.map((s) => ({ ...s, seconds: 4 })), voiceover: { text: e.narration, voice: "nova" } } as unknown as ScenePlan;
      const profile = { name: "Klinik", city: "X", country: e.country, language: e.language, services: [e.service], tone: "warm", address: e.address } as unknown as ClinicProfile;
      const topic: Topic = { title: e.title, pillar: e.pillar, question: e.question, hook: e.hook, service: e.service };
      expect(scriptProblems(plan, profile, { openers: [], closings: [] }, topic), e.id).toEqual([]);
      expect(narrationLengthProblems(plan, e.language), e.id).toEqual([]);
    }
  });

  it("the Turkish references keep to the Turkish cue: no comment on the opening moment, no question after it", () => {
    for (const e of EXAMPLES.filter((x) => x.language === "tr")) {
      expect(e.narration, e.id).not.toMatch(/Çoğumuz böyle yapıyoruz|küçük bir ayrıntı var|çok tanıdık|Bunu çok duyuyoruz/);
      expect(tr(e.narration), e.id).toEqual([]);
    }
  });
});

// ---------------------------------------------------------------------------

describe("KM-152 (review): the two length checks cannot contradict each other", () => {
  const plan = (seconds: number, text: string) =>
    ({ ...BRUSHING_PLAN, scenes: Array.from({ length: seconds / 10 }, () => ({ kind: "statement", text: "x", seconds: 10 })), voiceover: { text, voice: "nova" } }) as unknown as ScenePlan;

  it("a long plan does not ask for more words than the gate allows", () => {
    for (const l of ["tr", "en", "de", "es", "fr", "pl", "ar"]) {
      const r = narrationRange(l);
      // A 70-second plan (seven scenes of ten seconds): at 52% of the plan's rate that was more than the ceiling.
      const text = words(r.max);
      expect(narrationProblems(plan(70, text), l), l).toEqual([]);
      // Still caught: the voice name in the text field, a one-line narration.
      expect(narrationProblems(plan(70, "nova"), l), l).toHaveLength(1);
      // The floor here is the hard gate's (19.8 s at the language's rate, KM-171), so no narration fails one check and passes the other.
      const floor = Math.floor(NARRATION_SECONDS_HARD[0] * speechRate(l).perSecond);
      expect(narrationProblems(plan(70, words(floor - 1)), l), l).toHaveLength(1);
      expect(narrationProblems(plan(70, words(floor)), l), l).toEqual([]);
      expect(lengthProblem(words(floor - 1), l)?.code, l).toBe("under");
    }
    const ja = "歯".repeat(narrationRange("ja").max);
    expect(narrationProblems(plan(70, ja), "ja")).toEqual([]);
  });

  it("the too-short message asks for a length inside the gate", () => {
    const [msg] = narrationProblems(plan(40, "Kısa bir cümle."), "tr");
    const asked = Number(msg.match(/about (\d+) words/)![1]);
    expect(asked).toBeGreaterThanOrEqual(narrationRange("tr").min);
    expect(asked).toBeLessThanOrEqual(narrationRange("tr").max);
  });
});

// ---------------------------------------------------------------------------

describe("KM-157 (review): the person who is cold is not the tooth", () => {
  it("leaves the patient who is cold or caught a chill", () => {
    for (const ok of ["Diş ağrısı kışın üşüdüğünüzde artabilir.", "Diş eti üşüttüğünüzde de şişebilir.", "Dişlerinizi sıkıyorsanız, üşüdüğünüzde çeneniz daha çok kasılır.", "Üşüyünce dişleriniz sızlar."])
      expect(tr(ok), ok).toEqual([]);
  });
  it("still catches the tooth that is cold", () => {
    expect(tr("Temizlikten sonra diş eti hassas olabilir, dişler de kısa süre üşür.")).toEqual(["tr_dis_usumek"]);
    expect(tr("Dişim soğuk suda üşüyor.")).toEqual(["tr_dis_usumek"]);
  });
});

describe("KM-160 (review): an emergency keeps its 'hemen', a bad-breath video does not get one", () => {
  it("swelling that spreads, a mouth that will not open and a tooth that fell out are emergencies", () => {
    for (const ok of [
      "Şişlik boyna doğru yayılıyorsa hemen hekiminize başvurun.",
      "Şişlik göz çevresine yayılırsa hemen bir hekime görünün.",
      "Ağzınızı açamıyorsanız hemen hekiminize başvurun.",
      "Düşen dişi sütün içine koyun ve hemen diş hekiminize gidin.",
      "Nefes almakta zorlanıyorsanız hemen hekiminize başvurun.",
    ])
      expect(tr(ok), ok).toEqual([]);
  });
  it("'nefes' and 'yutma' alone are not emergencies", () => {
    expect(tr("Ağız kokusu nefes verirken fark edilir. Şişlik olursa hemen hekiminize gösterin.")).toEqual(["tr_hekime_acele"]);
    expect(tr("Macunu yutmasın diye çocuğunuza az macun verin. Ağrı artarsa hemen hekiminize gösterin.")).toEqual(["tr_hekime_acele"]);
  });
  it("'görünen' is what shows, not 'görünün'", () => {
    expect(tr("Hekiminiz hemen görünen bir sorun bulmazsa röntgen ister.")).toEqual([]);
    expect(tr("Sızı sürerse hekiminize hemen görünün.")).toEqual(["tr_hekime_acele"]);
  });
  it("the Turkish brief names the exception", () => {
    const TR_CLINIC: ClinicProfile = { name: "Örnek Diş Kliniği", city: "İzmir", country: "TR", language: "tr", services: ["İmplant"], tone: "warm", address: "formal" };
    const topic: Topic = { title: "Soğukta diş sızlaması", pillar: "education", question: "Soğuk su içince dişim neden sızlıyor?", hook: "Bir yudum soğuk su, bir anlık sızı?", service: "Genel muayene" };
    expect(scriptBriefParts(TR_CLINIC, topic, []).clinic + scriptBriefParts(TR_CLINIC, topic, []).video).toMatch(/unless it is a real emergency/);
  });
});

// ---------------------------------------------------------------------------

describe("KM-163: urgency in an English referral, outside the closing line too", () => {
  it("'have it checked soon' is the briefs' own wording and passes", () => {
    for (const ok of [
      "If it keeps bleeding after two weeks, have it checked soon.",
      "If the pain lingers, have it checked soon, without waiting for your next check-up.",
      "Don't wait for your next check-up to have it looked at.",
      "If it still bleeds after two weeks, get it looked at.",
    ])
      expect(en(ok), ok).toEqual([]);
  });

  it("an urgency word on the referral is sent back", () => {
    for (const bad of [
      "If the pain lingers, see your dentist right away.",
      "If it still twinges after two weeks, call us today.",
      "If the swelling grows, have it looked at immediately.",
      "Pain that wakes you at night should be seen by a dentist as soon as possible.",
      "Don't wait to have it checked.",
      "If the pain gets worse, book a visit today.",
      "Call us now.",
    ])
      expect(en(bad), bad).toEqual(["en_dentist_urgency"]);
    expect(codes({ screen: ["Still sore after a week? See a dentist straight away."] }, "en")).toEqual(["en_dentist_urgency"]);
  });

  it("a trigger, and urgency that is not about the dentist, pass", () => {
    for (const ok of [
      "If it does not ease right away, have it checked.",
      "Wait thirty minutes after juice; don't brush right away.",
      "Rinse right away with water, then tell us at your next visit.",
      "Your dentist can now see the decay on the X-ray.",
      "Ask your dentist today's question: which brush suits me?",
      "Tell your dentist now and then how the guard feels.",
      "If your gums bleed, don't wait for them to settle on their own: keep brushing gently.",
    ])
      expect(en(ok), ok).toEqual([]);
  });

  it("a real emergency keeps its urgency: the rule is off for the whole script", () => {
    expect(en("A knocked-out tooth goes back in its socket or into milk. See a dentist right away.")).toEqual([]);
    expect(en("If the swelling spreads towards your eye, call us immediately.")).toEqual([]);
    expect(en("If you have a fever with it, see a dentist today.")).toEqual([]);
    expect(en("If the bleeding won't stop after twenty minutes of pressure, call us right away.")).toEqual([]);
  });

  it("a script with it goes back to the writer, and the caption is judged against the script", () => {
    const plan = {
      ...BRUSHING_PLAN,
      scenes: [
        { kind: "hook", text: "Scrubbing hard with your toothbrush?", seconds: 3 },
        { kind: "statement", text: "Bleeding after two weeks? See your dentist right away.", seconds: 4 },
        { kind: "cta", text: "Keep the brush gentle at the gumline.", seconds: 3 },
      ],
    } as unknown as ScenePlan;
    expect(scriptProblems(plan, US_CLINIC, { openers: [], closings: [] }).join("\n")).toMatch(/KM-163/);
    expect(codes({ caption: "If it lingers, see a dentist right away." }, "en")).toEqual([]); // a caption alone is not judged
    expect([...new Set(scanWorkerKnownMistakes({ caption: "If it lingers, see a dentist right away." }, "en", "Cold water makes the tooth twinge.").map((h) => h.code))]).toEqual(["en_dentist_urgency"]);
  });

  it("other languages are not read as English", () => {
    expect(codes({ narration: "Si persiste, consulte a su dentista hoy." }, "es")).toEqual([]);
    expect(codes({ narration: "Sızı sürerse rutin kontrolü beklemeden hekiminize gösterin." }, "tr")).toEqual([]);
  });

  it("the reviser is told the reviewer's urgent word, and the briefs say the same as the check", () => {
    expect(enUrgencyWord("See a dentist as soon as possible.")).toBe("as soon as possible");
    expect(enUrgencyWord("Have it checked soon.")).toBeUndefined();
    const note = calmFixNote(['"Mention it at your next check-up.": too late → See a dentist as soon as possible.'], "US")!;
    expect(note).toMatch(/says "as soon as possible": keep the advice, not those words/);
    expect(note).toMatch(/"have it checked soon"/);
    // Every wording the briefs offer passes the rule.
    for (const offered of ["If it lingers, have it checked soon.", "If it lingers, book a visit to have it looked at.", "If it lingers, get it looked at."]) expect(en(offered), offered).toEqual([]);
    const brief = scriptBriefParts(US_CLINIC, { title: "t", pillar: "education", question: "q?", hook: "h", service: "Check-ups" }, []);
    expect(brief.clinic + brief.video).toMatch(/"soon" is enough, KM-163/);
  });
});

// ---------------------------------------------------------------------------

describe("KM-164 to KM-166: three more Turkish calques from the author's read", () => {
  it("are caught, in a narration and on a card", () => {
    expect(tr("Birkaç gün o tarafta nazik çiğneyin.")).toEqual(["tr_nazik_cignemek"]);
    expect(tr("O tarafla nazikçe çiğnemeye özen gösterin.")).toEqual(["tr_nazik_cignemek"]);
    expect(tr("Sızlıyor diye soğuk tarafı fırçalamayı bırakmayın.")).toEqual(["tr_soguk_taraf"]);
    expect(tr("Tükürünce macun üstte kalır.")).toEqual(["tr_ustte_kalmak"]);
    expect(codes({ screen: ["Soğuk tarafı da fırçalayın."] })).toEqual(["tr_soguk_taraf"]);
  });

  it("the natural wording each rule offers, and nearby good Turkish, pass", () => {
    for (const ok of [
      "O tarafla sert bir şey çiğnemeyin.",
      "Birkaç gün yumuşak şeyler yiyin.",
      "Diş etinizi nazikçe fırçalayın.",
      "Sızlayan tarafı fırçalamayı bırakmayın.",
      "Soğuk bir şey içince o taraf sızlıyorsa hassasiyet vardır.",
      "Macun dişin üstünde kalır.",
      "Florür dişte biraz daha kalır.",
      "Macundaki florür, dişin üstünde biraz kalırsa daha çok işe yarayabilir.",
    ])
      expect(tr(ok), ok).toEqual([]);
  });
});

describe("KM-167: 'olabilir' twice in one sentence (soft: the narrator's extra pass)", () => {
  const VOICE = { language: "tr", address: "formal" as const };
  it("is a voice slip", () => {
    expect(voiceSlips("Temizlikten sonra hassasiyet olabilir, hafif bir sızı da olabilir.", VOICE).join(" ")).toMatch(/KM-167/);
  });
  it("once a sentence is not, nor is it in another language", () => {
    expect(voiceSlips("Birkaç gün hafif bir hassasiyet olabilir, bu normal. Diş eti de biraz kızarık olabilir.", VOICE).join(" ")).not.toMatch(/KM-167/);
    expect(voiceSlips("It may be sensitive, and it may twinge.", { language: "en", address: "informal" }).join(" ")).not.toMatch(/KM-167/);
  });
  it("never rejects a script", () => {
    expect(tr("Temizlikten sonra hassasiyet olabilir, hafif bir sızı da olabilir.")).toEqual([]);
  });
});

describe("KM-169: the weak lines no pattern can see safely are in the Turkish cue", () => {
  // 2026-12-07, later the same day: the "diye" and "-ken ise" lines came back in the paid sample run, so they
  // got a check of their own (KM-173 a narrow soft slip, KM-175 a repair in code: tr-voice-polish-2026-12-07.test.ts).
  // The cue still names the first two; only the definition sentence is left to the reviewers alone.
  it("names them: a reason that is not the reason, a definition sentence", () => {
    for (const said of ['"… diye" bahaneyi söyler ("kanıyor diye"), bitmemiş işi değil', "diş yüzeyi ondan ayrı bir yapıdır"]) expect(SPOKEN_CUES.tr, said).toContain(said);
    // "-ken ise" is no longer asked of the writer: code drops the "ise" on every draft (KM-175).
    expect(SPOKEN_CUES.tr).not.toContain("-ken ise");
  });
  it("no hard rule tries to judge the three, and the natural form passes", () => {
    expect(tr("Dolgu geçici diye o tarafla sert bir şey çiğnemeyin.")).toEqual([]);
    // No rule that can cost a video: these are good Turkish to a pattern.
    for (const weak of ["Diş sağlam diye o tarafla sert bir şey çiğnemeyin.", "Diş yüzeyi ondan ayrı bir yapıdır.", "Plak takılıyken ise yalnızca su için."]) expect(tr(weak), weak).toEqual([]);
  });
});

// ---------------------------------------------------------------------------

describe("the rules added in this review fire on nothing that was reviewed or shipped", () => {
  const MINE = /^(?:en_dentist_urgency|tr_nazik_cignemek|tr_soguk_taraf|tr_ustte_kalmak)$/;
  type Sc = { text?: string; heading?: string; caption?: string; items?: string[]; left?: { text: string }; right?: { text: string } };
  const lines = (scenes: Sc[] | undefined) => (scenes ?? []).flatMap((s) => [s.text, s.heading, s.caption, ...(s.items ?? []), s.left?.text, s.right?.text]).filter((x): x is string => !!x);
  const mine = (language: string, narration: string, screen: string[], caption = "") =>
    scanWorkerKnownMistakes({ screen, narration, caption }, language, narration)
      .map((h) => h.code)
      .filter((c) => MINE.test(c));

  it("golden references, reference narrations, published samples and the Turkish rewrites", () => {
    let n = 0;
    for (const l of GOLDEN_LANGUAGES)
      for (const t of loadGolden(l).topics) {
        n++;
        expect(mine(l, t.reference.narration, lines(t.reference.scenes as Sc[])), t.id).toEqual([]);
        expect(voiceSlips(t.reference.narration, { language: l, address: "formal" }).join(" "), t.id).not.toMatch(/KM-167/);
      }
    for (const e of EXAMPLES) {
      n++;
      expect(mine(e.language, e.narration, lines(e.scenes as Sc[])), e.id).toEqual([]);
    }
    for (const p of fixture("published-samples.json") as { id: string; language: string; narration?: string; caption?: string; scenes?: Sc[] }[]) {
      n++;
      expect(mine(p.language, p.narration ?? "", lines(p.scenes), p.caption ?? ""), p.id).toEqual([]);
    }
    for (const r of fixture("tr-rewrites-2026-12-03.json") as { narration: string; scenes?: Sc[] }[]) {
      n++;
      expect(mine("tr", r.narration, lines(r.scenes)), r.narration.slice(0, 40)).toEqual([]);
      expect(voiceSlips(r.narration, { language: "tr", address: "formal" }).join(" ")).not.toMatch(/KM-167/);
    }
    expect(n).toBeGreaterThan(30);
  });
});
