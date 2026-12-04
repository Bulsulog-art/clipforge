import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { videoQueue, generateQueue } from "@/lib/queue";
import { planRetry } from "@/lib/retry-job";
import { LIMITS } from "@/lib/rate-limit";
import { rateLimited } from "@/lib/rate-limit-server";

/**
 * POST /api/jobs/:jobId/retry
 *
 * Re-queues a failed video job. Idempotency rules:
 *   • Only `failed` jobs are eligible (queued/processing/ready return 409).
 *   • Any clip rows the previous run partially inserted for this job are
 *     deleted before re-enqueue so the pipeline can rebuild cleanly.
 *   • Credits are NOT re-charged (consume_credits is idempotent per job id),
 *     and a rerun refunds only what the job still holds (worker owedFor).
 *   • The failed BullMQ job is removed before the new add (see below).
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

  // A retry of a refunded job runs without a charge (consume_credits is idempotent per job id), so
  // it is braked per user: the runs it starts reach transcription and paid model calls
  // (security round 2026-12-03; docs/SECURITY.md residuals). Counted only for retries that run.
  const limited = await rateLimited(
    [
      { key: `rl:cf-retry:user:${user.id}`, rule: LIMITS.jobRetryUser },
      { key: `rl:cf-retry:userday:${user.id}`, rule: LIMITS.jobRetryUserDay },
    ],
    () => "Too many retries for now. Wait a while, or start a new project.",
  );
  if (limited) return limited;

  // BullMQ keeps a failed job for 7 days (worker removeOnFail) and silently ignores an add whose id
  // it still holds, so re-adding the same id ran nothing: the row sat in "queued" until the reaper
  // timed it out. Remove the old job first, as the publish retry does. A job BullMQ cannot remove is
  // still running (locked by a worker): leave the row alone rather than queue a second run.
  const queue = plan.queue === "generate" ? generateQueue : videoQueue;
  try {
    const old = await queue.getJob(jobId);
    if (old) await old.remove();
  } catch {
    return NextResponse.json(
      { error: "This video is still being processed. Wait for it to finish, then try again if it fails." },
      { status: 409 },
    );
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
    })
    .eq("id", jobId);
  if (resetErr) {
    return NextResponse.json({ error: resetErr.message }, { status: 500 });
  }

  try {
    await queue.add(plan.queue === "generate" ? "generate" : "ingest", plan.payload, {
      jobId,
      attempts: plan.options.attempts,
      backoff: { type: "exponential", delay: plan.options.backoffDelay },
    });
  } catch {
    // Redis hiccup: not a row stuck in "queued" (POST /api/jobs does the same).
    await svc
      .from("video_jobs")
      .update({ status: "failed", error_message: "Could not start the job — please try again" })
      .eq("id", jobId);
    return NextResponse.json({ error: "Could not restart the job, please try again" }, { status: 503 });
  }

  return NextResponse.json({ ok: true });
}
