import { afterEach, describe, expect, it, vi } from "vitest";
import type { ClinicProfile } from "./profile.js";
import type { Topic } from "./strategist.js";
import { BRUSHING, fakeClaude, US_CLINIC, type Sent } from "./pipeline-fake.js";
import { GOLDEN_LANGUAGES, loadGolden, quotableSentences, type GoldenSet, type GoldenTopic } from "./golden.js";
import { choppyNarration } from "./script-logic.js";
import { pacingFor } from "./pacing.js";
import { SPOKEN_CUES } from "./narrate.js";

/**
 * Prompt hygiene (design §4.2), free and deterministic:
 *  - cacheable system prompts are byte-stable, so the prompt cache can hit;
 *  - every prompt stays inside a size budget;
 *  - no sentence of a golden reference appears in any prompt (KM-132: a
 *    sentence in a prompt comes back verbatim in an unrelated video, and a
 *    held-out reference that leaks into the prompt measures copying);
 *  - no two rules contradict each other (the narrator's sentence-length cap
 *    and the pacing range).
 */

async function claude() {
  vi.stubEnv("LLM_PROVIDER", "anthropic");
  vi.resetModules();
  const week = await import("./week.js");
  const adapter = await import("../lib/claude-chat.js");
  return { week, adapter };
}

async function prompts(profile: ClinicProfile, topic: Topic): Promise<Sent[]> {
  const { week, adapter } = await claude();
  const fake = fakeClaude(adapter.requestText);
  await week.produceVideo({ client: adapter.claudeChatClient(fake.api) }, profile, topic, new Set(), { openers: [], closings: [] }).catch(() => undefined);
  return fake.sent;
}

const firstByAgent = (sent: Sent[]) => {
  const out: Record<string, string> = {};
  for (const s of sent) out[s.agent] ??= s.system;
  return out;
};

const clinicFor = (set: GoldenSet, name = "Demo Clinic", city = "Demo City"): ClinicProfile => ({
  name,
  city,
  country: set.country,
  language: set.language,
  services: set.topics.map((t) => t.service),
  tone: "warm",
  address: set.address,
});

const topicOf = (t: GoldenTopic): Topic => ({ title: t.title, pillar: "education", question: t.question, hook: t.reference.scenes.find((s) => s.kind === "hook")?.text ?? t.title, service: t.service });

/** Design §3.3: the longest sentence a narration may have (a ceiling, not a target). Pinned here so pacing.ts cannot drift from the design silently. */
const LONGEST_SENTENCE: Record<string, number> = { tr: 18, de: 18, pl: 18, en: 22, es: 22, fr: 22, it: 22, pt: 22, ar: 22 };

describe("prompt hygiene: cacheable system prompts are byte-stable", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("the same video twice: every agent's system prompt is identical (no dates, no random order)", async () => {
    const a = firstByAgent(await prompts(US_CLINIC, BRUSHING));
    const b = firstByAgent(await prompts(US_CLINIC, BRUSHING));
    expect(Object.keys(a).length).toBeGreaterThanOrEqual(6);
    for (const agent of Object.keys(a)) expect(b[agent], agent).toBe(a[agent]);
  });

  it("another topic of the same clinic: every system prompt is identical (the cache spans the week)", async () => {
    const a = firstByAgent(await prompts(US_CLINIC, BRUSHING));
    const b = firstByAgent(await prompts(US_CLINIC, { title: "Whitening and enamel", pillar: "myth", question: "Does whitening hurt enamel?", hook: "Whitening ruins enamel?", service: "Teeth whitening" }));
    for (const agent of Object.keys(a)) expect(b[agent], agent).toBe(a[agent]);
  });

  it("another clinic in the same market: the reviewers', planner's and writers' system prompts are identical", async () => {
    const a = firstByAgent(await prompts(US_CLINIC, BRUSHING));
    const b = firstByAgent(await prompts({ ...US_CLINIC, name: "Bay Smiles", city: "Dallas", handle: "baysmiles" }, BRUSHING));
    for (const agent of ["planner", "compliance", "accuracy", "copywriter"]) expect(b[agent], agent).toBe(a[agent]);
  });

  it("another clinic in the same market: the narrator's system prompt is identical too (the clinic is named in the brief)", async () => {
    const a = firstByAgent(await prompts(US_CLINIC, BRUSHING));
    const b = firstByAgent(await prompts({ ...US_CLINIC, name: "Bay Smiles", city: "Dallas", handle: "baysmiles" }, BRUSHING));
    expect(b.narrator).toBe(a.narrator);
    expect(b.narrator).not.toContain("Bay Smiles");
  });
});

