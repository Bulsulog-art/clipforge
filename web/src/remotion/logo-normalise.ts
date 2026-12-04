// GENERATED from worker/src/remotion/logo-normalise.ts by scripts/sync-remotion.mjs — do not edit here.
// Edit the worker file and re-run the script; web/src/remotion/sync.test.ts checks they match.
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
 *              becomes a tidy badge; a logo printed on paper and photographed
 *              (uneven light, shadows, the table beyond the paper's edge) is
 *              relit and cut out (cleanPaperPhoto); the plate it sits on is chosen so the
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

/**
 * Pipeline version: a stored score from an older version is recomputed (the
 * worker re-measures a quality it stored itself, dentvid/logo-quality.ts).
 * 2: a photographed print is cleaned (cleanPaperPhoto), an untreated busy
 * background is never "great", and a logo drawn on its own background has
 * its contrast measured instead of assumed.
 */
export const LOGO_PIPELINE_VERSION = 2;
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
  /**
   * Why the file was or was not taken for a camera photo (photoEvidence): only a camera photo may be
   * cleaned as a photographed print. Undefined when nothing asked (a transparent or solid background).
   */
  camera?: CameraEvidence;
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
  /**
   * What the uploaded file's own bytes say about where it came from (logoOrigin), read before any
   * decode or re-encode. Without it the logo is a designed file: never cleaned as a photographed print.
   */
  origin?: LogoOrigin;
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
/** The minimum (or maximum) over a window of 2R+1 along rows (or columns), clamped at the edge: van Herk's three passes, O(1) a pixel. */
function slideExtreme(src: Float32Array, w: number, h: number, R: number, max: boolean, rows: boolean): Float32Array {
  const out = new Float32Array(src.length);
  const len = rows ? w : h;
  const lines = rows ? h : w;
  const step = rows ? 1 : w;
  const k = 2 * R + 1;
  const g = new Float32Array(len);
  const f = new Float32Array(len);
  const pick = max ? Math.max : Math.min;
  for (let line = 0; line < lines; line++) {
    const o = rows ? line * w : line;
    for (let i = 0; i < len; i++) g[i] = i % k === 0 ? src[o + i * step] : pick(g[i - 1], src[o + i * step]);
    for (let i = len - 1; i >= 0; i--) f[i] = i % k === k - 1 || i === len - 1 ? src[o + i * step] : pick(f[i + 1], src[o + i * step]);
    for (let i = 0; i < len; i++) {
      const a = Math.max(0, i - R);
      const b = Math.min(len - 1, i + R);
      // [a, b] spans at most two blocks: the suffix of a's block and the prefix of b's.
      out[o + i * step] = Math.floor(a / k) === Math.floor(b / k) ? (a % k === 0 ? g[b] : rangeOf(src, o, step, a, b, max)) : pick(f[a], g[b]);
    }
  }
  return out;
}

/** The extreme of a short run (inside one block of slideExtreme). */
function rangeOf(src: Float32Array, o: number, step: number, a: number, b: number, max: boolean): number {
  let v = src[o + a * step];
  for (let i = a + 1; i <= b; i++) v = max ? Math.max(v, src[o + i * step]) : Math.min(v, src[o + i * step]);
  return v;
}

/**
 * How well a logo drawn on its own background reads (treatment "none": no
 * plate, so no outline against one). Measured, never assumed: a print
 * photographed in dim light is grey on grey, an orange mark on its white card
 * is 2.4:1 however it is drawn.
 *
 * The contrast across the image's edges, where the mark meets what is around
 * it: at every pixel on an edge (its softened 5×5 window's luminance ratio at
 * least 1.25, above sensor grain, and the pixel itself in the middle half of
 * that window's range), the WCAG ratio of the darkest and lightest within
 * about 1% of the image, each a 3-pixel mean along a row or a column (a thin
 * stroke keeps its colour, grain does not count, a glow's soft edge reaches the
 * background beyond it); the median of those. Local, so a designed gradient or
 * a pastel illustration behind a navy mark does not count as the mark's own
 * colour; a mark with no edge that clears the grain reads 1.
 */
export function ownLegibility(img: Rgba): number {
  const { width: w, height: h, data } = img;
  if (!w || !h) return 1;
  const n = w * h;
  const bg = borderColour(img).rgb;
  // Luminance, transparency over the logo's own background.
  const L = new Float32Array(n);
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    const a = data[i + 3];
    if (a === 255) L[p] = 0.2126 * LIN[data[i]] + 0.7152 * LIN[data[i + 1]] + 0.0722 * LIN[data[i + 2]];
    else {
      const k = a / 255;
      L[p] = lum(
        Math.round(data[i] * k + bg[0] * (1 - k)),
        Math.round(data[i + 1] * k + bg[1] * (1 - k)),
        Math.round(data[i + 2] * k + bg[2] * (1 - k)),
      );
    }
  }
  // Softened by a 3×3 box (separable; at the image's edge, over the pixels inside it).
  const rows = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let x = 0; x < w; x++) {
      const l = x > 0 ? 1 : 0;
      const r = x < w - 1 ? 1 : 0;
      rows[o + x] = (L[o + x] + (l ? L[o + x - 1] : 0) + (r ? L[o + x + 1] : 0)) / (1 + l + r);
    }
  }
  const soft = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    const u = y > 0 ? 1 : 0;
    const d = y < h - 1 ? 1 : 0;
    for (let x = 0, p = y * w; x < w; x++, p++) soft[p] = (rows[p] + (u ? rows[p - w] : 0) + (d ? rows[p + w] : 0)) / (1 + u + d);
  }
  // 5×5 window minimum and maximum of the softened image, separable: where the edges are.
  const R = 2;
  const rowMin = new Float32Array(n);
  const rowMax = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let x = 0; x < w; x++) {
      let lo = Infinity;
      let hi = -Infinity;
      const x1 = Math.min(w - 1, x + R);
      for (let xx = Math.max(0, x - R); xx <= x1; xx++) {
        const v = soft[o + xx];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      rowMin[o + x] = lo;
      rowMax[o + x] = hi;
    }
  }
  // What each edge separates, measured wider and sharper: a 3-pixel mean along each axis (a 1 px
  // stroke keeps its own colour along its length, grain is averaged), its darkest and lightest within
  // about 1% of the image (across a glow or a shadow to the background beyond it).
  const along = (dx: number, dy: number) => {
    const out = new Float32Array(n);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        const a = x - dx >= 0 && y - dy >= 0 ? p - dy * w - dx : p;
        const b = x + dx < w && y + dy < h ? p + dy * w + dx : p;
        out[p] = (L[a] + L[p] + L[b]) / 3;
      }
    return out;
  };
  const hz = along(1, 0);
  const vt = along(0, 1);
  const dark = new Float32Array(n);
  const lite = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    dark[p] = Math.min(hz[p], vt[p]);
    lite[p] = Math.max(hz[p], vt[p]);
  }
  const R2 = Math.max(R, Math.round(Math.max(w, h) / 100));
  const wideMin = slideExtreme(slideExtreme(dark, w, h, R2, false, true), w, h, R2, false, false);
  const wideMax = slideExtreme(slideExtreme(lite, w, h, R2, true, true), w, h, R2, true, false);
  const ratios = new Float32Array(n);
  let m = 0;
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - R);
    const y1 = Math.min(h - 1, y + R);
    for (let x = 0; x < w; x++) {
      let lo = Infinity;
      let hi = -Infinity;
      for (let yy = y0; yy <= y1; yy++) {
        const q = yy * w + x;
        if (rowMin[q] < lo) lo = rowMin[q];
        if (rowMax[q] > hi) hi = rowMax[q];
      }
      const r = (hi + 0.05) / (lo + 0.05);
      if (r < 1.25) continue;
      // Only on the edge itself (the pixel halfway between its window's two sides), where the window spans both.
      const v = soft[y * w + x];
      if (v > lo + (hi - lo) * 0.25 && v < hi - (hi - lo) * 0.25) ratios[m++] = (wideMax[y * w + x] + 0.05) / (wideMin[y * w + x] + 0.05);
    }
  }
  if (m < Math.max(4, n * 0.0005)) return 1;
  const sorted = ratios.subarray(0, m).sort();
  return Math.round(sorted[m >> 1] * 100) / 100;
}

/**
 * A fitted background surface (backgroundModel's grid) in full light: the
 * mean colour at its 95th percentile of brightness, and how far its light
 * falls off (1 − 5th / 95th percentile).
 */
