/**
 * What a clips job may read, checked again in the worker (CF-SEC-2/CF-SEC-3).
 *
 * The web routes validate a source before queueing it, but a video_jobs row
 * can reach the worker by other ways (a retry of an old row, a remix that
 * followed a rewritten clips.job_id, a row inserted through PostgREST). The
 * worker reads storage with the service role and runs yt-dlp on its own
 * network, so it must not trust the payload.
 */

/** One plain storage path segment (no %, ?, #, \, spaces or leading dot; see web lib/security.ts). */
const PATH_SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,199}$/;

/** A storage path inside `<userId>/`, made only of plain segments. */
export function isOwnAssetPath(storagePath: unknown, userId: string): boolean {
  if (typeof storagePath !== "string" || storagePath.length > 512 || !userId) return false;
  const parts = storagePath.split("/");
  return parts.length >= 2 && parts[0] === userId && parts.every((s) => PATH_SEGMENT.test(s));
}

/** Mirrors web/src/lib/security.ts ALLOWED_SOURCE_HOSTS. */
export const ALLOWED_SOURCE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "tiktok.com",
  "www.tiktok.com",
  "m.tiktok.com",
  "vm.tiktok.com",
  "vt.tiktok.com",
]);

/**
 * The link as yt-dlp may receive it, or null. https only, an allowed host,
 * and the normalised href (so it always starts with "https://" and can never
 * be read as a yt-dlp option).
 */
export function safeSourceUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 2048) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith("-")) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password || parsed.port) return null;
  if (!ALLOWED_SOURCE_HOSTS.has(parsed.hostname.toLowerCase())) return null;
  return parsed.href;
}
