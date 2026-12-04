// GENERATED from worker/src/remotion/logo-normalise-v1.ts by scripts/sync-remotion.mjs — do not edit here.
// Edit the worker file and re-run the script; web/src/remotion/sync.test.ts checks they match.
// FROZEN: worker/src/remotion/logo-normalise.ts as on main 9abc383 (2026-12-04), byte for byte below this
// header. normaliseLogo (logo-normalise.ts) sends every logo without camera evidence, and every camera
// photo that is not a photographed print, through this file, so their result is main's exactly (review
// round 4, KM-100). Do not edit: src/dental/logo-main-invariant.test.ts checks its hash and its results.

import { z } from "zod";
import { deepBrand, luminance as hexLuminance } from "./theme";
import { LOGO_MAX_UPSCALE, type LogoLayout, type LogoStyle, type LogoTreatment } from "./logo-style";

/**
 * Whatever logo a clinic uploads — a phone photo of its sign, a blurry
 * screenshot, a JPEG in a white or coloured box, a 64 px favicon, a pale mark
 * on transparency, a wide wordmark, a square icon — made into something that
 * looks clean in every video, and measured.
 *
 *   analyse    size, transparency, background (transparent / solid /
 *              near-solid / complex / photo), colours, shape, edge sharpness,
 *              legibility against light and dark plates
 *   fix        trim empty margins; remove a solid or near-solid background
 *              of any colour (JPEG noise and edge halos included: the edge is
 *              un-blended from the background, not cut); a photo of a sign is
 *              cropped to the sign board when that is certain, otherwise it
 *              becomes a tidy badge; the plate it sits on is chosen so the
 *              mark's outline reads at WCAG 3:1 where any plate can give that
 *   score      0–100 with the reasons (resolution, background, contrast,
 *              sharpness), stored with the clinic and logged for ops
 *
 * Pure functions over RGBA: the same code runs in the browser (the logo step
 * shows the before and after the moment a file is chosen,
 * web/src/lib/dentvid/logo-prepare.ts) and in the worker (every render uses
 * the normalised logo, dental/logo.ts), mirrored into web/src/remotion by
 * scripts/sync-remotion.mjs. No dependencies, no network, no paid API.
 *
 * Approaches borrowed (ideas, not code): sharp's trim() (threshold against
 * the top-left colour, here against the border's dominant colour with a
 * tolerance learned from its noise), flood-fill background removal as in
 * image editors' magic wand, colour decontamination of the edge as in alpha
 * matting (the observed colour is a mix of the foreground and the known
 * background), median-cut / k-means palettes as in color-thief and
 * node-vibrant, and WCAG 2.x relative luminance for every contrast.
 */

export type Rgba = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };

/** Pipeline version: a stored score from an older version is recomputed. */
export const LOGO_PIPELINE_VERSION = 1;
/** The longest side the pipeline keeps: the sign-off draws a logo at most 600 px wide at 1080. */
export const NORMALISED_SIDE = 1024;
/** A logo is never drawn larger than this many times its own pixels (no visible pixelation). */
export const MAX_UPSCALE = LOGO_MAX_UPSCALE;
/** Legibility the plate must give the mark's outline (WCAG 2.x, graphical objects). */
export const MIN_CONTRAST = 3;

export type BackgroundKind = "transparent" | "solid" | "near-solid" | "complex" | "photo";

export const LOGO_REASONS = ["tiny", "low-resolution", "blurry", "photo", "noisy-background", "busy-background", "low-contrast", "empty"] as const;
export type LogoReason = (typeof LOGO_REASONS)[number];
export const LOGO_FIXES = ["trimmed", "background-removed", "cropped-to-sign", "badge", "plate", "downscaled", "size-capped"] as const;
export type LogoFix = (typeof LOGO_FIXES)[number];
export type LogoGrade = "great" | "good" | "fair" | "poor";

const hex6 = z.string().regex(/^#[0-9A-F]{6}$/);

/**
 * What is stored with the clinic (dentvid_clinics.logo_quality, migration
 * 0032) and logged for ops. Bounded and strict: the browser computes it and
 * the server stores it only after this schema accepts it.
 */
export const logoQualitySchema = z
  .object({
    v: z.number().int().min(1).max(99),
    score: z.number().int().min(0).max(100),
    grade: z.enum(["great", "good", "fair", "poor"]),
    reasons: z.array(z.enum(LOGO_REASONS)).max(LOGO_REASONS.length),
    fixes: z.array(z.enum(LOGO_FIXES)).max(LOGO_FIXES.length),
    /** cleaned: the videos use the normalised logo. original: the clinic chose its file as it is. */
    mode: z.enum(["cleaned", "original"]),
    background: z.enum(["transparent", "solid", "near-solid", "complex", "photo"]),
    /** The file as chosen, in pixels. */
    source: z.object({ width: z.number().int().min(1).max(100_000), height: z.number().int().min(1).max(100_000) }),
    /** The 25th-percentile contrast of the mark's outline against its plate (WCAG ratio). */
    legibility: z.number().min(1).max(21),
    /** Median edge width in px at about the size the videos draw it (1 = crisp; 4+ = blurry). */
    edgeWidth: z.number().min(0).max(50),
    layout: z.enum(["wide", "landscape", "square", "tall"]),
    /** How it is drawn: light chip, dark chip, or its own background (the full plate decision with `plate`). */
    treatment: z.enum(["light", "dark", "none"]).optional(),
    /** The plate colour, when the logo's own background colour became its plate (white is treatment "light" without one). */
    plate: hex6.optional(),
    /** A brand colour suggestion from the logo (for a clinic that has not set one). */
    brand: hex6.optional(),
    /** Which logo_path this describes (a new logo makes it stale). */
    path: z.string().max(200).optional(),
    by: z.enum(["web", "worker"]),
    at: z.string().max(40).optional(),
  })
  .strict();
export type LogoQuality = z.infer<typeof logoQualitySchema>;

/**
 * A stored quality as read back: the same shape, but tolerant of what a newer
 * pipeline may have written (reasons and fixes it does not know are dropped,
 * extra keys ignored), so a deploy order never turns a clinic's stored choice
 * into "unreadable".
 */
export const storedLogoQualitySchema = logoQualitySchema
  .extend({
    reasons: z.array(z.string()).max(40).transform((a) => a.filter((x): x is LogoReason => (LOGO_REASONS as readonly string[]).includes(x))),
    fixes: z.array(z.string()).max(40).transform((a) => a.filter((x): x is LogoFix => (LOGO_FIXES as readonly string[]).includes(x))),
    background: z.string().max(40),
    layout: z.string().max(40),
  })
  .passthrough();

export type LogoReport = {
  sourceWidth: number;
  sourceHeight: number;
  /** The working image (after any downscale). */
  width: number;
  height: number;
  hasAlpha: boolean;
  background: BackgroundKind;
  /** The background colour removed or measured (hex), when there is one. */
  backgroundColor?: string;
  /** Noise of the border around its colour (RMS RGB distance). */
  backgroundNoise: number;
  /** Share of the image's pixels covered by its 12 most common coarse colours (1 = flat artwork, low = photo). */
  flatness: number;
  /** Dominant colours of the mark, largest first. */
  palette: { hex: string; share: number }[];
  /** width / height of the visible logo. */
  aspect: number;
  layout: LogoLayout;
  /** The visible logo's own pixels (after trimming), in the normalised image. */
  contentWidth: number;
  contentHeight: number;
  /** The same in the file as chosen (before any downscale). */
  nativeWidth: number;
  nativeHeight: number;
  edgeWidth: number;
  /** Outline contrast against white, a near-black plate, the brand colour and the chosen plate. */
  legibility: { light: number; dark: number; brand?: number; plate: number };
  treatment: LogoTreatment;
  plate?: string;
  brand?: string;
  accent?: string;
  /** Visible share of the output (0..1). */
  coverage: number;
};

export type NormaliseOptions = {
  /** The file's own size, when the pixels given were already scaled down. */
  sourceWidth?: number;
  sourceHeight?: number;
  /** The clinic's brand colour (#RRGGBB), for the contrast report and the dark plate. */
  brandColor?: string;
  /** The clinic chose its file as it is: measure and score, change nothing. */
  keepOriginal?: boolean;
  /**
   * The plate decided when the logo was cleaned (the browser's pass, stored
   * with it): this pass only measures, and draws it exactly that way, so the
   * logo step, the live preview and the render agree.
   */
  fixed?: { treatment: LogoTreatment; plate?: string };
  by?: "web" | "worker";
};

export type NormalisedLogo = {
  /** The pixels to store and draw: trimmed, background removed, at most NORMALISED_SIDE. */
  image: Rgba;
  style: LogoStyle;
  quality: LogoQuality;
  report: LogoReport;
};

// MARK: - Colour helpers

const LIN = Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const lum = (r: number, g: number, b: number) => 0.2126 * LIN[r] + 0.7152 * LIN[g] + 0.0722 * LIN[b];
const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const hex2 = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0");
export const rgbHex = (r: number, g: number, b: number) => `#${hex2(r)}${hex2(g)}${hex2(b)}`.toUpperCase();
const parseHex = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
const isHex = (h: string | undefined): h is string => !!h && /^#[0-9A-Fa-f]{6}$/.test(h);
const d2 = (a: ArrayLike<number>, b: ArrayLike<number>) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

function hsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : Math.min(1, d / (1 - Math.abs(2 * l - 1)));
  let h = 0;
  if (d) h = (max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4) * 60;
  return { h: (h + 360) % 360, s, l };
}

