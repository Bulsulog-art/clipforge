import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import { inflateSync } from "node:zlib";
import path from "node:path";
import { promisify } from "node:util";
import { contrastRatio, hueDistance } from "../remotion/theme.js";
import type { LogoStyle, LogoTreatment } from "../remotion/logo-style.js";
import { NORMALISED_SIDE, normaliseLogo, resample, type LogoQuality, type NormalisedLogo, type NormaliseOptions } from "../remotion/logo-normalise.js";
import { readLogoDecision } from "../remotion/logo-marker.js";
import { assertLocalMedia, logoDecodeArgs, logoPixelCeiling, safeInputArgs } from "../lib/media-input.js";

const run = promisify(execFile);

/**
 * Reads a clinic's logo so the videos can be built around it: which colours
 * it is made of, whether it is a mark on transparency or a picture with its
 * own background, how bright the mark is, and its shape. From that come the
 * brand colour (when the clinic did not pick one), an accent, and how the
 * logo should be drawn (logo-style.ts).
 *
 * The analysis itself is pure (`analyseLogoPixels`, over RGBA); only the
 * decode touches the disk, through ffmpeg, which the worker already depends
 * on — no image library needed.
 */

export type Rgba = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };

export type LogoColour = {
  hex: string;
  /** Fraction of the logo's coloured pixels in this cluster. */
  share: number;
  /** HSL saturation and lightness, 0..1. */
  saturation: number;
  lightness: number;
};

export type LogoAnalysis = {
  /** width / height of the image as uploaded. */
  aspect: number;
  /** width / height of the visible logo, transparent margins trimmed. */
  contentAspect: number;
  /** The visible part, as fractions of the image (only for logos on transparency with margins). */
  crop?: { x: number; y: number; w: number; h: number };
  hasTransparency: boolean;
  /** The logo's own solid background, when it has one (hex), else null. */
  background: string | null;
  /** Mean WCAG relative luminance of the mark itself (background excluded), 0..1. */
  luminance: number;
  /** Dominant colours, largest first; transparent, near-white and near-black pixels ignored. */
  palette: LogoColour[];
  /** The most characterful colour — saturated, not grey — or undefined for a monochrome logo. */
  brandColor?: string;
  /** A second characterful colour of a clearly different hue, if the logo has one. */
  accentColor?: string;
  treatment: LogoTreatment;
};

// MARK: - Colour helpers

const hex2 = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0");
export const toHex = (r: number, g: number, b: number) => `#${hex2(r)}${hex2(g)}${hex2(b)}`.toUpperCase();

function hsl(r: number, g: number, b: number): { s: number; l: number } {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return { s: Math.min(1, s), l };
}

const LIN = Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const lum = (r: number, g: number, b: number) => 0.2126 * LIN[r] + 0.7152 * LIN[g] + 0.0722 * LIN[b];

const dist2 = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** Pixels lighter or darker than this are paper and ink, not brand. */
const NEAR_WHITE_L = 0.93;
const NEAR_BLACK_L = 0.08;

// MARK: - Background

/**
 * The logo's own background, if it has one: an opaque image whose border is
 * (almost) all one colour. A JPEG on white, or a wordmark on a teal block.
 */
function solidBackground(img: Rgba): number[] | null {
  const { width: w, height: h, data } = img;
  const border: number[][] = [];
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) border.push(px(data, (y * w + x) * 4));
  for (let y = 1; y < h - 1; y++) for (const x of [0, w - 1]) border.push(px(data, (y * w + x) * 4));
  if (border.some((p) => p[3] < 250)) return null;
  // The most common coarse colour on the border, then everything close to it.
  const bins = new Map<number, number>();
  for (const p of border) {
    const k = ((p[0] >> 4) << 8) | ((p[1] >> 4) << 4) | (p[2] >> 4);
    bins.set(k, (bins.get(k) ?? 0) + 1);
  }
  const top = [...bins.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const seed = [((top >> 8) & 15) * 16 + 8, ((top >> 4) & 15) * 16 + 8, (top & 15) * 16 + 8];
  const near = border.filter((p) => dist2(p, seed) < 40 * 40);
  if (near.length < border.length * 0.9) return null;
  return [0, 1, 2].map((i) => near.reduce((s, p) => s + p[i], 0) / near.length);
}

function px(data: Rgba["data"], i: number): number[] {
  return [data[i], data[i + 1], data[i + 2], data[i + 3]];
}

// MARK: - Clustering

/**
 * k-means in RGB with a deterministic start: the most populated coarse
 * colours, each far enough from the ones already taken. Same logo, same
 * answer, every run — a brand colour that changed between renders would be
 * worse than a slightly suboptimal one.
 */
