import type { SupabaseClient } from "@supabase/supabase-js";
import { isOwnRecordingPath } from "./paths";

/**
 * Did the clinic's newest recording fail for good? (docs/RELIABILITY.md §5 item 3.)
 *
 * No table holds a recording's state. What exists already:
 *   - the uploaded file, <owner>/recordings/<Date.now()>.<ext> in storage;
 *   - the clips it made, dentvid_items.source_path = that path;
 *   - the BullMQ job `rec:<path>`, which the worker keeps for 14 days after it
 *     fails (worker index.ts removeOnFail) with its failedReason.
 * Only the NEWEST recording is looked at: once the clinic uploads again, an
 * older failure is no longer news. A recording that made clips, or whose job
 * is still waiting or running, or that is gone from the queue, shows nothing.
 */

export type RecordingFailureReason = "too_long" | "too_large" | "unreadable" | "other";
export type RecordingFailure = { uploadedAt: string; reason: RecordingFailureReason };

/** The slice of a BullMQ job this needs (tests pass a plain object). */
export type RecordingJobView = { getState(): Promise<string>; failedReason?: string };
export type RecordingQueue = { getJob(id: string): Promise<RecordingJobView | null | undefined> };

export function failureReason(failedReason: string | undefined): RecordingFailureReason {
  const r = failedReason ?? "";
  if (/the limit is \d+ min/i.test(r)) return "too_long";
  if (/too large/i.test(r)) return "too_large";
  if (/not a readable/i.test(r)) return "unreadable";
  return "other";
}

const uploadedAt = (path: string) => {
  const ms = Number(/\/recordings\/(\d{10,16})\./.exec(path)?.[1]);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
};

export async function readRecordingFailure(db: SupabaseClient, queue: RecordingQueue, ownerId: string, clinicId: string): Promise<RecordingFailure | null> {
  const folder = `${ownerId}/recordings`;
  const { data: files, error } = await db.storage.from("dentvid").list(folder, { limit: 1, sortBy: { column: "name", order: "desc" } });
  if (error || !files?.length) return null;
  const path = `${folder}/${files[0].name}`;
  // Only the owner's own recording shape (never a path built from something else).
  if (!isOwnRecordingPath(path, ownerId)) return null;
  const at = uploadedAt(path);
  if (!at) return null;
  const { count } = await db.from("dentvid_items").select("id", { count: "exact", head: true }).eq("clinic_id", clinicId).eq("source_path", path);
  if ((count ?? 0) > 0) return null;
  const job = await queue.getJob(`rec:${path}`);
  if (!job || (await job.getState()) !== "failed") return null;
  return { uploadedAt: at, reason: failureReason(job.failedReason) };
}

/** As above, but never throws and gives up after `ms` (the page never waits on Redis). */
export async function recordingFailureOrNull(db: SupabaseClient, queue: RecordingQueue, ownerId: string, clinicId: string, ms = 1_500): Promise<RecordingFailure | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const ask = readRecordingFailure(db, queue, ownerId, clinicId).catch(() => null);
  const timeout = new Promise<null>((r) => (timer = setTimeout(() => r(null), ms)));
  try {
    return await Promise.race([ask, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
