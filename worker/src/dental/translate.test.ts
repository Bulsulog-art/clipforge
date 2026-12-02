import type OpenAI from "openai";
import { describe, expect, it } from "vitest";
import { applyFields, overLimit, planFields, produceTranslation, secondProfile } from "./translate.js";
import { clinicProfileSchema } from "./profile.js";
import type { ScenePlan } from "../remotion/scene-plan.js";
import { TR_MANDATORY_NOTICE } from "./mandatory-notice.js";
import { clinicVoice } from "./voice.js";
import { ELEVEN_VOICES, ELEVEN_VOICES_ES_AMERICAS } from "./elevenlabs.js";

/**
 * Practice's second-language version (dental/translate.ts): only the texts change, the
 * translation passes the same compliance and accuracy reviews as a new script (in that
 * language, for the clinic's own market), and a refusal turns down this version only.
 * The model is a fake that answers by the system prompt; nothing reaches the network.
 */

const PROFILE = clinicProfileSchema.parse({
  name: "Sample Dental Practice",
  country: "US",
  language: "en",
  services: ["cleanings", "whitening"],
  address: "informal",
  narratorVoice: "male",
  narratorVoiceId: "Gfpl8Yo74Is0W6cPUWWT",
  closingLine: "Questions about your gums? Ask at your next visit.",
  secondLanguage: "es",
});

const TOPIC = { title: "Bleeding gums when brushing", question: "Why do my gums bleed?", hook: "Pink in the sink?", service: "cleanings", pillar: "education" } as never;

const SOURCE: ScenePlan & { footageIds: number[] } = {
  title: "Bleeding gums when brushing",
  aspect: "9:16",
  theme: "editorial",
  scenes: [
    { kind: "hook", text: "Pink in the sink after brushing?", seconds: 3 },
    { kind: "statement", text: "Gums that bleed are often a sign of plaque along the gumline.", emphasis: ["plaque"], seconds: 5 },
    { kind: "list", heading: "What can help", items: ["Brush gently twice a day", "Clean between your teeth daily"], seconds: 5 },
    { kind: "footage", source: { type: "stock", query: "toothbrush sink" }, caption: "Gentle strokes along the gumline", seconds: 4 },
    { kind: "cta", text: "Bleeding that lasts? Ask your dentist.", handle: "@smiledental", seconds: 3 },
  ],
  voiceover: {
    text: "Seeing pink in the sink after brushing is common. Bleeding gums are often a sign of plaque building up along the gumline. Brushing gently twice a day and cleaning between your teeth every day can help. If the bleeding lasts more than a week or two, ask your dentist to take a look.",
    voice: "onyx",
  },
  music: "none",
  footageIds: [42],
};

const ES: Record<string, string> = {
  title: "Encías que sangran al cepillarse",
  "s0.text": "¿Rosa en el lavabo después de cepillarte?",
  "s1.text": "Las encías que sangran suelen indicar placa junto a la encía.",
  "s1.emphasis0": "placa",
  "s2.heading": "Qué puede ayudar",
  "s2.item0": "Cepíllate con suavidad dos veces al día",
  "s2.item1": "Limpia entre los dientes cada día",
  "s3.caption": "Movimientos suaves junto a la encía",
  "s4.text": "¿El sangrado continúa? Consulta a tu dentista.",
  voiceover:
    "Ver un poco de rosa en el lavabo después de cepillarte es frecuente. Las encías que sangran suelen indicar que se acumula placa junto a la encía. Cepillarte con suavidad dos veces al día y limpiar entre los dientes cada día puede ayudar. Si el sangrado dura más de una o dos semanas, pide a tu dentista que lo revise.",
};

function fakeClient(script: { caption?: string; texts?: Record<string, string>[]; reviews?: ("pass" | "revise" | "block")[]; accuracy?: ("pass" | "revise" | "block")[] }) {
  const calls: { system: string; user: string }[] = [];
  const texts = [...(script.texts ?? [ES])];
  const reviews = [...(script.reviews ?? [])];
  const accuracy = [...(script.accuracy ?? [])];
  const client = {
    chat: {
      completions: {
        create: async (req: { messages: { role: string; content: string }[] }) => {
          const system = req.messages[0].content;
          const user = req.messages[1].content;
          calls.push({ system, user });
          let body: unknown;
          if (system.startsWith("You translate") && user.startsWith("Translate these texts")) body = { texts: texts.length > 1 ? texts.shift() : texts[0] };
          else if (system.startsWith("You translate"))
            body = { caption: script.caption ?? "Las encías que sangran suelen tener que ver con la placa.\n\nUn cepillado suave y limpiar entre los dientes pueden ayudar.", hashtags: ["#encias", "#saluddental", "#higienebucal"] };
          else if (system.startsWith("You review")) {
            const v = reviews.shift() ?? "pass";
            body = { verdict: v, issues: v === "pass" ? [] : [{ quote: "x", problem: "too strong", fix: "soften" }] };
          } else if (system.startsWith("You are a careful general dentist")) {
            const v = accuracy.shift() ?? "pass";
            body = { verdict: v, issues: v === "pass" ? [] : [{ quote: "x", problem: "not accurate", fix: "say it more carefully" }] };
          }
          return { choices: [{ message: { content: JSON.stringify(body ?? {}) } }] };
        },
      },
    },
  } as unknown as OpenAI;
  return { client, calls };
}

