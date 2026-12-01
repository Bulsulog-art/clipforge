/**
 * Limits for POST /api/jobs/upload, checked before the body is read.
 *
 * Measured 2026-12-01 (docs/CLIPFORGE_MONETIZATION.md): no uploaded source in
 * the ClipForge project was ever larger than 4.3 MB or longer than 40 s, while
 * 17 of 30 people who pressed "Start render" in the app never got a job row.
 * Two ceilings sit under the 4 GB this route used to advertise:
 *
 *  1. Next.js clones the request body for middleware and hands the route only
 *     the first 10 MB (`middlewareClientMaxBodySize`). The route then failed to
 *     parse a truncated multipart body. Fixed by keeping this route out of the
 *     middleware matcher (the route does its own Origin check and rate limit).
 *  2. The Supabase project is on the Free plan, whose storage refuses any
 *     object over 50 MB. That cannot be raised in code: UPLOAD_MAX_MB says so
 *     up front instead of letting a 300 MB upload run and fail at the end.
 *
 * Raise UPLOAD_MAX_MB only after the storage limit itself has been raised.
 */
export const UPLOAD_MAX_MB = 50;
export const UPLOAD_MAX_BYTES = UPLOAD_MAX_MB * 1024 * 1024;

/** Multipart framing (boundaries, field names, the niche/language fields). */
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

/** The worker only cuts clips of 25 s or more (pipeline.ts minSec). */
export const MIN_SOURCE_SECONDS = 30;

export const TOO_BIG_MESSAGE =
  `That video is over ${UPLOAD_MAX_MB} MB. Trim it or export it at a lower resolution, then try again.`;

export const NO_CREDITS_MESSAGE = "You have no credits left. Get more credits to start a render.";

/**
 * Error for a request whose declared size is already over the limit, or null.
 * A missing or unreadable Content-Length is allowed through: the parsed file
 * size is checked again after the body is read.
 */
export function contentLengthError(header: string | null, maxBytes = UPLOAD_MAX_BYTES): string | null {
  if (!header) return null;
  const n = Number(header);
  if (!Number.isFinite(n) || n < 0) return null;
  return n > maxBytes + MULTIPART_OVERHEAD_BYTES ? TOO_BIG_MESSAGE : null;
}

/** Error for the parsed file, or null when it can be stored. */
export function fileSizeError(bytes: number, maxBytes = UPLOAD_MAX_BYTES): string | null {
  if (!Number.isFinite(bytes) || bytes <= 0) return "That file looks empty. Pick another video.";
  return bytes > maxBytes ? TOO_BIG_MESSAGE : null;
}
