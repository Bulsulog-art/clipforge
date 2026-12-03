/**
 * Messages for starting a clip job from /studio/new. Pure, so the wording for
 * every failure is tested rather than left to whatever a proxy sends back.
 */

import { UPLOAD_MAX_BYTES, fileSizeError } from "./upload-guard";

/** Same cap as /api/jobs/upload enforces (lib/upload-guard). */
export const MAX_UPLOAD_BYTES = UPLOAD_MAX_BYTES;

export const NETWORK_ERROR =
  "The connection dropped before the video reached us. Check your connection and try again.";

/** Why this file cannot be uploaded, or null when it can. Checked before sending gigabytes. */
export function uploadSizeError(bytes: number): string | null {
  return fileSizeError(bytes);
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

/**
 * True when a refused job is about credits, so the message gets a way to buy
 * them. A 402 used to end in a toast with no link, and on a phone there was no
 * route to Billing at all (CF-MW-3).
 */
export function needsCredits(status: number, code: unknown): boolean {
  return code === "no_credits" || (status === 402 && code !== "quota");
}
