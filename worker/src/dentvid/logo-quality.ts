import type { SupabaseClient } from "@supabase/supabase-js";
import { logger } from "../logger.js";
import { LOGO_PIPELINE_VERSION, logoQualitySchema, type LogoQuality } from "../remotion/logo-normalise.js";

/**
 * The logo quality stored with the clinic (migration 0032), when it describes
 * this very logo file. Null before the migration (the column is not there),
 * for a logo stored without one (the iPhone app, older uploads), or for an
 * unreadable row: then the worker measures it itself.
 */
export async function storedLogoQuality(db: SupabaseClient, clinicId: string, key: string): Promise<LogoQuality | null> {
  try {
    const { data, error } = await db.from("dentvid_clinics").select("logo_quality").eq("id", clinicId).maybeSingle();
    if (error || !data) return null;
    const parsed = logoQualitySchema.safeParse((data as { logo_quality?: unknown }).logo_quality);
    return parsed.success && parsed.data.path === key ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * Logs the logo's quality for ops (one line per job: the score distribution is
 * a query over these and over dentvid_clinics.logo_quality) and stores the
 * worker's measurement when the clinic has none for this file, or one from an
 * older pipeline. The browser's own measurement (of the file as chosen, before
 * it was scaled down) is kept. Never fails the job.
 */
export async function recordLogoQuality(db: SupabaseClient, clinicId: string, key: string, q: LogoQuality, stored: LogoQuality | null): Promise<void> {
  logger.info(
    { clinicId, score: q.score, grade: q.grade, reasons: q.reasons, fixes: q.fixes, background: q.background, mode: q.mode, storedScore: stored?.score },
    "dentvid: logo quality",
  );
  if (stored && stored.v >= LOGO_PIPELINE_VERSION) return;
  try {
    const row = logoQualitySchema.parse({ ...q, ...(stored ? { mode: stored.mode } : {}), path: key, by: "worker", at: new Date().toISOString() });
    const { error } = await db.from("dentvid_clinics").update({ logo_quality: row }).eq("id", clinicId);
    // Before migration 0032 the column is not there: expected, so not a warning on every job.
    if (error) (/logo_quality/.test(error.message) ? logger.info : logger.warn)({ clinicId, err: error.message }, "dentvid: logo quality not stored");
  } catch (e) {
    logger.warn({ clinicId, err: (e as Error).message }, "dentvid: logo quality not stored");
  }
}