/** A near-black plate: deep enough for a white or pale mark, neutral enough for any brand. */
export const DARK_PLATE = "#0F172A";
export const LIGHT_PLATE = "#FFFFFF";

// MARK: - Images

export function blank(width: number, height: number): Rgba {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

export function cropRgba(img: Rgba, r: { x: number; y: number; w: number; h: number }): Rgba {
  const out = blank(r.w, r.h);
  for (let y = 0; y < r.h; y++) {
    const from = ((r.y + y) * img.width + r.x) * 4;
    out.data.set(img.data.subarray(from, from + r.w * 4), y * r.w * 4);
  }
  return out;
}

/**
 * Resamples RGBA (premultiplied, so transparent pixels' hidden colour never
 * bleeds into an edge): an area-like triangle filter going down, Catmull-Rom
 * going up. Separable, two passes.
 */
export function resample(img: Rgba, width: number, height: number): Rgba {
  const { width: sw, height: sh, data } = img;
  if (sw === width && sh === height) return { width, height, data: new Uint8ClampedArray(data) };
  const pre = new Float32Array(sw * sh * 4);
  for (let i = 0; i < sw * sh; i++) {
    const a = data[i * 4 + 3] / 255;
    pre[i * 4] = data[i * 4] * a;
    pre[i * 4 + 1] = data[i * 4 + 1] * a;
    pre[i * 4 + 2] = data[i * 4 + 2] * a;
    pre[i * 4 + 3] = data[i * 4 + 3];
  }
  const weights = (src: number, dst: number) => {
    const scale = dst / src;
    const down = scale < 1;
    const support = down ? 1 / scale : 2;
    const kernel = (t: number) => {
      if (down) {
        const u = Math.abs(t) * scale;
        return u < 1 ? 1 - u : 0;
      }
      const u = Math.abs(t);
      if (u < 1) return 1.5 * u ** 3 - 2.5 * u ** 2 + 1;
      if (u < 2) return -0.5 * u ** 3 + 2.5 * u ** 2 - 4 * u + 2;
      return 0;
    };
    const out: { from: number; w: Float32Array }[] = [];
    for (let i = 0; i < dst; i++) {
      const centre = (i + 0.5) / scale - 0.5;
      const from = Math.floor(centre - support) + 1;
      const to = Math.floor(centre + support);
      const w = new Float32Array(to - from + 1);
      let sum = 0;
      for (let j = from; j <= to; j++) sum += w[j - from] = kernel(centre - j);
      for (let k = 0; k < w.length; k++) w[k] /= sum || 1;
      out.push({ from, w });
    }
    return out;
  };
  const wx = weights(sw, width);
  const wy = weights(sh, height);
  const mid = new Float32Array(width * sh * 4);
  for (let y = 0; y < sh; y++)
    for (let x = 0; x < width; x++) {
      const { from, w } = wx[x];
      let r = 0, g = 0, b = 0, a = 0;
      for (let k = 0; k < w.length; k++) {
        const sx = Math.min(sw - 1, Math.max(0, from + k));
        const i = (y * sw + sx) * 4;
        r += pre[i] * w[k];
        g += pre[i + 1] * w[k];
        b += pre[i + 2] * w[k];
        a += pre[i + 3] * w[k];
      }
      const o = (y * width + x) * 4;
      mid[o] = r;
      mid[o + 1] = g;
      mid[o + 2] = b;
      mid[o + 3] = a;
    }
  const out = blank(width, height);
  for (let y = 0; y < height; y++) {
    const { from, w } = wy[y];
    for (let x = 0; x < width; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let k = 0; k < w.length; k++) {
        const sy = Math.min(sh - 1, Math.max(0, from + k));
        const i = (sy * width + x) * 4;
        r += mid[i] * w[k];
        g += mid[i + 1] * w[k];
        b += mid[i + 2] * w[k];
        a += mid[i + 3] * w[k];
      }
      const o = (y * width + x) * 4;
      const alpha = Math.max(0, Math.min(255, a));
      const k = alpha > 0.5 ? 255 / alpha : 0;
      out.data[o] = r * k;
      out.data[o + 1] = g * k;
      out.data[o + 2] = b * k;
      out.data[o + 3] = alpha;
    }
  }
  return out;
}

