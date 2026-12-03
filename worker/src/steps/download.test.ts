import { beforeEach, describe, expect, it, vi } from "vitest";

// A link that cannot be fetched must end with a plain "upload the file
// instead", never a yt-dlp stack trace: both the platform's bot block and any
// other failure (private, removed, not a video).
// CF-SEC-2/3: a forged upload path or a link to an internal host never reaches
// storage or yt-dlp. CF-FR-8: a source with no audio track is reported.
const state = { error: "", ytdlCalls: [] as unknown[], downloads: [] as string[], streams: [] as Array<{ codec_type: string }> };
vi.mock("youtube-dl-exec", () => ({
  create: () => async (url: string) => {
    state.ytdlCalls.push(url);
    if (state.error) throw new Error(state.error);
    return { title: "T" };
  },
}));
vi.mock("fluent-ffmpeg", () => ({
  default: {
    ffprobe: (_f: string, cb: (e: null, d: unknown) => void) => cb(null, { format: { duration: 42 }, streams: state.streams }),
  },
}));
vi.mock("../supabase.js", () => ({
  supabase: {
    storage: {
      from: () => ({
        download: async (p: string) => {
          state.downloads.push(p);
          return { data: new Blob([new Uint8Array([1, 2, 3])]), error: null };
        },
      }),
    },
  },
}));

const { downloadSource, SourceBlockedError, SourceDownloadError, SourceNotAllowedError } = await import("./download.js");
const os = await import("node:os");
const fs = await import("node:fs/promises");
const path = await import("node:path");

beforeEach(() => {
  state.error = "";
  state.ytdlCalls = [];
  state.downloads = [];
  state.streams = [{ codec_type: "video" }, { codec_type: "audio" }];
});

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

  it.each([
    "http://169.254.169.254/latest/meta-data/",
    "https://internal.local/video",
    "https://youtube.com:8443/watch?v=x",
    "https://user:pw@www.youtube.com/watch?v=x",
    "--exec=touch /tmp/pwn",
    "file:///etc/passwd",
  ])("never hands %s to yt-dlp", async (sourceUrl) => {
    const err = await downloadSource({ userId: "u1", sourceType: "youtube", sourceUrl }, "/tmp").catch((e) => e);
    expect(err).toBeInstanceOf(SourceNotAllowedError);
    expect(state.ytdlCalls).toEqual([]);
  });

  it("passes an allowed link to yt-dlp as a normalised https href", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "dl-"));
    const res = await downloadSource({ userId: "u1", sourceType: "youtube", sourceUrl: "https://youtu.be/x" }, dir);
    expect(state.ytdlCalls).toEqual(["https://youtu.be/x"]);
    expect(res).toMatchObject({ durationSec: 42, hasAudio: true, title: "T" });
  });
});

describe("downloadSource for uploads", () => {
  it.each([
    "u2/clip.mp4",
    "u1/%2e%2e/u2/clip.mp4",
    "u1/../u2/clip.mp4",
    "u1",
    undefined,
  ])("refuses %s before reading storage", async (storagePath) => {
    const err = await downloadSource({ userId: "u1", sourceType: "upload", storagePath }, "/tmp").catch((e) => e);
    expect(err).toBeInstanceOf(SourceNotAllowedError);
    expect(state.downloads).toEqual([]);
  });

  it("reads the owner's own file and reports a missing audio track", async () => {
    state.streams = [{ codec_type: "video" }];
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "dl-"));
    const res = await downloadSource({ userId: "u1", sourceType: "upload", storagePath: "u1/abc.mp4" }, dir);
    expect(state.downloads).toEqual(["u1/abc.mp4"]);
    expect(res.hasAudio).toBe(false);
  });
});
