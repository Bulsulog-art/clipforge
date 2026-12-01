/**
 * What each ClipForge feature costs in credits. The worker charges; these
 * copies exist so the web app can say the price before anyone spends.
 *
 * Source of truth: worker/src/credit-pricing.ts (why each number is what it
 * is, docs/CLIPFORGE_ECONOMICS.md). The web image cannot import from
 * ../worker, so the numbers are repeated here and credit-pricing.test.ts
 * reads the worker file and fails if they drift. Change both together.
 */

/** Clips job: one credit per started 15 minutes of source. */
export const SOURCE_SECONDS_PER_CREDIT = 15 * 60;

export function clipJobCredits(sourceSec: number): number {
  if (!Number.isFinite(sourceSec) || sourceSec <= 0) return 1;
  return Math.max(1, Math.ceil(sourceSec / SOURCE_SECONDS_PER_CREDIT - 1e-9));
}

/** Prompt-to-video: 1 credit, plus 3 for narration of at most 400 characters. */
export const GENERATE_CREDITS = 1;
export const NARRATION_EXTRA_CREDITS = 3;
export const NARRATION_MAX_CHARS = 400;

export function generateCredits(narration: boolean): number {
  return GENERATE_CREDITS + (narration ? NARRATION_EXTRA_CREDITS : 0);
}

/** Translating a finished clip's captions. */
export const TRANSLATION_CREDITS = 2;

/** Shown where the user starts a video, so the rule is visible before spending. */
export const CLIP_CREDIT_RULE = "1 credit per started 15 minutes of video";
