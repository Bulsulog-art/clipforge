import { describe, it, expect } from "vitest";
import { givesAwayTakeaway, sharpenHooks, usableHook, type Topic } from "./strategist.js";
import { HOOK_BANK } from "./examples.js";
import { narrate } from "./narrate.js";
import { scriptBrief } from "./week.js";
import { namesClinic } from "./style.js";
import { wrongLanguage } from "./claims.js";
import { writePostCopy } from "./copywriter.js";
import { clinicProfileSchema } from "./profile.js";
import type { ScenePlan } from "../remotion/scene-plan.js";

/** Content-quality round of 2026-12-01 (docs/QUALITY.md "Round 2026-12-01", KM-59). */

const PL = clinicProfileSchema.parse({ name: "Gabinet", city: "Kraków", country: "PL", language: "pl", tone: "warm", address: "formal", services: ["Wybielanie zębów", "Implanty"] });
const EN = clinicProfileSchema.parse({ name: "Practice", city: "Austin", country: "US", language: "en", tone: "calm", address: "informal", services: ["Teeth whitening", "Dental implants"] });

/** A client that records every system and user prompt and answers with `content`. */
function recorder(content: string) {
  const calls: { system: string; user: string }[] = [];
  const client = {
    chat: {
      completions: {
        create: async (body: { messages: { role: string; content: string }[] }) => {
          calls.push({ system: body.messages.find((m) => m.role === "system")!.content, user: body.messages.find((m) => m.role === "user")!.content });
          return { choices: [{ message: { content } }] };
        },
      },
    },
  } as never;
  return { client, calls };
}

describe("KM-59: a hook that already says the takeaway", () => {
  it("flags the statement hooks the judge scored 2/5 for giving the answer away", () => {
    expect(givesAwayTakeaway("Wybielanie nie rozjaśni plomb.", "Wybielanie nie rozjaśnia plomb ani koron, ich kolor zostaje taki sam.", "pl")).toBe(true);
    expect(givesAwayTakeaway("Whitening won't lighten fillings.", "Whitening won't lighten fillings or crowns.", "en")).toBe(true);
    expect(givesAwayTakeaway("İmplanttan sonra dişi bekleten şey kemiğiniz.", "İmplanttan sonra dişin gelmesi için kemiğin iyileşmesi beklenir.", "tr")).toBe(true);
  });

  it("leaves open hooks, questions, short hooks, Japanese and topics without a takeaway alone", () => {
    expect(givesAwayTakeaway("That twinge after whitening? Here's why.", "Sensitivity after whitening usually fades in a few days.", "en")).toBe(false);
    expect(givesAwayTakeaway("Fırçadan sonra lavabodaki o pembe köpük…", "Fırçalarken kanayan diş eti, o bölgeyi daha nazik ama düzenli temizlemenin işaretidir.", "tr")).toBe(false);
    expect(givesAwayTakeaway("Das Implantat sitzt. Der Zahn fehlt trotzdem noch.", "Nach dem Implantat braucht der Knochen meist einige Monate, bevor die Krone kommt.", "de")).toBe(false);
    expect(givesAwayTakeaway("Brushing harder doesn't clean better.", "Brush gently with a soft brush; pressing harder doesn't remove more plaque.", "en")).toBe(false);
    expect(givesAwayTakeaway("Does whitening lighten fillings?", "Whitening won't lighten fillings.", "en")).toBe(false);
    expect(givesAwayTakeaway("ホワイトニングで詰め物は白くなりません。", "ホワイトニングで詰め物は白くなりません。", "ja")).toBe(false);
    expect(givesAwayTakeaway("Whitening won't lighten fillings.", undefined, "en")).toBe(false);
  });

  it("never rejects a hook of the 10-language hook bank against an unrelated takeaway", () => {
    for (const [lang, hooks] of Object.entries(HOOK_BANK))
      for (const h of hooks) expect(givesAwayTakeaway(h, "Implant healing usually takes a few months before the crown.", lang) || !usableHook(h, lang), `${lang}: ${h}`).toBe(false);
  });

  it("the hook editor sees the takeaway, and passes over a candidate that gives it away", async () => {
    const topic: Topic = { title: "Whitening and fillings", pillar: "myth", question: "Will whitening lighten my fillings?", hook: "Whitening and your fillings.", service: "Teeth whitening", takeaway: "Whitening won't lighten fillings or crowns." };
    const { client, calls } = recorder(
      JSON.stringify({ hooks: [{ index: 0, candidates: [{ hook: "Whitening won't lighten fillings.", score: 5 }, { hook: "Front fillings after whitening? Look closer.", score: 4 }] }] }),
    );
    const [out] = await sharpenHooks(client, EN, [topic]);
    expect(out.hook).toBe("Front fillings after whitening? Look closer.");
    expect(calls[0].user).toContain(`takeaway (the hook must NOT give this away): "Whitening won't lighten fillings or crowns."`);
    expect(calls[0].system).toMatch(/a hook that already says the takeaway scores 1/);
    expect(calls[0].system).toMatch(/2 = a flat statement of fact, or a vague teaser that names nothing/);
  });
});