/** The size that fits `side` on its longest edge, never enlarged. */
export function fitWithin(width: number, height: number, side: number): { width: number; height: number } {
  const k = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

// MARK: - Measuring

/** Share of pixels that are not fully opaque (alpha < 250). */
function translucentShare(img: Rgba): number {
  let n = 0;
  for (let i = 3; i < img.data.length; i += 4) if (img.data[i] < 250) n++;
  return n / Math.max(1, img.width * img.height);
}

export function visibleShare(img: Rgba, alphaMin = 16): number {
  let v = 0;
  for (let i = 3; i < img.data.length; i += 4) if (img.data[i] >= alphaMin) v++;
  return v / Math.max(1, img.width * img.height);
}

/** The border's dominant colour, how much of the border it covers, and its noise. */
export function borderColour(img: Rgba): { rgb: [number, number, number]; share: number; noise: number; opaque: boolean } {
  const { width: w, height: h, data } = img;
  const idx: number[] = [];
  const ring = Math.min(2, Math.floor(Math.min(w, h) / 4));
  for (let r = 0; r <= ring; r++) {
    for (let x = r; x < w - r; x++) idx.push((r * w + x) * 4, ((h - 1 - r) * w + x) * 4);
    for (let y = r + 1; y < h - 1 - r; y++) idx.push((y * w + r) * 4, (y * w + w - 1 - r) * 4);
  }
  const opaque = idx.every((i) => data[i + 3] >= 250);
  const bins = new Map<number, number>();
  for (const i of idx) {
    const k = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
    bins.set(k, (bins.get(k) ?? 0) + 1);
  }
  // The densest bin and its neighbours: a colour sitting on a bin boundary is not split in two.
  let best = 0;
  let bestN = -1;
  for (const k of bins.keys()) {
    const [r, g, b] = [(k >> 8) & 15, (k >> 4) & 15, k & 15];
    let n = 0;
    for (let dr = -1; dr <= 1; dr++)
      for (let dg = -1; dg <= 1; dg++)
        for (let db = -1; db <= 1; db++) {
          const [rr, gg, bb] = [r + dr, g + dg, b + db];
          if (rr < 0 || gg < 0 || bb < 0 || rr > 15 || gg > 15 || bb > 15) continue;
          n += bins.get((rr << 8) | (gg << 4) | bb) ?? 0;
        }
    if (n > bestN) [best, bestN] = [k, n];
  }
  let seed = [((best >> 8) & 15) * 16 + 8, ((best >> 4) & 15) * 16 + 8, (best & 15) * 16 + 8];
  // Two refinements: the mean of what is near, then the mean of what is near that.
  let near: number[] = [];
  for (let pass = 0; pass < 2; pass++) {
    near = idx.filter((i) => d2([data[i], data[i + 1], data[i + 2]], seed) < 44 * 44);
    if (!near.length) break;
    seed = [0, 1, 2].map((c) => near.reduce((s, i) => s + data[i + c], 0) / near.length);
  }
  const noise = near.length ? Math.sqrt(near.reduce((s, i) => s + d2([data[i], data[i + 1], data[i + 2]], seed), 0) / near.length) : 255;
  return { rgb: seed.map(Math.round) as [number, number, number], share: near.length / Math.max(1, idx.length), noise, opaque };
}

/** A background colour per pixel (an uneven one: a vignette, daylight falling across a sign). */
export type BgField = (p: number) => [number, number, number];

/**
 * The background as a smooth surface rather than one colour: a quadratic in
 * x and y per channel (a·1 + b·u + c·v + d·u² + e·v² + f·uv), fitted by least
 * squares to the border pixels near its colour — flat-field correction as
 * document scanners do it. A phone photo of paper or a sign board is lit
 * unevenly: one colour with a tolerance wide enough for its centre would eat
 * into a pale mark, a narrow one leaves specks. `noise` is what is left
 * after the fit. Falls back to the plain colour when the fit is unstable.
 */
export function backgroundModel(img: Rgba, seed: [number, number, number]): { grid: Uint8ClampedArray; noise: number } | null {
  const { width: w, height: h, data } = img;
  if (w < 8 || h < 8) return null;
  const rows: number[][] = [];
  const vals: number[][] = [];
  const add = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    const px = [data[i], data[i + 1], data[i + 2]];
    if (d2(px, seed) > 60 * 60) return;
    const u = x / (w - 1) - 0.5;
    const v = y / (h - 1) - 0.5;
    rows.push([1, u, v, u * u, v * v, u * v]);
    vals.push(px);
  };
  const ring = Math.min(3, Math.floor(Math.min(w, h) / 6));
  for (let r = 0; r < ring; r++) {
    for (let x = 0; x < w; x++) add(x, r), add(x, h - 1 - r);
    for (let y = ring; y < h - ring; y++) add(r, y), add(w - 1 - r, y);
  }
  if (rows.length < 24) return null;
  // Normal equations (AᵀA + λI) c = Aᵀb, one solve per channel.
  const K = 6;
  const ata = Array.from({ length: K }, () => new Float64Array(K));
  const atb = Array.from({ length: 3 }, () => new Float64Array(K));
  rows.forEach((r, n) => {
    for (let i = 0; i < K; i++) {
      for (let j = 0; j < K; j++) ata[i][j] += r[i] * r[j];
      for (let c = 0; c < 3; c++) atb[c][i] += r[i] * vals[n][c];
    }
  });
  for (let i = 0; i < K; i++) ata[i][i] += 1e-3;
  const solve = (b: Float64Array): number[] | null => {
    const m = ata.map((row, i) => [...row, b[i]]);
    for (let col = 0; col < K; col++) {
      let piv = col;
      for (let r = col + 1; r < K; r++) if (Math.abs(m[r][col]) > Math.abs(m[piv][col])) piv = r;
      if (Math.abs(m[piv][col]) < 1e-9) return null;
      [m[col], m[piv]] = [m[piv], m[col]];
      for (let r = 0; r < K; r++) {
        if (r === col) continue;
        const f = m[r][col] / m[col][col];
        for (let k = col; k <= K; k++) m[r][k] -= f * m[col][k];
      }
    }
    return m.map((row, i) => row[K] / row[i]);
  };
  const coef = [0, 1, 2].map((c) => solve(atb[c]));
  if (coef.some((c) => !c || c.some((x) => !Number.isFinite(x)))) return null;
  const grid = new Uint8ClampedArray(w * h * 3);
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1) - 0.5;
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1) - 0.5;
      const o = (y * w + x) * 3;
      for (let c = 0; c < 3; c++) {
        const k = coef[c]!;
        const val = k[0] + k[1] * u + k[2] * v + k[3] * u * u + k[4] * v * v + k[5] * u * v;
        // Never further than 70 from the border's own colour: a fit is not allowed to invent a background.
        grid[o + c] = Math.max(seed[c] - 70, Math.min(seed[c] + 70, val));
      }
    }
  }
  let res = 0;
  rows.forEach((r, n) => {
    const o = (Math.round((r[2] + 0.5) * (h - 1)) * w + Math.round((r[1] + 0.5) * (w - 1))) * 3;
    res += d2(vals[n], [grid[o], grid[o + 1], grid[o + 2]]);
  });
  return { grid, noise: Math.sqrt(res / rows.length) };
}

/** A per-pixel background colour from a grid (3 bytes a pixel). The tuple is reused: read it at once. */
export function fieldOfGrid(grid: Uint8ClampedArray): BgField {
  const t: [number, number, number] = [0, 0, 0];
  return (p) => {
    t[0] = grid[p * 3];
    t[1] = grid[p * 3 + 1];
    t[2] = grid[p * 3 + 2];
    return t;
  };
}

function cropGrid(grid: Uint8ClampedArray, w: number, r: { x: number; y: number; w: number; h: number }): Uint8ClampedArray {
  const out = new Uint8ClampedArray(r.w * r.h * 3);
  for (let y = 0; y < r.h; y++) out.set(grid.subarray(((r.y + y) * w + r.x) * 3, ((r.y + y) * w + r.x + r.w) * 3), y * r.w * 3);
  return out;
}

/** Share of (visible) pixels in the 12 most common 3-bit colour bins: flat artwork is near 1, a photo is low. */
export function flatness(img: Rgba): number {
  const bins = new Map<number, number>();
  let n = 0;
  const step = Math.max(1, Math.floor((img.width * img.height) / 60_000));
  for (let p = 0; p < img.width * img.height; p += step) {
    const i = p * 4;
    if (img.data[i + 3] < 128) continue;
    const k = ((img.data[i] >> 5) << 6) | ((img.data[i + 1] >> 5) << 3) | (img.data[i + 2] >> 5);
    bins.set(k, (bins.get(k) ?? 0) + 1);
    n++;
  }
  const top = [...bins.values()].sort((a, b) => b - a).slice(0, 12).reduce((s, v) => s + v, 0);
  return n ? top / n : 1;
}

/**
 * Share of (opaque) pixels with texture: a step to a neighbour that is more
 * than noise and less than an edge. Flat artwork is near 0 (its pixels are
 * flat colour or a hard edge), a photo's walls, skin, sky gradients and
 * sensor grain make it high.
 */
