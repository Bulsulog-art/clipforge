import { ELEVEN_VOICES } from "../dental/elevenlabs.js";

/**
 * What each plan makes every week (owner decision 2026-12-02, prices unchanged):
 *
 *   Starter   5 videos a week, in the clinic's language
 *   Practice  7 videos a week, and every one of them also in a second
 *             language the clinic picks (narrated and captioned in it), plus
 *             its own recordings and filming cards as before
 *   Group     unchanged: 5 a week, no second language (custom terms by contact)
 *
 * The worker reads the tier from the clinic row (dentvid_clinics.plan_tier)
 * when each week job runs, so a downgrade or a cancellation stops the extras
 * from the next week on, and a Starter clinic is made exactly what it was
 * made before. Mirrored by web/src/lib/dentvid/entitlements.ts
 * (entitlements.test.ts there reads this file and fails on any difference).
 */

/** Videos a Starter (and Group) week promises: the count every week job had before Practice grew. */
export const STARTER_WEEK_VIDEOS = 5;
/** Videos a Practice week promises. */
export const PRACTICE_WEEK_VIDEOS = 7;

/** The week's promised count for a plan tier. Unknown or missing tier: Starter's five. */
export function weekVideosFor(tier: string | null | undefined): number {
  return tier === "practice" ? PRACTICE_WEEK_VIDEOS : STARTER_WEEK_VIDEOS;
}

/** Does the plan include a second-language version of every weekly video? Practice only. */
export function secondLanguageIncluded(tier: string | null | undefined): boolean {
  return tier === "practice";
}

/**
 * Languages a clinic may pick as its second language: those with a native
 * female and male narrator of their own in ELEVEN_VOICES. Italian and
 * Portuguese still borrow the English voices, so they are not offered (a
 * second language is only worth having when it sounds native); once a native
 * voice is added to the map they appear here by themselves.
 */
export const SECOND_LANGUAGES: readonly string[] = Object.keys(ELEVEN_VOICES).filter(
  (l) => l === "en" || (ELEVEN_VOICES[l].female !== ELEVEN_VOICES.en.female && ELEVEN_VOICES[l].male !== ELEVEN_VOICES.en.male),
);

/**
 * The allow-list of (primary, second) pairs: the second is one of
 * SECOND_LANGUAGES and is not the primary. Any primary language may have one
 * (an Italian clinic can add English).
 */
export function allowedSecondLanguage(primary: string | null | undefined, second: string | null | undefined): boolean {
  if (!second || !SECOND_LANGUAGES.includes(second)) return false;
  return second !== (primary ?? "");
}

/**
 * The second language this week's videos are also made in, or null: the
 * plan must include it and the clinic's pick must be an allowed pair. A pick
 * left over from Practice after a downgrade is simply not used.
 */
export function weekSecondLanguage(tier: string | null | undefined, profile: { language?: string; secondLanguage?: string }): string | null {
  if (!secondLanguageIncluded(tier)) return null;
  return allowedSecondLanguage(profile.language, profile.secondLanguage) ? profile.secondLanguage! : null;
}

/**
 * How much longer a Practice week takes than a Starter week on the render box, for the
 * dispatch's deadline projection (schedule.ts projectedLate) and to read a measured Practice
 * week as Starter-week minutes (capacity.ts).
 *
 * Measured 2026-12-02 (docs/CAPACITY.md, the first real Practice week through runDentvidWeek on a
 * shared 4-vCPU sandbox, load average ~15): 45.5 minutes in all, 22.7 for the seven first-language
 * videos (one more topic turned down by the reviewers) and 22.8 for the seven Spanish versions.
 * A version is NOT cheaper than a video, as the first estimate (2.4, ≈ 1.9 min a version) assumed:
 * its Claude calls take ~0.3 min, but its render and mastering take as long as the original's.
 * A Starter week at the same per-video rate is 22.7 × 5/7 ≈ 16.2 min, so 45.5 / 16.2 ≈ 2.8.
 * One measurement: replace it with the production median once Practice weeks have run.
 */
export const PRACTICE_WEEK_WEIGHT = 2.8;

/** A week's weight in render-box time: 1 for Starter and Group, PRACTICE_WEEK_WEIGHT for Practice. */
export function weekWeightFor(tier: string | null | undefined): number {
  return tier === "practice" ? PRACTICE_WEEK_WEIGHT : 1;
}

/**
 * Narrations one clinic's weekly batch needs: its videos, and each one again
 * in the second language. Practice is sized as if a second language were set
 * (the worst case: a clinic can set it any day), for the ElevenLabs quota
 * look-ahead and the spend guard.
 */
export function narrationsPerWeekFor(tier: string | null | undefined): number {
  return weekVideosFor(tier) * (secondLanguageIncluded(tier) ? 2 : 1);
}

/** The batch's narrations for `paying` clinics of which `practice` are on Practice. */
export function weeklyNarrations(paying: number, practice: number): number {
  const p = Math.max(0, Math.min(practice, paying));
  return (paying - p) * narrationsPerWeekFor("starter") + p * narrationsPerWeekFor("practice");
}
