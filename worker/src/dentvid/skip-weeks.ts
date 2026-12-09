import type { SupabaseClient } from "@supabase/supabase-js";
import { logger } from "../logger.js";
import { TransientWeekError } from "./retry.js";

/**
 * Weeks a clinic asked us not to make videos for (web: lib/dentvid/skip-weeks.ts,
 * table dentvid_skip_weeks, migration 0044): the clinic is closed that week.
 *
 * For a skipped week nothing is made and nothing is spent:
 *   - the Saturday dispatch queues no job for the clinic (schedule.ts);
 *   - a week job that reaches the worker anyway (queued before the clinic
 *     skipped it, a requeue by hand) makes nothing: weekSkipped is checked in
 *     jobs.ts makeWeek before the budget and before any paid call;
 *   - a declined video of that week is not replaced (replacement.ts);
 *   - the watchdogs do not count the week as late and do not re-queue it
 *     (watchdog.ts, delivery.ts), so no "running late" email goes out.
 *
 * It is not a billing pause: the subscription keeps running (the web says so
 * where the clinic skips a week).
 *
 * A database without 0044 has no skipped weeks: every week is made as before.
 * A read that fails for another reason is never "not skipped" where money is
 * at stake: weekSkipped throws (transient), so the job is retried instead of
 * making a week the clinic asked us not to make.
 */

const TABLE = "dentvid_skip_weeks";

export const isMissingTable = (e: { code?: string; message?: string } | null | undefined): boolean =>
  !!e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|could not find the table/i.test(e.message ?? ""));

/** Did the clinic skip this week? Throws (transient) when it cannot be read; false before 0044. */
export async function weekSkipped(db: Pick<SupabaseClient, "from">, clinicId: string, week: string): Promise<boolean> {
  const { data, error } = await db.from(TABLE).select("week_of").eq("clinic_id", clinicId).eq("week_of", week).limit(1);
  if (error) {
    if (isMissingTable(error)) return false;
    throw new TransientWeekError(`skipped weeks of clinic ${clinicId} could not be read (service unavailable): ${error.message}`);
  }
  return (data ?? []).length > 0;
}

/** Rows per request, as schedule.ts ACTIVE_PAGE: PostgREST caps a response. */
const PAGE = 1000;

/** The clinics that skipped this week. Empty before 0044. Throws when it cannot be read. */
export async function skippedClinics(db: Pick<SupabaseClient, "from">, week: string): Promise<Set<string>> {
  const out = new Set<string>();
  for (let from = 0; from < 200_000; from += PAGE) {
    const { data, error } = await db.from(TABLE).select("clinic_id").eq("week_of", week).order("clinic_id", { ascending: true }).range(from, from + PAGE - 1);
    if (error) {
      if (isMissingTable(error)) return out;
      throw new Error(`skipped weeks: ${error.message}`);
    }
    const rows = (data ?? []) as { clinic_id: string }[];
    for (const r of rows) out.add(r.clinic_id);
    if (rows.length < PAGE) break;
  }
  return out;
}

/** Of these clinics, the ones that skipped this week. Empty before 0044. Throws when it cannot be read. */
export async function skippedAmong(db: Pick<SupabaseClient, "from">, clinicIds: string[], week: string): Promise<Set<string>> {
  if (!clinicIds.length) return new Set();
  const { data, error } = await db.from(TABLE).select("clinic_id").in("clinic_id", clinicIds).eq("week_of", week);
  if (error) {
    if (isMissingTable(error)) return new Set();
    throw new Error(`skipped weeks: ${error.message}`);
  }
  return new Set(((data ?? []) as { clinic_id: string }[]).map((r) => r.clinic_id));
}

/**
 * As skippedClinics, for callers that must keep going when it cannot be read
 * (the dispatch, the watchdogs): an unreadable list is "nobody skipped", said
 * in the log. The worker's own check (weekSkipped) still stops a skipped week
 * before it spends, so the only cost of a failed read is a job that makes nothing.
 */
export async function skippedClinicsOrNone(db: Pick<SupabaseClient, "from">, week: string): Promise<Set<string>> {
  try {
    return await skippedClinics(db, week);
  } catch (e) {
    logger.warn({ week, err: (e as Error).message }, "dentvid: skipped weeks could not be read; treating the week as not skipped by anyone (the week job checks again before it spends)");
    return new Set();
  }
}