function lightOf(grid: Uint8ClampedArray): { lit: [number, number, number]; range: number } {
  const hist = new Int32Array(766);
  for (let o = 0; o < grid.length; o += 3) hist[grid[o] + grid[o + 1] + grid[o + 2]]++;
  const total = grid.length / 3;
  let seen = 0;
  let lo = -1;
  let hi = 765;
  for (let b = 0; b < 766; b++) {
    seen += hist[b];
    if (lo < 0 && seen >= total * 0.05) lo = b;
    if (seen >= total * 0.95) {
      hi = b;
      break;
    }
  }
  const acc = [0, 0, 0, 0];
  for (let o = 0; o < grid.length; o += 3)
    if (grid[o] + grid[o + 1] + grid[o + 2] === hi) {
      acc[0] += grid[o];
      acc[1] += grid[o + 1];
      acc[2] += grid[o + 2];
      acc[3]++;
    }
  const lit = [0, 1, 2].map((c) => Math.round(acc[c] / Math.max(1, acc[3]))) as [number, number, number];
  return { lit, range: 1 - Math.max(0, lo) / Math.max(1, hi) };
}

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
 * any logo of a sensible size stays. `keepInk` also keeps a small island with
 * a solid core (at least 5 px, two of them nearly opaque): on a relit print a
 * speck of grain is faint, a printed dot (the "·" between two words) is not.
 */
export function despeckle(img: Rgba, keepInk = false): number {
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
    if (!big && keepInk && comp.length >= 5 && comp.filter((p) => data[p * 4 + 3] >= 200).length >= 2) continue;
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

// MARK: - A camera photo, or a designed file

/**
 * The kinds of file a logo arrives as. Lossless ones (PNG, GIF, BMP, SVG, a
 * lossless WebP) are made by software, never by a camera: they are never
 * cleaned as a photographed print, whatever their pixels look like.
 */
export type LogoFileFormat = "png" | "jpeg" | "webp" | "webp-lossless" | "gif" | "bmp" | "svg" | "heic" | "avif" | "other";

/** What a file's own bytes say about where it came from, read before it is decoded or re-encoded. */
export type LogoOrigin = {
  format: LogoFileFormat;
  /**
   * Camera evidence in the file itself: "exif" (a camera's make or model, an exposure time, an
   * f-number, an ISO, a focal length or a lens), "turned" (an EXIF orientation other than 1: a
   * sensor held sideways; a design tool never writes one) or "heic" (the iPhone camera's own format).
   */
  camera?: "exif" | "turned" | "heic";
};

/** Why a logo was or was not taken for a camera photo (photoEvidence). */
export type CameraEvidence = {
  photo: boolean;
  why: "no-origin" | "lossless" | "exif" | "turned" | "heic" | "sensor-noise" | "no-sensor-noise";
  /** The sensor noise measured (sensorNoise), when it was the deciding evidence. */
  noise?: number;
};

const LOSSY_FORMATS = new Set<LogoFileFormat>(["jpeg", "webp", "heic", "avif"]);

/** The camera tags in a TIFF structure (EXIF) at `t`, within `end`. Never throws on a broken one. */
function exifCamera(b: Uint8Array, t: number, end: number): LogoOrigin["camera"] {
  if (t + 8 > end) return undefined;
  const le = b[t] === 0x49 && b[t + 1] === 0x49;
  if (!le && !(b[t] === 0x4d && b[t + 1] === 0x4d)) return undefined;
  const u16 = (o: number) => (t + o + 2 > end ? -1 : le ? b[t + o] | (b[t + o + 1] << 8) : (b[t + o] << 8) | b[t + o + 1]);
  const u32 = (o: number) => (t + o + 4 > end ? -1 : le ? (b[t + o] | (b[t + o + 1] << 8) | (b[t + o + 2] << 16) | (b[t + o + 3] << 24)) >>> 0 : ((b[t + o] << 24) | (b[t + o + 1] << 16) | (b[t + o + 2] << 8) | b[t + o + 3]) >>> 0);
  // ASCII: at least one letter or digit (an empty Make, or spaces, says nothing).
  const text = (e: number) => {
    const n = u32(e + 4);
    if (n < 2 || n > 256) return false;
    const at = n <= 4 ? e + 8 : u32(e + 8);
    if (at < 0 || t + at + n > end) return false;
    for (let k = 0; k < n; k++) if (/[A-Za-z0-9]/.test(String.fromCharCode(b[t + at + k]))) return true;
    return false;
  };
  // A rational (or an integer) that is not zero.
  const nonZero = (e: number) => {
    const type = u16(e + 2);
    if (type === 3) return u16(e + 8) > 0;
    if (type === 4) return u32(e + 8) > 0;
    if (type === 5 || type === 10) {
      const at = u32(e + 8);
      return at >= 0 && u32(at) > 0 && u32(at + 4) > 0;
    }
    return false;
  };
  let turned = false;
  let exifIfd = -1;
  const walk = (ifd: number, tags: Record<number, (e: number) => boolean>): boolean => {
    const n = u16(ifd);
    if (n < 0 || n > 512) return false;
    for (let k = 0; k < n; k++) {
      const e = ifd + 2 + k * 12;
      const tag = u16(e);
      if (tag < 0) return false;
      if (tags[tag]?.(e)) return true;
    }
    return false;
  };
  const camera = walk(u32(4), {
    0x010f: text, // Make
    0x0110: text, // Model
    0x0112: (e) => {
      const v = u16(e + 8);
      turned = v >= 2 && v <= 8;
      return false;
    },
    0x8769: (e) => {
      exifIfd = u32(e + 8);
      return false;
    },
  });
  if (camera) return "exif";
  if (exifIfd > 0 && walk(exifIfd, { 0x829a: nonZero, 0x829d: nonZero, 0x8827: nonZero, 0x920a: nonZero, 0xa434: text })) return "exif";
  return turned ? "turned" : undefined;
}

/**
 * Where a logo file came from, from its own bytes (the first 128 KB are
 * enough: EXIF sits before the image data). Pure, never throws.
 */
export function logoOrigin(b: Uint8Array): LogoOrigin {
  try {
    const ascii = (i: number, s: string) => i + s.length <= b.length && [...s].every((ch, k) => b[i + k] === ch.charCodeAt(0));
    if (b.length >= 8 && b[0] === 0x89 && ascii(1, "PNG")) return { format: "png" };
    if (ascii(0, "GIF8")) return { format: "gif" };
    if (ascii(0, "BM")) return { format: "bmp" };
    if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
      let i = 2;
      while (i + 4 <= b.length && b[i] === 0xff) {
        const marker = b[i + 1];
        if (marker === 0xff) {
          i++;
          continue;
        }
        const len = (b[i + 2] << 8) | b[i + 3];
        if (marker === 0xda || len < 2) break; // the image data: no more headers
        if (marker === 0xe1 && ascii(i + 4, "Exif\0\0")) {
          const camera = exifCamera(b, i + 10, Math.min(b.length, i + 2 + len));
          if (camera) return { format: "jpeg", camera };
        }
        i += 2 + len;
      }
      return { format: "jpeg" };
    }
    if (ascii(0, "RIFF") && ascii(8, "WEBP")) {
      let format: LogoFileFormat = "webp";
      let camera: LogoOrigin["camera"];
      for (let i = 12; i + 8 <= b.length; ) {
        const size = (b[i + 4] | (b[i + 5] << 8) | (b[i + 6] << 16) | (b[i + 7] << 24)) >>> 0;
        if (ascii(i, "VP8L")) format = "webp-lossless";
        if (ascii(i, "EXIF")) camera = exifCamera(b, ascii(i + 8, "Exif\0\0") ? i + 14 : i + 8, Math.min(b.length, i + 8 + size));
        i += 8 + size + (size & 1);
      }
      return format === "webp" && camera ? { format, camera } : { format };
    }
    if (ascii(4, "ftyp")) {
      const brand = String.fromCharCode(...b.subarray(8, 12));
      if (/^(avif|avis)$/.test(brand)) return { format: "avif" };
      if (/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(brand)) return { format: "heic", camera: "heic" };
    }
    const head = new TextDecoder().decode(b.subarray(0, Math.min(b.length, 4096)));
    if (/<svg[\s>]/i.test(head)) return { format: "svg" };
  } catch {
    // A broken header says nothing: a designed file.
  }
  return { format: "other" };
}

/**
 * Sensor noise: the mean absolute difference between a pixel's brightness
 * and its four neighbours', over the flat parts of the image away from any
 * edge or gradient (a 3×3 blur of it is flat over 7×7). A camera's noise
 * survives the phone's JPEG and the scale to NORMALISED_SIDE; an exported
 * design's flat and gradient areas compress to (almost) exactly their colour.
 * Measured 2026-12-04 at NORMALISED_SIDE: 25 designed JPEGs of the reviews
 * 0.01-0.11 (a designed paper texture 0.31, a dithered gradient saved at
 * quality 100 0.34); synthetic phone photos of prints 0.37-1.5; the test
 * week's real photo 0.21 (it carries its EXIF orientation instead). 0 when
 * too little of the image is flat to tell.
 */
