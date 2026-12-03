import type { VideoJob } from "@/lib/supabase/types";
import { isYouTubeSourceUrl, YOUTUBE_BLOCKED_MESSAGE } from "@/lib/source-url";
import { isAllowedSourceUrl, isOwnedStoragePath } from "@/lib/security";

/** Said when a job's stored source is not one its user could have started it with. */
export const SOURCE_NOT_ALLOWED_MESSAGE = "This video's source can't be used again. Upload the file to start a new job.";

/**
 * May this job's source be queued again for its user? A "try again" and a "remix" used to queue
 * whatever the job row said, and the row is the user's to write: video_jobs has the policy "job self
 * insert" (any storage_path or source_url, as long as user_id is theirs) and a clip's job_id can be
 * rewritten (policy "clip self update"). That queued another account's private upload (downloaded
 * with the service role), or any link at all past POST /api/jobs's YouTube/TikTok allow-list, straight
 * to yt-dlp on our server, where a value starting with "-" is one of its options (security round
 * 2026-12-03, C1/C2). So: an upload must be a file in the user's own folder, a link must be one
 * POST /api/jobs would accept. The worker checks the same before it fetches anything.
 */
export function remixableSource(job: Pick<VideoJob, "source_type" | "source_url" | "storage_path">, userId: string): boolean {
  if (job.source_type === "upload") return typeof job.storage_path === "string" && isOwnedStoragePath(job.storage_path, userId);
  return typeof job.source_url === "string" && isAllowedSourceUrl(job.source_url);
}

/**
 * Decides how a failed job should be re-run.
 *
 * Two pipelines write to video_jobs and they have different queues, different
 * payloads and different retry economics. Retrying a generate job on the
 * clipping queue sent it to a worker looking for a source video to cut up; it
 * found a null storage_path, failed again, and the prompt was never passed
 * along at all. The person pressed "try again" and got the same failure twice.
 *
 * Lives here rather than in the route because a Next.js `route.ts` may only
 * export request handlers — and because a branch this consequential should be
 * testable without standing up Supabase and Redis.
 */

export type RetryPlan =
  | { queue: "generate"; payload: GenerateRetryPayload; options: RetryOptions }
  | { queue: "video"; payload: ClipRetryPayload; options: RetryOptions }
  | { queue: null; error: string };

type RetryOptions = { attempts: number; backoffDelay: number };

type GenerateRetryPayload = {
  jobId: string;
  userId: string;
  prompt: string;
  assetPaths: string[];
  aspect?: string;
  theme?: string;
  narration: boolean;
};

type ClipRetryPayload = {
  jobId: string;
  userId: string;
  sourceType: string;
  sourceUrl?: string;
  storagePath?: string;
  niche: string;
  language: string;
};

/** Enough of a job row to decide. Kept narrow so the tests stay readable. */
export type RetryableJob = Pick<
  VideoJob,
  | "id"
  | "user_id"
  | "source_type"
  | "source_url"
  | "storage_path"
  | "niche"
  | "language"
  | "clip_prompt"
  | "aspect_ratio"
  | "source_asset_paths"
  | "scene_plan"
>;

export function planRetry(job: RetryableJob): RetryPlan {
  // A YouTube link fails again on our servers: say so instead of queueing it.
  // The URL decides, not source_type: TikTok links were once saved as "youtube".
  if (isYouTubeSourceUrl(job.source_url ?? "")) {
    return { queue: null, error: YOUTUBE_BLOCKED_MESSAGE };
  }
  if (job.source_type === "generate") {
    if (!job.clip_prompt?.trim()) {
      return { queue: null, error: "This video has no prompt to rebuild from. Start a new one." };
    }
    return {
      queue: "generate",
      payload: {
        jobId: job.id,
        userId: job.user_id,
        prompt: job.clip_prompt,
        // The clips the person attached. Without these a retry silently
        // returns a different video with their footage missing. Only files in
        // their own folder (the row is theirs to write; the worker checks too).
        assetPaths: (job.source_asset_paths ?? []).filter((p) => isOwnedStoragePath(p, job.user_id)),
        aspect: job.aspect_ratio ?? undefined,
        // The look was their choice. It survives on the plan when the job got
        // far enough to write one; otherwise the model picks again, which is
        // what happened the first time too.
        theme: themeFromPlan(job.scene_plan),
        // Narration is priced (lib/credit-pricing). The choice survives only
        // on a plan that got far enough to carry a voiceover; otherwise the
        // retry is the 1-credit video without one, never a surprise charge.
        narration: narrationFromPlan(job.scene_plan),
      },
      // Two attempts, not three: a render that failed once usually failed for
      // a reason retrying will not fix, and every attempt costs real CPU.
      options: { attempts: 2, backoffDelay: 8000 },
    };
  }

  if (!remixableSource(job, job.user_id)) {
    return { queue: null, error: SOURCE_NOT_ALLOWED_MESSAGE };
  }
  return {
    queue: "video",
    payload: {
      jobId: job.id,
      userId: job.user_id,
      sourceType: job.source_type,
      sourceUrl: job.source_url ?? undefined,
      storagePath: job.storage_path ?? undefined,
      niche: job.niche ?? "motivation",
      language: job.language ?? "en",
    },
    options: { attempts: 3, backoffDelay: 5000 },
  };
}

function themeFromPlan(plan: unknown): string | undefined {
  if (typeof plan !== "object" || plan === null) return undefined;
  const theme = (plan as { theme?: unknown }).theme;
  return typeof theme === "string" ? theme : undefined;
}

function narrationFromPlan(plan: unknown): boolean {
  if (typeof plan !== "object" || plan === null) return false;
  const v = (plan as { voiceover?: { text?: unknown } }).voiceover;
  return typeof v?.text === "string" && v.text.trim().length > 0;
}