export function dominantColours(pixels: number[][], k = 5): LogoColour[] {
  if (!pixels.length) return [];
  const bins = new Map<number, { n: number; sum: number[] }>();
  for (const p of pixels) {
    const key = ((p[0] >> 3) << 10) | ((p[1] >> 3) << 5) | (p[2] >> 3);
    const b = bins.get(key) ?? { n: 0, sum: [0, 0, 0] };
    b.n++;
    b.sum[0] += p[0];
    b.sum[1] += p[1];
    b.sum[2] += p[2];
    bins.set(key, b);
  }
  const ranked = [...bins.values()].sort((a, b) => b.n - a.n).map((b) => b.sum.map((s) => s / b.n));
  const centres: number[][] = [];
  for (const c of ranked) {
    if (centres.length >= k) break;
    if (centres.every((x) => dist2(x, c) > 48 * 48)) centres.push(c);
  }

  const assign = new Int32Array(pixels.length);
  for (let iter = 0; iter < 12; iter++) {
    const sums = centres.map(() => [0, 0, 0, 0]);
    pixels.forEach((p, i) => {
      let best = 0;
      let bestD = Infinity;
      centres.forEach((c, j) => {
        const d = dist2(p, c);
        if (d < bestD) {
          bestD = d;
          best = j;
        }
      });
      assign[i] = best;
      const s = sums[best];
      s[0] += p[0];
      s[1] += p[1];
      s[2] += p[2];
      s[3]++;
    });
    let moved = false;
    sums.forEach((s, j) => {
      if (!s[3]) return;
      const next = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
      if (dist2(next, centres[j]) > 0.25) moved = true;
      centres[j] = next;
    });
    if (!moved) break;
  }

  const counts = centres.map(() => 0);
  for (let i = 0; i < pixels.length; i++) counts[assign[i]]++;
  return centres
    .map((c, j) => {
      const { s, l } = hsl(c[0], c[1], c[2]);
      return { hex: toHex(c[0], c[1], c[2]), share: counts[j] / pixels.length, saturation: s, lightness: l };
    })
    .filter((c) => c.share > 0)
    .sort((a, b) => b.share - a.share);
}

/** How much a colour says "brand": saturated, mid-light, and not a speck. */
function character(c: LogoColour): number {
  if (c.saturation < 0.25 || c.lightness < 0.12 || c.lightness > 0.85 || c.share < 0.04) return 0;
  const chroma = c.saturation * (1 - Math.abs(2 * c.lightness - 1));
  return Math.sqrt(c.share) * (0.3 + chroma);
}

// MARK: - Analysis

