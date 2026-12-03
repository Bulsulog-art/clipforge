/**
 * Shapes for the upload refusal log (CF-FR-1, app_events 'upload_refused').
 * Kept out of the route: a Next.js route file may only export handlers.
 */

/** Why an upload was refused. Recorded so a refusal is visible in data and logs. */
export type UploadRefusal =
  | "rate_limited" | "bad_origin" | "too_big_declared" | "unauthorized" | "quota"
  | "no_credits" | "bad_body" | "missing_file" | "empty" | "too_big" | "bad_type"
  | "storage" | "db" | "queue";

/** Coarse size bucket from the declared Content-Length; never the exact size. */
export function sizeBucket(header: string | null): string {
  if (!header) return "unknown";
  const n = Number(header);
  if (!Number.isFinite(n) || n < 0) return "unknown";
  const MB = 1024 * 1024;
  if (n < 10 * MB) return "<10MB";
  if (n < 50 * MB) return "10-50MB";
  if (n < 200 * MB) return "50-200MB";
  if (n < 1024 * MB) return "200MB-1GB";
  return ">1GB";
}

