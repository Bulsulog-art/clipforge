import { describe, expect, it } from "vitest";
import { LOGO_FIXTURES, hugeLogo, type LogoFixtureName } from "../dental/logo-fixtures.js";
import {
  DARK_PLATE,
  LIGHT_PLATE,
  MIN_CONTRAST,
  blank,
  classifyBackground,
  logoQualitySchema,
  normaliseLogo,
  resample,
  scoreLogo,
  visibleRect,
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
    const r = run("noisy-paper");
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