export function analyseLogoPixels(img: Rgba, sourceAspect?: number): LogoAnalysis {
  const { width: w, height: h, data } = img;
  const total = w * h;
  let translucent = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) translucent++;
  const hasTransparency = translucent > total * 0.02;
  const bg = hasTransparency ? null : solidBackground(img);

  const opaque: number[][] = [];
  const mark: number[][] = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const p = [data[i], data[i + 1], data[i + 2]];
    opaque.push(p);
    if (!bg || dist2(p, bg) > 48 * 48) mark.push(p);
  }
  const ink = mark.length ? mark : opaque;

  const markLum = ink.length ? ink.reduce((s, p) => s + lum(p[0], p[1], p[2]), 0) / ink.length : 0;

  // Paper and ink are left out: they say nothing about the brand. A solid
  // background is kept — a wordmark on a teal block *is* a teal brand.
  const coloured = opaque.filter((p) => {
    const { l } = hsl(p[0], p[1], p[2]);
    return l <= NEAR_WHITE_L && l >= NEAR_BLACK_L;
  });
  const palette = dominantColours(coloured, 5);

  const ranked = palette.map((c) => ({ c, score: character(c) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  const brandColor = ranked[0]?.c.hex;
  const accentColor = brandColor
    ? ranked.slice(1).find((x) => hueDistance(x.c.hex, brandColor) >= 30)?.c.hex
    : undefined;

  const aspect = sourceAspect ?? w / h;
  const crop = hasTransparency ? visibleBox(img) : undefined;
  return {
    aspect,
    contentAspect: crop ? (aspect * crop.w) / crop.h : aspect,
    crop,
    hasTransparency,
    background: bg ? toHex(bg[0], bg[1], bg[2]) : null,
    luminance: markLum,
    palette,
    brandColor,
    accentColor,
    treatment: bg ? "none" : chipFor(ink),
  };
}

/**
 * The visible part of a logo on transparency, with a hair of breathing room,
 * as fractions of the image. Undefined when there is nothing worth trimming.
 */
function visibleBox(img: Rgba): LogoAnalysis["crop"] {
  const { width: w, height: h, data } = img;
  let [x0, y0, x1, y1] = [w, h, -1, -1];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] >= 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return undefined;
  const pad = Math.max(w, h) * 0.015;
  const box = {
    x: Math.max(0, x0 - pad) / w,
    y: Math.max(0, y0 - pad) / h,
    w: (Math.min(w, x1 + 1 + pad) - Math.max(0, x0 - pad)) / w,
    h: (Math.min(h, y1 + 1 + pad) - Math.max(0, y0 - pad)) / h,
  };
  if (box.w > 0.97 && box.h > 0.97) return undefined;
  const r = (n: number) => Math.round(n * 10000) / 10000;
  return { x: r(box.x), y: r(box.y), w: r(box.w), h: r(box.h) };
}

/**
 * Which chip the mark reads on. Counted per pixel rather than from the mean.
 * The dark chip is only for a mark that does not read on white: when at
 * least half of it does, it was drawn for a letterhead and gets the light
 * chip — also when it has a large white shape inside (a white tooth in a
 * teal circle). Before, every pixel that read on the dark chip counted for
 * it, white ones included, so such an emblem went on the dark chip and its
 * teal lettering sank into it (preview torture test, 2026-11-16).
 */
export function chipFor(ink: number[][]): LogoTreatment {
  if (!ink.length) return "light";
  let onLight = 0;
  for (const p of ink) if (contrastRatio(toHex(p[0], p[1], p[2]), "#FFFFFF") >= 2) onLight++;
  return onLight * 2 < ink.length ? "dark" : "light";
}

/** The part a composition needs to draw it. */
export function logoStyleOf(a: LogoAnalysis): LogoStyle {
  return {
    treatment: a.treatment,
    aspect: Math.round(a.contentAspect * 1000) / 1000,
    ...(a.crop ? { crop: a.crop } : {}),
  };
}

// MARK: - Decode

/** Longest side the analysis works at: plenty for colour, cheap to cluster. */
const ANALYSIS_SIDE = 160;

/** A logo larger than this is refused before it is decoded (a tiny PNG can claim 20 000 × 20 000 px). */
export const MAX_LOGO_MEGAPIXELS = 16;

/** Beyond this even a baseline JPEG is refused (decoded at 1/8 it would still be over 2.5 MP). */
export const MAX_SOURCE_MEGAPIXELS = 160;

export type ImageHeader = { format: LogoFormat; width: number; height: number; baseline: boolean; alpha: boolean };

/** A PNG text or ICC chunk larger than this is refused: ffmpeg inflates it with no limit (a zlib bomb). */
export const MAX_PNG_COMPRESSED_CHUNK = 64 * 1024;

/** The file is a logo we will not decode (a bomb, a lie between its headers, an animation). */
export class LogoUnsafeError extends Error {
  constructor(why: string) {
    super(`logo refused: ${why}`);
    this.name = "LogoUnsafeError";
  }
}

/**
 * The JPEG's markers as a decoder sees them: SOI, segments, then the scan;
 * stray bytes between segments are skipped up to the next 0xFF, as libjpeg
 * does. Stops at the first image's EOI. A second frame header (SOF) before
 * it means the header lies about the size ffmpeg will decode (it uses the
 * last): refused.
 */
function walkJpeg(b: Uint8Array): { sof: number; width: number; height: number; end: number } {
  const be16 = (i: number) => (b[i] << 8) | b[i + 1];
  let sof: { m: number; width: number; height: number } | undefined;
  let i = 2;
  while (i + 1 < b.length) {
    if (b[i] !== 0xff) {
      i++; // a stray byte: skip to the next marker
      continue;
    }
    const m = b[i + 1];
    if (m === 0xff || m === 0x00) {
      i++;
      continue;
    }
    if (m === 0xd9) {
      if (!sof) throw new LogoUnsafeError("no frame header before the end of the image");
      return { sof: sof.m, width: sof.width, height: sof.height, end: i + 2 };
    }
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
      i += 2;
      continue;
    }
    if (i + 3 >= b.length) break;
    const len = be16(i + 2);
    if (len < 2) throw new LogoUnsafeError("a broken JPEG segment");
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      if (sof) throw new LogoUnsafeError("two frame headers in one JPEG");
      if (i + 9 > b.length) break;
      sof = { m, width: be16(i + 7), height: be16(i + 5) };
    }
    i += 2 + len;
    if (m === 0xda) {
      // Entropy-coded data: up to the next marker that is not a stuffed 0xFF00 or a restart.
      while (i + 1 < b.length && !(b[i] === 0xff && b[i + 1] !== 0x00 && !(b[i + 1] >= 0xd0 && b[i + 1] <= 0xd7))) i++;
    }
  }
  if (!sof) throw new LogoUnsafeError("no JPEG frame header");
  // No EOI: the decoder stops at the end of the file.
  return { sof: sof.m, width: sof.width, height: sof.height, end: b.length };
}

/** A JPEG cut after its first image's EOI: an image appended after it is never decoded. Other formats unchanged. */
export function firstImage(b: Uint8Array): Uint8Array {
  if (sniffLogo(b) !== "jpeg") return b;
  const { end } = walkJpeg(b);
  return end < b.length ? b.subarray(0, end) : b;
}

