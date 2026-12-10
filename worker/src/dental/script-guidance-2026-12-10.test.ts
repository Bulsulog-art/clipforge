import type OpenAI from "openai";
import { describe, expect, it } from "vitest";
import { EXAMPLES, examplesBlock, examplesFor, narratorExamplesBlock, referenceClash } from "./examples.js";
import { narrate, voiceSlips } from "./narrate.js";
import { evenSentences, hookReadBack, japanesePlainForm, repeatedOpeners, rhythmFixes } from "./rhythm.js";
import { clinicalFlags, latinLetterInArabic, medicationAdvice } from "./style.js";
import { GUIDED_LANGUAGES, guided, HOOK_CRAFT, hookCraft, RHYTHM, VOICE_GUIDE, voiceGuide } from "./voice-guide.js";
import { scriptBriefParts, smootherVoice } from "./week.js";
import { sharpenHooks, type Topic } from "./strategist.js";
import type { ClinicProfile } from "./profile.js";
import { PANEL } from "./eval.js";
import { reviewCompliance } from "./compliance.js";
import type { ScenePlan } from "../remotion/scene-plan.js";

/**
 * Script guidance (2026-12-10): for the guided languages (tr, pl) the writers,
 * the narrator and the hook editor on Sonnet are shown what good sounds like
 * (voice-guide.ts, two native references); every other language keeps the
 * 2026-12-09 prompts byte for byte. For every language: the reviewers are kept
 * from stiffening natural speech, the Turkish painkiller false positive is
 * fixed, and the rhythm, Japanese plain-form, Arabic letter-name and
 * root-surface slips are caught by code. docs/AUTONOMOUS_PLAN.md "Script guidance".
 */

const LANGS = ["en", "tr", "de", "es", "fr", "ja", "ar", "pl"] as const;
const GUIDED = ["tr", "pl"] as const;
const UNGUIDED = ["en", "de", "es", "fr", "ja", "ar"] as const;
/** The references the guided prompts show (the others are shown, unchanged, by the 2026-12-09 prompts). */
const SHOWN = EXAMPLES.filter((e) => (GUIDED as readonly string[]).includes(e.language));

function capture(reply: unknown) {
  const calls: { system: string; user: string }[] = [];
  const client = {
    chat: {
      completions: {
        create: async (body: { messages: { role: string; content: string }[] }) => {
          calls.push({ system: body.messages.find((m) => m.role === "system")?.content ?? "", user: body.messages.find((m) => m.role === "user")?.content ?? "" });
          return { choices: [{ message: { content: JSON.stringify(typeof reply === "function" ? (reply as () => unknown)() : reply) } }], usage: { prompt_tokens: 1, completion_tokens: 1 } };
        },
      },
    },
  } as unknown as OpenAI;
  return { client, calls };
}

