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

export function isAllowedSourceUrl(u: string): boolean {
  try {
    const parsed = new URL(u);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    return ALLOWED_SOURCE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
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
