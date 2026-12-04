import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BRUSHING_NARRATION, BRUSHING_PLAN, fakeClaude, US_CLINIC, type FakeAnswer, type Sent } from "./pipeline-fake.js";
import type { Agent } from "./cost-model.js";
import type { Topic } from "./strategist.js";
import type { ClinicProfile } from "./profile.js";
import { FACT_MARKETS, scriptCard, scriptCards } from "./facts/index.js";
import { RANGE_SUBJECTS } from "./fact-subjects.js";
import { TR_CARD_TITLES } from "./fact-titles-tr.js";
import { factBrief, factCardFor, factLockedText, factMarket, figureFindings, gateBudget, isReferral, pickCard, safeDrop, strategistFactsBrief, STRATEGIST_FACTS_MAX, unverifiedFigures } from "./fact-wire.js";

/**
 * Elite pipeline step 5: the fact library wired into the weekly scripts
 * behind DENTVID_FACTS=1 (fact-wire.ts). Everything runs through the real
 * Claude adapter and a scripted fake API: no network, no key.
 */

/** A check-up topic: on the en-US market it matches the card "checkup-intervals". */
const CHECKUP: Topic = {
  title: "How often do I need a check-up?",
  pillar: "myth",
  question: "How often should I see the dentist if nothing hurts?",
  hook: "Do you really need a check-up twice a year?",
  service: "Check-ups",
};

type Script = Partial<Record<Agent, FakeAnswer[] | ((user: string, n: number) => FakeAnswer)>>;

async function run(env: Record<string, string>, opts: { seam?: boolean; script?: Script; topic?: Topic; strategist?: boolean } = {}) {
  vi.stubEnv("LLM_PROVIDER", "anthropic");
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  vi.resetModules();
  const week = await import("./week.js");
  const strategist = await import("./strategist.js");
  const wire = await import("./fact-wire.js");
  const adapter = await import("../lib/claude-chat.js");
  if (opts.seam) wire.allowUnreviewedFactCardsForTests(true);
  const fake = fakeClaude(adapter.requestText, opts.script ?? {});
  const client = adapter.claudeChatClient(fake.api);
  const logs: { msg: string; extra?: Record<string, unknown> }[] = [];
  const log = (msg: string, extra?: Record<string, unknown>) => void logs.push({ msg, extra });
  if (opts.strategist) await strategist.planWeek(client, US_CLINIC, { count: 5, log }).catch(() => undefined);
  const pkg = await week.produceVideo({ client, log }, US_CLINIC, opts.topic ?? CHECKUP, new Set(), { openers: [], closings: [] });
  return { pkg, sent: fake.sent, agents: fake.agents(), logs };
}

const strip = (sent: Sent[]) => sent.map((s) => ({ ...s }));

/** Every evidenceNote string in the card sources, read as text (the pipeline may never see one). */
function evidenceNotes(): string[] {
  const dir = join(__dirname, "facts", "cards");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".ts"))
    .flatMap((f) => [...readFileSync(join(dir, f), "utf8").matchAll(/evidenceNote:\s*"((?:[^"\\]|\\.)+)"/g)].map((m) => m[1]!.slice(0, 60)));
}

describe("fact wiring: off and unsigned change nothing", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("flag off: every request (strategist and one video) is byte-identical to the flag unset or set to anything but 1", async () => {
    const unset = await run({}, { strategist: true });
    const zero = await run({ DENTVID_FACTS: "0" }, { strategist: true });
    const truthy = await run({ DENTVID_FACTS: "true", DENTVID_FACTS_UNREVIEWED: "1" }, { strategist: true });
    expect(unset.pkg.status).toBe("ready");
    expect(strip(zero.sent)).toEqual(strip(unset.sent));
    expect(strip(truthy.sent)).toEqual(strip(unset.sent));
    for (const s of unset.sent) expect(`${s.system}\n${s.user}`).not.toMatch(/FACT CARD|Fact cards for this clinic|REFERENCE for this topic/);
  });

  it("flag on with no signed cards (today): byte-identical requests and the same call sequence", async () => {
    const off = await run({}, { strategist: true });
    const on = await run({ DENTVID_FACTS: "1" }, { strategist: true });
    expect(strip(on.sent)).toEqual(strip(off.sent));
    expect(on.agents).toEqual(off.agents);
    expect(on.logs.some((l) => l.msg.startsWith("facts:"))).toBe(false);
  });

  it("the test can see a difference: the same run with a card does change the requests", async () => {
    const off = await run({}, { strategist: true });
    const on = await run({ DENTVID_FACTS: "1" }, { strategist: true, seam: true });
    expect(strip(on.sent)).not.toEqual(strip(off.sent));
  });
});

describe("fact wiring: on, with a card", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("the card's facts go into the per-video brief (writer and narrator), never a system prompt, and no evidenceNote anywhere", async () => {
    const off = await run({});
    const { pkg, sent, logs } = await run({ DENTVID_FACTS: "1" }, { seam: true });
    expect(pkg.status).toBe("ready");
    expect(logs.find((l) => l.msg === "facts: card")?.extra).toMatchObject({ card: "checkup-intervals", market: "en-US", reviewed: false });
    const card = scriptCard("checkup-intervals", "en-US", { includeUnreviewed: true })!;
    const planner = sent.find((s) => s.agent === "planner")!;
    const narrator = sent.find((s) => s.agent === "narrator")!;
    for (const s of [planner, narrator]) {
      expect(s.user).toContain("FACT CARD");
      for (const f of card.facts) expect(s.user).toContain(f.statement);
      expect(s.user).toContain("6-24 months");
      expect(s.user).toContain(card.patientQuestions[0]!.q);
    }
    // Cache-friendly: every system prompt is the one the flag-off run sent.
    expect(sent.map((s) => s.system)).toEqual(off.sent.map((s) => s.system));
    const notes = evidenceNotes();
    expect(notes.length).toBeGreaterThan(5);
    for (const s of sent) {
      expect(s.user).not.toMatch(/evidenceNote/);
      for (const n of notes) expect(s.user).not.toContain(n);
    }
  });

  it("the clinical reviewer receives the card as its reference, for the script and for the caption", async () => {
    const { sent } = await run({ DENTVID_FACTS: "1" }, { seam: true });
    const reviews = sent.filter((s) => s.agent === "accuracy");
    expect(reviews.length).toBeGreaterThanOrEqual(2);
    // The script review and the caption review; the shoot card's own review is outside this step.
    for (const r of reviews.slice(0, 2)) {
      expect(r.user).toMatch(/REFERENCE for this topic/);
      expect(r.user).toContain("CHK-01");
    }
  });

  it("the strategist receives the signed cards for the clinic's services with this market's questions", async () => {
    const { sent } = await run({ DENTVID_FACTS: "1" }, { seam: true, strategist: true });
    const strategist = sent.find((s) => s.agent === "strategist")!;
    expect(strategist.user).toMatch(/Fact cards for this clinic's services/);
    expect(strategist.user).toContain(scriptCard("checkup-intervals", "en-US", { includeUnreviewed: true })!.patientQuestions[0]!.q);
    // Whitening is one of US_CLINIC's services.
    expect(strategist.user).toContain(scriptCard("whitening-safety", "en-US", { includeUnreviewed: true })!.title);
  });

  it("a wrong number in the narration goes back to the narrator once, with the fix, before any reviewer", async () => {
    const wrong = `${BRUSHING_NARRATION} Most adults should come back every 3 weeks.`;
    const { pkg, agents, sent } = await run({ DENTVID_FACTS: "1" }, { seam: true, script: { narrator: [{ text: wrong }, { text: BRUSHING_NARRATION }] } });
    expect(pkg.status).toBe("ready");
    expect(agents.slice(0, 4)).toEqual(["planner", "narrator", "narrator", "compliance"]);
    expect(sent[2]!.user).toMatch(/"Most adults should come back every 3 weeks\." says "3", which the fact card contradicts/);
    if (pkg.status === "ready") expect(pkg.plan.voiceover?.text).toBe(BRUSHING_NARRATION);
  });

  it("a number still wrong after the fix never reaches the final script: its one sentence is dropped, no third narrator call", async () => {
    const wrong = `${BRUSHING_NARRATION} Most adults should come back every 3 weeks.`;
    const { pkg, agents, logs } = await run({ DENTVID_FACTS: "1" }, { seam: true, script: { narrator: [{ text: wrong }] } });
    expect(pkg.status).toBe("ready");
    expect(agents.filter((a) => a === "narrator")).toHaveLength(2);
    if (pkg.status !== "ready") return;
    expect(pkg.plan.voiceover?.text).not.toMatch(/3 weeks/);
    expect(pkg.plan.voiceover?.text).toBe(BRUSHING_NARRATION);
    expect(logs.some((l) => l.msg === "facts: narration sentence dropped for a figure the card contradicts")).toBe(true);
  });

  it("a wrong number on screen is re-planned once before anything is narrated or reviewed", async () => {
    const wrongScreen = { ...BRUSHING_PLAN, scenes: [BRUSHING_PLAN.scenes[0], { kind: "statement", text: "Most adults need a check-up every 3 weeks.", seconds: 4 }, ...BRUSHING_PLAN.scenes.slice(2)] };
    const { pkg, agents, sent } = await run({ DENTVID_FACTS: "1" }, { seam: true, script: { planner: [wrongScreen, BRUSHING_PLAN] } });
    expect(pkg.status).toBe("ready");
    expect(agents.slice(0, 3)).toEqual(["planner", "planner", "narrator"]);
    expect(sent[1]!.user).toMatch(/Fix: on screen "Most adults need a check-up every 3 weeks\."/);
  });

  it("the CHECKUP topic's own hook (\"twice a year\") on screen is not a contradiction: no extra call", async () => {
    const plan = { ...BRUSHING_PLAN, title: CHECKUP.title, scenes: [{ kind: "hook", text: CHECKUP.hook, seconds: 3 }, ...BRUSHING_PLAN.scenes.slice(1)] };
    const off = await run({}, { script: { planner: [plan] } });
    const on = await run({ DENTVID_FACTS: "1" }, { seam: true, script: { planner: [plan] } });
    expect(on.pkg.status).toBe("ready");
    expect(on.agents).toEqual(off.agents);
    expect(on.logs.some((l) => l.msg === "facts: card given up for this topic")).toBe(false);
  });

  it("a screen figure the re-plan does not fix gives up the card (never a rejection), and the video is made as with the flag off", async () => {
    const wrongScreen = { ...BRUSHING_PLAN, scenes: [BRUSHING_PLAN.scenes[0], { kind: "statement", text: "Most adults need a check-up every 3 weeks.", seconds: 4 }, ...BRUSHING_PLAN.scenes.slice(2)] };
    const { pkg, agents, logs, sent } = await run({ DENTVID_FACTS: "1" }, { seam: true, script: { planner: [wrongScreen, wrongScreen] } });
    expect(pkg.status).toBe("ready");
    expect(logs.find((l) => l.msg === "facts: card given up for this topic")?.extra).toMatchObject({ where: "screen" });
    // The one extra call was the re-plan; nothing after it carries the card.
    expect(agents.filter((a) => a === "planner")).toHaveLength(2);
    expect(agents.filter((a) => a === "narrator")).toHaveLength(1);
    const later = sent.slice(2);
    for (const s of later) expect(s.user).not.toMatch(/FACT CARD|REFERENCE for this topic/);
  });

  it("a narration whose figure cannot be safely dropped keeps its text and gives up the card", async () => {
    const wrong = "Most adults should come back every 3 weeks. That is why we keep reminding you. Gentle circles with soft bristles clean well.";
    const off = await run({}, { script: { narrator: [{ text: wrong }] } });
    const { pkg, logs, sent } = await run({ DENTVID_FACTS: "1" }, { seam: true, script: { narrator: [{ text: wrong }] } });
    expect(logs.find((l) => l.msg === "facts: card given up for this topic")?.extra).toMatchObject({ where: "narration" });
    // The narration reaches the existing checks unchanged, so the outcome is the flag-off pipeline's (here its own
    // "numbers not on screen" check); Gate A neither rejected it nor emptied it.
    expect(pkg.status).toBe(off.pkg.status);
    const compliance = sent.find((s) => s.agent === "compliance");
    if (compliance) expect(compliance.user).toContain("That is why we keep reminding you.");
  });

  it("the call sequence of a ready video without a contradiction is the one the flag-off pipeline makes", async () => {
    const off = await run({});
    const on = await run({ DENTVID_FACTS: "1" }, { seam: true });
    expect(on.logs.some((l) => l.msg === "facts: card")).toBe(true);
    expect(on.agents).toEqual(off.agents);
    expect(on.sent.map((s) => s.model)).toEqual(off.sent.map((s) => s.model));
  });

  it("worst case: screen, narration and caption all contradict the card: one extra call in all, and the video is still made", async () => {
    const wrongScreen = { ...BRUSHING_PLAN, scenes: [BRUSHING_PLAN.scenes[0], { kind: "statement", text: "Most adults need a check-up every 3 weeks.", seconds: 4 }, ...BRUSHING_PLAN.scenes.slice(2)] };
    const wrongVoice = `${BRUSHING_NARRATION} Most adults should come back every 3 weeks.`;
    const wrongCaption = {
      caption: "Soft bristles and small circles clean well without wearing the gums, so go gentle every time you brush, morning and night, and angle the brush toward the gumline. Come back every 3 weeks.",
      hashtags: ["dentist", "austin", "checkup"],
    };
    const off = await run({});
    const on = await run({ DENTVID_FACTS: "1" }, { seam: true, script: { planner: [wrongScreen, BRUSHING_PLAN], narrator: [{ text: wrongVoice }], copywriter: [wrongCaption] } });
    expect(on.pkg.status).toBe("ready");
    expect(on.agents.length).toBe(off.agents.length + 1);
    if (on.pkg.status !== "ready") return;
    expect(on.pkg.plan.voiceover?.text).not.toMatch(/3 weeks/);
    expect(on.pkg.copy.caption).not.toMatch(/3 weeks/);
  });
});