describe("the Turkish painkiller false positive (clinicalFlags)", () => {
  it("a line that only names a painkiller is not advice, in any language", () => {
    expect(clinicalFlags("Ağrı kesici sadece sinyali kısar.")).toEqual([]);
    expect(clinicalFlags("Ağrı kesici ağrıyı geçici olarak bastırır ama nedeni ortadan kaldırmaz.")).toEqual([]);
    expect(clinicalFlags("Painkillers only mask the signal.")).toEqual([]);
    expect(clinicalFlags("Schmerzmittel überdecken nur das Signal.")).toEqual([]);
    expect(clinicalFlags("Les antalgiques ne traitent pas la cause.")).toEqual([]);
    // Advice NOT to overuse one is safety advice.
    expect(clinicalFlags("Ağrı bitmedi diye ağrı kesiciyi fazla kullanmayın.")).toEqual([]);
  });

  it("advice to take or use one, without the dentist, is still flagged", () => {
    expect(clinicalFlags("Ağrı olursa bir ağrı kesici alabilirsiniz.")).toHaveLength(1);
    expect(clinicalFlags("Ağrı kesici kullanın.")).toHaveLength(1);
    expect(clinicalFlags("Ağrı kesici işe yarar.")).toHaveLength(1);
    expect(clinicalFlags("Take ibuprofen if it hurts.")).toHaveLength(1);
    expect(clinicalFlags("A painkiller can help for the first day.")).toHaveLength(1);
    expect(clinicalFlags("Nehmen Sie ein Schmerzmittel.")).toHaveLength(1);
    expect(clinicalFlags("Tómate un analgésico.")).toHaveLength(1);
    expect(clinicalFlags("Prenez un analgésique ce soir.")).toHaveLength(1);
    expect(clinicalFlags("Proszę wziąć leki przeciwbólowe, weź je wieczorem.")).toHaveLength(1);
    expect(clinicalFlags("تناولوا مسكناً عند الألم.")).toHaveLength(1);
    expect(clinicalFlags("痛み止めを飲んでください。")).toHaveLength(1);
  });

  it("advice that defers to the dentist passes", () => {
    expect(clinicalFlags("Gerekirse hekiminizin önerdiği ağrı kesiciyi alabilirsiniz.")).toEqual([]);
    expect(clinicalFlags("Take a painkiller only as your dentist advises.")).toEqual([]);
    expect(medicationAdvice("Ağrı kesici sadece sinyali kısar.")).toBe(false);
    expect(medicationAdvice("Ağrı kesici alın.")).toBe(true);
  });
});

describe("rhythm checks (rhythm.ts)", () => {
  const EVEN =
    "Your gums can bleed when you brush too hard. Plaque near the gumline makes them sore and red. A soft brush is gentler on the gums daily. Small circles clean better than long, hard scrubbing strokes. Floss once a day to reach between your teeth.";
  const VARIED =
    "Your gums bleed when you brush. That's usually plaque at the gumline, and the gums are telling you they're irritated, not that you should stop. So keep brushing, gently, with a soft brush. Small circles. And floss once a day, because that's where the plaque hides.";

  it("sees five sentences of the same length, and not a varied narration", () => {
    expect(evenSentences(EVEN, "en")).toBeDefined();
    expect(evenSentences(VARIED, "en")).toBeUndefined();
    // Too few sentences to call it even.
    expect(evenSentences("One two three four five. Six seven eight nine ten.", "en")).toBeUndefined();
  });

  it("sees the same opener on three sentences, and lets two pass", () => {
    expect(repeatedOpeners("If it bleeds, brush gently. If it hurts, rinse with water. If it swells, have it checked soon.", "en")).toEqual({ word: "if", count: 3 });
    expect(repeatedOpeners("Le souci, c'est le sucre. Le café peut tacher. L'eau, aucun problème.", "fr")).toBeUndefined();
    expect(repeatedOpeners("歯みがきの後。歯みがきの後。歯みがきの後。", "ja")).toBeUndefined();
    // The same sentence three times is repetition (another check's), not three openers.
    expect(repeatedOpeners("And keep it gentle. And keep it gentle. And keep it gentle.", "en")).toBeUndefined();
  });

  it("sees a first sentence that reads the hook back, and not one that answers it", () => {
    expect(hookReadBack("Rinsing after you brush? Not so fast, because the fluoride washes away.", "Rinsing after you brush? Not so fast.")).toBe(true);
    expect(hookReadBack("Whitening done, and now ice water stings. It's common.", "Whitening done, and now ice water stings?")).toBe(true);
    expect(hookReadBack("One sip of ice water, and there's that sharp little zing. It's common.", "Whitening done, and now ice water stings?")).toBe(false);
    expect(hookReadBack("下の前歯の裏、ざらざらしていませんか？それは歯石かもしれません。", "下の前歯の裏、ざらざらしていませんか？", "ja")).toBe(true);
    expect(hookReadBack("anything", undefined)).toBe(false);
  });

  it("no reference in the prompts reads its own hook back (KM-196); the output is not rewritten for it", () => {
    for (const e of SHOWN) expect(hookReadBack(e.narration, e.hook, e.language), e.id).toBe(false);
    // Reviewed golden references do open on their hook (tr-aligner-drinks): a repair would rewrite approved speech.
    expect(rhythmFixes("Rinsing after you brush? Not so fast. The fluoride needs time on the teeth, so spit and leave it. Water can come later.", "en")).toEqual([]);
  });

  it("reaches the narrator's smoothing pass, which keeps the version with fewer slips", async () => {
    expect(voiceSlips(EVEN, { language: "en", address: "informal" }).join(" ")).toMatch(/about the same length/);
    expect(rhythmFixes(VARIED, "en")).toEqual([]);
    const asked: string[] = [];
    const out = await smootherVoice(EVEN, async (fix) => (asked.push(fix), VARIED), { language: "en", address: "informal" });
    expect(asked[0]).toMatch(/same length/);
    expect(out).toBe(VARIED);
    // A rewrite that is no better is not kept.
    expect(await smootherVoice(EVEN, async () => EVEN, { language: "en", address: "informal" })).toBe(EVEN);
  });

  it("does not fire on any reference script", () => {
    for (const e of EXAMPLES) expect(rhythmFixes(e.narration, e.language), e.id).toEqual([]);
  });
});

