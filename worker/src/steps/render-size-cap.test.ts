import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * CF-FR-7: a ClipForge clip must fit the 50 MB storage object cap. renderClip
 * caps the peak video bitrate for the clip's length and refuses (before the
 * upload) a file that is still too big. renderClipFile without the option, as
 * DentVideo calls it, keeps its output options unchanged.
 */
const outputs: string[][] = [];
const uploads: string[] = [];
vi.mock("fluent-ffmpeg", () => {
  const make = () => {
    const handlers: Record<string, (...a: unknown[]) => void> = {};
    const chain: Record<string, unknown> = {};
    for (const m of ["setStartTime", "duration", "complexFilter", "seekInput", "frames", "size", "inputOptions", "input"]) chain[m] = () => chain;
    chain.outputOptions = (o: string[]) => (outputs.push(o), chain);
    chain.on = (ev: string, cb: (...a: unknown[]) => void) => ((handlers[ev] = cb), chain);
    chain.save = () => (setTimeout(() => handlers.end?.(), 0), chain);
    return chain;
  };
  return { default: Object.assign(make, { ffprobe: (_f: string, cb: (e: Error) => void) => cb(new Error("no ffprobe")) }) };
});
vi.mock("../supabase.js", () => ({
  supabase: {
    storage: {
      from: () => ({
        upload: async (p: string, body: NodeJS.ReadableStream) => {
          await new Promise((r) => body.on("error", r).on("end", r).resume());
          uploads.push(p);
          return { error: null };
        },
      }),
    },
  },
}));

const { renderClip, renderClipFile, clipMaxVideoKbps, ClipTooLargeError, STORAGE_OBJECT_MAX_BYTES } = await import("./render.js");

const args = (workDir: string) => ({
  userId: "u1",
  jobId: "j1",
  index: 0,
  workDir,
  sourcePath: path.join(workDir, "source.mp4"),
  moment: { start: 0, end: 60, hook: "", keywords: [] },
  transcript: { words: [] },
  niche: "business",
  aspect: "9:16",
});

beforeEach(() => {
  outputs.length = 0;
  uploads.length = 0;
});

describe("clip size cap", () => {
  it("clipMaxVideoKbps keeps a 70 s clip under about 45 MB and stays within 1.5 to 5 Mbit/s", () => {
    const k = clipMaxVideoKbps(70);
    expect(((k + 192) * 1000 * 70) / 8).toBeLessThanOrEqual(45e6);
    expect(clipMaxVideoKbps(5)).toBe(5000);
    expect(clipMaxVideoKbps(10_000)).toBe(1500);
  });

  it("renderClip passes -maxrate and -bufsize for the clip's length", async () => {
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "render-cap-"));
    fs.writeFileSync(path.join(workDir, "clip-0.mp4"), "small");
    fs.writeFileSync(path.join(workDir, "clip-0.jpg"), "thumb");
    await renderClip(args(workDir) as never);
    const main = outputs.find((o) => o.includes("-c:v"))!;
    expect(main[main.indexOf("-maxrate") + 1]).toBe(`${clipMaxVideoKbps(60)}k`);
    expect(main[main.indexOf("-bufsize") + 1]).toBe(`${clipMaxVideoKbps(60) * 2}k`);
    expect(uploads).toEqual(["u1/j1/clip-0.mp4", "u1/j1/clip-0.jpg"]);
    fs.rmSync(workDir, { recursive: true, force: true });
  });

  it("a file still over 50 MB is refused before any upload", async () => {
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "render-cap-"));
    const fd = fs.openSync(path.join(workDir, "clip-0.mp4"), "w");
    fs.ftruncateSync(fd, STORAGE_OBJECT_MAX_BYTES + 1);
    fs.closeSync(fd);
    await expect(renderClip(args(workDir) as never)).rejects.toBeInstanceOf(ClipTooLargeError);
    expect(uploads).toEqual([]);
    fs.rmSync(workDir, { recursive: true, force: true });
  });

  it("renderClipFile without the option (DentVideo) adds no rate cap", async () => {
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "render-cap-"));
    await renderClipFile(args(workDir) as never).catch(() => undefined);
    const main = outputs.find((o) => o.includes("-c:v"))!;
    expect(main).not.toContain("-maxrate");
    expect(main).not.toContain("-bufsize");
    fs.rmSync(workDir, { recursive: true, force: true });
  });
});
