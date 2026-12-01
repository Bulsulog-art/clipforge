import { describe, expect, it } from "vitest";
import type { ScenePlan } from "../remotion/scene-plan.js";
import { addresseeProblems, addressForms, personShift } from "./addressee.js";
import { hookDrifts, statedTrigger, topicDrift, triggersIn } from "./topic-drift.js";
import { captionProblems, scriptBrief, scriptProblems } from "./week.js";
import { NATIVE_MIN, planWeek, sharpenHooks, type Topic } from "./strategist.js";
import { reviewAccuracy } from "./accuracy.js";
import { clinicProfileSchema } from "./profile.js";
import { OBSERVANCES } from "./calendar.js";

/**
 * Follow-up to the 2026-12-01 render review: the Turkish sample was
 * discarded for a card that switched from "my" to "your" (KM-73) and for a
 * cold-sensitivity topic that became a hot-tea video (KM-72); the German
 * hook "Der Schal ist oben…" was not German (KM-71).
 */

const TR = clinicProfileSchema.parse({ name: "Demo Diş Kliniği", city: "İstanbul", country: "TR", language: "tr", tone: "warm", address: "formal", services: ["kanal tedavisi", "diş temizliği"] });

/** The discarded TR render, verbatim (renders/tr/week.json, 2026-12-01). */
const TR_TOPIC: Topic = {
  title: "Kış soğuğunda diş sızısı ne zaman dikkat gerektirir?",
  pillar: "education",
  question: "Kışın soğuk havada ya da sıcak bir çay içince dişim sızlıyor; bu normal mi, ne zaman diş hekimime göstermeliyim?",
  hook: "Sıcak çayın ilk yudumunda dişinize giren o sızı…",
  service: "kanal tedavisi",
};
const TR_PLAN = {
  title: "Sıcak çayda diş sızısı ne zaman dikkat gerektirir?",
  aspect: "9:16",
  theme: "editorial",
  scenes: [
    { kind: "hook", text: "Sıcak çayın ilk yudumunda dişinize giren o sızı…", seconds: 3.5 },
    { kind: "statement", text: "Kısa süren, çabuk geçen sızı genelde dişin hassaslaştığını gösterir.", emphasis: ["çabuk geçen"], seconds: 5 },
    { kind: "footage", source: { type: "stock", query: "tooth model close up" }, caption: "Diş minesi inceldiğinde sızı başlar.", seconds: 4 },
    { kind: "compare", left: { label: "Hekime söyleyin", text: "Sızı birkaç saniyede geçiyor." }, right: { label: "Beklemeyin", text: "Sızı dakikalarca sürüyor ya da geceleri uyandırıyor." }, seconds: 7 },
    { kind: "list", heading: "Hekiminiz şunlara bakabilir", items: ["Diş eti çekilmesi", "Çürük", "Çatlak ya da eski dolgu"], seconds: 6 },
    { kind: "cta", text: "Sızımın nedeni hassasiyet mi, çürük mü? Bunu hekiminize sorabilirsiniz.", seconds: 5 },
  ],
  voiceover: {
    text: "Sıcak bir şey içtiğinizde dişinizin sızladığı oluyor mu? Sızı birkaç saniyede geçiyorsa, çoğu zaman diş hassaslaşmıştır. Mine inceldiğinde bu sızı başlar. Bunu kontrolde söylemeniz yeterli. Ama sızı dakikalarca sürüyorsa ya da geceleri sizi uyandırıyorsa, kontrolü beklemeden hekiminize gösterin. Arkasında diş eti çekilmesi, çürük, çatlak ya da eski bir dolgu olabilir. Nedeninin hassasiyet mi çürük mü olduğunu bir sonraki kontrolünüzde sorabilirsiniz.",
    voice: "nova",
  },
} as unknown as ScenePlan;
/** The same video kept on cold and on the viewer (what the writer is asked for). */
const TR_FIXED = {
  ...TR_PLAN,
  scenes: [
    { kind: "hook", text: "Soğuk havada nefes alınca dişinize giren o sızı…", seconds: 3.5 },
    { kind: "statement", text: "Soğukla gelip birkaç saniyede geçen sızı çoğu zaman açıkta kalan diş kökündendir.", seconds: 5 },
    { kind: "footage", source: { type: "stock", query: "toothbrush and toothpaste" }, caption: "Hassas diş macunu ve yumuşak fırça çoğu zaman yardımcı olur.", seconds: 4 },
    { kind: "compare", left: { label: "Kontrolde söyleyin", text: "Sızı soğuk geçince bitiyor." }, right: { label: "Beklemeyin", text: "Sızı uzun sürüyor ya da sıcakta da oluyor." }, seconds: 7 },
    { kind: "cta", text: "Sızının nedenini kendi hekiminize sorabilirsiniz.", seconds: 5 },
  ],
  voiceover: {
    text: "Soğuk havada nefes alınca dişinize sızı giriyor mu? Sızı birkaç saniyede geçiyorsa çoğu zaman diş eti çekilip kök yüzeyi açıkta kalmıştır. Hassas diş macunu ve yumuşak fırça çoğu zaman yardımcı olur. Sızı uzun sürüyorsa ya da sıcakta da oluyorsa, kontrolü beklemeden hekiminize gösterin. Sızının nedenini kendi hekiminize sorabilirsiniz.",
    voice: "nova",
  },
} as unknown as ScenePlan;

