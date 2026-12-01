import type { Moment } from "./steps/score.js";
import type { Transcript } from "./steps/transcribe.js";

/**
 * The scorer only cuts clips of 25 s or more (pipeline.ts minSec). Measured
 * 2026-12-01: every upload that failed in production was 2 to 11 seconds
 * long, and those people saw "No viral moments found" or "Timed out" an hour
 * later, so their first (free) job never gave them anything.
 *
 * A source under MIN_CLIP_SEC is now turned into one captioned clip of the
 * whole video instead of failing (wholeVideoMoment). Only a source too short
 * to caption at all is refused.
 */
export const MIN_CLIP_SEC = 25;
/** Longest clip the scorer cuts (pipeline.ts maxSec); also the cap for a whole-video clip. */
export const MAX_CLIP_SEC = 70;
/** Below this there is nothing worth captioning. The apps ask for 5 s; 1 s of probe slack. */
export const MIN_SOURCE_SEC = 4;

export function tooShortError(durationSec: number): string | null {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return null; // unknown: let the pipeline decide
  if (durationSec >= MIN_SOURCE_SEC) return null;
  return `This video is ${Math.max(1, Math.round(durationSec))} seconds long. Pick a video of at least 5 seconds. Your credit was returned.`;
}

/** A source too short for the scorer: it becomes one clip of the whole video. */
export function isWholeVideoSource(durationSec: number): boolean {
  return Number.isFinite(durationSec) && durationSec >= MIN_SOURCE_SEC && durationSec < MIN_CLIP_SEC;
}

/**
 * Seconds of the source to process, or null to refuse. Free accounts used to
 * be refused outright above 5 minutes, which is most phone recordings; now
 * the first `maxSourceSec` seconds are clipped and the rest is ignored.
 * Paid accounts above their cap are still refused (that is an hour and a half).
 */
export function processWindowSec(durationSec: number, maxSourceSec: number, isFree: boolean): number | null {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return durationSec;
  if (durationSec <= maxSourceSec) return durationSec;
  return isFree ? maxSourceSec : null;
}

/**
 * One clip covering the whole (short) source, with captions from its
 * transcript. No hook is burned in: on a few seconds of video the hook would
 * sit on top of the speaker's own first words. The hook text is still stored
 * as the clip's title.
 */
export function wholeVideoMoment(durationSec: number, transcript: Pick<Transcript, "text">, niche?: string): Moment & { wholeVideo: true } {
  const end = Math.max(0.5, Math.min(durationSec, MAX_CLIP_SEC));
  const text = (transcript.text ?? "").replace(/\s+/g, " ").trim();
  const words = text.split(" ").filter(Boolean);
  const hook = words.length ? truncate(words.slice(0, 8).join(" "), 120) : "My clip";
  const caption = text ? truncate(text, 220) : "New clip";
  const tag = (niche ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return {
    start: 0,
    end,
    score: 5,
    hook,
    caption,
    hashtags: tag && tag !== "default" ? [`#${tag}`] : [],
    wholeVideo: true,
  };
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
}
