/**
 * The scorer only cuts clips of 25 s or more (pipeline.ts minSec), so a
 * shorter source can never produce one. Measured 2026-12-01: every upload
 * that failed in production was 2 to 11 seconds long, and those people saw
 * "No viral moments found" or, worse, "Timed out" an hour later. Refuse
 * before transcription with a message that says what to do.
 */
export const MIN_CLIP_SEC = 25;

export function tooShortError(durationSec: number): string | null {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return null; // unknown: let the pipeline decide
  if (durationSec >= MIN_CLIP_SEC) return null;
  return `This video is ${Math.max(1, Math.round(durationSec))} seconds long. ClipForge cuts clips of 25 seconds or more, so pick a source of at least 30 seconds. Your credit was returned.`;
}
