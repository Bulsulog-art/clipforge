import { describe, it, expect, vi } from "vitest";
import type OpenAI from "openai";

process.env.NEXT_PUBLIC_SUPABASE_URL ||= "http://localhost:54321";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";
const { MemoryGuardStore } = await import("../dentvid/spend-guard.js");
const { heuristicMoments } = await import("./moment-rules.js");
const { buildSentenceSegments } = await import("./score.js");
const { selectMoments } = await import("./select-moments.js");
const { loadFixtures, naiveWindows, scoreFixture, summarize, timeFixture } = await import("./clip-eval.js");

const fixtures = loadFixtures().map(timeFixture);
const heuristic = (tf: (typeof fixtures)[number]) =>
  heuristicMoments({ segments: buildSentenceSegments(tf.transcript, 70), words: tf.transcript.words, niche: tf.fixture.niche, maxClips: tf.fixture.gold.length, minSec: 25, maxSec: 70 });

describe("clip-eval fixtures", () => {
  it("loads every fixture with gold spans inside the clip length limits", () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(3);
    for (const tf of fixtures) {
      for (const g of tf.fixture.gold) {
        const d = tf.spans[g.last].end - tf.spans[g.first].start;
        expect(d, `${tf.fixture.name} ${g.first}-${g.last}`).toBeGreaterThanOrEqual(25);
        expect(d).toBeLessThanOrEqual(70);
      }
    }
  });

  it("segments every fixture into its sentences (so indices in the prompt are the labelled ones)", () => {
    for (const tf of fixtures) expect(buildSentenceSegments(tf.transcript, 70)).toHaveLength(tf.fixture.sentences.length);
  });

  it("scores the gold spans themselves at 100 and a dumb fixed-window cutter far lower", () => {
    for (const tf of fixtures) {
      const gold = tf.fixture.gold.map((g) => ({ start: tf.spans[g.first].start, end: tf.spans[g.last].end }));
      expect(scoreFixture(tf, gold).score).toBe(100);
    }
    const naive = summarize(fixtures.map((tf) => scoreFixture(tf, naiveWindows(tf.transcript, tf.fixture.gold.length))));
    expect(naive.score).toBeLessThan(60);
  });

  it("holds the deterministic fallback to its measured baseline (regression gate)", () => {
    const s = summarize(fixtures.map((tf) => scoreFixture(tf, heuristic(tf))));
    expect(s.hookRate).toBe(1);
    expect(s.endRate).toBe(1);
    expect(s.dupes).toBe(0);
    // Measured 83.3 on 2026-12-01 (docs/CLIP_QUALITY.md); naive fixed windows score 46.
    expect(s.score).toBeGreaterThanOrEqual(80);
  });

  it("the Claude path keeps a good reply perfect and repairs a sloppy one (mocked replies, no network)", async () => {
    const store = new MemoryGuardStore();
    const env = { LLM_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "test-not-used" };
    const run = async (tf: (typeof fixtures)[number], clips: unknown[]) => {
      const create = vi.fn(async () => ({ choices: [{ message: { content: JSON.stringify({ clips }) } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }));
      const res = await selectMoments({ transcript: tf.transcript, niche: tf.fixture.niche, maxClips: tf.fixture.gold.length, minSec: 25, maxSec: 70, userId: "eval", env, store, client: { chat: { completions: { create } } } as unknown as OpenAI });
      expect(res.source).toBe("claude");
      return scoreFixture(tf, res.moments);
    };
    const r = { hook: 8, standalone: 8, payoff: 8, ending: 8 };
    for (const tf of fixtures) {
      const good = tf.fixture.gold.map((g) => ({ first: g.first, last: g.last, rubric: r, title: "A good title here", caption: "c c", hashtags: [], emphasis: [] }));
      expect((await run(tf, good)).score, tf.fixture.name).toBe(100);
      // One sentence early (often warm-up) and one late: the rules skip filler and the clip still matches its label.
      const sloppy = tf.fixture.gold.map((g) => ({ ...good[0], first: Math.max(0, g.first - 1), last: Math.min(tf.fixture.sentences.length - 1, g.last + 1) }));
      const s = await run(tf, sloppy);
      expect(s.endRate, tf.fixture.name).toBe(1);
      expect(s.recall, tf.fixture.name).toBeGreaterThanOrEqual(2 / 3);
    }
  });
});
