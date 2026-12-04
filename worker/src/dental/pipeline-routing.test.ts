import { afterEach, describe, expect, it, vi } from "vitest";
import { BRUSHING, BRUSHING_PLAN, fakeClaude, REFUSAL, US_CLINIC } from "./pipeline-fake.js";
import type { FakeAnswer } from "./pipeline-fake.js";
import type { Agent } from "./cost-model.js";

/**
 * Routing and failure paths of one video through the real Claude adapter and
 * a scripted fake API (design §4.3). Worker spend is a risky path: each
 * branch is pinned by the exact calls it makes, so a draft that was going
 * back anyway never pays for a reviewer, and a failure costs the calls it
 * must and no more.
 */

type Script = Partial<Record<Agent, FakeAnswer[] | ((user: string, n: number) => FakeAnswer)>>;

async function run(script: Script = {}) {
  vi.stubEnv("LLM_PROVIDER", "anthropic");
  vi.resetModules();
  const week = await import("./week.js");
  const adapter = await import("../lib/claude-chat.js");
  const fake = fakeClaude(adapter.requestText, script);
  const result = await week
    .produceVideo({ client: adapter.claudeChatClient(fake.api) }, US_CLINIC, BRUSHING, new Set(), { openers: [], closings: [] })
    .then((pkg) => ({ pkg, error: undefined as Error | undefined }))
    .catch((error: Error) => ({ pkg: undefined, error }));
  return { ...result, agents: fake.agents(), sent: fake.sent };
}

const REVIEWERS = new Set(["compliance", "accuracy"]);

describe("routing", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("a draft that fails the free checks goes back to the writer before any reviewer is paid", async () => {
    // A "Topic: description" hook is a blocking hook problem (scriptProblems).
    const labelled = { ...BRUSHING_PLAN, scenes: [{ kind: "hook", text: "Brushing: a guide to pressure", seconds: 3 }, ...BRUSHING_PLAN.scenes.slice(1)] };
    const { pkg, agents, sent } = await run({ planner: [labelled, BRUSHING_PLAN] });
    expect(pkg?.status).toBe("ready");
    const second = agents.indexOf("planner", 1);
    expect(second).toBeGreaterThan(0);
    expect(agents.slice(0, second).some((a) => REVIEWERS.has(a))).toBe(false);
    // The rewrite is told what was wrong.
    expect(sent[second].user).toMatch(/"Topic: description" label/);
  });

  it("compliance asks for a revision: the writer edits the draft, then both reviews run again", async () => {
    const { pkg, agents } = await run({ compliance: [{ verdict: "revise", issues: [{ quote: "kinder", problem: "vague", fix: "say gentler" }] }, { verdict: "pass", issues: [] }] });
    expect(pkg?.status).toBe("ready");
    expect(agents.slice(0, 7)).toEqual(["planner", "narrator", "compliance", "planner", "narrator", "compliance", "accuracy"]);
  });

  it("the clinical reviewer blocks: the video is rejected and nothing after the script is paid for", async () => {
    const { pkg, agents } = await run({ accuracy: [{ verdict: "block", issues: [{ quote: "x", problem: "unsafe", fix: "drop the topic" }] }] });
    expect(pkg?.status).toBe("rejected");
    expect(agents).toEqual(["planner", "narrator", "compliance", "accuracy"]);
  });

  it("three failed rounds reject the topic (no fourth draft)", async () => {
    const revise = { verdict: "revise", issues: [{ quote: "x", problem: "y", fix: "z" }] };
    const { pkg, agents } = await run({ compliance: [revise] });
    expect(pkg?.status).toBe("rejected");
    expect(agents.filter((a) => a === "planner")).toHaveLength(3);
    expect(agents).not.toContain("accuracy");
  });
});

describe("failure paths", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("the planner's API fails: one fresh attempt, then the error goes up (produceWeek retries the video); no reviewer paid", async () => {
    const { error, agents } = await run({ planner: [new Error("529 overloaded")] });
    expect(error?.message).toMatch(/overloaded/);
    expect(agents).toEqual(["planner", "planner"]);
  });

  it("the planner refuses: the refusal goes up like any API failure, no reviewer paid", async () => {
    const { error, agents } = await run({ planner: [REFUSAL] });
    expect(error?.name).toBe("ClaudeStopError");
    expect(agents.every((a) => a === "planner")).toBe(true);
  });

  it("the narrator fails: the planner's own narration is kept and the video still ships", async () => {
    const { pkg, agents } = await run({ narrator: [new Error("500")] });
    expect(pkg?.status).toBe("ready");
    expect(agents.slice(0, 4)).toEqual(["planner", "narrator", "compliance", "accuracy"]);
    if (pkg?.status === "ready") expect(pkg.plan.voiceover?.text).toBe(BRUSHING_PLAN.voiceover.text);
  });

  it("a reviewer's API fails: the error goes up, nothing after it is paid", async () => {
    const { error, agents } = await run({ compliance: [new Error("500")] });
    expect(error).toBeDefined();
    expect(agents).toEqual(["planner", "narrator", "compliance"]);
  });

  it("the caption writer refuses: the video fails as a technical error (tried again by produceWeek)", async () => {
    const { error, agents } = await run({ copywriter: [REFUSAL] });
    expect(error?.name).toBe("ClaudeStopError");
    expect(agents.at(-1)).toBe("copywriter");
  });

  it("the shoot card fails: the video is still delivered, without a card, after one card call", async () => {
    const { pkg, agents } = await run({ "shoot-card-from-script": [new Error("500")] });
    expect(pkg?.status).toBe("ready");
    if (pkg?.status === "ready") expect(pkg.shootCard).toBeUndefined();
    expect(agents.filter((a) => a === "shoot-card-from-script")).toHaveLength(1);
  });
});

