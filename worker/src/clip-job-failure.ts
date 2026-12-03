import { UnrecoverableError } from "bullmq";
import { logger } from "./logger.js";
import { supabase } from "./supabase.js";
import { refundOpenCharges } from "./clip-credits.js";

/** BullMQ's stall limit for clips jobs. The default (1) let a single restart strand a job. */
export const CLIP_MAX_STALLED_COUNT = 2;

export const INTERRUPTED_MESSAGE = "Processing was interrupted — please try again";

type FailedClipJob = {
  data?: { jobId?: string; userId?: string };
  attemptsMade: number;
  opts: { attempts?: number };
};

/** True when BullMQ will not run this job again. */
export function isFinalFailure(job: FailedClipJob, err: Error | undefined): boolean {
  if (err && /stalled/i.test(err.message)) return true;
  if (err instanceof UnrecoverableError || err?.name === "UnrecoverableError") return true;
  return job.attemptsMade >= (job.opts.attempts ?? 1);
}

/**
 * A clips job BullMQ gave up on. Usually the pipeline's own catch has already
 * failed the row and refunded; then this changes nothing (the status filter
 * keeps a 'failed' or 'ready' row as it is, and a refunded charge is no longer
 * open). It matters when the pipeline never got to its catch: a job failed as
 * stalled after a worker restart or OOM used to stay "rendering" until the
 * reaper, with no failure shown and the credit held for an hour (CF-FR-8).
 */
export async function handleFailedClipJob(job: FailedClipJob | undefined, err: Error | undefined): Promise<void> {
  const jobId = job?.data?.jobId;
  const userId = job?.data?.userId;
  if (!job || !jobId || !userId) return;
  if (!isFinalFailure(job, err)) return;
  try {
    const { data: marked } = await supabase
      .from("video_jobs")
      .update({
        status: "failed",
        progress: 0,
        error_message: INTERRUPTED_MESSAGE,
        finished_at: new Date().toISOString(),
      })
      .eq("id", jobId)
      .in("status", ["queued", "transcribing", "scoring", "rendering"])
      .select("id");
    const refunded = await refundOpenCharges(userId, jobId, "interrupted job refund");
    logger.warn(
      { jobId, err: err?.message, markedFailed: Array.isArray(marked) && marked.length > 0, refunded },
      "clips job ended by the queue",
    );
  } catch (e) {
    logger.error({ jobId, err: (e as Error).message }, "could not settle a failed clips job");
  }
}
