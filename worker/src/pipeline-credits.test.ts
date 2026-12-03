import { beforeEach, describe, expect, it, vi } from "vitest";
import { UnrecoverableError } from "bullmq";

/**
 * The clips job's credit ledger (credit-pricing.ts, clip-credits.ts):
 *   - one credit per started 15 minutes, the extra taken before anything paid
 *     runs, and everything refunded if the job finally fails;
 *   - a charge per run: a BullMQ retry keeps its charge, a re-run after a
 *     refund pays again (CF-COST-1);
 *   - only the final attempt (or an error retrying cannot fix) marks the job
 *     failed and refunds (CF-FR-4);
 *   - a job where no clip rendered is a refunded failure, not "ready" (CF-FR-3);
 *   - a source with no audio stops before any paid step (CF-FR-8);
 *   - a stored transcript for the same window is reused (CF-COST-5).
 */

const rpc = vi.fn();
const updates: Array<[string, Record<string, unknown>]> = [];
const deletes: string[] = [];
const inserts: Array<[string, Record<string, unknown>]> = [];
const s = {
  tier: "starter",
  durationSec: 300,
  hasAudio: true,
  ledger: [] as Array<{ reference: string; kind: string; amount: number }>,
  storedTranscript: null as unknown,
  ledgerError: null as { message: string } | null,
  deleteError: null as { message: string } | null,
};

vi.mock("./supabase.js", () => ({
  supabase: {
    rpc: (...a: unknown[]) => rpc(...a),
    from: (table: string) => {
      let mode: "read" | "delete" | "update" = "read";
      const q: Record<string, unknown> = {
        select: () => q,
        eq: () => q,
        like: () => q,
        order: () => q,
        not: () => q,
        limit: () => q,
        delete: () => {
          mode = "delete";
          deletes.push(table);
          return q;
        },
        update: (v: Record<string, unknown>) => {
          mode = "update";
          updates.push([table, v]);
          return q;
        },
        insert: async (v: Record<string, unknown>) => {
          inserts.push([table, v]);
          return { error: null };
        },
        single: async () => ({ data: { tier: s.tier, credits_balance: 10, watermark_enabled: true } }),
        maybeSingle: async () => ({ data: table === "video_jobs" ? { transcript: s.storedTranscript } : null }),
        then: (r: (v: unknown) => void) => {
          if (table === "credit_events") return r({ data: s.ledger, error: s.ledgerError });
          if (mode === "delete") return r({ error: s.deleteError });
          return r({ data: null, error: null });
        },
      };
      return q;
    },
    storage: { from: () => ({ createSignedUrl: async () => ({ data: null }) }) },
  },
}));
vi.mock("./logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("./steps/download.js", async () => {
  class NoAudioError extends Error {
    readonly userMessage = "This video has no sound, so there is nothing to caption. Upload a video with audio. Your credit was returned.";
  }
  return {
    downloadSource: async () => ({ path: "/tmp/src.mp4", durationSec: s.durationSec, title: "t", hasAudio: s.hasAudio }),
    NoAudioError,
    SourceBlockedError: class extends Error {},
    SourceDownloadError: class extends Error {},
    SourceNotAllowedError: class extends Error {},
  };
});
const extractAudio = vi.fn(async () => "/tmp/a.wav");
vi.mock("./steps/extract-audio.js", () => ({ extractAudio: (...a: unknown[]) => extractAudio(...(a as [])) }));
const transcribe = vi.fn();
vi.mock("./steps/transcribe.js", () => ({ transcribe: (...a: unknown[]) => transcribe(...a) }));
vi.mock("./steps/select-moments.js", () => ({ selectMoments: vi.fn() }));
vi.mock("./steps/hook-overlay.js", () => ({ remotionHookEnabled: () => false, renderHookOverlay: vi.fn() }));
vi.mock("./remotion/HookOverlay.js", () => ({ hookBand: vi.fn() }));
const renderClip = vi.fn();
vi.mock("./steps/render.js", () => ({ renderClip: (...a: unknown[]) => renderClip(...a) }));
vi.mock("./steps/thumbnail.js", () => ({ generateThumbnail: async () => ({ storagePath: "u/t.jpg" }) }));
vi.mock("./steps/bg-music.js", () => ({ pickTrack: vi.fn(), downloadTrack: vi.fn() }));
vi.mock("./steps/reframe.js", () => ({ detectFaces: async () => null, faceCropOffset: vi.fn() }));
vi.mock("./jobs/winning-patterns.js", () => ({ getWinningHooks: async () => [] }));
const sendPush = vi.fn();
vi.mock("./push.js", () => ({ sendPush: (...a: unknown[]) => sendPush(...a) }));
vi.mock("./dental/logo.js", () => ({ sniffLogo: () => true }));

const { runVideoPipeline, RenderAllFailedError } = await import("./pipeline.js");

