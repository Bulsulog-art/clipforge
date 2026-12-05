import { afterEach, describe, expect, it, vi } from "vitest";
import { AGENT_TOKENS, BUDGET_CALLS_PER_VIDEO, BUDGET_USD_PER_VIDEO, callCostUsd, videoCost, type Agent, type Call } from "./cost-model.js";
import { BRUSHING, fakeClaude, US_CLINIC } from "./pipeline-fake.js";

/**
 * The cost model (cost-model.ts) over the calls a ready video really makes:
 * produceVideo and the week's strategist run against a fake Claude API, the
 * calls are counted by agent and model, and the token assumptions per agent
 * price them. No network, no key.
 */

async function claudeModules() {
  // The models are read when llm.ts loads: load it fresh with Claude as the provider.
  vi.stubEnv("LLM_PROVIDER", "anthropic");
  vi.resetModules();
  const week = await import("./week.js");
  const strategist = await import("./strategist.js");
  const adapter = await import("../lib/claude-chat.js");
  return { week, strategist, adapter };
}

async function happyPath(): Promise<{ video: Call[]; weekly: Call[] }> {
  const { week, strategist, adapter } = await claudeModules();
  const fake = fakeClaude(adapter.requestText);
  const client = adapter.claudeChatClient(fake.api);
  await strategist.planWeek(client, US_CLINIC, { count: 7 }).catch(() => undefined);
  await strategist.sharpenHooks(client, US_CLINIC, [BRUSHING]);
  const weekly = fake.sent.length;
  const pkg = await week.produceVideo({ client }, US_CLINIC, BRUSHING, new Set(), { openers: [], closings: [] });
  expect(pkg.status).toBe("ready");
  const calls = fake.sent.map((s) => ({ agent: s.agent as Agent, model: s.model }));
  return { weekly: calls.slice(0, weekly), video: calls.slice(weekly) };
}

describe("cost model: one ready video, happy path", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("knows every agent the pipeline calls", async () => {
    const { video, weekly } = await happyPath();
    for (const c of [...video, ...weekly]) expect(Object.keys(AGENT_TOKENS)).toContain(c.agent);
  });

  it("the call sequence of a ready video (a change here moves the cost: update the model deliberately)", async () => {
    const { video, weekly } = await happyPath();
    expect(weekly.map((c) => c.agent)).toEqual(["strategist", "hook-editor"]);
    expect(video.map((c) => c.agent)).toEqual([
      "planner",
      "narrator",
      "compliance",
      "accuracy",
      // The caption: written from the approved script, then both reviews.
      "copywriter",
      "compliance",
      "accuracy",
      // The shoot card: derived from the approved script on the small model, checked by the
      // deterministic net, then read once by the accuracy reviewer (design §1.6, KM-140).
      "shoot-card-from-script",
      "accuracy",
    ]);
    const card = video.findIndex((c) => c.agent === "shoot-card-from-script");
    expect(video.filter((_, i) => i !== card).every((c) => c.model === "claude-sonnet-5-5")).toBe(true);
    expect(video[card].model).toBe("claude-haiku-5-5");
  });

  it(`stays within ${BUDGET_CALLS_PER_VIDEO} calls and $${BUDGET_USD_PER_VIDEO} a video`, async () => {
    const { video, weekly } = await happyPath();
    const cost = videoCost(video, weekly);
    expect(cost.calls).toBeLessThanOrEqual(BUDGET_CALLS_PER_VIDEO);
    expect(cost.usd).toBeLessThanOrEqual(BUDGET_USD_PER_VIDEO);
  });

  it("the drop: ten calls at about $0.148 (the metered $0.146 ceiling) to nine at about $0.127", async () => {
    const { video, weekly } = await happyPath();
    const SONNET = "claude-sonnet-5-5";
    const after = videoCost(video, weekly);
    // Before (PR #321): the card written from the topic, then both Sonnet reviews again.
    const card = video.findIndex((c) => c.agent === "shoot-card-from-script");
    const beforeCalls: Call[] = [
      ...video.slice(0, card),
      { agent: "shoot-card-writer", model: SONNET },
      { agent: "compliance", model: SONNET },
      { agent: "accuracy", model: SONNET },
    ];
    const before = videoCost(beforeCalls, weekly);
    expect(before.calls).toBe(10);
    expect(before.usd).toBeGreaterThan(0.14);
    expect(before.usd).toBeLessThan(0.16);
    expect(after.calls).toBe(9);
    expect(after.usd).toBeGreaterThan(0.12);
    expect(after.usd).toBeLessThan(0.13);
    expect(after.usd).toBeLessThanOrEqual(BUDGET_USD_PER_VIDEO);
    expect(before.usd - after.usd).toBeGreaterThan(0.015);
    // The Haiku price is the eval's table (eval.ts PRICES); at Sonnet's price the card would still fit the budget.
    const atSonnet = videoCost(video.map((c) => (c.agent === "shoot-card-from-script" ? { ...c, model: SONNET } : c)), weekly);
    expect(atSonnet.usd).toBeLessThanOrEqual(BUDGET_USD_PER_VIDEO);
  });
});

