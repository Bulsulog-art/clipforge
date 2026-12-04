import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The clips job's credit ledger for long sources (credit-pricing.ts): one
 * credit per started 15 minutes, the extra taken before anything paid runs,
 * and everything refunded if the job fails. The pipeline is stopped at
 * transcription (the first paid step), which is where the ledger question is
 * settled.
 */

const rpc = vi.fn();
const updates: Array<[string, Record<string, unknown>]> = [];
let tier = "starter";
let durationSec = 300;

vi.mock("./supabase.js", () => ({
  supabase: {
    rpc: (...a: unknown[]) => rpc(...a),
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          single: async () => ({ data: { tier, credits_balance: 10, watermark_enabled: true } }),
          maybeSingle: async () => ({ data: null }),
        }),
      }),
      update: (v: Record<string, unknown>) => {
        updates.push([table, v]);
        return { eq: async () => ({ error: null }) };
      },
    }),
    storage: { from: () => ({ createSignedUrl: async () => ({ data: null }) }) },
  },
}));
vi.mock("./logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("./steps/download.js", () => ({
  downloadSource: async () => ({ path: "/tmp/src.mp4", durationSec, title: "t" }),
  SourceBlockedError: class extends Error {},
  SourceDownloadError: class extends Error {},
  SourceNotAllowedError: class extends Error {},
}));
const extractAudio = vi.fn(async () => "/tmp/a.wav");
vi.mock("./steps/extract-audio.js", () => ({ extractAudio: (...a: unknown[]) => extractAudio(...(a as [])) }));
const transcribe = vi.fn(async () => {
  throw new Error("stop after the ledger");
});
vi.mock("./steps/transcribe.js", () => ({ transcribe: () => transcribe() }));
vi.mock("./steps/select-moments.js", () => ({ selectMoments: vi.fn() }));
vi.mock("./steps/hook-overlay.js", () => ({ remotionHookEnabled: () => false, renderHookOverlay: vi.fn() }));
vi.mock("./remotion/HookOverlay.js", () => ({ hookBand: vi.fn() }));
vi.mock("./steps/render.js", () => ({ renderClip: vi.fn() }));
vi.mock("./steps/thumbnail.js", () => ({ generateThumbnail: vi.fn() }));
vi.mock("./steps/bg-music.js", () => ({ pickTrack: vi.fn(), downloadTrack: vi.fn() }));
vi.mock("./steps/reframe.js", () => ({ detectFaces: vi.fn(), faceCropOffset: vi.fn() }));
vi.mock("./jobs/winning-patterns.js", () => ({ getWinningHooks: async () => [] }));
vi.mock("./push.js", () => ({ sendPush: vi.fn() }));
vi.mock("./dental/logo.js", () => ({ sniffLogo: () => true }));

const { runVideoPipeline } = await import("./pipeline.js");

const payload = { jobId: "job-1", userId: "user-1", sourceType: "upload" as const, storagePath: "user-1/x.mp4" };
const calls = (name: string) => rpc.mock.calls.filter((c) => c[0] === name).map((c) => c[1] as Record<string, unknown>);

beforeEach(() => {
  vi.clearAllMocks();
  updates.length = 0;
  tier = "starter";
  durationSec = 300;
  rpc.mockResolvedValue({ data: 5, error: null });
});

describe("clips job credits by source length", () => {
  it("a 5-minute source costs 1 credit", async () => {
    await expect(runVideoPipeline(payload)).rejects.toThrow("stop after the ledger");
    expect(calls("consume_credits").map((a) => a.p_amount)).toEqual([1]);
  });

  it("a 45-minute source takes 2 more credits before transcription, and returns all 3 on failure", async () => {
    durationSec = 45 * 60;
    await expect(runVideoPipeline(payload)).rejects.toThrow("stop after the ledger");
    const consumes = calls("consume_credits");
    expect(consumes.map((a) => [a.p_amount, a.p_reference])).toEqual([
      [1, "job-1"],
      [2, "job-1:length"],
    ]);
    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(calls("grant_credits").map((a) => [a.p_amount, a.p_reference])).toEqual([
      [1, "job-1"],
      [2, "job-1:length"],
    ]);
  });

  it("not enough credits for a long source: stops before transcription, says the price, returns the upfront credit only", async () => {
    durationSec = 61 * 60;
    rpc.mockImplementation(async (name: string, args: Record<string, unknown>) =>
      name === "consume_credits" && args.p_amount === 4
        ? { data: null, error: { code: "P0001", message: "insufficient" } }
        : { data: 5, error: null },
    );
    await expect(runVideoPipeline(payload)).rejects.toThrow(/needs 5 credits/);
    expect(transcribe).not.toHaveBeenCalled();
    expect(extractAudio).not.toHaveBeenCalled();
    expect(calls("grant_credits").map((a) => [a.p_amount, a.p_reference])).toEqual([[1, "job-1"]]);
    const failed = updates.find(([, v]) => v.status === "failed");
    expect(String(failed?.[1].error_message)).toContain("1 per started 15 minutes");
  });

  it("a free account's long source is clipped from its first 5 minutes for 1 credit", async () => {
    tier = "free";
    durationSec = 60 * 60;
    await expect(runVideoPipeline(payload)).rejects.toThrow("stop after the ledger");
    expect(calls("consume_credits").map((a) => a.p_amount)).toEqual([1]);
  });
});
