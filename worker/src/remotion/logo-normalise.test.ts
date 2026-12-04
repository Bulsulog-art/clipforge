import { describe, expect, it } from "vitest";
import { LOGO_FIXTURES, LOGO_FIXTURE_NAMES, PRINT_FIXTURES, PRINT_INKS, hugeLogo, type LogoFixtureName, type PrintFixtureName } from "../dental/logo-fixtures.js";
import {
  DARK_PLATE,
  LIGHT_PLATE,
  MIN_CONTRAST,
  blank,
  classifyBackground,
  cleanPaperPhoto,
  logoQualitySchema,
  normaliseLogo,
  ownLegibility,
  resample,
  scoreLogo,
  visibleRect,
  type LogoOrigin,
  type PaperTrace,
  type Rgba,
} from "./logo-normalise.js";
import { CTA_LOGO, VIDEO_CORNER_LOGO, logoBox } from "./logo-style.js";
import { deepBrand } from "./theme.js";

/** The outline legibility of an image against a hex colour, as the pipeline measures it (a second, independent run). */
function legibilityOnHex(img: Rgba, hex: string): number {
  return normaliseLogo(img, { keepOriginal: true, fixed: { treatment: "dark", plate: hex } }).report.legibility.plate;
}

const cache = new Map<LogoFixtureName, Rgba>();
const fixture = (name: LogoFixtureName): Rgba => {
  if (!cache.has(name)) cache.set(name, LOGO_FIXTURES[name]());
  return cache.get(name)!;
};
const run = (name: LogoFixtureName, opts = {}) => normaliseLogo(fixture(name), opts);
const alpha = (img: Rgba, x: number, y: number) => img.data[(y * img.width + x) * 4 + 3];
const corners = (img: Rgba) => [alpha(img, 0, 0), alpha(img, img.width - 1, 0), alpha(img, 0, img.height - 1), alpha(img, img.width - 1, img.height - 1)];

/** Share of the soft edge (alpha 1–254) that is still the removed background's colour: a halo. */
function haloShare(img: Rgba, bg: [number, number, number]): number {
  let soft = 0;
  let halo = 0;
  for (let i = 0; i < img.data.length; i += 4) {
    const a = img.data[i + 3];
    if (a === 0 || a === 255) continue;
    soft++;
    if (Math.hypot(img.data[i] - bg[0], img.data[i + 1] - bg[1], img.data[i + 2] - bg[2]) < 40) halo++;
  }
  return soft ? halo / soft : 0;
}

/** Sizes of the visible parts (alpha ≥ 128, 8-connected), smallest first. */
function componentSizes(img: Rgba): number[] {
  const { width: w, height: h, data } = img;
  const seen = new Uint8Array(w * h);
  const sizes: number[] = [];
  for (let p = 0; p < w * h; p++) {
    if (seen[p] || data[p * 4 + 3] < 128) continue;
    let n = 0;
    const st = [p];
    seen[p] = 1;
    while (st.length) {
      const q = st.pop()!;
      n++;
      const [x, y] = [q % w, (q / w) | 0];
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const [X, Y] = [x + dx, y + dy];
          if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          const r = Y * w + X;
          if (!seen[r] && data[r * 4 + 3] >= 128) {
            seen[r] = 1;
            st.push(r);
          }
        }
    }
    sizes.push(n);
  }
  return sizes.sort((a, b) => a - b);
}

/** Margins left around the visible logo, as a share of its size. */
function margins(img: Rgba): number {
  const v = visibleRect(img)!;
  return Math.max(v.x, v.y, img.width - v.x - v.w, img.height - v.y - v.h) / Math.max(v.w, v.h);
}

