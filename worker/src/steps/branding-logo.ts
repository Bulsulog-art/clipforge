import fs from "node:fs/promises";
import path from "node:path";
import { readyLogo } from "../dental/logo.js";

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
