import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { videoQueue, generateQueue } from "@/lib/queue";
import { planRetry } from "@/lib/retry-job";
import { NO_CREDITS_MESSAGE } from "@/lib/upload-guard";

/** BullMQ states in which the previous run is still in the queue's hands. */
const STILL_RUNNING = new Set(["active", "waiting", "waiting-children", "delayed", "prioritized"]);

/**
 * POST /api/jobs/:jobId/retry
 *
 * Re-queues a failed video job. Idempotency rules:
 *   • Only `failed` jobs are eligible (queued/processing/ready return 409).
 *   • Any clip rows the previous run partially inserted for this job are
 *     deleted before re-enqueue so the pipeline can rebuild cleanly.
 *   • A clips re-run is charged like any run: the failed run's credit was
 *     refunded, so the worker charges the re-run under its own reference
 *     (worker/src/clip-credits.ts) and refunds it if it fails too. (Generate
 *     jobs keep their own rule in worker/src/generate.ts.) Someone
 *     with no credits is told so here instead of getting a failed job.
 *   • The previous BullMQ job is removed first. BullMQ keeps failed jobs for
 *     7 days and silently drops an add() whose jobId already exists, so the
 *     retry used to leave the row "queued" until the reaper timed it out.
 *   • created_at moves to now: the reaper times out jobs 60 minutes after
 *     created_at, so a retry of an older job was reaped within minutes.
 *   • Live Activity for the original run was ended on failure, so a new
 *     Activity can be started by the client when it sees `status=queued`.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ jobId: string }> },
) {
  const { jobId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const svc = createServiceClient();
  const { data: job, error: fetchErr } = await svc
    .from("video_jobs")
    .select("id, user_id, status, source_type, source_url, storage_path, niche, language, clip_prompt, aspect_ratio, source_asset_paths, scene_plan")
    .eq("id", jobId)
    .single();
  if (fetchErr || !job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }
  if (job.user_id !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (job.status !== "failed") {
    return NextResponse.json(
      { error: `Only failed jobs can be retried (current: ${job.status})` },
      { status: 409 },
    );
  }

  // Decided before anything is reset: a job that cannot run again (a YouTube
  // link, a generate job without its prompt) keeps its "failed" state.
  // Which pipeline this belongs to, and what it needs to run again, is
  // decided in lib/retry-job.ts so the branch can be tested without Redis.
  const plan = planRetry(job);
  if (plan.queue === null) {
    return NextResponse.json({ error: plan.error }, { status: 409 });
  }

  // No credits: the run would fail at the worker's charge. Say so now.
  const { data: balanceRow } = await svc
    .from("profiles")
    .select("credits_balance")
    .eq("id", user.id)
    .maybeSingle();
  const balance = (balanceRow as { credits_balance?: number } | null)?.credits_balance;
  if (typeof balance === "number" && balance < 1) {
    return NextResponse.json({ error: NO_CREDITS_MESSAGE, code: "no_credits" }, { status: 402 });
  }

  // Clear the previous BullMQ job before touching the row, so any failure
  // here leaves the job "failed" and retryable.
  const queue = plan.queue === "generate" ? generateQueue : videoQueue;
  try {
    const old = await queue.getJob(jobId);
    if (old) {
      const state = await old.getState();
      if (STILL_RUNNING.has(state)) {
        return NextResponse.json({ error: "This video is still being processed. Try again in a minute." }, { status: 409 });
      }
      await old.remove();
    }
  } catch (e) {
    console.error("[jobs/retry] could not clear the previous run", (e as Error).message);
    return NextResponse.json({ error: "This video is still being retried. Try again in a minute." }, { status: 409 });
  }

  // Clean partial output. The previous run may have inserted up to N-1 clip
  // rows before failing; delete them so the pipeline starts from a fresh
  // grid. Storage objects are best-effort — clipforge-videos-rendered has
  // overwrite=true upserts in the worker, so leftover files get replaced.
  await svc.from("clips").delete().eq("job_id", jobId);

  // Reset the job state
  const { error: resetErr } = await svc
    .from("video_jobs")
    .update({
      status: "queued",
      progress: 0,
      error_message: null,
      finished_at: null,
      // Restarts the reaper's 60-minute clock (it keys on created_at).
      created_at: new Date().toISOString(),
    })
    .eq("id", jobId);
  if (resetErr) {
    console.error("[jobs/retry] reset failed", resetErr.message);
    return NextResponse.json({ error: "Couldn't restart the render. Try again." }, { status: 500 });
  }

  try {
    await queue.add(plan.queue === "generate" ? "generate" : "ingest", plan.payload, {
      jobId,
      attempts: plan.options.attempts,
      backoff: { type: "exponential", delay: plan.options.backoffDelay },
    });
  } catch (e) {
    console.error("[jobs/retry] enqueue failed", (e as Error).message);
    await svc
      .from("video_jobs")
      .update({ status: "failed", error_message: "Could not restart the job — please try again" })
      .eq("id", jobId);
    return NextResponse.json({ error: "Couldn't restart the render. Try again." }, { status: 503 });
  }

  return NextResponse.json({ ok: true });
}