describe("routing: the shoot card is derived from the approved script (KM-140)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  const CARD = {
    opening: "Scrubbing hard with your toothbrush?",
    points: ["Gentle circles with soft bristles clean the surface and are kinder to your gums.", "Tilt the brush toward the gumline and keep the circles small."],
    closing: "Ask us about a softer brush at your next cleaning.",
    avoid: ["promises"],
    setup: ["Film vertically at eye level"],
    minutes: 2,
  };
  const withNumber = { ...CARD, points: [...CARD.points, "Brush for 4 minutes every time."] };
  const withDrug = { ...CARD, points: [...CARD.points, "If it is sore, take ibuprofen."] };

  it("a clean card: one Haiku call after the caption, then one accuracy review of the card", async () => {
    const { pkg, agents, sent } = await run();
    expect(pkg?.status === "ready" && pkg.shootCard?.opening).toBe(CARD.opening);
    expect(agents.slice(agents.indexOf("copywriter"))).toEqual(["copywriter", "compliance", "accuracy", "shoot-card-from-script", "accuracy"]);
    // The reviewer reads the card itself.
    expect(sent.at(-1)!.user).toContain(CARD.points[1]);
    const card = sent.find((s) => s.agent === "shoot-card-from-script")!;
    expect(card.model).toBe("claude-haiku-5-5");
    // It is given the approved script, not just the topic.
    expect(card.user).toContain("The approved script");
    expect(card.user).toContain("Gentle circles with soft bristles");
    expect(card.system).not.toContain(US_CLINIC.name);
  });

  it.each([
    ["a number the script does not have", withNumber, /4 is not in the approved script/],
    ["a medication the script does not name", withDrug, /"ibuprofen" \(a medicine\) is not in the approved script/],
  ])("%s: sent back once with the finding, and the fixed card is kept", async (_what, bad, finding) => {
    const { pkg, agents, sent } = await run({ "shoot-card-from-script": [bad, CARD] });
    expect(pkg?.status === "ready" && pkg.shootCard?.points).toEqual(CARD.points);
    expect(agents.filter((a) => a === "shoot-card-from-script")).toHaveLength(2);
    expect(sent.filter((s) => s.agent === "shoot-card-from-script")[1].user).toMatch(finding);
    // The net sent the first card back for free; only the fixed card goes to the reviewer.
    expect(agents.slice(-3)).toEqual(["shoot-card-from-script", "shoot-card-from-script", "accuracy"]);
  });

  const REVISE = { verdict: "revise", issues: [{ quote: "kinder to your gums", problem: "overstates", fix: "say gentler" }] };
  const BLOCK = { verdict: "block", issues: [{ quote: "x", problem: "unsafe", fix: "drop" }] };
  const PASS = { verdict: "pass", issues: [] };
  // Accuracy calls in order: the script (0), the caption (1), the card (2), the card again (3).
  const cardAccuracy = (...card: object[]) => (_u: string, n: number) => (n < 2 ? PASS : card[Math.min(n - 2, card.length - 1)]) as never;

  it("the card reviewer asks for a revision: its fix goes into the one retry, the revised card is kept", async () => {
    const { pkg, agents, sent } = await run({ accuracy: cardAccuracy(REVISE, PASS) });
    expect(pkg?.status === "ready" && pkg.shootCard?.opening).toBe(CARD.opening);
    expect(agents.slice(agents.indexOf("copywriter"))).toEqual(["copywriter", "compliance", "accuracy", "shoot-card-from-script", "accuracy", "shoot-card-from-script", "accuracy"]);
    expect(sent.filter((s) => s.agent === "shoot-card-from-script")[1].user).toContain('"kinder to your gums": overstates → say gentler');
  });

  it("the card reviewer still revises after the retry, or blocks: the card is left out, the video is delivered", async () => {
    for (const verdicts of [[REVISE, REVISE], [BLOCK]]) {
      const { pkg, agents } = await run({ accuracy: cardAccuracy(...verdicts) });
      expect(pkg?.status).toBe("ready");
      if (pkg?.status === "ready") expect(pkg.shootCard).toBeUndefined();
      expect(agents.filter((a) => a === "shoot-card-from-script")).toHaveLength(verdicts.length === 1 ? 1 : 2);
    }
  });

  it("the card reviewer refuses: the card is left out, the video is delivered", async () => {
    const { pkg } = await run({ accuracy: (_u, n) => (n < 2 ? PASS : REFUSAL) as never });
    expect(pkg?.status).toBe("ready");
    if (pkg?.status === "ready") expect(pkg.shootCard).toBeUndefined();
  });

  it("still wrong after the retry: the card is left out, the video is delivered, no third call", async () => {
    const { pkg, agents } = await run({ "shoot-card-from-script": [withNumber, withDrug, CARD] });
    expect(pkg?.status).toBe("ready");
    if (pkg?.status === "ready") expect(pkg.shootCard).toBeUndefined();
    expect(agents.filter((a) => a === "shoot-card-from-script")).toHaveLength(2);
  });

  it("the card refuses: the video is still delivered without a card", async () => {
    const { pkg } = await run({ "shoot-card-from-script": [REFUSAL] });
    expect(pkg?.status).toBe("ready");
    if (pkg?.status === "ready") expect(pkg.shootCard).toBeUndefined();
  });
});
