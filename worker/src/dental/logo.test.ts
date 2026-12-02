import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { createHash } from "node:crypto";
import { _assumeLogoCapProven, imageHeader, analyseLogo, analyseLogoPixels, brandFromLogo, colourChunks, dominantColours, iccProfile, logoStyleOf, readyLogo, sniffLogo, type Rgba } from "./logo.js";
import { hueDistance } from "../remotion/theme.js";

// The cap self-check is assumed proven here (logo-cap-check.test.ts covers it; logo-crafted.test.ts runs it for real).
_assumeLogoCapProven();

/** A synthetic logo: a background, and rectangles of colour drawn on it. */
function image(
  w: number,
  h: number,
  bg: [number, number, number, number],
  shapes: { x: number; y: number; w: number; h: number; c: [number, number, number, number] }[] = [],
): Rgba {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set(bg, i * 4);
  for (const s of shapes)
    for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) data.set(s.c, (y * w + x) * 4);
  return { width: w, height: h, data };
}

const CLEAR: [number, number, number, number] = [0, 0, 0, 0];
const NAVY: [number, number, number, number] = [20, 40, 110, 255];
const GOLD: [number, number, number, number] = [222, 170, 40, 255];
const WHITE: [number, number, number, number] = [255, 255, 255, 255];
const TEAL: [number, number, number, number] = [26, 127, 140, 255];

const near = (hex: string | undefined, rgb: number[], tol = 18) => {
  expect(hex).toBeDefined();
  const v = [1, 3, 5].map((i) => parseInt(hex!.slice(i, i + 2), 16));
  v.forEach((c, i) => expect(Math.abs(c - rgb[i])).toBeLessThanOrEqual(tol));
};

