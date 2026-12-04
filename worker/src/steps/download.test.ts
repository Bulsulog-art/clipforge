import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

// A link that cannot be fetched must end with a plain "upload the file
// instead", never a yt-dlp stack trace: both the platform's bot block and any
// other failure (private, removed, not a video).
const state = { error: "" };
const ytdlCalls: unknown[][] = [];
const downloads: { bucket: string; path: string }[] = [];
vi.mock("youtube-dl-exec", () => ({
  create: () => async (...a: unknown[]) => {
    ytdlCalls.push(a);
    throw new Error(state.error);
  },
}));
vi.mock("fluent-ffmpeg", () => ({ default: { ffprobe: (_f: string, cb: (e: unknown, d: unknown) => void) => cb(null, { format: { duration: 42 } }) } }));
vi.mock("../supabase.js", () => ({
  supabase: {
    storage: {
      from: (bucket: string) => ({
        download: async (path: string) => {
          downloads.push({ bucket, path });
          return { data: new Blob([new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70])]), error: null };
        },
      }),
    },
  },
}));

const { downloadSource, SourceBlockedError, SourceDownloadError, SourceNotAllowedError } = await import("./download.js");
const { UnrecoverableError } = await import("bullmq");

describe("downloadSource for links", () => {
  it("turns YouTube's bot check into SourceBlockedError", async () => {
    state.error = "ERROR: Sign in to confirm you're not a bot";
    const err = await downloadSource({ userId: "u1", sourceType: "youtube", sourceUrl: "https://youtu.be/x" }, "/tmp").catch((e) => e);
    expect(err).toBeInstanceOf(SourceBlockedError);
    expect(err.userMessage).toMatch(/Upload the video file/);
  });

  it("turns any other failure into SourceDownloadError with the upload way out", async () => {
    state.error = "ERROR: [TikTok] 123: Video not available, status code 10204";
    const err = await downloadSource({ userId: "u1", sourceType: "tiktok_url", sourceUrl: "https://www.tiktok.com/@a/video/1" }, "/tmp").catch((e) => e);
    expect(err).toBeInstanceOf(SourceDownloadError);
    expect(err.userMessage).toMatch(/TikTok link/);
    expect(err.userMessage).toMatch(/upload the file instead/);
    expect(err.userMessage).not.toMatch(/10204/);
  });
});

/**
 * Security round 2026-12-03, C2. The job payload comes from a video_jobs row, and the row is its
 * user's to write (policy "job self insert"); "try again" and "remix" queued whatever it said. The
 * worker now refuses, before storage or yt-dlp is touched, a stored file outside the job owner's
 * folder and any link that is not an allowed http(s) address (yt-dlp gets the link as its first
 * argument: a leading "-" is read as one of its options; any other address is fetched from inside
 * our network).
 */
