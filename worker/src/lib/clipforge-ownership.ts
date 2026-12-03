/**
 * What a ClipForge job may touch with the service role (security round 2026-12-03, C1–C3).
 *
 * Several ClipForge rows are writable by their own user through PostgREST, and the worker used to
 * trust them: `clips` (policy "clip self update" covers every column, storage_path and job_id
 * included), `video_jobs` (policy "job self insert": any row, any storage_path or source_url, as long
 * as user_id is the caller's) and `clip_derivatives` (policy "derivative self all"). The worker reads
 * those rows with the service role, which ignores row-level security, so a user could point their own
 * row at another account's private upload, rendered clip or transcript and have it downloaded,
 * signed or posted for them (the same class as #308, the branding logo path). Every path and link
 * the worker is about to fetch is therefore checked against the job's user here, whatever row it
 * came from. Migration supabase/liman/0034_clipforge_owner_writes.sql takes the write privileges
 * away as well (apply by hand).
 */

/** One storage path segment as our own code writes them: no "..", "%", "?", "#", "\", spaces or a leading dot. */
const SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,199}$/;

/**
 * A storage path inside `<userId>/`, made only of plain segments. The URL parser turns `..`,
 * `%2e%2e` or `.%2e` into a parent directory (and `?`/`#` cut the path short) before a storage
 * request leaves, so a prefix check alone would let `<me>/../<victim>/clip.mp4` through.
 * Same rule as web/src/lib/security.ts isOwnedStoragePath and generate.ts isOwnAssetPath.
 */
export function isOwnStoragePath(path: unknown, userId: unknown): path is string {
  if (typeof path !== "string" || typeof userId !== "string" || !userId || path.length > 512) return false;
  const parts = path.split("/");
  return parts.length >= 2 && parts[0] === userId && parts.every((s) => SEGMENT.test(s));
}

/** The hosts POST /api/jobs accepts a link from (web/src/lib/security.ts ALLOWED_SOURCE_HOSTS). */
export const ALLOWED_SOURCE_HOSTS: ReadonlySet<string> = new Set([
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
 * A link yt-dlp may be given: an http(s) URL on an allowed host, written as one (no leading space
 * or dash, no credentials, no port). yt-dlp gets it as its first argument, so a value starting with
 * "-" would be read as one of yt-dlp's own options, and its generic extractor fetches any address,
 * inside the server's network too.
 */
export function isAllowedSourceUrl(u: unknown): u is string {
  if (typeof u !== "string" || u.length > 2048 || u !== u.trim() || !/^https?:\/\//i.test(u)) return false;
  try {
    const parsed = new URL(u);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    if (parsed.username || parsed.password || parsed.port) return false;
    return ALLOWED_SOURCE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}
