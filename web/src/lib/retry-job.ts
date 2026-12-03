import { z } from "zod";
import type { VideoJob } from "@/lib/supabase/types";
import { isYouTubeSourceUrl, YOUTUBE_BLOCKED_MESSAGE } from "@/lib/source-url";
import { isOwnedStoragePath, normaliseSourceUrl } from "@/lib/security";

/** Said when a job's stored file is not one its user could have started it with. */
export const SOURCE_NOT_ALLOWED_MESSAGE = "This video's source can't be used again. Upload the file to start a new job.";

/** Said when a job's link is not one POST /api/jobs (and the worker) would take: link advice, not "upload". */
export const LINK_NOT_ALLOWED_MESSAGE = "This link can't be used again. Start a new project with the video's TikTok link.";

/** Said when a clip came from a description (prompt to video): there is no source video to cut again. */
export const GENERATED_NOT_REMIXABLE_MESSAGE =
  "This clip was made from a description, so there is no source video to remix. Make a new video instead.";

/** Said when a generate job's stored prompt is over POST /api/generate's limit. */
export const PROMPT_TOO_LONG_MESSAGE =
  "This video's description is longer than 500 characters, so it can't be made again. Start a new one with a shorter description.";

/** Said when a generate job's stored settings are not ones POST /api/generate accepts. */
export const SETTINGS_NOT_ALLOWED_MESSAGE = "This video's settings can't be used again. Start a new one.";

/**
 * The limits of the routes that create jobs, applied again to a stored row before it is queued:
 * the row is the user's to write until migration 0034 is applied (policy "job self insert"), and its
 * prompt, niche and language reach paid model calls (security round 2026-12-03, as reviewed).
 * POST /api/generate: prompt 3-500 characters, at most 8 attachments, these aspects and themes.
 * POST /api/jobs and the upload routes (lib/upload-job.ts): niche 2-40 and language 2-8 characters;
 * anything else falls back to the default, as the upload routes do, so an old row still retries.
 */
const MAX_PROMPT = 500;
const MIN_PROMPT = 3;
const MAX_ASSETS = 8;
const ASPECTS: ReadonlySet<string> = new Set(["9:16", "1:1", "16:9"]);
const THEMES: ReadonlySet<string> = new Set(["midnight", "sunrise", "mono", "candy", "editorial"]);
const Niche = z.string().trim().min(2).max(40).catch("motivation");
const Language = z.string().trim().min(2).max(8).catch("en");

/** A stored niche within POST /api/jobs's limits (2-40 characters), else the default. */
export const nicheToQueue = (niche: unknown): string => Niche.parse(niche);
/** A stored language within POST /api/jobs's limits (2-8 characters), else "en". */
export const languageToQueue = (language: unknown): string => Language.parse(language);

export type QueueableSource =
  | { ok: true; storagePath?: string; sourceUrl?: string }
  | { ok: false; error: string };

/**
 * May this job's source be queued again for its user, and in what form? A "try again" and a "remix"
 * used to queue whatever the job row said, and the row is the user's to write: video_jobs has the
 * policy "job self insert" (any storage_path or source_url, as long as user_id is theirs) and a
 * clip's job_id can be rewritten (policy "clip self update"). That queued another account's private
 * upload (downloaded with the service role), or any link at all past POST /api/jobs's YouTube/TikTok
 * allow-list, straight to yt-dlp on our server, where a value starting with "-" is one of its
 * options (security round 2026-12-03, C1/C2). So: an upload must be a file in the user's own folder,
 * a link must be one POST /api/jobs would accept, and it is queued in the same normalised form that
 * route stores (trimmed, WHATWG href: lib/security.ts normaliseSourceUrl), the one the worker takes.
 */
export function queueableSource(job: Pick<VideoJob, "source_type" | "source_url" | "storage_path">, userId: string): QueueableSource {
  if (job.source_type === "upload") {
    return typeof job.storage_path === "string" && isOwnedStoragePath(job.storage_path, userId)
      ? { ok: true, storagePath: job.storage_path }
      : { ok: false, error: SOURCE_NOT_ALLOWED_MESSAGE };
  }
  if (job.source_type === "generate") return { ok: false, error: GENERATED_NOT_REMIXABLE_MESSAGE };
  const sourceUrl = normaliseSourceUrl(job.source_url);
  return sourceUrl ? { ok: true, sourceUrl } : { ok: false, error: LINK_NOT_ALLOWED_MESSAGE };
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
    // POST /api/generate's limits (MAX_PROMPT above): the prompt goes to the paid planner before
    // anything can fail, and the stored row is the user's to write until 0034 is applied.
    const prompt = typeof job.clip_prompt === "string" ? job.clip_prompt.trim() : "";
    if (prompt.length < MIN_PROMPT) {
      return { queue: null, error: "This video has no prompt to rebuild from. Start a new one." };
    }
    if (prompt.length > MAX_PROMPT) return { queue: null, error: PROMPT_TOO_LONG_MESSAGE };
    if (job.aspect_ratio != null && !ASPECTS.has(job.aspect_ratio)) return { queue: null, error: SETTINGS_NOT_ALLOWED_MESSAGE };
    if ((job.source_asset_paths ?? []).length > MAX_ASSETS) return { queue: null, error: SETTINGS_NOT_ALLOWED_MESSAGE };
    return {
      queue: "generate",
      payload: {
        jobId: job.id,
        userId: job.user_id,
        prompt,
        // The clips the person attached. Without these a retry silently
        // returns a different video with their footage missing. Only files in
        // their own folder (the row is theirs to write; the worker checks too).
        assetPaths: (job.source_asset_paths ?? []).filter((p) => isOwnedStoragePath(p, job.user_id)),
        aspect: job.aspect_ratio ?? undefined,
        // The look was their choice. It survives on the plan when the job got
        // far enough to write one (and is one of the five themes); otherwise
        // the model picks again, which is what happened the first time too.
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

  const source = queueableSource(job, job.user_id);
  if (!source.ok) return { queue: null, error: source.error };
  return {
    queue: "video",
    payload: {
      jobId: job.id,
      userId: job.user_id,
      sourceType: job.source_type,
      sourceUrl: source.sourceUrl,
      storagePath: source.storagePath,
      niche: nicheToQueue(job.niche),
      language: languageToQueue(job.language),
    },
    options: { attempts: 3, backoffDelay: 5000 },
  };
}

function themeFromPlan(plan: unknown): string | undefined {
  if (typeof plan !== "object" || plan === null) return undefined;
  const theme = (plan as { theme?: unknown }).theme;
  return typeof theme === "string" && THEMES.has(theme) ? theme : undefined;
}

function narrationFromPlan(plan: unknown): boolean {
  if (typeof plan !== "object" || plan === null) return false;
  const v = (plan as { voiceover?: { text?: unknown } }).voiceover;
  return typeof v?.text === "string" && v.text.trim().length > 0;
}
