import path from "node:path";
import { loadBranding } from "./steps/branding-logo.js";
import { MAX_CLIP_SEC, isWholeVideoSource, processWindowSec, tooShortError, wholeVideoMoment } from "./source-limits.js";
import fs from "node:fs/promises";
import os from "node:os";
import { UnrecoverableError } from "bullmq";
import { logger } from "./logger.js";
import { supabase } from "./supabase.js";
import {
  downloadSource,
  NoAudioError,
  SourceBlockedError,
  SourceDownloadError,
  SourceNotAllowedError,
} from "./steps/download.js";
import { transcribe, type Transcript } from "./steps/transcribe.js";
import { planCharge, readJobLedger } from "./clip-credits.js";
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

/**
 * Which BullMQ attempt this is. Every clips job is queued with attempts: 3, so
 * a failure is final only on the last attempt or when retrying cannot help.
 */
export type AttemptContext = { attemptsMade: number; attempts: number };

/**
 * Every clip render failed. Not retried (the same source fails the same way,
 * and each retry would pay transcription and selection again); the job fails
 * and the credit is refunded by the catch below.
 */
export class RenderAllFailedError extends UnrecoverableError {
  readonly userMessage =
    "We couldn't render any clips from this video. Your credit has been refunded — please try again or upload a different file.";
  constructor() {
    super("no clip could be rendered");
    this.name = "RenderAllFailedError";
  }
}

/** Errors that will fail the same way on every attempt: not retried by BullMQ. */
function permanent(message: string): UnrecoverableError {
  return new UnrecoverableError(message);
}

/** The plain message a person sees for this error. */
export function userMessageFor(e: unknown): string {
  if (
    e instanceof SourceBlockedError ||
    e instanceof SourceDownloadError ||
    e instanceof NoAudioError ||
    e instanceof SourceNotAllowedError ||
    e instanceof RenderAllFailedError
  ) {
    return e.userMessage;
  }
  return e instanceof Error ? e.message : String(e);
}

function isPermanent(e: unknown): boolean {
  return (
    e instanceof UnrecoverableError ||
    e instanceof SourceBlockedError ||
    e instanceof SourceDownloadError ||
    e instanceof NoAudioError ||
    e instanceof SourceNotAllowedError
  );
}

/** Stored transcript plus the window it covers, so a retry or remix can reuse it. */
type StoredTranscript = Transcript & { windowSec?: number };

async function setProgress(jobId: string, stage: Stage, fraction = 0, extra: Record<string, unknown> = {}) {
  const [lo, hi] = STAGE_RANGES[stage];
  const pct = Math.min(hi, Math.max(lo, Math.round(lo + (hi - lo) * fraction)));
  await supabase.from("video_jobs").update({ status: stage, progress: pct, ...extra }).eq("id", jobId);
}

