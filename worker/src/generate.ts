import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createReadStream } from "node:fs";
import { UnrecoverableError } from "bullmq";
import { supabase } from "./supabase.js";
import { owedFor } from "./lib/credit-ledger.js";
import { logger } from "./logger.js";
import { planFromPrompt } from "./remotion/plan-from-prompt.js";
import { renderPlan } from "./remotion/render-plan.js";
import { prepareVoiceover } from "./remotion/voiceover.js";
import { ASPECTS, CLIPFORGE_THEMES, ScenePlanError, totalSeconds } from "./remotion/scene-plan.js";
import { renderConcurrency } from "./remotion/capacity.js";
import type { ScenePlan } from "./remotion/scene-plan.js";
import { NARRATION_EXTRA_CREDITS, NARRATION_MAX_CHARS, applyNarrationChoice, generateCredits } from "./credit-pricing.js";

/**
 * The prompt-to-video job.
 *
 * Separate from the clipping pipeline on purpose: that one takes an existing
 * video apart, this one builds one from nothing. They share credits, storage
 * and the jobs table, and almost nothing else.
 *
 * The credit is taken up front and returned on failure. Charging on success
 * instead would mean a person can queue a hundred renders on an empty
 * balance; refunding on failure means a bad afternoon on our side never costs
 * them anything.
 */

export type GeneratePayload = {
  jobId: string;
  userId: string;
  prompt: string;
  /** Storage paths of clips the user attached, in their order. */
  assetPaths?: string[];
  aspect?: ScenePlan["aspect"];
  theme?: ScenePlan["theme"];
  /**
   * The person asked for (and was shown the price of) narration. Absent on
   * jobs queued before narration was priced: those get no narration.
   */
  narration?: boolean;
};

/**
 * POST /api/generate's limits, applied again here because a job can reach this queue without that
 * route: "try again" re-queues a stored row, and until migration 0034 is applied that row is its
 * user's to write (policy "job self insert"). The prompt goes to the paid planner before anything
 * else can fail (twice with the repair round), so a 500 KB prompt was ~125k input tokens a call
 * (security round 2026-12-03, as reviewed). Checked before any credit is taken or model called.
 */
export const GENERATE_PROMPT_MAX = 500;
const GENERATE_PROMPT_MIN = 3;
const GENERATE_MAX_ASSETS = 8;

/** A generate job this worker will not run as queued. Permanent, so BullMQ does not retry it. */
export class GenerateInputError extends UnrecoverableError {
  readonly userMessage: string;
  constructor(detail: string, userMessage: string) {
    super(`generate input refused: ${detail}`);
    this.name = "GenerateInputError";
    this.userMessage = userMessage;
  }
}

/** The payload as POST /api/generate would have queued it (prompt trimmed), or GenerateInputError. */
export function checkGenerateInput(p: GeneratePayload): GeneratePayload {
  const prompt = typeof p.prompt === "string" ? p.prompt.trim() : "";
  if (prompt.length < GENERATE_PROMPT_MIN) {
    throw new GenerateInputError("prompt too short", "This video has no description to make it from. Start a new one.");
  }
  if (prompt.length > GENERATE_PROMPT_MAX) {
    throw new GenerateInputError(
      `prompt of ${prompt.length} characters`,
      `That description is longer than ${GENERATE_PROMPT_MAX} characters. Start a new video with a shorter one.`,
    );
  }
  const settings = "This video's settings can't be used. Start a new one.";
  if (p.aspect !== undefined && p.aspect !== null && !Object.hasOwn(ASPECTS, p.aspect)) throw new GenerateInputError("aspect not offered", settings);
  if (p.theme !== undefined && p.theme !== null && !(CLIPFORGE_THEMES as readonly string[]).includes(p.theme)) throw new GenerateInputError("theme not offered", settings);
  if (p.assetPaths !== undefined && (!Array.isArray(p.assetPaths) || p.assetPaths.length > GENERATE_MAX_ASSETS)) {
    throw new GenerateInputError("too many attachments", settings);
  }
  return { ...p, prompt };
}

const RENDERED_BUCKET = "clipforge-videos-rendered";
const RAW_BUCKET = "clipforge-videos-raw";

/**
 * Progress bands. Planning is fast but not instant, footage is the part that
 * stalls on someone else's server, and rendering is the long tail — so the bar
 * spends its time roughly where the wall clock does. A progress bar that sits
 * at 90% for a minute is worse than no bar at all.
 */
const STAGE_RANGES = {
  queued: [0, 5],
  planning: [5, 25],
  gathering: [25, 40],
  rendering: [40, 95],
  uploading: [95, 99],
  ready: [100, 100],
} as const;

type Stage = keyof typeof STAGE_RANGES;

async function setProgress(
  jobId: string,
  stage: Stage,
  fraction = 0,
  extra: Record<string, unknown> = {},
) {
  const [lo, hi] = STAGE_RANGES[stage];
  const pct = Math.min(hi, Math.max(lo, Math.round(lo + (hi - lo) * fraction)));
  await supabase.from("video_jobs").update({ status: stage, progress: pct, ...extra }).eq("id", jobId);
}

