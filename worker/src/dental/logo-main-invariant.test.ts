import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LOGO_FIXTURE_NAMES, LOGO_FIXTURES, PRINT_FIXTURE_NAMES, PRINT_FIXTURES } from "./logo-fixtures.js";
import { _assumeLogoCapProven, decodeRgba, readyLogo } from "./logo.js";
import { logoOrigin, normaliseLogo, type LogoOrigin, type Rgba } from "../remotion/logo-normalise.js";

/**
 * The invariant of review round 4 (KM-100): a logo without camera evidence in its own bytes is drawn,
 * scored and explained exactly as on main 9abc383, by construction (logo-normalise.ts sends it through
 * logo-normalise-v1.ts, main's file frozen). Held here against main's own results, frozen by running
 * main's code (test-fixtures/logo/freeze-main.mts): every generated fixture, and real files from the
 * review (forwarded and WhatsApp'd photos of prints, grained and vignetted designs, a lossy WebP).
 * A camera photo that is not a photographed print by its own geometry is main's too.
 */
const DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../test-fixtures/logo");
type Frozen = { image: string; style: unknown; quality: Record<string, unknown>; brand: string | null; accent: string | null } | { refused: string };
const FROZEN = JSON.parse(fs.readFileSync(path.join(DIR, "main-9abc383.json"), "utf8")) as {
  ffmpeg: string;
  pixels: Record<string, { image: string; style: unknown; quality: Record<string, unknown> }>;
  files: Record<string, Frozen>;
};

const sha = (img: Rgba) => createHash("sha256").update(`${img.width}x${img.height}:`).update(Buffer.from(img.data)).digest("hex");
/** quality.v is this version's (2): the one field allowed to differ. */
const strip = (q: object | undefined) => JSON.parse(JSON.stringify(q ? { ...q, v: undefined } : null));

