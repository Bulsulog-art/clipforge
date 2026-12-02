import type { SupabaseClient } from "@supabase/supabase-js";
import { logger } from "../logger.js";
import { logoQualitySchema, storedLogoQualitySchema, type LogoQuality } from "../remotion/logo-normalise.js";

/** A stored quality as read back (tolerant of what a newer pipeline wrote). */
export type StoredQuality = Pick<LogoQuality, "v" | "score" | "grade" | "reasons" | "fixes" | "mode" | "treatment" | "plate" | "brand" | "path" | "by">;

/**
 * What the database says about this logo file's quality (migration 0032):
 *   fresh    a quality that describes this very file: its mode (the clinic's
 *            choice of cleaned or original) and plate decision are final
 *   none     the row was read and has none for this file (the iPhone app,
 *            a logo stored before the pipeline, a quality of an older file):
 *            the worker cleans and measures it, and may store that
 *   unknown  it could not be read (no column before 0032, an error, a value
 *            this code cannot parse): the clinic's choice is not known, so the
 *            file is drawn as it is and nothing is written
 */
export type StoredLogoQuality = { state: "fresh"; quality: StoredQuality } | { state: "none" } | { state: "unknown"; reason: string };

export async function storedLogoQuality(db: SupabaseClient, clinicId: string, key: string): Promise<StoredLogoQuality> {
  try {
    const { data, error } = await db.from("dentvid_clinics").select("logo_quality").eq("id", clinicId).maybeSingle();
    if (error) return { state: "unknown", reason: error.message };
    if (!data) return { state: "unknown", reason: "no clinic row" };
    const raw = (data as { logo_quality?: unknown }).logo_quality;
    if (raw === null || raw === undefined) return { state: "none" };
    const path = typeof raw === "object" && raw ? (raw as { path?: unknown }).path : undefined;
    if (typeof path === "string" && path !== key) return { state: "none" }; // it describes an older file
    const parsed = storedLogoQualitySchema.safeParse(raw);
    if (!parsed.success || parsed.data.path !== key) return { state: "unknown", reason: "unreadable logo_quality" };
    return { state: "fresh", quality: parsed.data as StoredQuality };
  } catch (e) {
    return { state: "unknown", reason: (e as Error).message };
  }
}

/**
 * Logs the logo's quality for ops (one line per job: the score distribution is
 * a query over these and over dentvid_clinics.logo_quality) and stores the
 * worker's measurement only when the row was read and holds none for this
 * file. The write is conditional on the row still having this logo and no
 * quality for it, so a clinic's choice saved meanwhile is never overwritten.
 * Never fails the job.
 */
export async function recordLogoQuality(db: SupabaseClient, clinicId: string, key: string, q: LogoQuality, stored: StoredLogoQuality): Promise<void> {
  logger.info(
    {
      clinicId,
      score: q.score,
      grade: q.grade,
      reasons: q.reasons,
      fixes: q.fixes,
      background: q.background,
      treatment: q.treatment,
      stored: stored.state,
      storedScore: stored.state === "fresh" ? stored.quality.score : undefined,
    },
    "dentvid: logo quality",
  );
  if (stored.state !== "none") return;
  try {
    // The mode and plate decision are the file's own when it carries them (a browser-cleaned PNG), else "cleaned" here.
    const row = logoQualitySchema.parse({ ...q, path: key, by: "worker", at: new Date().toISOString() });
    const { error } = await db
      .from("dentvid_clinics")
      .update({ logo_quality: row })
      .eq("id", clinicId)
      .eq("logo_path", key)
      .or(`logo_quality.is.null,logo_quality->>path.neq."${key}"`);
    // Before migration 0032 the column is not there: expected, so not a warning on every job.
    if (error) (/logo_quality/.test(error.message) ? logger.info : logger.warn)({ clinicId, err: error.message }, "dentvid: logo quality not stored");
  } catch (e) {
    logger.warn({ clinicId, err: (e as Error).message }, "dentvid: logo quality not stored");
  }
}
