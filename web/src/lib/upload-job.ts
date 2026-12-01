import { z } from "zod";
import { videoQueue } from "@/lib/queue";

/**
 * Options the app sends with an uploaded source, for both the multipart route
 * (/api/jobs/upload) and the direct-to-storage route
 * (/api/jobs/direct-upload/complete). Unknown values fall back to the niche
 * template's defaults instead of failing the request.
 */
export const UploadJobOptions = z.object({
  niche: z.string().trim().min(2).max(40).catch("motivation"),
  language: z.string().trim().min(2).max(8).catch("en"),
  prompt: z.string().trim().max(280).optional().catch(undefined),
  captionStyle: z.enum(["bold-pop", "clean", "neon", "hype", "minimal"]).optional().catch(undefined),
  aspect: z.enum(["9:16", "1:1", "16:9"]).optional().catch(undefined),
  thumbnailStyle: z.enum(["mrbeast", "cinematic", "minimal"]).optional().catch(undefined),
  title: z.string().trim().max(200).optional().catch(undefined),
});
export type UploadJobOptions = z.infer<typeof UploadJobOptions>;

/** BullMQ priority bands, the same as api/jobs/route.ts: lower runs first. */
export function queuePriorityForTier(tier: string | undefined): number {
  switch (tier) {
    case "agency": return 1;
    case "pro": return 5;
    case "starter": return 10;
    default: return 100;
  }
}

// The service client's query builder, loosely typed: the routes pass the real
// Supabase client and the tests a small fake.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Svc = any;

export type StartResult =
  | { ok: true; jobId: string }
  | { ok: false; status: number; error: string; code: string };

/**
 * Insert the video_jobs row for a stored upload and queue it. On a queue
 * failure the row is marked failed (so the app does not poll a stuck
 * "queued" job forever) and the stored object is removed.
 */
export async function startUploadJob(
  svc: Svc,
  args: { userId: string; path: string; opts: UploadJobOptions; bucket?: string },
): Promise<StartResult> {
  const bucket = args.bucket ?? "clipforge-videos-raw";
  const { opts } = args;
  const { data: job, error } = await svc
    .from("video_jobs")
    .insert({
      user_id: args.userId,
      source_type: "upload",
      storage_path: args.path,
      title: opts.title || args.path.split("/").pop(),
      niche: opts.niche,
      language: opts.language,
      clip_prompt: opts.prompt || null,
      caption_style: opts.captionStyle ?? null,
      aspect_ratio: opts.aspect ?? null,
      status: "queued",
    })
    .select("id")
    .single();
  if (error || !job) {
    console.error("[upload-job] insert failed", error?.message);
    return { ok: false, status: 500, error: "We could not start the job. Please try again in a minute.", code: "db" };
  }

  const { data: profile } = await svc.from("profiles").select("tier").eq("id", args.userId).maybeSingle();
  const priority = queuePriorityForTier((profile?.tier as string | undefined) ?? "free");

  try {
    await videoQueue.add(
      "ingest",
      {
        jobId: job.id,
        userId: args.userId,
        sourceType: "upload",
        storagePath: args.path,
        niche: opts.niche,
        language: opts.language,
        clipPrompt: opts.prompt || undefined,
        captionStyle: opts.captionStyle,
        aspect: opts.aspect,
        thumbnailStyle: opts.thumbnailStyle,
      },
      { jobId: job.id, attempts: 3, backoff: { type: "exponential", delay: 5000 }, priority },
    );
  } catch {
    await svc
      .from("video_jobs")
      .update({ status: "failed", error_message: "Could not start the job — please try again" })
      .eq("id", job.id);
    await svc.storage.from(bucket).remove([args.path]).then(() => {}, () => {});
    return { ok: false, status: 503, error: "Could not enqueue job, please try again", code: "queue" };
  }
  return { ok: true, jobId: job.id as string };
}
