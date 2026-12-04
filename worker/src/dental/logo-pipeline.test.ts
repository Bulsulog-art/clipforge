import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LOGO_FIXTURES, LOGO_FIXTURE_NAMES, PRINT_FIXTURES, PRINT_INKS, hugeLogo } from "./logo-fixtures.js";
import { _assumeLogoCapProven, brandFromLogo, decodeRgba, encodePng, jpegOrientation, normaliseLogoFile, readyLogo } from "./logo.js";
import { logoBrandAnalysis } from "./logo-brand.js";
import { logoOrigin, logoQualitySchema, normaliseLogo } from "../remotion/logo-normalise.js";
import { withLogoDecision } from "../remotion/logo-marker.js";
import { logoTooLargeAlert } from "../dentvid/logo-fetch.js";

// The cap self-check is assumed proven here (logo-cap-check.test.ts covers it; logo-crafted.test.ts runs it for real).
_assumeLogoCapProven();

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

  it("a plate decided when the logo was cleaned is final: measured, not cleaned again", async () => {
    const png = path.join(dir, "norm.png");
    await encodePng(LOGO_FIXTURES["white-on-clear"](), png, dir);
    const r = await readyLogo(new Uint8Array(fs.readFileSync(png)), dir, undefined, { fixed: { treatment: "dark", plate: "#C62828" } });
    expect(r.ok && r.style?.plate).toBe("#C62828");
    expect(r.ok && path.basename(r.file)).toBe("logo.png");
  });

  // Review H2: what the clinic saw in the browser (the "after" and the live preview) is what is rendered.
  it("browser then worker, every fixture: the worker draws the browser's cleaned file exactly as the browser decided", async () => {
    for (const name of LOGO_FIXTURE_NAMES) {
      const browser = normaliseLogo(LOGO_FIXTURES[name](), { by: "web" });
      const upload = path.join(dir, `${name}-upload.png`);
      await encodePng(browser.image, upload, dir);
      const q = browser.quality;
      // As dentvid/jobs.ts does with a fresh stored quality from the web.
      const r = await readyLogo(new Uint8Array(fs.readFileSync(upload)), dir, undefined, { mode: q.mode, fixed: { treatment: q.treatment!, plate: q.plate } });
      expect(r.ok, name).toBe(true);
      if (!r.ok) continue;
      expect(path.basename(r.file), name).toBe("logo.png");
      expect(r.style?.treatment, name).toBe(browser.style.treatment);
      expect(r.style?.plate, name).toBe(browser.style.plate);
      expect(Math.abs(r.style!.aspect / browser.style.aspect - 1), name).toBeLessThan(0.05);
      fs.rmSync(upload);
    }
  });

  // Review N1: the decision travels in the file, so it holds whatever the database says.
  it("a marked browser upload is drawn as the browser decided when the stored decision is unknown or missing, every fixture", async () => {
    for (const name of LOGO_FIXTURE_NAMES) {
      const browser = normaliseLogo(LOGO_FIXTURES[name](), { by: "web" });
      const upload = path.join(dir, `${name}-marked.png`);
      await encodePng(browser.image, upload, dir);
      const bytes = withLogoDecision(new Uint8Array(fs.readFileSync(upload)), { v: 1, mode: "cleaned", treatment: browser.style.treatment, ...(browser.style.plate ? { plate: browser.style.plate } : {}) });
      fs.rmSync(upload);
      // unknown (dentvid/jobs.ts: drawn as stored) and none (cleaned here) both end at the browser's decision.
      for (const opts of [{ mode: "original" as const }, {}]) {
        const r = await readyLogo(bytes, dir, undefined, opts);
        expect(r.ok, name).toBe(true);
        if (!r.ok) continue;
        expect(r.marked, name).toBe(true);
        expect(path.basename(r.file), name).toBe("logo.png");
        expect(r.style?.treatment, name).toBe(browser.style.treatment);
        expect(r.style?.plate, name).toBe(browser.style.plate);
        expect(Math.abs(r.style!.aspect / browser.style.aspect - 1), name).toBeLessThan(0.05);
        // What the worker would store is the browser's decision, mode included.
        expect(r.quality?.mode, name).toBe("cleaned");
        expect(r.quality?.treatment, name).toBe(browser.style.treatment);
        expect(r.quality?.plate, name).toBe(browser.style.plate);
      }
      for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f), { force: true });
    }
  });

  it("a stored decision cannot override the file's own (a coloured box stays on its red plate)", async () => {
    const browser = normaliseLogo(LOGO_FIXTURES["coloured-box"](), { by: "web" });
    const upload = path.join(dir, "cb.png");
    await encodePng(browser.image, upload, dir);
    const bytes = withLogoDecision(new Uint8Array(fs.readFileSync(upload)), { v: 1, mode: "cleaned", treatment: "dark", plate: "#C62828" });
    const r = await readyLogo(bytes, dir, undefined, { fixed: { treatment: "light" } });
    expect(r.ok && r.style?.plate).toBe("#C62828");
    expect(r.ok && r.style?.treatment).toBe("dark");
  });

  it("a sideways phone JPEG (EXIF orientation 6) is decoded upright, not squashed", async () => {
    const src = path.join(dir, "wide.jpg");
    // 200×100: blue on the left quarter, red elsewhere; stored sideways with "turn 90° clockwise".
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red:s=200x100,drawbox=x=0:y=0:w=50:h=100:color=blue:t=fill", "-frames:v", "1", src]);
    const plain = fs.readFileSync(src);
    const tiff = Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]);
    const payload = Buffer.concat([Buffer.from("Exif\0\0", "binary"), tiff]);
    const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 255]), payload]);
    const rotated = Buffer.concat([plain.subarray(0, 2), app1, plain.subarray(2)]);
    expect(jpegOrientation(new Uint8Array(rotated))).toBe(6);
    const file = path.join(dir, "rot.jpg");
    fs.writeFileSync(file, rotated);
    const img = await decodeRgba(file, 4096);
    expect([img.width, img.height]).toEqual([100, 200]);
    // Turned clockwise, the blue left quarter is now the top quarter.
    expect(img.data[2]).toBeGreaterThan(150); // top-left pixel blue
    expect(img.data[((199 * 100) + 50) * 4]).toBeGreaterThan(150); // bottom middle red
    fs.rmSync(file);
    fs.rmSync(src);
  });

  // Review H1: a JPEG over 40 MP is never handed on at full size, whatever the path.
  it("a 45 MP baseline JPEG through readyLogo (fixed, original, a failing pipeline) comes back at most 1024 px, its own size recorded", async () => {
    const jpg = path.join(dir, "big45.jpg");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=white:s=9000x5000,drawbox=x=1000:y=1000:w=4000:h=2000:color=navy:t=fill", "-frames:v", "1", "-q:v", "6", jpg]);
    const bytes = new Uint8Array(fs.readFileSync(jpg));
    fs.rmSync(jpg);
    const throwing = async (): Promise<never> => {
      throw new Error("pipeline failed");
    };
    for (const opts of [{ fixed: { treatment: "light" as const } }, { mode: "original" as const }, { normalise: throwing }, {}]) {
      const work = fs.mkdtempSync(path.join(dir, "w-"));
      const r = await readyLogo(bytes, work, undefined, opts);
      expect(r.ok, JSON.stringify(Object.keys(opts))).toBe(true);
      if (!r.ok) continue;
      const out = await decodeRgba(r.file, 100_000);
      expect(Math.max(out.sourceWidth, out.sourceHeight)).toBeLessThanOrEqual(1024);
      expect(fs.readdirSync(work)).not.toContain("logo.jpg");
      if (r.quality) expect(r.quality.source).toEqual({ width: 9000, height: 5000 });
      fs.rmSync(work, { recursive: true });
    }
  });

  it("a 4000 px JPEG export: decoded, normalised and written in under 2 s (CPU)", async () => {
    const png = path.join(dir, "huge.png");
    await encodePng(hugeLogo(), png, dir);
    const jpg = path.join(dir, "huge.jpg");
    toJpeg(png, jpg, 4);
    fs.rmSync(png);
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
    fs.rmSync(jpg);
  });

  it("over 40 megapixels: a PNG is refused before decoding (too-large, the owner is alerted); a JPEG is decoded at a fraction of its size", async () => {
    const big = path.join(dir, "bomb.png");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=white:s=7000x7000", "-frames:v", "1", big]);
    await expect(decodeRgba(big)).rejects.toThrow(/too large/);
    const r = await readyLogo(new Uint8Array(fs.readFileSync(big)), dir);
    expect(r).toMatchObject({ ok: false, reason: "too-large" });
    fs.rmSync(big, { force: true });
    const alert = logoTooLargeAlert({ clinic: { id: "c1", name: "Sample Dental" } as never, key: "o/logo-1.png", detail: "7000x7000", job: "week" });
    expect(alert.key).toBe("logo_too_large:c1");
    const jpg = path.join(dir, "big.jpg");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=white:s=9000x5000,drawbox=x=1000:y=1000:w=4000:h=2000:color=navy:t=fill", "-frames:v", "1", "-q:v", "6", jpg]);
    const img = await decodeRgba(jpg, 1024);
    expect([img.width, img.height]).toEqual([1024, 569]);
    // The file's own size is reported (the score is about it), though it was decoded at half.
    expect([img.sourceWidth, img.sourceHeight]).toEqual([9000, 5000]);
    fs.rmSync(jpg, { force: true });
  });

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

  it("a photographed print (JPEG): the brand colour comes from the cleaned mark, not the photo; the clinic's own colour still wins; grey ink gives none (KM-100)", async () => {
    // A phone's JPEG carries the camera in its EXIF (Make): the evidence that makes it a photo (review round 3).
    const withMake = (jpeg: Buffer) => {
      const tiff = Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x0f, 0, 2, 0, 0, 0, 6, 0, 0, 0, 0x1a, 0, 0, 0, 0, ...Buffer.from("Phone\0", "latin1")]);
      const payload = Buffer.concat([Buffer.from("Exif\0\0", "binary"), tiff]);
      return Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 255]), payload, jpeg.subarray(2)]);
    };
    const jpegOf = async (name: "paper-shadow" | "paper-tilted" | "designed-corner-accent", phone = true) => {
      const png = path.join(dir, `${name}.png`);
      await encodePng(PRINT_FIXTURES[name](), png, dir);
      const jpg = path.join(dir, `${name}.jpg`);
      toJpeg(png, jpg, 3);
      fs.rmSync(png);
      const plain = fs.readFileSync(jpg);
      fs.rmSync(jpg);
      const bytes = new Uint8Array(phone ? withMake(plain) : plain);
      expect(logoOrigin(bytes).camera).toBe(phone ? "exif" : undefined);
      return bytes;
    };
    const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.replace(/^#?/, "#").slice(i, i + 2), 16));
    const near = (h: string | undefined, c: number[], tol: number) => !!h && Math.hypot(...rgb(h).map((v, i) => v - c[i])) < tol;

    const work = fs.mkdtempSync(path.join(dir, "print-"));
    const shadowJpeg = await jpegOf("paper-shadow");
    const shadow = await readyLogo(shadowJpeg, work);
    if (!shadow.ok) throw new Error("not ready");
    expect(shadow.quality?.reasons).toContain("photo");
    expect(shadow.quality?.fixes).toContain("background-removed");
    expect(shadow.quality!.score).toBeLessThanOrEqual(70);
    // The upload itself is mostly paper and shadow: its own analysis has not found the green-teal emblem.
    expect(near(shadow.analysis.brandColor, PRINT_INKS.greenTeal, 45)).toBe(false);
    const fromMark = brandFromLogo(undefined, logoBrandAnalysis(shadow));
    expect(near(fromMark.brandColor, PRINT_INKS.greenTeal, 45)).toBe(true);
    // A stored suggestion does not override the cleaned mark's colour; the clinic's own colour does.
    expect(near(brandFromLogo(undefined, logoBrandAnalysis(shadow, "#AA5500")).brandColor, PRINT_INKS.greenTeal, 45)).toBe(true);
    expect(brandFromLogo("#123456", logoBrandAnalysis(shadow)).brandColor).toBe("123456");

    // Dark text alone: no brand colour (the table's brown is not one), whatever the photo holds.
    const tilted = await readyLogo(await jpegOf("paper-tilted"), work);
    if (!tilted.ok) throw new Error("not ready");
    expect(tilted.quality?.reasons).toContain("photo");
    expect(logoBrandAnalysis(tilted).brandColor).toBeUndefined();
    expect(brandFromLogo(undefined, logoBrandAnalysis(tilted))).toEqual({ brandColor: undefined });

    // The clinic's original, or a file cleaned in the browser: read as it is (the cleaned colours do not apply).
    const original = await readyLogo(shadowJpeg, work, undefined, { mode: "original" });
    if (!original.ok) throw new Error("not ready");
    expect(original.colours).toBeUndefined();
    expect(logoBrandAnalysis(original)).toBe(original.analysis);
    expect(logoBrandAnalysis({ ...shadow, marked: true })).toBe(shadow.analysis);
    // Not a photo (a clean logo on a white box): the upload's own analysis, as before.
    const box = logoBrandAnalysis({ ...shadow, quality: { ...shadow.quality!, reasons: [] } });
    expect(box).toBe(shadow.analysis);

    // A designed card with a corner accent saved as a JPEG (no EXIF, no sensor noise): no camera
    // evidence, so its uneven background is the artwork and stays (review round 3).
    const accent = await readyLogo(await jpegOf("designed-corner-accent", false), work);
    if (!accent.ok) throw new Error("not ready");
    expect(accent.quality?.fixes).not.toContain("background-removed");
    expect(accent.quality?.reasons).not.toContain("photo");
    expect(accent.quality!.score).toBeGreaterThanOrEqual(85);
    fs.rmSync(work, { recursive: true });
  });

  it("designed neutral cards and two-tone backgrounds saved as JPEG stay designs: never 'photo', never stripped, in both modes (KM-100, review round 2)", async () => {
    const work = fs.mkdtempSync(path.join(dir, "designed-"));
    for (const [name, q] of [
      ["designed-card-on-charcoal", 8],
      ["designed-two-tone", 6],
      ["designed-diagonal-band", 8],
    ] as const) {
      const png = path.join(work, `${name}.png`);
      await encodePng(PRINT_FIXTURES[name](), png, work);
      const jpg = path.join(work, `${name}.jpg`);
      toJpeg(png, jpg, q);
      const bytes = new Uint8Array(fs.readFileSync(jpg));
      for (const mode of [undefined, "original"] as const) {
        const r = await readyLogo(bytes, fs.mkdtempSync(path.join(work, "run-")), undefined, mode ? { mode } : {});
        if (!r.ok) throw new Error(`${name}: not ready`);
        expect(r.quality?.reasons, `${name} ${mode}`).not.toContain("photo");
        expect(r.quality?.background, `${name} ${mode}`).not.toBe("photo");
        expect(r.quality!.score, `${name} ${mode}`).toBeGreaterThanOrEqual(85);
        // The card on the charcoal page keeps its page as the plate; the two-tone designs are left whole.
        if (!mode && name === "designed-card-on-charcoal") expect(r.style?.plate).toBe("#202020");
        if (name !== "designed-card-on-charcoal") expect(r.quality?.fixes, `${name} ${mode}`).not.toContain("background-removed");
      }
    }
    fs.rmSync(work, { recursive: true });
  }, 120_000);
});