describe("analyseLogoPixels", () => {
  it("a dark mark on transparency: light chip, its colour as the brand", () => {
    const a = analyseLogoPixels(image(160, 50, CLEAR, [{ x: 10, y: 10, w: 140, h: 30, c: NAVY }]));
    expect(a.hasTransparency).toBe(true);
    expect(a.background).toBeNull();
    expect(a.treatment).toBe("light");
    expect(a.luminance).toBeLessThan(0.1);
    near(a.brandColor, [20, 40, 110]);
    expect(a.aspect).toBeCloseTo(3.2, 5);
  });

  it("a white mark on transparency: dark chip, no brand colour to take", () => {
    const a = analyseLogoPixels(image(160, 50, CLEAR, [{ x: 10, y: 10, w: 140, h: 30, c: WHITE }]));
    expect(a.treatment).toBe("dark");
    expect(a.luminance).toBeGreaterThan(0.9);
    expect(a.palette).toEqual([]);
    expect(a.brandColor).toBeUndefined();
  });

  it("a pale yellow mark on transparency also needs the dark chip", () => {
    const a = analyseLogoPixels(image(100, 100, CLEAR, [{ x: 20, y: 20, w: 60, h: 60, c: [255, 220, 60, 255] }]));
    expect(a.treatment).toBe("dark");
  });

  it("a wordmark on its own solid block: no chip, and the block is the brand", () => {
    const a = analyseLogoPixels(image(140, 40, TEAL, [{ x: 20, y: 12, w: 100, h: 16, c: WHITE }]));
    expect(a.hasTransparency).toBe(false);
    near(a.background ?? undefined, [26, 127, 140], 4);
    expect(a.treatment).toBe("none");
    near(a.brandColor, [26, 127, 140]);
    // The mark is the white text, not the block it sits on.
    expect(a.luminance).toBeGreaterThan(0.9);
  });

  it("a JPEG-style logo on white keeps the white as its own background and ignores it for colour", () => {
    const a = analyseLogoPixels(image(100, 100, WHITE, [{ x: 25, y: 25, w: 50, h: 50, c: [200, 30, 60, 255] }]));
    expect(a.treatment).toBe("none");
    expect(a.background).toBe("#FFFFFF");
    expect(a.palette).toHaveLength(1);
    near(a.brandColor, [200, 30, 60]);
  });

  it("two-colour logo: the larger saturated colour is the brand, the other the accent", () => {
    const a = analyseLogoPixels(
      image(200, 60, CLEAR, [
        { x: 0, y: 0, w: 120, h: 60, c: NAVY },
        { x: 130, y: 10, w: 50, h: 40, c: GOLD },
      ]),
    );
    near(a.brandColor, [20, 40, 110]);
    near(a.accentColor, [222, 170, 40]);
    expect(a.palette.map((c) => c.share).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 5);
  });

  it("a teal emblem with a large white shape inside keeps the light chip it was drawn for", () => {
    // 60% teal, 40% white inside: the white used to win the dark chip and sink the teal.
    const a = analyseLogoPixels(
      image(100, 100, CLEAR, [
        { x: 0, y: 0, w: 100, h: 100, c: [14, 107, 116, 255] },
        { x: 20, y: 0, w: 60, h: 66, c: WHITE },
      ]),
    );
    expect(a.treatment).toBe("light");
  });

  it("a white wordmark with a small coloured dot still gets the dark chip", () => {
    const a = analyseLogoPixels(image(100, 40, CLEAR, [{ x: 0, y: 0, w: 80, h: 40, c: WHITE }, { x: 80, y: 0, w: 20, h: 40, c: TEAL }]));
    expect(a.treatment).toBe("dark");
  });

  it("a grey and black logo has no brand colour — greys are not characterful", () => {
    const a = analyseLogoPixels(
      image(100, 40, CLEAR, [
        { x: 0, y: 0, w: 60, h: 40, c: [110, 110, 110, 255] },
        { x: 60, y: 0, w: 40, h: 40, c: [0, 0, 0, 255] },
      ]),
    );
    expect(a.brandColor).toBeUndefined();
    expect(a.palette).toHaveLength(1); // the black is ink and is left out
    expect(a.treatment).toBe("light");
  });

  it("prefers a saturated colour over a larger dull one", () => {
    const a = analyseLogoPixels(
      image(100, 40, CLEAR, [
        { x: 0, y: 0, w: 70, h: 40, c: [120, 125, 130, 255] },
        { x: 70, y: 0, w: 30, h: 40, c: [0, 160, 120, 255] },
      ]),
    );
    near(a.brandColor, [0, 160, 120]);
  });

  it("ignores a speck too small to be the brand", () => {
    const a = analyseLogoPixels(
      image(100, 100, CLEAR, [
        { x: 0, y: 0, w: 100, h: 60, c: NAVY },
        { x: 0, y: 99, w: 3, h: 1, c: [255, 0, 0, 255] },
      ]),
    );
    near(a.brandColor, [20, 40, 110]);
    expect(a.accentColor).toBeUndefined();
  });

  it("trims transparent margins so the visible logo is what gets sized", () => {
    // 200x100 image, the mark only in the left 100x50 block.
    const a = analyseLogoPixels(image(200, 100, CLEAR, [{ x: 20, y: 25, w: 80, h: 50, c: NAVY }]));
    expect(a.aspect).toBe(2);
    expect(a.crop).toBeDefined();
    expect(a.crop!.x).toBeCloseTo(0.085, 2);
    expect(a.crop!.w).toBeCloseTo(0.43, 2);
    // The visible block is 80x50 plus 3px padding each side: ~86x56.
    expect(a.contentAspect).toBeCloseTo(86 / 56, 1);
    expect(logoStyleOf(a)).toEqual({ treatment: "light", aspect: expect.closeTo(86 / 56, 1), crop: a.crop });
  });

  it("does not crop a logo that already fills its image, nor one with its own background", () => {
    expect(analyseLogoPixels(image(100, 50, NAVY)).crop).toBeUndefined();
    const full = analyseLogoPixels(image(100, 50, CLEAR, [{ x: 0, y: 0, w: 100, h: 50, c: NAVY }]));
    expect(full.crop).toBeUndefined();
    expect(analyseLogoPixels(image(140, 40, TEAL, [{ x: 20, y: 12, w: 30, h: 16, c: WHITE }])).crop).toBeUndefined();
  });

  it("is deterministic", () => {
    const img = image(120, 60, CLEAR, [
      { x: 0, y: 0, w: 60, h: 60, c: NAVY },
      { x: 60, y: 0, w: 60, h: 60, c: GOLD },
    ]);
    expect(analyseLogoPixels(img)).toEqual(analyseLogoPixels(img));
  });
});

