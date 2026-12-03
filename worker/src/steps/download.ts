import path from "node:path";
import fs from "node:fs/promises";
import { create as createYtDlp } from "youtube-dl-exec";
import ffmpeg from "fluent-ffmpeg";
import { UnrecoverableError } from "bullmq";
import { supabase } from "../supabase.js";
import { isOwnStoragePath, normaliseSourceUrl } from "../lib/clipforge-ownership.js";

const ytdl = createYtDlp(process.env.YTDLP_PATH ?? "yt-dlp");

export type DownloadResult = { path: string; durationSec: number; title: string };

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

/**
 * Thrown when a job names a source this account may not use: a stored file outside the job owner's
 * folder, or a link that is not an allowed http(s) address. Both reach the queue from rows the user can
 * write themselves (a video_jobs row inserted through PostgREST, then "try again" or "remix"), so the
 * worker checks them here, before the service role touches storage or yt-dlp runs (security round
 * 2026-12-03, C2). Permanent: retrying cannot make it allowed. A refused link gets its own advice:
 * someone who pasted a link has no file to upload "again".
 */
export class SourceNotAllowedError extends UnrecoverableError {
  readonly userMessage: string;
  constructor(detail: string, kind: "file" | "link" = "file") {
    super(`source refused: ${detail}`);
    this.name = "SourceNotAllowedError";
    this.userMessage =
      kind === "link"
        ? "This link can't be used. Copy the video's link with TikTok's Share button and start a new project with it."
        : "This video's source can't be used. Upload the file again to start a new job.";
  }
}

export async function downloadSource(
  p: { userId: string; sourceType: string; sourceUrl?: string; storagePath?: string },
  workDir: string,
): Promise<DownloadResult> {
  if (p.sourceType === "upload" && p.storagePath) {
    if (!isOwnStoragePath(p.storagePath, p.userId)) throw new SourceNotAllowedError("stored file outside the owner's folder");
    const { data, error } = await supabase.storage.from("clipforge-videos-raw").download(p.storagePath);
    if (error || !data) throw new Error(error?.message ?? "download fail");
    const local = path.join(workDir, "input.mp4");
    await fs.writeFile(local, Buffer.from(await data.arrayBuffer()));
    const meta = await probe(local);
    return { path: local, durationSec: meta.durationSec, title: path.basename(p.storagePath) };
  }

  if (!p.sourceUrl) throw new Error("sourceUrl missing");
  // yt-dlp takes the link as its first argument: anything but an allowed http(s) link is refused
  // (a leading "-" would be one of its options; any other address would be fetched from this server),
  // and it gets the normalised form (trimmed, WHATWG href), never the raw string: Python reads a
  // backslash differently from the parser that checked the host (lib/clipforge-ownership.ts).
  // No --use-extractors default,-generic: the generic extractor is what follows tiktok.com/…,
  // m.tiktok.com/… and tiktok.com/t/… to www.tiktok.com, links POST /api/jobs accepts (docs/SECURITY.md).
  const link = normaliseSourceUrl(p.sourceUrl);
  if (!link) throw new SourceNotAllowedError("link not on an allowed host", "link");
  const local = path.join(workDir, "input.mp4");
  let info: unknown;
  try {
    info = await ytdl(link, {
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
    title: typeof info === "object" && info && "title" in info ? String((info as any).title) : "Untitled",
  };
}

function probe(file: string): Promise<{ durationSec: number }> {
  return new Promise((res, rej) => {
    ffmpeg.ffprobe(file, (err, data) => {
      if (err) return rej(err);
      res({ durationSec: Number(data.format.duration ?? 0) });
    });
  });
}