describe("security: C2 downloadSource only fetches what the job's user may use", () => {
  const ME = "11111111-1111-4111-8111-111111111111";
  const VICTIM = "22222222-2222-4222-8222-222222222222";
  const dir = () => fs.mkdtemp(path.join(os.tmpdir(), "cf-dl-test-"));

  beforeEach(() => {
    ytdlCalls.length = 0;
    downloads.length = 0;
    state.error = "ERROR: not available";
  });

  it("downloads the user's own upload", async () => {
    const work = await dir();
    const r = await downloadSource({ userId: ME, sourceType: "upload", storagePath: `${ME}/0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d.mp4` }, work);
    expect(downloads).toEqual([{ bucket: "clipforge-videos-raw", path: `${ME}/0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d.mp4` }]);
    expect(r.durationSec).toBe(42);
    await fs.rm(work, { recursive: true, force: true });
  });

  it.each([
    `${VICTIM}/7d1e2f3a-4b5c-4d6e-8f7a-9b0c1d2e3f4a.mp4`,
    `${ME}/../${VICTIM}/7d1e2f3a-4b5c-4d6e-8f7a-9b0c1d2e3f4a.mp4`,
    `${ME}/%2e%2e/${VICTIM}/x.mp4`,
    `${ME}/.\t./${VICTIM}/x.mp4`,
    `${ME}/x?/../${VICTIM}/x.mp4`,
    `${ME}\\..\\${VICTIM}\\x.mp4`,
  ])("refuses a stored file outside the job owner's folder, without touching storage (%s)", async (storagePath) => {
    const err = await downloadSource({ userId: ME, sourceType: "upload", storagePath }, "/tmp").catch((e) => e);
    expect(err).toBeInstanceOf(SourceNotAllowedError);
    expect(err).toBeInstanceOf(UnrecoverableError); // never retried
    expect(err.userMessage).toMatch(/can't be used/);
    expect(downloads).toEqual([]);
  });

  it.each([
    "--exec=touch /tmp/pwned",
    "--update-to=someone/fork@x",
    "-o/tmp/x",
    " --exec=id",
    "http://127.0.0.1:8000/admin",
    "http://169.254.169.254/latest/meta-data/",
    "http://supabase-kong:8000/storage/v1/object/public/x/y.mp4",
    "https://evil.example/video.mp4",
    "file:///etc/passwd",
    "https://www.tiktok.com.evil.example/@a/video/1",
    "https://www.tiktok.com:8443/@a/video/1",
    "https://user:pass@www.tiktok.com/@a/video/1",
  ])("never hands yt-dlp a value that is not an allowed link (%s)", async (sourceUrl) => {
    const err = await downloadSource({ userId: ME, sourceType: "tiktok_url", sourceUrl }, "/tmp").catch((e) => e);
    expect(err).toBeInstanceOf(SourceNotAllowedError);
    expect(ytdlCalls).toEqual([]);
  });

  it("an upload row without its file is not sent to yt-dlp either", async () => {
    const err = await downloadSource({ userId: ME, sourceType: "upload", sourceUrl: "http://10.0.0.5/a.mp4" }, "/tmp").catch((e) => e);
    expect(err).toBeInstanceOf(SourceNotAllowedError);
    expect(ytdlCalls).toEqual([]);
    expect(downloads).toEqual([]);
  });

  it("an allowed TikTok link still reaches yt-dlp, as its first argument", async () => {
    await downloadSource({ userId: ME, sourceType: "tiktok_url", sourceUrl: "https://www.tiktok.com/@a/video/1" }, "/tmp").catch(() => null);
    expect(ytdlCalls.map((c) => c[0])).toEqual(["https://www.tiktok.com/@a/video/1"]);
  });

  /**
   * The review of this round's first fix (PR #311): the host was checked with the WHATWG parser and
   * yt-dlp was handed the raw string. In `http://www.tiktok.com\@169.254.169.254/…` WHATWG reads the
   * backslash as a path separator (host www.tiktok.com, allowed), and yt-dlp (Python urlsplit) reads
   * `www.tiktok.com\` as a user name and connects to the address after "@". POST /api/jobs accepted
   * such a link from any free account. Measured offline with yt-dlp 2026.11.23's own URL code: the raw
   * strings below go to 169.254.169.254, 127.0.0.1 and supabase-kong.
   */
  it.each([
    "http://www.tiktok.com\\@169.254.169.254/latest/meta-data/",
    "https://www.tiktok.com\\@127.0.0.1:8765/x.mp4",
    "https://vm.tiktok.com\\@supabase-kong:8000/storage/v1/object/public/x/y.mp4",
    "https://www.tiktok.com\\\\@10.0.0.5/",
    "https://www.tiktok.com/@a/video/1\\@127.0.0.1",
    "https://www.tiktok.com/@a/video/1 --exec id",
    "https://www.tiktok.com/@a/\tvideo/1",
    "https://www.tiktok.com/@a/video/1\u0000",
  ])("security: C2 a backslash, inner whitespace or control character never reaches yt-dlp (%j)", async (sourceUrl) => {
    const err = await downloadSource({ userId: ME, sourceType: "tiktok_url", sourceUrl }, "/tmp").catch((e) => e);
    expect(err).toBeInstanceOf(SourceNotAllowedError);
    expect(ytdlCalls).toEqual([]);
  });

  it("a refused link gets link advice, never 'upload the file again'", async () => {
    const err = await downloadSource({ userId: ME, sourceType: "tiktok_url", sourceUrl: "http://www.tiktok.com\\@169.254.169.254/" }, "/tmp").catch((e) => e);
    expect(err.userMessage).toMatch(/link/i);
    expect(err.userMessage).not.toMatch(/upload/i);
  });

  it.each([
    [" https://www.tiktok.com/@a/video/1", "https://www.tiktok.com/@a/video/1"],
    ["https://vm.tiktok.com/ZMabc123/\n", "https://vm.tiktok.com/ZMabc123/"],
    [" \thttps://www.tiktok.com/@a/video/1?lang=en \r\n", "https://www.tiktok.com/@a/video/1?lang=en"],
    ["HTTPS://WWW.TIKTOK.COM/@a/video/1", "https://www.tiktok.com/@a/video/1"],
    ["https://www.tiktok.com:443/@a/video/1", "https://www.tiktok.com/@a/video/1"],
  ])("a padded or differently written allowed link reaches yt-dlp trimmed and normalised (%j)", async (sourceUrl, expected) => {
    await downloadSource({ userId: ME, sourceType: "tiktok_url", sourceUrl }, "/tmp").catch(() => null);
    expect(ytdlCalls.map((c) => c[0])).toEqual([expected]);
  });
});
