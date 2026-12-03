import { beforeEach, describe, expect, it, vi } from "vitest";

/** Translation price: always 2 credits. "Voice clone" was charged 5 but never built. */

const rpc = vi.fn();
const runTranslation = vi.fn();
let row: Record<string, unknown> = {};
let clipRow: Record<string, unknown> = {};
let jobRow: Record<string, unknown> = {};
const updates: Record<string, unknown>[] = [];
/** credit_events for owedFor; unreadable by default (the refund then falls back to the cost). */
let ledger: { data: unknown[] | null; error: unknown } = { data: null, error: { message: "not in this test" } };

vi.mock("./supabase.js", () => ({
  supabase: {
    rpc: (...a: unknown[]) => {
      const p = rpc(...a);
      return { throwOnError: () => p, then: (f: (v: unknown) => unknown, r?: (e: unknown) => unknown) => p.then(f, r) };
    },
    from: (table: string) => ({
      update: (u: Record<string, unknown>) => ({ eq: async () => (updates.push(u), { error: null }) }),
      select: () => ({
        in: async () => (table === "credit_events" ? ledger : { data: [], error: null }),
        eq: () => ({
          single: async () => {
            if (table === "clip_derivatives") return { data: row, error: null };
            if (table === "clips") return { data: clipRow, error: null };
            return { data: jobRow, error: null };
          },
        }),
      }),
    }),
  },
}));
vi.mock("./logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("./steps/translate.js", async (actual) => ({
  ...(await actual<typeof import("./steps/translate.js")>()),
  runTranslation: (...a: unknown[]) => runTranslation(...a),
}));

const { runDerivative, derivativeCost } = await import("./derivative.js");
const payload = { derivativeId: "d1", userId: "u1", kind: "translation" as const };
const amounts = (name: string) => rpc.mock.calls.filter((c) => c[0] === name).map((c) => (c[1] as { p_amount: number }).p_amount);

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: 3, error: null });
  runTranslation.mockResolvedValue({ storagePath: "u/out.mp4" });
  row = { id: "d1", user_id: "u1", source_clip_id: "c1", target_language: "tr", voice_clone: false };
  clipRow = { user_id: "u1", storage_path: "u1/j/clip-0.mp4", job_id: "j", start_seconds: 0, end_seconds: 30 };
  jobRow = { user_id: "u1", transcript: { words: [{ word: "hi", start: 0, end: 1 }] }, niche: "default" };
  updates.length = 0;
  ledger = { data: null, error: { message: "not in this test" } };
});

describe("runDerivative credits", () => {
  it("costs 2 credits", () => {
    expect(derivativeCost("translation")).toBe(2);
  });

  it("charges 2 for a row stored with voice_clone (never built), and asks for captions only", async () => {
    row = { ...row, voice_clone: true };
    await runDerivative(payload);
    expect(amounts("consume_credits")).toEqual([2]);
    expect(runTranslation.mock.calls[0][0].voiceClone).toBe(false);
    expect(amounts("grant_credits")).toEqual([]);
  });

  it("refunds the 2 credits when translation fails", async () => {
    runTranslation.mockRejectedValue(new Error("boom"));
    await expect(runDerivative(payload)).rejects.toThrow("boom");
    expect(amounts("grant_credits")).toEqual([2]);
  });

  it("security: a translation the stuck-job reaper already refunded gives nothing back again when it fails", async () => {
    ledger = { data: [{ kind: "consume", amount: -2 }, { kind: "refund", amount: 2 }], error: null };
    runTranslation.mockRejectedValue(new Error("boom"));
    await expect(runDerivative(payload)).rejects.toThrow("boom");
    expect(amounts("grant_credits")).toEqual([]);
  });

  it("an ordinary failure with a readable ledger refunds the 2 credits", async () => {
    ledger = { data: [{ kind: "consume", amount: -2 }], error: null };
    runTranslation.mockRejectedValue(new Error("boom"));
    await expect(runDerivative(payload)).rejects.toThrow("boom");
    expect(amounts("grant_credits")).toEqual([2]);
  });
});

/**
 * Security round 2026-12-03, C3. The derivative row ("derivative self all") and the clip row ("clip
 * self update": every column) are both writable by their user, and the worker reads them with the
 * service role. A user could point their own clip's storage_path at another account's rendered clip
 * (the path is in every shared signed URL: <uid>/<jobId>/clip-0.mp4) and its job_id at that job, then
 * ask for a translation: the victim's video, captioned in the attacker's language, came back to the
 * attacker along with the victim's transcript.
 */
