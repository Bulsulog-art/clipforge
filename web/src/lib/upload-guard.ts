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

import { SOURCE_SECONDS_PER_CREDIT } from "@/lib/credit-pricing";
export const UPLOAD_MAX_MB = 50;
export const UPLOAD_MAX_BYTES = UPLOAD_MAX_MB * 1024 * 1024;

/** Where uploaded sources are stored (the worker downloads from here). */
export const RAW_BUCKET = "clipforge-videos-raw";

/** Multipart framing (boundaries, field names, the niche/language fields). */
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

/**
 * Shortest source the apps accept. A source under the 25 s clip minimum is no
 * longer refused: the worker turns it into one captioned clip of the whole
 * video (worker/src/source-limits.ts). Under a few seconds there is nothing
 * to caption, and the worker refuses below 4 s.
 */
export const MIN_SOURCE_SECONDS = 5;

/** Free accounts: the worker clips the first 5 minutes of a longer source. */
export const FREE_SOURCE_SECONDS = 300;

/**
 * The limits the iOS app reads from GET /api/jobs/direct-upload, so raising
 * UPLOAD_MAX_MB here (after the storage limit itself is raised) reaches the
 * app without an App Store release. This file is the one place the number lives.
 */
export function uploadLimits() {
  return {
    maxMB: UPLOAD_MAX_MB,
    maxBytes: UPLOAD_MAX_BYTES,
    minSourceSeconds: MIN_SOURCE_SECONDS,
    freeSourceSeconds: FREE_SOURCE_SECONDS,
    /** A clips job costs 1 credit per started this many seconds (lib/credit-pricing). */
    sourceSecondsPerCredit: SOURCE_SECONDS_PER_CREDIT,
  };
}

/** Video containers the direct upload accepts (the worker reads them with ffmpeg). */
export const UPLOAD_EXTENSIONS = ["mp4", "mov", "m4v", "webm", "mkv"] as const;
export type UploadExtension = (typeof UPLOAD_EXTENSIONS)[number];

const CONTENT_TYPES: Record<UploadExtension, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mkv: "video/x-matroska",
};

export function contentTypeFor(ext: UploadExtension): string {
  return CONTENT_TYPES[ext];
}

export function normaliseExtension(raw: unknown): UploadExtension | null {
  const ext = String(raw ?? "").trim().toLowerCase().replace(/^\./, "");
  return (UPLOAD_EXTENSIONS as readonly string[]).includes(ext) ? (ext as UploadExtension) : null;
}

/** Storage path for a new direct upload: always inside the caller's own folder. */
export function directUploadPath(userId: string, ext: UploadExtension, id: string = crypto.randomUUID()): string {
  return `${userId}/${id}.${ext}`;
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/**
 * True only for a path this user could have been handed by POST
 * /api/jobs/direct-upload: their own folder, a random id, a video extension.
 * Anything else (another user's folder, "..", a nested path) is refused before
 * storage is asked about it, so one account can never start a job on another
 * account's file.
 */
export function isOwnUploadPath(userId: string, path: unknown): path is string {
  if (typeof path !== "string" || !userId) return false;
  const re = new RegExp(`^([^/]+)/${UUID}\\.(${UPLOAD_EXTENSIONS.join("|")})$`);
  const m = re.exec(path);
  return !!m && m[1] === userId;
}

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
