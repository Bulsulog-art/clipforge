import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BRUSHING_NARRATION, BRUSHING_PLAN, fakeClaude, US_CLINIC, type FakeAnswer, type Sent } from "./pipeline-fake.js";
import type { Agent } from "./cost-model.js";
import type { Topic } from "./strategist.js";
import type { ClinicProfile } from "./profile.js";
import { scriptCard } from "./facts/index.js";
import { factBrief, factCardFor, factMarket, pickCard, unverifiedFigures, factLockedNarration } from "./fact-wire.js";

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
    expect(sent[2]!.user).toMatch(/"Most adults should come back every 3 weeks\." says "3", which no fact on the card gives/);
    if (pkg.status === "ready") expect(pkg.plan.voiceover?.text).toBe(BRUSHING_NARRATION);
  });

  it("a number still wrong after the fix pass never reaches the final script: its sentence is dropped, no third narrator call", async () => {
    const wrong = `${BRUSHING_NARRATION} Most adults should come back every 3 weeks.`;
    const { pkg, agents, logs } = await run({ DENTVID_FACTS: "1" }, { seam: true, script: { narrator: [{ text: wrong }] } });
    expect(pkg.status).toBe("ready");
    expect(agents.filter((a) => a === "narrator")).toHaveLength(2);
    if (pkg.status !== "ready") return;
    expect(pkg.plan.voiceover?.text).not.toMatch(/3 weeks/);
    expect(pkg.plan.voiceover?.text).toBe(BRUSHING_NARRATION);
    expect(logs.some((l) => l.msg === "facts: sentences dropped for figures off the card")).toBe(true);
  });

  it("a wrong number on screen sends the draft back to the writer before any reviewer is paid", async () => {
    const wrongScreen = { ...BRUSHING_PLAN, scenes: [BRUSHING_PLAN.scenes[0], { kind: "statement", text: "Most adults need a check-up every 3 weeks.", seconds: 4 }, ...BRUSHING_PLAN.scenes.slice(2)] };
    const { pkg, agents, sent } = await run({ DENTVID_FACTS: "1" }, { seam: true, script: { planner: [wrongScreen, BRUSHING_PLAN] } });
    expect(pkg.status).toBe("ready");
    const second = agents.indexOf("planner", 1);
    expect(second).toBeGreaterThan(0);
    expect(agents.slice(0, second).some((a) => a === "compliance" || a === "accuracy")).toBe(false);
    expect(sent[second]!.user).toMatch(/on screen "Most adults need a check-up every 3 weeks\."/);
  });

  it("the call sequence of a ready video is the one the flag-off pipeline makes (no new model calls)", async () => {
    const off = await run({});
    const on = await run({ DENTVID_FACTS: "1" }, { seam: true });
    expect(on.logs.some((l) => l.msg === "facts: card")).toBe(true);
    expect(on.agents).toEqual(off.agents);
    expect(on.sent.map((s) => s.model)).toEqual(off.sent.map((s) => s.model));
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

  it("maps only a language in its home market; outside it there are no facts", () => {
    expect(factMarket({ language: "tr", country: "TR" })).toBe("tr");
    expect(factMarket({ language: "en", country: "GB" })).toBe("en-GB");
    expect(factMarket({ language: "en", country: "US" })).toBe("en-US");
    expect(factMarket({ language: "de", country: "CH" })).toBeNull();
    expect(factMarket({ language: "es", country: "MX" })).toBeNull();
    expect(factMarket({ language: "en", country: "AU" })).toBeNull();
    expect(factMarket({ language: "it", country: "IT" })).toBeNull();
  });

  it("picks the one card a topic is about, and none when two cards fit equally", () => {
    const tr = (t: Partial<Topic>) => factCardFor({ language: "tr", country: "TR" }, { pillar: "myth", hook: "", ...t } as Topic, () => {}, ON)?.id ?? null;
    expect(tr({ title: "İmplanttan sonra diş ne zaman takılır?", question: "İmplanttan sonra üst diş ne zaman takılır?", service: "İmplant" })).toBe("implant-healing");
    const us = (t: Partial<Topic>) => factCardFor({ language: "en", country: "US" }, { pillar: "myth", hook: "", ...t } as Topic, () => {}, ON)?.id ?? null;
    expect(us({ title: "Whitening and sensitivity", question: "Does whitening make teeth sensitive?", service: "Teeth whitening" })).toBe("whitening-sensitivity");
    // Brushing pressure: no card is about it, several mention brushing equally. No card, no facts.
    expect(us({ title: "Brushing too hard", question: "Can I brush too hard?", hook: "Scrubbing hard with your toothbrush?", service: "Check-ups" })).toBeNull();
    // A service with no library family has no card.
    expect(us({ title: "Our new waiting room", question: "What is new?", service: "Facials" })).toBeNull();
    expect(pickCard(CHECKUP, [], "en")).toBeNull();
  });
});

