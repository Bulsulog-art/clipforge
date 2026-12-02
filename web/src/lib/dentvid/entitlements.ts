import { SAMPLE_LANGUAGES } from "./voices";

/**
 * What each plan makes every week (owner decision 2026-12-02, prices unchanged).
 * Mirrors worker/src/dentvid/entitlements.ts, which is what makes the videos
 * (entitlements.test.ts reads that file and fails on any difference):
 *
 *   Starter   5 videos a week
 *   Practice  7 videos a week, each also in a second language the clinic picks
 *             (narrated and captioned in it), plus its own recordings and filming cards
 *   Group     unchanged: 5 a week, no second language (custom terms by contact)
 *
 * The worker reads the tier when each week runs: a downgrade or a cancellation
 * stops the extras from the next week.
 */

export const STARTER_WEEK_VIDEOS = 5;
export const PRACTICE_WEEK_VIDEOS = 7;

/** The week's promised count for a plan tier; unknown or missing: Starter's five. */
export function weekVideosFor(tier: string | null | undefined): number {
  return tier === "practice" ? PRACTICE_WEEK_VIDEOS : STARTER_WEEK_VIDEOS;
}

/** Does the plan include a second-language version of every weekly video? Practice only. */
export function secondLanguageIncluded(tier: string | null | undefined): boolean {
  return tier === "practice";
}

/**
 * Languages a clinic may pick as its second language: the 8 with a native
 * female and male narrator (the voice samples' languages, voices.ts). Italian
 * and Portuguese borrow the English voices, so they are not offered.
 */
export const SECOND_LANGUAGES: readonly string[] = SAMPLE_LANGUAGES;

/** The allow-list of (first, second) pairs: an offered language that is not the videos' own. */
export function allowedSecondLanguage(primary: string | null | undefined, second: string | null | undefined): boolean {
  return !!second && SECOND_LANGUAGES.includes(second) && second !== (primary ?? "");
}

/** The second languages a clinic writing in `primary` may pick, in the offered order. */
export function secondLanguageChoices(primary: string | null | undefined): string[] {
  return SECOND_LANGUAGES.filter((l) => allowedSecondLanguage(primary, l));
}
