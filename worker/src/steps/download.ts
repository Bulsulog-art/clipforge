import path from "node:path";
import fs from "node:fs/promises";
import { create as createYtDlp } from "youtube-dl-exec";
import ffmpeg from "fluent-ffmpeg";
import { supabase } from "../supabase.js";
import { isOwnAssetPath, safeSourceUrl } from "../lib/source-guard.js";

const ytdl = createYtDlp(process.env.YTDLP_PATH ?? "yt-dlp");

export type DownloadResult = { path: string; durationSec: number; title: string; hasAudio: boolean };

/**
 * The source has no audio track (an iPhone time-lapse, a muted export, some
 * screen recordings). Nothing can be transcribed or captioned, and the render
 * filter needs an audio stream, so the job stops before any paid step.
 */
export class NoAudioError extends Error {
  readonly userMessage =
    "This video has no sound, so there is nothing to caption. Upload a video with audio. Your credit was returned.";
  constructor() {
    super("source has no audio stream");
    this.name = "NoAudioError";
  }
}

/**
 * The job's source is not one this job may read: an upload outside the job
 * owner's folder, or a link that is not an https TikTok/YouTube URL.
 */
export class SourceNotAllowedError extends Error {
  readonly userMessage = "This job can't be run. Upload the video again.";
  constructor(reason: string) {
    super(`source refused: ${reason}`);
    this.name = "SourceNotAllowedError";
  }
}

/**
 * Thrown when the source platform refuses the download from this server —
 * in practice YouTube's "Sign in to confirm you're not a bot" challenge,
 * which it serves aggressively to datacenter IPs. It is not a bug in our
 * pipeline and it is not the user's fault, so it must not surface as a raw
 * yt-dlp stack trace. The caller turns it into a plain instruction: upload
 * the file instead.
 */
export class SourceBlockedError extends Error {
  readonly userMessage: string;
  constructor(platform: string) {
    super(`${platform} blocked this download from the server`);
    this.name = "SourceBlockedError";
    this.userMessage =
      `${platform} is blocking downloads from our servers right now. ` +
      `Upload the video file directly and we'll clip it the same way.`;
  }
}

/**
 * Any other failure to fetch a link (private, removed, region-locked, a page
 * that is not a video). Shown to the user with the same way out: upload the
 * file itself, which is the path that always works.
 */
export class SourceDownloadError extends Error {
  readonly userMessage: string;
  constructor(platform: string, cause: string) {
    super(`${platform} download failed: ${cause.slice(0, 300)}`);
    this.name = "SourceDownloadError";
    this.userMessage =
      `We couldn't download that ${platform} link (it may be private, removed or not a video). ` +
      `Save the video to your phone and upload the file instead.`;
  }
}

/** yt-dlp signatures that mean "the platform blocked us", not "bad link". */
function isPlatformBlock(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes("confirm you") && m.includes("bot") ||
    m.includes("sign in to confirm") ||
    m.includes("cookies-from-browser") ||
    m.includes("http error 429") ||
    m.includes("this content isn't available")
  );
}

/**
 * Optional escape hatches for the platform block, both off by default:
 *   YTDLP_COOKIES_FILE — path to a Netscape cookies.txt inside the container.
 *   YTDLP_PROXY        — proxy URL (a residential proxy defeats the IP block).
 * Neither is required for the upload path, which is why upload is the one we
 * point users at instead of quietly adding a recurring cost.
 */
function sourceAuthOptions(): Record<string, string> {
  const opts: Record<string, string> = {};
  const cookies = process.env.YTDLP_COOKIES_FILE;
  const proxy = process.env.YTDLP_PROXY;
  if (cookies) opts.cookies = cookies;
  if (proxy) opts.proxy = proxy;
  return opts;
}

export async function downloadSource(
  p: { userId: string; sourceType: string; sourceUrl?: string; storagePath?: string },
  workDir: string,
): Promise<DownloadResult> {
  if (p.sourceType === "upload") {
    // Service-role read: only the job owner's own folder, plain segments only
    // (an encoded ".." would otherwise reach another account's file).
    if (!isOwnAssetPath(p.storagePath, p.userId)) throw new SourceNotAllowedError("upload path outside owner folder");
    const storagePath = p.storagePath as string;
    const { data, error } = await supabase.storage.from("clipforge-videos-raw").download(storagePath);
    if (error || !data) throw new Error(error?.message ?? "download fail");
    const local = path.join(workDir, "input.mp4");
    await fs.writeFile(local, Buffer.from(await data.arrayBuffer()));
    const meta = await probe(local);
    return { path: local, durationSec: meta.durationSec, title: path.basename(storagePath), hasAudio: meta.hasAudio };
  }

  // yt-dlp runs on the worker's network: an allowed https link only, never an
  // internal host and never something yt-dlp could read as an option.
  const url = safeSourceUrl(p.sourceUrl);
  if (!url) throw new SourceNotAllowedError("link not allowed");
  const local = path.join(workDir, "input.mp4");
  let info: unknown;
  try {
    info = await ytdl(url, {
      output: local,
      format: "bv*[height<=1080]+ba/b[height<=1080]",
      mergeOutputFormat: "mp4",
      noPlaylist: true,
      quiet: true,
      noWarnings: true,
      ...sourceAuthOptions(),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const platform = p.sourceType === "tiktok_url" ? "TikTok" : "YouTube";
    if (isPlatformBlock(msg)) throw new SourceBlockedError(platform);
    throw new SourceDownloadError(platform, msg);
  }
  const probed = await probe(local);
  return {
    path: local,
    durationSec: probed.durationSec,
    hasAudio: probed.hasAudio,
    title: typeof info === "object" && info && "title" in info ? String((info as any).title) : "Untitled",
  };
}

export function probe(file: string): Promise<{ durationSec: number; hasAudio: boolean }> {
  return new Promise((res, rej) => {
    ffmpeg.ffprobe(file, (err, data) => {
      if (err) return rej(err);
      res({
        durationSec: Number(data.format.duration ?? 0),
        hasAudio: (data.streams ?? []).some((s) => s.codec_type === "audio"),
      });
    });
  });
}
