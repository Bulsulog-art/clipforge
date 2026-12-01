import { describe, it, expect, vi } from "vitest";
import type OpenAI from "openai";

process.env.NEXT_PUBLIC_SUPABASE_URL ||= "http://localhost:54321";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";
const { MemoryGuardStore } = await import("../dentvid/spend-guard.js");
const { claudeChatClient } = await import("../lib/claude-chat.js");
const { selectMoments, selectModel, candidatesToMoments, cleanTitle, rubricScore } = await import("./select-moments.js");
const { buildSentenceSegments } = await import("./score.js");
const { loadFixtures, timeFixture } = await import("./clip-eval.js");

const claudeEnv = { LLM_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "test-not-used" };
const fixture = timeFixture(loadFixtures().find((f) => f.name === "founder-pricing")!);
const base = { transcript: fixture.transcript, niche: "business", maxClips: 3, minSec: 25, maxSec: 70, userId: "u1" };

const cand = (first: number, last: number, extra: Record<string, unknown> = {}) => ({
  first,
  last,
  rubric: { hook: 9, standalone: 8, payoff: 8, ending: 8 },
  title: "The price that almost sank us",
  caption: "We tripled our price overnight.",
  hashtags: ["#Pricing", "saas", "startup"],
  emphasis: ["tripled", "nonexistentword", "two words"],
  why: "x",
  ...extra,
});

function fakeClient(reply: unknown, usage = { prompt_tokens: 3000, completion_tokens: 2000 }) {
  const create = vi.fn(async () => ({ choices: [{ message: { content: typeof reply === "string" ? reply : JSON.stringify(reply) } }], usage }));
  return { client: { chat: { completions: { create } } } as unknown as OpenAI, create };
}

describe("selectModel", () => {
  it("uses Sonnet on Claude, an override if it is a Claude id, the ClipForge default on OpenAI", () => {
    expect(selectModel(claudeEnv)).toBe("claude-sonnet-5-5");
    expect(selectModel({ ...claudeEnv, CLIPFORGE_SELECT_MODEL: "claude-haiku-5-5" })).toBe("claude-haiku-5-5");
    expect(selectModel({ ...claudeEnv, CLIPFORGE_SELECT_MODEL: "gpt-4o" })).toBe("claude-sonnet-5-5");
    expect(selectModel({ LLM_PROVIDER: "openai" })).toBe("gpt-4o-mini");
  });
});

