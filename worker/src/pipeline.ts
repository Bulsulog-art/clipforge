import path from "node:path";
import { loadBranding } from "./steps/branding-logo.js";
import { MAX_CLIP_SEC, isWholeVideoSource, processWindowSec, tooShortError, wholeVideoMoment } from "./source-limits.js";
import fs from "node:fs/promises";
import os from "node:os";
import { logger } from "./logger.js";
import { supabase } from "./supabase.js";
import { downloadSource, SourceBlockedError, SourceDownloadError, SourceNotAllowedError } from "./steps/download.js";
import { owedFor } from "./lib/credit-ledger.js";
import { isOwnStoragePath } from "./lib/clipforge-ownership.js";
import { transcribe } from "./steps/transcribe.js";
import { extractAudio } from "./steps/extract-audio.js";
import { selectMoments } from "./steps/select-moments.js";
import type { Moment } from "./steps/score.js";
import { remotionHookEnabled, renderHookOverlay } from "./steps/hook-overlay.js";
import { hookBand } from "./remotion/HookOverlay.js";
import { renderClip } from "./steps/render.js";
import { generateThumbnail } from "./steps/thumbnail.js";
import { pickTrack, downloadTrack, type MusicTrack } from "./steps/bg-music.js";
import { detectFaces, faceCropOffset } from "./steps/reframe.js";
import { resolveAspect } from "./aspect.js";
import { resolveNicheTemplate } from "./niche-templates.js";
import { getWinningHooks } from "./jobs/winning-patterns.js";
import { sendPush } from "./push.js";
import { outOfCreditsMessage } from "./credits-copy.js";
import { clipJobCredits, longSourceCreditsMessage } from "./credit-pricing.js";

type Payload = {
  jobId: string;
  userId: string;
  sourceType: "upload" | "youtube" | "tiktok_url";
  sourceUrl?: string;
  storagePath?: string;
  niche?: string;
  language?: string;
  /**
   * Optional ClipAnything-style brief. When set, scoreMoments only keeps
   * clips matching the user's request ("every time I mention pricing").
   */
  clipPrompt?: string;
  /** Caption style id (bold-pop | clean | neon | hype | minimal). */
  captionStyle?: string;
  /** Output aspect: 9:16 (default) | 1:1 | 16:9. */
  aspect?: string;
  /**
   * User-picked thumbnail style. Switches the FFmpeg compose recipe in
   * `generateThumbnail`. Default `mrbeast` matches the prior behaviour.
   */
  thumbnailStyle?: "mrbeast" | "cinematic" | "minimal";
};

const STAGE_RANGES = {
  queued:        [0, 5],
  transcribing:  [5, 35],
  scoring:       [35, 50],
  rendering:     [50, 98],
  ready:         [100, 100],
} as const;

type Stage = keyof typeof STAGE_RANGES;

async function setProgress(jobId: string, stage: Stage, fraction = 0, extra: Record<string, unknown> = {}) {
  const [lo, hi] = STAGE_RANGES[stage];
  const pct = Math.min(hi, Math.max(lo, Math.round(lo + (hi - lo) * fraction)));
  await supabase.from("video_jobs").update({ status: stage, progress: pct, ...extra }).eq("id", jobId);
}

async function setFailed(jobId: string, message: string) {
  await supabase
    .from("video_jobs")
    .update({ status: "failed", progress: 0, error_message: message.slice(0, 1000) })
    .eq("id", jobId);
}

async function getProfile(userId: string) {
  const { data } = await supabase
    .from("profiles")
    .select("tier, credits_balance, watermark_enabled")
    .eq("id", userId)
    .single();
  return data as { tier: string; credits_balance: number; watermark_enabled: boolean } | null;
}

async function consumeCredits(userId: string, amount: number, reason: string, reference: string) {
  const { data, error } = await supabase.rpc("consume_credits", {
    p_user_id: userId,
    p_amount: amount,
    p_reason: reason,
    p_reference: reference,
  });
  if (error) {
    if (error.code === "P0001") throw new Error("insufficient_credits");
    throw error;
  }
  return data as number;
}

/**
 * POST /api/jobs's limits on the two job fields that come straight from a stored row ("try again",
 * remix): the niche reaches the scoring system prompt and the language the transcriber. A row is
 * its user's to write until migration 0034 is applied, and the legacy multipart upload never bounded
 * them, so they are cut to 40 and 8 characters here (security round 2026-12-03, as reviewed).
 */
