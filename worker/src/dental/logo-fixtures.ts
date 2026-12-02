/**
 * Synthetic clinic logos covering what clinics really upload, drawn in code
 * (anti-aliased by 4×4 supersampling) so the logo pipeline's tests and the
 * before/after stills (bench/logo-stills.ts) need no binary files in the repo:
 *
 *   transparent      a navy tooth emblem and wordmark on transparency, wide margins
 *   white-box        the same mark on a white box, JPEG-like noise
 *   coloured-box     a white wordmark in a red box
 *   noisy-paper      dark lettering on off-white paper, strong JPEG noise and a vignette
 *   tiny             a 64 px favicon: white tooth in a teal circle
 *   wordmark         a 6:1 wordmark with huge transparent margins
 *   dark-on-clear    a near-black mark on transparency (vanishes on dark frames)
 *   white-on-clear   a white mark on transparency (vanishes on light frames)
 *   mixed            white and navy lettering on transparency (no plate suits both)
 *   blurry           a blurred screenshot of the mark on white
 *   photo            a phone photo of a sign: a white board with lettering on a textured, lit wall
 *   photo-busy       a photo with no board to find (falls back to a badge)
 */
import type { Rgba } from "../remotion/logo-normalise.js";

type Colour = [number, number, number, number];
type Shape = { inside: (x: number, y: number) => boolean; c: Colour };

const circle = (cx: number, cy: number, r: number) => (x: number, y: number) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
const rect = (x0: number, y0: number, w: number, h: number) => (x: number, y: number) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + h;
const ring = (cx: number, cy: number, r: number, t: number) => (x: number, y: number) => {
  const d = Math.hypot(x - cx, y - cy);
  return d <= r && d >= r - t;
};
/** A stylised tooth: two lobes and two roots. */
const tooth = (cx: number, cy: number, s: number) => (x: number, y: number) => {
  const u = (x - cx) / s;
  const v = (y - cy) / s;
  const crown = (u + 0.28) ** 2 + (v + 0.2) ** 2 <= 0.33 ** 2 || (u - 0.28) ** 2 + (v + 0.2) ** 2 <= 0.33 ** 2 || (Math.abs(u) <= 0.5 && v >= -0.2 && v <= 0.15);
  const roots = v > 0.1 && v <= 0.62 && ((u >= -0.5 && u <= -0.12 + (v - 0.1) * -0.3) || (u <= 0.5 && u >= 0.12 + (v - 0.1) * 0.3));
  return crown || roots;
};
/** Lettering stand-in: a row of bold glyph-like blocks with counters. */
function letters(x0: number, y0: number, h: number, n: number, c: Colour): Shape[] {
  const out: Shape[] = [];
  const w = h * 0.62;
  const gap = h * 0.16;
  for (let i = 0; i < n; i++) {
    const x = x0 + i * (w + gap);
    const stroke = h * 0.2;
    // An "o"-like glyph every third letter, else a block with a notch: counters and stems.
    if (i % 3 === 1) out.push({ inside: (px, py) => rect(x, y0, w, h)(px, py) && !rect(x + stroke, y0 + stroke, w - 2 * stroke, h - 2 * stroke)(px, py), c });
    else out.push({ inside: (px, py) => rect(x, y0, w, h)(px, py) && !rect(x + stroke, y0 + h * 0.45, w - 2 * stroke, h * 0.55)(px, py), c });
  }
  return out;
}

function draw(w: number, h: number, bg: Colour | ((x: number, y: number) => Colour), shapes: Shape[], S = 4): Rgba {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const base = typeof bg === "function" ? bg(x, y) : bg;
      let acc = [0, 0, 0, 0];
      for (let sy = 0; sy < S; sy++)
        for (let sx = 0; sx < S; sx++) {
          const px = x + (sx + 0.5) / S;
          const py = y + (sy + 0.5) / S;
          let c = base;
          for (const s of shapes) if (s.inside(px, py)) c = s.c;
          const a = c[3] / 255;
          acc = [acc[0] + c[0] * a, acc[1] + c[1] * a, acc[2] + c[2] * a, acc[3] + c[3]];
        }
      const a = acc[3] / (S * S);
      const i = (y * w + x) * 4;
      const k = a > 0 ? 255 / a / (S * S) : 0;
      data[i] = acc[0] * k;
      data[i + 1] = acc[1] * k;
      data[i + 2] = acc[2] * k;
      data[i + 3] = a;
    }
  return { width: w, height: h, data };
}