describe("fact wiring: the re-plan is one call, never a repair round", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("an invalid re-plan is not repaired: the card is given up and the video costs one call more at most (reviewer probe3)", async () => {
    const wrongScreen = { ...BRUSHING_PLAN, scenes: [BRUSHING_PLAN.scenes[0], { kind: "statement", text: "Most adults need a check-up every 3 weeks.", seconds: 4 }, ...BRUSHING_PLAN.scenes.slice(2)] };
    const invalid = { ...wrongScreen, scenes: [] };
    const off = await run({}, { script: { planner: [wrongScreen] } });
    const on = await run({ DENTVID_FACTS: "1" }, { seam: true, script: { planner: [wrongScreen, invalid, wrongScreen] } });
    expect(on.pkg.status).toBe(off.pkg.status);
    expect(on.agents.length).toBeLessThanOrEqual(off.agents.length + 1);
    expect(on.agents.slice(0, 3)).toEqual(["planner", "planner", "narrator"]);
    expect(on.logs.find((l) => l.msg === "facts: card given up for this topic")?.extra).toMatchObject({ where: "screen" });
  });
});

describe("fact wiring: other languages only report", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("a German brushing video: figures are logged, never sent back or dropped (reviewer probe)", async () => {
    const profile = { ...US_CLINIC, language: "de", country: "DE", city: "Berlin" } as ClinicProfile;
    const topic = { title: "Zähneputzen mit Fluorid: ausspucken, nicht ausspülen", pillar: "myth", question: "Soll ich nach dem Zähneputzen mit Wasser ausspülen?", hook: "Spülst du nach dem Putzen aus?", service: "Check-ups" } as Topic;
    const narr = "Putz zweimal täglich mit fluoridhaltiger Zahnpasta. Spuck danach aus, aber spül nicht nach. So bleibt das Fluorid länger an den Zähnen und schützt den Zahnschmelz besser vor Karies.";
    const plan = {
      ...BRUSHING_PLAN,
      title: topic.title,
      scenes: [
        { kind: "hook", text: topic.hook, seconds: 3 },
        { kind: "statement", text: "Fluoridzahnpasta schützt den Zahnschmelz.", seconds: 4 },
        { kind: "list", heading: "So geht es", items: ["Zweimal täglich putzen", "Ausspucken", "Nicht nachspülen"], seconds: 5 },
        { kind: "cta", text: "Frag uns bei deiner nächsten Kontrolle.", seconds: 3 },
      ],
      voiceover: { text: narr, voice: "nova" },
    };
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.stubEnv("DENTVID_FACTS", "1");
    vi.resetModules();
    const week = await import("./week.js");
    const wire = await import("./fact-wire.js");
    const adapter = await import("../lib/claude-chat.js");
    wire.allowUnreviewedFactCardsForTests(true);
    const fake = fakeClaude(adapter.requestText, {
      planner: [plan],
      narrator: [{ text: narr }],
      copywriter: [{ caption: "Nach dem Putzen ausspucken, nicht nachspülen: so wirkt das Fluorid länger.", hashtags: ["zahnarzt", "berlin", "zahnpflege"] }],
    });
    const logs: string[] = [];
    const pkg = await week.produceVideo({ client: adapter.claudeChatClient(fake.api), log: (m) => void logs.push(m) }, profile, topic, new Set(), { openers: [], closings: [] });
    expect(pkg.status).toBe("ready");
    if (pkg.status === "ready") expect(pkg.plan.voiceover?.text).toBe(narr);
    expect(fake.agents().filter((a) => a === "narrator")).toHaveLength(1);
    expect(fake.agents().filter((a) => a === "planner")).toHaveLength(1);
    expect(logs).toContain("facts: card");
    expect(logs.some((m) => /dropped|given up/.test(m))).toBe(false);
  });

  it("the gate in a report-only language never calls the rewrite", async () => {
    const de = scriptCard("implant-healing", "de", { includeUnreviewed: true })!;
    const rewrite = vi.fn(async () => "x");
    const text = "Das Implantat heilt meist drei bis acht Monate ein. Manchmal dauert es zwei Jahre.";
    expect(await factLockedText("narration", text, de, "de", rewrite, gateBudget())).toEqual({ text, dropCard: false });
    expect(rewrite).not.toHaveBeenCalled();
  });
});

describe("fact wiring: unsigned cards need a second, explicit switch", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("DENTVID_FACTS_UNREVIEWED=1 alone does nothing; with DENTVID_FACTS=1 it uses unsigned cards and warns on every use", async () => {
    const alone = await run({ DENTVID_FACTS_UNREVIEWED: "1" });
    expect(alone.sent.some((s) => s.user.includes("FACT CARD"))).toBe(false);
    const both = await run({ DENTVID_FACTS: "1", DENTVID_FACTS_UNREVIEWED: "1" });
    expect(both.sent.find((s) => s.agent === "planner")!.user).toContain("FACT CARD");
    expect(both.logs.some((l) => /DENTVID_FACTS_UNREVIEWED=1/.test(l.msg) && l.extra?.warning === true)).toBe(true);
  });

  it("the test seam refuses to run outside the test runner", async () => {
    vi.resetModules();
    const wire = await import("./fact-wire.js");
    const saved = process.env.VITEST;
    delete process.env.VITEST;
    try {
      expect(() => wire.allowUnreviewedFactCardsForTests(true)).toThrow(/tests only/);
    } finally {
      process.env.VITEST = saved;
    }
  });

  it("without the seam or the env, the flag finds no card (none is signed yet)", () => {
    const profile = { language: "en", country: "US" } as Pick<ClinicProfile, "language" | "country">;
    expect(factCardFor(profile, CHECKUP, undefined, { DENTVID_FACTS: "1" })).toBeNull();
    expect(factCardFor(profile, CHECKUP, undefined, { DENTVID_FACTS: "1", DENTVID_FACTS_UNREVIEWED: "1" }, )?.id).toBe("checkup-intervals");
  });
});