/** The PNG's chunks: refused when a compressed text or ICC chunk is big enough to be a bomb. */
function checkPngChunks(b: Uint8Array): void {
  let i = 8;
  while (i + 12 <= b.length) {
    const len = ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
    const type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
    if ((type === "zTXt" || type === "iTXt" || type === "iCCP") && len > MAX_PNG_COMPRESSED_CHUNK) throw new LogoUnsafeError(`a ${len}-byte ${type} chunk`);
    if (type === "IHDR" && i !== 8) throw new LogoUnsafeError("a second PNG header");
    if (type === "IEND") return;
    i += 12 + len;
  }
}

/**
 * The WebP's own frame size: the VP8L or VP8 bitstream header, which is what
 * ffmpeg decodes (a VP8X canvas can claim 100 × 100 around a 12000 × 12000
 * frame). Refused when it differs from the canvas, or the file is animated.
 */
function webpFrame(b: Uint8Array): { width: number; height: number; alpha: boolean } {
  const le16 = (i: number) => b[i] | (b[i + 1] << 8);
  const le32 = (i: number) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
  let canvas: { width: number; height: number } | undefined;
  let alpha = false;
  let i = 12;
  while (i + 8 <= b.length) {
    const type = String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
    const len = le32(i + 4);
    const d = i + 8;
    if (type === "ANIM" || type === "ANMF") throw new LogoUnsafeError("an animated WebP");
    if (type === "VP8X") {
      if (d + 10 > b.length) break;
      canvas = { width: 1 + (b[d + 4] | (b[d + 5] << 8) | (b[d + 6] << 16)), height: 1 + (b[d + 7] | (b[d + 8] << 8) | (b[d + 9] << 16)) };
      if (b[d] & 0x02) throw new LogoUnsafeError("an animated WebP");
      alpha = !!(b[d] & 0x10);
    } else if (type === "ALPH") {
      alpha = true;
    } else if (type === "VP8L" || type === "VP8 ") {
      let frame: { width: number; height: number };
      if (type === "VP8L") {
        if (d + 5 > b.length || b[d] !== 0x2f) throw new LogoUnsafeError("a broken WebP lossless header");
        frame = { width: 1 + ((b[d + 1] | (b[d + 2] << 8)) & 0x3fff), height: 1 + (((b[d + 2] >> 6) | (b[d + 3] << 2) | ((b[d + 4] & 0x0f) << 10)) & 0x3fff) };
        alpha = alpha || !!(b[d + 4] & 0x10);
      } else {
        if (d + 10 > b.length || b[d + 3] !== 0x9d || b[d + 4] !== 0x01 || b[d + 5] !== 0x2a) throw new LogoUnsafeError("a broken WebP header");
        frame = { width: le16(d + 6) & 0x3fff, height: le16(d + 8) & 0x3fff };
      }
      if (canvas && (canvas.width !== frame.width || canvas.height !== frame.height)) throw new LogoUnsafeError("a WebP frame that is not its canvas");
      if (!frame.width || !frame.height) throw new LogoUnsafeError("an empty WebP frame");
      return { ...frame, alpha };
    }
    i = d + len + (len & 1);
  }
  throw new LogoUnsafeError("no WebP frame");
}

/**
 * A logo's size from its own bytes, in JS, before ffmpeg sees it (ffprobe
 * fully decodes a PNG or WebP to report its size). PNG: IHDR, after refusing
 * bomb-sized text or ICC chunks. WebP: the frame's own header, which must
 * match its canvas, no animation. JPEG: the one frame header before the first
 * image's end (two of them are refused), and whether it is baseline
 * (SOF0/SOF1). Null when the bytes cannot be read as one of the three;
 * LogoUnsafeError when they are crafted to mislead.
 */
export function imageHeader(b: Uint8Array): ImageHeader | null {
  const format = sniffLogo(b);
  if (!format) return null;
  const be32 = (i: number) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
  if (format === "png") {
    if (b.length < 26 || String.fromCharCode(b[12], b[13], b[14], b[15]) !== "IHDR") return null;
    checkPngChunks(b);
    const w = be32(16);
    const h = be32(20);
    // Colour types 4 and 6 carry alpha; 3 (palette) may, through tRNS.
    return w > 0 && h > 0 ? { format, width: w, height: h, baseline: true, alpha: b[25] === 4 || b[25] === 6 || b[25] === 3 } : null;
  }
  if (format === "webp") {
    const f = webpFrame(b);
    return { format, width: f.width, height: f.height, baseline: true, alpha: f.alpha };
  }
  const j = walkJpeg(b);
  return j.width > 0 && j.height > 0 ? { format, width: j.width, height: j.height, baseline: j.sof === 0xc0 || j.sof === 0xc1, alpha: false } : null;
}

