import { describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// CF-FR-8: a video with no audio stream must not be sent whole to the
// (possibly paid) transcriber as a "fallback". Real ffmpeg, tiny fixtures.
vi.mock("../logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
const { extractAudio } = await import("./extract-audio.js");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xaudio-"));
const make = (name: string, withAudio: boolean) => {
  const f = path.join(dir, name);
  const args = ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=black:s=64x64:d=1"];
  if (withAudio) args.push("-f", "lavfi", "-i", "sine=frequency=440:duration=1", "-shortest");
  args.push("-pix_fmt", "yuv420p", f);
  execFileSync("ffmpeg", args);
  return f;
};

describe("extractAudio", () => {
  it("a source with audio gives a small audio file", async () => {
    const work = fs.mkdtempSync(path.join(dir, "w-"));
    const out = await extractAudio(make("with.mp4", true), work);
    expect(out).toBe(path.join(work, "audio.mp3"));
    expect(fs.statSync(out).size).toBeGreaterThan(0);
  });

  it("a source with no audio stream throws instead of returning the whole video", async () => {
    const work = fs.mkdtempSync(path.join(dir, "w-"));
    await expect(extractAudio(make("silent.mp4", false), work)).rejects.toThrow();
  });
});