const payload = { jobId: "job-1", userId: "user-1", sourceType: "upload" as const, storagePath: "user-1/x.mp4" };
const calls = (name: string) => rpc.mock.calls.filter((c) => c[0] === name).map((c) => c[1] as Record<string, unknown>);
const failedUpdates = () => updates.filter(([t, v]) => t === "video_jobs" && v.status === "failed");
const transcript = { language: "en", text: "hello there", words: [{ word: "hello", start: 0, end: 0.5 }] };
const stopAtTranscribe = () =>
  transcribe.mockImplementation(async () => {
    throw new Error("stop after the ledger");
  });

beforeEach(() => {
  vi.clearAllMocks();
  updates.length = 0;
  deletes.length = 0;
  inserts.length = 0;
  Object.assign(s, { tier: "starter", durationSec: 300, hasAudio: true, ledger: [], storedTranscript: null, ledgerError: null, deleteError: null });
  rpc.mockResolvedValue({ data: 5, error: null });
  stopAtTranscribe();
  renderClip.mockResolvedValue({ storagePath: "user-1/job-1/clip-0.mp4", renderedFilePath: "/tmp/nonexistent.mp4", thumbnailPath: null, durationSec: 20 });
});

describe("clips job credits by source length", () => {
  it("a 5-minute source costs 1 credit, charged to the job's own user and reference", async () => {
    await expect(runVideoPipeline(payload)).rejects.toThrow("stop after the ledger");
    expect(calls("consume_credits").map((a) => [a.p_user_id, a.p_amount, a.p_reference])).toEqual([["user-1", 1, "job-1"]]);
  });

  it("a 45-minute source takes 2 more credits before transcription, and returns all 3 on failure", async () => {
    s.durationSec = 45 * 60;
    await expect(runVideoPipeline(payload)).rejects.toThrow("stop after the ledger");
    const consumes = calls("consume_credits");
    expect(consumes.map((a) => [a.p_amount, a.p_reference])).toEqual([
      [1, "job-1"],
      [2, "job-1:length"],
    ]);
    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(calls("grant_credits").map((a) => [a.p_user_id, a.p_amount, a.p_reference])).toEqual([
      ["user-1", 1, "job-1"],
      ["user-1", 2, "job-1:length"],
    ]);
  });

  it("not enough credits for a long source: stops before transcription, says the price, returns the upfront credit only", async () => {
    s.durationSec = 61 * 60;
    rpc.mockImplementation(async (name: string, args: Record<string, unknown>) =>
      name === "consume_credits" && args.p_amount === 4
        ? { data: null, error: { code: "P0001", message: "insufficient" } }
        : { data: 5, error: null },
    );
    await expect(runVideoPipeline(payload, { attemptsMade: 0, attempts: 3 })).rejects.toThrow(/needs 5 credits/);
    expect(transcribe).not.toHaveBeenCalled();
    expect(extractAudio).not.toHaveBeenCalled();
    expect(calls("grant_credits").map((a) => [a.p_amount, a.p_reference])).toEqual([[1, "job-1"]]);
    const failed = failedUpdates()[0];
    expect(String(failed?.[1].error_message)).toContain("1 per started 15 minutes");
  });

  it("a free account's long source is clipped from its first 5 minutes for 1 credit", async () => {
    s.tier = "free";
    s.durationSec = 60 * 60;
    await expect(runVideoPipeline(payload)).rejects.toThrow("stop after the ledger");
    expect(calls("consume_credits").map((a) => a.p_amount)).toEqual([1]);
  });

  it("no credits at all: failed at once (not retried), nothing refunded", async () => {
    rpc.mockImplementation(async (name: string) =>
      name === "consume_credits" ? { data: null, error: { code: "P0001", message: "insufficient" } } : { data: 5, error: null },
    );
    const err = await runVideoPipeline(payload, { attemptsMade: 0, attempts: 3 }).catch((e) => e);
    expect(err).toBeInstanceOf(UnrecoverableError);
    expect(calls("grant_credits")).toEqual([]);
    expect(failedUpdates()).toHaveLength(1);
  });

  it("an unreadable ledger charges nothing and is retried", async () => {
    s.ledgerError = { message: "timeout" };
    const err = await runVideoPipeline(payload, { attemptsMade: 0, attempts: 3 }).catch((e) => e);
    expect(err).not.toBeInstanceOf(UnrecoverableError);
    expect(calls("consume_credits")).toEqual([]);
    expect(calls("grant_credits")).toEqual([]);
  });
});

describe("charge per run (CF-COST-1)", () => {
  it("a BullMQ retry of the same run keeps the charge its first attempt took", async () => {
    s.ledger = [{ reference: "job-1", kind: "consume", amount: -1 }];
    await expect(runVideoPipeline(payload, { attemptsMade: 1, attempts: 3 })).rejects.toThrow();
    expect(calls("consume_credits").map((a) => a.p_reference)).toEqual(["job-1"]);
  });

  it("a re-run after a refunded failure pays again under a new reference", async () => {
    s.ledger = [
      { reference: "job-1", kind: "consume", amount: -1 },
      { reference: "job-1", kind: "admin_grant", amount: 1 },
    ];
    await expect(runVideoPipeline(payload)).rejects.toThrow();
    expect(calls("consume_credits").map((a) => a.p_reference)).toEqual(["job-1:run2"]);
    expect(calls("grant_credits").map((a) => a.p_reference)).toEqual(["job-1:run2"]);
  });

  it("a re-run clears the earlier run's clips, and stops if it cannot", async () => {
    await expect(runVideoPipeline(payload)).rejects.toThrow("stop after the ledger");
    expect(deletes).toEqual(["clips"]);
    vi.clearAllMocks();
    s.deleteError = { message: "denied" };
    await expect(runVideoPipeline(payload)).rejects.toThrow(/could not clear earlier clips/);
    expect(transcribe).not.toHaveBeenCalled();
  });
});