const hasFfmpeg = (() => {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

describe("no camera evidence: exactly main's logo (review round 4, KM-100)", () => {
  it("logo-normalise-v1.ts is main 9abc383's logo-normalise.ts, byte for byte below its header", () => {
    const src = fs.readFileSync(path.resolve(DIR, "../../src/remotion/logo-normalise-v1.ts"), "utf8").split("\n").slice(5).join("\n");
    expect(createHash("sha256").update(src).digest("hex")).toBe("0a0b9ba8416ab3e6def702dfd94bc1fcb7e2605aa1caf1f39ee6c18b83589f44");
  });

  it("every generated fixture, in every format without camera tags, both modes: main's pixels, style, score, grade, reasons and fixes", () => {
    const origins: (LogoOrigin | undefined)[] = [undefined, { format: "png" }, { format: "jpeg" }, { format: "webp" }, { format: "avif" }, { format: "heic" }];
    const fixtures: [string, () => Rgba][] = [
      ...LOGO_FIXTURE_NAMES.map((n) => [`logo:${n}`, LOGO_FIXTURES[n]] as [string, () => Rgba]),
      ...PRINT_FIXTURE_NAMES.map((n) => [`print:${n}`, PRINT_FIXTURES[n]] as [string, () => Rgba]),
    ];
    let n = 0;
    for (const [name, make] of fixtures) {
      const img = make();
      for (const mode of ["cleaned", "original"] as const) {
        const want = FROZEN.pixels[`${name}|${mode}`];
        expect(want, `${name}|${mode} frozen`).toBeDefined();
        for (const origin of mode === "cleaned" ? origins : origins.slice(0, 3)) {
          const tag = `${name}|${mode}|${origin?.format ?? "none"}`;
          const r = normaliseLogo(img, { origin, keepOriginal: mode === "original" });
          expect(sha(r.image), tag).toBe(want.image);
          expect(r.style, tag).toEqual(want.style);
          expect(strip(r.quality), tag).toEqual(want.quality);
          n++;
        }
      }
    }
    expect(n).toBeGreaterThan(400);
  }, 600_000);

  describe.skipIf(!hasFfmpeg)("the review's files through readyLogo", () => {
    let work: string;
    beforeAll(() => {
      _assumeLogoCapProven();
      work = fs.mkdtempSync(path.join(os.tmpdir(), "logo-main-"));
    });
    afterAll(() => fs.rmSync(work, { recursive: true, force: true }));

    // The worker image's ffmpeg decoded these when they were frozen; another one may round a pixel apart.
    const sameFfmpeg = hasFfmpeg && execFileSync("ffmpeg", ["-version"]).toString().split("\n")[0] === FROZEN.ffmpeg;
    const files = fs.readdirSync(DIR).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();

    it("covers the blockers: forwarded and WhatsApp'd prints, grained and vignetted designs, a lossy WebP, designs with a camera's tags", () => {
      expect(files.length).toBeGreaterThanOrEqual(18);
      expect(files.filter((f) => !logoOrigin(new Uint8Array(fs.readFileSync(path.join(DIR, f)))).camera).length).toBeGreaterThanOrEqual(14);
      for (const f of files) expect(FROZEN.files[f], f).toBeDefined();
    });

    for (const f of files) {
      it.skipIf(!sameFfmpeg)(`${f}: main's result unless it is a photographed print with camera evidence`, async () => {
        const bytes = new Uint8Array(fs.readFileSync(path.join(DIR, f)));
        const origin = logoOrigin(bytes);
        const r = await readyLogo(bytes, fs.mkdtempSync(path.join(work, "f-")));
        const want = FROZEN.files[f];
        if (!r.ok || "refused" in want) return expect(r.ok ? "ok" : r.reason).toBe("refused" in want ? want.refused : "ok");
        const print = r.quality?.reasons.includes("photo") && !!r.colours;
        if (origin.camera && print) {
          // This round's path: a print with camera evidence (p-v06-iphone).
          expect(r.quality?.fixes).toContain("background-removed");
          return;
        }
        expect(r.colours, f).toBeUndefined();
        expect(sha(await decodeRgba(r.file, 4096)), f).toBe(want.image);
        expect(r.style, f).toEqual(want.style);
        expect(strip(r.quality), f).toEqual(want.quality);
        expect(r.analysis.brandColor ?? null, f).toBe(want.brand);
        expect(r.analysis.accentColor ?? null, f).toBe(want.accent);
        // Nothing without camera evidence takes this round's path.
        expect(origin.camera ? true : !print, f).toBe(true);
      }, 60_000);
    }

    it("the camera photos of prints in the set do take this round's path (the cleaning is not switched off)", async () => {
      for (const f of ["p-v06-iphone.jpg"]) {
        const bytes = new Uint8Array(fs.readFileSync(path.join(DIR, f)));
        expect(logoOrigin(bytes).camera, f).toBe("exif");
        const r = await readyLogo(bytes, fs.mkdtempSync(path.join(work, "p-")));
        if (!r.ok) throw new Error(f);
        expect(r.quality?.reasons, f).toContain("photo");
        expect(r.colours, f).toBeDefined();
      }
    }, 120_000);
  });
});

describe("camera evidence is in the file's bytes only (review round 4)", () => {
  const ftyp = (major: string, ...compat: string[]) => {
    const body = Buffer.concat([Buffer.from("ftyp" + major, "latin1"), Buffer.alloc(4), ...compat.map((c) => Buffer.from(c, "latin1"))]);
    const size = Buffer.alloc(4);
    size.writeUInt32BE(body.length + 4);
    return new Uint8Array(Buffer.concat([size, body, Buffer.alloc(64)]));
  };
  it("HEIC: an HEVC brand is the iPhone camera's; the generic HEIF brands an AVIF also carries are not", () => {
    expect(logoOrigin(ftyp("heic", "mif1", "heic"))).toEqual({ format: "heic", camera: "heic" });
    expect(logoOrigin(ftyp("mif1", "mif1", "heic"))).toEqual({ format: "heic", camera: "heic" });
    expect(logoOrigin(ftyp("mif1", "mif1", "miaf"))).toEqual({ format: "heic" });
    expect(logoOrigin(ftyp("mif1", "avif", "mif1", "miaf"))).toEqual({ format: "avif" });
    expect(logoOrigin(ftyp("avif", "mif1"))).toEqual({ format: "avif" });
  });
  it("noise, format and pixels are never evidence: a tagless JPEG of a camera photo goes main's way", () => {
    const src = PRINT_FIXTURES["paper-on-desk"]();
    for (const origin of [{ format: "jpeg" }, { format: "webp" }, { format: "heic" }] as LogoOrigin[]) {
      const r = normaliseLogo(src, { origin });
      expect(r.report.camera?.photo).toBe(false);
      expect(r.report.print).toBeUndefined();
      expect(r.quality.reasons).not.toContain("photo");
    }
  });
});
