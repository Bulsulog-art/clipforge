/**
 * The text cost of one DentVideo video, modelled from the calls the pipeline
 * makes (counted with a fake Claude API in cost-model.test.ts) and a token
 * assumption per agent. Free and deterministic: it runs in CI without keys.
 *
 * The assumptions are estimates, not measurements. They are set so that the
 * pipeline as it was on 2026-12-04 (ten calls a video, plus a fifth of the
 * weekly strategist and hook editor) models at about $0.148 a video, next to
 * the metered $0.146 ceiling from the 2026-12-01 run (docs/AUTONOMOUS_PLAN.md,
 * "Cost per video"). The paid eval E1 replaces them with metered figures per
 * agent; until then a change to the call graph moves this number, and the
 * test pins the budget.
 *
 * Prices are the eval's (eval.ts PRICES, USD per 1M tokens). Cached input is
 * counted at half the input price: a 1-hour cache write costs 2x and the next
 * four videos of the week read it at 0.1x, (2 + 4 x 0.1) / 5 = 0.48.
 */
import { PRICES } from "./eval.js";

export const BUDGET_USD_PER_VIDEO = 0.14;
export const BUDGET_CALLS_PER_VIDEO = 9;
/** Videos a week shares the strategist and the hook editor over (a Starter week). */
export const VIDEOS_PER_WEEK = 5;
export const CACHED_INPUT_FACTOR = 0.5;

export type Agent =
  | "planner"
  | "narrator"
  | "compliance"
  | "accuracy"
  | "copywriter"
  | "shoot-card-writer"
  | "shoot-card-from-script"
  | "strategist"
  | "hook-editor";

/** Which agent a request is, by the first words of its system prompt. */
export const AGENT_PREFIXES: [string, Agent][] = [
  ["You write scene plans", "planner"],
  ["You are the dentist at", "narrator"],
  ["You review", "compliance"],
  ["You are a careful general dentist", "accuracy"],
  ["You write the Instagram", "copywriter"],
  ["You write a filming card", "shoot-card-writer"],
  ["You turn an approved video script into a filming card", "shoot-card-from-script"],
  ["You plan short", "strategist"],
  ["You are the editor who writes the first line", "hook-editor"],
];

export function agentOf(system: string): Agent | undefined {
  return AGENT_PREFIXES.find(([p]) => system.startsWith(p))?.[1];
}

/**
 * Tokens per call. `cached`: input read from the prompt cache (system prompt,
 * the clinic's brief); `fresh`: the rest of the input; `out`: the answer plus
 * thinking (about 0.5k at effort medium, 0.6-0.8k at high on these prompts).
 */
export const AGENT_TOKENS: Record<Agent, { cached: number; fresh: number; out: number }> = {
  // 2026-12-10 (script guidance): sized for a guided language (voice-guide.ts GUIDED_LANGUAGES:
  // tr, pl), the dearer case; every other language sends the 2026-12-09 prompts and costs less.
  // +600 cached on the planner (two references in the clinic's cached brief, the priorities line)
  // and +850 on the narrator (the voice guide, the rhythm craft, two references with their hooks),
  // measured on the rendered Turkish and Polish prompts (about +2,700-2,800 characters on the
  // narrator); +350 fresh on the hook editor (the hook craft and the market's rule), once a week.
  planner: { cached: 5100, fresh: 1500, out: 1700 },
  narrator: { cached: 3350, fresh: 900, out: 1150 },
  compliance: { cached: 1500, fresh: 900, out: 1000 },
  accuracy: { cached: 1800, fresh: 900, out: 1000 },
  copywriter: { cached: 800, fresh: 900, out: 700 },
  "shoot-card-writer": { cached: 500, fresh: 300, out: 700 },
  "shoot-card-from-script": { cached: 600, fresh: 900, out: 800 },
  strategist: { cached: 0, fresh: 3000, out: 2500 },
  "hook-editor": { cached: 0, fresh: 1850, out: 1200 },
};

export const WEEKLY_AGENTS: ReadonlySet<Agent> = new Set(["strategist", "hook-editor"]);

export function callCostUsd(agent: Agent, model: string): number {
  const price = PRICES[model];
  if (!price) throw new Error(`no price for ${model}`);
  const t = AGENT_TOKENS[agent];
  return ((t.cached * CACHED_INPUT_FACTOR + t.fresh) * price[0] + t.out * price[1]) / 1e6;
}

export type Call = { agent: Agent; model: string };

export type VideoCost = { calls: number; usd: number; perAgent: Partial<Record<Agent, { calls: number; usd: number }>> };

/** One video's calls plus its share of the week's calls. */
export function videoCost(videoCalls: Call[], weekCalls: Call[] = [], videosPerWeek = VIDEOS_PER_WEEK): VideoCost {
  const perAgent: VideoCost["perAgent"] = {};
  let usd = 0;
  const add = (c: Call, share: number) => {
    const cost = callCostUsd(c.agent, c.model) * share;
    const a = (perAgent[c.agent] ??= { calls: 0, usd: 0 });
    a.calls += share;
    a.usd += cost;
    usd += cost;
  };
  for (const c of videoCalls) add(c, 1);
  for (const c of weekCalls) add(c, 1 / videosPerWeek);
  return { calls: videoCalls.length, usd: Math.round(usd * 10000) / 10000, perAgent };
}