export function sensorNoise(img: Rgba): number {
  const { width: w, height: h, data } = img;
  if (w < 16 || h < 16) return 0;
  const Y = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) Y[p] = data[p * 4 + 3] === 255 ? 0.299 * data[p * 4] + 0.587 * data[p * 4 + 1] + 0.114 * data[p * 4 + 2] : NaN;
  // 3×3 box blur, separable.
  const row = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 1; x < w - 1; x++) row[y * w + x] = Y[y * w + x - 1] + Y[y * w + x] + Y[y * w + x + 1];
  const B = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) B[y * w + x] = (row[(y - 1) * w + x] + row[y * w + x] + row[(y + 1) * w + x]) / 9;
  let sum = 0;
  let n = 0;
  for (let y = 4; y < h - 4; y++)
    for (let x = 4; x < w - 4; x++) {
      const p = y * w + x;
      const [l, r, u, d] = [B[p - 3], B[p + 3], B[p - 3 * w], B[p + 3 * w]];
      // NaN (a transparent pixel nearby) fails both tests.
      if (!(Math.abs(l + r + u + d - 4 * B[p]) <= 2) || !(Math.hypot(r - l, d - u) <= 12)) continue;
      const res = Y[p] - (Y[p - 1] + Y[p + 1] + Y[p - w] + Y[p + w]) / 4;
      if (Number.isNaN(res)) continue;
      sum += Math.abs(res);
      n++;
    }
  return n >= 2000 && n >= w * h * 0.02 ? Math.round((sum / n) * 1000) / 1000 : 0;
}

/** Sensor noise from this on, in a lossy file without camera tags, counts as a camera's (sensorNoise). */
export const SENSOR_NOISE_MIN = 0.35;

/**
 * Is this logo a camera photo? Only then may it be cleaned as a photographed
 * print (cleanPaperPhoto, sheetOnTable) or scored as one: everything else is
 * a designed file, drawn as designed. Positive evidence only:
 *   no origin given              designed (nothing says otherwise)
 *   PNG, GIF, BMP, SVG, lossless  designed, always: no camera writes one
 *   camera tags, a turned sensor  photo
 *   or the iPhone's HEIC
 *   JPEG, lossy WebP or AVIF      photo only with sensor noise (sensorNoise
 *   without camera tags           ≥ SENSOR_NOISE_MIN): a message app strips
 *                                 the tags, never the noise
 * cleanPaperPhoto's own evidence (paper, a shadow with a penumbra, a table at
 * the margin) is still needed after this: a camera photo of a screen, a sign
 * or a designed card is not a print.
 */
export function photoEvidence(origin: LogoOrigin | undefined, img: Rgba): CameraEvidence {
  if (!origin) return { photo: false, why: "no-origin" };
  if (!LOSSY_FORMATS.has(origin.format)) return { photo: false, why: "lossless" };
  if (origin.camera) return { photo: true, why: origin.camera };
  const noise = sensorNoise(img);
  return noise >= SENSOR_NOISE_MIN ? { photo: true, why: "sensor-noise", noise } : { photo: false, why: "no-sensor-noise", noise };
}

// MARK: - A photographed print

/** What cleanPaperPhoto made of a photographed print. */
export type PaperPhoto = {
  /** The cut-out mark, the size of the input: paper, shade and table transparent, the mark's edge un-blended. */
  image: Rgba;
  /** The paper in full light, exposed as a well-lit sheet: what every background pixel became before it was removed. */
  paper: [number, number, number];
  /** Noise left on the relit paper (RMS RGB distance). */
  noise: number;
  /** How far the light falls off across the lit paper (0 even, 0.4 a strong vignette). */
  lightRange: number;
  /** Background surfaces found: the lit paper, a shadow on it, what lies beyond its edge. */
  regions: number;
};

/** More background surfaces than this: a pattern or an illustration, not a sheet of paper. */
const PAPER_MAX_REGIONS = 12;

/**
 * How crisp the boundary between background surfaces `a` and `b` is. Along
 * rows and columns (every other one), each crossing from one to the other
 * within 14 px whose brightness changes one way and by at least 15: the
 * largest one-pixel step as a share of the whole change. The median of them,
 * or null with fewer than 8 crossings. A shadow on paper has a penumbra (0.2
 * to 0.3); the edge of a designed band or panel, or of a sheet against the
 * table, is crisp (0.5 and up, also after JPEG).
 */
function boundarySharpness(img: Rgba, label: Int8Array, a: number, b: number): number | null {
  const { width: w, height: h, data } = img;
  const Y = (p: number) => data[p * 4] + data[p * 4 + 1] + data[p * 4 + 2];
  const shares: number[] = [];
  for (const rows of [true, false]) {
    const lines = rows ? h : w;
    const len = rows ? w : h;
    const at = (i: number, t: number) => (rows ? i * w + t : t * w + i);
    for (let i = 0; i < lines; i += 2) {
      let last = -1;
      let lastLabel = -1;
      for (let t = 0; t < len; t++) {
        const l = label[at(i, t)];
        if (l < 0) continue;
        if (last >= 0 && t - last <= 14 && ((l === a && lastLabel === b) || (l === b && lastLabel === a))) {
          const change = Y(at(i, t)) - Y(at(i, last));
          let one = true;
          let top = 0;
          for (let u = last + 1; u <= t; u++) {
            const d = Y(at(i, u)) - Y(at(i, u - 1));
            if (d * Math.sign(change) < -12) one = false;
            top = Math.max(top, Math.abs(d));
          }
          if (one && Math.abs(change) >= 45) shares.push(top / Math.abs(change));
        }
        last = t;
        lastLabel = l;
      }
    }
  }
  if (shares.length < 8) return null;
  shares.sort((x, y) => x - y);
  return shares[shares.length >> 1];
}

/**
 * Share of surface `l`'s boundary (its pixels beside another label, inside
 * the image) that lies on its busiest 3-row band plus its busiest 3-column
 * band: near 1 for a designed band, panel or split (and an L of them), low
 * for the slanted edge of a photographed sheet.
 */
function axisBoundaryShare(label: Int8Array, w: number, h: number, l: number): number {
  const rows = new Int32Array(h);
  const cols = new Int32Array(w);
  let all = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (label[p] !== l) continue;
      if ((x > 0 && label[p - 1] !== l) || (x < w - 1 && label[p + 1] !== l) || (y > 0 && label[p - w] !== l) || (y < h - 1 && label[p + w] !== l)) {
        rows[y]++;
        cols[x]++;
        all++;
      }
    }
  if (!all) return 0;
  const band = (c: Int32Array) => {
    let best = 0;
    for (let i = 0; i < c.length; i++) best = Math.max(best, c[i] + (c[i - 1] ?? 0) + (c[i + 1] ?? 0));
    return best;
  };
  return Math.min(1, (band(rows) + band(cols)) / all);
}

/**
 * Whether the opaque box `v` of `cut` has four straight sides along the
 * image's axes: over the middle 80% of each side, the first opaque pixel in
 * from it lies within 2 px (10th to 90th percentile) everywhere. A designed
 * card exported on a page; a sheet photographed on a desk is never that
 * square to the frame (it is turned, and perspective bends its sides).
 */
function axisAlignedBox(cut: Rgba, v: Rect): boolean {
  const { width: w, data } = cut;
  const opaque = (x: number, y: number) => data[(y * w + x) * 4 + 3] >= 128;
  const spread = (side: 0 | 1 | 2 | 3) => {
    const along = side < 2 ? v.w : v.h;
    const across = side < 2 ? v.h : v.w;
    const at: number[] = [];
    for (let i = Math.floor(along * 0.1); i < Math.ceil(along * 0.9); i++) {
      let d = 0;
      for (; d < across; d++) {
        const [x, y] = side === 0 ? [v.x + i, v.y + d] : side === 1 ? [v.x + i, v.y + v.h - 1 - d] : side === 2 ? [v.x + d, v.y + i] : [v.x + v.w - 1 - d, v.y + i];
        if (opaque(x, y)) break;
      }
      at.push(d);
    }
    at.sort((a, b) => a - b);
    return at[Math.floor(at.length * 0.9)] - at[Math.floor(at.length * 0.1)];
  };
  return ([0, 1, 2, 3] as const).every((side) => spread(side) <= 2);
}

/** A 3×3 box blur, edges clamped: 3 floats a pixel. */
function blur3(img: Rgba): Float32Array {
  const { width: w, height: h, data } = img;
  const n = w * h;
  const tmp = new Float32Array(n * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const l = (x > 0 ? p - 1 : p) * 4;
      const r = (x < w - 1 ? p + 1 : p) * 4;
      const i = p * 4;
      for (let c = 0; c < 3; c++) tmp[p * 3 + c] = (data[l + c] + data[i + c] + data[r + c]) / 3;
    }
  const out = new Float32Array(n * 3);
  for (let y = 0; y < h; y++) {
    const u = (y > 0 ? y - 1 : y) * w;
    const d = (y < h - 1 ? y + 1 : y) * w;
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 3;
      const a = (u + x) * 3;
      const b = (d + x) * 3;
      for (let c = 0; c < 3; c++) out[o + c] = (tmp[a + c] + tmp[o + c] + tmp[b + c]) / 3;
    }
  }
  return out;
}

/**
 * Clears the visible shapes at the image border that are at most `depth` px
 * deep or at most `small` px in all (the paper's edge, a sliver of the table
 * beyond it, grain where the paper's corner meets the table). Returns false,
 * clearing nothing, when a larger shape reaches deeper: a mark cut off by the
 * photo, or a surface that was not understood.
 */
