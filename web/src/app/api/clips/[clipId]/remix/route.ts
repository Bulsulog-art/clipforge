import { NextResponse } from "next/server";
import { isYouTubeSourceUrl, YOUTUBE_BLOCKED_MESSAGE } from "@/lib/source-url";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { videoQueue } from "@/lib/queue";
import { NO_CREDITS_MESSAGE } from "@/lib/upload-guard";

/**
 * POST /api/clips/:clipId/remix
 *
 * "This clip worked — make me another like it." Reads the source clip's
 * parent job to grab the same source URL + niche + thumbnail style, then
 * enqueues a brand-new job_id with the same payload. Different score
 * temperature surfaces a different cut of the same source video so the
 * remix isn't a carbon copy.
 *
 * Costs 1 credit (charged inside runVideoPipeline like any other job).
 * No new credit is charged here — pipeline.ts handles consumeCredits +
 * refund-on-failure as usual. Someone with no credits is told here.
 *
 * The parent job must be the caller's own: clips.job_id is writable by the
 * clip's owner through PostgREST, so following it blindly let one account
 * re-clip another account's source video (CF-SEC-3). A job that is not
 * theirs answers 404, the same as no job, so nothing is revealed.
 *
 * The parent's transcript travels with the remix: the worker reuses it when
 * the window matches, so a remix pays for a new selection, not a second
 * transcription (CF-COST-5).
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ clipId: string }> },
) {
  const { clipId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const svc = createServiceClient();

  // 1. Find the source clip + ownership check.
  const { data: clip } = await svc
    .from("clips")
    .select("id, user_id, job_id")
    .eq("id", clipId)
    .maybeSingle();
  if (!clip) return NextResponse.json({ error: "Clip not found" }, { status: 404 });
  if (clip.user_id !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!clip.job_id) {
    return NextResponse.json({ error: "Source job missing" }, { status: 410 });
  }

  // 2. Pull the original job's payload so we can re-enqueue with identical
  //    source + niche + audio prefs.
  const { data: srcJob } = await svc
    .from("video_jobs")
    .select("user_id, source_type, source_url, storage_path, niche, language, bg_music_enabled, bg_music_mood, transcript")
    .eq("id", clip.job_id as string)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!srcJob || srcJob.user_id !== user.id) {
    return NextResponse.json({ error: "Clip not found" }, { status: 404 });
  }

  const { data: balanceRow } = await svc
    .from("profiles")
    .select("credits_balance")
    .eq("id", user.id)
    .maybeSingle();
  const balance = (balanceRow as { credits_balance?: number } | null)?.credits_balance;
  if (typeof balance === "number" && balance < 1) {
    return NextResponse.json({ error: NO_CREDITS_MESSAGE, code: "no_credits" }, { status: 402 });
  }
  // YouTube blocks downloads from our servers: a remix of a YouTube job would fail.
  // The URL decides, not source_type: TikTok links were once saved as "youtube".
  if (isYouTubeSourceUrl((srcJob.source_url as string | null) ?? "")) {
    return NextResponse.json({ error: YOUTUBE_BLOCKED_MESSAGE, code: "youtube_blocked" }, { status: 422 });
  }

  // 3. Insert a NEW job_id pointing at the same source. status='queued'
  //    so the user immediately sees a fresh row in Studio.
  const { data: newJob, error: insertErr } = await svc
    .from("video_jobs")
    .insert({
      user_id: user.id,
      source_type: srcJob.source_type,
      source_url: srcJob.source_url,
      storage_path: srcJob.storage_path,
      niche: srcJob.niche,
      language: srcJob.language,
      status: "queued",
      bg_music_enabled: srcJob.bg_music_enabled,
      bg_music_mood: srcJob.bg_music_mood,
      transcript: srcJob.transcript ?? null,
    })
    .select("id")
    .single();
  if (insertErr || !newJob) {
    if (insertErr) console.error("[remix] insert failed", insertErr.message);
    return NextResponse.json({ error: "Could not start the remix — please try again" }, { status: 500 });
  }

  // 4. Enqueue. Worker pipeline runs the full score → render flow; the
  //    score temperature variance + the new job_id means moments will be
  //    different from the original.
  try {
    await videoQueue.add(
      "ingest",
      {
        jobId: newJob.id,
        userId: user.id,
        sourceType: srcJob.source_type as "upload" | "youtube" | "tiktok_url",
        sourceUrl: (srcJob.source_url as string | null) ?? undefined,
        storagePath: (srcJob.storage_path as string | null) ?? undefined,
        niche: (srcJob.niche as string | null) ?? "motivation",
        language: (srcJob.language as string | null) ?? "en",
      },
      { jobId: newJob.id, attempts: 3, backoff: { type: "exponential", delay: 5000 } },
    );
  } catch {
    await svc
      .from("video_jobs")
      .update({ status: "failed", error_message: "Could not start the remix — please try again" })
      .eq("id", newJob.id);
    return NextResponse.json({ error: "Could not enqueue remix, please try again" }, { status: 503 });
  }

  return NextResponse.json({ jobId: newJob.id });
}