export function texture(img: Rgba): number {
  const { width: w, height: h, data } = img;
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 60_000)));
  let n = 0;
  let t = 0;
  for (let y = 0; y < h - 1; y += step)
    for (let x = 0; x < w - 1; x += step) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 250) continue;
      const g = (Math.abs(data[i] - data[i + 4]) + Math.abs(data[i + 1] - data[i + 5]) + Math.abs(data[i + 2] - data[i + 6]) + Math.abs(data[i] - data[i + w * 4]) + Math.abs(data[i + 1] - data[i + w * 4 + 1]) + Math.abs(data[i + 2] - data[i + w * 4 + 2])) / 6;
      n++;
      if (g >= 9 && g <= 70) t++;
    }
  return n ? t / n : 0;
}

export function classifyBackground(img: Rgba): { kind: BackgroundKind; rgb?: [number, number, number]; noise: number; flat: number; texture: number } {
  const flat = flatness(img);
  if (translucentShare(img) > 0.02) return { kind: "transparent", noise: 0, flat, texture: 0 };
  const tex = texture(img);
  const b = borderColour(img);
  if (b.share >= 0.92 && b.noise <= 8) return { kind: "solid", rgb: b.rgb, noise: b.noise, flat, texture: tex };
  // A photo can have a fairly even border (sky, a wall): its many colours give it away.
  if (b.share >= 0.8 && b.noise <= 24 && flat >= 0.5) return { kind: "near-solid", rgb: b.rgb, noise: b.noise, flat, texture: tex };
  const photo = flat < 0.62 || tex > 0.3;
  return { kind: photo ? "photo" : "complex", rgb: b.share >= 0.5 ? b.rgb : undefined, noise: b.noise, flat, texture: tex };
}

/** The visible box of an image with transparency (alpha ≥ alphaMin), or null when nothing is visible. */
export function visibleRect(img: Rgba, alphaMin = 16): { x: number; y: number; w: number; h: number } | null {
  const { width: w, height: h, data } = img;
  let [x0, y0, x1, y1] = [w, h, -1, -1];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] >= alphaMin) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * The mark's outline: opaque pixels with a transparent pixel within 2 px.
 * Legibility is measured there, because that is what has to separate from
 * the plate — a white tooth inside a teal circle is outlined by the teal,
 * not by the plate, so it does not need the plate's contrast.
 */
function outlineLuminances(img: Rgba): Float32Array {
  const { width: w, height: h, data } = img;
  const out: number[] = [];
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 250_000)));
  for (let y = 0; y < h; y += step)
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 160) continue;
      let edge = false;
      for (let dy = -2; dy <= 2 && !edge; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h || data[(yy * w + xx) * 4 + 3] < 96) {
            edge = true;
            break;
          }
        }
      if (edge) out.push(lum(data[i], data[i + 1], data[i + 2]));
    }
  return Float32Array.from(out);
}

/** The 25th-percentile contrast of the outline against a plate: what three quarters of the outline reaches. */
export function legibilityOn(outline: Float32Array, plateHex: string): number {
  if (!outline.length) return 21;
  const L = hexLuminance(plateHex);
  const c = Array.from(outline, (l) => ratio(l, L)).sort((a, b) => a - b);
  return Math.round(c[Math.floor(c.length * 0.25)] * 100) / 100;
}

/**
 * Edge sharpness: the typical width (35th percentile), in px, over which the mark's strong
 * edges go from one side to the other (step height / steepest step),
 * measured on the logo composited over its plate at about the size the
 * videos draw it. A crisp, anti-aliased edge is 1–2 px; a blurry
 * screenshot or an upscaled favicon 3–6.
 */
export function edgeWidth(img: Rgba, plateHex: string): number {
  const fit = fitWithin(img.width, img.height, 512);
  const src = fit.width === img.width ? img : resample(img, fit.width, fit.height);
  const { width: w, height: h, data } = src;
  const [pr, pg, pb] = parseHex(plateHex);
  const L = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) {
    const a = data[p * 4 + 3] / 255;
    const r = data[p * 4] * a + pr * (1 - a);
    const g = data[p * 4 + 1] * a + pg * (1 - a);
    const b = data[p * 4 + 2] * a + pb * (1 - a);
    L[p] = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  }
  const G = new Float32Array(w * h);
  for (let y = 0; y < h - 1; y++)
    for (let x = 0; x < w - 1; x++) {
      const p = y * w + x;
      G[p] = Math.max(Math.abs(L[p + 1] - L[p]), Math.abs(L[p + w] - L[p]));
    }
  const widths: number[] = [];
  const R = 3;
  for (let y = R; y < h - R; y++)
    for (let x = R; x < w - R; x++) {
      const p = y * w + x;
      const g = G[p];
      if (g < 0.02) continue;
      // A local maximum of the gradient…
      let isMax = true;
      for (let dy = -1; dy <= 1 && isMax; dy++) for (let dx = -1; dx <= 1; dx++) if (G[p + dy * w + dx] > g) { isMax = false; break; }
      if (!isMax) continue;
      // …on a strong edge: the step across the window.
      let lo = 1;
      let hi = 0;
      for (let dy = -R; dy <= R; dy++)
        for (let dx = -R; dx <= R; dx++) {
          const v = L[p + dy * w + dx];
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
      const step = hi - lo;
      if (step < 0.25) continue;
      widths.push(Math.min(2 * R + 1, step / g));
    }
  if (widths.length < 12) return 1.5;
  widths.sort((a, b) => a - b);
  // The 35th percentile, not the median: a crisp mark with a soft drop shadow (half of its edges
  // soft by design) is not blurry; a blurred logo has no crisp edges at all.
  return Math.round(widths[Math.floor(widths.length * 0.35)] * 100) / 100;
}

/** k-means in RGB from the most common coarse colours: deterministic. */
export function palette(img: Rgba, k = 5): { hex: string; share: number; rgb: [number, number, number] }[] {
  const px: number[][] = [];
  const step = Math.max(1, Math.floor((img.width * img.height) / 40_000));
  for (let p = 0; p < img.width * img.height; p += step) {
    const i = p * 4;
    if (img.data[i + 3] < 128) continue;
    const { l } = hsl(img.data[i], img.data[i + 1], img.data[i + 2]);
    if (l < 0.08 || l > 0.93) continue;
    px.push([img.data[i], img.data[i + 1], img.data[i + 2]]);
  }
  return kmeans(px, k)
    .filter((c) => c.share >= 0.03)
    .map((c) => ({ ...c, hex: rgbHex(c.rgb[0], c.rgb[1], c.rgb[2]) }));
}