function clearBorderSlivers(img: Rgba, depth: number, small: number): boolean {
  const { width: w, height: h, data } = img;
  const n = w * h;
  const seen = new Uint8Array(n);
  const border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  const slivers: number[][] = [];
  for (const s of border) {
    if (seen[s] || data[s * 4 + 3] < 16) continue;
    const comp: number[] = [];
    const stack = [s];
    seen[s] = 1;
    let deep = 0;
    while (stack.length) {
      const p = stack.pop()!;
      comp.push(p);
      const x = p % w;
      const y = (p - x) / w;
      deep = Math.max(deep, Math.min(x, y, w - 1 - x, h - 1 - y));
      if (deep > depth && comp.length > small) return false;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if ((!dx && !dy) || xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = yy * w + xx;
          if (seen[q] || data[q * 4 + 3] < 16) continue;
          seen[q] = 1;
          stack.push(q);
        }
    }
    slivers.push(comp);
  }
  for (const comp of slivers) for (const p of comp) data[p * 4 + 3] = 0;
  return true;
}

/**
 * Drops the stray bits a photo leaves (grain where the paper's corner met the
 * table, a crumb): shapes under 0.5% of what is visible that lie away from
 * the logo (beyond 5% of the image's size from the box of its larger
 * shapes). The dot of an "i" or a small "®" sits by the mark and stays.
 */
function dropStrays(img: Rgba): number {
  const { width: w, height: h, data } = img;
  const n = w * h;
  const comp = new Int32Array(n).fill(-1);
  const sizes: number[] = [];
  const boxes: number[][] = [];
  const stack: number[] = [];
  for (let s = 0; s < n; s++) {
    if (comp[s] >= 0 || data[s * 4 + 3] < 16) continue;
    const id = sizes.length;
    const b = [w, h, -1, -1];
    let size = 0;
    comp[s] = id;
    stack.push(s);
    while (stack.length) {
      const p = stack.pop()!;
      size++;
      const x = p % w;
      const y = (p - x) / w;
      if (x < b[0]) b[0] = x;
      if (y < b[1]) b[1] = y;
      if (x > b[2]) b[2] = x;
      if (y > b[3]) b[3] = y;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if ((!dx && !dy) || xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = yy * w + xx;
          if (comp[q] >= 0 || data[q * 4 + 3] < 16) continue;
          comp[q] = id;
          stack.push(q);
        }
    }
    sizes.push(size);
    boxes.push(b);
  }
  const total = sizes.reduce((a, b) => a + b, 0);
  const big = (i: number) => sizes[i] >= total * 0.005;
  const m = Math.round(Math.max(w, h) * 0.05);
  const B = [w, h, -1, -1];
  sizes.forEach((_, i) => {
    if (!big(i)) return;
    B[0] = Math.min(B[0], boxes[i][0] - m);
    B[1] = Math.min(B[1], boxes[i][1] - m);
    B[2] = Math.max(B[2], boxes[i][2] + m);
    B[3] = Math.max(B[3], boxes[i][3] + m);
  });
  if (B[2] < 0) return 0;
  const drop = sizes.map((_, i) => !big(i) && (boxes[i][2] < B[0] || boxes[i][0] > B[2] || boxes[i][3] < B[1] || boxes[i][1] > B[3]));
  let dropped = 0;
  for (let p = 0; p < n; p++)
    if (comp[p] >= 0 && drop[comp[p]]) {
      data[p * 4 + 3] = 0;
      dropped++;
    }
  return dropped;
}

/**
 * A logo printed on paper and photographed with a phone. The paper is lit
 * unevenly (a vignette, a lamp from one side), a shadow may fall across it,
 * soft or hard, and beyond its edge lies the table. None of that is one
 * colour, so removeBackground's flood cannot take it: such a logo used to be
 * drawn as it came, a grey-shadowed paper card, and scored "great".
 *
 * The background is found as what it physically is, smooth surfaces that
 * touch the border, and the light on it is undone before it is removed
 * (flat-field correction, as document scanners and phone "scan" modes do it,
 * but one surface at a time, so a hard shadow's two sides are never averaged
 * into each other):
 *
 *   surfaces  the lightly blurred image is split into smooth regions:
 *             neighbours are linked when they differ by less than a step
 *             learned from the grain, and never across an edge (a slanted
 *             letter's anti-aliased edge changes only a little from pixel to
 *             pixel along it, and would lead a region into the mark).
 *             Regions touching the border are the background.
 *   light     each region's light is its local mean over its own pixels;
 *             under the mark it is carried in from the nearest background. A
 *             shape the mark encloses (a counter, the mark's own fill) takes
 *             the light of the side most of it lies on, so a hard shadow's
 *             edge runs on through the mark where the image shows it. Where
 *             two regions meet across a hard edge (a shadow's, the paper's)
 *             the pixels between, a blend of the two, are background too.
 *   evidence  it acts only on a photographed print: the brightest region is
 *             paper (light, nearly grey, at least 5% of the image); every
 *             other one is that paper in less light or a neutral surface
 *             beyond its edge (the same chromaticity, at least 12% of its
 *             brightness); where the paper's light falls off its colour stays
 *             (light dims paper, a designed teal-to-white gradient changes
 *             hue); a surface meeting the paper along a crisp edge (no
 *             penumbra) is a table only at the margin along a slanted edge,
 *             never a band deep into the image or square to it; the light really varies or there is a shadow or a table;
 *             and the paper carries sensor or JPEG grain. A designed
 *             gradient, a coloured illustration or a pattern behind the mark
 *             fails one of these and is left as it was designed.
 *   relight   every pixel is divided by its light and multiplied by the paper
 *             in full light: the background becomes one flat colour, and the
 *             mark its printed colour again, in the shadow too.
 *   remove    the flat paper goes with removeBackground (the edge un-blended:
 *             no halo), specks with despeckle, slivers of the paper's edge
 *             left along the image border are cleared, and stray bits away
 *             from the logo dropped. A deeper shape at the border, or paper
 *             left behind, means no. What is left is exposed as if the sheet
 *             had been well lit (a dim room's print gets its inks back).
 *
 * Returns null whenever it is not certain: the caller keeps the logo as it is
 * and scores it honestly. Not deskewed: a print photographed at an angle keeps
 * its angle (a wrong guess would tilt a straight logo).
 */
/**
 * What cleanPaperPhoto saw, also when it said no. `photoLike`: paper with
 * sensor grain and a second surface that is the paper in less light or a
 * textured table, under light that is not even (what a design does not show),
 * whether or not it was then cleaned.
 */
export type PaperTrace = { reason?: string; grain?: number; drift?: number; regions?: number; paper?: boolean; lightRange?: number; photoLike?: boolean };

