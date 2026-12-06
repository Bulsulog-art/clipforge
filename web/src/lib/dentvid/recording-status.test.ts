import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { failureReason, readRecordingFailure, recordingFailureOrNull, type RecordingQueue } from "./recording-status";

// RELIABILITY §5 item 3 (R10 b): a recording that failed for good is shown to the clinic.

const OWNER = "0f0e0d0c-0b0a-4908-8706-050403020100";
const CLINIC = "11111111-2222-3333-4444-555555555555";
const NEWEST = "1764900000000.mp4"; // 2025-12-05

function fakeDb(opts: { files?: string[]; clips?: number; listError?: boolean } = {}) {
  const listed: string[] = [];
  const db = {
    storage: {
      from: () => ({
        list: async (folder: string) => (listed.push(folder), opts.listError ? { data: null, error: { message: "denied" } } : { data: (opts.files ?? [NEWEST]).map((name) => ({ name })), error: null }),
      }),
    },
    from: () => {
      const q = { select: () => q, eq: () => q, then: (r: (v: unknown) => unknown) => Promise.resolve({ count: opts.clips ?? 0, error: null }).then(r) };
      return q;
    },
  };
  return { db: db as unknown as SupabaseClient, listed };
}

const queue = (state: string | null, failedReason?: string): RecordingQueue & { asked: string[] } => {
  const asked: string[] = [];
  return { asked, getJob: async (id) => (asked.push(id), state ? { getState: async () => state, failedReason } : null) };
};

describe("readRecordingFailure", () => {
  it("the newest recording's job failed and made no clips: shown, with its upload date and why", async () => {
    const { db, listed } = fakeDb();
    const q = queue("failed", "recording is 41.2 min; the limit is 30 min");
    expect(await readRecordingFailure(db, q, OWNER, CLINIC)).toEqual({ uploadedAt: new Date(1764900000000).toISOString(), reason: "too_long" });
    // Only the owner's own folder, and the job id the web app queued it under (handlers/recording.ts).
    expect(listed).toEqual([`${OWNER}/recordings`]);
    expect(q.asked).toEqual([`rec:${OWNER}/recordings/${NEWEST}`]);
  });

  it("nothing when it made clips, is still waiting or running, is gone from the queue, or there is no recording", async () => {
    expect(await readRecordingFailure(fakeDb({ clips: 3 }).db, queue("failed"), OWNER, CLINIC)).toBeNull();
    for (const s of ["waiting", "prioritized", "active", "delayed", "completed"]) expect(await readRecordingFailure(fakeDb().db, queue(s), OWNER, CLINIC), s).toBeNull();
    expect(await readRecordingFailure(fakeDb().db, queue(null), OWNER, CLINIC)).toBeNull();
    expect(await readRecordingFailure(fakeDb({ files: [] }).db, queue("failed"), OWNER, CLINIC)).toBeNull();
    expect(await readRecordingFailure(fakeDb({ listError: true }).db, queue("failed"), OWNER, CLINIC)).toBeNull();
  });

  it("ignores a file that is not a recording's shape (never asks the queue about it)", async () => {
    const q = queue("failed");
    expect(await readRecordingFailure(fakeDb({ files: ["../x.mp4"] }).db, q, OWNER, CLINIC)).toBeNull();
    expect(q.asked).toEqual([]);
  });

  it("maps the worker's final errors to a hint the clinic can act on", () => {
    expect(failureReason("recording too large: 900000000 bytes")).toBe("too_large");
    expect(failureReason("recording is not a readable MP4/MOV/WebM video")).toBe("unreadable");
    expect(failureReason("ElevenLabs 500")).toBe("other");
    expect(failureReason(undefined)).toBe("other");
  });
});

describe("recordingFailureOrNull", () => {
  it("never throws and never makes the page wait on a silent queue", async () => {
    vi.useFakeTimers();
    const silent: RecordingQueue = { getJob: () => new Promise(() => {}) };
    const p = recordingFailureOrNull(fakeDb().db, silent, OWNER, CLINIC, 1_500);
    await vi.advanceTimersByTimeAsync(1_600);
    expect(await p).toBeNull();
    vi.useRealTimers();
    const broken: RecordingQueue = { getJob: async () => { throw new Error("redis down"); } };
    expect(await recordingFailureOrNull(fakeDb().db, broken, OWNER, CLINIC)).toBeNull();
  });
  it("clears its timer once the answer is in (no timer left per page view)", async () => {
    vi.useFakeTimers();
    const quick: RecordingQueue = { getJob: async () => null };
    await recordingFailureOrNull(fakeDb().db, quick, OWNER, CLINIC, 1_500);
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });
});
