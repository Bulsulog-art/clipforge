import path from "node:path";
import fs from "node:fs/promises";
import os from "node:os";
import { supabase } from "./supabase.js";
import { owedFor } from "./lib/credit-ledger.js";
import { logger } from "./logger.js";
import { runTranslation, translationInput } from "./steps/translate.js";
import { TRANSLATION_CREDITS } from "./credit-pricing.js";
import { isOwnStoragePath } from "./lib/clipforge-ownership.js";

// Face swap was removed: it was the only paid third-party dependency (FAL) in
// the pipeline, nobody had ever used it, and it was the cause of two App Review
// rejections (2.1 face data, 5.1.1 privacy policy). Derivatives are now
// translation-only, and the product runs at effectively zero marginal COGS.
export type DerivativePayload = {
  derivativeId: string;
  userId: string;
  kind: "translation";
};

/**
 * Captions translation only. The "voice clone" option (5 credits, "mouth-
 * synced new audio") was charged but never built: runTranslation ignores it
 * and returns the same captioned clip. Every translation is now
 * TRANSLATION_CREDITS, whatever an older app sent, and the web route refuses
 * the option outright (docs/CLIPFORGE_ECONOMICS.md).
 */
export function derivativeCost(_kind: DerivativePayload["kind"]): number {
  return TRANSLATION_CREDITS;
}

export async function runDerivative(p: DerivativePayload) {
  const work = await fs.mkdtemp(path.join(os.tmpdir(), `cfd-${p.derivativeId}-`));
  logger.info({ p, work }, "derivative start");

  await supabase.from("clip_derivatives").update({ status: "processing", progress: 5 }).eq("id", p.derivativeId);

  const cost = derivativeCost(p.kind);

  // Reserve credits
  try {
    await supabase
      .rpc("consume_credits", {
        p_user_id: p.userId,
        p_amount: cost,
        p_reason: `${p.kind} render`,
        p_reference: p.derivativeId,
      })
      .throwOnError();
  } catch (e: any) {
    if (e?.code === "P0001") {
      await supabase
        .from("clip_derivatives")
        .update({ status: "failed", error_message: "Not enough credits" })
        .eq("id", p.derivativeId);
      throw new Error("insufficient_credits");
    }
    throw e;
  }

  try {
    // pull derivative + source clip
    const { data: derivative, error: dErr } = await supabase
      .from("clip_derivatives")
      .select("*")
      .eq("id", p.derivativeId)
      .single();
    if (dErr || !derivative) throw new Error("derivative not found");
    // The derivative row and the clip row are both writable by their user (policies "derivative self
    // all", "clip self update"): source_clip_id, storage_path and job_id could name another account's
    // clip, file or transcript, and the reads below ignore row-level security. Only the payload's own
    // user's rows and files are used (security round 2026-12-03, C3).
    if (derivative.user_id !== p.userId) throw new Error("derivative does not belong to this user");

    const { data: clip, error: cErr } = await supabase
      .from("clips")
      .select("user_id, storage_path, job_id, start_seconds, end_seconds")
      .eq("id", derivative.source_clip_id)
      .single();
    if (cErr || !clip?.storage_path) throw new Error("source clip not found");
    if (clip.user_id !== p.userId || !isOwnStoragePath(clip.storage_path, p.userId)) throw new Error("source clip does not belong to this user");

    // pull parent job for transcript
    const { data: job } = await supabase
      .from("video_jobs")
      .select("user_id, transcript, niche")
      .eq("id", clip.job_id)
      .single();
    if (job && job.user_id !== p.userId) throw new Error("source job does not belong to this user");
    const transcript = job?.transcript as { words: { word: string; start: number; end: number }[] } | null;
    if (!transcript?.words) throw new Error("source transcript missing");

    // The niche, transcript and language reach the paid model call, and until migration 0034 the
    // user can write all three (their own video_jobs row, the clip's job_id, the derivative's
    // target_language): held to POST /api/jobs's and the route's limits before anything paid runs,
    // refused (and refunded below) otherwise (security round 2026-12-03, re-review: C4's caps had
    // missed this path; a 200,000-character niche and 60,000 words made a 680,044-character call).
    const clipStartSec = Number(clip.start_seconds);
    const clipEndSec = Number(clip.end_seconds);
    const input = translationInput({
      words: transcript.words,
      clipStartSec,
      clipEndSec,
      niche: job?.niche,
      targetLanguage: derivative.target_language ?? "en",
    });

    const result = await runTranslation({
      userId: p.userId,
      derivativeId: p.derivativeId,
      sourceClipPath: clip.storage_path,
      sourceTranscriptWords: input.words,
      clipStartSec,
      clipEndSec,
      niche: input.niche,
      targetLanguage: input.targetLanguage,
      // Never built (see derivativeCost); always the captions translation.
      voiceClone: false,
      workDir: work,
    });
    const outPath = result.storagePath;

    await supabase
      .from("clip_derivatives")
      .update({
        status: "ready",
        progress: 100,
        storage_path: outPath,
        credits_charged: cost,
        finished_at: new Date().toISOString(),
      })
      .eq("id", p.derivativeId);

    // (Face-swap cleanup used to live here. The feature is gone, so no face
    // image is ever uploaded or stored in the first place.)

    logger.info({ derivativeId: p.derivativeId, kind: p.kind }, "derivative ready");
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.error({ derivativeId: p.derivativeId, err: msg }, "derivative failed");
    await supabase
      .from("clip_derivatives")
      .update({ status: "failed", error_message: msg.slice(0, 500) })
      .eq("id", p.derivativeId);

    // Refund on failure, never more than the derivative still holds: the stuck-job reaper may have
    // refunded it while this run was going (security round 2026-12-03). Unreadable ledger: the cost.
    const owed = await owedFor([p.derivativeId]);
    const refund = owed === null ? cost : Math.min(cost, owed);
    if (refund > 0) await supabase
      .rpc("grant_credits", {
        p_user_id: p.userId,
        p_amount: refund,
        p_kind: "admin_grant",
        p_reason: `${p.kind} failure refund`,
        p_reference: p.derivativeId,
      })
      .then(() => {}, () => {});
    throw e;
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => {});
  }
}