/** A deterministic pseudo-random sequence (fixtures must not change between runs). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function addNoise(img: Rgba, amount: number, seed = 7): Rgba {
  const r = rng(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] < 250) continue;
    const n = (r() - 0.5) * 2 * amount;
    for (let c = 0; c < 3; c++) img.data[i + c] = img.data[i + c] + n + (r() - 0.5) * amount * 0.6;
  }
  return img;
}

function blur(img: Rgba, radius: number): Rgba {
  const { width: w, height: h } = img;
  let src = Float32Array.from(img.data);
  for (const horizontal of [true, false]) {
    const out = new Float32Array(src.length);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const acc = [0, 0, 0, 0];
        let n = 0;
        for (let k = -radius; k <= radius; k++) {
          const xx = horizontal ? Math.min(w - 1, Math.max(0, x + k)) : x;
          const yy = horizontal ? y : Math.min(h - 1, Math.max(0, y + k));
          const i = (yy * w + xx) * 4;
          for (let c = 0; c < 4; c++) acc[c] += src[i + c];
          n++;
        }
        const o = (y * w + x) * 4;
        for (let c = 0; c < 4; c++) out[o + c] = acc[c] / n;
      }
    src = out;
  }
  return { width: w, height: h, data: Uint8ClampedArray.from(src) };
}

const CLEAR: Colour = [0, 0, 0, 0];
const WHITE: Colour = [255, 255, 255, 255];
const NAVY: Colour = [16, 42, 92, 255];
const TEAL: Colour = [14, 116, 144, 255];
const RED: Colour = [198, 40, 40, 255];
const INK: Colour = [24, 24, 28, 255];

/** The clinic mark: tooth emblem in a teal ring, then a wordmark and a tagline. */
function mark(ox: number, oy: number, s: number, ink: Colour, accent: Colour): Shape[] {
  return [
    { inside: ring(ox + 60 * s, oy + 60 * s, 56 * s, 9 * s), c: accent },
    { inside: tooth(ox + 60 * s, oy + 58 * s, 70 * s), c: accent },
    ...letters(ox + 140 * s, oy + 24 * s, 54 * s, 7, ink),
    ...letters(ox + 142 * s, oy + 92 * s, 18 * s, 14, accent),
  ];
}