// ---------------------------------------------------------------- KM-73

describe("KM-73: one addressee per card and per video", () => {
  it("the discarded TR card is sent back, the hook and the other cards are not", () => {
    const card = "Sızımın nedeni hassasiyet mi, çürük mü? Bunu hekiminize sorabilirsiniz.";
    expect(personShift(card, "tr")).toEqual(["Sızımın", "hekiminize"]);
    expect(personShift("Sıcak çayın ilk yudumunda dişinize giren o sızı…", "tr")).toBeUndefined();
    expect(personShift("Hekiminiz şunlara bakabilir", "tr")).toBeUndefined();
    const fixes = addresseeProblems({ cards: [card] }, "tr", "formal");
    expect(fixes).toHaveLength(1);
    expect(fixes[0]).toMatch(/KM-73/);
  });

  it("scriptProblems refuses the TR render and passes the fixed version", () => {
    const bad = scriptProblems(TR_PLAN, TR, undefined, TR_TOPIC);
    expect(bad.some((p) => p.includes("Sızımın") && p.includes("KM-73"))).toBe(true);
    const good = scriptProblems(TR_FIXED, TR, undefined, TR_TOPIC);
    expect(good.filter((p) => /KM-7[23]/.test(p))).toEqual([]);
  });

  it("the TR render's caption (viewer throughout) passes; a caption sentence in the patient's voice does not", () => {
    const caption =
      "Kısa süren, birkaç saniyede geçen sızı çoğu zaman dişin hassaslaştığını gösterir; bunu bir sonraki kontrolde hekiminize söylemeniz yeterlidir.\n\nSızınızın nedeninin hassasiyet mi, çürük mü olduğunu hekiminize sorabilirsiniz. 🙂";
    expect(captionProblems(caption, undefined, "TR", TR).filter((p) => p.includes("KM-73"))).toEqual([]);
    expect(captionProblems("Dişimin sızısı geçmiyorsa hekiminize gösterin.", undefined, "TR", TR).some((p) => p.includes("KM-73"))).toBe(true);
  });

  it("each language: the patient's 'my tooth' next to 'you' is a shift; quoted words and the dentist's own 'my' are not", () => {
    const shift: [string, string][] = [
      ["de", "Mein Zahn zieht bei Kälte? Fragen Sie Ihre Zahnärztin."],
      ["de", "Tut mir weh, wenn ich trinke – sprich deinen Zahnarzt an."],
      ["es", "¿Mis encías sangran? Pregunte a su dentista."],
      ["fr", "Ma dent est sensible ? Parlez-en à votre dentiste."],
      ["pl", "Boli mnie ząb? Zapytaj swojego dentystę, twoje zęby to sygnalizują."],
      ["en", "Why does my tooth hurt? Ask your dentist."],
      ["tr", "Dişlerim neden sızlıyor? Hekiminize sorabilirsiniz."],
    ];
    for (const [l, t] of shift) expect(personShift(t, l), `${l}: ${t}`).toBeDefined();
    const fine: [string, string][] = [
      ["de", "„Mein Zahn tut weh“, sagen viele. Fragen Sie Ihre Zahnärztin."],
      ["en", "My patients often ask this. Your dentist can check it."],
      ["en", '"Why does my tooth hurt?" Your dentist can tell.'],
      ["tr", "Muayenede ilk baktığım şey diş etidir. Hekiminiz de bakar."],
      ["fr", "Votre dentiste regarde d'abord la gencive."],
      ["es", "Su dentista revisa primero las encías."],
      ["pl", "Państwa dentysta najpierw obejrzy dziąsła."],
    ];
    for (const [l, t] of fine) expect(personShift(t, l), `${l}: ${t}`).toBeUndefined();
  });

  it("formal and informal mixed, or the form the clinic did not choose, in tr, de, es, fr and pl", () => {
    const mixed: [string, string][] = [
      ["tr", "Dişinizi nazikçe fırçalayın. Sonra ne yapacağını biliyorsun."],
      ["de", "Putzen Sie sanft. Dann kannst du ruhig weitermachen."],
      ["es", "Usted puede cepillarse suave. Luego tú decides."],
      ["fr", "Brossez vos dents doucement. Ensuite, tu peux rincer."],
      ["pl", "Państwa zęby są ważne. Zapytaj dentystę."],
    ];
    for (const [l, t] of mixed) expect(addresseeProblems({ narration: t }, l).some((p) => p.includes("are mixed")), `${l}: ${t}`).toBe(true);
    expect(addresseeProblems({ cards: ["Tu peux rincer à l'eau."] }, "fr", "formal")[0]).toMatch(/formally, but "Tu"/);
    expect(addresseeProblems({ cards: ["Brossez vos dents doucement."] }, "fr", "informal")[0]).toMatch(/informally, but "vos"/);
    expect(addresseeProblems({ narration: "Hassas diş macunu yardımcı olabilir, biliyorsun." }, "tr", "formal")[0]).toMatch(/biliyorsun/);
    expect(addresseeProblems({ narration: "Brossez vos dents doucement, puis rincez." }, "fr", "formal")).toEqual([]);
    expect(addressForms("Deniz kenarında soğuk rüzgâr dişe dokunur.", "tr")).toEqual({ formal: undefined, informal: undefined });
  });

  it("the writer is told to speak to the viewer, never as the patient", () => {
    expect(scriptBrief(TR, TR_TOPIC)).toMatch(/never speaks as the patient \("my tooth", "my pain"\)/);
  });
});

