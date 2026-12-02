import fs from "node:fs/promises";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readyLogo } from "../dental/logo.js";
import { isOwnBrandingLogoPath } from "../lib/branding-path.js";
import { logger } from "../logger.js";

/**
 * A ClipForge user's branding logo, made safe for the overlay that decodes it
 * for every clip: read within the logo limits (dental/logo.ts readyLogo:
 * header checks, capped and timed decode) and re-encoded as a PNG of at most
 * 1024 px, kept in its own folder of the job. Null when it is not a usable
 * image: the clips are then made without it, never failed by it.
 */
/** A ClipForge branding upload may be up to a 5000 px square (its route allows 2 MB, no dimension check). */
export const BRANDING_MAX_MEGAPIXELS = 25;

export async function boundedBrandingLogo(bytes: Uint8Array, work: string): Promise<{ file: string } | { refused: string }> {
  const dir = await fs.mkdtemp(path.join(work, "branding-"));
  const ready = await readyLogo(bytes, dir, undefined, { normalise: null, maxMegapixels: BRANDING_MAX_MEGAPIXELS });
  return ready.ok ? { file: ready.file } : { refused: ready.reason };
}

export type BrandingArgs = { localLogoPath: string; position: string; opacity: number };

/**
 * A paying user's custom branding for this job, or undefined (no row, not their own file: the row
 * is user-writable and the path is signed with the service role, lib/branding-path.ts; not a
 * usable image, a failed download): the clips are then made without the logo, never failed by it.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any schema (the worker client is on clipforge)
export async function loadBranding(db: SupabaseClient<any, any, any>, job: { userId: string; jobId: string }, work: string): Promise<BrandingArgs | undefined> {
  const { data: row } = await db.from("clip_branding").select("logo_path, position, opacity").eq("user_id", job.userId).maybeSingle();
  if (!row?.logo_path) return undefined;
  if (!isOwnBrandingLogoPath(job.userId, row.logo_path)) {
    logger.warn({ jobId: job.jobId }, "branding logo_path is not the user's own branding file — ignored, rendering without logo");
    return undefined;
  }
  try {
    const { data: signed } = await db.storage.from("clipforge-faces").createSignedUrl(row.logo_path, 60 * 60);
    if (!signed?.signedUrl) return undefined;
    const dl = await fetch(signed.signedUrl);
    const bytes = dl.ok ? new Uint8Array(await dl.arrayBuffer()) : null;
    if (!bytes) return undefined;
    // Read within the logo limits and re-encoded as a bounded PNG: the overlay decodes it for every clip.
    const bounded = await boundedBrandingLogo(bytes, work);
    if ("refused" in bounded) {
      logger.warn({ jobId: job.jobId, reason: bounded.refused }, "branding logo is not a usable image — rendering without logo");
      return undefined;
    }
    const args = { localLogoPath: bounded.file, position: (row.position as string) ?? "bottom-right", opacity: Number(row.opacity ?? 0.85) };
    logger.info({ jobId: job.jobId, position: args.position }, "custom branding loaded");
    return args;
  } catch (e) {
    logger.warn({ jobId: job.jobId, err: (e as Error).message }, "branding load failed — rendering without logo");
    return undefined;
  }
}
