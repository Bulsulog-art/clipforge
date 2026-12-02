import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

/**
 * Guard rails for every ffmpeg / ffprobe call that reads a file a customer
 * influenced (an uploaded logo, an uploaded recording, anything derived from
 * them).
 *
 * ffmpeg is a network client and a playlist interpreter: given an HLS or
 * concat "video" it happily opens http://, file:///etc/passwd or any other
 * URL named inside it. So user-influenced input is only ever read:
 *
 *   - from a local path inside a directory we created (a job's temp dir),
 *     resolved through symlinks — never a URL, never a path the customer chose;
 *   - with `-protocol_whitelist file,pipe` (no http, tcp, data, concat, …);
 *   - with a demuxer allow-list for the kind of file it should be, so a
 *     playlist or concat script disguised as .mp4 / .png is refused outright
 *     instead of being followed.
 */

export const PROTOCOL_WHITELIST = "file,pipe";

/** Demuxers a clinic recording may use (MP4/MOV, Matroska/WebM). */
export const VIDEO_FORMATS = "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm";
/** Demuxers a logo may use (PNG, JPEG, WebP; image2 is the still-image file reader). */
export const IMAGE_FORMATS = "image2,png_pipe,jpeg_pipe,webp_pipe";
/** Our own audio files (TTS output, normalised narration). */
export const AUDIO_FORMATS = "mp3,wav,mov,mp4,m4a,3gp,3g2,mj2,ogg,matroska,webm,aac";

export type MediaKind = "video" | "image" | "audio";

const FORMATS: Record<MediaKind, string> = { video: VIDEO_FORMATS, image: IMAGE_FORMATS, audio: AUDIO_FORMATS };

/** Input options (ffmpeg / ffprobe argv) that pin protocols and demuxers for one input. */
export function safeInputArgs(kind: MediaKind): string[] {
  return ["-protocol_whitelist", PROTOCOL_WHITELIST, "-format_whitelist", FORMATS[kind]];
}

/**
 * ffmpeg -max_alloc: the largest single allocation the WHOLE ffmpeg process may make (every input and
 * filter, not only the logo). 256 MB was measured safe for the recording overlay's 1080×1920 and 4K
 * 10-bit sources too.
 */
export const LOGO_MAX_ALLOC = 256 * 1024 * 1024;
/**
 * The overlay's logo input: the worker's own re-encoded PNG of at most 1024 px (dental/logo.ts readyLogo
 * for DentVideo, steps/branding-logo.ts for ClipForge), with generous slack.
 */
export const OVERLAY_LOGO_MAX_PIXELS = 16_000_000;

/**
 * Input options for every ffmpeg decode of a logo: a pixel ceiling the
 * decoder checks against the frame size it is about to allocate (whatever a
 * header elsewhere in the file claimed) and a cap on any single allocation
 * (a zlib bomb in a PNG text or ICC chunk is inflated by ffmpeg itself).
 */
export function logoDecodeArgs(maxPixels: number): string[] {
  return ["-max_pixels", String(Math.max(1, Math.floor(maxPixels))), "-max_alloc", String(LOGO_MAX_ALLOC)];
}

/**
 * The pixel ceiling for a logo whose header says width × height: decoders
 * allocate aligned buffers (a 300 px wide PNG asks for 320), so each side gets
 * its 64-pixel alignment plus a margin. A file that decodes to anything larger
 * than its header promised is refused by the decoder itself.
 */
export function logoPixelCeiling(width: number, height: number): number {
  const side = (n: number) => Math.ceil(n / 64) * 64 + 64;
  return side(width) * side(height);
}

/** The directories user-influenced media may be read from: the OS temp dir (job work dirs live there) plus any given. */
export function mediaRoots(extra: (string | undefined)[] = []): string[] {
  return [os.tmpdir(), ...extra].filter((d): d is string => !!d).map((d) => realOrResolved(d));
}

function realOrResolved(p: string): string {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
}

/** Is `file` (after resolving symlinks) inside one of `roots`? */
export function isInside(file: string, roots: string[]): boolean {
  const real = realOrResolved(file);
  return roots.some((r) => {
    const rel = path.relative(r, real);
    return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
  });
}

export class UnsafeMediaInputError extends Error {}

/**
 * Throws unless `file` is a plain local path inside one of the allowed roots
 * (default: the OS temp dir). Refuses URLs and anything with a protocol
 * prefix ("http:", "file:", "concat:", "subfile,,…") — ffmpeg would parse
 * those as protocols, not file names.
 */
export function assertLocalMedia(file: string, roots: string[] = mediaRoots()): string {
  if (typeof file !== "string" || !file) throw new UnsafeMediaInputError("no media path");
  if (/^[a-z][a-z0-9+.-]*:/i.test(file) || file.includes("\0")) throw new UnsafeMediaInputError(`not a local path: ${file.slice(0, 80)}`);
  if (!path.isAbsolute(file)) throw new UnsafeMediaInputError(`not an absolute path: ${file.slice(0, 80)}`);
  if (!isInside(file, roots)) throw new UnsafeMediaInputError(`media outside the job's directory: ${file.slice(0, 120)}`);
  return file;
}

const execFileP = promisify(execFile);

/**
 * Duration in seconds of a user-influenced media file, read with the
 * protocol and demuxer allow-lists: NaN when unreadable, outside the job's
 * directories, or not the expected kind of file (a playlist or concat
 * script in disguise) — callers refuse the file before anything else reads it.
 */
export async function probeDuration(file: string, kind: MediaKind = "video"): Promise<number> {
  try {
    const { stdout } = await execFileP(
      "ffprobe",
      ["-v", "error", ...safeInputArgs(kind), "-show_entries", "format=duration", "-of", "csv=p=0", assertLocalMedia(file)],
      { timeout: 60_000 },
    );
    const n = Number(stdout.trim().split("\n")[0]);
    return Number.isFinite(n) && n > 0 ? n : Number.NaN;
  } catch {
    return Number.NaN;
  }
}