describe("dominantColours", () => {
  it("separates distinct colours and orders them by share", () => {
    const px = [...Array(300).fill([200, 20, 20]), ...Array(100).fill([20, 20, 200])];
    const out = dominantColours(px, 5);
    expect(out).toHaveLength(2);
    expect(out[0].share).toBeCloseTo(0.75, 5);
    expect(out[0].hex).toBe("#C81414");
  });
  it("is empty for no pixels", () => {
    expect(dominantColours([])).toEqual([]);
  });
});

describe("brandFromLogo", () => {
  const analysis = { brandColor: "#14286E", accentColor: "#DEAA28", palette: [] };
  it("keeps the clinic's own colour", () => {
    expect(brandFromLogo("#00AA55", analysis).brandColor).toBe("00AA55");
  });
  it("fills an empty brand colour from the logo", () => {
    expect(brandFromLogo(undefined, analysis)).toEqual({ brandColor: "14286E", brandAccent: "DEAA28" });
  });
  it("uses the logo's main colour as the accent when the clinic picked a different hue", () => {
    const out = brandFromLogo("C81414", analysis);
    expect(out.brandAccent).toBe("14286E");
  });
  it("adds no accent of the same hue as the brand", () => {
    const out = brandFromLogo("1A3080", { brandColor: "#14286E", palette: [] });
    expect(out.brandAccent).toBeUndefined();
    expect(hueDistance("#1A3080", "#14286E")).toBeLessThan(25);
  });
  it("does nothing without a logo or colour", () => {
    expect(brandFromLogo(undefined, undefined)).toEqual({ brandColor: undefined });
    expect(brandFromLogo(undefined, { palette: [] })).toEqual({ brandColor: undefined });
  });
});

/** Real files through the real decoder, made by ffmpeg itself. */
const hasFfmpeg = (() => {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!hasFfmpeg)("analyseLogo (ffmpeg decode)", () => {
  let dir: string;
  const make = (name: string, args: string[]) => {
    const out = path.join(dir, name);
    execFileSync("ffmpeg", ["-v", "error", "-y", ...args, "-frames:v", "1", out]);
    return out;
  };
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "logo-test-"));
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it("reads a dark mark on a transparent PNG", async () => {
    const file = make("dark.png", [
      "-f", "lavfi", "-i", "color=c=0x14286E:s=480x100",
      "-vf", "format=rgba,pad=600:200:60:50:color=black@0",
    ]);
    const a = await analyseLogo(file);
    expect(a.hasTransparency).toBe(true);
    expect(a.treatment).toBe("light");
    expect(a.aspect).toBeCloseTo(3, 5);
    near(a.brandColor, [20, 40, 110], 10);
  });

  it("reads a white mark on a transparent PNG", async () => {
    const file = make("white.png", [
      "-f", "lavfi", "-i", "color=c=white:s=240x240",
      "-vf", "format=rgba,pad=400:400:80:80:color=black@0",
    ]);
    const a = await analyseLogo(file);
    expect(a.treatment).toBe("dark");
    expect(a.aspect).toBe(1);
  });

  it("reads a square JPEG with its own solid background", async () => {
    const file = make("solid.jpg", [
      "-f", "lavfi", "-i", "color=c=0x1A7F8C:s=300x300",
      "-vf", "drawbox=x=90:y=90:w=120:h=120:color=white:t=fill",
    ]);
    const a = await analyseLogo(file);
    expect(a.hasTransparency).toBe(false);
    expect(a.treatment).toBe("none");
    near(a.background ?? undefined, [26, 127, 140], 10);
    near(a.brandColor, [26, 127, 140], 10);
  });

  it("fails loudly on something that is not an image", async () => {
    const file = path.join(dir, "nope.png");
    fs.writeFileSync(file, "not an image");
    await expect(analyseLogo(file)).rejects.toThrow();
  });
});