describe("planFields / applyFields", () => {
  it("lists every text the viewer reads or hears, with its schema limit, and nothing else", () => {
    const ids = planFields(SOURCE).map((f) => f.id);
    expect(ids).toEqual(["title", "s0.text", "s1.text", "s1.emphasis0", "s2.heading", "s2.item0", "s2.item1", "s3.caption", "s4.text", "voiceover"]);
    expect(planFields(SOURCE).find((f) => f.id === "s0.text")?.max).toBe(90);
  });

  it("replaces the texts and keeps the structure: kinds, seconds, the stock query, the handle, the clips", () => {
    const out = applyFields(SOURCE, ES);
    expect(out.scenes.map((s) => [s.kind, s.seconds])).toEqual(SOURCE.scenes.map((s) => [s.kind, s.seconds]));
    expect(out.scenes[3]).toMatchObject({ source: { type: "stock", query: "toothbrush sink" }, caption: ES["s3.caption"] });
    expect(out.scenes[4]).toMatchObject({ handle: "@smiledental", text: ES["s4.text"] });
    expect(out.footageIds).toEqual([42]);
    expect(out.voiceover?.text).toBe(ES.voiceover);
    expect(out.title).toBe(ES.title);
  });

  it("drops an emphasis word that is not in the translated line, and keeps a missing text as it was", () => {
    const out = applyFields(SOURCE, { ...ES, "s1.emphasis0": "sarro", "s2.heading": "" });
    expect(out.scenes[1]).not.toHaveProperty("emphasis");
    expect(out.scenes[2]).toMatchObject({ heading: "What can help" });
  });

  it("overLimit names a text over its limit", () => {
    expect(overLimit(planFields(SOURCE), { "s0.text": "x".repeat(91) })[0]).toMatch(/"s0.text" is 91 characters; it must fit in 90/);
    expect(overLimit(planFields(SOURCE), ES)).toEqual([]);
  });
});

describe("secondProfile", () => {
  it("same clinic and market, the other language, the clinic's narrator; no voice id, no first-language closing line", () => {
    const p = secondProfile(PROFILE, "es");
    expect(p).toMatchObject({ name: "Sample Dental Practice", country: "US", language: "es", narratorVoice: "male" });
    expect(p).not.toHaveProperty("narratorVoiceId");
    expect(p).not.toHaveProperty("closingLine");
    expect(p).not.toHaveProperty("secondLanguage");
  });
});

describe("a US clinic's Spanish version is Latin American Spanish (KM-87)", () => {
  it("the version's narrator is the Latin American voice of the clinic's gender, not Spain's", () => {
    // The first Practice week (2026-12-02) was narrated in Castilian by Lydia.
    expect(clinicVoice(secondProfile(PROFILE, "es"), {}).eleven.voiceId).toBe(ELEVEN_VOICES_ES_AMERICAS.male);
    expect(clinicVoice(secondProfile({ ...PROFILE, narratorVoice: "female", narratorVoiceId: undefined }, "es"), {}).eleven.voiceId).toBe(ELEVEN_VOICES_ES_AMERICAS.female);
    // A clinic in Spain keeps the Castilian voice.
    expect(clinicVoice(secondProfile({ ...PROFILE, country: "ES", narratorVoiceId: undefined }, "es"), {}).eleven.voiceId).toBe(ELEVEN_VOICES.es.male);
  });

  it("the translator is told to write the Spanish US patients speak", async () => {
    const { client, calls } = fakeClient({});
    await produceTranslation({ client }, PROFILE, "es", { topic: TOPIC, plan: SOURCE, copy: { caption: "Bleeding gums are often about plaque.", hashtags: ["#gums", "#dentist", "#smile"] } });
    const systems = calls.filter((c) => c.system.startsWith("You translate")).map((c) => c.system);
    expect(systems.length).toBeGreaterThanOrEqual(2); // the texts and the caption
    for (const sys of systems) expect(sys).toMatch(/Latin American Spanish as Spanish-speaking patients in the United States speak it/);
    expect(systems[0]).toMatch(/never "vosotros"/);
  });
});