async function setFailed(jobId: string, userFacing: string) {
  await supabase
    .from("video_jobs")
    .update({ status: "failed", progress: 0, error_message: userFacing.slice(0, 1000) })
    .eq("id", jobId);
}

async function consumeCredits(userId: string, reference: string, amount: number) {
  const { error } = await supabase.rpc("consume_credits", {
    p_user_id: userId,
    p_amount: amount,
    p_reason: "generate",
    p_reference: reference,
  });
  if (error) {
    if (error.code === "P0001") throw new Error("insufficient_credits");
    throw error;
  }
}

/**
 * True when this job's credits were already taken by an earlier run (a
 * BullMQ retry or "try again"). consume_credits is idempotent per reference,
 * so such a run is not charged again, and then it must not refund anything
 * either: a narration refund on a run that charged nothing would mint
 * credits. An unreadable ledger counts as charged (no refund) for the same
 * reason.
 */
async function chargedBefore(reference: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("credit_events")
    .select("id")
    .eq("reference", reference)
    .eq("kind", "consume")
    .limit(1);
  if (error) return true;
  return Array.isArray(data) && data.length > 0;
}

async function refundCredits(userId: string, reference: string, amount: number, reason = "generate failure refund") {
  if (amount <= 0) return;
  await supabase
    .rpc("grant_credits", {
      p_user_id: userId,
      p_amount: amount,
      p_kind: "admin_grant",
      p_reason: reason,
      p_reference: reference,
    })
    .then(
      () => {},
      () => {},
    );
}

async function getProfile(userId: string) {
  const { data } = await supabase
    .from("profiles")
    .select("tier, watermark_enabled")
    .eq("id", userId)
    .single();
  return data as { tier: string; watermark_enabled: boolean } | null;
}

/** Downloads the clips the user attached so the renderer can stage them. */
/**
 * An attachment path the job may download with the service role: inside the
 * job owner's folder, plain segments only. The URL parser turns `..`,
 * `%2e%2e` or `.%2e` into a parent directory before the storage request
 * leaves, so "<me>/../<victim>/clip.mp4" would fetch another account's upload.
 * The web route checks the same; this covers retries of rows stored before.
 */
export function isOwnAssetPath(storagePath: unknown, userId: string): boolean {
  if (typeof storagePath !== "string" || storagePath.length > 512 || !userId) return false;
  const parts = storagePath.split("/");
  return parts.length >= 2 && parts[0] === userId && parts.every((s) => /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,199}$/.test(s));
}

async function fetchUserAssets(paths: string[], workDir: string, userId: string): Promise<string[]> {
  const local: string[] = [];
  for (const [i, storagePath] of paths.entries()) {
    if (!isOwnAssetPath(storagePath, userId)) {
      logger.warn({ storagePath, userId }, "user asset outside the owner's folder refused");
      continue;
    }
    const { data, error } = await supabase.storage.from(RAW_BUCKET).download(storagePath);
    if (error || !data) {
      // A missing attachment is not fatal: the plan validator saw the count,
      // and a footage scene with no file falls back to the theme background.
      logger.warn({ storagePath, err: error?.message }, "user asset download failed");
      continue;
    }
    const dest = path.join(workDir, `user-${i}${path.extname(storagePath) || ".mp4"}`);
    await fs.writeFile(dest, Buffer.from(await data.arrayBuffer()));
    local.push(dest);
  }
  return local;
}

