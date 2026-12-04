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
      // The shoot card: a writer and both reviews again (design §1.6).
      "shoot-card-writer",
      "compliance",
      "accuracy",
    ]);
    expect(new Set(video.map((c) => c.model))).toEqual(new Set(["claude-sonnet-5-5"]));
  });

  it("models at about the metered $0.146 ceiling (the calibration point)", async () => {
    const { video, weekly } = await happyPath();
    const cost = videoCost(video, weekly);
    expect(cost.usd).toBeGreaterThan(0.13);
    expect(cost.usd).toBeLessThan(0.16);
    // Post-approval reviews: the caption's and the shoot card's, six Sonnet calls.
    const after = video.slice(4);
    expect(after).toHaveLength(6);
    const share = after.reduce((a, c) => a + callCostUsd(c.agent, c.model), 0) / cost.usd;
    expect(share).toBeGreaterThan(0.4);
  });

  it.fails(`stays within ${BUDGET_CALLS_PER_VIDEO} calls and $${BUDGET_USD_PER_VIDEO} a video (not yet: ten calls, about $0.148)`, async () => {
    const { video, weekly } = await happyPath();
    const cost = videoCost(video, weekly);
    expect(cost.calls).toBeLessThanOrEqual(BUDGET_CALLS_PER_VIDEO);
    expect(cost.usd).toBeLessThanOrEqual(BUDGET_USD_PER_VIDEO);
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