describe("attempts (CF-FR-4)", () => {
  it("a transient error on attempt 1 of 3: back to queued, not failed, not refunded, rethrown for BullMQ", async () => {
    const err = await runVideoPipeline(payload, { attemptsMade: 0, attempts: 3 }).catch((e) => e);
    expect(err).not.toBeInstanceOf(UnrecoverableError);
    expect(failedUpdates()).toEqual([]);
    expect(calls("grant_credits")).toEqual([]);
    expect(updates.at(-1)).toEqual(["video_jobs", expect.objectContaining({ status: "queued" })]);
  });

  it("the same error on the last attempt fails the job once and refunds once", async () => {
    s.ledger = [{ reference: "job-1", kind: "consume", amount: -1 }];
    await expect(runVideoPipeline(payload, { attemptsMade: 2, attempts: 3 })).rejects.toThrow("stop after the ledger");
    expect(failedUpdates()).toHaveLength(1);
    expect(failedUpdates()[0][1].finished_at).toBeTruthy();
    expect(calls("grant_credits").map((a) => [a.p_amount, a.p_reference])).toEqual([[1, "job-1"]]);
  });

  it("a source with no audio: plain message, no transcription, refunded, not retried", async () => {
    s.hasAudio = false;
    const err = await runVideoPipeline(payload, { attemptsMade: 0, attempts: 3 }).catch((e) => e);
    expect(err).toBeInstanceOf(UnrecoverableError);
    expect(extractAudio).not.toHaveBeenCalled();
    expect(transcribe).not.toHaveBeenCalled();
    expect(String(failedUpdates()[0][1].error_message)).toMatch(/no sound/);
    expect(calls("grant_credits")).toHaveLength(1);
  });
});

describe("a full run of a short source", () => {
  beforeEach(() => {
    s.durationSec = 20;
    transcribe.mockResolvedValue(transcript);
  });

  it("ready: clears error_message, pushes the ready count, keeps the credit", async () => {
    await runVideoPipeline(payload, { attemptsMade: 0, attempts: 3 });
    const ready = updates.find(([t, v]) => t === "video_jobs" && v.status === "ready");
    expect(ready?.[1]).toMatchObject({ error_message: null });
    expect(updates.find(([t, v]) => t === "video_jobs" && v.status === "transcribing")?.[1]).toMatchObject({ error_message: null });
    expect(sendPush).toHaveBeenCalledWith("user-1", expect.objectContaining({ body: "1 clip ready. Tap to share." }));
    expect(calls("grant_credits")).toEqual([]);
  });

  it("transcribes with language detection, never the payload's language", async () => {
    await runVideoPipeline({ ...payload, language: "en" });
    expect(transcribe).toHaveBeenCalledWith("/tmp/a.wav", "auto", { audioSec: 20 });
    const stored = updates.find(([t, v]) => t === "video_jobs" && v.transcript);
    expect(stored?.[1]).toMatchObject({ transcript: { windowSec: 20 }, language: "en" });
  });

  it("reuses a stored transcript for the same window, and transcribes again for another", async () => {
    s.storedTranscript = { ...transcript, windowSec: 20 };
    await runVideoPipeline(payload);
    expect(transcribe).not.toHaveBeenCalled();
    s.storedTranscript = { ...transcript, windowSec: 300 };
    await runVideoPipeline(payload);
    expect(transcribe).toHaveBeenCalledTimes(1);
  });

  it("every render failed: failed, refunded, no 'ready' push, not retried", async () => {
    renderClip.mockRejectedValue(new Error("ffmpeg exited 1"));
    const err = await runVideoPipeline(payload, { attemptsMade: 0, attempts: 3 }).catch((e) => e);
    expect(err).toBeInstanceOf(RenderAllFailedError);
    expect(err).toBeInstanceOf(UnrecoverableError);
    expect(updates.some(([, v]) => v.status === "ready")).toBe(false);
    expect(String(failedUpdates()[0][1].error_message)).toMatch(/couldn't render any clips/);
    expect(calls("grant_credits").map((a) => a.p_reference)).toEqual(["job-1"]);
    expect(sendPush).not.toHaveBeenCalledWith("user-1", expect.objectContaining({ data: expect.objectContaining({ kind: "job_ready" }) }));
    expect(inserts.filter(([t, v]) => t === "clips" && v.status === "failed")).toHaveLength(1);
  });
});
