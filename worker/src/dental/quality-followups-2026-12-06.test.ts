/**
 * The defects the paid eval E1/V1 of 2026-12-06 found in the script and voice
 * pipeline (docs/KNOWN_MISTAKES.md KM-144 to KM-151), each pinned with the
 * text that was seen. Free and deterministic: no network, no key.
 */
import { describe, expect, it } from "vitest";
import { ACCURACY_SYSTEM, reviewAccuracy } from "./accuracy.js";
import { BLOCKING_CTA, ctaProblems, urgencyPhrase } from "./closing-line.js";
import { calmFixNote, captionProblems, reviewed, scriptBriefParts } from "./week.js";
import { scanWorkerKnownMistakes } from "./known-mistakes-worker.js";
import { speechText } from "./speech-text.js";
import * as el from "./elevenlabs.js";
import { guardConfig } from "../dentvid/spend-guard.js";
import { shootCardFromScript, shootCardText, type ShootCard } from "./shoot-card.js";
import { BRUSHING, US_CLINIC } from "./pipeline-fake.js";
import type { ClinicProfile } from "./profile.js";

const blocking = (cta: string, country = "US") => ctaProblems(cta, country).filter((p) => BLOCKING_CTA.has(p.code));
const ids = (parts: Parameters<typeof scanWorkerKnownMistakes>[0], lang: string) => [...new Set(scanWorkerKnownMistakes(parts, lang).map((h) => h.id))];

/** A fake chat client: answers every call with the next JSON in the list, and keeps what was sent. */
function fakeClient(answers: unknown[]) {
  const sent: { system: string; user: string }[] = [];
  const client = {
    chat: {
      completions: {
        create: async (req: { messages: { role: string; content: string }[] }) => {
          sent.push({ system: req.messages[0].content, user: req.messages.at(-1)!.content });
          const next = answers.length > 1 ? answers.shift() : answers[0];
          return { choices: [{ message: { content: JSON.stringify(next) } }], usage: { prompt_tokens: 1, completion_tokens: 1 } };
        },
      },
    },
  };
  return { client: client as never, sent };
}