export function withInputLimits(p: Payload): Payload {
  const clamp = (v: unknown, max: number) => {
    const t = typeof v === "string" ? v.trim().slice(0, max) : "";
    return t.length >= 2 ? t : undefined;
  };
  return { ...p, niche: clamp(p.niche, 40), language: clamp(p.language, 8) ?? "en" };
}

/**
 * Credits this clips job still has to give back (its id and its ":length" part); see owedFor.
 * Granted whatever happened before security round 2026-12-03, which minted a credit when the
 * charge itself had failed and refunded twice after the stuck-job reaper.
 */
const owedForJob = (jobId: string) => owedFor([jobId, `${jobId}:length`]);

export async function runVideoPipeline(p: Payload) {
  p = withInputLimits(p);
  // The upfront credit is held for this job (charged now, or by an earlier run of it).
  let upfrontHeld = false;
  // Credits taken beyond the upfront one (a source longer than 15 minutes);
  // refunded with it if the job fails.
  let extraCharged = 0;
  const work = await fs.mkdtemp(path.join(os.tmpdir(), `cf-${p.jobId}-`));
  // Niche template = the smart defaults for any axis the user didn't pick.
  const tpl = resolveNicheTemplate(p.niche);
  logger.info({ jobId: p.jobId, work, niche: p.niche }, "pipeline start");

  try {
    const profile = await getProfile(p.userId);
    if (!profile) throw new Error("profile not found");

    // Reserve 1 credit upfront so we don't burn API costs on an empty wallet.
    try {
      await consumeCredits(p.userId, 1, "video processing", p.jobId);
      upfrontHeld = true;
    } catch (e) {
      if ((e as Error).message === "insufficient_credits") {
        // Shown to the user as the job's error. It used to promise "10 credits/week"
        // (Plus gives 30) and told paying members they had used their *free* clip.
        throw new Error(outOfCreditsMessage(profile.tier));
      }
      throw e;
    }

    const watermark = profile.tier === "free" || profile.watermark_enabled !== false;
    const aiThumbnails = profile.tier === "starter" || profile.tier === "pro" || profile.tier === "agency";
    const maxSourceSec = profile.tier === "free" ? 300 : 5400; // 5 min free, 90 min paid

    // Resolve custom branding (Plus only). If the user set a logo, download
    // it once for the whole job and pass it to every renderClip call —
    // overlays as a corner watermark instead of the default outro.
    // The logo must be the user's own branding file (lib/branding-path.ts isOwnBrandingLogoPath, checked in steps/branding-logo.ts loadBranding).
    const brandingArgs = profile.tier !== "free" ? await loadBranding(supabase, p, work) : undefined;

    await setProgress(p.jobId, "transcribing", 0);
    const local = await downloadSource(p, work);
    logger.info({ jobId: p.jobId, dur: local.durationSec, title: local.title }, "downloaded");

    const tooShort = tooShortError(local.durationSec);
    if (tooShort) throw new Error(tooShort);

    // Free accounts: the first 5 minutes of a longer source are clipped
    // instead of refusing the whole video (source-limits.ts).
    const windowSec = processWindowSec(local.durationSec, maxSourceSec, profile.tier === "free");
    if (windowSec === null) {
      throw new Error(`Source video is too long (${Math.round(local.durationSec / 60)} min). Max 90 min.`);
    }
    const trimmed = windowSec < local.durationSec;

    // One credit per started 15 minutes processed (credit-pricing.ts); the
    // first was taken up front. Checked before anything paid runs.
    const extra = clipJobCredits(windowSec) - 1;
    if (extra > 0) {
      try {
        // Own reference: consume_credits is idempotent per reference.
        await consumeCredits(p.userId, extra, "video processing (long source)", `${p.jobId}:length`);
        extraCharged = extra;
      } catch (e) {
        if ((e as Error).message === "insufficient_credits") {
          throw new Error(longSourceCreditsMessage(windowSec, extra + 1));
        }
        throw e;
      }
    }

    await supabase
      .from("video_jobs")
      .update({ duration_seconds: Math.round(local.durationSec), title: local.title })
      .eq("id", p.jobId);

    await setProgress(p.jobId, "transcribing", 0.4);
    // Transcribe from a small extracted audio track (falls back to the full
    // source on failure) so we don't buffer a multi-GB video in memory.
    const audioPath = await extractAudio(local.path, work, trimmed ? { maxSec: windowSec } : {});
    const transcript = await transcribe(audioPath, p.language ?? "en");
    await supabase.from("video_jobs").update({ transcript }).eq("id", p.jobId);
    logger.info({ jobId: p.jobId, words: transcript.words.length }, "transcribed");

    await setProgress(p.jobId, "scoring", 0);
    // A source under the 25 s clip minimum becomes one captioned clip of the
    // whole video (no selection call, source-limits.ts). A short source where
    // selection finds nothing gets the same, so a first job still ends with
    // something to watch.
    let moments: Moment[];
    if (isWholeVideoSource(local.durationSec)) {
      moments = [wholeVideoMoment(local.durationSec, transcript, p.niche)];
      logger.info({ jobId: p.jobId, dur: local.durationSec }, "short source: one whole-video clip");
    } else {
      // Closed learning loop: bias scoring toward what already works for this
      // creator. Best-effort — returns [] for new users, never blocks scoring.
      const winningHooks = await getWinningHooks(p.userId);
      // Claude picks and grades the spans (steps/select-moments.ts); the spend
      // guard, a provider error or an unusable reply falls back to the
      // deterministic selector, so this step never fails the job.
      const selection = await selectMoments({
        transcript,
        niche: p.niche ?? "default",
        maxClips: 12,
        minSec: 25,
        maxSec: 70,
        userId: p.userId,
        userPrompt: p.clipPrompt,
        winningHooks,
      });
      // A free account's long source: only moments inside the window it paid for.
      moments = selection.moments.filter((m) => !trimmed || m.end <= windowSec + 0.5);
      logger.info(
        { jobId: p.jobId, source: selection.source, model: selection.model, fallback: selection.fallbackReason, estimateUsd: selection.estimateUsd, spentUsd: selection.spentUsd },
        "moments selected",
      );
      if (moments.length === 0 && local.durationSec <= MAX_CLIP_SEC) {
        moments = [wholeVideoMoment(local.durationSec, transcript, p.niche)];
      }
    }
    if (moments.length === 0) {
      throw new Error("No viral moments found. Try a longer or more dynamic source video.");
    }
    logger.info({ jobId: p.jobId, moments: moments.length }, "scored");

    // Resolve a single BG music track for the whole job so all clips share the
    // same sonic identity. Free tier always gets music (brand recall); Plus
    // respects the per-job toggle.
    const { data: jobRow } = await supabase
      .from("video_jobs")
      .select("bg_music_enabled, bg_music_mood")
      .eq("id", p.jobId)
      .single();
    // Global kill switch — set BG_MUSIC_ENABLED_GLOBAL=false in Coolify worker
    // env until real CC0 tracks are uploaded. Default is OFF so the procedural
    // sine-pad seed catalog never reaches the reviewer's ears.
    const musicGlobalEnabled = process.env.BG_MUSIC_ENABLED_GLOBAL === "true";
    const jobMusicEnabled = profile.tier === "free"
      ? true
      : (jobRow?.bg_music_enabled as boolean | null) !== false;
    const musicEnabled = musicGlobalEnabled && jobMusicEnabled;
    let pickedTrack: MusicTrack | null = null;
    let pickedTrackPath: string | null = null;
    if (musicEnabled) {
      try {
        // Average clip length is bounded by score.ts (25–70s). Use the longest
        // moment as the target so the track is long enough to never need a loop.
        const target = Math.max(...moments.map((m) => m.end - m.start));
        pickedTrack = await pickTrack({
          niche: p.niche ?? "default",
          durationSec: target,
          mood: (jobRow?.bg_music_mood as string | null) ?? tpl.musicMood,
        });
        if (pickedTrack) {
          const dl = await downloadTrack(pickedTrack, work);
          pickedTrackPath = dl?.localPath ?? null;
          logger.info(
            { jobId: p.jobId, track: pickedTrack.name, mood: pickedTrack.mood, file: !!pickedTrackPath },
            pickedTrackPath ? "bg music ready" : "bg music track row found but file missing — skipping",
          );
        } else {
          logger.info({ jobId: p.jobId, niche: p.niche }, "no bg music track matched — skipping");
        }
      } catch (e) {
        logger.warn({ jobId: p.jobId, err: (e as Error).message }, "bg music selection failed — rendering without music");
      }
    }

    await setProgress(p.jobId, "rendering", 0);

    for (let i = 0; i < moments.length; i++) {
      const m = moments[i];
      try {
        // Keep the speaker in the vertical frame instead of always cropping the
        // middle of a landscape shot. No face / no detector → centre crop.
        const out = resolveAspect(p.aspect);
        const faces = await detectFaces({ sourcePath: local.path, clipStartSec: m.start, clipEndSec: m.end });
        const faceCropX = faces
          ? faceCropOffset({ srcW: faces.width, srcH: faces.height, outW: out.w, outH: out.h, centresSrcX: faces.centres })
          : undefined;
        logger.info({ jobId: p.jobId, clip: i, faces: faces?.centres.length ?? null, faceCropX }, "reframe");

        // Optional Remotion hook card (CLIPFORGE_REMOTION_HOOK=true); null keeps the ASS hook.
        let hookOverlay: { path: string; y: number } | null = null;
        if (remotionHookEnabled() && m.hook && !("wholeVideo" in m)) {
          const top = faceCropX != null;
          const overlayPath = await renderHookOverlay({ text: m.hook, emphasis: m.keywords, top, width: out.w, height: out.h, workDir: work, index: i });
          if (overlayPath) hookOverlay = { path: overlayPath, y: hookBand(out.w, out.h, top ? "top" : "upper").y };
        }

        const render = await renderClip({
          userId: p.userId,
          jobId: p.jobId,
          sourcePath: local.path,
          index: i,
          // A whole-video clip carries no burned-in hook (source-limits.ts).
          moment: "wholeVideo" in m ? { ...m, hook: "" } : m,
          transcript,
          niche: p.niche ?? "default",
          captionStyle: p.captionStyle ?? tpl.captionStyle,
          aspect: p.aspect,
          faceCropX,
          // Off by default — flip JUMPCUT_ENABLED=true to render-test silence removal.
          jumpCut: process.env.JUMPCUT_ENABLED === "true",
          workDir: work,
          // When custom branding is set, suppress the default outro/wordmark
          // so the user's logo isn't fighting our own.
          watermark: watermark && !brandingArgs,
          branding: brandingArgs,
          bgMusicPath: pickedTrackPath,
          hookOverlay,
        });

        // Mr.Beast-style thumbnail (CPU only — free) — replaces basic peak-frame thumb
        let thumbnailPath = render.thumbnailPath;
        try {
          const thumb = await generateThumbnail({
            userId: p.userId,
            jobId: p.jobId,
            clipIndex: i,
            videoPath: render.renderedFilePath,
            hook: m.hook ?? "",
            niche: p.niche ?? "default",
            durationSec: render.durationSec,
            workDir: work,
            style: p.thumbnailStyle ?? tpl.thumbnailStyle,
          });
          thumbnailPath = thumb.storagePath;
        } catch (e) {
          logger.warn({ err: (e as Error).message, clip: i }, "thumbnail generation failed — keeping fallback");
        }

        // cleanup local mp4 only after thumbnail is built
        await fs.unlink(render.renderedFilePath).catch(() => {});

        await supabase.from("clips").insert({
          job_id: p.jobId,
          user_id: p.userId,
          index_in_job: i,
          start_seconds: m.start,
          end_seconds: m.end,
          viral_score: m.score,
          hook: m.hook,
          caption: m.caption,
          hashtags: m.hashtags,
          storage_path: render.storagePath,
          thumbnail_path: thumbnailPath,
          duration_seconds: render.durationSec,
          aspect_ratio: "9:16",
          status: "ready",
          bg_music_track_id: pickedTrackPath ? pickedTrack?.id ?? null : null,
        });
        logger.info({ jobId: p.jobId, clip: i }, "clip rendered");
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        logger.error({ jobId: p.jobId, clip: i, error: msg }, "clip render failed — skipping");
        await supabase.from("clips").insert({
          job_id: p.jobId,
          user_id: p.userId,
          index_in_job: i,
          start_seconds: m.start,
          end_seconds: m.end,
          viral_score: m.score,
          hook: m.hook,
          caption: m.caption,
          hashtags: m.hashtags,
          aspect_ratio: "9:16",
          status: "failed",
        });
      }
      await setProgress(p.jobId, "rendering", (i + 1) / moments.length);
    }

    await setProgress(p.jobId, "ready", 1, { finished_at: new Date().toISOString() });
    logger.info({ jobId: p.jobId, clips: moments.length }, "pipeline ready");

    // Push notification — include the top clip's thumbnail so the alert
    // renders as a rich notification (image inline + larger expansion).
    try {
      const thumbnailUrl = await pickThumbnailForJob(p.jobId, p.userId);
      await sendPush(p.userId, {
        title: "Your clips are ready! 🎬",
        body: `${moments.length} viral clip${moments.length === 1 ? "" : "s"} just dropped. Tap to share.`,
        data: { jobId: p.jobId, kind: "job_ready" },
        attachmentUrl: thumbnailUrl,
      });
    } catch (e) {
      logger.warn({ err: (e as Error).message }, "push notify failed");
    }

    // Low-credit warning
    try {
      const { data: post } = await supabase
        .from("profiles")
        .select("credits_balance, tier")
        .eq("id", p.userId)
        .single();
      const balance = (post?.credits_balance as number) ?? 0;
      if (balance > 0 && balance <= 2) {
        await sendPush(p.userId, {
          title: "Only " + balance + " credit" + (balance === 1 ? "" : "s") + " left",
          body:
            post?.tier === "free"
              ? "Get Plus to keep clipping without a watermark."
              : "Add a credit pack from Billing or the app any time.",
          data: { kind: "low_credits" },
        });
      }
    } catch (e) {
      logger.warn({ err: (e as Error).message }, "low credit check failed");
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    logger.error({ jobId: p.jobId, err: message }, "pipeline failed");
    // A platform block is not a crash — it is a situation the user can act on.
    // Store the plain instruction instead of a yt-dlp stack trace, which reads
    // like the app is broken and is the fastest way to lose a first-time user.
    const userFacing = e instanceof SourceBlockedError || e instanceof SourceDownloadError || e instanceof SourceNotAllowedError ? e.userMessage : message;
    await setFailed(p.jobId, userFacing);

    // Refund what the job still holds, never more (owedForJob): nothing when the charge failed or
    // the reaper already gave it back. An unreadable ledger falls back to what this run itself
    // knows it holds, which can never be a credit that was not taken.
    const owed = await owedForJob(p.jobId);
    const upfront = owed === null ? (upfrontHeld ? 1 : 0) : Math.min(1, owed);
    const extra = owed === null ? extraCharged : Math.max(0, owed - upfront);
    if (upfront > 0) {
      await supabase.rpc("grant_credits", {
        p_user_id: p.userId,
        p_amount: upfront,
        p_kind: "admin_grant",
        p_reason: "pipeline failure refund",
        p_reference: p.jobId,
      }).then(() => {}, () => {});
    }
    if (extra > 0) {
      await supabase.rpc("grant_credits", {
        p_user_id: p.userId,
        p_amount: extra,
        p_kind: "admin_grant",
        p_reason: "pipeline failure refund (long source)",
        p_reference: `${p.jobId}:length`,
      }).then(() => {}, () => {});
    }

    throw e;
  } finally {
    void fs.rm(work, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Pick a thumbnail to embed in the "your clips are ready" push notification.
 * Prefer the highest viral_score clip with a thumbnail_path; sign that path
 * for 24h. Returns undefined if no thumb is available — sendPush will then
 * fall back to a plain text alert.
 *
 * Only the job owner's own clip rows, and only a path in the owner's folder (security round
 * 2026-12-03, as reviewed): clips rows are writable by their user until migration 0034 is applied
 * (job_id, status, viral_score, thumbnail_path), and this read ignores row-level security, so a row
 * of the attacker's pointed at their running job with thumbnail_path = another account's
 * "<uid>/<job>/clip-0.mp4" had that private rendered video signed for 24 hours and pushed to the
 * attacker's phone as the notification attachment. Signed from clipforge-thumbnails, where the
 * thumbnails are (render.ts, thumbnail.ts): from the rendered-videos bucket the real thumbnail was
 * never found, so the rich notification never had its image.
 */
export async function pickThumbnailForJob(jobId: string, userId: string): Promise<string | undefined> {
  const { data: clip } = await supabase
    .from("clips")
    .select("thumbnail_path")
    .eq("job_id", jobId)
    .eq("user_id", userId)
    .eq("status", "ready")
    .not("thumbnail_path", "is", null)
    .order("viral_score", { ascending: false })
    .limit(1)
    .maybeSingle();
  const thumbPath = clip?.thumbnail_path as string | undefined;
  if (!thumbPath || !isOwnStoragePath(thumbPath, userId)) return undefined;

  const { data: signed } = await supabase.storage
    .from("clipforge-thumbnails")
    .createSignedUrl(thumbPath, 24 * 60 * 60);
  return signed?.signedUrl;
}