export const LOGO_FIXTURES = {
  transparent: () => draw(760, 260, CLEAR, mark(70, 70, 1, NAVY, TEAL)),
  "white-box": () => addNoise(draw(640, 220, WHITE, mark(20, 40, 1, NAVY, TEAL)), 5, 3),
  "coloured-box": () => draw(560, 200, RED, [...letters(40, 50, 100, 6, WHITE)]),
  "noisy-paper": () => {
    const paper = (x: number, y: number): Colour => {
      const v = 1 - 0.1 * (((x - 320) / 320) ** 2 + ((y - 120) / 120) ** 2);
      return [244 * v, 240 * v, 230 * v, 255];
    };
    return addNoise(draw(640, 240, paper, letters(60, 70, 100, 7, INK)), 14, 11);
  },
  tiny: () => draw(64, 64, CLEAR, [
    { inside: circle(32, 32, 31), c: TEAL },
    { inside: tooth(32, 31, 38), c: WHITE },
  ]),
  wordmark: () => draw(1600, 500, CLEAR, letters(220, 200, 90, 12, NAVY), 2),
  "dark-on-clear": () => draw(600, 240, CLEAR, mark(20, 40, 1, INK, INK)),
  "white-on-clear": () => draw(600, 240, CLEAR, mark(20, 40, 1, WHITE, WHITE)),
  mixed: () => draw(700, 200, CLEAR, [...letters(20, 40, 60, 5, WHITE), ...letters(330, 40, 60, 5, NAVY), ...letters(20, 120, 40, 12, [250, 220, 60, 255])]),
  blurry: () => blur(addNoise(draw(420, 150, WHITE, mark(10, 15, 0.65, NAVY, TEAL)), 4, 5), 3),
  photo: () => {
    const r = rng(21);
    const wall = (x: number, y: number): Colour => {
      const brick = (Math.floor(y / 22) % 2 ? x + 30 : x) % 60 < 3 || y % 22 < 3;
      const light = 0.55 + 0.45 * Math.exp(-(((x - 500) / 600) ** 2 + ((y - 300) / 500) ** 2));
      const n = (r() - 0.5) * 40;
      return brick ? [150 * light + n, 140 * light + n, 130 * light + n, 255] : [168 * light + n, 84 * light + n * 0.8, 60 * light + n * 0.6, 255];
    };
    const img = draw(1000, 750, wall, [
      { inside: rect(230, 250, 560, 250), c: [238, 238, 232, 255] },
      ...mark(250, 300, 1.15, NAVY, TEAL),
    ], 2);
    // Daylight from the left, falling off to the right, and sensor grain over everything.
    for (let y = 0; y < img.height; y++)
      for (let x = 0; x < img.width; x++) {
        const k = 1.04 - 0.22 * (x / img.width);
        const i = (y * img.width + x) * 4;
        for (let c = 0; c < 3; c++) img.data[i + c] = img.data[i + c] * k;
      }
    return addNoise(img, 7, 23);
  },
  "photo-busy": () => {
    const r = rng(33);
    const scene = (x: number, y: number): Colour => {
      const n = (r() - 0.5) * 70;
      return [100 + 80 * Math.sin(x / 37) + n, 120 + 60 * Math.cos(y / 23) + n, 90 + 70 * Math.sin((x + y) / 51) + n, 255];
    };
    return draw(800, 600, scene, mark(220, 220, 1, WHITE, [250, 200, 40, 255]), 2);
  },
  // The review's cases (2026-12-02): white parts that belong to the mark, and marks a plate change would hurt.
  "tooth-orange": () => toothLockup([242, 140, 40, 255]),
  "tooth-cyan": () => toothLockup([43, 181, 200, 255]),
  "tooth-blue": () => toothLockup([0, 120, 200, 255]),
  "thin-line": () =>
    draw(560, 200, WHITE, [
      { inside: ring(90, 100, 70, 2.2), c: NAVY },
      { inside: (x, y) => tooth(90, 98, 80)(x, y) && !tooth(90, 98, 74)(x, y), c: NAVY },
      ...[0, 1, 2, 3, 4, 5].map((i) => ({ inside: (x: number, y: number) => rect(190 + i * 56, 70, 40, 60)(x, y) && !rect(191.6 + i * 56, 71.6, 36.8, 56.8)(x, y), c: NAVY })),
    ]),
  "white-elements": () =>
    draw(520, 220, WHITE, [
      { inside: (x, y) => rect(30, 20, 150, 180)(x, y) && (y < 140 || Math.abs(x - 105) < (200 - y) * 1.25), c: NAVY },
      { inside: rect(95, 45, 20, 110), c: WHITE },
      { inside: rect(60, 85, 90, 20), c: WHITE },
      { inside: rect(205, 60, 290, 100), c: NAVY },
      ...letters(220, 80, 60, 4, WHITE),
    ]),
  gradient: () => {
    const img = draw(520, 200, WHITE, [{ inside: circle(100, 100, 80), c: [0, 0, 0, 255] }, ...letters(210, 70, 60, 4, NAVY)]);
    // The emblem filled with a teal-to-blue gradient, top left to bottom right.
    for (let y = 0; y < img.height; y++)
      for (let x = 0; x < 200; x++) {
        const i = (y * img.width + x) * 4;
        const k = Math.max(0, Math.min(1, (x + y) / 360));
        const cover = 255 - img.data[i]; // 255 inside the black disc, 0 on the paper
        if (!cover) continue;
        const c = [20 + 10 * k, 170 - 90 * k, 160 + 60 * k];
        for (let ch = 0; ch < 3; ch++) img.data[i + ch] = Math.round((c[ch] * cover + 255 * (255 - cover)) / 255);
      }
    return img;
  },
  "drop-shadow": () => {
    const shadow = blur(draw(600, 200, WHITE, letters(66, 66, 80, 6, [120, 120, 120, 255])), 4);
    const mark = draw(600, 200, [0, 0, 0, 0], letters(60, 60, 80, 6, NAVY));
    for (let i = 0; i < mark.data.length; i += 4) {
      const a = mark.data[i + 3] / 255;
      for (let c = 0; c < 3; c++) shadow.data[i + c] = Math.round(mark.data[i + c] * a + shadow.data[i + c] * (1 - a));
    }
    return shadow;
  },
  "light-grey-text": () => draw(600, 200, WHITE, [...letters(40, 40, 70, 7, NAVY), ...letters(42, 130, 30, 14, [189, 189, 189, 255])]),
} satisfies Record<string, () => Rgba>;

/** A white tooth inside a coloured circle, then a wordmark in the same colour, on white paper. */
function toothLockup(c: Colour): Rgba {
  return draw(620, 220, WHITE, [
    { inside: circle(110, 110, 90), c },
    { inside: tooth(110, 106, 110), c: WHITE },
    ...letters(230, 70, 70, 6, c),
  ]);
}

export type LogoFixtureName = keyof typeof LOGO_FIXTURES;
export const LOGO_FIXTURE_NAMES = Object.keys(LOGO_FIXTURES) as LogoFixtureName[];

/** A 4000 px export (for the time budget): the transparent mark, scaled up by drawing at 5×. */
export function hugeLogo(): Rgba {
  return draw(4000, 1400, WHITE, mark(200, 200, 5, NAVY, TEAL), 1);
}
