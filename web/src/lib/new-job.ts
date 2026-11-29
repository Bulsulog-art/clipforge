/**
 * Messages for starting a clip job from /studio/new. Pure, so the wording for
 * every failure is tested rather than left to whatever a proxy sends back.
 */

/** Same cap as /api/jobs/upload enforces. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024 * 1024;

export const NETWORK_ERROR =
  "The connection dropped before the video reached us. Check your connection and try again.";

/** Why this file cannot be uploaded, or null when it can. Checked before sending gigabytes. */
export function uploadSizeError(bytes: number): string | null {
  if (!Number.isFinite(bytes) || bytes <= 0) return "That file looks empty. Pick another video.";
  if (bytes > MAX_UPLOAD_BYTES) return "That file is over 4 GB. Trim or compress it and try again.";
  return null;
}

/**
 * What to tell someone when creating the job failed. The API's own `error`
 * text is shown when it sent one; otherwise the status decides, because a 413
 * or 502 from the proxy arrives as an HTML page with no JSON to read.
 */
export function jobErrorMessage(status: number, apiError: unknown, fallback: string): string {
  // The API says only "Unauthorized" here, which tells nobody what to do.
  if (status === 401) return "Your session ended. Log in again and retry.";
  if (typeof apiError === "string" && apiError.trim()) return apiError.trim();
  if (status === 413) return "That file is too big to upload. Trim or compress it and try again.";
  if (status === 429) return "Too many tries in a row. Wait a minute and try again.";
  if (status >= 500) return `${fallback}. Our side had a problem; please try again in a minute.`;
  return fallback;
}