function kmeans(px: number[][], k: number): { rgb: [number, number, number]; share: number }[] {
  if (!px.length) return [];
  const bins = new Map<number, { n: number; s: number[] }>();
  for (const p of px) {
    const key = ((p[0] >> 3) << 10) | ((p[1] >> 3) << 5) | (p[2] >> 3);
    const b = bins.get(key) ?? { n: 0, s: [0, 0, 0] };
    b.n++;
    b.s[0] += p[0];
    b.s[1] += p[1];
    b.s[2] += p[2];
    bins.set(key, b);
  }
  const centres: number[][] = [];
  for (const b of [...bins.values()].sort((x, y) => y.n - x.n)) {
    const c = b.s.map((v) => v / b.n);
    if (centres.length < k && centres.every((x) => d2(x, c) > 48 * 48)) centres.push(c);
  }
  const counts = centres.map(() => 0);
  for (let iter = 0; iter < 8; iter++) {
    const sums = centres.map(() => [0, 0, 0, 0]);
    counts.fill(0);
    for (const p of px) {
      let best = 0;
      for (let j = 1; j < centres.length; j++) if (d2(p, centres[j]) < d2(p, centres[best])) best = j;
      sums[best][0] += p[0];
      sums[best][1] += p[1];
      sums[best][2] += p[2];
      sums[best][3]++;
      counts[best]++;
    }
    sums.forEach((s, j) => {
      if (s[3]) centres[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
    });
  }
  return centres
    .map((c, j) => ({ rgb: c.map(Math.round) as [number, number, number], share: counts[j] / px.length }))
    .filter((c) => c.share > 0)
    .sort((a, b) => b.share - a.share);
}

/** How much a colour says "brand": saturated, mid-light, and not a speck (the worker's rule, dental/logo.ts). */
function character(rgb: [number, number, number], share: number): number {
  const { s, l } = hsl(rgb[0], rgb[1], rgb[2]);
  if (s < 0.25 || l < 0.12 || l > 0.85 || share < 0.04) return 0;
  return Math.sqrt(share) * (0.3 + s * (1 - Math.abs(2 * l - 1)));
}

export function layoutOf(aspect: number): LogoLayout {
  if (aspect >= 2.2) return "wide";
  if (aspect >= 1.3) return "landscape";
  if (aspect >= 0.77) return "square";
  return "tall";
}

// MARK: - Fixing

/**
 * Removes a solid or near-solid background of any colour: the pixels near
 * that colour connected to the border (4-connected flood), with a tolerance
 * learned from the border's own noise, so JPEG speckle goes with it. Shapes
 * of the background colour inside the mark (the counters of letters, a white
 * tooth in a blue circle) are not connected to the border and stay. The
 * mark's soft edge is un-blended from the background (alpha matting with a
 * known background): its colour is moved back toward the mark it belongs to
 * and its alpha is how much of the mark it holds — so no halo of the old
 * background is left around it.
 *
 * Changes `img` in place. Returns the share of pixels removed, or 0 when it
 * refused (nothing, or almost everything, would be removed).
 */
export function removeBackground(img: Rgba, bg: [number, number, number], noise: number, ringWidth = 2, field?: BgField): number {
  const { width: w, height: h, data } = img;
  const n = w * h;
  const tol = Math.max(18, Math.min(64, noise * 3.2 + 16));
  const tol2 = tol * tol;
  const isBg = (p: number) => d2([data[p * 4], data[p * 4 + 1], data[p * 4 + 2]], field ? field(p) : bg) <= tol2;
  const mask = new Uint8Array(n);
  const stack: number[] = [];
  const seed = (p: number) => {
    if (!mask[p] && isBg(p)) {
      mask[p] = 1;
      stack.push(p);
    }
  };
  for (let x = 0; x < w; x++) {
    seed(x);
    seed((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    seed(y * w);
    seed(y * w + w - 1);
  }
  let filled = 0;
  while (stack.length) {
    const p = stack.pop()!;
    filled++;
    const x = p % w;
    if (x > 0) seed(p - 1);
    if (x < w - 1) seed(p + 1);
    if (p >= w) seed(p - w);
    if (p < n - w) seed(p + w);
  }
  if (filled < n * 0.01 || filled > n * 0.985) return 0;
  cutOut(img, mask, bg, tol2, ringWidth, field);
  return filled / n;
}

/**
 * Makes the masked pixels transparent and un-blends the mark's soft edge
 * next to them from the background colour (alpha matting with a known
 * background): the edge pixel's colour is moved back toward the mark it
 * belongs to, and its alpha is how much of the mark it holds.
 */
function cutOut(img: Rgba, mask: Uint8Array, bg: [number, number, number], tol2: number, ringWidth: number, field?: BgField, fill?: [number, number, number]): void {
  const { width: w, height: h, data } = img;
  const n = w * h;

  // The soft edge: 2 px into the mark from the background (more for a blurred logo).
  const edge = new Uint8Array(n);
  let ring = mask.slice();
  const reach = Math.max(2, Math.min(6, Math.round(ringWidth)));
  for (let step = 0; step < reach; step++) {
    const next = ring.slice();
    for (let p = 0; p < n; p++) {
      if (!ring[p]) continue;
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w])
        if (q >= 0 && q < n && !ring[q]) {
          next[q] = 1;
          edge[q] = 1;
        }
    }
    ring = next;
  }

  for (let p = 0; p < n; p++) {
    const i = p * 4;
    if (mask[p]) {
      if (fill) {
        data[i] = fill[0];
        data[i + 1] = fill[1];
        data[i + 2] = fill[2];
      } else data[i + 3] = 0;
      continue;
    }
    if (!edge[p]) continue;
    const B = field ? field(p) : bg;
    // The mark this edge belongs to: the pixel within reach most unlike the background
    // (inside the mark when there is an inside; for a hairline, the edge itself).
    const x = p % w;
    const y = (p - x) / w;
    let ref = -1;
    let refD = -1;
    let refEdge = -1;
    let refEdgeD = -1;
    const win = reach + 1;
    for (let dy = -win; dy <= win; dy++)
      for (let dx = -win; dx <= win; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const q = yy * w + xx;
        if (mask[q]) continue;
        const d = d2([data[q * 4], data[q * 4 + 1], data[q * 4 + 2]], B);
        if (!edge[q]) {
          if (d > refD) [ref, refD] = [q, d];
        } else if (d > refEdgeD) [refEdge, refEdgeD] = [q, d];
      }
    const r = ref >= 0 ? ref : refEdge;
    if (r < 0) continue;
    const F = [data[r * 4], data[r * 4 + 1], data[r * 4 + 2]];
    const fb = [F[0] - B[0], F[1] - B[1], F[2] - B[2]];
    const len2 = fb[0] ** 2 + fb[1] ** 2 + fb[2] ** 2;
    if (len2 < 16 * 16) {
      // The mark is (nearly) the background's colour here: background noise left by the flood.
      if (d2([data[i], data[i + 1], data[i + 2]], B) <= tol2 * 1.5) {
        if (fill) for (let c = 0; c < 3; c++) data[i + c] = fill[c];
        else data[i + 3] = 0;
      }
      continue;
    }
    const pb = [data[i] - B[0], data[i + 1] - B[1], data[i + 2] - B[2]];
    const a = Math.max(0, Math.min(1, (pb[0] * fb[0] + pb[1] * fb[1] + pb[2] * fb[2]) / len2));
    if (a >= 0.97) continue;
    if (fill) {
      // Painted, not cut: the mark's share of the pixel over the plate's exact colour, still opaque.
      for (let c = 0; c < 3; c++) {
        const un = a < 0.08 ? 0 : Math.max(0, Math.min(255, (data[i + c] - (1 - a) * B[c]) / a));
        data[i + c] = Math.round(a * un + (1 - a) * fill[c]);
      }
      continue;
    }
    if (a < 0.08) {
      data[i + 3] = 0;
      continue;
    }
    for (let c = 0; c < 3; c++) data[i + c] = Math.max(0, Math.min(255, Math.round((data[i + c] - (1 - a) * B[c]) / a)));
    data[i + 3] = Math.round(a * (data[i + 3] / 255) * 255);
  }
}

/**
 * Paints the shapes of the background's colour left inside the mark (the
 * counters of letters, a white tooth inside a teal circle) in the plate's
 * exact colour, opaque. They are part of the design: never cut out, so the
 * mark keeps them on any plate, but without the paper's beige, its lighting
 * or its JPEG speckle.
 */
export function paintEnclosed(img: Rgba, bg: [number, number, number], noise: number, fill: [number, number, number], field?: BgField): void {
  const { width: w, height: h, data } = img;
  const n = w * h;
  const tol2 = Math.max(18, Math.min(64, noise * 3.2 + 16)) ** 2;
  const seen = new Uint8Array(n);
  const mask = new Uint8Array(n);
  for (let s = 0; s < n; s++) {
    const near = (p: number) => d2([data[p * 4], data[p * 4 + 1], data[p * 4 + 2]], field ? field(p) : bg) <= tol2;
    if (seen[s] || data[s * 4 + 3] < 200 || !near(s)) continue;
    const comp: number[] = [];
    const stack = [s];
    seen[s] = 1;
    while (stack.length) {
      const p = stack.pop()!;
      comp.push(p);
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w])
        if (q >= 0 && q < n && !seen[q] && data[q * 4 + 3] >= 200 && near(q)) {
          seen[q] = 1;
          stack.push(q);
        }
    }
    for (const p of comp) mask[p] = 1;
  }
  cutOut(img, mask, bg, tol2, 2, field, fill);
}