describe("selectMoments with Claude", () => {
  it("turns sentence-index candidates into clips, scored from the rubric, and meters the spend", async () => {
    const { client, create } = fakeClient({ clips: [cand(6, 15), cand(20, 26), cand(29, 33)] });
    const store = new MemoryGuardStore();
    const res = await selectMoments({ ...base, client, env: claudeEnv, store });
    expect(create).toHaveBeenCalledTimes(1);
    const body = (create.mock.calls as unknown[][])[0][0] as { model: string; reasoning_effort: string; messages: { content: string }[] };
    expect(body.model).toBe("claude-sonnet-5-5");
    expect(body.reasoning_effort).toBe("medium");
    expect(body.messages[1].content).toContain("[6] ");
    expect(res.source).toBe("claude");
    expect(res.moments).toHaveLength(3);
    const segs = buildSentenceSegments(fixture.transcript, 70);
    expect(new Set(res.moments.map((m) => Math.round(m.start)))).toEqual(new Set([6, 20, 29].map((i) => Math.round(segs[i].start))));
    for (const m of res.moments) {
      expect(m.hashtags[0]).toBe("pricing");
      // 9*.35 + 8*.25 + 8*.2 + 8*.2 = 8.35, no deductions (clean opening and ending), one decimal.
      expect(rubricScore({ hook: 9, standalone: 8, payoff: 8, ending: 8 })).toBeCloseTo(8.35, 5);
      expect(m.score).toBe(8.4);
      // Only spoken single words survive as emphasis.
      expect(m.keywords!.every((k) => !/\s/.test(k) && k !== "nonexistentword")).toBe(true);
    }
    expect(res.moments[0].keywords).toEqual(["tripled"]);
    expect(res.spentUsd).toBeCloseTo((3000 * 2 + 2000 * 10) / 1e6, 6);
    expect(store.values.get(`cf:spend:usd:user:u1:${new Date().toISOString().slice(0, 10)}`)).toBeGreaterThan(0);
  });

  it("drops out-of-range or reversed indices and invalid candidates", async () => {
    const { client } = fakeClient({ clips: [cand(6, 15), cand(30, 999), cand(12, 8), { first: 1 }, "junk"] });
    const res = await selectMoments({ ...base, client, env: claudeEnv, store: new MemoryGuardStore() });
    expect(res.source).toBe("claude");
    expect(res.moments).toHaveLength(1);
  });

  it("skips filler at the start of a span and penalises a span that opens on warm-up", async () => {
    // Sentences 1-5: "So, um, before we start..." warm-up.
    const { client } = fakeClient({ clips: [cand(1, 6)] });
    const res = await selectMoments({ ...base, client, env: claudeEnv, store: new MemoryGuardStore() });
    const m = res.moments[0];
    const firstWord = fixture.transcript.words.find((w) => w.start >= m.start)!;
    expect(firstWord.word).toBe("before");
  });

  it("de-duplicates overlapping candidates", async () => {
    const { client } = fakeClient({ clips: [cand(6, 15), cand(7, 15, { rubric: { hook: 5, standalone: 5, payoff: 5, ending: 5 } })] });
    const res = await selectMoments({ ...base, client, env: claudeEnv, store: new MemoryGuardStore() });
    expect(res.moments).toHaveLength(1);
  });

  it("falls back to the heuristic on invalid JSON, still billing what was spent", async () => {
    const { client } = fakeClient("not json at all");
    const res = await selectMoments({ ...base, client, env: claudeEnv, store: new MemoryGuardStore() });
    expect(res.source).toBe("heuristic");
    expect(res.fallbackReason).toMatch(/provider error/);
    expect(res.moments.length).toBeGreaterThan(0);
    expect(res.spentUsd).toBeGreaterThan(0);
  });

  it("falls back when the provider throws", async () => {
    const create = vi.fn(async () => {
      throw new Error("529 overloaded");
    });
    const res = await selectMoments({ ...base, client: { chat: { completions: { create } } } as unknown as OpenAI, env: claudeEnv, store: new MemoryGuardStore() });
    expect(res.source).toBe("heuristic");
    expect(res.moments.length).toBeGreaterThan(0);
  });

  it("falls back on a Claude refusal through the real adapter", async () => {
    const api = { messages: { create: vi.fn(async () => ({ id: "m", model: "claude-sonnet-5-5", stop_reason: "refusal", content: [], usage: { input_tokens: 10, output_tokens: 0 } })) } };
    const res = await selectMoments({ ...base, client: claudeChatClient(api as never), env: claudeEnv, store: new MemoryGuardStore() });
    expect(api.messages.create).toHaveBeenCalledTimes(1);
    expect(res.source).toBe("heuristic");
  });

  it("makes no call when the spend guard refuses, and uses the heuristic", async () => {
    const { client, create } = fakeClient({ clips: [] });
    const res = await selectMoments({ ...base, client, env: { ...claudeEnv, CLIPFORGE_PAUSE_LLM: "1" }, store: new MemoryGuardStore() });
    expect(create).not.toHaveBeenCalled();
    expect(res).toMatchObject({ source: "heuristic", fallbackReason: "spend guard: paused" });
    const noStore = await selectMoments({ ...base, client, env: claudeEnv, store: null });
    expect(create).not.toHaveBeenCalled();
    expect(noStore.fallbackReason).toBe("spend guard: store_unavailable");
  });

  it("steps down to Haiku when Sonnet's estimate is over the per-job cap", async () => {
    const { client, create } = fakeClient({ clips: [cand(6, 15)] });
    const res = await selectMoments({ ...base, client, env: { ...claudeEnv, CLIPFORGE_SELECT_JOB_USD: "0.02" }, store: new MemoryGuardStore() });
    expect(((create.mock.calls as unknown[][])[0][0] as { model: string }).model).toBe("claude-haiku-5-5");
    expect(res.model).toBe("claude-haiku-5-5");
  });

  it("returns no clips (not unrelated ones) when a brief matches nothing", async () => {
    const { client } = fakeClient({ clips: [] });
    const res = await selectMoments({ ...base, client, env: claudeEnv, store: new MemoryGuardStore(), userPrompt: "every time I mention cats" });
    expect(res).toMatchObject({ source: "claude", moments: [] });
  });

  it("falls back when there was no brief and the reply had no clips", async () => {
    const { client } = fakeClient({ clips: [] });
    const res = await selectMoments({ ...base, client, env: claudeEnv, store: new MemoryGuardStore() });
    expect(res.source).toBe("heuristic");
  });
});

describe("cleanTitle", () => {
  it("removes emojis and hashtags, caps at seven words, calms shouting", () => {
    expect(cleanTitle("🔥 The SECRET nobody tells you #growth")).toBe("The SECRET nobody tells you");
    expect(cleanTitle("one two three four five six seven eight nine")).toBe("one two three four five six seven eight nine");
    expect(cleanTitle("one two three, four five six seven eight nine ten eleven twelve")).toBe("one two three");
    expect(cleanTitle("one two three four five six seven eight nine ten eleven")).toBeNull();
    expect(cleanTitle("STOP DOING THIS NOW")).toBe("Stop doing this now");
    expect(cleanTitle("🔥")).toBeNull();
  });
});

describe("candidatesToMoments", () => {
  it("falls back to a title from the opening sentence when the model's title is unusable", () => {
    const segs = buildSentenceSegments(fixture.transcript, 70);
    const out = candidatesToMoments([cand(6, 15, { title: "🔥🔥" })], { segments: segs, transcript: fixture.transcript, minSec: 25, maxSec: 70, maxClips: 3 });
    expect(out[0].hook).toBe("Why do most founders undercharge by at…");
  });
});
