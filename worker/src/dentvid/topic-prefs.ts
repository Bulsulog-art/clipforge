import type { SupabaseClient } from "@supabase/supabase-js";
import { logger } from "../logger.js";
import { cleanAvoid } from "../dental/strategist.js";
import { MAX_REQUESTS_PER_WEEK } from "./topic-requests.js";

/**
 * "Who chooses the topics?" (web: lib/dentvid/topic-prefs.ts, table
 * dentvid_topic_prefs, migration 0039; owner direction 2026-12-06).
 *
 *   mode "auto" (default)  the strategist plans the week; at most
 *                          MAX_REQUESTS_PER_WEEK of the clinic's own topics
 *                          are planned first, so the week stays varied.
 *   mode "own"             the clinic chooses: up to OWN_MODE_REQUESTS of its
 *                          topics are planned first (never more than the
 *                          week holds), and the strategist plans the rest.
 *   avoid                  subjects the strategist's own plan stays away from.
 *
 * Neither loosens anything: a chosen topic is planned through the same
 * service and banned-word filters and written and reviewed like every video
 * (dental/strategist.ts, dental/week.ts), and `avoid` only removes topics.
 * No extra paid call is made for either: the week is still one strategist
 * call and the same number of videos.
 *
 * Fails soft, like the suggestions: a database without 0039, a read error or
 * a row that does not parse means the default (auto, nothing left out),
 * never a failed week.
 */

export const OWN_MODE_REQUESTS = 5;

export type TopicMode = "auto" | "own";
export type TopicPrefs = { mode: TopicMode; avoid: string[] };
export const DEFAULT_TOPIC_PREFS: TopicPrefs = { mode: "auto", avoid: [] };

/** A stored row as the worker reads it; anything unexpected is the default. */
export function parseTopicPrefs(row: unknown): TopicPrefs {
  const r = (row ?? {}) as { mode?: unknown; avoid?: unknown };
  return { mode: r.mode === "own" ? "own" : "auto", avoid: cleanAvoid(r.avoid) };
}

/** The clinic's choice; the default when there is no row, no table, or the read fails. Never throws. */
export async function loadTopicPrefs(db: SupabaseClient, clinicId: string): Promise<TopicPrefs> {
  try {
    const { data, error } = await db.from("dentvid_topic_prefs").select("mode, avoid").eq("clinic_id", clinicId).maybeSingle();
    if (error) {
      // Before 0039 this is every week of every clinic: expected, so not a warning.
      const missing = error.code === "42P01" || error.code === "PGRST205" || /does not exist|could not find the table/i.test(error.message ?? "");
      logger[missing ? "info" : "warn"]({ clinicId, err: error.message }, missing ? "dentvid: topic choice table not there yet (0039); planning as usual" : "dentvid: topic choice not read; planning as usual");
      return DEFAULT_TOPIC_PREFS;
    }
    return data ? parseTopicPrefs(data) : DEFAULT_TOPIC_PREFS;
  } catch (e) {
    logger.warn({ clinicId, err: (e as Error).message }, "dentvid: topic choice not read; planning as usual");
    return DEFAULT_TOPIC_PREFS;
  }
}

/**
 * How many of the clinic's own topics one week plans first: three when
 * DentVideo chooses, five when the clinic does, and never more than the
 * week's videos (`weekSize`), so a chosen topic is not planned only to be cut.
 */
export function requestLimit(mode: TopicMode, weekSize: number): number {
  const cap = mode === "own" ? OWN_MODE_REQUESTS : MAX_REQUESTS_PER_WEEK;
  return Math.max(0, Math.min(cap, Math.floor(weekSize)));
}
