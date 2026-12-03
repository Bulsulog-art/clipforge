import { timingSafeEqual } from "node:crypto";

// Shared security primitives so the API routes can use them and the
// vitest suite can test them independently of Next's request plumbing.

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

/** A backslash, any whitespace (Unicode spaces included) or a control character. None belongs inside a link. */
const UNSAFE_IN_LINK = /[\\\s\u0000-\u001f\u007f-\u009f]/;

/**
 * The form of a source link we store, queue and hand to yt-dlp, or null when it may not be used.
 * Same rule as the worker (worker/src/lib/clipforge-ownership.ts normaliseSourceUrl), so nothing
 * is queued that the worker refuses:
 *  - the ends are trimmed (JS trim, so a non-breaking space too: the iPhone app sends the text field
 *    as typed);
 *  - then no backslash, whitespace or control character may be left anywhere. In
 *    `http://www.tiktok.com\@169.254.169.254/` this parser sees host www.tiktok.com (the backslash
 *    is a path separator to it) while yt-dlp's Python urlsplit sees a user name and connects to
 *    169.254.169.254 (security round 2026-12-03, C2);
 *  - an http(s) URL on an allowed host, without credentials or a port;
 *  - the answer is `new URL(link).href`, the one form both parsers read the same way.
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

/** A source link we may use (see normaliseSourceUrl; store and queue the normalised form). */
export function isAllowedSourceUrl(u: unknown): boolean {
  return normaliseSourceUrl(u) !== null;
}

/**
 * One storage path segment as our own code writes them (`<uid>/<job>/clip-0.mp4`,
 * `<uid>/generate-assets/<uuid>.mp4`). No `%`, `?`, `#`, `\`, spaces or a
 * leading dot: storage-js puts the path into the request URL unencoded, and
 * the URL parser turns `%2e%2e` / `.%2e` into `..` (and `?` / `#` cut the
 * path short) BEFORE the request leaves, so a literal-".." check alone let
 * `<me>/%2e%2e/<victim>/clip.mp4` reach the victim's file.
 */
const PATH_SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,199}$/;

/** A path inside `<userId>/`, made only of plain segments (see PATH_SEGMENT). */
export function isOwnedStoragePath(path: string, userId: string): boolean {
  if (typeof path !== "string" || path.length > 512 || !userId) return false;
  const parts = path.split("/");
  return parts.length >= 2 && parts[0] === userId && parts.every((p) => PATH_SEGMENT.test(p));
}

export function isOwnedPath(path: string | null | undefined, userId: string): boolean {
  if (!path) return true; // optional field — empty is OK
  return isOwnedStoragePath(path, userId);
}

/** Buckets /api/storage/sign may sign from (exact names: the bucket goes into the URL too). */
export const SIGNABLE_BUCKETS = new Set(["clipforge-videos-rendered", "clipforge-thumbnails"]);

export function bearerEquals(headerValue: string | null, secret: string | undefined): boolean {
  if (!secret || !headerValue) return false;
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(headerValue);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