describe("normaliseLogo: the fixture set", () => {
  it("transparent PNG: kept transparent, margins trimmed, light plate, great", () => {
    const r = run("transparent");
    expect(r.report.background).toBe("transparent");
    expect(r.quality.fixes).toContain("trimmed");
    expect(r.image.width).toBeLessThan(fixture("transparent").width);
    expect(margins(r.image)).toBeLessThanOrEqual(0.03);
    expect(corners(r.image).every((a) => a < 16)).toBe(true);
    expect(r.style.treatment).toBe("light");
    expect(r.report.legibility.plate).toBeGreaterThanOrEqual(MIN_CONTRAST);
    expect(r.quality.score).toBeGreaterThanOrEqual(85);
    expect(r.quality.grade).toBe("great");
    expect(r.quality.reasons).toEqual([]);
  });

  it("white-box JPEG: the white box goes (with its JPEG noise), no white halo, on the white plate", () => {
    const r = run("white-box");
    expect(r.report.background).toBe("solid");
    expect(r.quality.fixes).toEqual(expect.arrayContaining(["background-removed", "trimmed"]));
    expect(corners(r.image)).toEqual([0, 0, 0, 0]);
    expect(haloShare(r.image, [255, 255, 255])).toBeLessThan(0.05);
    expect(r.style.treatment).toBe("light");
    expect(r.style.plate).toBeUndefined();
    expect(r.quality.score).toBeGreaterThanOrEqual(85);
  });

  it("coloured box: the box is removed and redrawn as a clean plate of the same colour, which is the brand suggestion", () => {
    const r = run("coloured-box");
    expect(r.report.background).toBe("solid");
    expect(r.quality.fixes).toContain("background-removed");
    expect(corners(r.image)).toEqual([0, 0, 0, 0]);
    expect(r.style.plate).toBe("#C62828");
    expect(r.style.treatment).toBe("dark");
    expect(r.quality.plate).toBe("#C62828");
    expect(r.quality.brand).toBe("#C62828");
    expect(r.report.legibility.plate).toBeGreaterThanOrEqual(MIN_CONTRAST);
    expect(haloShare(r.image, [198, 40, 40])).toBeLessThan(0.05);
  });

  it("noisy JPEG on paper: the paper goes despite heavy noise and a vignette; paper becomes the white plate", () => {
    // A JPEG with no EXIF: the noise of a sensor is the camera evidence (review round 3).
    const r = run("noisy-paper", { origin: { format: "jpeg" } });
    expect(r.report.camera).toMatchObject({ photo: true, why: "sensor-noise" });
    expect(r.report.background).toBe("near-solid");
    expect(r.quality.reasons).toContain("noisy-background");
    expect(r.quality.fixes).toContain("background-removed");
    expect(corners(r.image)).toEqual([0, 0, 0, 0]);
    // Only the lettering is left: no specks of paper around it.
    expect(r.image.width).toBeLessThan(fixture("noisy-paper").width * 0.9);
    expect(r.report.coverage).toBeGreaterThan(0.2);
    expect(r.report.coverage).toBeLessThan(0.7);
    expect(r.style.plate).toBeUndefined();
    expect(r.style.treatment).toBe("light");
    // The paper inside the letters (their counters) is painted the plate's white: no beige or speckle left.
    let paper = 0;
    let opaque = 0;
    for (let i = 0; i < r.image.data.length; i += 4) {
      if (r.image.data[i + 3] < 200) continue;
      opaque++;
      const lo = Math.min(r.image.data[i], r.image.data[i + 1], r.image.data[i + 2]);
      if (lo > 170 && lo < 245) paper++;
    }
    expect(paper / opaque).toBeLessThan(0.01);
    // A scanned sheet in a vignette is one surface, no table, no shadow: not evidence of a photographed
    // print, so it is not marked or capped as one (review round 1: the near-solid flag skipped the gates).
    expect(r.quality.reasons).not.toContain("photo");
    expect(r.quality.score).toBeGreaterThanOrEqual(85);
  });

  it("tiny 64 px favicon: scored low, never drawn above twice its pixels", () => {
    const r = run("tiny");
    expect(r.quality.reasons).toContain("tiny");
    expect(r.quality.score).toBeLessThanOrEqual(45);
    expect(r.quality.fixes).toContain("size-capped");
    expect(r.style.pixels!.width).toBeLessThanOrEqual(64);
    const cta = logoBox(r.style.aspect, CTA_LOGO, r.style.pixels);
    expect(cta.width).toBeLessThanOrEqual(r.style.pixels!.width * 2);
    expect(cta.height).toBeLessThanOrEqual(r.style.pixels!.height * 2 + 1);
    // Without the cap the sign-off would have drawn it about 4× its size.
    expect(logoBox(r.style.aspect, CTA_LOGO).width).toBeGreaterThan(cta.width * 1.5);
  });

  it("wide wordmark with huge margins: trimmed to the letters, laid out as a wordmark", () => {
    const r = run("wordmark");
    expect(r.quality.fixes).toEqual(expect.arrayContaining(["trimmed", "downscaled"]));
    expect(r.style.layout).toBe("wide");
    expect(r.style.aspect).toBeGreaterThan(5);
    expect(margins(r.image)).toBeLessThanOrEqual(0.03);
    // Its pixels in the file as chosen (1600 wide), not the downscaled working copy.
    expect(r.report.nativeWidth).toBeGreaterThan(r.image.width);
  });

  it("dark logo on transparency (vanishes on a dark frame): light plate at ≥ 3:1", () => {
    const r = run("dark-on-clear");
    expect(r.style.treatment).toBe("light");
    expect(r.report.legibility.dark).toBeLessThan(MIN_CONTRAST);
    expect(r.report.legibility.plate).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  it("white logo on transparency (vanishes on a light frame): dark plate at ≥ 3:1", () => {
    const r = run("white-on-clear");
    expect(r.style.treatment).toBe("dark");
    expect(r.quality.fixes).toContain("plate");
    expect(r.report.legibility.light).toBeLessThan(MIN_CONTRAST);
    expect(r.report.legibility.plate).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  it("white and navy lettering together: no plate suits both, said so; contrast measured against the chip the videos draw", () => {
    const plain = run("mixed");
    expect(plain.quality.reasons).toContain("low-contrast");
    expect(plain.quality.score).toBeLessThanOrEqual(80);
    // With a brand colour the dark chip is the theme's deepest brand stop (theme.ts), and that is what is measured.
    const branded = run("mixed", { brandColor: "#0E7490" });
    const chip = deepBrand("#0E7490")[0];
    expect(branded.style.plate).toBeUndefined();
    expect(branded.report.legibility.dark).toBe(legibilityOnHex(branded.image, chip));
  });

  it("blurry screenshot: measured as blurry, capped, and kept on the plate it was designed for", () => {
    const r = run("blurry");
    expect(r.report.edgeWidth).toBeGreaterThan(2.6);
    expect(r.quality.reasons).toContain("blurry");
    expect(r.quality.score).toBeLessThanOrEqual(64);
    expect(r.style.treatment).toBe("light");
    expect(corners(r.image)).toEqual([0, 0, 0, 0]);
    // It holds fewer real pixels than it has: drawn smaller, so the blur shows less.
    expect(r.style.pixels!.width).toBeLessThan(r.report.nativeWidth * 0.6);
    expect(r.quality.fixes).toContain("size-capped");
  });

  it("phone photo of a sign: cropped to the sign board, its paint removed, scored as a photo", () => {
    const r = run("photo");
    expect(r.report.background).toBe("photo");
    expect(r.quality.fixes).toEqual(expect.arrayContaining(["cropped-to-sign", "background-removed"]));
    expect(r.quality.reasons).toContain("photo");
    expect(r.quality.score).toBeLessThanOrEqual(60);
    expect(r.style.treatment).toBe("light");
    // The board was 560×250 of 1000×750, the mark on it narrower still.
    expect(r.image.width).toBeLessThan(600);
    expect(r.style.aspect).toBeGreaterThan(2);
  });

  it("busy photo with no sign to find: a tidy badge, scored poor", () => {
    const r = run("photo-busy");
    expect(r.report.background).toBe("photo");
    expect(r.quality.fixes).toContain("badge");
    expect(r.style.treatment).toBe("none");
    expect(r.quality.score).toBeLessThanOrEqual(40);
    expect(r.quality.grade).toBe("poor");
    expect(r.style.aspect).toBeGreaterThanOrEqual(0.5);
    expect(r.style.aspect).toBeLessThanOrEqual(3);
  });

  it("orders the fixtures as a person would", () => {
    const s = (n: LogoFixtureName) => run(n).quality.score;
    expect(s("transparent")).toBeGreaterThan(s("blurry"));
    expect(s("white-box")).toBeGreaterThan(s("tiny"));
    expect(s("photo")).toBeGreaterThan(s("photo-busy"));
    expect(s("transparent")).toBeGreaterThan(s("photo"));
  });
});

describe("normaliseLogo: choices, limits and failures", () => {
  it("keepOriginal: changes nothing, still measures and scores", () => {
    const src = fixture("white-box");
    const r = normaliseLogo(src, { keepOriginal: true });
    expect(r.quality.mode).toBe("original");
    expect([r.image.width, r.image.height]).toEqual([src.width, src.height]);
    expect(r.quality.fixes).not.toContain("background-removed");
    expect(r.style.treatment).toBe("none");
    expect(r.quality.score).toBeGreaterThan(0);
  });

  it("is idempotent: the normalised logo, run again, stays as it is (and keeps a stored plate)", () => {
    const first = run("coloured-box");
    const again = normaliseLogo(first.image, { keepOriginal: true, fixed: { treatment: first.style.treatment, plate: first.style.plate } });
    expect(again.quality.fixes).not.toContain("background-removed");
    expect(again.style.plate).toBe(first.style.plate);
    expect(again.style.treatment).toBe(first.style.treatment);
    expect(Math.abs(again.image.width - first.image.width)).toBeLessThanOrEqual(2);
  });

  it("is deterministic", () => {
    expect(run("photo").quality).toEqual(run("photo").quality);
  });

  it("an empty (fully transparent) image scores 0 with the reason, without throwing", () => {
    const r = normaliseLogo(blank(200, 100));
    expect(r.quality.score).toBe(0);
    expect(r.quality.reasons).toEqual(["empty"]);
  });

  it("degenerate sizes do not throw", () => {
    for (const [w, h] of [[1, 1], [2, 3], [3, 1], [1, 400]]) {
      const img = blank(w, h);
      img.data.fill(200);
      expect(() => normaliseLogo(img)).not.toThrow();
    }
  });

  it("a white logo on white is left alone, not erased", () => {
    const img = blank(120, 60);
    img.data.fill(255);
    const r = normaliseLogo(img);
    expect(r.quality.fixes).not.toContain("background-removed");
    expect(r.report.coverage).toBe(1);
  });

  it("a 4000 px export is processed well within 2 s", () => {
    const big = hugeLogo();
    let ms = Infinity;
    let r!: ReturnType<typeof normaliseLogo>;
    // CPU time, not wall time: the budget is about the work, not a busy test machine's scheduler.
    for (let i = 0; i < 2; i++) {
      const t = process.cpuUsage();
      r = normaliseLogo(big);
      const used = process.cpuUsage(t);
      ms = Math.min(ms, (used.user + used.system) / 1000);
    }
    expect(ms).toBeLessThan(2000);
    expect(Math.max(r.image.width, r.image.height)).toBeLessThanOrEqual(1024);
    expect(r.quality.fixes).toEqual(expect.arrayContaining(["downscaled", "background-removed"]));
    expect(r.quality.score).toBeGreaterThanOrEqual(85);
  }, 60_000);

  it("every result passes the stored schema; a forged or broken one does not", () => {
    for (const name of Object.keys(LOGO_FIXTURES) as LogoFixtureName[]) expect(logoQualitySchema.safeParse(run(name).quality).success).toBe(true);
    const good = run("transparent").quality;
    expect(logoQualitySchema.safeParse({ ...good, score: 101 }).success).toBe(false);
    expect(logoQualitySchema.safeParse({ ...good, plate: "red" }).success).toBe(false);
    expect(logoQualitySchema.safeParse({ ...good, extra: 1 }).success).toBe(false);
    expect(logoQualitySchema.safeParse({ ...good, reasons: ["<script>"] }).success).toBe(false);
  });
});

describe("pieces", () => {
  it("classifyBackground tells a flat logo on a block from a photo", () => {
    expect(classifyBackground(fixture("coloured-box")).kind).toBe("solid");
    expect(classifyBackground(fixture("photo-busy")).kind).toBe("photo");
    expect(classifyBackground(fixture("transparent")).kind).toBe("transparent");
  });

  it("scoreLogo: the caps hold whatever the other parts", () => {
    const base = { nativeWidth: 900, nativeHeight: 300, background: "transparent" as const, legibility: { light: 10, dark: 1, plate: 10 }, edgeWidth: 1.2, coverage: 0.4 };
    expect(scoreLogo(base).score).toBe(100);
    expect(scoreLogo({ ...base, nativeWidth: 100, nativeHeight: 40 }).score).toBeLessThanOrEqual(45);
    expect(scoreLogo({ ...base, background: "photo" }).score).toBeLessThanOrEqual(40);
    expect(scoreLogo({ ...base, background: "photo", croppedToSign: true }).score).toBeLessThanOrEqual(60);
    expect(scoreLogo({ ...base, edgeWidth: 5 }).score).toBeLessThanOrEqual(64);
    expect(scoreLogo({ ...base, legibility: { light: 1.2, dark: 1.2, plate: 1.2 } }).reasons).toContain("low-contrast");
  });

  it("resample keeps transparent pixels' hidden colour out of the edge (premultiplied)", () => {
    const img = blank(4, 1);
    img.data.set([255, 255, 255, 255, 255, 255, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0]);
    const out = resample(img, 2, 1);
    // The visible half stays white, not grey.
    expect(out.data[0]).toBeGreaterThan(250);
  });

  it("the plates are the ones the videos draw", () => {
    expect(LIGHT_PLATE).toBe("#FFFFFF");
    expect(DARK_PLATE).toMatch(/^#[0-9A-F]{6}$/);
    expect(logoBox(1, VIDEO_CORNER_LOGO, { width: 1000, height: 1000 })).toEqual(logoBox(1, VIDEO_CORNER_LOGO));
  });
});

/** Opaque pixels at least this light in every channel. */
const whiteOpaque = (img: Rgba) => {
  let n = 0;
  for (let i = 0; i < img.data.length; i += 4) if (img.data[i + 3] >= 200 && Math.min(img.data[i], img.data[i + 1], img.data[i + 2]) >= 235) n++;
  return n;
};
/** Pixels of the input inside a box that are white. */
const whiteIn = (img: Rgba, x0: number, y0: number, x1: number, y1: number) => {
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * img.width + x) * 4; if (Math.min(img.data[i], img.data[i + 1], img.data[i + 2]) >= 235) n++; }
  return n;
};
/** White pixels of the input inside a circle. */
const whiteInCircle = (img: Rgba, cx: number, cy: number, r: number) => {
  let n = 0;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) { if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue; const i = (y * img.width + x) * 4; if (Math.min(img.data[i], img.data[i + 1], img.data[i + 2]) >= 235) n++; }
  return n;
};
/** Opaque pixels near a colour. */
const near = (img: Rgba, c: number[], tol = 40) => {
  let n = 0;
  for (let i = 0; i < img.data.length; i += 4) if (img.data[i + 3] >= 128 && Math.hypot(img.data[i] - c[0], img.data[i + 1] - c[1], img.data[i + 2] - c[2]) < tol) n++;
  return n;
};

describe("white parts of the mark are never cut out, and nothing is moved off the background it was designed on (review H1)", () => {
  for (const name of ["tooth-orange", "tooth-cyan", "tooth-blue"] as const) {
    it(`${name}: the white tooth inside the circle stays, opaque and white, on the white plate`, () => {
      const src = fixture(name);
      const r = run(name);
      expect(r.quality.fixes).toContain("background-removed");
      expect(r.style.treatment).toBe("light");
      expect(r.style.plate).toBeUndefined();
      // The tooth inside the circle (centre 110,110, radius 90 in the input) is still there.
      expect(whiteOpaque(r.image)).toBeGreaterThanOrEqual(0.9 * whiteInCircle(src, 110, 110, 88));
      expect(corners(r.image)).toEqual([0, 0, 0, 0]);
      // Even with a brand colour that would make a dark chip tempting.
      const branded = run(name, { brandColor: "#0F172A" });
      expect(branded.style.treatment).toBe("light");
      expect(whiteOpaque(branded.image)).toBeGreaterThanOrEqual(0.9 * whiteInCircle(src, 110, 110, 88));
    });
  }

  it("thin-line logo: hairline strokes survive the background removal", () => {
    const src = fixture("thin-line");
    const r = run("thin-line");
    expect(r.quality.fixes).toContain("background-removed");
    expect(near(r.image, [16, 42, 92], 60)).toBeGreaterThanOrEqual(0.85 * near(src, [16, 42, 92], 60));
    expect(r.style.treatment).toBe("light");
  });

  it("intentional white elements (a white cross in a navy shield, white letters on a navy band) stay", () => {
    const src = fixture("white-elements");
    const r = run("white-elements");
    expect(r.style.treatment).toBe("light");
    expect(whiteOpaque(r.image)).toBeGreaterThanOrEqual(0.9 * (whiteIn(src, 60, 45, 150, 155) + whiteIn(src, 210, 75, 490, 145)));
  });

  it("gradient emblem: the background goes, both ends of the gradient stay", () => {
    const r = run("gradient");
    expect(r.quality.fixes).toContain("background-removed");
    expect(near(r.image, [20, 170, 160], 45)).toBeGreaterThan(200);
    expect(near(r.image, [30, 80, 220], 45)).toBeGreaterThan(200);
    expect(corners(r.image)).toEqual([0, 0, 0, 0]);
  });

  it("drop shadow: kept as part of the mark (grey, not a white halo), on the white plate", () => {
    const r = run("drop-shadow");
    expect(r.quality.fixes).toContain("background-removed");
    expect(r.style.treatment).toBe("light");
    expect(near(r.image, [120, 120, 120], 50)).toBeGreaterThan(100);
    expect(haloShare(r.image, [255, 255, 255])).toBeLessThan(0.05);
  });

  it("light-grey tagline: kept (not taken for paper), low contrast said", () => {
    const src = fixture("light-grey-text");
    const r = run("light-grey-text");
    expect(near(r.image, [189, 189, 189], 30)).toBeGreaterThanOrEqual(0.8 * near(src, [189, 189, 189], 30));
    expect(r.style.treatment).toBe("light");
  });

  it("a wide banner past 40:1 is clamped to what the composition accepts", () => {
    const img = blank(2000, 40);
    for (let y = 18; y < 22; y++) for (let x = 0; x < 2000; x++) img.data.set([16, 42, 92, 255], (y * 2000 + x) * 4);
    expect(normaliseLogo(img).style.aspect).toBeLessThanOrEqual(40);
  });
});

// MARK: - A logo printed on paper and photographed (KM-100, the paid test week's bad-logo.jpg)

/** A phone's JPEG: what logoOrigin reads off a camera photo's EXIF (review round 3: only this, or the noise of a sensor, makes a photo). */
const PHONE: LogoOrigin = { format: "jpeg", camera: "exif" };
/** The prints are photographs and come with a phone's EXIF; the designed fixtures are files with no camera evidence. */
const originOf = (name: PrintFixtureName): LogoOrigin | undefined => (/^paper-|^wall-sign$/.test(name) ? PHONE : undefined);
const printCache = new Map<PrintFixtureName, { src: Rgba; out: ReturnType<typeof normaliseLogo> }>();
const print = (name: PrintFixtureName) => {
  if (!printCache.has(name)) {
    const src = PRINT_FIXTURES[name]();
    printCache.set(name, { src, out: normaliseLogo(src, { origin: originOf(name) }) });
  }
  return printCache.get(name)!;
};
const hexRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hueOf = (r: number, g: number, b: number) => {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  if (mx - mn < 50) return -1; // grey: no hue worth the name
  const h = mx === r ? (g - b) / (mx - mn) : mx === g ? 2 + (b - r) / (mx - mn) : 4 + (r - g) / (mx - mn);
  return (h * 60 + 360) % 360;
};
/** The median colour of the fully opaque pixels that pass `keep`. */
function medianColour(img: Rgba, keep: (r: number, g: number, b: number) => boolean): { rgb: number[]; n: number } {
  const ch: number[][] = [[], [], []];
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] < 255 || !keep(img.data[i], img.data[i + 1], img.data[i + 2])) continue;
    for (let c = 0; c < 3; c++) ch[c].push(img.data[i + c]);
  }
  return { rgb: ch.map((a) => a.sort((p, q) => p - q)[a.length >> 1]), n: ch[0].length };
}
const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * What each print must come out as: the size the printed mark takes in the
 * photo (from the fixture's geometry: the emblem, wordmark and tagline span
 * 422 × 112 paper units, the wordmark alone 286 × 86, times the print's
 * scale; a turned sheet's mark takes a larger box), and the ink the brand
 * colour must come from (none for dark text alone).
 */
const PRINTS: Record<"paper-shadow" | "paper-tilted" | "paper-low-light" | "paper-on-desk" | "paper-on-dark-desk", { w: [number, number]; h: [number, number]; brand?: number[] }> = {
  "paper-shadow": { w: [495, 525], h: [130, 145], brand: PRINT_INKS.greenTeal },
  "paper-tilted": { w: [325, 350], h: [96, 155] },
  "paper-low-light": { w: [435, 465], h: [115, 165], brand: PRINT_INKS.teal },
  // Lying on a desk, the desk on all four sides (review round 1): before, the desk went as a
  // near-solid border and the paper stayed, drawn on a desk-brown plate with desk brown as the brand.
  "paper-on-desk": { w: [410, 440], h: [115, 140], brand: PRINT_INKS.greenTeal },
  "paper-on-dark-desk": { w: [410, 440], h: [110, 140], brand: PRINT_INKS.teal },
};

describe("a logo printed on paper and photographed: cleaned, and measured honestly (KM-100)", () => {
  for (const [name, want] of Object.entries(PRINTS) as [keyof typeof PRINTS, (typeof PRINTS)[keyof typeof PRINTS]][]) {
    it(`${name}: paper, light and table go; the mark stays whole, without a halo; scored as a photo, never great`, () => {
      const { src, out } = print(name);
      expect(out.quality.fixes).toContain("background-removed");
      expect(corners(out.image)).toEqual([0, 0, 0, 0]);
      // Cropped to the mark: the whole printed mark, and no table or paper edge beside it.
      const v = visibleRect(out.image)!;
      expect(v.w).toBeGreaterThanOrEqual(want.w[0]);
      expect(v.w).toBeLessThanOrEqual(want.w[1]);
      expect(v.h).toBeGreaterThanOrEqual(want.h[0]);
      expect(v.h).toBeLessThanOrEqual(want.h[1]);
      expect(out.image.width).toBeLessThan(src.width * 0.7);
      // No halo: the soft edge is ink fading out, not paper.
      let soft = 0;
      let pale = 0;
      let opaque = 0;
      let paper = 0;
      for (let i = 0; i < out.image.data.length; i += 4) {
        const a = out.image.data[i + 3];
        const lo = Math.min(out.image.data[i], out.image.data[i + 1], out.image.data[i + 2]);
        if (a > 0 && a < 255) {
          soft++;
          if (lo > 170) pale++;
        } else if (a === 255) {
          opaque++;
          if (lo > 170 && lo < 245) paper++;
        }
      }
      expect(pale / soft).toBeLessThan(0.02);
      // No paper left on the mark (its counters are the plate's white).
      expect(paper / opaque).toBeLessThan(0.015);
      // Honest: a photo of a print, at most "good", on the white plate.
      expect(out.quality.reasons).toContain("photo");
      expect(out.quality.score).toBeLessThanOrEqual(70);
      expect(out.quality.grade).not.toBe("great");
      expect(out.style.treatment).toBe("light");
      expect(out.style.plate).toBeUndefined();
      expect(logoQualitySchema.safeParse(out.quality).success).toBe(true);
      // The brand colour is the printed accent's; dark text alone gives none.
      if (want.brand) {
        expect(out.quality.brand).toBeDefined();
        expect(dist(hexRgb(out.quality.brand!), want.brand)).toBeLessThan(45);
      } else expect(out.quality.brand).toBeUndefined();
    }, 30_000);
  }

  it("hard diagonal shadow: the emblem in the shadow is relit to the same colour as the part in the light", () => {
    const { out } = print("paper-shadow");
    // The emblem is the only coloured ink; its brightness spread is the shadow's trace.
    const max: number[] = [];
    for (let i = 0; i < out.image.data.length; i += 4) {
      const [r, g, b, a] = [out.image.data[i], out.image.data[i + 1], out.image.data[i + 2], out.image.data[i + 3]];
      const h = hueOf(r, g, b);
      if (a === 255 && h > 140 && h < 200) max.push(Math.max(r, g, b));
    }
    max.sort((p, q) => p - q);
    expect(max.length).toBeGreaterThan(2000);
    // In the photo the shadowed part is at 60% of the light; relit, the two ends are within 15%.
    expect(max[Math.floor(max.length * 0.1)] / max[Math.floor(max.length * 0.9)]).toBeGreaterThan(0.85);
    // The dark text is its own near-black on both sides.
    const ink = medianColour(out.image, (r, g, b) => Math.max(r, g, b) < 90);
    expect(dist(ink.rgb, PRINT_INKS.ink)).toBeLessThan(25);
  }, 30_000);

  it("low light and heavy noise: the inks come back near their printed colours", () => {
    const { out } = print("paper-low-light");
    const teal = medianColour(out.image, (r, g, b) => {
      const h = hueOf(r, g, b);
      return h > 180 && h < 205;
    });
    const navy = medianColour(out.image, (r, g, b) => {
      const h = hueOf(r, g, b);
      return h > 210 && h < 235;
    });
    expect(teal.n).toBeGreaterThan(1000);
    expect(navy.n).toBeGreaterThan(1000);
    // Photographed at 62% exposure: teal was about [9, 72, 89] and navy [10, 26, 57].
    expect(dist(teal.rgb, PRINT_INKS.teal)).toBeLessThan(40);
    expect(dist(navy.rgb, PRINT_INKS.navy)).toBeLessThan(30);
  }, 30_000);

  it("designed backgrounds are not taken for paper: left exactly as drawn and scored as the designs they are", () => {
    // Review round 1: grain is not evidence (a dithered PNG or a JPEG has it), so one surface with no
    // shadow and no table is refused whatever its grain; designed-dither-grey and designed-glow-grain
    // were cleaned as "photo" (70) before, and every designed card was capped at 64 "fair".
    const why: Record<string, RegExp> = {
      "designed-gradient": /one surface/,
      "designed-illustration": /neither the paper in less light nor a neutral surface/,
      "designed-glow": /one surface/,
      "designed-glow-grain": /one surface/,
      "designed-dither-grey": /one surface/,
      "designed-band": /neither the paper in less light nor a neutral surface/,
    };
    for (const name of Object.keys(why) as PrintFixtureName[]) {
      const { src, out } = print(name);
      const trace: { reason?: string } = {};
      expect(cleanPaperPhoto(src, trace), name).toBeNull();
      expect(trace.reason, name).toMatch(why[name]);
      // Untouched, pixel for pixel.
      expect(out.quality.fixes, name).toEqual([]);
      expect(out.image.width).toBe(src.width);
      expect(out.image.height).toBe(src.height);
      expect(Buffer.compare(Buffer.from(out.image.data), Buffer.from(src.data)), name).toBe(0);
      expect(out.style.treatment, name).toBe("none");
      expect(out.quality.background, name).toBe("complex");
      // A designed card reads well and is not a photo: not capped, not told to re-upload.
      expect(out.quality.reasons, name).not.toContain("photo");
      expect(out.quality.score, name).toBeGreaterThanOrEqual(85);
      expect(out.quality.grade, name).toBe("great");
      expect(normaliseLogo(src, { keepOriginal: true }).quality.score, name).toBeGreaterThanOrEqual(85);
      // A navy mark on a light design reads well: measured, and high.
      expect(out.quality.legibility, name).toBeGreaterThan(7);
      expect(out.quality.legibility, name).toBeLessThan(21);
    }
  }, 90_000);

  it("a designed card with a flat or vignetted border keeps the base path: never 'photo', never a paper plate", () => {
    for (const name of ["designed-vignette", "designed-split"] as const) {
      const { src, out } = print(name);
      expect(cleanPaperPhoto(src), name).toBeNull();
      expect(out.quality.reasons, name).not.toContain("photo");
      expect(out.quality.score, name).toBeGreaterThanOrEqual(85);
      expect(out.style.plate, name).toBeUndefined();
    }
  }, 30_000);

  it("a designed card on a page of one colour is a design, not a sheet on a desk: the card stays, never 'photo' (review round 2)", () => {
    // Before: the flat page was taken for a desk and the grained card for paper, cut away and scored
    // 70 "photo" (a2, a4, e1 of the review: on main 98, or 79 with the card kept).
    const opaqueGrey = (img: Rgba) => {
      let n = 0;
      for (let i = 0; i < img.data.length; i += 4) {
        const [r, g, b, a] = [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
        if (a === 255 && Math.min(r, g, b) >= 200 && Math.max(r, g, b) <= 246 && Math.max(r, g, b) - Math.min(r, g, b) <= 6) n++;
      }
      return n / (img.width * img.height);
    };
    const pages: Record<string, string | undefined> = {
      // A page of one exact colour (no grain at all), square or turned card.
      "designed-card-on-charcoal": "#202020",
      "designed-card-on-black": "#000000",
      "designed-card-turned-on-black": "#000000",
      // A page with grain of its own, the card square to the frame.
      "designed-card-grainy-page": "#2A2A2A",
      "designed-card-on-white": undefined,
    };
    for (const [name, plate] of Object.entries(pages) as [PrintFixtureName, string | undefined][]) {
      const { out } = print(name);
      expect(out.quality.reasons, name).not.toContain("photo");
      expect(out.quality.background, name).toBe("solid");
      // The card is kept, its grey gradient and all.
      expect(opaqueGrey(out.image), name).toBeGreaterThan(0.5);
      if (plate) {
        expect(out.style.plate, name).toBe(plate);
        expect(out.quality.score, name).toBeGreaterThanOrEqual(85);
      } else expect(out.quality.score, name).toBeGreaterThanOrEqual(75);
      expect(normaliseLogo(print(name).src, { keepOriginal: true }).quality.reasons, name).not.toContain("photo");
    }
  }, 90_000);

  it("a designed neutral two-tone, band, panel or footer is not a print's second surface: untouched, in both modes (review round 2)", () => {
    // Before: the darker band was taken for the paper in a shadow, the grain of a JPEG for a camera's,
    // and the card was stripped (paper left in the counters) and scored 70 "photo"; its original 64.
    const why: Record<string, RegExp> = {
      "designed-two-tone": /crisp edge deep into the image/,
      "designed-diagonal-band": /crisp edge deep into the image/,
      "designed-warm-cool-panel": /crisp edge deep into the image/,
      "designed-grey-footer": /crisp straight edge square to the image/,
    };
    for (const name of Object.keys(why) as PrintFixtureName[]) {
      const { src, out } = print(name);
      const trace: PaperTrace = {};
      expect(cleanPaperPhoto(src, trace), name).toBeNull();
      expect(trace.reason, name).toMatch(why[name]);
      expect(trace.photoLike, name).toBeFalsy();
      for (const r of [out, normaliseLogo(src, { keepOriginal: true })]) {
        expect(r.quality.fixes, name).toEqual([]);
        expect(Buffer.compare(Buffer.from(r.image.data), Buffer.from(src.data)), name).toBe(0);
        expect(r.quality.reasons, name).not.toContain("photo");
        expect(r.quality.score, name).toBeGreaterThanOrEqual(85);
        expect(r.quality.grade, name).toBe("great");
      }
    }
    // A print's shadow has a penumbra and a table shows at the margin along a slanted edge: still cleaned.
    for (const name of ["paper-shadow", "paper-tilted", "paper-low-light"] as const) expect(cleanPaperPhoto(print(name).src), name).not.toBeNull();
  }, 90_000);

  it("a sheet filling the frame in a vignette cannot be told from a designed vignette: refused, handled as on main", () => {
    const { src, out } = print("paper-vignette");
    const trace: { reason?: string } = {};
    expect(cleanPaperPhoto(src, trace)).toBeNull();
    expect(trace.reason).toMatch(/one surface/);
    expect(out.quality.reasons).not.toContain("photo");
    expect(out.quality.fixes).toContain("background-removed");
  }, 30_000);

  it("a photographed sign board is lighter than the wall around it: not cleaned as a print (no seam through the board)", () => {
    const { src, out } = print("wall-sign");
    const trace: { reason?: string } = {};
    expect(cleanPaperPhoto(src, trace)).toBeNull();
    expect(trace.reason).toMatch(/lighter than the paper around it/);
    expect(out.quality.fixes).not.toContain("background-removed");
    // The real print with a hard shadow is still cleaned.
    expect(cleanPaperPhoto(print("paper-shadow").src)).not.toBeNull();
  }, 30_000);

  it("a print on a desk keeps the small separator dot of its tagline (CLINIC · POD)", () => {
    const sizes = componentSizes(print("paper-on-desk").out.image);
    // The dot (about 9 px) and nothing else that small: no specks of paper or desk.
    expect(sizes.filter((n) => n < 60)).toHaveLength(1);
    expect(sizes[0]).toBeGreaterThanOrEqual(5);
  }, 30_000);

  it("a print on a desk keeps its full stop and its ® too: small marks are not taken for specks (review round 3)", () => {
    const { out } = print("paper-on-desk-marks");
    expect(out.quality.fixes).toContain("background-removed");
    const sizes = componentSizes(out.image);
    // The separator dot and the full stop (about 9 and 12 px), nothing else that small.
    expect(sizes.filter((n) => n < 60)).toHaveLength(2);
    expect(sizes[0]).toBeGreaterThanOrEqual(5);
    // The ® (its ring and bar, about 140 px) is there too, after the wordmark.
    expect(sizes.filter((n) => n >= 80 && n <= 220).length).toBeGreaterThanOrEqual(1);
    expect(visibleRect(out.image)!.w).toBeGreaterThan(visibleRect(print("paper-on-desk").out.image)!.w + 10);
  }, 30_000);

  it("designed files without camera evidence are drawn as designed: an uneven background is the artwork, not light to undo (review round 3)", () => {
    // Before: a corner accent, a radial glow or a vignette was fitted as uneven light and cut away
    // (d12, d13, d37 and the corner accent of the review), whatever the file. Undoing light is a camera
    // photo's correction: with no EXIF and no sensor noise, the file is kept pixel for pixel.
    const designs: PrintFixtureName[] = ["designed-corner-accent", "designed-corner-accent-flat", "designed-vignette", "designed-split"];
    const origins: (LogoOrigin | undefined)[] = [undefined, { format: "png" }, { format: "jpeg" }, { format: "webp" }];
    for (const name of designs) {
      // The pixels alone cannot tell a corner accent from a sheet's shadow (cleanPaperPhoto takes one for
      // the other); the file's evidence decides, before that pass runs.
      const src = PRINT_FIXTURES[name]();
      // The grained corner accent's raw pixels carry synthetic grain a JPEG encoder would smooth: as a
      // real JPEG it is measured in the pipeline test (logo-pipeline.test.ts), here as a lossless file.
      for (const origin of name === "designed-corner-accent" ? origins.slice(0, 2) : origins) {
        const tag = `${name} ${origin?.format ?? "no origin"}`;
        const r = normaliseLogo(src, { origin });
        expect(r.report.camera?.photo, tag).toBe(false);
        expect(r.quality.fixes, tag).toEqual([]);
        expect(Buffer.compare(Buffer.from(r.image.data), Buffer.from(src.data)), tag).toBe(0);
        expect(r.quality.reasons, tag).not.toContain("photo");
        expect(r.quality.score, tag).toBeGreaterThanOrEqual(85);
      }
    }
    // The same evidence rule keeps the flat-colour removal of a plain export (a logo on white) as it was.
    for (const name of ["white-box", "coloured-box", "tooth-blue"] as const) {
      for (const origin of [undefined, { format: "png" as const }]) expect(run(name, { origin }).quality.fixes, name).toContain("background-removed");
    }
    // A sheet of paper in a vignette, photographed: with the phone's EXIF the light is undone as before.
    expect(print("paper-vignette").out.quality.fixes).toContain("background-removed");
  }, 90_000);

  it("a designed card is refused cheaply, before the full pass; a print stays within its budget (CPU time)", () => {
    const cpu = (f: () => unknown) => {
      let ms = Infinity;
      for (let i = 0; i < 2; i++) {
        const t = process.cpuUsage();
        f();
        const used = process.cpuUsage(t);
        ms = Math.min(ms, (used.user + used.system) / 1000);
      }
      return ms;
    };
    const design = print("designed-dither-grey").src;
    const paper = print("paper-shadow").src;
    // CPU, best of two, measured 2026-12-03: the refusal 82 ms (386 ms before the review), a cleaned
    // print 500-860 ms (about the same as before): a designed card no longer pays for the full pass.
    expect(cpu(() => cleanPaperPhoto(design))).toBeLessThan(200);
    expect(cpu(() => cleanPaperPhoto(paper))).toBeLessThan(1500);
  }, 60_000);

  it("no logo in the fixture set is taken for a photographed print", () => {
    for (const name of LOGO_FIXTURE_NAMES) {
      const trace: { reason?: string } = {};
      expect(cleanPaperPhoto(fixture(name), trace), `${name}: ${trace.reason}`).toBeNull();
    }
  }, 60_000);

  it("scoreLogo: a photographed print is capped at 70, an untreated photo-like background at 64, a designed one not at all", () => {
    const base = { nativeWidth: 900, nativeHeight: 300, legibility: { light: 10, dark: 1, plate: 10 }, edgeWidth: 1.2, coverage: 0.4 };
    const printed = scoreLogo({ ...base, background: "photo", photographed: true });
    expect(printed.score).toBe(70);
    expect(printed.reasons).toContain("photo");
    const vignette = scoreLogo({ ...base, background: "near-solid", photographed: true });
    expect(vignette.score).toBe(70);
    expect(vignette.reasons).toContain("photo");
    const busy = scoreLogo({ ...base, background: "complex", photoLike: true });
    expect(busy.score).toBe(64);
    expect(busy.reasons).toContain("busy-background");
    const designedCard = scoreLogo({ ...base, background: "complex" });
    expect(designedCard.score).toBeGreaterThan(85);
    expect(designedCard.reasons).toContain("busy-background");
    // A photo that is neither a print nor a sign stays a badge, at 40.
    expect(scoreLogo({ ...base, background: "photo" }).score).toBeLessThanOrEqual(40);
  });

  it("a logo drawn on its own background has its contrast measured, not assumed to be 21", () => {
    // An orange tooth on its white card is 2.4:1 whether or not the card is kept.
    const kept = run("tooth-orange", { keepOriginal: true });
    expect(kept.style.treatment).toBe("none");
    expect(kept.quality.legibility).toBeLessThan(3);
    expect(kept.quality.reasons).toContain("low-contrast");
    // Navy on white reads well; a flat grey square has no mark at all.
    const card = blank(200, 100);
    for (let p = 0; p < 200 * 100; p++) {
      const inside = p % 200 > 60 && p % 200 < 140 && p / 200 > 30 && p / 200 < 70;
      card.data.set(inside ? [16, 42, 92, 255] : [255, 255, 255, 255], p * 4);
    }
    expect(ownLegibility(card)).toBeGreaterThan(10);
    // Review round 1: a glow is not the mark's edge, and a 2 px stroke is not averaged into the paper.
    expect(ownLegibility(print("designed-glow-mark").src)).toBeGreaterThanOrEqual(4.5);
    expect(normaliseLogo(print("designed-glow-mark").src, { keepOriginal: true }).quality.reasons).not.toContain("low-contrast");
    expect(ownLegibility(print("designed-thin-bars").src)).toBeGreaterThan(15);
    // A crisp mark with a designed soft drop shadow, kept as it is: the shadow is not the mark's edge,
    // so it stays "great" and no "blurry" or contrast hint is shown (was 80 with both).
    const shadow = normaliseLogo(fixture("drop-shadow"), { keepOriginal: true }).quality;
    expect(shadow.reasons).not.toContain("low-contrast");
    expect(shadow.grade).toBe("great");
    const grey = blank(200, 100);
    grey.data.fill(160);
    expect(ownLegibility(grey)).toBe(1);
  });
});
