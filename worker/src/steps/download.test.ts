import { describe, expect, it, vi } from "vitest";

// A link that cannot be fetched must end with a plain "upload the file
// instead", never a yt-dlp stack trace: both the platform's bot block and any
// other failure (private, removed, not a video).
const state = { error: "" };
vi.mock("youtube-dl-exec", () => ({
  create: () => async () => {
    throw new Error(state.error);
  },
}));
vi.mock("fluent-ffmpeg", () => ({ default: { ffprobe: () => {} } }));
vi.mock("../supabase.js", () => ({ supabase: {} }));

const { downloadSource, SourceBlockedError, SourceDownloadError } = await import("./download.js");

describe("downloadSource for links", () => {
  it("turns YouTube's bot check into SourceBlockedError", async () => {
    state.error = "ERROR: Sign in to confirm you're not a bot";
    const err = await downloadSource({ sourceType: "youtube", sourceUrl: "https://youtu.be/x" }, "/tmp").catch((e) => e);
    expect(err).toBeInstanceOf(SourceBlockedError);
    expect(err.userMessage).toMatch(/Upload the video file/);
  });

  it("turns any other failure into SourceDownloadError with the upload way out", async () => {
    state.error = "ERROR: [TikTok] 123: Video not available, status code 10204";
    const err = await downloadSource({ sourceType: "tiktok_url", sourceUrl: "https://www.tiktok.com/@a/video/1" }, "/tmp").catch((e) => e);
    expect(err).toBeInstanceOf(SourceDownloadError);
    expect(err.userMessage).toMatch(/TikTok link/);
    expect(err.userMessage).toMatch(/upload the file instead/);
    expect(err.userMessage).not.toMatch(/10204/);
  });
});
