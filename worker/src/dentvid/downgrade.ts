/**
 * A Practice week made at Starter's size because the spend guard refused its extras (jobs.ts R3).
 * Sent to the web app as the ready notice's `downgraded` field (the web's zod body strips unknown
 * keys, so an older web app ignores it) and kept in Redis under DOWNGRADED_WEEK_KEY for the
 * library, so the ready email and the app can say the extras follow.
 *
 * Its own module (not notify.ts) so the many tests that mock notify.js need not know about it.
 */
export type WeekDowngrade = { promised: number; made: number; secondLanguage: string | null; reason: string };
export const DOWNGRADED_WEEK_KEY = (clinicId: string, week: string) => `dv:weekdowngrade:${clinicId}:${week}`;