describe("sniffLogo", () => {
  const bytes = (...b: number[]) => new Uint8Array(b);
  it("knows PNG, JPEG and WebP by their first bytes, and nothing else", () => {
    expect(sniffLogo(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0))).toBe("png");
    expect(sniffLogo(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("jpeg");
    expect(sniffLogo(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50))).toBe("webp");
    // A WAV is RIFF too.
    expect(sniffLogo(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45))).toBeNull();
    expect(sniffLogo(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(sniffLogo(new TextEncoder().encode("%PDF-1.7"))).toBeNull();
    expect(sniffLogo(new TextEncoder().encode("<!DOCTYPE html>"))).toBeNull();
    expect(sniffLogo(bytes())).toBeNull();
  });
});

describe("readyLogo", () => {
  let dir: string;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "ready-logo-"));
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
  const never = async (): Promise<never> => {
    throw new Error("must not be analysed");
  };

  it("writes nothing for bytes that are not an image (an HTML page saved as logo.png)", async () => {
    const r = await readyLogo(new TextEncoder().encode("<html>not a logo</html>"), dir, never);
    expect(r).toEqual({ ok: false, reason: "not-an-image" });
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it("drops a file with image magic bytes that does not decode, and removes it", async () => {
    const r = await readyLogo(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]), dir, async () => {
      throw new Error("Invalid data found when processing input");
    });
    expect(r).toMatchObject({ ok: false, reason: "undecodable" });
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it.skipIf(!hasFfmpeg)("a JPEG uploaded as logo.png is read as a JPEG and handed on as a bounded PNG (never the upload itself)", async () => {
    const src = path.join(dir, "src.jpg");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x1A7F8C:s=120x60", "-frames:v", "1", src]);
    const bytes = fs.readFileSync(src);
    fs.rmSync(src);
    const r = await readyLogo(bytes, dir);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // The upload is gone; what the videos draw is a PNG the worker wrote.
    expect(fs.readdirSync(dir)).not.toContain("upload.jpg");
    expect(["logo.png", "logo-normalised.png"]).toContain(path.basename(r.file));
    expect(sniffLogo(new Uint8Array(fs.readFileSync(r.file)))).toBe("png");
    expect(r.analysis.aspect).toBeCloseTo(2, 5);
    for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f));
  });

  it.skipIf(!hasFfmpeg)("drops a truncated PNG ffmpeg cannot decode", async () => {
    const src = path.join(dir, "src.png");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red:s=64x64", "-frames:v", "1", src]);
    const bytes = fs.readFileSync(src).subarray(0, 20);
    fs.rmSync(src);
    const r = await readyLogo(bytes, dir);
    expect(r).toMatchObject({ ok: false, reason: "undecodable" });
    expect(fs.readdirSync(dir)).toEqual([]);
  });
});