describe("a version is painted in the clinic's colours, like its video (KM-91)", () => {
  it("the render gets the clinic's brand colour and accent; the stored plan stays unbranded, as a week video's", async () => {
    // First Practice week, 2026-12-02: every Spanish version rendered on the light default look with the
    // default accent, beside English videos in the clinic's teal, because the stored plan has no colour.
    const { client } = fakeClient({});
    const rendered: ScenePlan[] = [];
    const branded = { ...PROFILE, brandColor: "1F6F8B", brandAccent: "E8A85C" };
    const pkg = await produceTranslation({ client, render: async (p) => (rendered.push(p), "") }, branded, "es", { topic: TOPIC, plan: SOURCE, copy: { caption: "Bleeding gums are often about plaque.", hashtags: ["#gums", "#dentist", "#smile"] } });
    if (pkg.status !== "ready") throw new Error(`rejected: ${pkg.reasons.join("; ")}`);
    expect(rendered[0]).toMatchObject({ brandColor: "1F6F8B", brandAccent: "E8A85C" });
    expect(pkg.plan).not.toHaveProperty("brandColor");
    expect(pkg.plan).not.toHaveProperty("brandAccent");
  });

  it("a clinic without a colour renders as before", async () => {
    const { client } = fakeClient({});
    const rendered: ScenePlan[] = [];
    await produceTranslation({ client, render: async (p) => (rendered.push(p), "") }, PROFILE, "es", { topic: TOPIC, plan: SOURCE, copy: { caption: "Bleeding gums are often about plaque.", hashtags: ["#gums", "#dentist", "#smile"] } });
    expect(rendered[0]).not.toHaveProperty("brandColor");
  });
});

describe("produceTranslation", () => {
  const source = { topic: TOPIC, plan: SOURCE, copy: { caption: "Bleeding gums are often about plaque.\n\nGentle brushing can help.", hashtags: ["#gums", "#dentist", "#smile"] } };

  it("passes the same compliance and accuracy reviews as a script, in the second language, then renders it", async () => {
    const { client, calls } = fakeClient({});
    const rendered: ScenePlan[] = [];
    const pkg = await produceTranslation({ client, render: async (p) => (rendered.push(p), "") }, PROFILE, "es", source);
    if (pkg.status !== "ready") throw new Error(`rejected: ${pkg.reasons.join("; ")}`);
    expect(pkg.plan.language).toBe("es");
    expect(pkg.plan.voiceover?.text).toBe(ES.voiceover);
    expect(pkg.copy.caption).toMatch(/^Las encías/);
    // Script and caption both reviewed (compliance, then accuracy), each in the clinic's market.
    expect(calls.filter((c) => c.system.startsWith("You review"))).toHaveLength(2);
    expect(calls.filter((c) => c.system.startsWith("You are a careful general dentist"))).toHaveLength(2);
    expect(calls.find((c) => c.system.startsWith("You translate"))!.system).toMatch(/into Spanish/);
    expect(calls.find((c) => c.system.startsWith("You translate"))!.system).toMatch(/in US/);
    // Rendered with the same clips as the first-language video.
    expect((rendered[0] as ScenePlan & { footageIds?: number[] }).footageIds).toEqual([42]);
    expect(pkg.checks.script.compliance.verdict).toBe("pass");
  });

  it("a compliance block turns this version down, with the reasons; nothing is rendered", async () => {
    const { client } = fakeClient({ reviews: ["block"] });
    let renders = 0;
    const pkg = await produceTranslation({ client, render: async () => (renders++, "") }, PROFILE, "es", source);
    expect(pkg).toMatchObject({ status: "rejected", stage: "script" });
    expect(renders).toBe(0);
  });

  it("an accuracy revise goes back to the translator with the fix, then passes", async () => {
    const { client, calls } = fakeClient({ accuracy: ["revise"] });
    const pkg = await produceTranslation({ client }, PROFILE, "es", source);
    expect(pkg.status).toBe("ready");
    const second = calls.filter((c) => c.user.startsWith("Translate these texts"))[1];
    expect(second.user).toMatch(/say it more carefully/);
  });

  it("a hard-rule phrase in the translation (a guarantee) can never be waved through by the model", async () => {
    const guaranteed = { ...ES, "s1.text": "Garantizamos encías sanas: 100 % sin dolor y para siempre." };
    const { client } = fakeClient({ texts: [guaranteed] });
    const pkg = await produceTranslation({ client }, PROFILE, "es", source);
    expect(pkg.status).toBe("rejected");
  });

  it("a text over its limit is sent back to the translator, not cut", async () => {
    const long = { ...ES, "s0.text": "¿".padEnd(120, "a") + "?" };
    const { client, calls } = fakeClient({ texts: [long, ES] });
    const pkg = await produceTranslation({ client }, PROFILE, "es", source);
    expect(pkg.status).toBe("ready");
    expect(calls.filter((c) => c.user.startsWith("Translate these texts"))[1].user).toMatch(/"s0.text" is \d+ characters/);
  });

  it("Türkiye: the required sentence is added to the translated caption by code, word for word", async () => {
    const tr = clinicProfileSchema.parse({ ...PROFILE, country: "TR", language: "tr", secondLanguage: "en" });
    const EN = Object.fromEntries(planFields(SOURCE).map((f) => [f.id, f.text]));
    const { client } = fakeClient({ texts: [EN], caption: "One thing to remember: a little pink when you brush is worth noticing.\n\nIf it keeps happening, mention it at your next check-up." });
    const pkg = await produceTranslation({ client }, tr, "en", { ...source, copy: { ...source.copy, caption: `${source.copy.caption}\n\n${TR_MANDATORY_NOTICE}` } });
    if (pkg.status !== "ready") throw new Error(`rejected: ${pkg.reasons.join("; ")}`);
    expect(pkg.copy.caption.endsWith(TR_MANDATORY_NOTICE)).toBe(true);
  });
});