/** A logo too large to decode safely (and, for a PNG or WebP, with no smaller way to decode it). */
export class LogoTooLargeError extends Error {
  constructor(width: number, height: number) {
    super(`logo too large to decode: ${width}x${height}`);
    this.name = "LogoTooLargeError";
  }
}

/**
 * The EXIF orientation of a JPEG (1–8; 1 when there is none). A phone photo
 * is stored sideways with a tag saying how to turn it: the browser obeys it,
 * and so must the worker, or a portrait photo of a sign is drawn squashed.
 */
export function jpegOrientation(b: Uint8Array): number {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return 1;
  let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff) {
    const marker = b[i + 1];
    const len = (b[i + 2] << 8) | b[i + 3];
    if (marker === 0xda || len < 2) break; // image data: no more headers
    if (marker === 0xe1 && len >= 16 && String.fromCharCode(...b.subarray(i + 4, i + 10)) === "Exif\0\0") {
      const t = i + 10;
      const le = b[t] === 0x49; // "II"
      const u16 = (o: number) => (le ? b[t + o] | (b[t + o + 1] << 8) : (b[t + o] << 8) | b[t + o + 1]);
      const u32 = (o: number) => (le ? (u16(o) | (u16(o + 2) << 16)) >>> 0 : ((u16(o) << 16) | u16(o + 2)) >>> 0);
      const ifd = u32(4);
      if (t + ifd + 2 > b.length) return 1;
      const n = u16(ifd);
      for (let k = 0; k < n; k++) {
        const e = ifd + 2 + k * 12;
        if (t + e + 12 > b.length) return 1;
        if (u16(e) === 0x0112) {
          const v = u16(e + 8);
          return v >= 1 && v <= 8 ? v : 1;
        }
      }
      return 1;
    }
    i += 2 + len;
  }
  return 1;
}

/** The ffmpeg filter that turns an image by its EXIF orientation (applied with -noautorotate). */
const ORIENT_FILTER: Record<number, string> = { 2: "hflip,", 3: "hflip,vflip,", 4: "vflip,", 5: "transpose=0,", 6: "transpose=1,", 7: "transpose=3,", 8: "transpose=2," };