describe("colour profiles and gamma travel with the re-encoded logo (review round 4, M2)", () => {
  /** A minimal ICC profile whose only tag is its description, as ICC v2 'desc' text or v4 'mluc' UTF-16. */
  function profile(desc: string, v4 = false): Uint8Array {
    const body = v4
      ? (() => {
          const utf16 = Buffer.alloc(desc.length * 2);
          for (let i = 0; i < desc.length; i++) utf16.writeUInt16BE(desc.charCodeAt(i), i * 2);
          const head = Buffer.alloc(28);
          head.write("mluc", 0, "latin1");
          head.writeUInt32BE(1, 8);
          head.writeUInt32BE(12, 12);
          head.write("enUS", 16, "latin1");
          head.writeUInt32BE(utf16.length, 20);
          head.writeUInt32BE(28, 24);
          return Buffer.concat([head, utf16]);
        })()
      : (() => {
          const head = Buffer.alloc(12);
          head.write("desc", 0, "latin1");
          head.writeUInt32BE(desc.length + 1, 8);
          return Buffer.concat([head, Buffer.from(desc + "\0", "latin1"), Buffer.alloc(79)]);
        })();
    const header = Buffer.alloc(144);
    header.write("RGB ", 16, "latin1");
    header.writeUInt32BE(1, 128);
    header.write("desc", 132, "latin1");
    header.writeUInt32BE(144, 136);
    header.writeUInt32BE(body.length, 140);
    return new Uint8Array(Buffer.concat([header, body]));
  }
  /** A real PNG from ffmpeg with an iCCP chunk (zlib-compressed profile) after IHDR. */
  function pngWith(p: Uint8Array): Uint8Array {
    const src = path.join(os.tmpdir(), `icc-${process.pid}.png`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red:s=4x4", "-frames:v", "1", src]);
    const png = fs.readFileSync(src);
    fs.rmSync(src);
    const data = Buffer.concat([Buffer.from("ICC Profile\0\0", "latin1"), zlib.deflateSync(p)]);
    const chunk = Buffer.alloc(12 + data.length);
    chunk.writeUInt32BE(data.length, 0);
    chunk.write("iCCP", 4, "latin1");
    data.copy(chunk, 8);
    chunk.writeUInt32BE(zlib.crc32(chunk.subarray(4, 8 + data.length)), 8 + data.length);
    return new Uint8Array(Buffer.concat([png.subarray(0, 33), chunk, png.subarray(33)]));
  }
  /** A JPEG with the profile in an APP2 ICC_PROFILE segment. */
  function jpegWith(p: Uint8Array): Uint8Array {
    const seg = Buffer.concat([Buffer.from("ICC_PROFILE\0", "latin1"), Buffer.from([1, 1]), Buffer.from(p)]);
    const app2 = Buffer.concat([Buffer.from([0xff, 0xe2, (seg.length + 2) >> 8, (seg.length + 2) & 255]), seg]);
    return new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xd8]), app2, Buffer.from([0xff, 0xd9])]));
  }

  /** A real small JPEG with the profile split over APP2 ICC_PROFILE parts (each at most 65 519 bytes). */
  function jpegWithProfileParts(p: Uint8Array): Uint8Array {
    const src = path.join(os.tmpdir(), `iccparts-${process.pid}.jpg`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red:s=40x20", "-frames:v", "1", src]);
    const jpg = fs.readFileSync(src);
    fs.rmSync(src);
    const parts: Buffer[] = [];
    for (let o = 0, n = Math.ceil(p.length / 65_000); o < p.length; o += 65_000) {
      const seg = Buffer.concat([Buffer.from("ICC_PROFILE\0", "latin1"), Buffer.from([parts.length + 1, n]), Buffer.from(p.subarray(o, o + 65_000))]);
      parts.push(Buffer.concat([Buffer.from([0xff, 0xe2, (seg.length + 2) >> 8, (seg.length + 2) & 255]), seg]));
    }
    return new Uint8Array(Buffer.concat([jpg.subarray(0, 2), ...parts, jpg.subarray(2)]));
  }

  /** The chunks of a PNG, by type, in order. */
  const chunksOf = (b: Uint8Array) => {
    const out: { type: string; data: Buffer }[] = [];
    let i = 8;
    while (i + 12 <= b.length) {
      const len = Buffer.from(b).readUInt32BE(i);
      const type = Buffer.from(b.subarray(i + 4, i + 8)).toString("latin1");
      const data = Buffer.from(b.subarray(i + 8, i + 8 + len));
      expect(Buffer.from(b).readUInt32BE(i + 8 + len), `${type} CRC`).toBe(zlib.crc32(Buffer.from(b.subarray(i + 4, i + 8 + len))));
      out.push({ type, data });
      i += 12 + len;
    }
    return out;
  };
  const inflatedIcc = (c: { data: Buffer }) => {
    const nul = c.data.indexOf(0);
    expect(c.data[nul + 1]).toBe(0);
    return zlib.inflateSync(c.data.subarray(nul + 2));
  };
  const hasPillow = (() => {
    try {
      execFileSync("python3", ["-I", "-c", "import PIL"], { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  })();

  for (const kind of ["png", "jpeg"] as const) {
    it.skipIf(!hasFfmpeg)(`a Display P3 ${kind}: the re-encoded logo carries the same profile, well-formed, and still decodes`, async () => {
      const p = profile("Display P3", true);
      const upload = kind === "png" ? pngWith(p) : (() => {
        const src = path.join(os.tmpdir(), `p3-${process.pid}.jpg`);
        execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red:s=40x20", "-frames:v", "1", src]);
        const jpg = fs.readFileSync(src);
        fs.rmSync(src);
        const seg = Buffer.concat([Buffer.from("ICC_PROFILE\0", "latin1"), Buffer.from([1, 1]), Buffer.from(p)]);
        return new Uint8Array(Buffer.concat([jpg.subarray(0, 2), Buffer.from([0xff, 0xe2, (seg.length + 2) >> 8, (seg.length + 2) & 255]), seg, jpg.subarray(2)]));
      })();
      expect(Buffer.from(iccProfile(upload)!)).toEqual(Buffer.from(p));
      const work = fs.mkdtempSync(path.join(os.tmpdir(), "icc-"));
      const r = await readyLogo(upload, work, undefined, { normalise: null });
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      const out = new Uint8Array(fs.readFileSync(r.file));
      const iccp = chunksOf(out).filter((c) => c.type === "iCCP");
      expect(iccp).toHaveLength(1);
      expect(inflatedIcc(iccp[0])).toEqual(Buffer.from(p));
      expect(() => execFileSync("ffmpeg", ["-v", "error", "-i", r.file, "-f", "null", "-"])).not.toThrow();
      if (hasPillow) execFileSync("python3", ["-I", "-c", "import sys; from PIL import Image; im = Image.open(sys.argv[1]); im.load(); assert im.info.get('icc_profile')", r.file]);
      fs.rmSync(work, { recursive: true, force: true });
    });
  }

  it.skipIf(!hasFfmpeg)("a PNG's gAMA and cHRM are kept (Chrome applies them to the upload, so to the logo too)", async () => {
    const gama = Buffer.alloc(4);
    gama.writeUInt32BE(55556, 0); // 1 / 1.8
    const src = path.join(os.tmpdir(), `gama-${process.pid}.png`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red:s=40x20", "-frames:v", "1", src]);
    const png = fs.readFileSync(src);
    fs.rmSync(src);
    const chunk = (type: string, data: Buffer) => {
      const c = Buffer.alloc(12 + data.length);
      c.writeUInt32BE(data.length, 0);
      c.write(type, 4, "latin1");
      data.copy(c, 8);
      c.writeUInt32BE(zlib.crc32(c.subarray(4, 8 + data.length)), 8 + data.length);
      return c;
    };
    const upload = new Uint8Array(Buffer.concat([png.subarray(0, 33), chunk("gAMA", gama), chunk("cHRM", Buffer.alloc(32, 1)), png.subarray(33)]));
    expect(colourChunks(upload).map((c) => Buffer.from(c.subarray(4, 8)).toString("latin1"))).toEqual(["gAMA", "cHRM"]);
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "gama-"));
    const r = await readyLogo(upload, work, undefined, { normalise: null });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const types = chunksOf(new Uint8Array(fs.readFileSync(r.file))).map((c) => c.type);
    expect(types.slice(0, 3)).toEqual(["IHDR", "gAMA", "cHRM"]);
    expect(chunksOf(new Uint8Array(fs.readFileSync(r.file))).find((c) => c.type === "gAMA")!.data.readUInt32BE(0)).toBe(55556);
    fs.rmSync(work, { recursive: true, force: true });
  });

  /** A real PNG from ffmpeg with these chunks inserted after IHDR. */
  function pngWithChunks(chunks: [string, Buffer][]): Uint8Array {
    const src = path.join(os.tmpdir(), `chunks-${process.pid}.png`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red:s=40x20", "-frames:v", "1", src]);
    const png = fs.readFileSync(src);
    fs.rmSync(src);
    const chunk = ([type, data]: [string, Buffer]) => {
      const c = Buffer.alloc(12 + data.length);
      c.writeUInt32BE(data.length, 0);
      c.write(type, 4, "latin1");
      data.copy(c, 8);
      c.writeUInt32BE(zlib.crc32(c.subarray(4, 8 + data.length)), 8 + data.length);
      return c;
    };
    return new Uint8Array(Buffer.concat([png.subarray(0, 33), ...chunks.map(chunk), png.subarray(33)]));
  }
  const iccp = (p: Uint8Array) => Buffer.concat([Buffer.from("ICC Profile\0\0", "latin1"), zlib.deflateSync(p)]);
  const typesOf = (chunks: Uint8Array[]) => chunks.map((c) => Buffer.from(c.subarray(4, 8)).toString("latin1"));

  it.skipIf(!hasFfmpeg)("31 iCCP chunks: ONE fresh iCCP is carried, not 31 (each overlay decode would inflate them all) (review round 5, M1)", async () => {
    const p = profile("Display P3", true);
    const upload = pngWithChunks(Array.from({ length: 31 }, () => ["iCCP", iccp(p)] as [string, Buffer]));
    expect(typesOf(colourChunks(upload))).toEqual(["iCCP"]);
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "icc31-"));
    const r = await readyLogo(upload, work, undefined, { normalise: null });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const out = chunksOf(new Uint8Array(fs.readFileSync(r.file)));
    expect(out.filter((c) => c.type === "iCCP")).toHaveLength(1);
    expect(inflatedIcc(out.find((c) => c.type === "iCCP")!)).toEqual(Buffer.from(p));
    fs.rmSync(work, { recursive: true, force: true });
  });

  it.skipIf(!hasFfmpeg)("an iCCP under 64 kB that inflates far past 64 kB (a profile header claiming it all): not inflated past the bound, not carried (review round 5, M1)", async () => {
    const p = Buffer.from(profile("Display P3", true));
    const big = Buffer.concat([p, Buffer.alloc(8_000_000)]);
    big.writeUInt32BE(big.length, 0);
    const chunk = iccp(big);
    expect(chunk.length).toBeLessThan(64 * 1024);
    const upload = pngWithChunks([["iCCP", chunk]]);
    const t = performance.now();
    expect(colourChunks(upload)).toEqual([]);
    expect(performance.now() - t).toBeLessThan(500);
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "iccbomb-"));
    const r = await readyLogo(upload, work, undefined, { normalise: null });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const out = new Uint8Array(fs.readFileSync(r.file));
    expect(chunksOf(out).some((c) => c.type === "iCCP")).toBe(false);
    expect(out.length).toBeLessThan(10_000);
    fs.rmSync(work, { recursive: true, force: true });
  });

  it.skipIf(!hasFfmpeg)("a grey or CMYK profile in a PNG is not attached to the RGBA logo; gAMA stays (review round 5, M1)", () => {
    for (const space of ["GRAY", "CMYK"]) {
      const p = profile(`${space} profile`);
      p.set(Buffer.from(space, "latin1"), 16);
      const gama = Buffer.alloc(4);
      gama.writeUInt32BE(45455, 0);
      expect(typesOf(colourChunks(pngWithChunks([["iCCP", iccp(p)], ["gAMA", gama]]))), space).toEqual(["gAMA"]);
    }
  });

  it.skipIf(!hasFfmpeg)("at most one each of sRGB, gAMA and cHRM, of their valid sizes, with fresh CRCs (review round 5, M1)", () => {
    const gama = Buffer.alloc(4);
    gama.writeUInt32BE(45455, 0);
    const upload = pngWithChunks([
      ["sRGB", Buffer.from([0])],
      ["sRGB", Buffer.from([1])],
      ["gAMA", Buffer.alloc(9)],
      ["gAMA", gama],
      ["gAMA", gama],
      ["cHRM", Buffer.alloc(32, 1)],
      ["cHRM", Buffer.alloc(32, 2)],
    ]);
    const out = colourChunks(upload);
    expect(typesOf(out)).toEqual(["sRGB", "gAMA", "cHRM"]);
    const wrapped = new Uint8Array(Buffer.concat([Buffer.from(upload.subarray(0, 8)), ...out.map((c) => Buffer.from(c))]));
    const parsed = chunksOf(wrapped);
    expect(parsed.find((c) => c.type === "sRGB")!.data[0]).toBe(0);
    expect(parsed.find((c) => c.type === "gAMA")!.data.readUInt32BE(0)).toBe(45455);
    expect(parsed.find((c) => c.type === "cHRM")!.data[0]).toBe(1);
  });

  it.skipIf(!hasFfmpeg)("an incompressible RGB profile near 64 kB: its rebuilt iCCP would pass our own chunk limit, so it is left out and logo.png reads back (review round 6, L1)", async () => {
    // 64 kB of noise with just an RGB profile's size and colour-space fields: the most a profile may be, incompressible.
    const p = Buffer.concat(Array.from({ length: 2048 }, (_, k) => createHash("sha256").update(String(k)).digest()));
    p.writeUInt32BE(p.length, 0);
    p.write("RGB ", 16, "latin1");
    expect(p.length).toBeLessThanOrEqual(64 * 1024);
    expect(zlib.deflateSync(p).length + 13).toBeGreaterThan(64 * 1024);
    const upload = jpegWithProfileParts(p);
    expect(colourChunks(upload)).toEqual([]);
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "iccbig-"));
    const r = await readyLogo(upload, work, undefined, { normalise: null });
    expect(r.ok).toBe(true);
    if (r.ok) expect(() => imageHeader(new Uint8Array(fs.readFileSync(r.file)))).not.toThrow();
    fs.rmSync(work, { recursive: true, force: true });
  });

  it.skipIf(!hasFfmpeg)("with an RGB profile carried, no sRGB, gAMA or cHRM besides it (the PNG spec) (review round 6, L3)", () => {
    const gama = Buffer.alloc(4);
    gama.writeUInt32BE(45455, 0);
    const upload = pngWithChunks([["iCCP", iccp(profile("Display P3", true))], ["sRGB", Buffer.from([0])], ["gAMA", gama], ["cHRM", Buffer.alloc(32, 1)]]);
    expect(typesOf(colourChunks(upload))).toEqual(["iCCP"]);
  });

  it("a CMYK or oversized profile is not carried (a PNG may only hold an RGB or grey one)", () => {
    const cmyk = profile("U.S. Web Coated (SWOP)");
    cmyk.set(Buffer.from("CMYK", "latin1"), 16);
    expect(colourChunks(jpegWith(cmyk))).toEqual([]);
    expect(colourChunks(new TextEncoder().encode("not an image"))).toEqual([]);
  });
});