describe("cost model: DENTVID_FACTS (elite step 5): no call without a contradiction, at most one with", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("with a fact card for the topic, a ready video makes the same calls on the same models, within budget", async () => {
    const checkup = { ...BRUSHING, title: "How often do I need a check-up?", question: "How often should I see the dentist if nothing hurts?", hook: "Do you really need a check-up twice a year?" };
    const calls = async (facts: boolean) => {
      const { week, strategist, adapter } = await claudeModules();
      if (facts) {
        vi.stubEnv("DENTVID_FACTS", "1");
        (await import("./fact-wire.js")).allowUnreviewedFactCardsForTests(true);
      }
      const fake = fakeClaude(adapter.requestText);
      const client = adapter.claudeChatClient(fake.api);
      await strategist.planWeek(client, US_CLINIC, { count: 7 }).catch(() => undefined);
      await strategist.sharpenHooks(client, US_CLINIC, [checkup]);
      const weekly = fake.sent.length;
      const logs: string[] = [];
      const pkg = await week.produceVideo({ client, log: (m) => void logs.push(m) }, US_CLINIC, checkup, new Set(), { openers: [], closings: [] });
      expect(pkg.status).toBe("ready");
      expect(logs.includes("facts: card")).toBe(facts);
      const all = fake.sent.map((x) => ({ agent: x.agent as Agent, model: x.model }));
      return { weekly: all.slice(0, weekly), video: all.slice(weekly) };
    };
    const off = await calls(false);
    const on = await calls(true);
    expect(on).toEqual(off);
    const cost = videoCost(on.video, on.weekly);
    expect(cost.calls).toBeLessThanOrEqual(BUDGET_CALLS_PER_VIDEO);
    expect(cost.usd).toBeLessThanOrEqual(BUDGET_USD_PER_VIDEO);
  });

  it("worst case, Gate A fires on screen, narration and caption: one extra call in all, still within budget", async () => {
    const checkup = { ...BRUSHING, title: "How often do I need a check-up?", question: "How often should I see the dentist if nothing hurts?", hook: "Do you really need a check-up twice a year?" };
    const plan = (await import("./pipeline-fake.js")).BRUSHING_PLAN;
    const narration = (await import("./pipeline-fake.js")).BRUSHING_NARRATION;
    const wrongScreen = { ...plan, scenes: [plan.scenes[0], { kind: "statement", text: "Most adults need a check-up every 3 weeks.", seconds: 4 }, ...plan.scenes.slice(2)] };
    const calls = async (facts: boolean) => {
      const { week, strategist, adapter } = await claudeModules();
      if (facts) {
        vi.stubEnv("DENTVID_FACTS", "1");
        (await import("./fact-wire.js")).allowUnreviewedFactCardsForTests(true);
      }
      const fake = fakeClaude(
        adapter.requestText,
        facts
          ? {
              planner: [wrongScreen, plan],
              narrator: [{ text: `${narration} Most adults should come back every 3 weeks.` }],
              copywriter: [{ caption: "Soft bristles and small circles clean well without wearing the gums, so go gentle every time you brush, morning and night, and angle the brush toward the gumline. Come back every 3 weeks.", hashtags: ["dentist", "austin", "checkup"] }],
            }
          : {},
      );
      const client = adapter.claudeChatClient(fake.api);
      await strategist.planWeek(client, US_CLINIC, { count: 7 }).catch(() => undefined);
      await strategist.sharpenHooks(client, US_CLINIC, [checkup]);
      const weekly = fake.sent.length;
      const pkg = await week.produceVideo({ client }, US_CLINIC, checkup, new Set(), { openers: [], closings: [] });
      expect(pkg.status).toBe("ready");
      const all = fake.sent.map((x) => ({ agent: x.agent as Agent, model: x.model }));
      return { weekly: all.slice(0, weekly), video: all.slice(weekly) };
    };
    const off = await calls(false);
    const on = await calls(true);
    // Not the happy path, so not held to its 9-call budget (a reviewer's send-back costs more too):
    // one call over the flag-off video, the planner's re-plan, and nothing else.
    expect(on.video.length).toBe(off.video.length + 1);
    expect(on.video.filter((c) => c.agent === "planner")).toHaveLength(2);
    const cost = videoCost(on.video, on.weekly);
    const base = videoCost(off.video, off.weekly);
    console.log("[cost] Gate A worst case", { calls: [base.calls, cost.calls], usd: [base.usd, cost.usd] });
    expect(cost.calls).toBe(base.calls + 1);
    expect(cost.usd - base.usd).toBeGreaterThan(0);
    expect(cost.usd - base.usd).toBeLessThan(0.05);
  });
});

describe("cost model arithmetic", () => {
  it("prices cached input at half, fresh input and output at the list price", () => {
    // Haiku 5.5: $0.10 in, $0.50 out per 1M.
    const t = AGENT_TOKENS["shoot-card-from-script"];
    expect(callCostUsd("shoot-card-from-script", "claude-haiku-5-5")).toBeCloseTo(((t.cached * 0.5 + t.fresh) * 0.1 + t.out * 0.5) / 1e6, 10);
  });
  it("shares the weekly calls over the week's videos", () => {
    const one = videoCost([], [{ agent: "strategist", model: "claude-sonnet-5-5" }]);
    expect(one.calls).toBe(0);
    expect(one.usd).toBeCloseTo(callCostUsd("strategist", "claude-sonnet-5-5") / 5, 4);
  });
  it("refuses a model with no price (a budget that cannot be computed is not a pass)", () => {
    expect(() => callCostUsd("planner", "no-such-model")).toThrow(/no price/);
  });
});