describe("fact wiring: markets, outcome figures and card matching", () => {
  const RCT = { title: "Kanal tedavisi acıtır mı?", pillar: "myth", question: "Kanal tedavisi ağrılı mı?", hook: "Kanal tedavisinden mi korkuyorsunuz?", service: "Kanal tedavisi" } as Topic;
  const LIFESPAN = { title: "How long do dental implants last?", pillar: "myth", question: "How long does an implant last?", hook: "", service: "Implants" } as Topic;
  const ON = { DENTVID_FACTS: "1", DENTVID_FACTS_UNREVIEWED: "1" };

  it("tr gets no outcome figures; en-US gets them, framed as study figures", () => {
    const tr = factCardFor({ language: "tr", country: "TR" }, RCT, () => {}, ON)!;
    expect(tr.id).toBe("root-canal-treatment");
    const trBrief = factBrief(tr);
    const us = scriptCard("root-canal-treatment", "en-US", { includeUnreviewed: true })!;
    const outcome = us.facts.filter((f) => f.outcomeStat);
    expect(outcome.length).toBeGreaterThan(0);
    for (const f of outcome) {
      expect(trBrief).not.toContain(f.id);
      expect(trBrief).not.toContain(f.statement);
    }
    expect(tr.facts.some((f) => f.outcomeStat)).toBe(false);
    expect(trBrief).not.toMatch(/\d\s*%|\bper ?cent\b/);
    const usBrief = factBrief(us);
    for (const f of outcome) expect(usBrief).toContain(f.id);
    expect(usBrief).toMatch(/A study figure: say it as what studies report/);
  });

  it("a clinic in Türkiye never gets outcome figures, whatever its language (reviewer probe: ar/TR got the knocked-out-tooth card)", () => {
    for (const language of ["tr", "en", "de", "es", "fr", "pl", "ja", "ar"] as const) {
      const card = factCardFor({ language, country: "TR" }, LIFESPAN, () => {}, ON);
      expect(card?.facts.some((f) => f.outcomeStat) ?? false, language).toBe(false);
      const brief = strategistFactsBrief({ language, country: "TR", services: ["Implants", "Root canal", "Check-ups"] }, () => {}, ON);
      expect(brief, language).not.toMatch(/\d\s*%/);
    }
  });

  it("maps only a language in its home market; Arabic everywhere but Türkiye, the EU and the UK", () => {
    expect(factMarket({ language: "tr", country: "TR" })).toBe("tr");
    expect(factMarket({ language: "en", country: "GB" })).toBe("en-GB");
    expect(factMarket({ language: "en", country: "US" })).toBe("en-US");
    expect(factMarket({ language: "de", country: "CH" })).toBeNull();
    expect(factMarket({ language: "es", country: "MX" })).toBeNull();
    expect(factMarket({ language: "en", country: "AU" })).toBeNull();
    expect(factMarket({ language: "it", country: "IT" })).toBeNull();
    expect(factMarket({ language: "ar", country: "TR" })).toBeNull();
    expect(factMarket({ language: "ar", country: "DE" })).toBeNull();
    expect(factMarket({ language: "ar", country: "GB" })).toBeNull();
    expect(factMarket({ language: "ar", country: "AE" })).toBe("ar");
    expect(factMarket({ language: "ar", country: "SA" })).toBe("ar");
  });

  it.each([
    // [language, country, title, question, service, expected card or null]
    ["en", "US", "How long do dental implants last?", "How long does an implant last?", "Implants", "implant-lifespan"],
    ["en", "US", "How long do implants last?", "Do implants last forever?", "Implants", "implant-lifespan"],
    ["en", "US", "Root canal: does it hurt?", "Is a root canal painful?", "Root canal", "root-canal-treatment"],
    ["en", "US", "Do you need a crown after a root canal?", "Why a crown after root canal treatment?", "Root canal", "root-canal-crown"],
    ["en", "US", "Bleeding gums when brushing", "Why do my gums bleed?", "Gum treatment", "bleeding-gums"],
    ["en", "US", "Wisdom teeth removal recovery", "How long does recovery take after wisdom tooth removal?", "Extractions", "wisdom-teeth"],
    ["en", "US", "Dry socket after an extraction", "What is a dry socket?", "Extractions", "dry-socket"],
    ["en", "US", "Caring for your implant", "How do I clean around an implant?", "Implants", "implant-care"],
    ["en", "US", "Whitening and sensitivity", "Does whitening make teeth sensitive?", "Teeth whitening", "whitening-sensitivity"],
    ["en", "US", "Electric or manual toothbrush?", "Is an electric toothbrush better?", "Check-ups", "powered-vs-manual-brush"],
    ["en", "US", "How often do I need a check-up?", "How often should I see the dentist if nothing hurts?", "Check-ups", "checkup-intervals"],
    // Not clear enough: no card rather than a wrong one.
    ["en", "US", "Implant survival over the years", "Will my implant fail?", "Implants", null],
    ["en", "US", "Sensitive teeth", "Why do my teeth hurt with cold drinks?", "Check-ups", null],
    ["en", "US", "Brushing too hard", "Can I brush too hard?", "Check-ups", null],
    ["en", "US", "Our new waiting room", "What is new?", "Facials", null],
    ["tr", "TR", "İmplanttan sonra diş ne zaman takılır?", "İmplanttan sonra üst diş ne zaman takılır?", "İmplant", "implant-healing"],
    ["tr", "TR", "Kanal tedavisi acıtır mı?", "Kanal tedavisi ağrılı mı?", "Kanal tedavisi", "root-canal-treatment"],
    ["tr", "TR", "Kanal tedavisinden sonra kaplama şart mı?", "Kanal tedavili dişe kaplama gerekir mi?", "Kanal tedavisi", "root-canal-crown"],
    ["tr", "TR", "Diş eti kanaması", "Fırçalarken diş etim neden kanıyor?", "Diş eti tedavisi", "bleeding-gums"],
    ["tr", "TR", "Ne sıklıkla kontrole gitmeli?", "Ağrı yoksa da kontrole gitmeli miyim?", "Kontrol", "checkup-intervals"],
    ["tr", "TR", "İmplant ne kadar dayanır?", "İmplant ömür boyu mu?", "İmplant", "implant-lifespan"],
    // The reviewer's pick3.ts table: the title's head beats the family the topic came from.
    ["en", "US", "Implants for a knocked-out front tooth", "Can an implant replace a tooth I lost in an accident?", "Implants", null],
    ["en", "US", "Can a knocked-out tooth be saved?", "What do I do if my tooth gets knocked out?", "Implants", "knocked-out-tooth"],
    ["en", "US", "Toothpaste for toddlers", "How much toothpaste for a 2-year-old?", "Children", "children-toothpaste"],
    ["en", "US", "Teeth grinding at night", "Why do I wake up with a sore jaw?", "Night guards", "teeth-grinding"],
    ["en", "US", "How long does whitening last?", "How long do whitening results last?", "Teeth whitening", "whitening-results"],
    ["en", "US", "Fluoride varnish for kids", "Is fluoride varnish safe for my child?", "Children", "fluoride-varnish"],
    ["en", "US", "When should my child first see a dentist?", "When is the first dental visit?", "Children", "first-dental-visit"],
    ["en", "US", "Sensitive teeth after whitening", "Why are my teeth sensitive after whitening?", "Teeth whitening", "whitening-sensitivity"],
    ["en", "US", "Dental X-rays: are they safe?", "How often do I need X-rays?", "Check-ups", "dental-xrays"],
    ["en", "US", "Diabetes and your gums", "Does diabetes affect my gums?", "Gum treatment", "diabetes"],
    ["en", "US", "What to eat after an extraction", "What can I eat after a tooth extraction?", "Extractions", "extraction-aftercare"],
    ["en", "US", "Braces vs clear aligners", "Are aligners as good as braces?", "Orthodontics", "clear-aligners"],
    ["en", "US", "Wearing your retainer", "Do I have to wear my retainer forever?", "Orthodontics", "retainers"],
    ["en", "US", "Is whitening safe for my enamel?", "Does whitening damage teeth?", "Teeth whitening", null],
    ["tr", "TR", "Kanal tedavisinden sonra kron şart mı?", "Kanal tedavisi olan dişe kaplama gerekir mi?", "Kanal tedavisi", "root-canal-crown"],
    ["tr", "TR", "Çocuklarda ilk diş hekimi ziyareti", "Çocuğumu ne zaman diş hekimine götürmeliyim?", "Çocuk diş hekimliği", "first-dental-visit"],
    ["tr", "TR", "Gömülü yirmilik dişler", "Yirmilik dişler çekilmeli mi?", "Diş çekimi", "wisdom-teeth"],
    ["tr", "TR", "Şeffaf plak günde kaç saat takılır?", "Şeffaf plağı günde kaç saat takmalıyım?", "Ortodonti", "clear-aligners"],
  ] as const)("%s/%s %s -> %s", (language, country, title, question, service, expected) => {
    const topic = { title, question, service, pillar: "myth", hook: "" } as Topic;
    expect(factCardFor({ language, country }, topic, () => {}, ON)?.id ?? null).toBe(expected);
  });

  it("every card has Turkish title words for picking, and no entry names a card that does not exist", () => {
    const ids = scriptCards("tr", { includeUnreviewed: true, allowOutcomeStats: true }).map((c) => c.id);
    expect(ids.filter((id) => !TR_CARD_TITLES[id]?.trim())).toEqual([]);
    expect(Object.keys(TR_CARD_TITLES).filter((id) => !ids.includes(id))).toEqual([]);
  });

  // Common Turkish topics for a clinic in Türkiye: the card each is about, or null when no card answers it.
  const TR_PICKS = [
    ["Diş çekiminden sonra ne yenir?", "Çekimden sonra ne yiyebilirim?", "Diş çekimi", "extraction-aftercare"],
    ["İmplanttan sonra ağrı", "İmplanttan sonra ağrı ne kadar sürer?", "İmplant", null],
    ["Kanal tedavisi acıtır mı?", "Kanal tedavisi sırasında ağrı olur mu?", "Kanal tedavisi", "root-canal-treatment"],
    ["Diş eti kanaması", "Diş etim fırçalarken neden kanıyor?", "Diş eti tedavisi", "bleeding-gums"],
    ["Diş beyazlatma dişe zarar verir mi?", "Beyazlatma mineye zarar verir mi?", "Diş beyazlatma", "whitening-safety"],
    ["Çocuklarda ilk diş muayenesi", "Çocuğumu ilk kez diş hekimine ne zaman götürmeliyim?", "Çocuk diş hekimliği", "first-dental-visit"],
    ["Şeffaf plak kaç saat takılmalı?", "Şeffaf plağı günde kaç saat takmalıyım?", "Ortodonti", "clear-aligners"],
    ["İmplant ne kadar dayanır?", "İmplant kaç yıl kullanılır?", "İmplant", "implant-lifespan"],
    ["İmplant ne zaman kemikle kaynaşır?", "İmplanttan sonra üst diş ne zaman takılır?", "İmplant", "implant-healing"],
    ["İmplant çevresinde iltihap", "İmplantın etrafı neden kanar?", "İmplant", "implant-care"],
    ["Kanal tedavisinden sonra ağrı", "Kanal tedavisinden sonra ağrı ne kadar sürer?", "Kanal tedavisi", "root-canal-aftercare"],
    ["Kanal tedavisinden sonra kaplama şart mı?", "Kanal tedavili dişe kron gerekir mi?", "Kanal tedavisi", "root-canal-crown"],
    ["Diş teli tedavisi ne kadar sürer?", "Tel tedavisi kaç yıl sürer?", "Ortodonti", "braces"],
    ["Tel tedavisinden sonra pekiştirme plağı", "Pekiştirme plağını ne kadar takmalıyım?", "Ortodonti", "retainers"],
    ["Yaprak porselen dişe zarar verir mi?", "Lamina için dişler kesilir mi?", "Estetik diş hekimliği", "veneers"],
    ["Takma dişle yaşamak", "Protezle nasıl yemek yenir?", "Protez", "dentures"],
    ["Ağız kokusu neden geçmez?", "Ağız kokusunun sebebi nedir?", "Diş kontrolü", "bad-breath"],
    ["Diş taşı temizliği zararlı mı?", "Diş taşı temizliği mineye zarar verir mi?", "Diş temizliği", "scale-and-polish"],
    ["Diş ipi mi ara yüz fırçası mı?", "Diş arasını neyle temizlemeliyim?", "Diş kontrolü", "interdental-cleaning"],
    ["Elektrikli diş fırçası daha mı iyi?", "Şarjlı fırça daha iyi temizler mi?", "Diş kontrolü", "powered-vs-manual-brush"],
    ["Yirmilik dişler çekilmeli mi?", "Gömülü yirmilik diş zarar verir mi?", "Diş çekimi", "wisdom-teeth"],
    ["Çekimden sonra kuru soket", "Çekimden sonra ağrı neden arttı?", "Diş çekimi", "dry-socket"],
    ["Hamilelikte diş tedavisi", "Hamileyken diş tedavisi yaptırılır mı?", "Diş kontrolü", "pregnancy"],
    ["Diş hassasiyeti neden olur?", "Dişlerim soğuğa neden hassas?", "Diş kontrolü", "sensitive-teeth"],
    ["Gece diş gıcırdatma", "Uykuda diş gıcırdatmak zarar verir mi?", "Gece plağı", "teeth-grinding"],
    ["Çocuklar için diş macunu", "Çocuğuma ne kadar macun sürmeliyim?", "Çocuk diş hekimliği", "children-toothpaste"],
    ["Fissür örtücü nedir?", "Fissür örtücü gerekli mi?", "Çocuk diş hekimliği", "fissure-sealants"],
    ["Diş kontrolüne ne sıklıkla gitmeli?", "Her 6 ayda bir kontrol şart mı?", "Diş kontrolü", "checkup-intervals"],
    ["Diş beyazlatma ne kadar kalıcı?", "Beyazlatmanın etkisi kaç yıl sürer?", "Diş beyazlatma", "whitening-results"],
    ["Yerinden çıkan diş", "Dişim tamamen çıktı, ne yapmalıyım?", "Çocuk diş hekimliği", "knocked-out-tooth"],
    // No card answers these: none is the right pick.
    ["İmplant mı köprü mü?", "İmplant mı yoksa köprü mü yaptırmalıyım?", "İmplant", null],
    ["Kanal mı çekim mi?", "Kanal tedavisi mi çekim mi daha iyi?", "Kanal tedavisi", null],
    ["Diş kliniği nasıl seçilir?", "İyi bir diş kliniğini nasıl anlarım?", "Diş kontrolü", null],
  ] as const;
  /**
   * Phrasings written after the title words, to check they were not fitted to the table above: a
   * card or null, never a wrong card (null is allowed where a card would fit).
   */
  const TR_HOLDOUT = [
    ["Çekim sonrası beslenme", "Diş çektirdikten sonra neler yiyebilirim?", "Diş çekimi", "extraction-aftercare"],
    ["Diş etlerim neden kanıyor?", "Fırçalarken diş eti kanaması normal mi?", "Diş eti tedavisi", "bleeding-gums"],
    ["Beyazlatma mineye zarar verir mi?", "Diş beyazlatmanın zararı var mı?", "Diş beyazlatma", "whitening-safety"],
    ["Bebeğin ilk diş hekimi ziyareti", "Bebeğimi ne zaman diş hekimine götürmeliyim?", "Çocuk diş hekimliği", "first-dental-visit"],
    ["Plak günde kaç saat takılır?", "Şeffaf plakları ne kadar takmalıyım?", "Ortodonti", "clear-aligners"],
    ["Kanal tedavisi ağrılı mı?", "Kanal tedavisinde acı hisseder miyim?", "Kanal tedavisi", "root-canal-treatment"],
    ["İmplant ömrü", "İmplantlar ömür boyu dayanır mı?", "İmplant", "implant-lifespan"],
    ["Diş teli kaç ay takılır?", "Braket tedavisi ne kadar sürer?", "Ortodonti", "braces"],
    ["Ağız kokusundan kurtulmak", "Ağız kokusu nasıl geçer?", "Diş kontrolü", "bad-breath"],
    ["Sigara diş etlerini nasıl etkiler?", "Sigara diş eti hastalığı yapar mı?", "Diş eti tedavisi", "smoking"],
    ["Gece plağı ne işe yarar?", "Diş sıkmaya gece plağı iyi gelir mi?", "Gece plağı", "teeth-grinding"],
    ["Süt dişi çürüğü tedavi edilmeli mi?", "Süt dişleri nasılsa düşecek, tedavi gerekir mi?", "Çocuk diş hekimliği", "baby-teeth-habits"],
    ["Diş kaplama kaç seansta yapılır?", "Kron yapımı kaç gün sürer?", "Kaplama", "crowns"],
    ["Dolgu düşerse ne yapmalı?", "Dolgum düştü, acil mi?", "Dolgu", "fillings"],
    ["Protez gece çıkarılmalı mı?", "Takma dişle uyunur mu?", "Protez", "dentures"],
  ] as const;
  const trPick = (title: string, question: string, service: string) =>
    factCardFor({ language: "tr", country: "TR" }, { title, question, service, pillar: "myth", hook: "" } as Topic, () => {}, ON)?.id ?? null;

  it.each(TR_PICKS)("tr/TR %s -> %s", (title, question, service, ...rest) => {
    const expected = rest[0] as string | null;
    expect(trPick(title, question, service)).toBe(expected);
  });

  it("Turkish holdout phrasings: never a wrong card", () => {
    const got = TR_HOLDOUT.map(([title, question, service, card]) => ({ title, card, got: trPick(title, question, service) }));
    expect(got.filter((g) => g.got !== null && g.got !== g.card)).toEqual([]);
    // Most of them still find their card (10 of 15 when written).
    expect(got.filter((g) => g.got === g.card).length).toBeGreaterThanOrEqual(10);
  });

  it("the Turkish title words are read only for a Turkish clinic", () => {
    const cards = scriptCards("en-US", { includeUnreviewed: true });
    const topic = { title: "Diş çekiminden sonra ne yenir?", question: "Çekimden sonra ne yiyebilirim?", service: "Extractions", pillar: "myth", hook: "" } as Topic;
    expect(pickCard(topic, cards, "en")).toBeNull();
    expect(pickCard(topic, scriptCards("tr", { includeUnreviewed: true }).filter((c) => /extraction|socket|wisdom/.test(c.id)), "tr")?.id).toBe("extraction-aftercare");
  });

  it("\"How long do dental implants last?\" never gets the knocked-out-tooth card (reviewer probe)", () => {
    expect(factCardFor({ language: "en", country: "US" }, LIFESPAN, () => {}, ON)?.id).not.toBe("knocked-out-tooth");
    expect(pickCard(CHECKUP, [], "en")).toBeNull();
  });

  it("a hook that contradicts the card: the topic runs without it (logged), the topic's own hook keeps it", () => {
    const logs: string[] = [];
    const us = { language: "en", country: "US" } as const;
    expect(factCardFor(us, { ...CHECKUP, hook: "Do you need a check-up every 3 weeks?" }, (m) => void logs.push(m), ON)).toBeNull();
    expect(logs).toContain("facts: hook contradicts the card, topic runs without it");
    expect(factCardFor(us, CHECKUP, () => {}, ON)?.id).toBe("checkup-intervals");
  });
});