// ---------------------------------------------------------------- KM-72

describe("KM-72: the video keeps the topic's trigger", () => {
  it("reads the trigger in each language", () => {
    expect(statedTrigger(TR_TOPIC.title, "tr")).toBe("cold");
    expect([...triggersIn("Sıcak çayın ilk yudumunda", "tr")]).toEqual(["hot"]);
    expect(statedTrigger("Winterkälte: Warum Zähne ziehen", "de")).toBe("cold");
    expect(statedTrigger("Sensibilidad al frío en invierno", "es")).toBe("cold");
    expect(statedTrigger("Dents sensibles au chaud", "fr")).toBe("hot");
    expect(statedTrigger("Nadwrażliwość na zimno", "pl")).toBe("cold");
    expect(statedTrigger("冬に歯がしみる理由", "ja")).toBe("cold");
    expect(statedTrigger("Cold or hot: which twinge matters?", "en")).toBeUndefined();
    expect(statedTrigger("Bleeding gums after flossing", "en")).toBeUndefined();
  });

  it("the discarded TR video drifts in the hook and never names cold; the fixed one does not", () => {
    const parts = (p: ScenePlan) => {
      const scenes = p.scenes as unknown as { kind: string; text?: string }[];
      const hook = scenes.find((s) => s.kind === "hook")!.text!;
      return { hook, screen: JSON.stringify(scenes.slice(1)), narration: p.voiceover!.text };
    };
    const drift = topicDrift(TR_TOPIC, parts(TR_PLAN), "tr");
    expect(drift).toHaveLength(2);
    expect(drift[0]).toMatch(/^hook: "Sıcak çayın/);
    expect(topicDrift(TR_TOPIC, parts(TR_FIXED), "tr")).toEqual([]);
    expect(scriptProblems(TR_PLAN, TR, undefined, TR_TOPIC).filter((p) => p.includes("KM-72"))).toHaveLength(2);
    // A topic without a temperature trigger is never judged on it.
    expect(scriptProblems(TR_PLAN, TR, undefined, { title: "Diş eti kanaması ne anlatır?" }).filter((p) => p.includes("KM-72"))).toEqual([]);
  });

  it("the hook editor never picks a drifting or non-native candidate", async () => {
    const topic: Topic = { ...TR_TOPIC, hook: "Soğuk havada dişinize giren o sızı…" };
    const answer = {
      hooks: [
        {
          index: 0,
          candidates: [
            { hook: "Sıcak çayın ilk yudumunda dişinize giren o sızı…", score: 5, native: 5 },
            { hook: "Soğuk rüzgâr dişinize vurunca gelen o sızı…", score: 5, native: 3 },
            { hook: "Kışın dışarı çıkınca dişinizde o sızı mı var?", score: 4, native: 5 },
          ],
        },
      ],
    };
    const { client, calls } = recorder(JSON.stringify(answer));
    const [out] = await sharpenHooks(client, TR, [topic]);
    expect(out.hook).toBe("Kışın dışarı çıkınca dişinizde o sızı mı var?");
    expect(NATIVE_MIN).toBe(4);
    expect(calls[0].system).toMatch(/Native-speaker check/);
    expect(calls[0].system).toMatch(/never the patient's own "dişim\/sızım" next to "hekiminize"/);
    expect(calls[0].system).toMatch(/a topic about cold never gets a hook about heat/);
  });

  it("the German hook editor is told what KM-71 got wrong", async () => {
    const DE = clinicProfileSchema.parse({ name: "Praxis", city: "Berlin", country: "DE", language: "de", tone: "calm", address: "formal", services: ["Prophylaxe"] });
    const { client, calls } = recorder(JSON.stringify({ hooks: [] }));
    await sharpenHooks(client, DE, [{ title: "Winterkälte und Zähne", pillar: "education", question: "Warum zieht mein Zahn bei Kälte?", hook: "Kalte Luft, und der Zahn zieht?", service: "Prophylaxe" }]);
    expect(calls[0].system).toMatch(/"Der Schal ist oben" is not German/);
  });

  it("the strategist drops its own topic whose hook leaves the title's trigger", async () => {
    const topics = [
      { ...TR_TOPIC, takeaway: "Soğukla gelen kısa sızıyı kontrolde söyleyin." },
      { title: "Diş taşı neden fırçayla çıkmaz?", pillar: "myth", question: "Diş taşını fırçayla temizleyebilir miyim?", hook: "Fırçaladığınız halde dişin dibinde o sert çizgi…", service: "diş temizliği", takeaway: "Diş taşını yalnızca hekim temizler." },
    ];
    const { client, calls } = recorder(JSON.stringify({ topics }));
    const out = await planWeek(client, TR, { count: 2, today: new Date("2026-12-01") });
    expect(out.map((t) => t.title)).toEqual(["Diş taşı neden fırçayla çıkmaz?"]);
    expect(calls[0].system).toMatch(/a topic about cold \(winter air, a cold drink\) stays about cold/);
  });

  it("the clinical reviewer is asked for topic fidelity and the sensitivity picture", async () => {
    const { client, calls } = recorder(JSON.stringify({ verdict: "pass", issues: [] }));
    await reviewAccuracy(client, TR, TR_TOPIC, { script: "x" });
    expect(calls[0].system).toMatch(/6\. Topic fidelity/);
    expect(calls[0].system).toMatch(/pain to heat, pain that lingers/);
    expect(calls[0].user).toContain(TR_TOPIC.title);
  });

  it("the winter calendar angle no longer pairs cold air with a hot drink", () => {
    const winter = OBSERVANCES.find((o) => o.id === "winter-sensitivity")!;
    expect(winter.angle).not.toMatch(/hot drink/);
    expect(winter.angle).toMatch(/cold air and cold drinks/);
  });
});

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