/** The ICC profile embedded in a PNG (iCCP, zlib) or a JPEG (APP2 ICC_PROFILE segments, in order), or null. */
export function iccProfile(b: Uint8Array): Uint8Array | null {
  try {
    if (sniffLogo(b) === "png") {
      let i = 8;
      while (i + 12 <= b.length) {
        const len = ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
        const type = String.fromCharCode(...b.subarray(i + 4, i + 8));
        if (type === "IDAT" || type === "IEND" || i + 12 + len > b.length) return null;
        if (type === "iCCP") {
          const body = b.subarray(i + 8, i + 8 + len);
          const nul = body.indexOf(0);
          if (nul < 1 || body[nul + 1] !== 0) return null;
          return new Uint8Array(inflateSync(body.subarray(nul + 2), { maxOutputLength: 4 << 20 }));
        }
        i += 12 + len;
      }
      return null;
    }
    if (sniffLogo(b) === "jpeg") {
      const parts: { seq: number; data: Uint8Array }[] = [];
      let i = 2;
      while (i + 4 <= b.length && b[i] === 0xff) {
        const marker = b[i + 1];
        const len = (b[i + 2] << 8) | b[i + 3];
        if (marker === 0xda || len < 2) break;
        if (marker === 0xe2 && len > 16 && String.fromCharCode(...b.subarray(i + 4, i + 16)) === "ICC_PROFILE\0") {
          parts.push({ seq: b[i + 16], data: b.subarray(i + 18, i + 2 + len) });
        }
        i += 2 + len;
      }
      if (!parts.length) return null;
      parts.sort((x, y) => x.seq - y.seq);
      const out = new Uint8Array(parts.reduce((n, p) => n + p.data.length, 0));
      let o = 0;
      for (const p of parts) {
        out.set(p.data, o);
        o += p.data.length;
      }
      return out;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * An ICC profile's description ('desc' tag: ICC v2 text, or v4 multi-localised
 * UTF-16), at most 256 characters, or null. Never throws: a broken or hostile
 * profile (a megabyte-long description) reads as "no description".
 */
export function iccDescription(p: Uint8Array): string | null {
  try {
    if (p.length < 132) return null;
    const u32 = (o: number) => ((p[o] << 24) >>> 0) + (p[o + 1] << 16) + (p[o + 2] << 8) + p[o + 3];
    const count = u32(128);
    for (let k = 0; k < Math.min(count, 100); k++) {
      const e = 132 + k * 12;
      if (e + 12 > p.length) return null;
      if (String.fromCharCode(p[e], p[e + 1], p[e + 2], p[e + 3]) !== "desc") continue;
      const off = u32(e + 4);
      const size = u32(e + 8);
      if (off + size > p.length || size < 12) return null;
      const type = String.fromCharCode(p[off], p[off + 1], p[off + 2], p[off + 3]);
      let out = "";
      if (type === "desc") {
        const end = Math.min(off + 12 + u32(off + 8), off + size, off + 12 + 256);
        for (let i = off + 12; i < end && p[i] !== 0; i++) out += String.fromCharCode(p[i]);
        return out;
      }
      if (type === "mluc") {
        const recLen = u32(off + 20);
        const recOff = u32(off + 24);
        const start = off + recOff;
        const end = Math.min(start + recLen, off + size, start + 512);
        for (let i = start; i + 1 < end; i += 2) out += String.fromCharCode((p[i] << 8) | p[i + 1]);
        return out;
      }
      return null;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Whether the file carries a colour profile wider than sRGB (a Display P3
 * iPhone photo, Adobe RGB, ProPhoto, Rec. 2020), read from the profile's own
 * description. ffmpeg does not convert it, so such a file is rewritten only
 * when a pixel must change.
 */
export function hasWideGamutProfile(b: Uint8Array): boolean {
  try {
    const profile = iccProfile(b);
    const desc = profile ? iccDescription(profile) : null;
    if (!desc) return false;
    return !/sRGB/i.test(desc) && /P3|Adobe ?RGB|ProPhoto|ROMM|2020|Wide ?Gamut/i.test(desc);
  } catch {
    return false;
  }
}

/**
 * The size a logo file may be decoded at, from its header: its own size up to
 * MAX_LOGO_MEGAPIXELS; a baseline JPEG up to MAX_SOURCE_MEGAPIXELS is decoded
 * by the decoder at 1/2–1/8 (`lowres`), never in full. Anything else over the
 * limit (a PNG, a WebP, a progressive JPEG, whose decoders cannot do that)
 * throws LogoTooLargeError before any decoder runs.
 */
export function decodePlan(b: Uint8Array): { header: ImageHeader; lowres: number; decoded: { width: number; height: number } } {
  const header = imageHeader(b);
  if (!header) throw new Error("cannot read logo size");
  const pixels = header.width * header.height;
  let lowres = 0;
  let decoded = { width: header.width, height: header.height };
  if (pixels > MAX_LOGO_MEGAPIXELS * 1_000_000) {
    if (header.format !== "jpeg" || !header.baseline || pixels > MAX_SOURCE_MEGAPIXELS * 1_000_000) throw new LogoTooLargeError(header.width, header.height);
    while (decoded.width * decoded.height > MAX_LOGO_MEGAPIXELS * 1_000_000 && lowres < 3) {
      lowres++;
      decoded = { width: Math.ceil(header.width / 2 ** lowres), height: Math.ceil(header.height / 2 ** lowres) };
    }
  }
  return { header, lowres, decoded };
}

/** Decodes an image to RGBA at most `side` px on its longest edge, turned by its EXIF orientation. */
export async function decodeRgba(file: string, side = ANALYSIS_SIDE): Promise<Rgba & { sourceWidth: number; sourceHeight: number }> {
  assertLocalMedia(file);
  // A logo is at most a few MB (MAX_LOGO_BYTES): its header is read in full, in JS, first.
  const bytes = new Uint8Array(await fs.readFile(file));
  const { header, lowres, decoded } = decodePlan(bytes);
  const orientation = header.format === "jpeg" ? jpegOrientation(bytes) : 1;
  // Sideways orientations swap the sides: the size the file is shown at.
  const turn = <T extends { width: number; height: number }>(d: T) => (orientation >= 5 ? { width: d.height, height: d.width } : d);
  const src = turn(decoded);
  const full = turn({ width: header.width, height: header.height });
  const k = Math.min(1, side / Math.max(src.width, src.height));
  const width = Math.max(1, Math.round(src.width * k));
  const height = Math.max(1, Math.round(src.height * k));
  // Scaled premultiplied: a plain scale averages a white edge with the
  // (usually black) colour hiding under transparent pixels, inventing greys
  // the logo does not contain. The turn is explicit (-noautorotate): ffmpeg's
  // own would happen before this scale and squash a sideways photo.
  // Without alpha (a JPEG) the frame is scaled first, in its own pixel format, then made RGBA:
  // converting a 16 MP frame to RGBA first costs hundreds of MB more.
  const vf = header.alpha
    ? `${ORIENT_FILTER[orientation] ?? ""}format=rgba,premultiply=inplace=1,scale=${width}:${height}:flags=area,unpremultiply=inplace=1`
    : `${ORIENT_FILTER[orientation] ?? ""}scale=${width}:${height}:flags=area,format=rgba`;
  const { stdout } = await run(
    "ffmpeg",
    [
      "-v", "error", "-noautorotate",
      // The decoder checks the frame it is about to allocate against the size the header promised (checked
      // before -lowres), whatever else is in the file, and no single allocation may pass 256 MB.
      ...logoDecodeArgs(logoPixelCeiling(header.width, header.height)),
      ...(lowres ? ["-lowres", String(lowres)] : []), ...safeInputArgs("image"), "-i", assertLocalMedia(file),
      "-frames:v", "1", "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgba", "pipe:1",
    ],
    { encoding: "buffer", maxBuffer: width * height * 4 + 1024 },
  );
  const data = new Uint8Array(stdout as Buffer);
  if (data.length < width * height * 4) throw new Error(`logo decode came back short: ${file}`);
  // The file's own size (not the reduced decode's): what the score's resolution is about.
  return { width, height, data: data.subarray(0, width * height * 4), sourceWidth: full.width, sourceHeight: full.height };
}

export async function analyseLogo(file: string): Promise<LogoAnalysis> {
  const img = await decodeRgba(file);
  return analyseLogoPixels(img, img.sourceWidth / img.sourceHeight);
}

/**
 * The clinic's own choices win. A brand colour they picked is kept; only an
 * empty one is filled from the logo. The accent is always the logo's — it is
 * what ties the frame to the mark in the corner — and brandTheme only uses it
 * when it is a different hue that can meet the contrast bar.
 */
export function brandFromLogo(
  brandColor: string | undefined,
  analysis: Pick<LogoAnalysis, "brandColor" | "accentColor" | "palette"> | undefined,
): { brandColor?: string; brandAccent?: string } {
  const strip = (h?: string) => h?.replace(/^#/, "").toUpperCase();
  const brand = strip(brandColor) ?? strip(analysis?.brandColor);
  if (!analysis || !brand) return { brandColor: brand };
  // The logo colour that is most unlike the brand: its own accent when the
  // brand came from it, its main colour when the clinic picked another one.
  const candidates = [analysis.brandColor, analysis.accentColor].filter((c): c is string => Boolean(c));
  const accent = candidates.find((c) => hueDistance(c, `#${brand}`) >= 25);
  return { brandColor: brand, brandAccent: strip(accent) };
}

// MARK: - Is it a picture at all

/** The types a logo may be (the bucket's allow-list). No SVG: it can carry script, and ffmpeg cannot draw it. */
export type LogoFormat = "png" | "jpeg" | "webp";

/** The logo's type from its first bytes, or null when it is not a PNG, JPEG or WebP, whatever its name says. */
export function sniffLogo(b: Uint8Array): LogoFormat | null {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "webp";
  return null;
}

const FORMAT_EXT: Record<LogoFormat, string> = { png: ".png", jpeg: ".jpg", webp: ".webp" };

/**
 * The clinic's logo, normalised for the videos (remotion/logo-normalise.ts):
 * decoded at most NORMALISED_SIDE px, trimmed, a solid background removed,
 * a photo cropped to its sign or made a badge, and the plate chosen for
 * contrast. A small logo is resampled to twice its size (Catmull-Rom) so the
 * browser that renders the frame scales a smooth image, never its raw
 * pixels; the style caps how large it is drawn. The PNG is written only when
 * a pixel changed; otherwise the file stays as it is.
 */
export async function normaliseLogoFile(
  file: string,
  workDir: string,
  opts: NormaliseOptions = {},
): Promise<{ file: string; result: NormalisedLogo }> {
  const img = await decodeRgba(file, NORMALISED_SIDE);
  const result = normaliseLogo(img, { ...opts, sourceWidth: img.sourceWidth, sourceHeight: img.sourceHeight, by: "worker" });
  if (opts.keepOriginal) return { file, result };
  const changed = result.quality.fixes.some((f) => f !== "plate" && f !== "size-capped");
  // A wide-gamut file (a Display P3 iPhone photo): ffmpeg cannot convert its profile, so it is
  // rewritten only when a pixel must change (it then loses the profile: its colours flatten a little).
  const wide = hasWideGamutProfile(new Uint8Array(await fs.readFile(file)));
  if (wide && !changed) return { file, result };
  let out = result.image;
  // Smoother upscaling for a small logo (still capped at MAX_UPSCALE of its own pixels when drawn).
  if (Math.max(out.width, out.height) < 400) out = resample(out, out.width * 2, out.height * 2);
  if (!changed && out === result.image) return { file, result };
  const png = path.join(workDir, "logo-normalised.png");
  await encodePng(out, png, workDir);
  return { file: png, result };
}

/** Writes RGBA pixels as a PNG, through ffmpeg (no image library). */
export async function encodePng(img: Rgba, out: string, workDir: string): Promise<void> {
  const raw = path.join(workDir, `logo-${process.pid}-${Date.now()}.rgba`);
  await fs.writeFile(raw, img.data);
  try {
    await run("ffmpeg", [
      "-v", "error", "-y", "-protocol_whitelist", "file", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${img.width}x${img.height}`,
      "-i", raw, "-frames:v", "1", "-pix_fmt", "rgba", "-f", "image2", "-c:v", "png", out,
    ]);
  } finally {
    await fs.rm(raw, { force: true });
  }
}

export type ReadyLogo =
  | {
      ok: true;
      file: string;
      analysis: LogoAnalysis;
      style?: LogoStyle;
      quality?: LogoQuality;
      /** The file carried its own plate decision (a logo cleaned in the browser): drawn as decided there. */
      marked?: boolean;
    }
  | { ok: false; reason: "not-an-image" | "undecodable" | "too-large"; detail?: string };

/** A source size as the stored quality allows it. */
const bounded = (d: { width: number; height: number }) => ({ width: Math.min(100_000, Math.max(1, d.width)), height: Math.min(100_000, Math.max(1, d.height)) });

export type ReadyLogoOptions = {
  /** The clinic chose its logo as it is (logo_quality.mode = "original"): measured, not changed. */
  mode?: "cleaned" | "original";
  /**
   * How the logo was drawn when it was cleaned (stored with it: logo_quality.treatment and .plate).
   * The file is then final: measured, not cleaned again, and drawn exactly that way.
   */
  fixed?: { treatment: LogoTreatment; plate?: string };
  brandColor?: string;
  normalise?: typeof normaliseLogoFile | null;
};

/**
 * A downloaded logo, made safe to render: written into `workDir` only when its
 * bytes really are a PNG, JPEG or WebP (named by what it is, not by its storage
 * key), and kept only when ffmpeg can decode it. Otherwise the caller makes the
 * video without a logo — never a failed render or an empty box in the corner.
 * The web refuses such files on upload (isDecodableImage in the browser, a
 * magic-byte check in the clinic save route); this covers logos stored before
 * that, or put there another way.
 *
 * Then normalised (normaliseLogoFile): `file` is what the videos draw and
 * `style` how. Should the pipeline fail, the original file and the analysis's
 * own style are used: a logo is never lost to it.
 */
export async function readyLogo(
  bytes: Uint8Array,
  workDir: string,
  analyse: (file: string) => Promise<LogoAnalysis> = analyseLogo,
  opts: ReadyLogoOptions = {},
): Promise<ReadyLogo> {
  const format = sniffLogo(bytes);
  if (!format) return { ok: false, reason: "not-an-image" };
  // Every upload is decoded once, within its limits, and re-encoded as a PNG of at most NORMALISED_SIDE:
  // that PNG is all Chrome, the overlay and every later step ever see, in every mode. The upload itself
  // (a JPEG cut after its first image) is only read by that one bounded decode, then deleted.
  const raw = path.join(workDir, `upload${FORMAT_EXT[format]}`);
  const file = path.join(workDir, "logo.png");
  let source: { width: number; height: number };
  try {
    const clean = firstImage(bytes);
    decodePlan(clean);
    await fs.writeFile(raw, clean);
    const img = await decodeRgba(raw, NORMALISED_SIDE);
    source = { width: img.sourceWidth, height: img.sourceHeight };
    await encodePng(img, file, workDir);
  } catch (e) {
    await fs.rm(file, { force: true });
    return { ok: false, reason: e instanceof LogoTooLargeError ? "too-large" : "undecodable", detail: (e as Error).message };
  } finally {
    await fs.rm(raw, { force: true });
  }
  let analysis: LogoAnalysis;
  try {
    analysis = await analyse(file);
  } catch (e) {
    await fs.rm(file, { force: true });
    return { ok: false, reason: e instanceof LogoTooLargeError ? "too-large" : "undecodable", detail: (e as Error).message };
  }
  const normalise = opts.normalise === undefined ? normaliseLogoFile : opts.normalise;
  if (!normalise) return { ok: true, file, analysis };
  try {
    // The file's own marker first (logo-marker.ts): it wins over anything stored or guessed.
    const marker = readLogoDecision(bytes);
    const fixed = marker ? { treatment: marker.treatment, plate: marker.plate } : opts.fixed;
    const mode = marker ? marker.mode : opts.mode;
    const original = mode === "original";
    // Decided before (the browser cleaned it, or the clinic chose its original): measured only.
    if (fixed) {
      const n = await normalise(file, workDir, { keepOriginal: true, fixed, brandColor: opts.brandColor });
      const quality: LogoQuality = { ...n.result.quality, mode: mode ?? "cleaned", source: bounded(source) };
      return { ok: true, file, analysis, style: n.result.style, quality, ...(marker ? { marked: true } : {}) };
    }
    const n = await normalise(file, workDir, { keepOriginal: original, brandColor: opts.brandColor });
    // The clinic's own file, as it chose: drawn as before, only never larger than its pixels allow.
    const style: LogoStyle = original ? { ...logoStyleOf(analysis), pixels: n.result.style.pixels, layout: n.result.style.layout } : n.result.style;
    return { ok: true, file: original ? file : n.file, analysis, style, quality: { ...n.result.quality, source: bounded(source) } };
  } catch {
    return { ok: true, file, analysis };
  }
}
