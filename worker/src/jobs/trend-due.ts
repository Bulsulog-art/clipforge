/**
 * Which niches need a new trend snapshot.
 *
 * The trend cron fires on every worker start, and the worker restarts on
 * every deploy (several a day on busy days). Without this check each restart
 * paid for ten new snapshots even when today's were already stored. A niche is
 * due only when its newest snapshot is older than `maxAgeMs`, or missing, or
 * has a timestamp we cannot read (a bad stamp must not block the daily run).
 */
export const TREND_SNAPSHOT_MAX_AGE_MS = 20 * 60 * 60 * 1000;

export function nichesDue(
  niches: readonly string[],
  latestCreatedAt: ReadonlyMap<string, string | null | undefined>,
  now: number,
  maxAgeMs: number = TREND_SNAPSHOT_MAX_AGE_MS,
): string[] {
  return niches.filter((niche) => {
    const stamp = latestCreatedAt.get(niche);
    if (!stamp) return true;
    const t = Date.parse(stamp);
    if (!Number.isFinite(t)) return true;
    const age = now - t;
    // A stamp in the future (clock skew) counts as fresh only within the window.
    return age >= maxAgeMs || age < -maxAgeMs;
  });
}
