import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Security round 2026-12-03, re-review: the reviewer's PoC as a regression test. The real
 * runDerivative and the real steps/translate.ts run; only the database and the model client are
 * fakes, so nothing is spent. Before the fix a crafted job row (200,000-character niche, 60,000
 * words) produced a 680,044-character model call and a rewritten target_language a 50,180-character
 * system prompt, each refunded afterwards. Now neither reaches the model.
 */
const rpc = vi.fn(async (..._a: unknown[]) => ({ data: 3, error: null }));
const create = vi.fn(async (_body: { messages: { content: string }[] }) => ({ choices: [{ message: { content: '{"phrases":[]}' } }] }));
let rows: Record<string, Record<string, unknown>>;

vi.mock("./supabase.js", () => ({
  supabase: {
    rpc: (...a: unknown[]) => {
      const p = rpc(...a);
      return { throwOnError: () => p, then: (f: (v: unknown) => unknown, r?: (e: unknown) => unknown) => p.then(f, r) };
    },
    from: (t: string) => ({
      update: () => ({ eq: async () => ({ error: null }) }),
      select: () => ({
        in: async () => ({ data: [{ kind: "consume", amount: -2, reference: "d1" }], error: null }),
        eq: () => ({ single: async () => ({ data: rows[t], error: null }) }),
      }),
    }),
  },
}));
vi.mock("./logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("./lib/text-llm.js", () => ({ clipforgeModel: () => "m", textClient: () => ({ chat: { completions: { create } } }) }));

const { runDerivative } = await import("./derivative.js");
const { translatePhrases, TRANSLATE_PROMPT_MAX_CHARS, TranslationInputError } = await import("./steps/translate.js");
const run = () => runDerivative({ derivativeId: "d1", userId: "u1", kind: "translation" });
const grants = () => rpc.mock.calls.filter((c) => c[0] === "grant_credits").map((c) => (c[1] as { p_amount: number }).p_amount);

beforeEach(() => {
  rpc.mockClear();
  create.mockClear();
  rows = {
    clip_derivatives: { id: "d1", user_id: "u1", source_clip_id: "c1", target_language: "tr" },
    clips: { user_id: "u1", storage_path: "u1/realjob/clip-0.mp4", job_id: "crafted", start_seconds: 0, end_seconds: 30 },
    video_jobs: { user_id: "u1", transcript: { words: [{ word: "hola", start: 0, end: 1 }] }, niche: "default" },
  };
});

describe("security: the translation model call is bounded (re-review PoC)", () => {
  it("a 200,000-character niche and 60,000 words: no model call, the 2 credits come back once", async () => {
    rows.video_jobs.niche = "n".repeat(200_000);
    rows.video_jobs.transcript = { words: Array.from({ length: 60_000 }, (_, i) => ({ word: "palabra", start: i * 0.0004, end: i * 0.0004 + 0.0003 })) };
    await expect(run()).rejects.toBeInstanceOf(TranslationInputError);
    expect(create).not.toHaveBeenCalled();
    expect(grants()).toEqual([2]);
  });

  it("a huge niche alone: the call carries 40 characters of it", async () => {
    rows.video_jobs.niche = "n".repeat(200_000);
    // The fake model answers with no phrases, so the run fails after the call; the call is what is checked.
    await expect(run()).rejects.toThrow("translation phrase count mismatch");
    expect(create).toHaveBeenCalledTimes(1);
    const user = JSON.parse(create.mock.calls[0][0].messages[1].content);
    expect(user.niche).toBe("n".repeat(40));
    expect(create.mock.calls[0][0].messages[1].content.length).toBeLessThan(200);
  });

  it("a 50,000-character target_language never reaches the system prompt", async () => {
    rows.clip_derivatives.target_language = "L".repeat(50_000);
    await expect(run()).rejects.toBeInstanceOf(TranslationInputError);
    expect(create).not.toHaveBeenCalled();
    expect(grants()).toEqual([2]);
  });

  it("the refusal is not retried by BullMQ (the input does not change between attempts)", async () => {
    const { UnrecoverableError } = await import("bullmq");
    expect(new TranslationInputError("x")).toBeInstanceOf(UnrecoverableError);
  });

  it("a listed language is sent as its label", async () => {
    await expect(run()).rejects.toThrow("translation phrase count mismatch");
    expect(create.mock.calls[0][0].messages[0].content).toMatch(/to Türkçe\./);
  });

  it("translatePhrases refuses an oversized message itself, before the model call (backstop)", async () => {
    const phrases = Array.from({ length: 2_000 }, () => "x".repeat(20));
    expect(JSON.stringify({ niche: "default", phrases }).length).toBeGreaterThan(TRANSLATE_PROMPT_MAX_CHARS);
    await expect(translatePhrases(phrases, "default", "Türkçe")).rejects.toBeInstanceOf(TranslationInputError);
    await expect(translatePhrases(["hola"], "default", "L".repeat(5_000))).rejects.toBeInstanceOf(TranslationInputError);
    expect(create).not.toHaveBeenCalled();
  });
});