/**
 * Removes specks: tiny islands of visible pixels (JPEG or sensor noise that
 * stood out further from the background than the tolerance) left in the
 * cleared background or in the counters of letters. An island is at most
 * 1/20 000 of the image and never more than 24 px, so the dot of an "i" on
 * any logo of a sensible size stays.
 */
export function despeckle(img: Rgba): number {
  const { width: w, height: h, data } = img;
  const n = w * h;
  const max = Math.min(24, Math.max(3, Math.floor(n / 20_000)));
  const seen = new Uint8Array(n);
  let removed = 0;
  for (let s = 0; s < n; s++) {
    if (seen[s] || data[s * 4 + 3] < 16) continue;
    const comp: number[] = [];
    const stack = [s];
    seen[s] = 1;
    let big = false;
    while (stack.length) {
      const p = stack.pop()!;
      if (!big) comp.push(p);
      if (comp.length > max) big = true;
      const x = p % w;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const xx = x + dx;
          const q = p + dy * w + dx;
          if (xx < 0 || xx >= w || q < 0 || q >= n || seen[q] || data[q * 4 + 3] < 16) continue;
          seen[q] = 1;
          stack.push(q);
        }
    }
    if (!big) {
      for (const p of comp) data[p * 4 + 3] = 0;
      removed += comp.length;
    }
  }
  return removed;
}

type Rect = { x: number; y: number; w: number; h: number };

/**
 * A photo of a sign: the sign board, when it can be found with confidence —
 * a region of one even colour, roughly rectangular (every row and column of
 * its box mostly spanned), not the backdrop (it barely touches the border),
 * with something on it (lettering), and big enough to matter. Null when
 * nothing qualifies: the caller falls back to a badge.
 */
export function findSignBoard(img: Rgba): Rect | null {
  const fit = fitWithin(img.width, img.height, 200);
  const small = resample(img, fit.width, fit.height);
  const { width: w, height: h, data } = small;
  const n = w * h;
  const px: number[][] = [];
  for (let p = 0; p < n; p++) px.push([data[p * 4], data[p * 4 + 1], data[p * 4 + 2]]);
  const centres = kmeans(px, 6).map((c) => c.rgb);
  const label = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    let best = 0;
    for (let j = 1; j < centres.length; j++) if (d2(px[p], centres[j]) < d2(px[p], centres[best])) best = j;
    label[p] = best;
  }
  const seen = new Uint8Array(n);
  let found: (Rect & { area: number }) | null = null;
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    const comp: number[] = [];
    const stack = [s];
    seen[s] = 1;
    while (stack.length) {
      const p = stack.pop()!;
      comp.push(p);
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w])
        if (q >= 0 && q < n && !seen[q] && label[q] === label[s]) {
          seen[q] = 1;
          stack.push(q);
        }
    }
    if (comp.length < n * 0.06 || comp.length > n * 0.85) continue;
    let [x0, y0, x1, y1] = [w, h, -1, -1];
    let onBorder = 0;
    for (const p of comp) {
      const x = p % w;
      const y = (p - x) / w;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) onBorder++;
    }
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    if (onBorder > 2 * (w + h) * 0.12 || bw < w * 0.2 || bh < h * 0.12) continue;
    // Rectangular: each row (column) of the box spanned from near one side to near the other.
    const rowSpan = new Int32Array(bh * 2).fill(-1);
    const colSpan = new Int32Array(bw * 2).fill(-1);
    for (const p of comp) {
      const x = p % w;
      const y = (p - x) / w;
      const r = y - y0;
      const c = x - x0;
      if (rowSpan[r * 2] < 0 || x < rowSpan[r * 2]) rowSpan[r * 2] = x;
      if (x > rowSpan[r * 2 + 1]) rowSpan[r * 2 + 1] = x;
      if (colSpan[c * 2] < 0 || y < colSpan[c * 2]) colSpan[c * 2] = y;
      if (y > colSpan[c * 2 + 1]) colSpan[c * 2 + 1] = y;
    }
    let rows = 0;
    for (let r = 0; r < bh; r++) if (rowSpan[r * 2] >= 0 && rowSpan[r * 2 + 1] - rowSpan[r * 2] + 1 >= bw * 0.85) rows++;
    let cols = 0;
    for (let c = 0; c < bw; c++) if (colSpan[c * 2] >= 0 && colSpan[c * 2 + 1] - colSpan[c * 2] + 1 >= bh * 0.85) cols++;
    if (rows < bh * 0.8 || cols < bw * 0.8) continue;
    // Something on it: pixels of other colours inside the box.
    const ink = bw * bh - comp.length;
    if (ink < bw * bh * 0.03 || comp.length < bw * bh * 0.45) continue;
    if (!found || comp.length > found.area) found = { x: x0, y: y0, w: bw, h: bh, area: comp.length };
  }
  if (!found) return null;
  // Back to full size, inset a little so the board's frame and shadow stay outside.
  const kx = img.width / w;
  const ky = img.height / h;
  const inset = 0.03;
  const x = Math.round((found.x + found.w * inset) * kx);
  const y = Math.round((found.y + found.h * inset) * ky);
  const rw = Math.round(found.w * (1 - 2 * inset) * kx);
  const rh = Math.round(found.h * (1 - 2 * inset) * ky);
  return rw > 8 && rh > 8 ? { x, y, w: Math.min(rw, img.width - x), h: Math.min(rh, img.height - y) } : null;
}

/**
 * The fallback for a photo or a busy picture: the part with the detail in it
 * (a crop that keeps the middle 92% of its edges, so an empty wall or sky
 * around the subject goes), kept between 1:2 and 3:1, drawn as a rounded
 * badge.
 */
export function detailRect(img: Rgba): Rect {
  const { width: w, height: h, data } = img;
  const colE = new Float64Array(w);
  const rowE = new Float64Array(h);
  let total = 0;
  for (let y = 0; y < h - 1; y++)
    for (let x = 0; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      const e = Math.abs(data[i] - data[i + 4]) + Math.abs(data[i + 1] - data[i + 5]) + Math.abs(data[i + 2] - data[i + 6]) + Math.abs(data[i] - data[i + w * 4]) + Math.abs(data[i + 1] - data[i + w * 4 + 1]);
      colE[x] += e;
      rowE[y] += e;
      total += e;
    }
  const span = (arr: Float64Array, len: number) => {
    if (!total) return [0, len - 1];
    let acc = 0;
    let lo = 0;
    for (; lo < len - 1 && acc + arr[lo] < total * 0.04; lo++) acc += arr[lo];
    acc = 0;
    let hi = len - 1;
    for (; hi > lo && acc + arr[hi] < total * 0.04; hi--) acc += arr[hi];
    return [lo, hi];
  };
  let [x0, x1] = span(colE, w);
  let [y0, y1] = span(rowE, h);
  const padX = Math.round((x1 - x0) * 0.04);
  const padY = Math.round((y1 - y0) * 0.04);
  x0 = Math.max(0, x0 - padX);
  x1 = Math.min(w - 1, x1 + padX);
  y0 = Math.max(0, y0 - padY);
  y1 = Math.min(h - 1, y1 + padY);
  let rw = x1 - x0 + 1;
  let rh = y1 - y0 + 1;
  // Between 1:2 and 3:1: a sliver is not a badge.
  if (rw / rh > 3) {
    const want = Math.min(h, Math.round(rw / 3));
    y0 = Math.max(0, Math.min(h - want, Math.round(y0 - (want - rh) / 2)));
    rh = want;
  } else if (rh / rw > 2) {
    const want = Math.min(w, Math.round(rh / 2));
    x0 = Math.max(0, Math.min(w - want, Math.round(x0 - (want - rw) / 2)));
    rw = want;
  }
  return { x: x0, y: y0, w: rw, h: rh };
}

