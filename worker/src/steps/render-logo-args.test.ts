import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Review round 3: the recording overlay decodes the clinic's logo for every
 * clip (steps/render.ts): its input carries -max_pixels and -max_alloc too.
 * fluent-ffmpeg is replaced by a recorder of each input and its options.
 */
const inputs: { file: string; options: string[] }[] = [];
vi.mock("fluent-ffmpeg", () => {
  const make = (src: string) => {
    const mine = [{ file: src, options: [] as string[] }];
    const handlers: Record<string, (...a: unknown[]) => void> = {};
    const chain: Record<string, unknown> = {};
    for (const m of ["setStartTime", "duration", "complexFilter", "outputOptions", "seekInput", "frames", "size"]) chain[m] = () => chain;
    chain.inputOptions = (o: string[]) => (mine[mine.length - 1].options.push(...o), chain);
    chain.input = (p: string) => (mine.push({ file: p, options: [] }), chain);
    chain.on = (ev: string, cb: (...a: unknown[]) => void) => ((handlers[ev] = cb), chain);
    chain.save = () => {
      inputs.push(...mine);
      setTimeout(() => handlers.end?.(), 0);
      return chain;
    };
    return chain;
  };
  return { default: Object.assign(make, { ffprobe: (_f: string, cb: (e: Error) => void) => cb(new Error("no ffprobe")) }) };
});

vi.mock("../supabase.js", () => ({ supabase: {} }));

const { renderClipFile } = await import("./render.js");

describe("the overlay's logo input is bounded", () => {
  it("carries -max_pixels and -max_alloc", async () => {
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "render-args-"));
    const logo = path.join(workDir, "logo.png");
    fs.writeFileSync(logo, "x");
    await renderClipFile({
      index: 0,
      workDir,
      sourcePath: path.join(workDir, "source.mp4"),
      moment: { start: 0, end: 5, hook: "", keywords: [] },
      transcript: { words: [] },
      niche: "dental",
      aspect: "9:16",
      branding: { localLogoPath: logo, position: "top-right", opacity: 1, style: { treatment: "light", aspect: 3 } },
    } as never).catch(() => undefined);
    const logoInput = inputs.find((i) => i.file === logo);
    expect(logoInput).toBeDefined();
    const o = logoInput!.options;
    expect(o).toContain("-max_pixels");
    expect(o).toContain("-max_alloc");
    expect(Number(o[o.indexOf("-max_pixels") + 1])).toBeGreaterThan(0);
    fs.rmSync(workDir, { recursive: true, force: true });
  });
});
