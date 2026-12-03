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

/** A backslash, any whitespace (Unicode spaces included) or a control character. None belongs inside a link. */
const UNSAFE_IN_LINK = /[\\\s\u0000-\u001f\u007f-\u009f]/;

/**
 * The form of a source link that yt-dlp is given, or null when the link may not be fetched.
 *
 * The ends are trimmed first (JS trim, so a non-breaking space too): the iPhone app sends the text
 * field as typed, and yt-dlp always trimmed it. What is left must be an http(s) URL on an allowed
 * host, with no backslash, whitespace or control character anywhere, no credentials and no port.
 * The answer is the WHATWG serialisation (`new URL(link).href`), and that string, not the one in the
 * row, is what yt-dlp gets. The host check reads the URL the way a browser does, but yt-dlp reads it
 * with Python's urlsplit: in `http://www.tiktok.com\@169.254.169.254/` the browser parser treats
 * the backslash as a path separator (host www.tiktok.com) while Python treats `www.tiktok.com\` as
 * a user name and connects to 169.254.169.254 (security round 2026-12-03, C2). A backslash is
 * refused, and the href has none: in it the host is the one that was checked, for both parsers.
 * Since yt-dlp takes the link as its first argument, "-…" (one of its own options) cannot pass the
 * scheme test. Same rule as web/src/lib/security.ts normaliseSourceUrl.
 */
export function normaliseSourceUrl(u: unknown): string | null {
  if (typeof u !== "string") return null;
  const link = u.trim();
  if (!link || link.length > 2048 || UNSAFE_IN_LINK.test(link) || !/^https?:\/\//i.test(link)) return null;
  let parsed: URL;
  try {
    parsed = new URL(link);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  if (parsed.username || parsed.password || parsed.port) return null;
  if (!ALLOWED_SOURCE_HOSTS.has(parsed.hostname.toLowerCase())) return null;
  return parsed.href;
}

/** A link yt-dlp may be given (see normaliseSourceUrl; fetch the normalised form, never the raw string). */
export function isAllowedSourceUrl(u: unknown): u is string {
  return normaliseSourceUrl(u) !== null;
}
