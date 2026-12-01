import type { ScenePlan } from "./remotion/scene-plan.js";

/**
 * What each ClipForge feature costs in credits, and the limits that keep a
 * credit from costing us more than it earns (docs/CLIPFORGE_ECONOMICS.md).
 *
 * The cheapest credit we sell is the yearly plan's: $49.99 for 1,200 credits,
 * about $0.035 after Apple's 15% and RevenueCat's 1%. Every feature has to
 * cost less than that per credit charged, at the largest input it accepts,
 * not on an average job.
 *
 * The web app keeps the same numbers in web/src/lib/credit-pricing.ts (a
 * separate Docker build context cannot import this file); a web test reads
 * this file and fails if the two drift. Change both together.
 *
 * Pure: no I/O (credit-pricing.test.ts).
 */

/**
 * A clips job: one credit per started 15 minutes of source processed. A long
 * source costs more to select from (the whole transcript goes to Claude) and
 * to transcribe; 15 minutes keeps selection, render and storage under the yearly credit's
 * value. Nearly every upload that fits the 50 MB limit today is one credit.
 */
export const SOURCE_SECONDS_PER_CREDIT = 15 * 60;

/** Credits for a clips job over `processedSec` seconds of source (the window actually transcribed). */
export function clipJobCredits(processedSec: number): number {
  if (!Number.isFinite(processedSec) || processedSec <= 0) return 1;
  return Math.max(1, Math.ceil(processedSec / SOURCE_SECONDS_PER_CREDIT - 1e-9));
}

/** The job error when a long source needs more credits than the account holds. */
export function longSourceCreditsMessage(sourceSec: number, credits: number): string {
  const minutes = Math.round(sourceSec / 60);
  const per = SOURCE_SECONDS_PER_CREDIT / 60;
  return `This video is ${minutes} minutes long and needs ${credits} credits (1 per started ${per} minutes). Your credit was returned. Top up, or trim the video and try again.`;
}

/** A video made from a prompt, without narration: Haiku plan + our own render. */
export const GENERATE_CREDITS = 1;
/**
 * Narration on ElevenLabs costs ~$0.17-0.30 per 1,000 characters. At most
 * NARRATION_MAX_CHARS characters (about 25 seconds of speech) that is up to
 * $0.12, which three extra yearly credits ($0.105) plus the base credit cover.
 */
export const NARRATION_EXTRA_CREDITS = 3;
export const NARRATION_MAX_CHARS = 400;

export function generateCredits(narration: boolean): number {
  return GENERATE_CREDITS + (narration ? NARRATION_EXTRA_CREDITS : 0);
}

/** Translating a finished clip's captions (one Haiku call + a re-render of up to 70 s). */
export const TRANSLATION_CREDITS = 2;

/**
 * Shortens narration to at most `max` characters (code points, as ElevenLabs
 * bills them), ending on the last full sentence that fits; failing that, on
 * the last whole word. Never returns an empty string for non-empty input.
 */
export function trimNarration(text: string, max = NARRATION_MAX_CHARS): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const chars = [...clean];
  if (chars.length <= max) return clean;
  const head = chars.slice(0, max).join("");
  const sentenceEnd = Math.max(head.lastIndexOf(". "), head.lastIndexOf("! "), head.lastIndexOf("? "), head.lastIndexOf("。"));
  if (sentenceEnd >= max * 0.4) return head.slice(0, sentenceEnd + 1).trim();
  if (/[.!?。]$/.test(head)) return head.trim();
  const space = head.lastIndexOf(" ");
  return (space > 0 ? head.slice(0, space) : head).trim();
}

/**
 * The narration the person paid for, and nothing more: no voiceover when they
 * did not ask for one (the model adds one on its own otherwise), and at most
 * NARRATION_MAX_CHARS when they did.
 */
export function applyNarrationChoice(plan: ScenePlan, narration: boolean): { plan: ScenePlan; trimmed: boolean } {
  if (!narration) {
    if (!plan.voiceover) return { plan, trimmed: false };
    const { voiceover: _dropped, ...rest } = plan;
    return { plan: rest as ScenePlan, trimmed: false };
  }
  const text = plan.voiceover?.text;
  if (!text) return { plan, trimmed: false };
  const short = trimNarration(text);
  if (short === text) return { plan, trimmed: false };
  return { plan: { ...plan, voiceover: { ...plan.voiceover!, text: short } }, trimmed: true };
}