export async function runGenerate(p: GeneratePayload) {
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), `cf-gen-${p.jobId}-`));
  const narration = p.narration === true;
  // Credits still held for this job; refunded in full if it fails.
  let charged = 0;
  const cost = generateCredits(narration);

  try {
    // Before any credit, storage read or model call (see checkGenerateInput).
    p = checkGenerateInput(p);
    await setProgress(p.jobId, "queued");
    const rerun = await chargedBefore(p.jobId);
    await consumeCredits(p.userId, p.jobId, cost);
    charged = rerun ? 0 : cost;

    const profile = await getProfile(p.userId);
    const isPaid = profile ? profile.tier !== "free" : false;

    // Attachments come down first: the plan is written knowing how many clips
    // are actually available, not how many were promised.
    await setProgress(p.jobId, "gathering", 0.1);
    const userAssets = p.assetPaths?.length ? await fetchUserAssets(p.assetPaths, workDir, p.userId) : [];

    await setProgress(p.jobId, "planning");
    const planned = await planFromPrompt({
      prompt: p.prompt,
      userAssetCount: userAssets.length,
      aspect: p.aspect,
      theme: p.theme,
      narration: { on: narration, maxChars: NARRATION_MAX_CHARS },
    });
    const repaired = planned.repaired;
    // Narration only when it was paid for, and never longer than the price covers.
    const { plan, trimmed } = applyNarrationChoice(planned.plan, narration);
    if (trimmed) logger.info({ jobId: p.jobId }, "narration trimmed to the paid length");
    logger.info(
      { jobId: p.jobId, scenes: plan.scenes.length, seconds: totalSeconds(plan), repaired },
      "scene plan ready",
    );

    await setProgress(p.jobId, "gathering", 0.5, {
      title: plan.title,
      duration_seconds: Math.round(totalSeconds(plan)),
    });

    // Speak the narration, if the plan has one, and time the scenes to it.
    // Plans with a voiceover used to render silent: nothing synthesized it.
    const voice = await prepareVoiceover(plan, workDir).catch((e) => {
      logger.warn({ jobId: p.jobId, err: (e as Error).message }, "voiceover failed — rendering without narration");
      return { plan, voiceoverPath: undefined };
    });
    // Paid for narration and did not get it (the plan had none, or synthesis
    // failed): the narration credits go back now, the base credit stays.
    if (narration && !voice.voiceoverPath && charged >= cost) {
      // Own reference: grant_credits is idempotent per (reference, kind), so
      // a later failure refund on the job id still goes through.
      await refundCredits(p.userId, `${p.jobId}:narration`, NARRATION_EXTRA_CREDITS, "narration not delivered refund");
      charged -= NARRATION_EXTRA_CREDITS;
    }

    const outputPath = path.join(workDir, "out.mp4");
    const result = await renderPlan({
      plan: voice.plan,
      voiceoverSrc: voice.voiceoverPath,
      workDir,
      outputPath,
      userAssets,
      watermark: !isPaid,
      pexelsApiKey: process.env.PEXELS_API_KEY,
      concurrency: renderConcurrency(),
      onProgress: (fraction) => {
        // Fire and forget: a progress write that fails must not fail a render
        // that is otherwise going fine.
        void setProgress(p.jobId, "rendering", fraction).catch(() => {});
      },
      onWarn: (message) => logger.warn({ jobId: p.jobId, message }, "render warning"),
    });

    if (result.missingFootage > 0) {
      logger.warn(
        { jobId: p.jobId, missing: result.missingFootage },
        "some footage scenes rendered without a clip",
      );
    }

    await setProgress(p.jobId, "uploading");

    // Confirm the file is really there before streaming it. A renderer that
    // reports success without producing a file would otherwise surface as an
    // unhandled stream error rather than a failed job, and the credit would
    // never be refunded because nothing in the try block threw.
    const stat = await fs.stat(outputPath).catch(() => undefined);
    if (!stat || stat.size === 0) {
      throw new Error(`render reported success but produced no file at ${outputPath}`);
    }

    const storagePath = `${p.userId}/${p.jobId}/generated.mp4`;
    const { error: uploadError } = await supabase.storage
      .from(RENDERED_BUCKET)
      .upload(storagePath, createReadStream(outputPath) as never, {
        contentType: "video/mp4",
        upsert: true,
        duplex: "half",
      } as never);
    if (uploadError) throw uploadError;

    await supabase.from("clips").insert({
      job_id: p.jobId,
      user_id: p.userId,
      index_in_job: 0,
      start_seconds: 0,
      end_seconds: result.durationSec,
      hook: plan.scenes.find((s) => s.kind === "hook")?.text ?? plan.title,
      caption: plan.title,
      storage_path: storagePath,
      duration_seconds: result.durationSec,
      aspect_ratio: plan.aspect,
      status: "ready",
    });

    await setProgress(p.jobId, "ready", 1, { scene_plan: plan });
    logger.info({ jobId: p.jobId, seconds: result.durationSec }, "generate complete");
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);

    // A plan that could not be written is the user's sentence, not our bug —
    // tell them what to do about it instead of showing a stack trace.
    const userFacing =
      e instanceof ScenePlanError || e instanceof GenerateInputError
        ? e.userMessage
        : message === "insufficient_credits"
          ? cost > 1
            ? `A narrated video needs ${cost} credits and you don't have enough. Turn narration off (1 credit), or top up.`
            : "You're out of credits. Top up or start a plan to keep generating."
          : "Something went wrong making that video. Try again in a moment.";

    logger.error({ jobId: p.jobId, error: message }, "generate failed");
    await setFailed(p.jobId, userFacing);

    // Never refund a charge that was never taken — insufficient_credits throws
    // before the deduction, and granting here would mint credits from a
    // failure to pay.
    // And never more than the job still holds: the stuck-job reaper may have refunded it while this
    // run was still going (kind 'refund', which grant_credits does not dedupe against this
    // 'admin_grant'); security round 2026-12-03. Unreadable ledger: what this run took, as before.
    if (charged > 0) {
      const owed = await owedFor([p.jobId, `${p.jobId}:narration`]);
      const refund = owed === null ? charged : Math.min(charged, owed);
      if (refund > 0) await refundCredits(p.userId, p.jobId, refund);
    }
    throw e;
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}