export function cleanPaperPhoto(img: Rgba, trace?: PaperTrace, opts: { table?: boolean; evidenceOnly?: boolean } = {}): PaperPhoto | null {
  const no = (reason: string) => {
    if (trace) trace.reason = reason;
    return null;
  };
  const { width: w, height: h, data } = img;
  const n = w * h;
  if (w < 48 || h < 48) return no("too small");
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return no("has transparency");
  const S = blur3(img);
  const step = (p: number, q: number) => Math.max(Math.abs(S[p * 3] - S[q * 3]), Math.abs(S[p * 3 + 1] - S[q * 3 + 1]), Math.abs(S[p * 3 + 2] - S[q * 3 + 2]));

  // 1. Surfaces. The step that is only grain: the median step between neighbours (a print is mostly paper).
  const stride = Math.max(1, Math.floor(n / 40_000));
  const steps = new Float64Array(Math.ceil(n / stride));
  let ns = 0;
  for (let p = 0; p < n - 1; p += stride) if (p % w < w - 1) steps[ns++] = step(p, p + 1);
  const sortedSteps = steps.subarray(0, ns).sort();
  const tau = Math.max(5, Math.min(20, sortedSteps[ns >> 1] * 3 + 3));
  const edge = new Uint8Array(n);
  const lim = 2 * tau;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const l = (x > 0 ? p - 1 : p) * 3;
      const r = (x < w - 1 ? p + 1 : p) * 3;
      const u = (y > 0 ? p - w : p) * 3;
      const d = (y < h - 1 ? p + w : p) * 3;
      // g / 2 > tau, g the largest channel difference across it, either way.
      let e = 0;
      for (let c = 0; c < 3; c++) {
        const a = S[r + c] - S[l + c];
        const b = S[d + c] - S[u + c];
        if (a > lim || -a > lim || b > lim || -b > lim) {
          e = 1;
          break;
        }
      }
      edge[p] = e;
    }
  const parent = new Int32Array(n);
  for (let p = 0; p < n; p++) parent[p] = p;
  const find = (p: number) => {
    while (parent[p] !== p) {
      parent[p] = parent[parent[p]];
      p = parent[p];
    }
    return p;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra < rb) parent[rb] = ra;
    else if (rb < ra) parent[ra] = rb;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (edge[p]) continue;
      if (x < w - 1 && !edge[p + 1] && step(p, p + 1) <= tau) union(p, p + 1);
      if (y < h - 1 && !edge[p + w] && step(p, p + w) <= tau) union(p, p + w);
    }
  const root = new Int32Array(n);
  const area = new Int32Array(n);
  for (let p = 0; p < n; p++) area[(root[p] = find(p))]++;
  const touches = new Uint8Array(n);
  for (let x = 0; x < w; x++) touches[root[x]] = touches[root[(h - 1) * w + x]] = 1;
  for (let y = 0; y < h; y++) touches[root[y * w]] = touches[root[y * w + w - 1]] = 1;
  const minArea = Math.max(64, n * 0.002);
  const surfaces: number[] = [];
  for (let p = 0; p < n; p++) if (root[p] === p && touches[p] && area[p] >= minArea) surfaces.push(p);
  if (trace) trace.regions = surfaces.length;
  if (!surfaces.length || surfaces.length > PAPER_MAX_REGIONS) return no(`${surfaces.length} background surfaces`);
  surfaces.sort((a, b) => area[b] - area[a]);
  const k = surfaces.length;
  const labelOf = new Int8Array(n).fill(-1);
  surfaces.forEach((r, i) => (labelOf[r] = i));
  const label = new Int8Array(n);
  // How deep into the image each surface reaches (a sliver along the border is the table's edge).
  const depth = new Int32Array(k);
  for (let y = 0, p = 0; y < h; y++)
    for (let x = 0; x < w; x++, p++) {
      const l = (label[p] = labelOf[root[p]]);
      if (l >= 0) depth[l] = Math.max(depth[l], Math.min(x, y, w - 1 - x, h - 1 - y));
    }

  // 2. Evidence that needs no light map (cheap: most designed backgrounds stop here).
  const st = new Float64Array(k * 4);
  for (let p = 0; p < n; p++) {
    const l = label[p];
    if (l < 0) continue;
    st[l * 4] += S[p * 3];
    st[l * 4 + 1] += S[p * 3 + 1];
    st[l * 4 + 2] += S[p * 3 + 2];
    st[l * 4 + 3]++;
  }
  const surface = Array.from({ length: k }, (_, l) => {
    const c = [0, 1, 2].map((i) => st[l * 4 + i] / st[l * 4 + 3]);
    const max = Math.max(...c);
    const sum = Math.max(1, c[0] + c[1] + c[2]);
    return { share: st[l * 4 + 3] / n, bright: max, chroma: (max - Math.min(...c)) / Math.max(1, max), chrom: c.map((v) => v / sum) };
  });
  let lit = -1;
  surface.forEach((s, l) => {
    if (s.share >= 0.05 && s.bright >= 100 && s.chroma <= 0.2 && (lit < 0 || s.bright > surface[lit].bright)) lit = l;
  });
  if (lit < 0) return no("no paper: no large, light, nearly grey surface");
  if (trace) trace.paper = true;
  // A second surface is what a design cannot fake: the paper in a shadow, or the table beyond its edge
  // (cut away by the caller: `table`). One surface whose light falls off smoothly is a vignette or a
  // designed gradient or glow; however it was saved (a dithered PNG, a JPEG), its grain proves nothing.
  if (k + (opts.table ? 1 : 0) < 2) return no("one surface: no shadow, no table (a vignette or a designed gradient)");
  // A sliver along the border that is neither (the table's edge, the paper's drop shadow on it) is
  // allowed only around a sheet whose table was cut away.
  const sliver = Math.max(4, Math.round(Math.min(w, h) * 0.03));

  // 3. Light: each surface's local mean (5×5 over the blurred image), its own pixels only. Where the
  // whole window is one surface (most of it) the mean is a box sum, from summed-area tables.
  const F = new Float32Array(n * 3);
  {
    // Row sums of 5 (clamped at the image's edge): the blurred colour, and the label (+1) and its square.
    const H = new Float32Array(n * 3);
    const Hv = new Int32Array(n);
    const Hv2 = new Int32Array(n);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        let s0 = 0;
        let s1 = 0;
        let s2 = 0;
        let v1 = 0;
        let v2 = 0;
        for (let xx = Math.max(0, x - 2), x1 = Math.min(w - 1, x + 2); xx <= x1; xx++) {
          const q = y * w + xx;
          s0 += S[q * 3];
          s1 += S[q * 3 + 1];
          s2 += S[q * 3 + 2];
          const v = label[q] + 1;
          v1 += v;
          v2 += v * v;
        }
        H[p * 3] = s0;
        H[p * 3 + 1] = s1;
        H[p * 3 + 2] = s2;
        Hv[p] = v1;
        Hv2[p] = v2;
      }
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - 2);
      const y1 = Math.min(h - 1, y + 2);
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        const l = label[p];
        if (l < 0) continue;
        const x0 = Math.max(0, x - 2);
        const x1 = Math.min(w - 1, x + 2);
        const cnt = (x1 - x0 + 1) * (y1 - y0 + 1);
        const v = l + 1;
        let v1 = 0;
        let v2 = 0;
        for (let yy = y0; yy <= y1; yy++) {
          v1 += Hv[yy * w + x];
          v2 += Hv2[yy * w + x];
        }
        // The whole window is this surface (the sum and the sum of squares of its labels say so).
        if (v1 === cnt * v && v2 === cnt * v * v) {
          let s0 = 0;
          let s1 = 0;
          let s2 = 0;
          for (let yy = y0; yy <= y1; yy++) {
            const q = (yy * w + x) * 3;
            s0 += H[q];
            s1 += H[q + 1];
            s2 += H[q + 2];
          }
          F[p * 3] = s0 / cnt;
          F[p * 3 + 1] = s1 / cnt;
          F[p * 3 + 2] = s2 / cnt;
          continue;
        }
        let s0 = 0;
        let s1 = 0;
        let s2 = 0;
        let c = 0;
        for (let yy = y0; yy <= y1; yy++)
          for (let xx = x0; xx <= x1; xx++) {
            const q = yy * w + xx;
            if (label[q] !== l) continue;
            s0 += S[q * 3];
            s1 += S[q * 3 + 1];
            s2 += S[q * 3 + 2];
            c++;
          }
        F[p * 3] = s0 / c;
        F[p * 3 + 1] = s1 / c;
        F[p * 3 + 2] = s2 / c;
      }
    }
  }
  // The grain: what is left of the surfaces around their light (in all, and on each surface).
  let res = 0;
  let cnt = 0;
  const own = new Float64Array(k * 2);
  for (let p = 0; p < n; p += 3)
    if (label[p] >= 0) {
      const e = (data[p * 4] - F[p * 3]) ** 2 + (data[p * 4 + 1] - F[p * 3 + 1]) ** 2 + (data[p * 4 + 2] - F[p * 3 + 2]) ** 2;
      res += e;
      cnt++;
      own[label[p] * 2] += e;
      own[label[p] * 2 + 1]++;
    }
  const grain = Math.sqrt(res / Math.max(1, cnt));
  if (trace) trace.grain = Math.round(grain * 100) / 100;
  for (let l = 0; l < k; l++) {
    const s = surface[l];
    const dc = Math.max(...s.chrom.map((v, c) => Math.abs(v - surface[lit].chrom[c])));
    const rel = s.bright / surface[lit].bright;
    if (opts.table && depth[l] <= sliver) continue;
    if (dc > 0.035 || rel < 0.12 || rel > 1.1) {
      // A textured surface beyond the paper (wood, cloth) is a table, not a flat designed band.
      if (trace && grain >= 0.6 && rel < 1 && Math.sqrt(own[l * 2] / Math.max(1, own[l * 2 + 1])) >= 8) trace.photoLike = true;
      return no(`surface ${l} is neither the paper in less light nor a neutral surface beyond it (chromaticity ${dc.toFixed(3)}, brightness ${rel.toFixed(2)})`);
    }
  }
  for (let l = 0; l < k; l++) {
    if (l === lit || (opts.table && depth[l] <= sliver)) continue;
    // The paper in a shadow meets the lit paper across a penumbra. A surface that meets it along a crisp
    // edge is something else: a table, seen only at the image's margin and along a slanted edge (the
    // sheet is never square to the frame). Deep into the image, or along the image's axes, it is a
    // designed band, panel or split in a neutral colour, however grainy its JPEG.
    const crisp = boundarySharpness(img, label, lit, l);
    if (crisp !== null && crisp >= 0.4) {
      if (depth[l] > Math.min(w, h) * 0.2) return no(`surface ${l} meets the paper along a crisp edge deep into the image (${depth[l]} px): a designed band or panel`);
      if (axisBoundaryShare(label, w, h, l) >= 0.7) return no(`surface ${l} meets the paper along a crisp straight edge square to the image: a designed band or split`);
    }
  }
  // The paper in full light: the 90th percentile of the lit surface's light; its fall-off from the 2nd.
  let litN = 0;
  for (let p = 0; p < n; p += 2) if (label[p] === lit) litN++;
  const lights = new Float32Array(litN);
  litN = 0;
  for (let p = 0; p < n; p += 2) if (label[p] === lit) lights[litN++] = F[p * 3] + F[p * 3 + 1] + F[p * 3 + 2];
  lights.sort();
  const full = lights[Math.floor(lights.length * 0.9)];
  const lightRange = 1 - lights[Math.floor(lights.length * 0.02)] / Math.max(1, full);
  if (trace) {
    trace.lightRange = Math.round(lightRange * 1000) / 1000;
    trace.photoLike = lightRange >= 0.05 && grain >= 0.6;
  }
  const acc = [0, 0, 0, 0];
  for (let p = 0; p < n; p += 2)
    if (label[p] === lit && Math.abs(F[p * 3] + F[p * 3 + 1] + F[p * 3 + 2] - full) <= 3) {
      for (let c = 0; c < 3; c++) acc[c] += F[p * 3 + c];
      acc[3]++;
    }
  const paper = [0, 1, 2].map((c) => Math.round(acc[c] / Math.max(1, acc[3]))) as [number, number, number];
  // Light changes how bright the paper is, not its colour: a designed gradient (teal to white) changes both.
  const dim = lights[Math.floor(lights.length * 0.1)];
  const ends = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let p = 0; p < n; p += 2) {
    if (label[p] !== lit) continue;
    const sum = F[p * 3] + F[p * 3 + 1] + F[p * 3 + 2];
    const o = sum <= dim ? 0 : sum >= full ? 4 : -1;
    if (o < 0) continue;
    for (let c = 0; c < 3; c++) ends[o + c] += F[p * 3 + c] / Math.max(1, sum);
    ends[o + 3]++;
  }
  const drift = ends[3] && ends[7] && full > dim + 3 ? Math.max(...[0, 1, 2].map((c) => Math.abs(ends[c] / ends[3] - ends[4 + c] / ends[7]))) : 0;
  if (trace) trace.drift = Math.round(drift * 1000) / 1000;
  if (drift > 0.02) return no(`the paper's colour changes with its light (${drift.toFixed(3)}): a designed gradient`);
  // A photographed sheet is never lit perfectly evenly: a flat card beside a flat band is a design.
  if (lightRange < 0.05) return no("even light on the paper: a designed card, not a photographed sheet");
  if (grain < 0.6) return no("no grain: designed, not photographed");
  if (opts.evidenceOnly) return no("evidence only");

  // Under the mark: the light of the nearest background pixel (multi-source breadth-first, 4-connected).
  const near = new Int8Array(n).fill(-1);
  const dist = new Int32Array(n).fill(-1);
  const queue = new Int32Array(n);
  let qh = 0;
  let qt = 0;
  const copy = (from: number, to: number) => {
    F[to * 3] = F[from * 3];
    F[to * 3 + 1] = F[from * 3 + 1];
    F[to * 3 + 2] = F[from * 3 + 2];
  };
  for (let p = 0; p < n; p++)
    if (label[p] >= 0) {
      near[p] = label[p];
      dist[p] = 0;
      queue[qt++] = p;
    }
  while (qh < qt) {
    const p = queue[qh++];
    const x = p % w;
    for (let d = 0; d < 4; d++) {
      const q = d === 0 ? (x > 0 ? p - 1 : -1) : d === 1 ? (x < w - 1 ? p + 1 : -1) : d === 2 ? p - w : p + w;
      if (q < 0 || q >= n || dist[q] >= 0) continue;
      dist[q] = dist[p] + 1;
      near[q] = near[p];
      copy(p, q);
      queue[qt++] = q;
    }
  }
  // A shape the mark encloses (a counter, a part of the mark's fill cut by a shadow's edge) has one
  // light. Paper showing through (a counter: nearly grey, like the paper) shows its light itself: of
  // the surfaces around it (within its own size), the one whose light is nearest its brightness. Ink
  // takes the side most of it lies on.
  if (k > 1) {
    const shape = new Int32Array(n).fill(-1);
    let shapes = 0;
    for (let p = 0; p < n; p++) if (label[p] < 0 && area[root[p]] >= 6 && shape[root[p]] < 0) shape[root[p]] = shapes++;
    const votes = new Int32Array(shapes * k);
    const tone = new Float64Array(shapes * 3);
    const box = new Int32Array(shapes * 4);
    for (let j = 0; j < shapes; j++) box.set([w, h, -1, -1], j * 4);
    const lightOfSurface = new Float64Array(k * 2);
    for (let p = 0; p < n; p++) {
      if (label[p] >= 0) {
        lightOfSurface[label[p] * 2] += Math.max(F[p * 3], F[p * 3 + 1], F[p * 3 + 2]);
        lightOfSurface[label[p] * 2 + 1]++;
        continue;
      }
      const j = shape[root[p]];
      if (j < 0) continue;
      votes[j * k + near[p]]++;
      for (let c = 0; c < 3; c++) tone[j * 3 + c] += data[p * 4 + c];
      const x = p % w;
      const y = (p - x) / w;
      box[j * 4] = Math.min(box[j * 4], x);
      box[j * 4 + 1] = Math.min(box[j * 4 + 1], y);
      box[j * 4 + 2] = Math.max(box[j * 4 + 2], x);
      box[j * 4 + 3] = Math.max(box[j * 4 + 3], y);
    }
    // The lit paper's chromaticity (the brightest surface).
    let brightest = 0;
    for (let l = 1; l < k; l++) if (lightOfSurface[l * 2] / lightOfSurface[l * 2 + 1] > lightOfSurface[brightest * 2] / lightOfSurface[brightest * 2 + 1]) brightest = l;
    const pc = [0, 0, 0];
    let pn = 0;
    for (let p = 0; p < n; p += 7)
      if (label[p] === brightest) {
        for (let c = 0; c < 3; c++) pc[c] += F[p * 3 + c];
        pn++;
      }
    const pSum = Math.max(1, pc[0] + pc[1] + pc[2]);
    const side = new Int8Array(shapes);
    for (let j = 0; j < shapes; j++) {
      let total = 0;
      for (let l = 0; l < k; l++) {
        total += votes[j * k + l];
        if (votes[j * k + l] > votes[j * k + side[j]]) side[j] = l;
      }
      const c = [0, 1, 2].map((i) => tone[j * 3 + i] / Math.max(1, total));
      const cSum = Math.max(1, c[0] + c[1] + c[2]);
      const dc = Math.max(...c.map((v, i) => Math.abs(v / cSum - pc[i] / pSum)));
      if (dc > 0.035 || !pn) continue;
      const bright = Math.max(...c);
      // The surfaces around it: those nearest anywhere in its box grown by its own size.
      const [x0, y0, x1, y1] = box.subarray(j * 4, j * 4 + 4);
      const grow = Math.max(x1 - x0, y1 - y0) + 1;
      const stride = Math.max(1, Math.floor(grow / 12));
      const around = new Uint8Array(k);
      for (let y = Math.max(0, y0 - grow); y <= Math.min(h - 1, y1 + grow); y += stride)
        for (let x = Math.max(0, x0 - grow); x <= Math.min(w - 1, x1 + grow); x += stride) around[near[y * w + x]] = 1;
      let best = -1;
      for (let l = 0; l < k; l++) {
        if (!around[l] && !votes[j * k + l]) continue;
        const L = lightOfSurface[l * 2] / lightOfSurface[l * 2 + 1];
        if (best < 0 || Math.abs(bright - L) < Math.abs(bright - lightOfSurface[best * 2] / lightOfSurface[best * 2 + 1])) best = l;
      }
      if (best >= 0) side[j] = best;
    }
    const done = new Uint8Array(n);
    qh = qt = 0;
    for (let p = 0; p < n; p++) {
      const j = label[p] < 0 ? shape[root[p]] : -1;
      if (j >= 0 && near[p] === side[j]) {
        done[p] = 1;
        queue[qt++] = p;
      }
    }
    while (qh < qt) {
      const p = queue[qh++];
      const x = p % w;
      for (let d = 0; d < 4; d++) {
        const q = d === 0 ? (x > 0 ? p - 1 : -1) : d === 1 ? (x < w - 1 ? p + 1 : -1) : d === 2 ? p - w : p + w;
        if (q < 0 || q >= n || done[q] || root[q] !== root[p]) continue;
        done[q] = 1;
        near[q] = near[p];
        copy(p, q);
        queue[qt++] = q;
      }
    }
    // A shape none of whose pixels was nearest its side's surface: that surface's mean light.
    for (let p = 0; p < n; p++) {
      const j = label[p] < 0 ? shape[root[p]] : -1;
      if (j < 0 || done[p]) continue;
      const L = side[j];
      near[p] = L;
      const f = lightOfSurface[L * 2] / lightOfSurface[L * 2 + 1];
      const m = Math.max(F[p * 3], F[p * 3 + 1], F[p * 3 + 2], 1);
      for (let c = 0; c < 3; c++) F[p * 3 + c] = (F[p * 3 + c] * f) / m;
    }
  }
  // Nothing printed is lighter than the paper it is printed on: a large shape lighter than the light
  // around it is a white board on a wall, a certificate in a frame (relit from the wall, it would come
  // out with a seam through it), not ink on a sheet.
  let lighter = 0;
  for (let p = 0; p < n; p++)
    if (label[p] < 0 && area[root[p]] >= 6 && S[p * 3] + S[p * 3 + 1] + S[p * 3 + 2] > (F[p * 3] + F[p * 3 + 1] + F[p * 3 + 2]) * 1.08 + 6) lighter++;
  if (lighter > n * 0.005) return no(`${((lighter / n) * 100).toFixed(1)}% of the image is lighter than the paper around it: a board or a frame, not a print`);
  // Edge pixels (in no surface or shape: a letter's outline, a shadow's edge) are a blend of the two
  // regions beside them, so their light is the same blend of those regions' lights: a shadow's edge
  // across the paper relights to paper, across the mark's fill to that fill, with no bright seam.
  const tol = Math.max(18, Math.min(64, grain * 3.2 + 16));
  const ids = new Int32Array(49);
  const sum = new Float64Array(49 * 7);
  for (let p = 0; p < n; p++) {
    if (label[p] >= 0 || area[root[p]] >= 6) continue;
    const x = p % w;
    const y = (p - x) / w;
    let m = 0;
    for (let yy = Math.max(0, y - 3); yy <= Math.min(h - 1, y + 3); yy++)
      for (let xx = Math.max(0, x - 3); xx <= Math.min(w - 1, x + 3); xx++) {
        const q = yy * w + xx;
        const r = root[q];
        if (label[q] < 0 && area[r] < 6) continue;
        let j = 0;
        while (j < m && ids[j] !== r) j++;
        if (j === m) {
          ids[m++] = r;
          sum.fill(0, j * 7, j * 7 + 7);
        }
        for (let c = 0; c < 3; c++) {
          sum[j * 7 + c] += data[q * 4 + c];
          sum[j * 7 + 3 + c] += F[q * 3 + c];
        }
        sum[j * 7 + 6]++;
      }
    let a = -1;
    let b = -1;
    for (let j = 0; j < m; j++) {
      if (a < 0 || sum[j * 7 + 6] > sum[a * 7 + 6]) [a, b] = [j, a];
      else if (b < 0 || sum[j * 7 + 6] > sum[b * 7 + 6]) b = j;
    }
    if (a < 0) continue;
    const na = sum[a * 7 + 6];
    if (b < 0) {
      for (let c = 0; c < 3; c++) F[p * 3 + c] = sum[a * 7 + 3 + c] / na;
      continue;
    }
    const nb = sum[b * 7 + 6];
    // The two regions' mean colours (A, B), and where this pixel lies between them.
    let len2 = 0;
    let dot = 0;
    for (let c = 0; c < 3; c++) {
      const ca = sum[a * 7 + c] / na;
      const ab = sum[b * 7 + c] / nb - ca;
      len2 += ab * ab;
      dot += (data[p * 4 + c] - ca) * ab;
    }
    const t = len2 > 1 ? Math.max(0, Math.min(1, dot / len2)) : 0;
    let off = 0;
    for (let c = 0; c < 3; c++) {
      const ca = sum[a * 7 + c] / na;
      const e = data[p * 4 + c] - (ca + t * (sum[b * 7 + c] / nb - ca));
      off += e * e;
    }
    if (off > tol * tol) continue;
    for (let c = 0; c < 3; c++) {
      const fa = sum[a * 7 + 3 + c] / na;
      F[p * 3 + c] = fa + t * (sum[b * 7 + 3 + c] / nb - fa);
    }
  }

  // 4. Relight.
  const out = new Uint8ClampedArray(data.length);
  for (let p = 0; p < n; p++) {
    for (let c = 0; c < 3; c++) out[p * 4 + c] = (data[p * 4 + c] * paper[c]) / Math.max(paper[c] * 0.2, F[p * 3 + c]);
    out[p * 4 + 3] = 255;
  }
  res = 0;
  cnt = 0;
  for (let p = 0; p < n; p += 3)
    if (label[p] >= 0) {
      res += (out[p * 4] - paper[0]) ** 2 + (out[p * 4 + 1] - paper[1]) ** 2 + (out[p * 4 + 2] - paper[2]) ** 2;
      cnt++;
    }
  const noise = Math.sqrt(res / Math.max(1, cnt));

  // 5. Remove.
  const work: Rgba = { width: w, height: h, data: out };
  if (!removeBackground(work, paper, noise, Math.ceil(edgeWidth(work, rgbHex(...paper)) * 0.9))) return no("the relit paper could not be removed");
  despeckle(work, true);
  if (!clearBorderSlivers(work, Math.max(4, Math.round(Math.min(w, h) * 0.015)), Math.max(24, Math.round(n * 0.0005)))) return no("a deep shape touches the border");
  dropStrays(work);
  let left = 0;
  let surfaced = 0;
  for (let p = 0; p < n; p++)
    if (label[p] >= 0) {
      surfaced++;
      if (out[p * 4 + 3] >= 16) left++;
    }
  if (left > surfaced * 0.01) return no(`${((left / surfaced) * 100).toFixed(1)}% of the background is left`);
  const vis = visibleShare(work);
  if (vis < 0.002 || vis > 0.6) return no(`${(vis * 100).toFixed(1)}% of the image is left visible`);
  // Exposed as a well-lit sheet (the paper's brightest channel at 245): a print photographed in a dim
  // room gets back its inks' colours, not their shadows.
  const lift = Math.max(1, 245 / Math.max(1, ...paper));
  if (lift > 1) {
    for (let p = 0; p < n; p++) if (out[p * 4 + 3]) for (let c = 0; c < 3; c++) out[p * 4 + c] = out[p * 4 + c] * lift;
    for (let c = 0; c < 3; c++) paper[c] = Math.min(255, Math.round(paper[c] * lift));
  }
  return { image: work, paper, noise: noise * lift, lightRange, regions: k };
}