describe("prompt hygiene: size budget (characters)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  // The 2026-12-04 sizes plus about 15%: a prompt that grows past this is a
  // rule pile growing (design §1.3), and should be a deliberate change.
  // The narrator carries the language's spoken-style cue: Turkish's is the longest.
  const SYSTEM_BUDGET: Record<string, number> = { planner: 3000, compliance: 3700, accuracy: 5200, copywriter: 4000, "shoot-card-from-script": 3300 };
  const NARRATOR_BUDGET: Record<string, number> = { tr: 10_600, de: 8_200, en: 6_800 };
  const BRIEF_BUDGET = 22_000;

  it.each(GOLDEN_LANGUAGES)("%s: every system prompt and the planner's brief are within budget", async (language) => {
    const set = loadGolden(language);
    for (const t of set.topics.slice(0, 2)) {
      const sent = await prompts(clinicFor(set), topicOf(t));
      for (const s of sent) {
        if (s.agent === "narrator") expect(s.system.length, "narrator system").toBeLessThanOrEqual(NARRATOR_BUDGET[language]);
        else if (SYSTEM_BUDGET[s.agent]) expect(s.system.length, `${s.agent} system`).toBeLessThanOrEqual(SYSTEM_BUDGET[s.agent]);
        if (s.agent === "planner") expect(s.user.length, "planner brief").toBeLessThanOrEqual(BRIEF_BUDGET);
      }
    }
  });

  // DENTVID_FACTS: the strategist's fact brief is capped (fact-wire.ts STRATEGIST_FACTS_MAX); the
  // whole weekly request stays inside this, for a clinic offering every service the library covers.
  const STRATEGIST_FACTS_BUDGET = 22_000;
  it.each([
    ["tr", "TR"],
    ["en", "US"],
    ["de", "DE"],
  ] as const)("%s: the strategist's request with fact cards on is within budget", async (language, country) => {
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.stubEnv("DENTVID_FACTS", "1");
    vi.resetModules();
    const strategist = await import("./strategist.js");
    const wire = await import("./fact-wire.js");
    const adapter = await import("../lib/claude-chat.js");
    wire.allowUnreviewedFactCardsForTests(true);
    const fake = fakeClaude(adapter.requestText);
    const services = ["Implants", "Check-ups", "Teeth whitening", "Root canal", "Orthodontics", "Gum treatment", "Extractions", "Children", "Crowns", "Emergency", "Hygienist cleaning", "Veneers"];
    await strategist.planWeek(adapter.claudeChatClient(fake.api), { ...US_CLINIC, language, country, services }, { count: 5 }).catch(() => undefined);
    const sent = fake.sent.find((s) => s.agent === "strategist")!;
    expect(sent.user).toMatch(/Fact cards for this clinic's services/);
    expect(sent.user.length).toBeLessThanOrEqual(STRATEGIST_FACTS_BUDGET);
    wire.allowUnreviewedFactCardsForTests(false);
  });
});

describe("prompt hygiene: the golden references are held out", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  const norm = (s: string) => s.toLocaleLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim();

  it.each(GOLDEN_LANGUAGES)("%s: no sentence of a reference appears in any prompt of any golden topic", async (language) => {
    const set = loadGolden(language);
    const corpus: string[] = [];
    for (const t of set.topics) for (const s of await prompts(clinicFor(set), topicOf(t))) corpus.push(norm(s.system), norm(s.user));
    const all = corpus.join("\n");
    const leaked = set.topics.flatMap((t) => quotableSentences(t.reference.narration).filter((s) => all.includes(norm(s))).map((s) => `${t.id}: ${s}`));
    expect(leaked).toEqual([]);
  });

  it("the check sees a leak (a reference sentence planted in the prompt)", () => {
    const set = loadGolden("tr");
    const s = quotableSentences(set.topics[0].reference.narration)[1];
    const prompt = norm(`Some rules.\n${s}\nMore rules.`);
    expect(prompt.includes(norm(s))).toBe(true);
  });
});

describe("prompt hygiene: no contradictory rules", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each(["tr", "de", "en"])("%s: the narrator's sentence-length rule is the pacing table's, and the design's ceiling", async (language) => {
    const set = loadGolden(language as "tr" | "de" | "en");
    const narrator = (await prompts(clinicFor(set), topicOf(set.topics[0]))).find((s) => s.agent === "narrator")!.system;
    const p = pacingFor(language);
    expect(p.longest).toBe(LONGEST_SENTENCE[language]);
    // Once: one rule, one number (KM-138: "none longer than about 14" beside "8-14" was two).
    const caps = [...narrator.matchAll(/none longer than (?:about )?(\d+) words/g)].map((m) => Number(m[1]));
    expect(caps).toEqual([p.longest]);
    expect(narrator).toContain(`about ${p.mean[0]} to ${p.mean[1]} words`);
  });

  it("tr: the spoken-style cue's sentence band agrees with the narrator rule", () => {
    const band = /cümlelerin çoğu (\d+)-(\d+) kelime/.exec(SPOKEN_CUES.tr);
    expect(band?.slice(1).map(Number)).toEqual(pacingFor("tr").mean);
  });

  it.each(["en", "de", "pl", "es"])("%s: a choppy narration is caught as in Turkish (KM-137)", (language) => {
    const choppy: Record<string, string> = {
      de: "Bluten ist häufig. Es kommt von Belägen. Putzen Sie weiter. Sanft am Rand. Auch dazwischen. Das hilft meist.",
      en: "Bleeding is common. It comes from plaque. Keep brushing. Go gently. Floss daily. It usually helps.",
      pl: "Krwawienie jest częste. To przez płytkę. Myj dalej. Delikatnie. Nitkuj codziennie. To zwykle pomaga.",
      es: "Sangrar es común. Viene de la placa. Sigue cepillando. Con suavidad. Usa hilo dental. Suele ayudar.",
    };
    expect(choppyNarration(choppy[language], language)).toBeDefined();
  });

  it.each(GOLDEN_LANGUAGES)("%s: no golden reference is choppy", (language) => {
    for (const t of loadGolden(language).topics) expect(choppyNarration(t.reference.narration, language), t.id).toBeUndefined();
  });
});