// MARK: - Score

const interp = (x: number, pts: [number, number][]) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++)
    if (x <= pts[i][0]) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  return pts[pts.length - 1][1];
};

/**
 * 0–100 with its reasons. Resolution 35 (the visible logo's longest side in
 * the file as chosen), background 25, legibility on its plate 20, sharpness
 * 20, then caps for faults nothing else makes up for (under 128 px: 45;
 * under 256 px: 64; a photo: 40, or 60 when cropped to its sign; blurry: 64).
 * Great ≥ 85, good ≥ 65, fair ≥ 45, else poor.
 */
export function scoreLogo(r: Pick<LogoReport, "nativeWidth" | "nativeHeight" | "background" | "legibility" | "edgeWidth" | "coverage"> & { croppedToSign?: boolean }): {
  score: number;
  grade: LogoGrade;
  reasons: LogoReason[];
  parts: { resolution: number; background: number; legibility: number; sharpness: number };
} {
  const reasons: LogoReason[] = [];
  if (r.coverage < 0.002) return { score: 0, grade: "poor", reasons: ["empty"], parts: { resolution: 0, background: 0, legibility: 0, sharpness: 0 } };
  const side = Math.max(r.nativeWidth, r.nativeHeight);
  const resolution = interp(side, [[48, 0], [64, 4], [128, 14], [256, 25], [400, 31], [600, 35]]);
  if (side < 128) reasons.push("tiny");
  else if (side < 400) reasons.push("low-resolution");
  const background = { transparent: 25, solid: 23, "near-solid": 19, complex: 17, photo: 5 }[r.background];
  if (r.background === "photo") reasons.push("photo");
  if (r.background === "near-solid") reasons.push("noisy-background");
  if (r.background === "complex") reasons.push("busy-background");
  const legibility = interp(r.legibility.plate, [[1, 0], [1.5, 3], [2, 8], [3, 15], [4.5, 20]]);
  if (r.legibility.plate < MIN_CONTRAST) reasons.push("low-contrast");
  const sharpness = interp(r.edgeWidth, [[1.6, 20], [2.2, 17], [3, 11], [4, 6], [5.5, 0]]);
  if (r.edgeWidth > 2.6) reasons.push("blurry");
  // Some faults no other quality makes up for: a favicon or a phone photo is never "great" in a video.
  let cap = 100;
  if (side < 128) cap = Math.min(cap, 45);
  else if (side < 256) cap = Math.min(cap, 64);
  if (r.background === "photo") cap = Math.min(cap, r.croppedToSign ? 60 : 40);
  if (r.edgeWidth > 3.5) cap = Math.min(cap, 64);
  if (r.legibility.plate < MIN_CONTRAST) cap = Math.min(cap, 80);
  const score = Math.max(0, Math.min(cap, Math.round(resolution + background + legibility + sharpness)));
  const grade: LogoGrade = score >= 85 ? "great" : score >= 65 ? "good" : score >= 45 ? "fair" : "poor";
  return { score, grade, reasons, parts: { resolution, background, legibility, sharpness } };
}

// MARK: - The pipeline