describe("fact wiring: briefs", () => {
  it.each([
    ["abscess-swelling", "tr"],
    ["knocked-out-tooth", "en-US"],
  ] as const)("%s/%s: doNotSay is given as the wording to avoid, never as its reason alone", (id, market) => {
    const card = scriptCard(id, market, { includeUnreviewed: true })!;
    expect(card.doNotSay.length).toBeGreaterThan(0);
    const brief = factBrief(card);
    for (const d of card.doNotSay) expect(brief).toContain(`Never say anything like "${d.example}" (reason: ${d.why})`);
    expect(brief.split("\n").filter((l) => /^Never say/.test(l) && !/^Never say anything like "/.test(l))).toEqual([]);
  });

  it("says the card wins over other clinical references while market, advertising and KM rules still apply", () => {
    const brief = factBrief(scriptCard("checkup-intervals", "en-US", { includeUnreviewed: true })!);
    expect(brief).toMatch(/The card wins over other clinical references; market, advertising and the known-mistake rules above still apply/);
  });

  it("study follow-ups are marked as not a timing to give patients", () => {
    expect(factBrief(scriptCard("checkup-intervals", "en-US", { includeUnreviewed: true })!)).toMatch(/4 years \(trial follow-up, how long the study ran: not a timing to give patients\)/);
  });

  it("the strategist's brief stays within its cap for a clinic offering everything (reviewer probe: 17k characters)", () => {
    const ON = { DENTVID_FACTS: "1", DENTVID_FACTS_UNREVIEWED: "1" };
    const services = ["Implants", "Check-ups", "Teeth whitening", "Root canal", "Orthodontics", "Gum treatment", "Extractions", "Children", "Crowns", "Emergency", "Hygienist cleaning", "Veneers"];
    for (const [language, country] of [["tr", "TR"], ["en", "US"], ["en", "GB"], ["de", "DE"]] as const) {
      const brief = strategistFactsBrief({ language, country, services }, () => {}, ON);
      expect(brief.length, language).toBeGreaterThan(0);
      expect(brief.length, language).toBeLessThanOrEqual(STRATEGIST_FACTS_MAX);
      // Trimmed card by card from the clinic's last services: the first cards keep their facts.
      const cards = brief.split("\n").slice(1);
      expect(cards[0], language).toContain(" facts: ");
      const firstWithout = cards.findIndex((l) => !l.includes(" facts: "));
      if (firstWithout >= 0) expect(cards.slice(firstWithout).every((l) => !l.includes(" facts: ")), language).toBe(true);
    }
  });
});

describe("fact wiring: Gate A figures", () => {
  const card = scriptCard("implant-healing", "tr", { includeUnreviewed: true })!;
  const us = (id: string) => scriptCard(id, "en-US", { includeUnreviewed: true })!;
  const tr = (id: string) => scriptCard(id, "tr", { includeUnreviewed: true })!;

  it("accepts the card's figures in Turkish words and flags one the card contradicts", () => {
    expect(unverifiedFigures("İmplant genellikle üç ila sekiz ay kemikle kaynaşır.", card, "tr")).toEqual([]);
    expect(unverifiedFigures("İmplant bazen iki yılda kaynaşır.", card, "tr")).toEqual([{ sentence: "İmplant bazen iki yılda kaynaşır.", figures: ["iki"] }]);
    // A duration about something else ("Bu süre" says nothing of healing) is only logged.
    expect(figureFindings("Bu süre bazen iki yıl sürer.", card, "tr")).toMatchObject({ enforce: [], report: [{ figures: ["iki"] }] });
    expect(unverifiedFigures("Kaynaşma birkaç ay sürer, sonra diş takılır.", card, "tr")).toEqual([]);
  });

  it("a figure passes when any fact of the card gives it, the immediate-loading week only when the sentence says immediate", () => {
    expect(unverifiedFigures("Kaynaşma üç ila sekiz ay sürer, uygun durumda hemen yükleme ile diş bir hafta içinde takılabilir.", card, "tr")).toEqual([]);
    expect(unverifiedFigures("Most implants heal in 1 week.", us("implant-healing"), "en")).toHaveLength(1);
  });

  // The reviewer's probe table (gate.ts): "flag" = enforced, "log" = unsure (logged only), "pass" = nothing.
  it.each([
    ["implant-healing", "en", "There is zero risk with implants.", "flag"],
    ["implant-healing", "en", "You can chew normally 0 weeks after surgery.", "log"],
    ["implant-healing", "en", "Most implants heal in 1 week.", "flag"],
    ["implant-healing", "en", "Healing takes 3.", "log"],
    ["implant-healing", "en", "Healing takes 8 mos.", "log"],
    ["implant-healing", "en", "Healing takes 4 to 6 fortnights.", "log"],
    ["implant-healing", "en", "Healing takes 3–8 months, and the implant lasts 30.", "log"],
    ["checkup-intervals", "en", "Do you really need a check-up twice a year?", "pass"],
    ["checkup-intervals", "en", "Book a check-up at least once a year.", "pass"],
    ["checkup-intervals", "en", "See your dentist every 4 years at most, or every 6 months.", "flag"],
    ["checkup-intervals", "en", "Adults need a check-up every 24 months, kids every 4 years.", "flag"],
    ["checkup-intervals", "en", "Check-ups every 6–24 months.", "pass"],
    ["brushing-fluoride", "en", "Brush twice daily for two minutes.", "pass"],
    ["brushing-fluoride", "en", "Brush 3 times a day.", "flag"],
    ["brushing-fluoride", "en", "Brush 2 times a week.", "flag"],
    ["brushing-fluoride", "en", "Use toothpaste with 1,450 ppm fluoride.", "pass"],
    ["brushing-fluoride", "en", "Brush for 2 hours.", "flag"],
    ["bleeding-gums", "en", "If it bleeds for more than 2 weeks, get it checked.", "pass"],
    ["extraction-aftercare", "en", "Bite on gauze for twenty.", "log"],
  ] as const)("en-US %s: %s -> %s", (id, language, sentence, want) => {
    const f = figureFindings(sentence, us(id), language);
    expect(f.enforce.length ? "flag" : f.report.length ? "log" : "pass").toBe(want);
  });

  it.each([
    ["bleeding-gums", "İki haftada azalmazsa hekiminize gösterin.", "pass"],
    ["bleeding-gums", "Bir haftayı geçerse hekiminize gösterin.", "pass"],
    ["implant-healing", "İki haftada azalmazsa hekiminize gösterin.", "pass"],
    ["brushing-fluoride", "Günde iki kez, iki dakika fırçalayın.", "pass"],
    ["brushing-fluoride", "Haftada iki kez fırçalayın.", "flag"],
    ["brushing-fluoride", "Günde üç kez fırçalayın.", "flag"],
    ["checkup-intervals", "Yılda iki kez kontrole gidin.", "pass"],
    ["checkup-intervals", "Her altı ayda bir kontrol.", "pass"],
    ["checkup-intervals", "Her üç ayda bir kontrol.", "flag"],
    ["checkup-intervals", "Her iki yılda bir kontrol yeterli.", "pass"],
    ["implant-care", "İmplantların %63'ü ömür boyu dayanır.", "log"],
  ] as const)("tr %s: %s -> %s", (id, sentence, want) => {
    const f = figureFindings(sentence, tr(id), "tr");
    expect(f.enforce.length ? "flag" : f.report.length ? "log" : "pass").toBe(want);
  });

  it.each([
    ["de", "Zweimal täglich zwei Minuten putzen."],
    ["de", "Zweimal pro Woche putzen."],
    ["de", "Zahnpasta mit 1.450 ppm Fluorid."],
    ["de", "Das dauert ein halbes Jahr."],
    ["es", "Cepíllate dos veces al día durante dos minutos."],
    ["fr", "Brossez-vous les dents deux fois par jour pendant deux minutes."],
    ["pl", "Myj zęby dwa razy dziennie przez dwie minuty."],
    ["ja", "1日2回、2分間みがきましょう。"],
  ] as const)("%s is report-only: %s is never enforced", (language, sentence) => {
    const market = language === "de" ? "de" : language;
    const c = scriptCard("brushing-fluoride", market as never, { includeUnreviewed: true }) ?? scriptCard("implant-healing", market as never, { includeUnreviewed: true })!;
    expect(figureFindings(sentence, c, language).enforce).toEqual([]);
  });

  it("other languages: number words are found by number-mentions and reported in English", () => {
    const de = scriptCard("implant-healing", "de", { includeUnreviewed: true })!;
    expect(figureFindings("Das Implantat heilt meist drei bis acht Monate ein.", de, "de").report).toEqual([]);
    const off = figureFindings("Manchmal dauert es zwei Jahre.", de, "de");
    expect(off.enforce).toEqual([]);
    expect(off.report[0]!.figures).toEqual(["2 years"]);
    const ja = scriptCard("implant-healing", "ja", { includeUnreviewed: true })!;
    expect(figureFindings("骨とくっつくまで、多くの場合3〜8か月かかります。", ja, "ja").enforce).toEqual([]);
    expect(figureFindings("2年かかることもあります。", ja, "ja").report).toHaveLength(1);
  });

  it("a referral (KM-136) needs a referral to the dentist or clinic and a warning-sign trigger; only the trigger's own figure is exempt", () => {
    expect(isReferral("If it bleeds for more than 2 weeks, get it checked.", "en")).toBe(true);
    expect(isReferral("See your dentist every 4 years at most.", "en")).toBe(false);
    expect(isReferral("İki haftada azalmazsa hekiminize gösterin.", "tr")).toBe(true);
    expect(isReferral("Yılda iki kez kontrole gidin.", "tr")).toBe(false);
    expect(isReferral("Hekiminize sorun: implant iki haftada kaynaşır.", "tr")).toBe(false);
    expect(isReferral("If you want results in 1 week, see your dentist.", "en")).toBe(false);
    expect(isReferral("Implants heal in 1 week if you see your dentist regularly.", "en")).toBe(false);
  });
});

describe("fact wiring: Gate A second review (same thing measured, or only logged)", () => {
  const us = (id: string) => scriptCard(id, "en-US", { includeUnreviewed: true })!;
  const tr = (id: string) => scriptCard(id, "tr", { includeUnreviewed: true })!;
  const verdict = (sentence: string, card: ReturnType<typeof us>, language: string) => {
    const f = figureFindings(sentence, card, language);
    return f.enforce.length ? "flag" : f.report.length ? "log" : "pass";
  };

  // The reviewer's gate2.ts table.
  it.each([
    ["en", "implant-healing", "If you want results in 1 week, see your dentist.", "log"],
    ["en", "implant-healing", "Implants heal in 1 week if you see your dentist regularly.", "flag"],
    ["en", "implant-healing", "When it heals in 2 weeks, ask your dentist about the crown.", "flag"],
    ["en", "implant-healing", "If you follow the plan, the implant fuses in 2 weeks, so tell your dentist how it feels.", "flag"],
    ["en", "implant-healing", "Implants don't fuse immediately; most fuse in 1 week.", "flag"],
    ["en", "implant-healing", "Right after surgery the bone heals around the implant in 1 week.", "flag"],
    ["en", "implant-healing", "The bone fuses with the implant in 1 week, so you can chew right away.", "flag"],
    ["tr", "implant-healing", "İmplant bir haftada kemikle kaynaşır, hekiminize danışın.", "flag"],
    ["tr", "implant-healing", "Hekiminize sorun: implant iki haftada kaynaşır.", "flag"],
    ["tr", "implant-healing", "İmplant hemen hemen bir haftada kemikle kaynaşır.", "flag"],
    ["tr", "implant-healing", "İmplant iki haftada kemikle kaynaşır.", "flag"],
    ["en", "checkup-intervals", "Brush twice a day and see us every 6 months.", "log"],
    ["en", "checkup-intervals", "Brush twice a day.", "log"],
    ["en", "checkup-intervals", "Brush twice a day with fluoride toothpaste.", "log"],
    ["en", "checkup-intervals", "Come in 3 times a year.", "flag"],
    ["en", "implant-healing", "Brush gently for 2 minutes around the implant.", "log"],
    ["en", "implant-healing", "Bite on gauze for 30 minutes after surgery.", "log"],
    ["en", "implant-healing", "Avoid hot drinks for 24 hours.", "log"],
    ["en", "implant-healing", "Right after surgery, avoid hot drinks for 24 hours.", "log"],
    ["en", "bleeding-gums", "Brush twice a day for 2 minutes.", "log"],
    ["en", "extraction-aftercare", "Brush twice a day, but skip the socket for 24 hours.", "log"],
    ["en", "checkup-intervals", "Healthy adults can wait up to 2 years.", "pass"],
    ["en", "checkup-intervals", "Healthy adults can wait up to 3 years.", "log"],
    ["en", "checkup-intervals", "Some adults can go 3 years between check-ups if they see us.", "flag"],
    ["en", "checkup-intervals", "If nothing hurts, some adults can go 3 years between check-ups, but see your dentist if your gums bleed.", "flag"],
    ["en", "bleeding-gums", "If it bleeds for more than 2 weeks, get it checked.", "pass"],
    ["tr", "bleeding-gums", "İki haftada azalmazsa hekiminize gösterin.", "pass"],
  ] as const)("%s %s: %s -> %s", (language, id, sentence, want) => {
    expect(verdict(sentence, language === "tr" ? tr(id) : us(id), language)).toBe(want);
  });

  it("correct advice next to the card's figures is never rewritten or dropped (reviewer drop2.ts)", async () => {
    const implant =
      "An implant usually needs three to eight months to fuse with the bone before the final tooth goes on. During that time you may wear a temporary tooth, and your dentist checks how the bone is healing at each visit. Right after surgery, avoid hot drinks for 24 hours. Eat soft food on that side and keep the area clean with gentle brushing. Ask us what to expect at each stage.";
    const checkup =
      "Most adults who see a dentist regularly can space check-ups between six and twenty-four months, depending on their risk. Your dentist sets the gap for you after looking at your teeth and gums. Brush twice a day with fluoride toothpaste. A bleeding gum or a new sensitivity is a reason to come in sooner, whatever the gap. Keep the habit, and keep the visits your dentist suggests.";
    for (const [text, card] of [
      [implant, us("implant-healing")],
      [checkup, us("checkup-intervals")],
    ] as const) {
      const rewrite = vi.fn(async () => "x");
      expect(await factLockedText("narration", text, card, "en", rewrite, gateBudget())).toEqual({ text, dropCard: false });
      expect(rewrite).not.toHaveBeenCalled();
    }
  });

  it("a habit or instruction continuation after the sentence blocks the drop (the card is given up instead)", () => {
    const card = us("checkup-intervals");
    for (const next of ["Keep the habit, and keep the visits your dentist suggests.", "Stick to it, even when nothing hurts.", "Keep it up between visits."]) {
      const text = `Your dentist sets the gap for you after looking at your teeth and gums, and explains why. Most adults should come back every 3 weeks. ${next} Brush gently, and clean between your teeth every day.`;
      const p = figureFindings(text, card, "en").enforce;
      expect(p).toHaveLength(1);
      expect(safeDrop(text, p, "en"), next).toBeNull();
    }
    const trText = "Hekiminiz aralığı dişlerinize ve diş etlerinize bakarak belirler, nedenini de anlatır. Çoğu yetişkin her üç haftada bir kontrole gelmeli. Bu alışkanlığı ağrı olmasa da sürdürün. Dişlerinizi nazikçe fırçalayın ve her gün dişlerinizin arasını temizleyin.";
    const tp = figureFindings(trText, tr("checkup-intervals"), "tr").enforce;
    expect(tp).toHaveLength(1);
    expect(safeDrop(trText, tp, "tr")).toBeNull();
  });

  it("a sentence that also holds a figure the card confirms is never dropped", () => {
    const text = "Healing takes 3 to 8 months (sometimes 14 months). Your dentist checks the implant before the crown. Eat soft food for the first days and keep the area clean. Brush gently around it too.";
    const p = figureFindings(text, us("implant-healing"), "en").enforce;
    expect(p).toEqual([{ sentence: "Healing takes 3 to 8 months (sometimes 14 months).", figures: ["14"], mixed: true }]);
    expect(safeDrop(text, p, "en")).toBeNull();
  });
});

describe("fact wiring: Gate A third review (Turkish coverage: what each range measures)", () => {
  const us = (id: string) => scriptCard(id, "en-US", { includeUnreviewed: true })!;
  const tr = (id: string) => scriptCard(id, "tr", { includeUnreviewed: true })!;
  const verdict = (sentence: string, card: ReturnType<typeof us>, language: string) => {
    const f = figureFindings(sentence, card, language);
    return f.enforce.length ? "flag" : f.report.length ? "log" : "pass";
  };
  const rangesOf = (market: (typeof FACT_MARKETS)[number], allowOutcomeStats = false) =>
    scriptCards(market, { includeUnreviewed: true, allowOutcomeStats }).flatMap((c) =>
      c.facts.flatMap((f) => f.numbers.filter((r) => r.role !== "follow-up").map((r) => ({ card: c.id, key: `${f.id}:${r.what}` }))),
    );

  it("every range on every card, in every market, says what it measures (or is marked never enforced)", () => {
    const missing = FACT_MARKETS.flatMap((m) => rangesOf(m, true)).filter((r) => RANGE_SUBJECTS[r.key] === undefined);
    expect(missing).toEqual([]);
  });

  /** One typical Turkish sentence with a wrong figure for every enforced range of a card that applies to tr. */
  const TR_WRONG: Record<string, [card: string, sentence: string]> = {
    "BRU-01:brushing frequency": ["brushing-fluoride", "Dişlerinizi günde üç kez fırçalayın."],
    "BRU-01:brushing time": ["brushing-fluoride", "Dişlerinizi her seferinde beş dakika fırçalayın."],
    "BRU-02:fluoride in toothpaste (WHO)": ["brushing-fluoride", "Diş macununda 500 ppm florür yeterli."],
    "BRU-05:prescription toothpaste": ["brushing-fluoride", "Hekiminiz 9000 ppm florürlü bir macun yazabilir."],
    "PTB-02:brushing": ["powered-vs-manual-brush", "Günde bir kez fırçalamak yeterli."],
    "IDC-03:interdental cleaning": ["interdental-cleaning", "Diş aralarını haftada bir kez temizleyin."],
    "MWH-02:no food or drink after fluoride mouthwash": ["mouthwash-timing", "Florürlü gargaradan sonra 5 dakika bir şey yiyip içmeyin."],
    "ERO-02:wait before brushing after acid": ["acid-erosion", "Asitli bir içecekten sonra fırçalamak için 5 dakika bekleyin."],
    "CHK-01:recall intervals compared": ["checkup-intervals", "Sağlıklı yetişkinler 3 yılda bir diş hekimine gidebilir."],
    "CHK-02:fixed recall": ["checkup-intervals", "Her üç ayda bir kontrole gelin."],
    "HAL-02:tongue cleaning": ["bad-breath", "Dilinizi haftada bir kez temizleyin."],
    "HAL-02:brushing": ["bad-breath", "Günde bir kez fırçalamak yeterli."],
    "GUM-04:brushing": ["bleeding-gums", "Diş etiniz kanıyorsa günde bir kez fırçalayın."],
    "PER-04:supportive periodontal care interval": ["periodontitis", "Tedaviden sonra destekleyici bakım seansları yılda bir kez yeterli."],
    "WHD-01:upper estimate of whitening effect": ["whitening-results", "Beyazlatmanın etkisi 10 yıl sürer."],
    "WHD-02:home tray whitening course": ["whitening-results", "Evde plakla beyazlatma 6 ay sürer."],
    "WHD-02:laser whitening appointments": ["whitening-results", "Lazerle beyazlatma 5 seans sürer."],
    "WHD-02:laser whitening appointment (NHS, reviewed Aug 2025)": ["whitening-results", "Klinikte lazerle beyazlatma 6 saat sürer."],
    "IMH-02:conventional load-free healing": ["implant-healing", "İmplant iki haftada kemikle kaynaşır."],
    "IMH-02:typical healing before the crown (OHF)": ["implant-healing", "Kron takılmadan önce implantın iyileşmesi 2 yıl sürer."],
    "IMH-03:immediate loading": ["implant-healing", "Uygun durumda hemen yükleme ile diş 2 ay içinde takılır."],
    "IMC-04:odds of implant failure in smokers (OR 1.96, CI 1.68-2.30)": ["implant-care", "Sigara içenlerde implant kaybı riski 10 kat daha fazla."],
    "RCT-03:treatment visits (often more)": ["root-canal-treatment", "Kanal tedavisi genellikle 6 seans sürer."],
    "RCA-01:tenderness usually improving": ["root-canal-aftercare", "Kanal tedavisinden sonraki hassasiyet genellikle 3 hafta sürer."],
    "CRN-02:typical crown visits": ["crowns", "Kron genellikle 5 seansta tamamlanır."],
    "ALN-01:aligner wear time": ["clear-aligners", "Şeffaf plakları günde 12 saat takın."],
    "ALN-04:time per aligner set": ["clear-aligners", "Her plağı 4 hafta kullanın."],
    "BRC-01:fixed brace treatment time": ["braces", "Tel tedavisi genellikle 6 ay sürer."],
    "DNT-01:denture cleaning": ["dentures", "Protezinizi haftada bir kez fırçalayın."],
    "EXT-01:protect the clot": ["extraction-aftercare", "Pıhtıyı korumak için 2 saat ağzınızı çalkalamayın."],
    "EXT-02:pressure on gauze": ["extraction-aftercare", "Gazlı bezi 5 dakika ısırın."],
    "EXT-04:upper duration of symptoms": ["extraction-aftercare", "Zor bir çekimden sonra ağrı 2 ay sürebilir."],
    "KFV-01:latest first visit": ["first-dental-visit", "Çocuğunuzu ilk kez 3 yaşında diş hekimine götürün."],
    "KFV-02:first tooth": ["first-dental-visit", "İlk süt dişi genellikle 2 yaşında çıkar."],
    "KFT-01:upper age for smear": ["children-toothpaste", "Pirinç tanesi kadar macunu 8 yaşına kadar kullanın."],
    "KFT-01:minimum fluoride under 3": ["children-toothpaste", "3 yaşından küçük çocuklarda 500 ppm florürlü macun yeterli."],
    "KFT-02:pea-sized amount": ["children-toothpaste", "Bezelye tanesi kadar macun 10 yaşından itibaren kullanılır."],
    "KFT-04:supervise at least until": ["children-toothpaste", "Çocuğunuzun fırçalamasına 3 yaşına kadar yardım edin."],
    "KVA-03:no food or drink after varnish (approximate)": ["fluoride-varnish", "Vernikten sonra 4 saat bir şey yiyip içmeyin."],
    "KSE-03:first molars": ["fissure-sealants", "Fissür örtücü ilk azı dişlerine 2 yaşında uygulanır."],
    "KSE-03:second molars": ["fissure-sealants", "İkinci azı dişlerine fissür örtücü 18 yaşında uygulanır."],
    "KSE-04:sealant lasts up to (NHS)": ["fissure-sealants", "Fissür örtücü 20 yıl korur."],
    "KBT-03:age after which thumb sucking is assessed": ["baby-teeth-habits", "Parmak emme 8 yaşına kadar sorun değildir."],
    "KBT-04:permanent teeth erupted by": ["baby-teeth-habits", "Kalıcı dişlerin hepsi 12 yaşına kadar çıkar."],
    "EMK-03:replant / reach a dentist": ["knocked-out-tooth", "Dişi 2 saat içinde yerine taktırın."],
    "PRG-03:wait before brushing after vomiting": ["pregnancy", "Kustuktan sonra fırçalamak için 5 dakika bekleyin."],
    "DIA-01:relative likelihood of periodontitis": ["diabetes", "Diyabeti olanlarda diş eti hastalığı riski 10 kat daha fazla."],
    "SMK-01:relative risk of gum disease": ["smoking", "Sigara içenlerde diş eti hastalığı riski 10 kat daha fazla."],
    "ORC-01:ulcer duration": ["oral-cancer-check", "Ağızdaki bir yara 3 ay geçmezse hekime gidin."],
  };

  it("the Turkish table covers every enforced range of a tr card", () => {
    const enforced = [...new Set(rangesOf("tr").filter((r) => RANGE_SUBJECTS[r.key] !== null).map((r) => r.key))];
    expect(enforced.filter((k) => !TR_WRONG[k])).toEqual([]);
  });

  it.each(Object.entries(TR_WRONG))("tr %s: a wrong figure is caught", (_key, [card, sentence]) => {
    expect(verdict(sentence, tr(card), "tr")).toBe("flag");
  });

  // The same ranges with their own figures: nothing to act on.
  it.each([
    ["brushing-fluoride", "Dişlerinizi günde iki kez, iki dakika fırçalayın."],
    ["bad-breath", "Dilinizi günde bir kez temizleyin, dişlerinizi de günde iki kez fırçalayın."],
    ["mouthwash-timing", "Florürlü gargaradan sonra 30 dakika bir şey yiyip içmeyin."],
    ["checkup-intervals", "Sağlıklı yetişkinler iki yılda bir diş hekimine gidebilir."],
    ["periodontitis", "Tedaviden sonra destekleyici bakım seansları 3 ila 6 ayda bir yapılır."],
    ["implant-healing", "İmplant genellikle 3 ila 8 ayda kemikle kaynaşır. Bu süre bazen 4 ay kadardır."],
    ["implant-healing", "Uygun durumda hemen yükleme ile diş aynı gün ya da bir hafta içinde takılabilir."],
    ["clear-aligners", "Şeffaf plakları günde 20 ila 22 saat takın. Her plağı 1 ila 2 hafta kullanın."],
    ["braces", "Tel tedavisi genellikle 1 ila 2 yıl sürer."],
    ["extraction-aftercare", "Gazlı bezi 20 dakika ısırın. İlk 24 saat ağzınızı çalkalamayın."],
    ["first-dental-visit", "İlk süt dişi 6 ayda çıkar; çocuğunuzu en geç 1 yaşında diş hekimine götürün."],
    ["children-toothpaste", "3 yaşına kadar pirinç tanesi kadar, 1000 ppm florürlü macun kullanın."],
    ["knocked-out-tooth", "Dişi 15 dakika içinde yerine takın."],
    ["root-canal-aftercare", "Ağrı iki haftada azalmazsa hekiminize gösterin."],
    ["oral-cancer-check", "Ağızdaki bir yara 3 haftada geçmezse hekiminize gösterin."],
  ] as const)("tr %s: the card's own figures pass: %s", (card, sentence) => {
    expect(verdict(sentence, tr(card), "tr")).toBe("pass");
  });

  // The reviewer's gate3.ts table, plus every input of the third review.
  it.each([
    ["tr", "clear-aligners", "Şeffaf plakları günde 12 saat takın.", "flag"],
    ["en", "clear-aligners", "Wear your aligners 12 hours a day.", "flag"],
    ["tr", "clear-aligners", "Her plağı 4 hafta kullanın.", "flag"],
    ["en", "clear-aligners", "Switch to the next aligner set every 4 weeks.", "flag"],
    ["tr", "extraction-aftercare", "Gazlı bezi 5 dakika ısırın.", "flag"],
    ["en", "extraction-aftercare", "Bite on the gauze for 5 minutes.", "flag"],
    ["tr", "extraction-aftercare", "Pıhtıyı korumak için 2 saat ağzınızı çalkalamayın.", "flag"],
    ["en", "extraction-aftercare", "Don't rinse for 2 hours to protect the clot.", "flag"],
    ["tr", "children-toothpaste", "3 yaşından küçük çocuklarda 500 ppm florürlü macun yeterli.", "flag"],
    ["en", "children-toothpaste", "Under 3, a toothpaste with 500 ppm fluoride is enough.", "flag"],
    ["tr", "acid-erosion", "Asitli bir içecekten sonra fırçalamak için 5 dakika bekleyin.", "flag"],
    ["tr", "root-canal-aftercare", "Kanal tedavisinden sonraki hassasiyet genellikle 3 hafta sürer.", "flag"],
    ["en", "root-canal-aftercare", "Tenderness after a root canal usually lasts 3 weeks.", "flag"],
    // M2: replanting, braces, "bonds"/"tutunur" and "implant treatment" are about healing.
    ["tr", "implant-healing", "İmplant iki haftada kemiğe tutunur.", "flag"],
    ["en", "implant-healing", "The implant bonds to the bone in 2 weeks.", "flag"],
    ["en", "implant-healing", "Implant treatment takes 2 weeks.", "flag"],
    ["tr", "braces", "Tel tedavisi genellikle 6 ay sürer.", "flag"],
    ["en", "braces", "Braces usually take 6 months.", "flag"],
    ["tr", "knocked-out-tooth", "Dişi 2 saat içinde yerine taktırın.", "flag"],
    ["en", "knocked-out-tooth", "Get the tooth back in within 2 hours.", "flag"],
    ["tr", "whitening-results", "Beyazlatmanın etkisi 10 yıl sürer.", "flag"],
    // M3: "diş hekimine gidebilir", "kontrole gel/git" name a visit.
    ["tr", "checkup-intervals", "Sağlıklı yetişkinler 3 yılda bir diş hekimine gidebilir.", "flag"],
    ["tr", "checkup-intervals", "Yılda dört kez kontrole gelin.", "flag"],
    ["tr", "checkup-intervals", "Yılda dört kez kontrole gidin.", "flag"],
    // L2: the immediate-loading week needs loading, not only "same-day".
    ["en", "implant-healing", "Same-day implants heal fully in 1 week.", "flag"],
    ["en", "implant-healing", "A tooth is fitted by immediate loading within 1 week.", "pass"],
    // L1: the trigger exemption times a symptom, never the treatment, and stops at ve/ama/fakat.
    ["en", "implant-healing", "If your implant has not fused after 2 weeks, see your dentist.", "flag"],
    ["tr", "implant-healing", "İmplant iki haftada kaynaşır ve ağrı geçmezse hekiminize gösterin.", "flag"],
    ["tr", "implant-healing", "İmplant iki haftada kaynaşır ama ağrı geçmezse hekiminize gösterin.", "flag"],
    ["tr", "implant-healing", "İki haftada kaynaşmazsa hekiminize gösterin.", "flag"],
    // KM-136 examples stay exempt.
    ["en", "bleeding-gums", "If it bleeds for more than 2 weeks, get it checked.", "pass"],
    ["en", "bleeding-gums", "If your gums still bleed after 2 weeks, see your dentist.", "pass"],
    ["en", "implant-healing", "If the pain lasts more than 3 days, call us.", "pass"],
    ["tr", "bleeding-gums", "İki haftada azalmazsa hekiminize gösterin.", "pass"],
    ["tr", "bleeding-gums", "Bir haftayı geçerse hekiminize gösterin.", "pass"],
    ["tr", "implant-healing", "İki haftada azalmazsa hekiminize gösterin.", "pass"],
    ["tr", "implant-healing", "Ağrı iki haftada geçmezse hekiminize gösterin.", "pass"],
  ] as const)("%s %s: %s -> %s", (language, id, sentence, want) => {
    expect(verdict(sentence, language === "tr" ? tr(id) : us(id), language)).toBe(want);
  });

  it("L3: a sentence whose subject only points back takes the subject of the sentence before", () => {
    const card = tr("implant-healing");
    // Alone it says nothing of healing; after a healing sentence it is about healing.
    expect(verdict("Bu süre bazen iki yıl sürer.", card, "tr")).toBe("log");
    expect(figureFindings("İmplant genellikle üç ila sekiz ayda kemikle kaynaşır. Bu süre bazen iki yıl sürer.", card, "tr").enforce).toEqual([
      { sentence: "Bu süre bazen iki yıl sürer.", figures: ["iki"] },
    ]);
    expect(figureFindings("İmplant kemikle kaynaşır. Bu tedavi iki hafta sürer.", card, "tr").enforce).toHaveLength(1);
    const en = us("implant-healing");
    expect(figureFindings("The implant fuses with the bone. It takes 2 weeks.", en, "en").enforce).toHaveLength(1);
    expect(figureFindings("The implant fuses with the bone. This period lasts 2 weeks.", en, "en").enforce).toHaveLength(1);
    // A sentence with its own subject is not tied to the one before.
    expect(verdict("Avoid hot drinks for 24 hours.", en, "en")).toBe("log");
    expect(figureFindings("The implant fuses with the bone. Avoid hot drinks for 24 hours.", en, "en").enforce).toEqual([]);
  });

  it("a range about what the sentence names decides before another range that happens to fit", () => {
    // Tongue cleaning is once a day on the same card; brushing is twice.
    expect(verdict("Günde bir kez fırçalamak yeterli.", tr("bad-breath"), "tr")).toBe("flag");
    expect(verdict("Dilinizi günde bir kez temizleyin.", tr("bad-breath"), "tr")).toBe("pass");
  });
});

describe("fact wiring: dropping a sentence safely", () => {
  const card = scriptCard("implant-healing", "en-US", { includeUnreviewed: true })!;
  const tr = scriptCard("implant-healing", "tr", { includeUnreviewed: true })!;
  const problems = (text: string, c = card, l = "en") => figureFindings(text, c, l).enforce;

  it("drops exactly the one sentence, and keeps an abbreviation inside its sentence (reviewer probe: e.g., approx.)", () => {
    const text =
      "Healing usually takes 3 to 8 months, e.g. while the bone grows onto the implant and settles firmly around it, which is what makes it strong. Some say the implant heals in approx. 1 week every time. Until then, eat soft food on that side, keep the area clean with gentle brushing twice a day, and keep every check-up your dentist books for you.";
    const p = problems(text);
    expect(p).toHaveLength(1);
    expect(p[0]!.sentence).toBe("Some say the implant heals in approx. 1 week every time.");
    expect(safeDrop(text, p, "en")).toBe(
      "Healing usually takes 3 to 8 months, e.g. while the bone grows onto the implant and settles firmly around it, which is what makes it strong. Until then, eat soft food on that side, keep the area clean with gentle brushing twice a day, and keep every check-up your dentist books for you.",
    );
  });

  it("refuses: a dangling That/Bu opener, two sentences, too much text, nothing left (reviewer probes DROP1-3)", () => {
    const dangling = "Healing usually takes 3 to 8 months. In smokers it can heal in 2 weeks. That is why quitting helps.";
    expect(safeDrop(dangling, problems(dangling), "en")).toBeNull();
    const trDangling = "İmplant üç ila sekiz ay kaynaşır. Bazen iki yılda kaynaşır. Bunun için sabırlı olun.";
    expect(safeDrop(trDangling, problems(trDangling, tr, "tr"), "tr")).toBeNull();
    const two = "It heals in 2 years. Then it heals for 10 years more.";
    expect(problems(two)).toHaveLength(2);
    expect(safeDrop(two, problems(two), "en")).toBeNull();
    const big = "Healing usually takes 3 to 8 months. Some say healing takes 2 years, sometimes 3 years, rarely even 5 years before anything can go on.";
    expect(safeDrop(big, problems(big), "en")).toBeNull();
    const alone = "It heals in 2 years.";
    expect(safeDrop(alone, problems(alone), "en")).toBeNull();
  });

  it("never drops a referral sentence", () => {
    const text = "Healing takes 3 to 8 months. If it still hurts after 2 years, see your dentist. Eat soft food.";
    expect(safeDrop(text, [{ sentence: "If it still hurts after 2 years, see your dentist.", figures: ["2"] }], "en")).toBeNull();
  });

  it("the gate: fixed by the one rewrite, or the sentence goes, or the card is given up; never an empty text", async () => {
    const text = "İmplant genellikle üç ila sekiz ay kemikle kaynaşır. Bazen iki yılda kaynaşır, sabırlı olmak gerekir. Bu arada yumuşak yiyin ve bölgeyi nazikçe temizleyin.";
    const fixed = "İmplant genellikle üç ila sekiz ay kemikle kaynaşır. Bu arada yumuşak yiyin ve bölgeyi nazikçe temizleyin.";
    const rewrite = vi.fn(async () => fixed);
    expect(await factLockedText("narration", text, tr, "tr", rewrite, gateBudget())).toEqual({ text: fixed, dropCard: false });
    expect(rewrite).toHaveBeenCalledTimes(1);
    // "Bu arada" opens the next sentence: dropping would leave it dangling, so the card is given up and the text kept.
    const stubborn = vi.fn(async () => text);
    expect(await factLockedText("narration", text, tr, "tr", stubborn, gateBudget())).toEqual({ text, dropCard: true });
    const empty = vi.fn(async () => "");
    expect((await factLockedText("narration", text, tr, "tr", empty, gateBudget())).text).toBe(text);
    const failing = vi.fn(async () => {
      throw new Error("500");
    });
    expect((await factLockedText("narration", text, tr, "tr", failing, gateBudget())).text).toBe(text);
    // The budget is per video: spent, the rewrite is not called again.
    const spent = { left: 0 };
    const again = vi.fn(async () => fixed);
    await factLockedText("caption", text, tr, "tr", again, spent);
    expect(again).not.toHaveBeenCalled();
    const clean = vi.fn(async () => "x");
    expect(await factLockedText("narration", fixed, tr, "tr", clean, gateBudget())).toEqual({ text: fixed, dropCard: false });
    expect(clean).not.toHaveBeenCalled();
  });
});