describe("the language gate (voice-guide.ts GUIDED_LANGUAGES)", () => {
  it("pins the list: Turkish and Polish only, decided on two blind A/B rounds", () => {
    // Changing this list changes what clinics get: add a language only with an A/B or a paid eval that shows it winning.
    expect([...GUIDED_LANGUAGES]).toEqual(["tr", "pl"]);
    for (const l of GUIDED) expect(guided(l), l).toBe(true);
    for (const l of UNGUIDED) expect(guided(l), l).toBe(false);
    expect(guided("tr-TR")).toBe(true);
    expect(guided(undefined)).toBe(false);
    expect(Object.keys(VOICE_GUIDE).sort()).toEqual(["pl", "tr"]);
    expect(voiceGuide("en")).toBe("");
  });
});

describe("references (examples.ts)", () => {
  it("every guided language has two, written for the eval panel's market", () => {
    for (const l of GUIDED) {
      const panel = PANEL.find((p) => p.language === l)!;
      const pair = examplesFor(panel);
      expect(pair, l).toHaveLength(2);
      expect(pair.every((e) => e.language === l), l).toBe(true);
    }
  });

  it("keeps the pair fixed for the clinic (prompt cache), and names a reference on the video's own service in the uncached part", () => {
    const tr = PANEL.find((p) => p.language === "tr")!;
    const pair = examplesFor(tr);
    expect(examplesFor({ ...tr })).toEqual(pair);
    expect(referenceClash(pair, { service: "Ortodonti" })).toBe("");
    expect(referenceClash(pair, {})).toBe("");
    const own = pair[1].service;
    expect(referenceClash(pair, { service: own })).toMatch(/^Reference 2 is on this video's own service/);
    const topicOf = (service: string): Topic => ({ title: "t", pillar: "education", question: "q?", hook: "h", service });
    const a = scriptBriefParts(tr, topicOf("İmplant"));
    const b = scriptBriefParts(tr, topicOf(own));
    expect(a.clinic).toBe(b.clinic);
    expect(b.video).toMatch(/Reference 2 is on this video's own service/);
    expect(a.video).not.toMatch(/own service/);
  });

  it("the writer gets both in the cached clinic part, the narrator gets hook and narration", () => {
    const pl = PANEL.find((p) => p.language === "pl")!;
    const topic: Topic = { title: "t", pillar: "education", question: "q?", hook: "h", service: "Implanty" };
    const { clinic, video } = scriptBriefParts(pl, topic);
    const pair = examplesFor(pl);
    for (const e of pair) {
      expect(clinic).toContain(e.narration);
      expect(video).not.toContain(e.narration);
    }
    expect(clinic).toMatch(/Priorities, in this order/);
    expect(examplesBlock(pair)).toMatch(/Reference 2\./);
    expect(narratorExamplesBlock(pair)).toContain(`On-screen hook: ${pair[0].hook}`);
  });

  it("an unguided language's brief is the 2026-12-09 one: one reference in the video part, no priorities line", () => {
    const es = PANEL.find((p) => p.language === "es")!;
    const { clinic, video } = scriptBriefParts(es, { title: "t", pillar: "education", question: "q?", hook: "h", service: "Implantes" });
    expect(clinic).not.toMatch(/Priorities, in this order/);
    expect(clinic).not.toMatch(/REFERENCE/);
    expect(video).toMatch(/REFERENCE — the standard to match \(a different subject/);
    expect(video).not.toMatch(/own service/);
  });
});

describe("the prompts the narrator and the hook editor really send", () => {
  const plan = {
    title: "t",
    scenes: [
      { kind: "hook", text: "Bleeding when you brush?", seconds: 3 },
      { kind: "statement", text: "Usually plaque at the gumline.", seconds: 5 },
      { kind: "cta", text: "Keep brushing, gently.", seconds: 4 },
    ],
    voiceover: { text: "x", voice: "nova" },
  } as unknown as ScenePlan;
  const topic: Topic = { title: "Bleeding gums", pillar: "myth", question: "Should I stop brushing if my gums bleed?", hook: "Bleeding when you brush?", service: "Cleanings" };
  async function narratorSystem(l: string) {
    const profile = PANEL.find((p) => p.language === l)! as ClinicProfile;
    const { client, calls } = capture({ text: "A narration long enough to pass the schema." });
    await narrate(client, profile, topic, plan);
    return calls[0].system;
  }

  it("guided arm (tr, pl): the voice guide, the rhythm craft and two references come before the guard rails", async () => {
    for (const l of GUIDED) {
      const sys = await narratorSystem(l);
      expect(sys, l).toContain(VOICE_GUIDE[l]);
      expect(sys, l).toContain(RHYTHM);
      expect(sys.match(/On-screen hook:/g)?.length, l).toBe(2);
      expect(sys.indexOf(VOICE_GUIDE[l]), l).toBeLessThan(sys.indexOf("Content rules"));
      // The contradiction that made it list-like is gone: it may join points, and need not voice every card.
      expect(sys, l).toMatch(/You do not have to voice every card/);
      expect(sys, l).not.toMatch(/Say ONLY what is on screen/);
    }
  });

  it("old arm (en, de, es, fr, ja, ar): the narrator prompt has none of the guidance and keeps the 2026-12-09 rules", async () => {
    for (const l of UNGUIDED) {
      const sys = await narratorSystem(l);
      expect(sys, l).not.toMatch(/What good sounds like/);
      expect(sys, l).not.toContain(RHYTHM);
      expect(sys, l).not.toMatch(/On-screen hook:/);
      expect(sys, l).not.toMatch(/You do not have to voice every card/);
      for (const g of Object.values(VOICE_GUIDE)) expect(sys, l).not.toContain(g);
      expect(sys, l).toMatch(/Say ONLY what is on screen, in your own words\./);
      expect(sys, l).toMatch(/Do not repeat a word or idea you already said/);
    }
  });

  it("hook editor: the hook craft and the market's own rule for a guided language, nothing new for the others", async () => {
    const tr = PANEL.find((p) => p.language === "tr")!;
    const de = PANEL.find((p) => p.language === "de")!;
    const a = capture({ hooks: [] });
    await sharpenHooks(a.client, tr, [topic]);
    expect(a.calls[0].system).toContain(HOOK_CRAFT);
    expect(a.calls[0].system).toMatch(/RG 33075/);
    const b = capture({ hooks: [] });
    await sharpenHooks(b.client, de, [topic]);
    expect(b.calls[0].system).not.toContain(HOOK_CRAFT);
    expect(hookCraft("AE")).toMatch(/Gulf/);
    expect(hookCraft("XX")).toBe(HOOK_CRAFT);
  });

  it("compliance (every language): style is not its job, and a fix keeps the sentence's spoken shape", async () => {
    const { client, calls } = capture({ verdict: "pass", issues: [] });
    await reviewCompliance(client, { country: "TR", language: "tr" }, "Ağrı kesici sadece sinyali kısar.");
    expect(calls[0].system).toMatch(/Style is not your job/);
    expect(calls[0].system).toMatch(/about as long as the one it replaces/);
    expect(calls[0].system).toMatch(/Only naming a medicine/);
  });
});

describe("ja and ar after the blind A/B (2026-12-10): KM-198, KM-199 (deterministic, every language)", () => {
  const ja = { language: "ja", address: "formal" as const };
  const ar = { language: "ar", address: "formal" as const };

  it("KM-199: a plain-form sentence in a Japanese voice-over is a slip; polite and noun endings are not", () => {
    // The new arm's opener in the A/B, and the openers both references used to have.
    expect(japanesePlainForm("冷たい水がしみて、あれっと思った。クリーニングのあとは、そういうことがあります。", "ja")).toEqual(["冷たい水がしみて、あれっと思った。"]);
    // A plain-form scene that the next sentence hands to the listener is ordinary speech (the 2026-12-09 ja reference opens so).
    expect(japanesePlainForm("下の前歯の裏を舌でさわると、ざらざらする。そんなことはありませんか。", "ja")).toEqual([]);
    expect(japanesePlainForm("すっきりするまで何回もゆすぐ。よくありますよね。でも、少しもったいないんです。", "ja")).toEqual([]);
    expect(japanesePlainForm("下の前歯の裏を舌でさわると、ざらざらする。それは歯石かもしれません。", "ja")).toEqual(["下の前歯の裏を舌でさわると、ざらざらする。"]);
    expect(japanesePlainForm("冷たい水が急にしみると、びっくりしますよね。たいてい数日でおさまりますよ。やわらかい歯ブラシで磨いてください。知覚過敏用の歯みがき粉もあります。", "ja")).toEqual([]);
    expect(japanesePlainForm("少し味が残っても大丈夫。気にしなくて大丈夫ですよ。", "ja")).toEqual([]);
    expect(japanesePlainForm("It went.", "en")).toEqual([]);
    expect(voiceSlips("冷たい水がしみて、あれっと思った。たいてい数日でおさまりますよ。", ja).join(" ")).toMatch(/KM-199/);
  });

  it("KM-198: a Latin letter or its name in Arabic is caught, on the card and in the voice", () => {
    expect(latinLetterInArabic("بين السنين وحول كل سن على شكل حرف سي.", "ar")).toBe("حرف سي");
    expect(latinLetterInArabic("ثنيه حول السن على شكل C", "ar")).toBe("C");
    expect(latinLetterInArabic("لفّوه حول السن كنصف دائرة، وفيتامين د مهم.", "ar")).toBeUndefined();
    // Elsewhere a letter shape is ordinary speech ("a C shape", 「Cの字」).
    expect(latinLetterInArabic("Curve it into a C shape.", "en")).toBeUndefined();
    expect(latinLetterInArabic("Cの字に沿わせます。", "ja")).toBeUndefined();
    expect(voiceSlips("استخدموه بلطف حول كل سن على شكل حرف سي.", ar).join(" ")).toMatch(/KM-198/);
  });

  it("KM-199: the bared tooth surface in Japanese is a clinical flag; the root surface is not", () => {
    expect(clinicalFlags("歯石が取れると歯の表面が出るので、しみやすくなります。").join(" ")).toMatch(/根もと/);
    expect(clinicalFlags("歯石を取ったあとは、歯の根もとが出て、一時的にしみることがあります。")).toEqual([]);
    expect(clinicalFlags("フッ素は、歯の表面に残っているほど働きやすくなります。")).toEqual([]);
  });

  it("no reference a guided prompt shows trips them", () => {
    for (const e of SHOWN) {
      expect(japanesePlainForm(e.narration, e.language), e.id).toEqual([]);
      expect(latinLetterInArabic(`${e.narration}\n${JSON.stringify(e.scenes)}`, e.language), e.id).toBeUndefined();
    }
  });
});