describe("narrator: a dentist talking, not a checklist", () => {
  const plan = { scenes: [{ kind: "hook", text: "Wybielanie a plomby", seconds: 2 }, { kind: "statement", text: "Plomby nie zmieniają koloru.", seconds: 4 }, { kind: "cta", text: "Zapytaj przy kontroli.", seconds: 3 }], voiceover: { text: "x", voice: "nova" } } as unknown as ScenePlan;
  const topic: Topic = { title: "Wybielanie a plomby", pillar: "myth", question: "Czy wybielanie rozjaśni plomby?", hook: "Wybielanie a plomby", service: "Wybielanie zębów" };

  it("asks for one reason instead of parallel lists, the dentist's own voice, and a light touch on the polite form", async () => {
    const { client, calls } = recorder(JSON.stringify({ text: "Plomby po wybielaniu zostają w swoim kolorze, bo żel działa tylko na szkliwo." }));
    await narrate(client, PL, topic, plan);
    const sys = calls[0].system;
    expect(sys).toMatch(/The middle is a conversation, not a checklist/);
    expect(sys).toMatch(/Never a run of parallel sentences/);
    expect(sys).toMatch(/You ARE the dentist: speak as "I" or "we"\. Refer to "your dentist" in the third person at most once/);
    expect(sys).toMatch(/not in every sentence/);
    // The warning-sign safety rule stays; outside Türkiye it no longer says "their own dentist" (KM-102).
    expect(sys).toMatch(/have it checked soon"; never "your own dentist": you are their dentist\) soon, without waiting for the routine check-up/);
  });
});

describe("script brief: focused warning signs", () => {
  it("allows one warning-sign line and no stacked red-flag checklist, next to the unchanged safety rule", () => {
    const topic: Topic = { title: "Bleeding gums", pillar: "prevention", question: "Why do my gums bleed?", hook: "Pink in the sink after brushing…", service: "Teeth whitening" };
    const brief = scriptBrief(EN, topic);
    expect(brief).toMatch(/Warning signs take at most one scene or line/);
    expect(brief).toMatch(/never a stacked checklist of red flags/);
    // KM-102: outside Türkiye the clinic is the viewer's dentist.
    expect(brief).toMatch(/say calmly to have them checked soon \("have it checked soon", "get it looked at"\), without waiting for the next routine check-up/);
    expect(brief).toMatch(/Never "your own dentist" or "their own dentist": this clinic is the viewer's dentist/);
    expect(scriptBrief({ ...EN, country: "TR", language: "tr" }, topic)).toMatch(/have them looked at by their own dentist soon, without waiting for the next routine check-up/);
  });
});

describe("KM-60: a dental word of the clinic's name is not the clinic's name", () => {
  it("passes the closing lines that were sent back three times for 'dentaire'", () => {
    expect(namesClinic("Un doute sur vos gencives ? Parlez-en à votre prochain contrôle dentaire.", "Cabinet Dentaire Exemple")).toBe(false);
    expect(namesClinic("Zapytaj o higienizację w gabinecie stomatologicznym.", "Przykładowy Gabinet Stomatologiczny")).toBe(false);
    expect(namesClinic("Pergunte na próxima consulta dentária.", "Clínica Dentária Exemplo")).toBe(false);
  });
  it("still sees the clinic's name itself", () => {
    expect(namesClinic("Passez au Cabinet Dentaire Exemple.", "Cabinet Dentaire Exemple")).toBe(true);
    expect(namesClinic("Zapraszamy do Przykładowy gabinet.", "Przykładowy Gabinet Stomatologiczny")).toBe(true);
    expect(namesClinic("Fragen Sie in der Praxis Viktualienmarkt.", "Zahnpraxis am Viktualienmarkt")).toBe(true);
  });
});

describe("KM-61: the caption ends a warning-sign video the way the video does", () => {
  it("tells the caption writer not to send a warning sign to the next check-up, in every market", async () => {
    for (const p of [EN, PL]) {
      const { client, calls } = recorder(JSON.stringify({ caption: "Ein Riss nach dem Nougat?", hashtags: ["zahn", "zaehne", "zahnarzt"] }));
      await writePostCopy(client, p, { title: "Crack", pillar: "education", question: "Is my tooth cracked?", hook: "That crack on nougat…", service: p.services[0] });
      expect(calls[0].system).toMatch(/When the video names a warning sign .* never "at your next check-up" for that sign, never "book as soon as possible"/);
    }
  });
});

describe("KM-62: a correct sentence is not 'in another language' because of a shared short word", () => {
  it("keeps the German and Polish lines the eval lost videos to", () => {
    expect(wrongLanguage(["Hält es an oder pocht es, lassen Sie es bald zahnärztlich abklären."], "de")).toEqual([]);
    expect(wrongLanguage(["Do herbaty nakładki trafiają do pudełka."], "pl")).toEqual([]);
    expect(wrongLanguage(["Zdejmujemy tylko do jedzenia, do picia czegoś innego niż woda i do mycia zębów."], "pl")).toEqual([]);
    expect(wrongLanguage(["Un peu de café et de thé, puis de l'eau."], "fr")).toEqual([]);
  });
  it("still catches a sentence really written in another language", () => {
    expect(wrongLanguage(["Die Schiene ist nicht für den Kaffee."], "pl")).toHaveLength(1);
    expect(wrongLanguage(["Bu tedavi için bir hekim ile konuşun ve sonra karar verin."], "de")).toHaveLength(1);
    expect(wrongLanguage(["Here's why the tray stays in."], "es")).toHaveLength(1);
  });
});
