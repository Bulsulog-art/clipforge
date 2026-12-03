import type { VideoJob } from "@/lib/supabase/types";
import { isYouTubeSourceUrl, YOUTUBE_BLOCKED_MESSAGE } from "@/lib/source-url";
import { isAllowedSourceUrl, isOwnedStoragePath } from "@/lib/security";

/**
 * A row's source is not one its owner could have created through our routes:
 * a storage path outside their folder (or with an encoded "..") or a link that
 * is not an allowed TikTok/YouTube URL. Such a row is never queued (CF-SEC-2).
 */
export const UNSAFE_SOURCE_MESSAGE = "This job can't be retried. Upload the video again.";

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
    if ((job.source_asset_paths ?? []).some((p) => !isOwnedStoragePath(p, job.user_id))) {
      return { queue: null, error: UNSAFE_SOURCE_MESSAGE };
    }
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
        // returns a different video with their footage missing.
        assetPaths: job.source_asset_paths ?? [],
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

  if (job.source_type === "upload") {
    if (!job.storage_path || !isOwnedStoragePath(job.storage_path, job.user_id)) {
      return { queue: null, error: UNSAFE_SOURCE_MESSAGE };
    }
  } else {
    const url = job.source_url ?? "";
    if (!isAllowedSourceUrl(url) || url.trim().startsWith("-")) {
      return { queue: null, error: UNSAFE_SOURCE_MESSAGE };
    }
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
