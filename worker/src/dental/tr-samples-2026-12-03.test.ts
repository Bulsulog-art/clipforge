/**
 * The Turkish samples on dentvideo.com/tr, judged by the owner on 2026-12-03:
 * "ses çok yapay, bilgiler kaliteli değil, ai gibi, çok mantıksız ve
 * gereksiz". Every sentence was read by a native editor and a dentist
 * (docs/KNOWN_MISTAKES.md KM-125 to KM-133). Each check below is pinned with
 * the verbatim sample text (it must be caught) and with good Turkish (it must
 * pass): the TR reference scripts and the three rewrites waiting for the
 * re-render (fixtures/tr-rewrites-2026-12-03.json).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { ScenePlan } from "../remotion/scene-plan.js";
import { scanWorkerKnownMistakes } from "./known-mistakes-worker.js";
import { choppyNarration, countMismatch, listReadAloud, referralClosing, sequenceToldTwice } from "./script-logic.js";
import { hedgingRule, narrationProblems, scriptBrief, scriptProblems, smootherVoice, softScriptProblems } from "./week.js";
import { SPOKEN_CUES, voiceSlips } from "./narrate.js";
import { closingMoves, ctaGuide } from "./style.js";
import { droppedHedges } from "./claims.js";
import { EXAMPLES } from "./examples.js";
import { clinicProfileSchema } from "./profile.js";
import { screenLines, type RubricScene } from "./rubric.js";
import type { Topic } from "./strategist.js";

const TR = clinicProfileSchema.parse({ name: "Demo Diş Kliniği", city: "İstanbul", country: "TR", language: "tr", tone: "warm", address: "formal", services: ["İmplant", "Diş taşı temizliği", "Diş beyazlatma"] });
const VOICE = { language: "tr", address: "formal" as const };

type Sample = { id: string; language: string; country: string; scenes: RubricScene[]; narration: string };
const SAMPLES = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/published-samples.json"), "utf8")) as Sample[];
const sample = (id: string) => SAMPLES.find((s) => s.id === id)!;
const IMPLANT = sample("tr/implant-asamalari");
const CLEANING = sample("tr/dis-tasi-temizligi");
const WHITENING = sample("tr/beyazlatma-hassasiyet");

type Rewrite = { slug: string; topic: string; question: string; takeaway: string; scenes: RubricScene[]; narration: string };
const REWRITES = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/tr-rewrites-2026-12-03.json"), "utf8")) as Rewrite[];

const planOf = (scenes: RubricScene[], narration: string) => ({ title: "t", aspect: "9:16", scenes, voiceover: { text: narration, voice: "nova" } }) as unknown as ScenePlan;
const ids = (parts: Parameters<typeof scanWorkerKnownMistakes>[0]) => [...new Set(scanWorkerKnownMistakes(parts, "tr", undefined, "TR").map((h) => h.id))].sort();
const partsOf = (scenes: RubricScene[], narration: string) => {
  const hook = scenes.find((s) => s.kind === "hook")?.text ?? "";
  return { hook, screen: screenLines(scenes).filter((l) => l !== hook), narration };
};

describe("KM-125: the empty deferral every TR sample closed on", () => {
  it.each([
    "Sizde hangi aşamanın geçerli olduğunu kontrolünüzde hekiminiz söyler.",
    "Diş taşı ve kanama için size neyin uygun olduğunu kontrolünüzde hekiminize sorun.",
    "Sizin durumunuzda neyin normal olduğunu kontrolünüzde hekiminiz açıklar.",
    "Beyazlatma sonrası sizin için normal olanı hekiminiz söyler.",
    "İmplantınızda hangi aşamanın sizde geçerli olduğunu hekiminiz söyler.",
  ])("catches %s", (line) => {
    expect(ids({ narration: line })).toContain("KM-125");
    expect(ids({ screen: [line] })).toContain("KM-125");
  });
  it.each([
    "Sizde geçici diş olup olmayacağını hekiminize sorun.",
    "Kanama iki haftada geçmezse hekiminize gösterin.",
    "Sızı bir haftayı geçerse hekiminize gösterin.",
    "Macununuzda ne kadar florür olduğunu hekiminize sorabilirsiniz.",
    // No dentist in the sentence: "normal" is a plain statement here.
    "Ağzınızda hafif bir macun tadı kalırsa, bu gayet normal.",
  ])("passes a concrete closing: %s", (line) => {
    expect(ids({ narration: line })).not.toContain("KM-125");
  });
});

describe("KM-126: filler that fits any video", () => {
  it.each([
    ["narration", "Bu bekleme boşuna değildir."],
    ["narration", "Bir de size verilen önerilere uyun."],
    ["screen", "Hekiminizin talimatını izleyin"],
    ["caption", "Unutmayın, doğru bakım dişlerinizin rengini korur."],
    ["screen", "Diş taşı temizliği diş sağlığınız için önemlidir."],
  ] as const)("catches %s %s", (where, line) => {
    expect(ids(where === "screen" ? { screen: [line] } : { [where]: line })).toContain("KM-126");
  });
  it.each([
    "Bu sürede fırçalamayı bırakmayın, kanayan yeri de yumuşak fırçayla temizleyin.",
    "İlk gün sert fırçalamayın, hekiminiz farklı bir şey söylemediyse.",
    "Hekiminizin önerdiği aralık fırçasını her akşam kullanın.",
  ])("passes a specific instruction: %s", (line) => {
    expect(ids({ narration: line })).not.toContain("KM-126");
  });
});

describe("KM-127: English grammar in Turkish words", () => {
  it.each([
    "Soğukla sıcak daha çok hissettirir.",
    "Sonrasında hafif hassasiyet olabilir, sonra diş etleri sakinleşir.",
    "Amaç, kemiğin implantı taşımasıdır.",
    "İlk günlerde kısa sürer.",
  ])("catches %s", (line) => {
    expect(ids({ narration: line })).toEqual(["KM-127"]);
  });
  it.each([
    "Sızı en çok soğuk ya da sıcak bir şey içerken hissediliyor.",
    "Taş gidince şişmiş diş eti toparlanır.",
    "Tedavinin amacı dişi korumak.",
    "Çocuğunuz sakinleşince fırçalamaya devam edin.",
  ])("passes natural Turkish: %s", (line) => {
    expect(ids({ narration: line })).not.toContain("KM-127");
  });
});

describe("KM-128: a count the video contradicts", () => {
  it("catches the implant sample: 'iki adım', then three stages on a card and four aloud", () => {
    const m = countMismatch(planOf(IMPLANT.scenes, IMPLANT.narration), "tr");
    expect(m).toMatchObject({ said: "iki adımdır", stated: 2 });
    expect(scriptProblems(planOf(IMPLANT.scenes, IMPLANT.narration), TR).some((p) => p.endsWith("(known mistake KM-128)"))).toBe(true);
  });
  it("catches it aloud alone", () => {
    const narration = "Tedavi üç aşamadan oluşur. Süreç böyle ilerler: muayene, yerleştirme, iyileşme ve üst yapı.";
    expect(countMismatch({ scenes: [], voiceover: { text: narration } }, "tr")).toMatchObject({ stated: 3, counted: 4 });
    expect(countMismatch({ scenes: [], voiceover: { text: "It takes three steps. The process: exam, placement and healing, then the crown." } }, "en")).toBeUndefined();
  });
  it("passes when the number and the steps agree, and when the list names only the later steps", () => {
    const agree = [
      { kind: "statement", text: "Süreç iki aşamalıdır." },
      { kind: "list", heading: "Süreç böyle ilerler", items: ["İmplant yerleştirilir", "Kalıcı diş takılır"] },
    ];
    expect(countMismatch({ scenes: agree, voiceover: { text: "" } }, "tr")).toBeUndefined();
    const later = [
      { kind: "statement", text: "Diş implantı süreci 3 aşamada gerçekleşir." },
      { kind: "list", heading: "Sonraki aşamalar:", items: ["İyileşme", "Üst yapı"] },
    ];
    expect(countMismatch({ scenes: later, voiceover: { text: "" } }, "tr")).toBeUndefined();
    // A count of something else ("iki kez") is not a process.
    expect(countMismatch({ scenes: [{ kind: "list", heading: "Süreç", items: ["a", "b", "c"] }], voiceover: { text: "Günde iki kez fırçalayın." } }, "tr")).toBeUndefined();
  });
});

describe("KM-129 to KM-131: how the narration sounds (the narrator's extra pass)", () => {
  it("KM-129: a list read aloud is caught, a normal colon is not", () => {
    expect(listReadAloud(IMPLANT.narration)).toBe("Süreç genelde böyle ilerler: muayene ve planlama, yerleştirme, iyileşme ve üst yapı.");
    expect(listReadAloud("Bir de şu var: geçici dolgu uzun süre dayanmak için yapılmaz, o yüzden sonraki randevuyu ertelemeyin.")).toBeUndefined();
    expect(listReadAloud("Avoid three things: coffee, tea, red wine.")).toBe("Avoid three things: coffee, tea, red wine.");
  });
  it("KM-130: all three samples are chopped into short statements; the references and rewrites are not", () => {
    for (const s of [IMPLANT, CLEANING, WHITENING]) expect(choppyNarration(s.narration, "tr"), s.id).toBeDefined();
    for (const e of EXAMPLES.filter((x) => x.language === "tr")) expect(choppyNarration(e.narration, "tr"), e.id).toBeUndefined();
    for (const r of REWRITES) expect(choppyNarration(r.narration, "tr"), r.slug).toBeUndefined();
    // Every language since KM-137, against its own pacing band.
    expect(choppyNarration("Brush. Spit. Don't rinse. Wait. Then eat. Done.", "en")).toBeDefined();
  });
  it("KM-131: the same order told twice; 'önce' after an ablative is a time, not a sequence", () => {
    expect(sequenceToldTwice(IMPLANT.narration, "tr")).toBe(true);
    expect(sequenceToldTwice("Yemekten önce fırçalamayın. Önce suyla çalkalayın, sonra yarım saat bekleyin.", "tr")).toBe(false);
    for (const r of REWRITES) expect(sequenceToldTwice(r.narration, "tr"), r.slug).toBe(false);
  });
  it("the narrator pass is asked for on the sample narration, and keeps whichever version has fewer slips", async () => {
    const slips = voiceSlips(IMPLANT.narration, VOICE);
    expect(slips.some((s) => s.includes("KM-129"))).toBe(true);
    expect(slips.some((s) => s.includes("KM-130"))).toBe(true);
    expect(slips.some((s) => s.includes("KM-131"))).toBe(true);
    const better = REWRITES[0].narration;
    expect(await smootherVoice(IMPLANT.narration, async () => better, VOICE)).toBe(better);
    // A rewrite that is no better (or fails) never replaces the draft.
    expect(await smootherVoice(IMPLANT.narration, async () => IMPLANT.narration, VOICE)).toBe(IMPLANT.narration);
    expect(await smootherVoice(IMPLANT.narration, async () => Promise.reject(new Error("down")), VOICE)).toBe(IMPLANT.narration);
    expect(voiceSlips(better, VOICE)).toEqual([]);
  });
});

describe("the three published TR samples are now sent back", () => {
  it.each([
    [IMPLANT, ["KM-125", "KM-126", "KM-127"]],
    [CLEANING, ["KM-125", "KM-126", "KM-127"]],
    [WHITENING, ["KM-125", "KM-127"]],
  ] as const)("%s", (s, expected) => {
    expect(ids(partsOf(s.scenes, s.narration))).toEqual(expected);
    expect(scriptProblems(planOf(s.scenes, s.narration), TR).length).toBeGreaterThan(0);
  });
});

describe("the rewrites waiting for the re-render pass every check", () => {
  it.each(REWRITES.map((r) => [r.slug, r] as const))("%s", (_slug, r) => {
    const plan = planOf(r.scenes, r.narration);
    const topic = { title: r.topic } as Pick<Topic, "title">;
    expect(scriptProblems(plan, TR, undefined, topic)).toEqual([]);
    expect(softScriptProblems(plan, TR)).toEqual([]);
    expect(narrationProblems(plan, "tr")).toEqual([]);
    expect(voiceSlips(r.narration, VOICE)).toEqual([]);
    expect(ids(partsOf(r.scenes, r.narration))).toEqual([]);
    // One point a patient wants: each states a timeframe or a concrete thing to do.
    expect(r.narration).toMatch(/ay|hafta|gün/);
  });
});

describe("the prompts no longer teach the mistakes", () => {
  const topic: Topic = { title: "Beyazlatma ve hassasiyet", pillar: "aftercare", question: "Beyazlatmadan sonra dişlerim sızlıyor, ne yapmalıyım?", hook: "Beyazlatmadan sonra dişleriniz sızlıyor mu?", service: "Diş beyazlatma", takeaway: "Sızı çoğu kişide birkaç günde geçer." } as Topic;
  it("KM-132: the hedging rule gives verb forms, not whole sentences to copy", () => {
    const rule = hedgingRule("tr");
    expect(rule).not.toMatch(/koyu renkli içecekleri sınırlayın|Diş taşı fırçayla çıkmaz/);
    expect(rule).toMatch(/"çıkmaz", not "çıkmayabilir"/);
    expect(hedgingRule("en")).toBe("");
  });
  it("KM-126: the brief names the instruction instead of 'follow your dentist's instructions', and asks the usefulness test", () => {
    const brief = scriptBrief(TR, topic);
    expect(brief).not.toMatch(/and say to follow the dentist's own instructions/);
    expect(brief).toMatch(/never as a stand-alone "follow your dentist's instructions" line or card/);
    expect(brief).toMatch(/Usefulness test/);
    expect(brief).toMatch(/a video that says "two steps" shows and says two/);
  });
  it("KM-125: every TR closing move, the TR closing guide and the TR spoken cues ask for something concrete", () => {
    for (const m of closingMoves("TR", "tr")) expect(m).not.toMatch(/what applies to them|what fits them/);
    expect(ctaGuide("TR")).toMatch(/KM-125/);
    expect(SPOKEN_CUES.tr).toMatch(/size neyin uygun olduğunu/);
    // Outside Türkiye nothing changed.
    expect(ctaGuide("US")).not.toMatch(/KM-125/);
  });
  it("the TR reference scripts pass every new check (they are what the writers copy the sound of)", () => {
    for (const e of EXAMPLES.filter((x) => x.language === "tr")) {
      const scenes = e.scenes as unknown as RubricScene[];
      expect(ids(partsOf(scenes, e.narration)), e.id).toEqual([]);
      expect(voiceSlips(e.narration, VOICE), e.id).toEqual([]);
      expect(e.narration, e.id).not.toMatch(/Bir de şu var|kontrolünüzde/);
    }
  });
});

describe("KM-133: a Turkish card that keeps 'çoğu kişide' is not a dropped hedge", () => {
  it("passes the card that keeps the qualifier, still catches the one that drops it", () => {
    const narration = "Bu kaynaşma çoğu kişide birkaç ay sürüyor, kalıcı diş de ondan sonra takılıyor.";
    expect(droppedHedges(["Kaynaşma çoğu kişide birkaç ay sürer."], narration, "tr")).toEqual([]);
    expect(droppedHedges(["Kaynaşma birkaç ay sürer, kalıcı diş sonra takılır."], narration, "tr")).toHaveLength(1);
  });
});

describe("KM-136: a Turkish video ends on the tip (owner decision 2026-12-03)", () => {
  const scenes = (cta: string, warning?: string) =>
    [
      { kind: "hook", text: "Diş taşı temizliği dişleri aşındırır mı?", seconds: 3 },
      { kind: "statement", text: "Aşındırmaz. Yalnızca dişe yapışmış taşı alır.", seconds: 4 },
      { kind: "compare", left: { label: "Taş varken", text: "Diş eti şişer, kolay kanar." }, right: { label: "Temizlikten sonra", text: "Kanama genellikle bir iki haftada azalır." }, seconds: 5 },
      ...(warning ? [{ kind: "statement", text: warning, seconds: 3 }] : []),
      { kind: "cta", text: cta, seconds: 4 },
    ] as unknown as RubricScene[];
  const narration = (last: string) =>
    `Diş taşı temizliği dişi aşındırmaz, yalnızca üstüne yapışmış taşı alır. Taş gidince şişmiş diş eti toparlanır, kanama da genellikle bir iki haftada azalır. ${last}`;

  it.each([
    "Diş taşı ve kanama için size neyin uygun olduğunu hekiminize sorun.",
    "Sizde geçici diş olup olmayacağını hekiminize sorun.",
    "Merak ettiğiniz bir şey varsa bir sonraki kontrolünüzde hekiminize sorabilirsiniz.",
    "Kalıcı dişin ne zaman takılacağını hekiminiz söyler.",
  ])("a bare referral as the closing is sent back: %s", (cta) => {
    expect(referralClosing(cta, narration(cta), "tr")).toEqual({ line: cta, trigger: false });
    expect(scriptProblems(planOf(scenes(cta), narration(cta)), TR).join("\n")).toMatch(/known mistake KM-136/);
  });

  it("the tip as the closing, with the warning sign and its trigger before it, passes", () => {
    const cta = "Kanıyor diye fırçalamayı bırakmayın.";
    const plan = planOf(scenes(cta, "İki haftada azalmazsa hekiminize gösterin."), narration("Kanama iki haftada azalmazsa hekiminize gösterin. Bu sürede kanıyor diye fırçalamayı bırakmayın."));
    expect(referralClosing(cta, plan.voiceover!.text, "tr")).toBeUndefined();
    expect(scriptProblems(plan, TR)).toEqual([]);
    expect(softScriptProblems(plan, TR)).toEqual([]);
  });

  it("a warning sign with its trigger as the closing is asked once to move before the tip, never blocked", () => {
    const cta = "Kanama iki haftada azalmazsa hekiminize gösterin.";
    const plan = planOf(scenes(cta), narration(cta));
    expect(referralClosing(cta, cta, "tr")).toEqual({ line: cta, trigger: true });
    expect(scriptProblems(plan, TR).join("\n")).not.toMatch(/KM-136/);
    expect(softScriptProblems(plan, TR).join("\n")).toMatch(/ends on the referral .*KM-136/);
  });

  it("only Turkish: other markets keep their own closing moves", () => {
    expect(referralClosing("Ask your dentist which brush fits you.", "Ask your dentist which brush fits you.", "en")).toBeUndefined();
    const us = { ...TR, country: "US", language: "en" as const };
    const en = [
      { kind: "hook", text: "Bleeding when you floss?", seconds: 3 },
      { kind: "statement", text: "Gums that bleed are usually inflamed, and gentle daily flossing helps.", seconds: 4 },
      { kind: "cta", text: "Ask us about flossing at your next visit.", seconds: 3 },
    ] as unknown as RubricScene[];
    expect(scriptProblems(planOf(en, "Bleeding when you floss? Gums that bleed are usually inflamed, and gentle daily flossing helps them settle. Ask us about flossing at your next visit."), us).join("\n")).not.toMatch(/KM-136/);
  });

  it("the three final rewrites end on the tip and pass", () => {
    for (const r of REWRITES) {
      const cta = r.scenes.find((s) => s.kind === "cta")?.text;
      expect(referralClosing(cta, r.narration, "tr"), r.slug).toBeUndefined();
    }
  });
});