const r3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Analyse, fix and score one logo. `img` is the decoded file (the browser's
 * canvas or the worker's ffmpeg), at most a few thousand px; it is scaled to
 * NORMALISED_SIDE first. Never throws for a well-formed RGBA buffer.
 */
export function normaliseLogo(input: Rgba, opts: NormaliseOptions = {}): NormalisedLogo {
  const sourceWidth = opts.sourceWidth ?? input.width;
  const sourceHeight = opts.sourceHeight ?? input.height;
  const fixes: LogoFix[] = [];
  const fit = fitWithin(input.width, input.height, NORMALISED_SIDE);
  let img: Rgba = fit.width === input.width ? { width: input.width, height: input.height, data: new Uint8ClampedArray(input.data) } : resample(input, fit.width, fit.height);
  if (Math.max(sourceWidth, sourceHeight) > NORMALISED_SIDE) fixes.push("downscaled");
  // Pixels of the working image per pixel of the file as chosen.
  let toNative = Math.max(sourceWidth, sourceHeight) / Math.max(img.width, img.height);

  const cls = classifyBackground(img);
  let background: BackgroundKind = cls.kind;
  let bgRgb = cls.rgb;
  let noise = cls.noise;
  // The removed background's fitted colour per pixel (3 bytes a pixel), cropped along with the image.
  let bgGrid: Uint8ClampedArray | undefined;
  let removed = false;
  let treatment: LogoTreatment | undefined;

  if (!opts.keepOriginal) {
    if (background === "photo") {
      const board = findSignBoard(img);
      const crop = board ? cropRgba(img, board) : null;
      const inner = crop ? classifyBackground(crop) : null;
      if (crop && inner && (inner.kind === "solid" || inner.kind === "near-solid") && inner.rgb) {
        img = crop;
        bgRgb = inner.rgb;
        noise = inner.noise;
        fixes.push("cropped-to-sign");
      } else {
        const r = detailRect(img);
        if (r.w < img.width || r.h < img.height) img = cropRgba(img, r);
        fixes.push("badge");
        treatment = "none";
      }
    }
    if ((background === "solid" || background === "near-solid" || fixes.includes("cropped-to-sign")) && bgRgb) {
      const work = { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) };
      // A blurred logo's edge is wide: un-blend all of it, or a pale fringe stays round the mark.
      const blurWidth = edgeWidth(img, rgbHex(...bgRgb));
      // Uneven light (a vignette, a sign in daylight): the background as a fitted surface.
      // A flat one (an exported JPEG) keeps its single colour: nothing to fit, and faster.
      const model = noise > 4 ? backgroundModel(img, bgRgb) : null;
      if (model && model.noise < noise) {
        noise = model.noise;
        bgGrid = model.grid;
      }
      if (removeBackground(work, bgRgb, noise, Math.ceil(blurWidth * 0.9), bgGrid ? fieldOfGrid(bgGrid) : undefined) > 0 && visibleShare(work) >= 0.002) {
        img = work;
        removed = true;
        fixes.push("background-removed");
        // Specks first: a speck left at the edge would stop the trim and skew the aspect.
        despeckle(img);
      } else if (fixes.includes("cropped-to-sign")) {
        treatment = "none";
        fixes.push("badge");
      }
    }
    if (background === "complex") treatment = "none";
    // Trim what is empty (also a logo exported with wide transparent margins).
    if (background === "transparent" || removed) {
      const v = visibleRect(img);
      if (v && (v.w < img.width || v.h < img.height)) {
        const pad = Math.round(Math.max(v.w, v.h) * 0.02);
        const x = Math.max(0, v.x - pad);
        const y = Math.max(0, v.y - pad);
        const w = Math.min(img.width, v.x + v.w + pad) - x;
        const h = Math.min(img.height, v.y + v.h + pad) - y;
        if (w * h < img.width * img.height * 0.97) fixes.push("trimmed");
        if (bgGrid) bgGrid = cropGrid(bgGrid, img.width, { x, y, w, h });
        img = cropRgba(img, { x, y, w, h });
      }
    }
  } else if (background !== "transparent") {
    treatment = background === "complex" || background === "photo" ? "none" : undefined;
  }

  // What is drawn, and its own pixels.
  const coverage = visibleShare(img);
  const v = background === "transparent" || removed ? visibleRect(img) : null;
  const content = v ?? { x: 0, y: 0, w: img.width, h: img.height };
  const aspect = content.w / content.h;
  const layout = layoutOf(aspect);
  if (fixes.includes("cropped-to-sign") || fixes.includes("badge")) toNative = Math.max(sourceWidth, sourceHeight) / Math.max(fit.width, fit.height);
  const nativeWidth = Math.max(1, Math.round(content.w * toNative));
  const nativeHeight = Math.max(1, Math.round(content.h * toNative));

  const fieldOf = (im: Rgba): BgField | undefined => (bgGrid && bgGrid.length === im.width * im.height * 3 ? fieldOfGrid(bgGrid) : undefined);
  // The plate. A logo whose background was removed keeps that background as
  // its plate, always: it was designed on it, and moving it onto another plate
  // would lose (or need cutting out) the white or coloured shapes inside it.
  // A logo that came on transparency gets white, else the dark chip.
  const brandHex = isHex(opts.brandColor) ? opts.brandColor.toUpperCase() : undefined;
  // The dark chip the videos draw (theme.ts brandTheme: the deepest brand stop), else a near-black.
  const darkHex = brandHex ? deepBrand(brandHex)[0].toUpperCase() : DARK_PLATE;
  const outline = outlineLuminances(img);
  const light = legibilityOn(outline, LIGHT_PLATE);
  const dark = legibilityOn(outline, darkHex);
  // Paper (a light, nearly grey background) becomes the white plate; a colour stays the brand's own.
  const paper = (rgb: [number, number, number]) => {
    const { s: sat, l } = hsl(...rgb);
    return l >= 0.75 && sat <= 0.2;
  };
  const own = removed && bgRgb ? (paper(bgRgb) ? LIGHT_PLATE : rgbHex(...bgRgb)) : undefined;
  let plate: string | undefined;
  let plateLeg: number;
  const fixed = opts.fixed;
  if (fixed) {
    treatment = fixed.treatment;
    plate = isHex(fixed.plate) && fixed.plate.toUpperCase() !== LIGHT_PLATE ? fixed.plate.toUpperCase() : undefined;
    plateLeg = treatment === "none" ? 21 : legibilityOn(outline, plate ?? (treatment === "dark" ? darkHex : LIGHT_PLATE));
  } else if (treatment === "none" || (!removed && background !== "transparent" && !outline.length)) {
    treatment = "none";
    plateLeg = 21; // it brings its own background
  } else if (own && bgRgb) {
    plate = own === LIGHT_PLATE ? undefined : own;
    plateLeg = legibilityOn(outline, own);
    treatment = hexLuminance(own) > 0.4 ? "light" : "dark";
    paintEnclosed(img, bgRgb, noise, parseHex(own), fieldOf(img));
  } else if (background !== "transparent" && !removed) {
    // A solid background the clinic kept: drawn as its own badge.
    treatment = "none";
    plateLeg = 21;
  } else {
    treatment = light >= MIN_CONTRAST || light >= dark ? "light" : "dark";
    plateLeg = treatment === "light" ? light : dark;
  }
  if (treatment === "dark" || plate) fixes.push("plate");
  const plateHex = plate ?? (treatment === "dark" ? darkHex : LIGHT_PLATE);
  const ew = edgeWidth(img, treatment === "none" ? LIGHT_PLATE : plateHex);

  // A brand colour suggestion: the most characterful colour of the mark, or of
  // the background it came on (a wordmark on a teal block is a teal brand).
  const pal = palette(img);
  const candidates = pal.map((c) => ({ rgb: c.rgb, share: c.share }));
  if (own && bgRgb) candidates.push({ rgb: bgRgb, share: 0.5 });
  const ranked = candidates
    .map((c) => ({ c, s: character(c.rgb, c.share) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);
  const brand = ranked[0] ? rgbHex(...ranked[0].c.rgb) : undefined;
  const accentC = ranked.slice(1).find((x) => {
    const a = hsl(...x.c.rgb).h;
    const b = hsl(...ranked[0].c.rgb).h;
    const d = Math.abs(a - b);
    return Math.min(d, 360 - d) >= 30;
  });

  const report: LogoReport = {
    sourceWidth,
    sourceHeight,
    width: img.width,
    height: img.height,
    hasAlpha: background === "transparent" || removed,
    background,
    backgroundColor: bgRgb ? rgbHex(...bgRgb) : undefined,
    backgroundNoise: Math.round(noise * 10) / 10,
    flatness: r3(cls.flat),
    palette: pal.map(({ hex, share }) => ({ hex, share: r3(share) })),
    aspect: r3(aspect),
    layout,
    contentWidth: content.w,
    contentHeight: content.h,
    nativeWidth,
    nativeHeight,
    edgeWidth: ew,
    legibility: { light, dark, ...(brandHex ? { brand: legibilityOn(outline, brandHex) } : {}), plate: Math.round(plateLeg * 100) / 100 },
    treatment,
    plate,
    brand,
    accent: accentC ? rgbHex(...accentC.c.rgb) : undefined,
    coverage: r3(coverage),
  };
  const s = scoreLogo({ ...report, croppedToSign: fixes.includes("cropped-to-sign") });

  const sharpShare = Math.min(1, 1.8 / Math.max(1.8, ew));
  // Never drawn larger than its pixels allow: the cap is in the output image's
  // pixels (what the render actually scales), at MAX_UPSCALE.
  const style: LogoStyle = {
    treatment,
    // The composition's schema allows 1:40 to 40:1 (a stray hairline or an extreme banner).
    aspect: Math.min(40, Math.max(0.025, Math.round(aspect * 1000) / 1000)),
    ...(v && (v.w < img.width || v.h < img.height) ? { crop: { x: r3(v.x / img.width), y: r3(v.y / img.height), w: r3(v.w / img.width), h: r3(v.h / img.height) } } : {}),
    ...(plate ? { plate } : {}),
    layout,
    // A blurred logo holds fewer real pixels than it has: its usable size shrinks with its edge width.
    pixels: {
      width: Math.max(1, Math.round(Math.min(content.w, nativeWidth) * sharpShare)),
      height: Math.max(1, Math.round(Math.min(content.h, nativeHeight) * sharpShare)),
    },
  };
  if (Math.max(nativeWidth, nativeHeight) * sharpShare * MAX_UPSCALE < 600) fixes.push("size-capped");

  const quality: LogoQuality = {
    v: LOGO_PIPELINE_VERSION,
    score: s.score,
    grade: s.grade,
    reasons: s.reasons,
    fixes: [...new Set(fixes)],
    mode: opts.keepOriginal ? "original" : "cleaned",
    background,
    source: { width: Math.max(1, Math.min(100_000, Math.round(sourceWidth))), height: Math.max(1, Math.min(100_000, Math.round(sourceHeight))) },
    legibility: Math.max(1, Math.min(21, report.legibility.plate)),
    edgeWidth: Math.max(0, Math.min(50, ew)),
    layout,
    treatment,
    ...(plate ? { plate } : {}),
    ...(brand ? { brand } : {}),
    by: opts.by ?? "worker",
  };
  return { image: img, style, quality, report };
}