describe("security: C3 a translation only uses the user's own clip, file and transcript", () => {
  const refused = async () => {
    await expect(runDerivative(payload)).rejects.toThrow(/does not belong to this user/);
    expect(runTranslation).not.toHaveBeenCalled();
    // The 2 credits taken up front go back, and the row says it failed.
    expect(amounts("grant_credits")).toEqual([2]);
    expect(updates.at(-1)).toMatchObject({ status: "failed" });
  };

  it("a clip whose storage_path names another account's file", async () => {
    clipRow = { ...clipRow, storage_path: "victim/job-v/clip-0.mp4" };
    await refused();
  });

  it("a storage_path that climbs out of the user's folder", async () => {
    clipRow = { ...clipRow, storage_path: "u1/../victim/job-v/clip-0.mp4" };
    await refused();
  });

  it("a clip row of another account (the derivative's source_clip_id rewritten)", async () => {
    clipRow = { ...clipRow, user_id: "victim", storage_path: "victim/job-v/clip-0.mp4" };
    await refused();
  });

  it("a clip whose job_id names another account's job (its transcript)", async () => {
    jobRow = { ...jobRow, user_id: "victim" };
    await refused();
  });

  it("a derivative row that is not the payload user's", async () => {
    row = { ...row, user_id: "victim" };
    await refused();
  });

  it("the user's own clip still translates", async () => {
    await runDerivative(payload);
    expect(runTranslation.mock.calls[0][0]).toMatchObject({ userId: "u1", sourceClipPath: "u1/j/clip-0.mp4" });
  });
});

/**
 * Security round 2026-12-03, re-review: C4 capped the niche and prompts of the clips and generate
 * paths but not this one. Until 0034, a user can insert their own video_jobs row (any niche and
 * transcript), point their ready clip's job_id at it, and rewrite the derivative's target_language;
 * all three went into the paid translation call unbounded (PoC: a 680,044-character user message and
 * a 50,180-character system prompt), and the failure refunded the 2 credits, so it could be repeated.
 */
describe("security: a translation's niche, language and transcript are bounded before the paid call", () => {
  const refusedWithRefund = async (msg: RegExp) => {
    await expect(runDerivative(payload)).rejects.toThrow(msg);
    expect(runTranslation).not.toHaveBeenCalled();
    expect(amounts("grant_credits")).toEqual([2]);
    expect(updates.at(-1)).toMatchObject({ status: "failed" });
  };

  it("a 200,000-character niche is cut to 40 characters", async () => {
    jobRow = { ...jobRow, niche: ` ${"n".repeat(200_000)} ` };
    await runDerivative(payload);
    expect(runTranslation.mock.calls[0][0].niche).toBe("n".repeat(40));
  });

  it("a missing or one-character niche falls back to 'default'", async () => {
    jobRow = { ...jobRow, niche: "x" };
    await runDerivative(payload);
    expect(runTranslation.mock.calls[0][0].niche).toBe("default");
  });

  it.each(["L".repeat(50_000), "Klingon", "constructor", "__proto__", "TR"])(
    "a target_language outside the route's list (%#) is refused, not sent, and the 2 credits come back",
    async (lang) => {
      row = { ...row, target_language: lang };
      await refusedWithRefund(/not available for translation/);
    },
  );

  it("60,000 words inside the clip window are refused before any model call, and the 2 credits come back", async () => {
    const words = Array.from({ length: 60_000 }, (_, i) => ({ word: "palabra", start: i * 0.0004, end: i * 0.0004 + 0.0003 }));
    jobRow = { ...jobRow, transcript: { words } };
    await refusedWithRefund(/too much speech/);
  });

  it("400 long words (over 20,000 characters even after the 64-character cut) are refused", async () => {
    const words = Array.from({ length: 400 }, (_, i) => ({ word: "w".repeat(5000), start: i * 0.05, end: i * 0.05 + 0.04 }));
    jobRow = { ...jobRow, transcript: { words } };
    await refusedWithRefund(/too much speech/);
  });

  it("only words inside the clip window are sent, each cut to 64 characters; malformed words are dropped", async () => {
    jobRow = {
      ...jobRow,
      transcript: {
        words: [
          { word: "before", start: -5, end: -4 },
          { word: "a".repeat(10_000), start: 1, end: 2 },
          { word: 42, start: 2, end: 3 },
          { word: "ok", start: Number.NaN, end: 3 },
          { word: "inside", start: 3, end: 4 },
          { word: "after", start: 31, end: 32 },
        ],
      },
    };
    await runDerivative(payload);
    expect(runTranslation.mock.calls[0][0].sourceTranscriptWords.map((w: { word: string }) => w.word)).toEqual(["a".repeat(64), "inside"]);
  });

  it("the window is applied before the count: a long job transcript with a normal clip still translates", async () => {
    // 90 minutes of speech in the job, the clip is 0-30 s.
    const words = Array.from({ length: 16_000 }, (_, i) => ({ word: "word", start: i * 0.33, end: i * 0.33 + 0.3 }));
    jobRow = { ...jobRow, transcript: { words } };
    await runDerivative(payload);
    expect(runTranslation.mock.calls[0][0].sourceTranscriptWords.length).toBeLessThan(100);
  });

  it("a real 70-second clip at a fast pace (5 words a second, long words) still translates", async () => {
    clipRow = { ...clipRow, end_seconds: 70 };
    const words = Array.from({ length: 350 }, (_, i) => ({ word: "Zahnfleischentzündung", start: i * 0.2, end: i * 0.2 + 0.18 }));
    jobRow = { ...jobRow, transcript: { words } };
    await runDerivative(payload);
    expect(runTranslation.mock.calls[0][0].sourceTranscriptWords).toHaveLength(350);
  });
});