async function setFailed(jobId: string, message: string) {
  await supabase
    .from("video_jobs")
    .update({ status: "failed", progress: 0, error_message: message.slice(0, 1000), finished_at: new Date().toISOString() })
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

export async function runVideoPipeline(p: Payload, ctx: AttemptContext = { attemptsMade: 0, attempts: 1 }) {
  // Credits taken beyond the upfront one (a source longer than 15 minutes);
  // refunded with it if the job fails.
  let extraCharged = 0;
  // True once this run holds its upfront credit. A job refused for lack of
  // credits never had one, so it must not be "refunded" one.
  let charged = false;
  let chargeRef = p.jobId;
  const work = await fs.mkdtemp(path.join(os.tmpdir(), `cf-${p.jobId}-`));
  // Niche template = the smart defaults for any axis the user didn't pick.
  const tpl = resolveNicheTemplate(p.niche);
  logger.info({ jobId: p.jobId, work, niche: p.niche }, "pipeline start");

  try {
    const profile = await getProfile(p.userId);
    if (!profile) throw permanent("profile not found");

    // Reserve 1 credit upfront so we don't burn API costs on an empty wallet.
    // The reference is per run (clip-credits.ts): a BullMQ retry keeps the
    // charge its first attempt took; a re-run after a refund pays again.
    const charge = planCharge(await readJobLedger(p.userId, p.jobId), p.jobId);
    chargeRef = charge.reference;
    try {
      await consumeCredits(p.userId, 1, "video processing", chargeRef);
      charged = true;
    } catch (e) {
      if ((e as Error).message === "insufficient_credits") {
        // Shown to the user as the job's error. It used to promise "10 credits/week"
        // (Plus gives 30) and told paying members they had used their *free* clip.
        throw permanent(outOfCreditsMessage(profile.tier));
      }
      throw e;
    }

    // A re-run (stall, BullMQ retry, "Try again") replaces the earlier
    // attempt's clip rows instead of adding to them, and clears its error.
    const { error: clearErr } = await supabase.from("clips").delete().eq("job_id", p.jobId);
    if (clearErr) throw new Error(`could not clear earlier clips: ${clearErr.message}`);

    const watermark = profile.tier === "free" || profile.watermark_enabled !== false;
    const aiThumbnails = profile.tier === "starter" || profile.tier === "pro" || profile.tier === "agency";
    const maxSourceSec = profile.tier === "free" ? 300 : 5400; // 5 min free, 90 min paid

    // Resolve custom branding (Plus only). If the user set a logo, download
    // it once for the whole job and pass it to every renderClip call —
    // overlays as a corner watermark instead of the default outro.
    // The logo must be the user's own branding file (lib/branding-path.ts isOwnBrandingLogoPath, checked in steps/branding-logo.ts loadBranding).
    const brandingArgs = profile.tier !== "free" ? await loadBranding(supabase, p, work) : undefined;

    await setProgress(p.jobId, "transcribing", 0, { error_message: null });
    const local = await downloadSource(p, work);
    logger.info({ jobId: p.jobId, dur: local.durationSec, title: local.title, hasAudio: local.hasAudio }, "downloaded");

    // Nothing to transcribe or caption, and the render needs an audio stream.
    // Stopped before any paid step or extra charge.
    if (!local.hasAudio) throw new NoAudioError();

    const tooShort = tooShortError(local.durationSec);
    if (tooShort) throw permanent(tooShort);

    // Free accounts: the first 5 minutes of a longer source are clipped
    // instead of refusing the whole video (source-limits.ts).
    const windowSec = processWindowSec(local.durationSec, maxSourceSec, profile.tier === "free");
    if (windowSec === null) {
      throw permanent(`Source video is too long (${Math.round(local.durationSec / 60)} min). Max 90 min.`);
    }
    const trimmed = windowSec < local.durationSec;

    // One credit per started 15 minutes processed (credit-pricing.ts); the
    // first was taken up front. Checked before anything paid runs.
    const extra = clipJobCredits(windowSec) - 1;
    if (extra > 0) {
      try {
        // Own reference: consume_credits is idempotent per reference.
        await consumeCredits(p.userId, extra, "video processing (long source)", `${chargeRef}:length`);
        extraCharged = extra;
      } catch (e) {
        if ((e as Error).message === "insufficient_credits") {
          throw permanent(longSourceCreditsMessage(windowSec, extra + 1));
        }
        throw e;
      }
    }

    await supabase
      .from("video_jobs")
      .update({ duration_seconds: Math.round(local.durationSec), title: local.title })
      .eq("id", p.jobId);

    await setProgress(p.jobId, "transcribing", 0.4);
    // A retry, "Try again" or a remix of the same source reuses the stored
    // transcript when it covers the same window: transcription is the paid
    // step when local whisper is down (CF-COST-5).
    const { data: prev } = await supabase.from("video_jobs").select("transcript").eq("id", p.jobId).maybeSingle();
    const stored = (prev?.transcript ?? null) as StoredTranscript | null;
    let transcript: Transcript;
    if (stored?.words?.length && stored.windowSec === windowSec && stored.language) {
      transcript = stored;
      logger.info({ jobId: p.jobId }, "reusing stored transcript");
    } else {
      // Transcribe from a small extracted audio track (falls back to the full
      // source on failure) so we don't buffer a multi-GB video in memory.
      const audioPath = await extractAudio(local.path, work, trimmed ? { maxSec: windowSec } : {});
      // The spoken language is detected, never forced: older iOS builds always
      // send "en" and the web defaulted to it, so p.language is not a real
      // choice (CF-FR-6). Forcing "en" gave non-English speech wrong captions.
      transcript = await transcribe(audioPath, "auto", { audioSec: windowSec });
      const detected = /^[a-z]{2,3}$/.test(transcript.language ?? "") ? transcript.language : undefined;
      await supabase
        .from("video_jobs")
        .update({ transcript: { ...transcript, windowSec }, ...(detected ? { language: detected } : {}) })
        .eq("id", p.jobId);
    }
    logger.info({ jobId: p.jobId, words: transcript.words.length, language: transcript.language }, "transcribed");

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
      throw permanent("No viral moments found. Try a longer or more dynamic source video.");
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

    // Clips actually stored as ready. A job where none rendered is a failure,
    // not a "ready" job with a broken card (CF-FR-3).
    let readyCount = 0;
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

        const { error: insertErr } = await supabase.from("clips").insert({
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
        // A clip that was never saved must not count as rendered.
        if (insertErr) throw new Error(`clip row not saved: ${insertErr.message}`);
        readyCount++;
        logger.info({ jobId: p.jobId, clip: i }, "clip rendered");
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        logger.error({ jobId: p.jobId, clip: i, error: msg }, "clip render failed — skipping");
        const { error: failedInsertErr } = await supabase.from("clips").insert({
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
        if (failedInsertErr) {
          logger.error({ jobId: p.jobId, clip: i, error: failedInsertErr.message }, "failed-clip row not saved");
        }
      }
      await setProgress(p.jobId, "rendering", (i + 1) / moments.length);
    }

    if (moments.length > 0 && readyCount === 0) throw new RenderAllFailedError();

    await setProgress(p.jobId, "ready", 1, { finished_at: new Date().toISOString(), error_message: null });
    logger.info({ jobId: p.jobId, clips: moments.length, readyCount }, "pipeline ready");

    // Push notification — include the top clip's thumbnail so the alert
    // renders as a rich notification (image inline + larger expansion).
    try {
      const thumbnailUrl = await pickThumbnailForJob(p.jobId);
      await sendPush(p.userId, {
        title: "Your clips are ready! 🎬",
        body: `${readyCount} clip${readyCount === 1 ? "" : "s"} ready. Tap to share.`,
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
    // A platform block is not a crash — it is a situation the user can act on.
    // Store the plain instruction instead of a yt-dlp stack trace, which reads
    // like the app is broken and is the fastest way to lose a first-time user.
    const userFacing = userMessageFor(e);
    const permanentError = isPermanent(e);
    // Only the last attempt (or an error retrying cannot fix) fails the job
    // and refunds. An interim failure used to mark the row failed and refund,
    // so the UI showed a final failure that a later attempt then overwrote,
    // and an attempt that succeeded after the refund was free (CF-FR-4).
    const final = permanentError || ctx.attemptsMade + 1 >= ctx.attempts;
    logger.error({ jobId: p.jobId, err: message, attempt: ctx.attemptsMade + 1, of: ctx.attempts, final }, "pipeline failed");

    if (!final) {
      // Back to the queue: the row shows the job is still waiting, not failed.
      await setProgress(p.jobId, "queued", 0).catch(() => {});
      throw e;
    }

    await setFailed(p.jobId, userFacing);

    // Refund the upfront credit, only if this run holds one.
    if (charged) {
      await supabase.rpc("grant_credits", {
        p_user_id: p.userId,
        p_amount: 1,
        p_kind: "admin_grant",
        p_reason: "pipeline failure refund",
        p_reference: chargeRef,
      }).then(() => {}, () => {});
    }
    if (extraCharged > 0) {
      await supabase.rpc("grant_credits", {
        p_user_id: p.userId,
        p_amount: extraCharged,
        p_kind: "admin_grant",
        p_reason: "pipeline failure refund (long source)",
        p_reference: `${chargeRef}:length`,
      }).then(() => {}, () => {});
    }

    // BullMQ must not retry an error that will fail the same way again.
    if (permanentError && !(e instanceof UnrecoverableError)) throw new UnrecoverableError(userFacing);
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
 */
async function pickThumbnailForJob(jobId: string): Promise<string | undefined> {
  const { data: clip } = await supabase
    .from("clips")
    .select("thumbnail_path")
    .eq("job_id", jobId)
    .eq("status", "ready")
    .not("thumbnail_path", "is", null)
    .order("viral_score", { ascending: false })
    .limit(1)
    .maybeSingle();
  const thumbPath = clip?.thumbnail_path as string | undefined;
  if (!thumbPath) return undefined;

  const { data: signed } = await supabase.storage
    .from("clipforge-videos-rendered")
    .createSignedUrl(thumbPath, 24 * 60 * 60);
  return signed?.signedUrl;
}
