// GENERATED from worker/src/remotion/clinical/roles.ts by scripts/sync-remotion.mjs — do not edit here.
// Edit the worker file and re-run the script; web/src/remotion/sync.test.ts checks they match.
import { contrastRatio, mix } from "../theme";

/**
 * The four colour roles of the clinical house look (docs/QUALITY.md, "Video
 * quality v2"), derived from ONE clinic brand colour so any colour works:
 * teal, coral, a saturated yellow, neon blue, a pale pink, near-black.
 *
 *   brand     fills only: bars, chips, the button, the progress bar. Nudged in
 *             OKLCH lightness (same hue) just far enough that white or ink text
 *             on it clears 4.5:1; most brand colours are not moved at all.
 *   onBrand   the text colour drawn ON a brand fill: white or ink, whichever
 *             contrasts more (always >= 4.5:1).
 *   brandInk  the brand used AS text (eyebrow, keyword): the brand darkened in
 *             OKLCH lightness, same hue, until it reaches 4.5:1 on white.
 *   brandTint the brand at 14 % over white: underlines, tinted panels.
 *
 * Body text never takes the brand colour; it is INK on white.
 * Browser-safe (mirrored to web/src/remotion by scripts/sync-remotion.mjs).
 */

export const INK = "#0E1A1A";
/** Secondary text: the CTA line, labels. 9.6:1 on white. */
export const INK_MUTED = "#3E4B4B";
export const PAPER = "#FFFFFF";
/** The split layout's panel (layout B). */
export const PANEL = "#F5F7F6";
export const TEXT_MIN = 4.5;
export const TINT = 0.14;

export type Roles = { brand: string; onBrand: string; brandInk: string; brandTint: string };

/** A teal close to the samples' demo clinics, for a plan without a brand colour. */
export const DEFAULT_BRAND = "#0F766E";

// MARK: - OKLCH (Björn Ottosson's OKLab), sRGB in and out

type Lch = { l: number; c: number; h: number };

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function hexToRgb(hex: string): [number, number, number] {
  const m = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16) / 255) as [number, number, number];
}

export function toOklch(hex: string): Lch {
  const [r, g, b] = hexToRgb(hex).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: L, c: Math.hypot(A, B), h: Math.atan2(B, A) };
}

/** OKLCH to hex. Out-of-gamut colours lose chroma (hue and lightness kept) until they fit. */
export function fromOklch({ l, c, h }: Lch): string {
  let chroma = c;
  for (let i = 0; i < 40; i++) {
    const rgb = oklchToRgb(l, chroma, h);
    if (rgb.every((x) => x >= -1e-4 && x <= 1 + 1e-4)) return rgbHex(rgb);
    chroma *= 0.92;
  }
  return rgbHex(oklchToRgb(l, 0, h));
}

function oklchToRgb(L: number, C: number, H: number): [number, number, number] {
  const A = C * Math.cos(H);
  const B = C * Math.sin(H);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((x) => toGamma(Math.min(1, Math.max(0, x)))) as [number, number, number];
}

function rgbHex(rgb: number[]): string {
  return "#" + rgb.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** The colour with its OKLCH lightness set to `l`, same hue and chroma (gamut permitting). */
export function withLightness(hex: string, l: number): string {
  const c = toOklch(hex);
  return fromOklch({ ...c, l: Math.min(1, Math.max(0, l)) });
}

// MARK: - Roles

function normal(hex: string | undefined): string {
  return hex && /^#?[0-9a-fA-F]{6}$/.test(hex) ? `#${hex.replace("#", "").toUpperCase()}` : DEFAULT_BRAND;
}

const bestText = (fill: string) => (contrastRatio(PAPER, fill) >= contrastRatio(INK, fill) ? PAPER : INK);
const textContrast = (fill: string) => Math.max(contrastRatio(PAPER, fill), contrastRatio(INK, fill));

/**
 * The fill: the brand itself when white or ink already reads on it at 4.5:1,
 * else the nearest OKLCH lightness (either way) at which one of them does.
 * Mid-tones (a medium teal-green, a medium grey) are the only colours moved.
 */
export function brandFill(brand: string): string {
  const b = normal(brand);
  if (textContrast(b) >= TEXT_MIN) return b;
  const base = toOklch(b).l;
  for (let d = 0.005; d <= 0.6; d += 0.005) {
    for (const l of [base - d, base + d]) {
      if (l < 0 || l > 1) continue;
      const c = withLightness(b, l);
      if (textContrast(c) >= TEXT_MIN) return c;
    }
  }
  return INK;
}

/** The brand as text on white: darkened in OKLCH lightness, same hue, until it reaches 4.5:1. */
export function brandInkOf(brand: string): string {
  const b = normal(brand);
  if (contrastRatio(b, PAPER) >= TEXT_MIN) return b;
  let l = toOklch(b).l;
  let c = b;
  while (l > 0 && contrastRatio(c, PAPER) < TEXT_MIN) {
    l -= 0.005;
    c = withLightness(b, l);
  }
  return contrastRatio(c, PAPER) >= TEXT_MIN ? c : INK;
}

export function roles(brand?: string): Roles {
  const b = normal(brand);
  const fill = brandFill(b);
  return {
    brand: fill,
    onBrand: bestText(fill),
    brandInk: brandInkOf(b),
    brandTint: mix(PAPER, b, TINT),
  };
}

/** A light panel tinted with the brand (layout C), lighter than brandTint so the white diagram card still reads as a card. */
export function tintedPanel(r: Roles): string {
  return mix(PAPER, r.brandTint, 0.6);
}