describe("KM-144: the accuracy reviewer's fix and the closing-line check no longer deadlock", () => {
  // E1, en-child-first-visit: the reviewer's own fix, word for word.
  const CHILD_FIX =
    '"White or brown spots on a baby tooth? Mention them at the next checkup.": White or brown spots on a baby tooth can be early decay or enamel defects. Telling parents to wait for the next routine checkup could delay care. → White or brown spots on a baby tooth? Don\'t wait for the next checkup. Call your child\'s dentist and have them looked at soon, since they can be early signs of decay.';

  it("the closing-line rule stays: the reviewer's wording is still urgency there", () => {
    expect(blocking("White or brown spots on a baby tooth? Don't wait for the next checkup.").map((p) => p.code)).toEqual(["pressure"]);
    expect(urgencyPhrase(CHILD_FIX)).toMatch(/^Don't wait$/i);
    expect(urgencyPhrase("Have white or brown spots checked soon.")).toBeUndefined();
  });

  it("what the reviser is told agrees with the closing-line check: every wording offered passes it, every wording forbidden is one it rejects", () => {
    const note = calmFixNote([CHILD_FIX], "US")!;
    const [offer, ban] = note.split(' No "');
    const offered = [...offer.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    expect(offered).toEqual(["have it checked soon", "book a visit to have it looked at"]);
    for (const ok of offered) expect(blocking(`White or brown spots on a baby tooth? ${ok[0].toUpperCase()}${ok.slice(1)}.`), ok).toEqual([]);
    const forbidden = [...`"${ban.split(":")[0]}`.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    expect(forbidden).toEqual(["don't wait", "now", "today", "right away"]);
    for (const bad of forbidden) expect(blocking(`Spots on a baby tooth? ${bad} and call us.`).map((p) => p.code), bad).toEqual(["pressure"]);
  });

  it("the reviser gets a non-urgent alternative with a reviewer's fix, and the fixes stay the brief's last line", () => {
    const note = calmFixNote([CHILD_FIX], "US")!;
    expect(note).toMatch(/"Don't wait"/);
    expect(note).toMatch(/"have it checked soon"/);
    const video = scriptBriefParts(US_CLINIC, BRUSHING, [CHILD_FIX]).video;
    expect(video).toContain(note);
    expect(video.endsWith(`A compliance or clinical reviewer required these changes: ${CHILD_FIX}`)).toBe(true);
    // E1, en-filling-sensitivity: a fix with no banned word still comes with the alternative, and names nothing.
    const plain = calmFixNote(['"…mention it at your next check-up.": looser than standard advice → If your bite feels high, call your dentist soon. A quick adjustment usually fixes it.'], "US")!;
    expect(plain).toMatch(/"have it checked soon"/);
    expect(plain).not.toMatch(/keep the advice, not those words/);
    // No fixes, no note; and the note's own alternatives pass the closing-line check.
    expect(calmFixNote([], "US")).toBeUndefined();
    expect(scriptBriefParts(US_CLINIC, BRUSHING, []).video).not.toMatch(/have it checked soon", "book a visit/);
    for (const m of note.matchAll(/"((?:have|book)[^"]+)"/g)) expect(blocking(`Spots on a baby tooth? ${m[1]}.`), m[1]).toEqual([]);
  });

  it("Türkiye: the note keeps the referral out of the closing line and names no banned word as an alternative", () => {
    const fix = '"Sızı geçmezse kontrolde söyleyin.": geç kalınabilir → Sızı iki haftada azalmazsa beklemeyin, hekiminize hemen gösterin.';
    const note = calmFixNote([fix], "TR")!;
    expect(note).toMatch(/"beklemeyin"/);
    expect(note).toMatch(/before the closing/);
    expect(blocking("Sızı iki haftada azalmazsa hekiminize gösterin.", "TR")).toEqual([]);
  });

  it("a structure problem after a reviewer's fix keeps that fix: the reviser cannot drop it and loop (E1: en-filling-sensitivity)", async () => {
    const { client } = fakeClient([{ verdict: "pass", issues: [] }]);
    const seen: string[][] = [];
    const drafts = ["mention it at your next check-up", "Don't wait, call us", "have it checked soon"];
    const out = await reviewed<string>(
      { client },
      "script",
      BRUSHING,
      async (fixes) => (seen.push(fixes), drafts[seen.length - 1]),
      (t) => t,
      async (t) =>
        t === drafts[2]
          ? { verdict: "pass", issues: [] }
          : { verdict: "revise", issues: [{ quote: t, problem: "looser than standard advice", fix: "If your bite feels high, call your dentist soon." }] },
      US_CLINIC,
      (t) => (/don't wait/i.test(t) ? ['cta: urgency in the CTA: "Don\'t wait"'] : []),
    );
    expect(out.ok).toBe(true);
    expect(seen[1].join(" | ")).toMatch(/call your dentist soon/);
    // The third brief has the structure problem AND the reviewer's requirement it was written for.
    expect(seen[2][0]).toMatch(/urgency in the CTA/);
    expect(seen[2].join(" | ")).toMatch(/call your dentist soon/);
  });

  it("a structure problem on a first draft is sent back alone, as before", async () => {
    const { client } = fakeClient([{ verdict: "pass", issues: [] }]);
    const seen: string[][] = [];
    await reviewed<string>({ client }, "script", BRUSHING, async (fixes) => (seen.push(fixes), seen.length === 1 ? "bad" : "good"), (t) => t, async () => ({ verdict: "pass", issues: [] }), US_CLINIC, (t) => (t === "bad" ? ["hook: too generic"] : []));
    expect(seen).toEqual([[], ["hook: too generic"]]);
  });
});

describe("KM-145: KM-47 reads the German reason as German is written", () => {
  // E1, de-aligner-getraenke: rejected three times, the last with the reason on screen.
  const hook = "Kaffee mit Aligner im Mund? Die Schiene färbt sich.";
  it("passes the line the eval's writer added", () => {
    expect(ids({ hook, screen: ["Mit Aligner im Mund: nur Wasser. Zuckriges und Säuerliches erhöht das Kariesrisiko."] }, "de")).toEqual([]);
  });
  it.each([
    "Zuckriges bleibt unter der Schiene an den Zähnen.",
    "Säuerliches greift die Zähne unter der Schiene an.",
    "Unter der Schiene steigt sonst das Kariesrisiko.",
    "Saure Getränke lösen den Zahnschmelz an.",
    "Gezuckerte Getränke bleiben unter der Schiene.",
    "Das wirkt kariesfördernd.",
    "Limonade ist zuckerhaltig und säurehaltig.",
  ])("de: %s", (why) => {
    expect(ids({ hook, screen: ["Mit Aligner im Mund: nur Wasser.", why] }, "de")).toEqual([]);
  });
  it("tr: asidik içecek counts as the reason too", () => {
    expect(ids({ screen: ["Şeffaf plak takılıyken yalnızca su için.", "Asidik içecekler plağın altında dişte kalır."] }, "tr")).toEqual([]);
  });
  it("another language's everyday word is not the reason (review of PR #339): French \"saurez\", Spanish \"asidua\"", () => {
    expect(ids({ screen: ["Avec les gouttières : uniquement de l'eau.", "Vous saurez pourquoi elles jaunissent."] }, "fr")).toEqual(["KM-47"]);
    expect(ids({ screen: ["Con los alineadores puestos: solo agua.", "Una limpieza asidua evita las manchas."] }, "es")).toEqual(["KM-47"]);
    // The real reason still counts in both.
    expect(ids({ screen: ["Avec les gouttières : uniquement de l'eau.", "Le sucre reste contre les dents."] }, "fr")).toEqual([]);
    expect(ids({ screen: ["Con los alineadores puestos: solo agua.", "El azúcar queda contra los dientes."] }, "es")).toEqual([]);
  });
  it.each(["Saures greift den Schmelz an.", "Mit saurem Saft unter der Schiene leidet der Schmelz.", "Bei sauren Getränken leidet der Schmelz.", "Asidi yüksek içecekler dişte kalır."])("an inflected form still counts: %s", (why) => {
    expect(ids({ hook, screen: ["Mit Aligner im Mund: nur Wasser.", why] }, "de")).toEqual([]);
  });
  it("still sends back staining as the only reason, and a word that merely looks like sugar", () => {
    expect(ids({ hook, screen: ["Mit Aligner im Mund: nur Wasser."] }, "de")).toEqual(["KM-47"]);
    expect(ids({ hook, screen: ["Kein Grund zu zucken: mit Schiene nur Wasser."] }, "de")).toEqual(["KM-47"]);
  });
});

describe("KM-146: German abbreviations take the case of the sentence (V1 de-terms)", () => {
  const de = (t: string) => speechText(t, "de");
  it("the take that was voiced: Nach der PZR", () => {
    expect(de("Nach der PZR ist der Zahnstein weg.")).toBe("Nach der professionellen Zahnreinigung ist der Zahnstein weg.");
  });
  it.each([
    ["Eine PZR dauert meist eine knappe Stunde.", "Eine professionelle Zahnreinigung dauert meist eine knappe Stunde."],
    ["Die PZR entfernt Beläge.", "Die professionelle Zahnreinigung entfernt Beläge."],
    ["Bei einer PZR wird poliert.", "Bei einer professionellen Zahnreinigung wird poliert."],
    ["Kommen Sie zur PZR.", "Kommen Sie zur professionellen Zahnreinigung."],
    ["Vor Ihrer PZR normal putzen.", "Vor Ihrer professionellen Zahnreinigung normal putzen."],
    ["Nach PZR kurz empfindlich.", "Nach professioneller Zahnreinigung kurz empfindlich."],
    ["Ohne PZR bleibt Zahnstein.", "Ohne professionelle Zahnreinigung bleibt Zahnstein."],
    ["PZR hilft dem Zahnfleisch.", "Professionelle Zahnreinigung hilft dem Zahnfleisch."],
    ["Ihr PZR-Termin dauert eine Stunde.", "Ihr Zahnreinigungs-Termin dauert eine Stunde."],
  ])("%s", (written, spoken) => {
    expect(de(written)).toBe(spoken);
  });
  // Review of PR #339: the commonest phrasing has an adjective before the abbreviation.
  it.each([
    ["Sprechen Sie uns bei Ihrer nächsten PZR darauf an.", "Sprechen Sie uns bei Ihrer nächsten professionellen Zahnreinigung darauf an."],
    ["Seit der letzten PZR ist ein halbes Jahr vergangen.", "Seit der letzten professionellen Zahnreinigung ist ein halbes Jahr vergangen."],
    ["Mit regelmäßiger PZR bleibt das Zahnfleisch ruhig.", "Mit regelmäßiger professioneller Zahnreinigung bleibt das Zahnfleisch ruhig."],
    ["Eine gründliche PZR dauert länger.", "Eine gründliche professionelle Zahnreinigung dauert länger."],
    // A verb or a noun before it is not an adjective.
    ["Wir empfehlen PZR zweimal im Jahr.", "Wir empfehlen professionelle Zahnreinigung zweimal im Jahr."],
    ["Nach dem Essen PZR? Kein Problem.", "Nach dem Essen professionelle Zahnreinigung? Kein Problem."],
    // Introduced in brackets after its own long form: said once.
    ["Die professionelle Zahnreinigung (PZR) entfernt Beläge.", "Die professionelle Zahnreinigung entfernt Beläge."],
  ])("with an adjective, a verb or its own long form before it: %s", (written, spoken) => {
    expect(de(written)).toBe(spoken);
  });
});

describe("KM-147: a Turkish suffix joins the spelled-out unit without an apostrophe (V1 tr-terms)", () => {
  const tr = (t: string) => speechText(t, "tr");
  it("the take that was voiced: 3,5 mm'lik", () => {
    const s = tr("Diş taşı temizliğinde 3,5 mm'lik cepleri ölçeriz.");
    expect(s).toContain("üç buçuk milimetrelik cepleri");
    expect(s).not.toMatch(/milimetre['’]/);
  });
  it("other suffixes and units, straight or curly apostrophe", () => {
    expect(tr("Cep 5 mm’ye kadar ölçülür.")).toBe("Cep beş milimetreye kadar ölçülür.");
    expect(tr("2 dk'lık fırçalama yeter.")).toBe("İki dakikalık fırçalama yeter.");
    expect(tr("10 ml'lik ölçek kullanın.")).toBe("On mililitrelik ölçek kullanın.");
  });
  it("a unit with no suffix is read as before", () => {
    expect(tr("İmplant yaklaşık 10 mm uzunluktadır.")).toBe("İmplant yaklaşık on milimetre uzunluktadır.");
  });
});

describe("KM-148: an English unit before its noun is singular (V1 en-terms)", () => {
  const en = (t: string) => speechText(t, "en");
  it("the take that was voiced: a 3.5 mm pocket", () => {
    expect(en("After scaling we recheck a 3.5 mm pocket in 6 to 8 weeks.")).toBe("After scaling we recheck a 3.5 millimeter pocket in 6 to 8 weeks.");
  });
  it.each([
    ["Use a 2 min timer.", "Use a 2 minute timer."],
    ["Leave a 5-mm gap.", "Leave a 5 millimeter gap."],
    ["That 4 mm pocket is measured again.", "That 4 millimeter pocket is measured again."],
    ["We measure every 3 mm pocket.", "We measure every 3 millimeter pocket."],
  ])("attributive: %s", (written, spoken) => {
    expect(en(written)).toBe(spoken);
  });
  it.each([
    ["The pocket is 3.5 mm deep.", "The pocket is 3.5 millimeters deep."],
    ["Brush 2x a day, e.g. for 2 min, i.e. every morning & night.", "Brush 2 times a day, for example for 2 minutes, that is every morning and night."],
    ["Wait the 30 min after eating.", "Wait the 30 minutes after eating."],
    ["Clean the 2 mm between the teeth.", "Clean the 2 millimeters between the teeth."],
    ["Only 1 mm is left.", "Only 1 millimeter is left."],
  ])("a measure stays plural: %s", (written, spoken) => {
    expect(en(written)).toBe(spoken);
  });
  // Review of PR #339: after "the", "every", "your"… a measure is as likely as an
  // attribute, and a wrong singular ("every 2 hour") is worse than the old plural.
  it.each([
    ["Every 2 hrs take a short break.", "Every 2 hours take a short break."],
    ["Change the gauze every 30 min during the first day.", "Change the gauze every 30 minutes during the first day."],
    ["Rinse with the 10 ml your dentist gave you.", "Rinse with the 10 milliliters your dentist gave you."],
    ["In the 30 min following a meal, enamel is softer.", "In the 30 minutes following a meal, enamel is softer."],
    ["Each 5 ml contains fluoride.", "Each 5 milliliters contains fluoride."],
    ["Another 5 min won't hurt.", "Another 5 minutes won't hurt."],
    ["Those last 2 mm matter. The 2 mm matter.", "Those last 2 millimeters matter. The 2 millimeters matter."],
  ])("a measure after a determiner stays plural: %s", (written, spoken) => {
    expect(en(written)).toBe(spoken);
  });
  it.each([
    ["Your 20 min appointment is short.", "Your 20 minute appointment is short."],
    ["Take the 400 mg tablets as prescribed.", "Take the 400 milligram tablets as prescribed."],
    ["Book a 1-hr visit.", "Book a 1 hour visit."],
    ["It is a 5 mm deep pocket.", "It is a 5 millimeter deep pocket."],
  ])("attributive after a determiner, with a noun the list knows: %s", (written, spoken) => {
    expect(en(written)).toBe(spoken);
  });
  it.each([
    ["es", "Cepilla 2 min, bolsas de 4 mm.", "Cepilla 2 minutos, bolsas de 4 milímetros."],
    ["fr", "Brossez 2 min, poches de 4 mm.", "Brossez 2 minutes, poches de 4 millimètres."],
    ["de", "Taschen ab 4 mm, 2 Min. putzen.", "Taschen ab 4 Millimeter, 2 Minuten putzen."],
    ["de", "Eine 5-mm-Tasche wird kontrolliert.", "Eine 5-mm-Tasche wird kontrolliert."],
    ["fr", "Une poche de 5-mm.", "Une poche de 5-mm."],
    ["pl", "Szczotkuj 2 min, kieszonki 4 mm.", "Szczotkuj 2 min, kieszonki 4 mm."],
    ["ja", "4 mm以上のポケット。", "4 mm以上のポケット。"],
    ["ar", "جيوب بعمق 4 mm أو أكثر.", "جيوب بعمق 4 mm أو أكثر."],
  ])("%s is read as before the change: %s", (lang, written, spoken) => {
    expect(speechText(written, lang)).toBe(spoken);
  });
});

describe("KM-149: ElevenLabs bills 0.44 credits a character, not 1 (V1 manifest)", () => {
  // V1 manifest, characters sent → credits billed, on eleven_multilingual_v2 and on v4 alike.
  const BILLED: [number, number][] = [[468, 206], [249, 110], [329, 145], [209, 92], [363, 160], [288, 127]];
  it("the estimate matches every take ElevenLabs billed", () => {
    expect(el.ELEVEN_CREDITS_PER_CHAR).toBe(0.44);
    for (const [chars, billed] of BILLED) expect(el.ttsCredits(chars, {}), `${chars} characters`).toBe(billed);
  });
  it("the metered cost is credits times the plan's rate (it was 2.3x too high)", () => {
    expect(el.ttsCostUsd(400, {})).toBeCloseTo(0.0528, 6);
    expect(el.ttsCostUsd(400, { DENTVID_ELEVEN_USD_PER_1K_CHARS: "0.22" })).toBeCloseTo(0.03872, 6);
    // A model that bills differently: the factor is a setting; nonsense falls back to the measured one.
    expect(el.ttsCredits(400, { DENTVID_ELEVEN_CREDITS_PER_CHAR: "1" })).toBe(400);
    expect(el.ttsCredits(400, { DENTVID_ELEVEN_CREDITS_PER_CHAR: "0" })).toBe(176);
    expect(el.ttsCredits(400, { DENTVID_ELEVEN_CREDITS_PER_CHAR: "abc" })).toBe(176);
  });
  it("no cap moved: the spend guard still reserves one credit a character", () => {
    expect(el.RESERVED_CREDITS_PER_CHAR).toBe(1);
    expect(el.elevenSurchargePerVideoUsd({})).toBeCloseTo(0.1215, 6);
    // A lower factor in the environment lowers the estimate, never a reservation.
    expect(el.elevenSurchargePerVideoUsd({ DENTVID_ELEVEN_CREDITS_PER_CHAR: "0.1" })).toBeCloseTo(0.1215, 6);
    // The numbers main had before this change, as literals. The video inspector's own reserve
    // (inspect/config.ts, $0.10 a video in shadow, its cap when on) is pinned in spend-guard-claude.test.ts.
    const g = guardConfig({ DENTVID_INSPECT: "off" });
    expect(g.costUsd).toEqual({ week: 2.21, restyle: 0.15, recording: 0.75, topup: 1.36, change: 0.52, practice: 2.89 });
    expect(g.dailyUsd).toBe(88.4);
    expect(g.monthlyUsd).toBe(300);
    expect(g.clinicDailyUsd).toBe(28.9);
    expect(guardConfig({ DENTVID_INSPECT: "off", DENTVID_ELEVEN_CREDITS_PER_CHAR: "0.1" })).toEqual(g);
  });
});

describe("KM-150: the card's reviewer reads the card against the approved script", () => {
  // E1, en-aligner-care: the script's review passed "Once a day"; the card's review asked for "Twice a day".
  const SCRIPT =
    "Aligners smell off by the evening?\nThe smell is usually bacteria building up on the plastic.\nOnce a day, brush them gently without toothpaste, rinse them, and brush your teeth before they go back in. Use cool water, because it keeps their shape.";
  const CARD: ShootCard = {
    opening: "Do your aligners smell off by the evening?",
    points: ["The smell is usually bacteria building up on the plastic.", "Once a day, brush your aligners gently, without toothpaste."],
    closing: "Use cool water, because it keeps their shape.",
    avoid: ["promises"],
    setup: ["Film vertically"],
    minutes: 2,
  };
  const profile = { ...US_CLINIC } as ClinicProfile;
  const topic = { title: "Keeping clear aligners clean", pillar: "education", question: "How do I keep my aligners from smelling?", hook: "Aligners smell off by the evening?", service: "Clear aligners" } as never;

  it("the default review sends the approved script as the reference, under the script reviewer's own system prompt", async () => {
    const { client, sent } = fakeClient([CARD, { verdict: "pass", issues: [] }]);
    const card = await shootCardFromScript(client, profile, topic, SCRIPT);
    expect(card).toBeDefined();
    const review = sent[1];
    // Byte for byte the script review's system prompt: one clinical reference, one cache entry.
    expect(review.system).toBe(ACCURACY_SYSTEM);
    expect(review.user).toContain(SCRIPT);
    expect(review.user).toContain(shootCardText(CARD));
    expect(review.user.indexOf(SCRIPT)).toBeLessThan(review.user.indexOf(shootCardText(CARD)));
    expect(review.user).toMatch(/already passed this review/i);
    expect(review.user).toMatch(/amount, frequency/);
  });

  it("the script's own review is sent as before, with no reference block", async () => {
    const { client, sent } = fakeClient([{ verdict: "pass", issues: [] }]);
    await reviewAccuracy(client, profile, topic, { script: SCRIPT });
    expect(sent[0].system).toBe(ACCURACY_SYSTEM);
    expect(sent[0].user).not.toMatch(/already passed this review/i);
    expect(sent[0].user).toContain(`VIDEO SCRIPT:\n${SCRIPT}`);
  });
});

describe("KM-151: \"sakin bir şekilde\" in a Turkish instruction (E1 captions)", () => {
  // The two captions of the eval, word for word.
  const IMPLANT = "Şişlik ya da ağrı günlerce artıyorsa, rutin kontrolü beklemeden kendi hekiminize sakin bir şekilde gösterin.";
  const SENSITIVITY = "Sızı iki haftada azalmazsa ya da geceleri sizi uyandırırsa, rutin kontrolünüzü beklemeden dişinizi kendi hekiminize gösterin. Sakin bir şekilde, en kısa sürede bunu yapmanız yerinde olur.";
  it.each([IMPLANT, SENSITIVITY])("catches: %s", (caption) => {
    expect(ids({ caption }, "tr")).toEqual(["KM-151"]);
    expect(captionProblems(caption, "Şişlik ya da ağrı günlerce artıyorsa hekiminize gösterin.", "TR", { language: "tr" }).join(" ")).toMatch(/KM-151/);
  });
  it("in the narration and on screen too, and as sakince or sakin bir biçimde", () => {
    expect(ids({ narration: "Ağrı artarsa hekiminize sakince gösterin." }, "tr")).toEqual(["KM-151"]);
    expect(ids({ screen: ["Hekiminize sakin bir biçimde gösterin"] }, "tr")).toEqual(["KM-151"]);
  });
  it("leaves real calm alone: telling a child, breathing", () => {
    expect(ids({ caption: "Çocuğunuza ilk muayeneyi sakin bir şekilde anlatın." }, "tr")).toEqual([]);
    expect(ids({ narration: "Koltukta sakince nefes alın." }, "tr")).toEqual([]);
    expect(ids({ caption: "Diş etiniz birkaç günde sakinleşir." }, "tr")).toEqual([]);
    expect(ids({ caption: IMPLANT.replace(" sakin bir şekilde", "") }, "tr")).toEqual([]);
  });
  it("Turkish only", () => {
    expect(ids({ caption: IMPLANT }, "en")).toEqual([]);
  });
});