/**
 * A sheet lying on a table, the table showing on every side (a letterhead or a
 * business card photographed on a desk). The table was removed as the image's
 * one-colour background; what is left is the sheet itself, paper and shadow
 * and all. When that is one large, light, nearly grey rectangle, and what was
 * removed around it is a table (textured, or a neutral desk with a camera's
 * grain; a flat coloured frame, a frame of one exact colour, or a card square
 * to a frame without texture is a design and is left as it is), the sheet is
 * cleaned as a print: cropped to its box, the table in its corners filled from
 * the paper beside it, and cleanPaperPhoto told the table was there.
 */
function sheetOnTable(cut: Rgba, pre: Rgba, table: [number, number, number], tableNoise: number): { print: PaperPhoto; rect: Rect } | null {
  const { s: sat } = hsl(...table);
  if (tableNoise <= 4 && sat > 0.2) return null;
  // A frame of one exact colour (no grain at all: an export, not a desk under a camera) is a page.
  if (tableNoise < 2) return null;
  const v = visibleRect(cut);
  if (!v || v.w < 48 || v.h < 48 || v.w * v.h < cut.width * cut.height * 0.15) return null;
  // A card square to the frame on all four sides, on a frame without a desk's texture, is a design: a
  // photographed sheet is turned or bent by perspective (or lies on wood, cloth, a patterned desk).
  if (tableNoise < 8 && axisAlignedBox(cut, v)) return null;
  const { width: w, data } = cut;
  // The sheet: mostly opaque across its box, its lighter half light and nearly grey.
  let opaque = 0;
  const bright: number[] = [];
  for (let y = v.y; y < v.y + v.h; y++)
    for (let x = v.x; x < v.x + v.w; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 128) continue;
      opaque++;
      if ((x + y) % 3 === 0) bright.push(Math.max(data[i], data[i + 1], data[i + 2]));
    }
  if (opaque < v.w * v.h * 0.65) return null;
  bright.sort((a, b) => a - b);
  const mid = bright[bright.length >> 1];
  const acc = [0, 0, 0, 0];
  for (let y = v.y; y < v.y + v.h; y++)
    for (let x = v.x; x < v.x + v.w; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 128 || Math.max(data[i], data[i + 1], data[i + 2]) < mid) continue;
      for (let c = 0; c < 3; c++) acc[c] += data[i + c];
      acc[3]++;
    }
  const sheet = [0, 1, 2].map((c) => acc[c] / Math.max(1, acc[3]));
  const top = Math.max(...sheet);
  if (top < 100 || (top - Math.min(...sheet)) / top > 0.2) return null;
  // The photo cropped to the sheet; where the table was (removed, or the soft edge beside it), the
  // nearest paper's colour, so the paper reaches the crop's edge and the table counts as gone.
  const crop = cropRgba(pre, v);
  const cw = crop.width;
  const ch = crop.height;
  const m = cw * ch;
  const keep = new Uint8Array(m);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) keep[y * cw + x] = data[((y + v.y) * w + x + v.x) * 4 + 3] >= 250 ? 1 : 0;
  // Two pixels in from the table: the paper's edge is a blend with it.
  for (let pass = 0; pass < 2; pass++) {
    const was = keep.slice();
    for (let p = 0; p < m; p++) {
      if (!was[p]) continue;
      const x = p % cw;
      if ((x > 0 && !was[p - 1]) || (x < cw - 1 && !was[p + 1]) || (p >= cw && !was[p - cw]) || (p < m - cw && !was[p + cw])) keep[p] = 0;
    }
  }
  const filled = new Uint8Array(m);
  const queue = new Int32Array(m);
  let qh = 0;
  let qt = 0;
  for (let p = 0; p < m; p++) if (keep[p]) queue[qt++] = p;
  if (qt < m * 0.5) return null;
  const seen = keep.slice();
  while (qh < qt) {
    const p = queue[qh++];
    const x = p % cw;
    for (let d = 0; d < 4; d++) {
      const q = d === 0 ? (x > 0 ? p - 1 : -1) : d === 1 ? (x < cw - 1 ? p + 1 : -1) : d === 2 ? p - cw : p + cw;
      if (q < 0 || q >= m || seen[q]) continue;
      seen[q] = 1;
      filled[q] = 1;
      for (let c = 0; c < 3; c++) crop.data[q * 4 + c] = crop.data[p * 4 + c];
      queue[qt++] = q;
    }
  }
  const print = cleanPaperPhoto(crop, undefined, { table: true });
  if (!print) return null;
  // What was the table stays gone, whatever it relit to.
  for (let p = 0; p < m; p++) if (filled[p] && data[((Math.floor(p / cw) + v.y) * w + (p % cw) + v.x) * 4 + 3] < 128) print.image.data[p * 4 + 3] = 0;
  return { print, rect: v };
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
 * 20, then caps for faults nothing else makes up for:
 *
 *   under 128 px                                   45
 *   under 256 px                                   64
 *   a photo of a sign, made a badge                40
 *   a photo of a sign, cropped to its board        60
 *   a photographed print, cleaned (`photographed`) 70: relit and cut out, it
 *     is usable, but its edges, colours and angle are a photo's, never the
 *     artwork's; the reason "photo" asks for the original file
 *   a busy background left as it is, that looks   64: drawn as its own
 *     photographed (`photoLike`: paper with grain     card; the reason
 *     and a second surface, a shadow or a table,      "busy-background" says why
 *     that cleanPaperPhoto would not undo)
 *   (a designed one, a gradient, an illustration, a two-tone card, is the
 *   clinic's artwork drawn as designed: no cap, the reason only)
 *   blurry (edge over 3.5 px)                      64
 *   outline under 3:1 on its plate                80
 *
 * Great ≥ 85, good ≥ 65, fair ≥ 45, else poor.
 */
export function scoreLogo(r: Pick<LogoReport, "nativeWidth" | "nativeHeight" | "background" | "legibility" | "edgeWidth" | "coverage"> & { croppedToSign?: boolean; photographed?: boolean; photoLike?: boolean }): {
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
  if (r.background === "photo" || r.photographed) reasons.push("photo");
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
  if (r.background === "photo") cap = Math.min(cap, r.croppedToSign ? 60 : r.photographed ? 70 : 40);
  else if (r.photographed) cap = Math.min(cap, 70);
  if (r.background === "complex" && r.photoLike) cap = Math.min(cap, 64);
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
  // A photographed print, relit and cut out.
  let print: PaperPhoto | null = null;
  // An uneven background in full light (its fitted surface's brightest), and how far its light falls off.
  let litRgb: [number, number, number] | undefined;
  let lightRange = 0;
  // What cleanPaperPhoto saw of a busy background it left as it is (photographed, or designed).
  const paperTrace: PaperTrace = {};
  // Is it a camera photo at all? Asked of the image as decoded, once, only when a print could be at stake.
  // Without positive evidence it is a designed file: never cleaned or scored as a photographed print.
  const fitted = img;
  let evidence: CameraEvidence | undefined;
  const camera = () => (evidence ??= photoEvidence(opts.origin, fitted)).photo;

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
        // No board: it may be a print on paper (a phone photo of the letterhead), else a badge.
        print = camera() ? cleanPaperPhoto(img) : null;
        if (!print) {
          const r = detailRect(img);
          if (r.w < img.width || r.h < img.height) img = cropRgba(img, r);
          fixes.push("badge");
          treatment = "none";
        }
      }
    }
    // A busy or uneven background that is a sheet of paper, photographed: its light,
    // its shadow and the table beyond it undone. A near-solid one stays "near-solid"
    // (that is what it came on); a busy one was a photo.
    if ((background === "complex" || background === "near-solid") && camera()) print = cleanPaperPhoto(img, paperTrace);
    if (print) {
      img = print.image;
      bgRgb = print.paper;
      noise = print.noise;
      lightRange = print.lightRange;
      if (background === "complex") background = "photo";
      removed = true;
      fixes.push("background-removed");
    }
    if ((background === "solid" || background === "near-solid" || fixes.includes("cropped-to-sign")) && bgRgb && !print) {
      const pre = img;
      const work = { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) };
      // A blurred logo's edge is wide: un-blend all of it, or a pale fringe stays round the mark.
      const blurWidth = edgeWidth(img, rgbHex(...bgRgb));
      // Uneven light (a vignette, a sign in daylight): the background as a fitted surface.
      // A flat one (an exported JPEG) keeps its single colour: nothing to fit, and faster.
      const model = noise > 4 ? backgroundModel(img, bgRgb) : null;
      if (model) ({ lit: litRgb, range: lightRange } = lightOf(model.grid));
      // Undoing uneven light is a camera photo's correction. In a designed file the same unevenness is
      // the artwork (a gradient, a radial glow, a corner accent): without camera evidence (photoEvidence)
      // a background is removed only when it is one flat colour, else the file is drawn as designed.
      const uneven = !!model && model.noise < noise;
      const designed = uneven && !fixes.includes("cropped-to-sign") && !camera();
      if (model && uneven && !designed) {
        noise = model.noise;
        bgGrid = model.grid;
      }
      if (!designed && removeBackground(work, bgRgb, noise, Math.ceil(blurWidth * 0.9), bgGrid ? fieldOfGrid(bgGrid) : undefined) > 0 && visibleShare(work) >= 0.002) {
        img = work;
        removed = true;
        fixes.push("background-removed");
        // Specks first: a speck left at the edge would stop the trim and skew the aspect.
        despeckle(img);
      } else if (fixes.includes("cropped-to-sign")) {
        treatment = "none";
        fixes.push("badge");
      }
      // What is left may be a whole sheet of paper lying on the table just removed: cleaned as a print,
      // never drawn on a plate of the table's colour.
      const sheet = removed && !fixes.includes("cropped-to-sign") && camera() ? sheetOnTable(img, pre, bgRgb, cls.noise) : null;
      if (sheet) {
        print = sheet.print;
        img = print.image;
        bgRgb = print.paper;
        noise = print.noise;
        lightRange = print.lightRange;
        bgGrid = undefined;
        litRgb = undefined;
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
    // Kept as it is: is the busy background a photographed sheet (the same evidence, not the cleaning)?
    if (background === "complex" && camera()) cleanPaperPhoto(img, paperTrace, { evidenceOnly: true });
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
  // Paper in uneven light is paper where the light is full: a vignette's dark border is not its colour.
  const own = removed && bgRgb ? (print || paper(bgRgb) || (!!litRgb && paper(litRgb)) ? LIGHT_PLATE : rgbHex(...bgRgb)) : undefined;
  // Printed and photographed: only what cleanPaperPhoto took for a print (a vignette alone proves nothing).
  const photographed = !!print;
  let plate: string | undefined;
  let plateLeg: number;
  const fixed = opts.fixed;
  if (fixed) {
    treatment = fixed.treatment;
    plate = isHex(fixed.plate) && fixed.plate.toUpperCase() !== LIGHT_PLATE ? fixed.plate.toUpperCase() : undefined;
    plateLeg = treatment === "none" ? ownLegibility(img) : legibilityOn(outline, plate ?? (treatment === "dark" ? darkHex : LIGHT_PLATE));
  } else if (treatment === "none" || (!removed && background !== "transparent" && !outline.length)) {
    treatment = "none";
    plateLeg = ownLegibility(img); // it brings its own background: measured against that
  } else if (own && bgRgb) {
    plate = own === LIGHT_PLATE ? undefined : own;
    plateLeg = legibilityOn(outline, own);
    treatment = hexLuminance(own) > 0.4 ? "light" : "dark";
    paintEnclosed(img, bgRgb, noise, parseHex(own), fieldOf(img));
  } else if (background !== "transparent" && !removed) {
    // A solid background the clinic kept: drawn as its own badge.
    treatment = "none";
    plateLeg = ownLegibility(img);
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
    ...(evidence ? { camera: evidence } : {}),
  };
  // A busy background left as it is looks photographed when cleanPaperPhoto found paper with grain, a
  // second surface (a shadow, a textured table) and uneven light, but would not undo it.
  const photoLike = background === "complex" && !!paperTrace.photoLike;
  const s = scoreLogo({ ...report, croppedToSign: fixes.includes("cropped-to-sign"), photographed, photoLike });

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
