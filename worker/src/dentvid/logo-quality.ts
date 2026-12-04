import type { SupabaseClient } from "@supabase/supabase-js";
import { logger } from "../logger.js";
import { LOGO_PIPELINE_VERSION, logoQualitySchema, storedLogoQualitySchema, type LogoQuality } from "../remotion/logo-normalise.js";

/** A stored quality as read back (tolerant of what a newer pipeline wrote). */
export type StoredQuality = Pick<LogoQuality, "v" | "score" | "grade" | "reasons" | "fixes" | "mode" | "treatment" | "plate" | "brand" | "path" | "by">;

/**
 * What the database says about this logo file's quality (migration 0032):
 *   fresh    a quality that describes this very file: its mode (the clinic's
 *            choice of cleaned or original) and plate decision are final
 *   none     the row was read and has none for this file (the iPhone app,
 *            a logo stored before the pipeline, a quality of an older file):
 *            the worker cleans and measures it, and may store that
 *   stale    the worker's own measurement of this file, by an older pipeline
 *            (v below LOGO_PIPELINE_VERSION), of a logo it cleans: it holds no
 *            clinic choice (the worker cleans such a file again on every job
 *            anyway), only an older score, so it is measured again and
 *            replaced when the new measurement differs. Its mode and brand
 *            are still read as on main meanwhile (loadClinic). Never a quality the web wrote, never mode "original"
 *            (the clinic's choice), never a browser-cleaned (marked) file:
 *            those stay fresh (KM-100: the test week's photographed print was
 *            stored as 92 "great" by pipeline 1)
 *   unknown  it could not be read (no column before 0032, an error, a value
 *            this code cannot parse): the clinic's choice is not known, so the
 *            file is drawn as it is and nothing is written
 */
export type StoredLogoQuality =
  | { state: "fresh"; quality: StoredQuality }
  | { state: "stale"; quality: StoredQuality }
  | { state: "none" }
  | { state: "unknown"; reason: string };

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
    const quality = parsed.data as StoredQuality;
    if (quality.by === "worker" && quality.mode === "cleaned" && quality.v < LOGO_PIPELINE_VERSION) return { state: "stale", quality };
    return { state: "fresh", quality };
  } catch (e) {
    return { state: "unknown", reason: (e as Error).message };
  }
}

/** What a clinic or a render reads from a quality; a stale row that agrees on all of it is left as it is. */
const MEASURED = ["score", "grade", "reasons", "fixes", "mode", "treatment", "plate", "brand"] as const;
function sameMeasurement(a: LogoQuality, b: StoredQuality): boolean {
  return MEASURED.every((k) => JSON.stringify(a[k] ?? null) === JSON.stringify(b[k] ?? null));
}

/**
 * Logs the logo's quality for ops (one line per job: the score distribution is
 * a query over these and over dentvid_clinics.logo_quality) and stores the
 * worker's measurement only when the row was read and holds none for this
 * file, or holds the worker's own stale one (an older pipeline's) that the new
 * measurement disagrees with (the same score, reasons and brand stay). The write
 * is conditional on the row still having this logo and, for none, no quality
 * for it; for stale, exactly the stale quality read (the worker's, cleaned,
 * that version, this path). A clinic's choice saved meanwhile is never
 * overwritten. A measurement of a browser-cleaned (marked) file never
 * replaces anything, nor one in mode "original". Never fails the job.
 */
export async function recordLogoQuality(
  db: SupabaseClient,
  clinicId: string,
  key: string,
  q: LogoQuality,
  stored: StoredLogoQuality,
  opts: { marked?: boolean } = {},
): Promise<void> {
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
  const replace = stored.state === "stale" && !opts.marked && q.mode === "cleaned" && q.v > stored.quality.v && !sameMeasurement(q, stored.quality);
  if (stored.state !== "none" && !replace) return;
  try {
    // The mode and plate decision are the file's own when it carries them (a browser-cleaned PNG), else "cleaned" here.
    const row = logoQualitySchema.parse({ ...q, path: key, by: "worker", at: new Date().toISOString() });
    const update = db.from("dentvid_clinics").update({ logo_quality: row }).eq("id", clinicId).eq("logo_path", key);
    const { error } =
      stored.state === "stale"
        ? await update
            .eq("logo_quality->>by", "worker")
            .eq("logo_quality->>mode", "cleaned")
            .eq("logo_quality->>path", key)
            .eq("logo_quality->>v", String(stored.quality.v))
        : await update.or(`logo_quality.is.null,logo_quality->>path.neq."${key}"`);
    // Before migration 0032 the column is not there: expected, so not a warning on every job.
    if (error) (/logo_quality/.test(error.message) ? logger.info : logger.warn)({ clinicId, err: error.message }, "dentvid: logo quality not stored");
  } catch (e) {
    logger.warn({ clinicId, err: (e as Error).message }, "dentvid: logo quality not stored");
  }
}
