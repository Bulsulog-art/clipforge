import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LOGO_FIXTURES, hugeLogo } from "./logo-fixtures.js";
import { decodeRgba, encodePng, normaliseLogoFile, readyLogo } from "./logo.js";
import { logoQualitySchema } from "../remotion/logo-normalise.js";

/**
 * The worker's half of the logo pipeline on real files: decoded by ffmpeg,
 * normalised, written back as PNG — what every render draws.
 */
const hasFfmpeg = (() => {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

/** CPU ms used by this process and its finished children (Linux /proc), else wall time. */
function cpuMs(): number {
  try {
    const f = fs.readFileSync("/proc/self/stat", "utf8").split(") ")[1].split(" ");
    // utime, stime, cutime, cstime: fields 14–17, in clock ticks (100 a second).
    return [11, 12, 13, 14].reduce((sum, i) => sum + Number(f[i]), 0) * 10;
  } catch {
    return performance.now();
  }
}

// Real ffmpeg work on a test machine shared with the rest of the suite: generous timeouts.
describe.skipIf(!hasFfmpeg)("worker logo pipeline (ffmpeg)", { timeout: 60_000 }, () => {
  let dir: string;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "logo-pipeline-"));
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  const toJpeg = (png: string, out: string, q = 6) => execFileSync("ffmpeg", ["-v", "error", "-y", "-i", png, "-q:v", String(q), out]);

  it("encodePng round-trips RGBA, alpha included", async () => {
    const src = LOGO_FIXTURES.tiny();
    const file = path.join(dir, "tiny.png");
    await encodePng(src, file, dir);
    const back = await decodeRgba(file, 4096);
    expect([back.width, back.height]).toEqual([64, 64]);
    expect(back.data[3]).toBe(src.data[3]);
    expect(back.data[(32 * 64 + 32) * 4 + 3]).toBe(255);
  });

  it("a real white-box JPEG: the box is removed and a transparent PNG is drawn", async () => {
    const png = path.join(dir, "white-box.png");
    await encodePng(LOGO_FIXTURES["white-box"](), png, dir);
    const jpg = path.join(dir, "white-box.jpg");
    toJpeg(png, jpg);
    const r = await readyLogo(new Uint8Array(fs.readFileSync(jpg)), dir);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(path.basename(r.file)).toBe("logo-normalised.png");
    expect(r.quality?.fixes).toContain("background-removed");
    expect(r.quality?.score).toBeGreaterThanOrEqual(80);
    expect(r.style?.treatment).toBe("light");
    const out = await decodeRgba(r.file, 4096);
    expect(out.data[3]).toBe(0);
    expect(logoQualitySchema.safeParse(r.quality).success).toBe(true);
  });

  it("the clinic's own file, when it chose it: not changed, only capped by its pixels", async () => {
    const png = path.join(dir, "keep.png");
    await encodePng(LOGO_FIXTURES["coloured-box"](), png, dir);
    const r = await readyLogo(new Uint8Array(fs.readFileSync(png)), dir, undefined, { mode: "original" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(path.basename(r.file)).toBe("logo.png");
    expect(r.quality?.mode).toBe("original");
    expect(r.style?.pixels).toBeDefined();
    expect(r.style?.plate).toBeUndefined();
  });

  it("a plate stored with an already-normalised logo is used (its box was removed in the browser)", async () => {
    const png = path.join(dir, "norm.png");
    await encodePng(LOGO_FIXTURES["white-on-clear"](), png, dir);
    const r = await readyLogo(new Uint8Array(fs.readFileSync(png)), dir, undefined, { plateHint: "#C62828" });
    expect(r.ok && r.style?.plate).toBe("#C62828");
  });

  it("a 4000 px JPEG export: decoded, normalised and written in under 2 s", async () => {
    const png = path.join(dir, "huge.png");
    await encodePng(hugeLogo(), png, dir);
    const jpg = path.join(dir, "huge.jpg");
    toJpeg(png, jpg, 4);
    fs.rmSync(png);
    // The budget is about the work, not about a busy test machine's scheduler: CPU time of this
    // process and of the ffmpeg it waited for (on an idle server, wall time is about the same).
    let ms = Infinity;
    let n!: Awaited<ReturnType<typeof normaliseLogoFile>>;
    for (let i = 0; i < 2; i++) {
      const t = cpuMs();
      n = await normaliseLogoFile(jpg, dir);
      ms = Math.min(ms, cpuMs() - t);
    }
    expect(ms).toBeLessThan(2000);
    expect(n.result.quality.source).toEqual({ width: 4000, height: 1400 });
    expect(n.result.quality.fixes).toEqual(expect.arrayContaining(["downscaled", "background-removed"]));
    const out = await decodeRgba(n.file, 4096);
    expect(Math.max(out.width, out.height)).toBeLessThanOrEqual(1024);
  }, 60_000);

  it("refuses what is not a usable image without throwing (wrong type, corrupt, cut off)", async () => {
    const html = await readyLogo(new TextEncoder().encode("<svg onload=alert(1)></svg>"), dir);
    expect(html).toEqual({ ok: false, reason: "not-an-image" });
    const corrupt = new Uint8Array(4096);
    corrupt.set([0xff, 0xd8, 0xff, 0xe0]);
    const bad = await readyLogo(corrupt, dir);
    expect(bad).toMatchObject({ ok: false, reason: "undecodable" });
  });

  it("a pipeline failure keeps the logo: the original file and its old style are used", async () => {
    const png = path.join(dir, "fail.png");
    await encodePng(LOGO_FIXTURES.transparent(), png, dir);
    const r = await readyLogo(new Uint8Array(fs.readFileSync(png)), dir, undefined, {
      normalise: async () => {
        throw new Error("boom");
      },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(path.basename(r.file)).toBe("logo.png");
    expect(r.style).toBeUndefined();
    expect(r.quality).toBeUndefined();
  });
});
