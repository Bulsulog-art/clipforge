import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Review round 3: every ffmpeg run that decodes a logo carries -max_pixels and
 * -max_alloc before its -i (spawn arguments spied on; the real ffmpeg runs).
 */
const calls: string[][] = [];
const options: Record<string, unknown>[] = [];
vi.mock("node:child_process", async (orig) => {
  const real = await orig<typeof import("node:child_process")>();
  const { promisify } = await import("node:util");
  const execFile = ((cmd: string, args: string[], ...rest: unknown[]) => {
    calls.push([cmd, ...args]);
    return (real.execFile as unknown as (...a: unknown[]) => unknown)(cmd, args, ...rest);
  }) as unknown as typeof real.execFile;
  // logo.ts promisifies execFile: keep its { stdout, stderr } shape.
  const realAsync = promisify(real.execFile) as unknown as (...a: unknown[]) => Promise<unknown>;
  Object.defineProperty(execFile, promisify.custom, {
    value: (cmd: string, args: string[], opts: Record<string, unknown>, ...rest: unknown[]) => (calls.push([cmd, ...args]), options.push(opts ?? {}), realAsync(cmd, args, opts, ...rest)),
  });
  return { ...real, execFile };
});

const { execFileSync } = await import("node:child_process");
const { analyseLogo, readyLogo, _assumeLogoCapProven } = await import("./logo.js");
// The cap self-check is assumed proven here (logo-cap-check.test.ts covers it; logo-crafted.test.ts runs it for real).
_assumeLogoCapProven();

function limitsBeforeInput(c: string[]): boolean {
  const i = c.indexOf("-i");
  const mp = c.indexOf("-max_pixels");
  const ma = c.indexOf("-max_alloc");
  return mp >= 0 && ma >= 0 && mp < i && ma < i && Number(c[mp + 1]) > 0 && Number(c[ma + 1]) > 0;
}

describe("logo decodes are bounded (spawn arguments)", () => {
  it("readyLogo (upload decode, analysis, pipeline) and analyseLogo (the recording path) pass both limits to every decode", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "logo-args-"));
    for (const ext of ["png", "jpg"] as const) {
      const src = path.join(dir, `src.${ext}`);
      execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=white:s=200x80,drawbox=x=40:y=20:w=120:h=40:color=navy:t=fill", "-frames:v", "1", src]);
      calls.length = 0;
      options.length = 0;
      const work = fs.mkdtempSync(path.join(dir, "w-"));
      const r = await readyLogo(new Uint8Array(fs.readFileSync(src)), work);
      expect(r.ok).toBe(true);
      if (r.ok) await analyseLogo(r.file);
      // Every logo ffmpeg runs under /bin/sh with the address-space cap, one thread, a time limit and a kill.
      expect(calls.filter((c) => c[0] === "ffmpeg")).toEqual([]);
      const wrapped = calls.map((c, k) => ({ c, o: options[k] })).filter(({ c }) => c[0] === "sh");
      expect(wrapped.length).toBeGreaterThanOrEqual(4);
      for (const { c, o } of wrapped) {
        expect(c[1]).toBe("-c");
        expect(c[2]).toMatch(/^ulimit -v \d+ && exec ffmpeg -nostdin -threads 1 -filter_threads 1 "\$@"$/);
        expect(o).toMatchObject({ timeout: 20_000, killSignal: "SIGKILL" });
      }
      const reads = wrapped.map(({ c }) => c.slice(4)).filter((c) => c.includes("-i") && !(c.includes("rawvideo") && c.indexOf("rawvideo") < c.indexOf("-i")));
      expect(reads.length).toBeGreaterThanOrEqual(3);
      for (const c of reads) expect(limitsBeforeInput(c), c.join(" ")).toBe(true);
      // ffprobe is not used for logos any more (it fully decodes a PNG or WebP to report its size).
      expect(calls.some((c) => c[0] === "ffprobe")).toBe(false);
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