describe("fact wiring: Gate A figures", () => {
  const card = scriptCard("implant-healing", "tr", { includeUnreviewed: true })!;

  it("accepts the card's figures in Turkish words and flags one no fact gives", () => {
    expect(unverifiedFigures("İmplant genellikle üç ila sekiz ay kemikle kaynaşır.", card)).toEqual([]);
    expect(unverifiedFigures("Bu süre bazen iki yıl sürer.", card)).toEqual([{ sentence: "Bu süre bazen iki yıl sürer.", figures: ["iki"] }]);
    expect(unverifiedFigures("Kaynaşma birkaç ay sürer, sonra diş takılır.", card)).toEqual([]);
  });

  it("other languages: number words are found by number-mentions and range-checked by checkNumbers", () => {
    const de = scriptCard("implant-healing", "de", { includeUnreviewed: true })!;
    expect(unverifiedFigures("Das Implantat heilt meist drei bis acht Monate ein.", de, "de")).toEqual([]);
    const off = unverifiedFigures("Manchmal dauert es zwei Jahre.", de, "de");
    expect(off).toHaveLength(1);
    expect(off[0]!.figures).toEqual(["2 years"]);
    // Digits alone would have been read either way; words were not before.
    expect(unverifiedFigures("Manchmal dauert es 2 Jahre.", de, "de")).toHaveLength(1);
    const ja = scriptCard("implant-healing", "ja", { includeUnreviewed: true })!;
    expect(unverifiedFigures("骨とくっつくまで、多くの場合3〜8か月かかります。", ja, "ja")).toEqual([]);
    expect(unverifiedFigures("2年かかることもあります。", ja, "ja")).toHaveLength(1);
  });

  it("a figure passes when any fact of the card gives it (two facts in one sentence)", () => {
    expect(unverifiedFigures("Kaynaşma üç ila sekiz ay sürer, uygun durumda ise diş bir hafta içinde takılabilir.", card)).toEqual([]);
  });

  it("the narration gate: fixed by the one rewrite, or the sentence goes; the rest is kept", async () => {
    const text = "İmplant genellikle üç ila sekiz ay kemikle kaynaşır. Bu süre bazen iki yıl sürer. Bu arada yumuşak yiyin.";
    const fixed = "İmplant genellikle üç ila sekiz ay kemikle kaynaşır. Bu arada yumuşak yiyin.";
    const rewrite = vi.fn(async () => fixed);
    expect(await factLockedNarration(text, card, "tr", rewrite)).toBe(fixed);
    expect(rewrite).toHaveBeenCalledTimes(1);
    const stubborn = vi.fn(async () => text);
    expect(await factLockedNarration(text, card, "tr", stubborn)).toBe(fixed);
    expect(stubborn).toHaveBeenCalledTimes(1);
    const failing = vi.fn(async () => {
      throw new Error("500");
    });
    expect(await factLockedNarration(text, card, "tr", failing)).toBe(fixed);
    const clean = vi.fn(async () => "x");
    expect(await factLockedNarration(fixed, card, "tr", clean)).toBe(fixed);
    expect(clean).not.toHaveBeenCalled();
  });
});
