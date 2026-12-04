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
 *
 * PRINT_FIXTURES are phone photos of a logo printed on paper (the paid test
 * week's bad-logo.jpg, 2026-12-03), and designed backgrounds that must not be
 * mistaken for one (kept apart: each takes about a second to clean, and the
 * every-fixture loops would grow by that):
 *
 *   paper-vignette        navy and teal on paper filling the frame, strong vignette
 *   paper-shadow          dark text and a teal emblem, light from one side, a hard
 *                         diagonal shadow across the paper and the emblem
 *   paper-tilted          dark text only (a grey mark), paper turned 9°, the dark
 *                         table showing in every corner
 *   paper-low-light       navy and teal in a dim room: paper at 62%, heavy sensor
 *                         noise, turned −6°, the table along the edges
 *   designed-gradient     a navy mark on a designed teal-to-white gradient (with grain)
 *   designed-illustration a navy mark over pastel shapes running off the edges (with grain)
 *   designed-glow         a navy mark on a designed grey glow, white toward the top
 *                         left, as exported: no grain
 *
 * Added in the KM-100 review (round 1):
 *
 *   paper-on-desk         a sheet lying on a wooden desk, the desk on all four sides,
 *                         light from the left; the tagline has a separator dot
 *   paper-on-dark-desk    a sheet on a dark grey desk, the desk on all four sides
 *   paper-on-desk-marks   paper-on-desk with a full stop after the tagline and a ® after the wordmark
 *   designed-dither-grey  a white to #DCDCDC card gradient with one level of dither
 *                         (a PNG from a design tool), its tagline with a separator dot
 *   designed-glow-grain   the designed glow with grain (a JPEG of it)
 *   designed-vignette     a white card with a smooth designed vignette to blue-grey corners, no grain
 *   designed-band         a white card with a flat teal band along the bottom
 *   designed-split        a two-tone card: mint on the left, white on the right
 *   designed-glow-mark    a white wordmark glowing teal on a dark navy card
 *   designed-thin-bars    thin black bars on white (strokes 2 px wide)
 *   wall-sign             a white sign board on a lit grey wall with a hard shadow:
 *                         the board is lighter than the "paper", so it is not a print
 *
 * Added in the KM-100 review (round 2), designs grained as a JPEG grains them:
 *
 *   designed-card-on-charcoal / -on-black / -on-white
 *                         a light grey gradient card, square to the frame, on a page of
 *                         one exact colour (the page is no desk)
 *   designed-card-turned-on-black  the same card turned 4° on a black page
 *   designed-card-grainy-page      the square card on a charcoal page with grain of its own
 *   designed-two-tone     warm light grey above, a darker grey band below (a crisp edge)
 *   designed-diagonal-band a light grey gradient, a darker grey diagonal band
 *   designed-warm-cool-panel warm light grey, a cool grey panel on the right
 *   designed-grey-footer  a light grey gradient over a shallow flat grey footer band
 *   designed-corner-accent(-flat) a light grey card with a darker triangle in one corner (with grain, flat)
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

// MARK: - A logo printed on paper, photographed

type RGB = [number, number, number];
/** The inks of the printed fixtures (the test week's logo is a deep green teal). */
export const PRINT_INKS = { navy: [16, 42, 92] as RGB, teal: [14, 116, 144] as RGB, greenTeal: [28, 109, 96] as RGB, ink: [24, 24, 28] as RGB };

/**
 * A printed mark in paper coordinates (origin at the paper's centre): tooth
 * emblem, wordmark, tagline. `box` holds every shape (a little more), so the
 * photo tests only the pixels that can be on the mark.
 */
function printed(s: number, ink: RGB, accent: RGB | null): { shapes: Shape[]; box: [number, number, number, number] } {
  const c = (rgb: RGB): Colour => [...rgb, 255];
  const out: Shape[] = [];
  if (accent) {
    out.push({ inside: ring(-150 * s, 0, 56 * s, 9 * s), c: c(accent) });
    out.push({ inside: tooth(-150 * s, -2 * s, 70 * s), c: c(accent) });
  }
  const x0 = accent ? -70 * s : -230 * s;
  out.push(...letters(x0, -36 * s, 54 * s, 7, c(ink)));
  out.push(...letters(x0 + 2 * s, 32 * s, 18 * s, 14, c(accent ?? ink)));
  const box: [number, number, number, number] = accent ? [-212 * s, -60 * s, 222 * s, 60 * s] : [-236 * s, -40 * s, 62 * s, 54 * s];
  return { shapes: out, box };
}

type PrintPhoto = {
  w: number;
  h: number;
  paper: RGB;
  mark: { shapes: Shape[]; box: [number, number, number, number] };
  /** The sheet turned by this many degrees, its half size and centre (it fills the frame when omitted). */
  tilt?: number;
  halfW?: number;
  halfH?: number;
  cx?: number;
  cy?: number;
  /** The table beyond the paper's edge. */
  table?: RGB;
  /** Light falling off toward the corners (0.5: corners at half light). */
  vignette?: number;
  /** Light from the left: the right edge at this share of it. */
  sideLight?: number;
  /** A hard shadow over the half-plane a·x + b·y > c, at `depth` of the light, its edge `soft` px wide. */
  shadow?: { a: number; b: number; c: number; depth: number; soft: number };
  exposure?: number;
  noise: number;
  seed: number;
};

/** A phone photo of a printed sheet: supersampled print, then light (exposure, vignette, side light, shadow), then sensor noise. */
function printPhoto(o: PrintPhoto): Rgba {
  const { w, h } = o;
  const data = new Uint8ClampedArray(w * h * 4);
  const t = ((o.tilt ?? 0) * Math.PI) / 180;
  const [cs, sn] = [Math.cos(t), Math.sin(t)];
  const [cx, cy, hw, hh] = [o.cx ?? w / 2, o.cy ?? h / 2, o.halfW ?? w, o.halfH ?? h];
  const S = 4;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < S; sy++)
        for (let sx = 0; sx < S; sx++) {
          const px = x + (sx + 0.5) / S - cx;
          const py = y + (sy + 0.5) / S - cy;
          const u = cs * px + sn * py;
          const v = -sn * px + cs * py;
          let c: RGB = o.paper;
          if (Math.abs(u) > hw || Math.abs(v) > hh) c = o.table ?? [90, 84, 76];
          else if (u >= o.mark.box[0] && v >= o.mark.box[1] && u <= o.mark.box[2] && v <= o.mark.box[3])
            for (const s of o.mark.shapes) if (s.inside(u, v)) c = [s.c[0], s.c[1], s.c[2]];
          for (let ch = 0; ch < 3; ch++) acc[ch] += c[ch];
        }
      let k = o.exposure ?? 1;
      if (o.vignette) k *= 1 - (o.vignette * (((x - w / 2) / (w / 2)) ** 2 + ((y - h / 2) / (h / 2)) ** 2)) / 2;
      if (o.sideLight !== undefined) k *= 1 - (1 - o.sideLight) * (x / w);
      if (o.shadow) {
        const { a, b, c, depth, soft } = o.shadow;
        const d = (a * x + b * y - c) / Math.hypot(a, b);
        k *= 1 - (1 - depth) * Math.max(0, Math.min(1, d / soft + 0.5));
      }
      const i = (y * w + x) * 4;
      for (let ch = 0; ch < 3; ch++) data[i + ch] = (acc[ch] / (S * S)) * k;
      data[i + 3] = 255;
    }
  return addNoise({ width: w, height: h, data }, o.noise, o.seed);
}

/** A designed background, then a navy mark over it (as exported from a design tool). */
function designed(w: number, h: number, bg: (x: number, y: number) => RGB, grain: number): Rgba {
  const img = draw(w, h, (x, y) => [...bg(x, y), 255] as Colour, mark(40, (h - 160) / 2 + 20, 1.1, NAVY, NAVY), 2);
  return grain ? addNoise(img, grain, 61) : img;
}

/** The printed mark with a separator dot and three more letters after the tagline ("CLINIC · POD"). */
function printedWithDot(s: number, ink: RGB, accent: RGB): { shapes: Shape[]; box: [number, number, number, number] } {
  const p = printed(s, ink, accent);
  const c: Colour = [...accent, 255];
  p.shapes.push({ inside: circle(140 * s, 41 * s, 1.8 * s), c }, ...letters(150 * s, 32 * s, 18 * s, 3, c));
  return p;
}

/** The printed mark with the separator dot, a full stop after the tagline and a ® after the wordmark ("CLINIC · POD." and "NAME®"). */
function printedWithMarks(s: number, ink: RGB, accent: RGB): { shapes: Shape[]; box: [number, number, number, number] } {
  const p = printedWithDot(s, ink, accent);
  const k: Colour = [...ink, 255];
  p.shapes.push(
    { inside: circle(194 * s, 48 * s, 1.9 * s), c: [...accent, 255] },
    { inside: ring(228 * s, -30 * s, 6.5 * s, 1.6 * s), c: k },
    { inside: rect(226.6 * s, -33 * s, 1.6 * s, 6 * s), c: k },
  );
  p.box[2] = 238 * s;
  return p;
}

/** A designed card with the navy mark, a separator dot and three more letters after the tagline. */
function designedWithDot(w: number, h: number, bg: (x: number, y: number) => RGB, grain: number): Rgba {
  const [ox, oy, s] = [40, (h - 160) / 2 + 20, 1.1];
  const shapes = [...mark(ox, oy, s, NAVY, NAVY), { inside: circle(ox + 348 * s, oy + 101 * s, 2.6 * s), c: NAVY }, ...letters(ox + 358 * s, oy + 92 * s, 18 * s, 3, NAVY)];
  const img = draw(w, h, (x, y) => [...bg(x, y), 255] as Colour, shapes, 2);
  return grain ? addNoise(img, grain, 61) : img;
}

/** Grain on the pixels that pass `where` only (a JPEG grains a gradient; a flat page compresses to its exact colour). */
function grainWhere(img: Rgba, amount: number, seed: number, where: (x: number, y: number) => boolean): Rgba {
  const r = rng(seed);
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      if (!where(x, y)) continue;
      const i = (y * img.width + x) * 4;
      const n = (r() - 0.5) * 2 * amount;
      for (let c = 0; c < 3; c++) img.data[i + c] = img.data[i + c] + n + (r() - 0.5) * amount * 0.6;
    }
  return img;
}

/**
 * A designed card (rounded corners, square to the frame) on a page of one colour, the navy mark on it,
 * as exported from a design tool and saved as a JPEG: grain on the card's gradient, the page flat
 * (`pageGrain`: a page with grain of its own).
 */
function cardOnPage(page: RGB, card: (x: number, y: number) => RGB, pageGrain = 0, turn = 0): Rgba {
  const [W, H, x0, y0, cw, ch, r] = [900, 600, 90, 75, 720, 450, 18];
  const [cs, sn] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const inCard = (px: number, py: number) => {
    // Turned about the card's centre (the mark on it stays level).
    const x = 450 + cs * (px - 450) + sn * (py - 300);
    const y = 300 - sn * (px - 450) + cs * (py - 300);
    const dx = Math.max(x0 + r - x, 0, x - (x0 + cw - r));
    const dy = Math.max(y0 + r - y, 0, y - (y0 + ch - r));
    return x >= x0 && x < x0 + cw && y >= y0 && y < y0 + ch && dx * dx + dy * dy <= r * r;
  };
  const img = draw(W, H, (x, y) => [...(inCard(x + 0.5, y + 0.5) ? card(x, y) : page), 255] as Colour, mark(x0 + 120, y0 + (ch - 160) / 2 + 20, 1.1, NAVY, NAVY), 2);
  grainWhere(img, 1, 71, (x, y) => inCard(x + 0.5, y + 0.5));
  return pageGrain ? grainWhere(img, pageGrain, 73, (x, y) => !inCard(x + 0.5, y + 0.5)) : img;
}
/** The review's light grey card gradient (#F4F4F4 to #D2D2D2, corner to corner). */
const greyCard = (x: number, y: number): RGB => {
  const v = 244 - 34 * Math.min(1, ((x - 90) / 720 + (y - 75) / 450) / 2);
  return [v, v, v];
};

/** The review's corner accent card: #F4F4F4 to #D8D8D8 corner to corner, a flat #B0B0B0 corner past x + 1.4y = 1480. */
const cornerAccent = (x: number, y: number): RGB => {
  if (x + 1.4 * y > 1480) return [176, 176, 176];
  const v = 244 - 28 * Math.min(1, (x / 900 + y / 560) / 2);
  return [v, v, v];
};

export const PRINT_FIXTURES = {
  "paper-vignette": () =>
    printPhoto({ w: 900, h: 600, paper: [242, 240, 230], mark: printed(1.2, PRINT_INKS.navy, PRINT_INKS.teal), vignette: 0.5, noise: 3, seed: 41 }),
  "paper-shadow": () =>
    printPhoto({
      w: 900,
      h: 600,
      paper: [240, 239, 232],
      mark: printed(1.2, PRINT_INKS.ink, PRINT_INKS.greenTeal),
      sideLight: 0.9,
      shadow: { a: 1, b: 1.6, c: 820, depth: 0.6, soft: 4 },
      noise: 3,
      seed: 43,
    }),
  "paper-tilted": () =>
    printPhoto({ w: 900, h: 640, paper: [236, 234, 222], mark: printed(1.15, PRINT_INKS.ink, null), tilt: 9, halfW: 430, halfH: 300, cx: 470, cy: 340, table: [92, 86, 78], vignette: 0.25, noise: 3, seed: 47 }),
  "paper-low-light": () =>
    printPhoto({
      w: 800,
      h: 560,
      paper: [236, 232, 220],
      mark: printed(1.05, PRINT_INKS.navy, PRINT_INKS.teal),
      tilt: -6,
      halfW: 400,
      halfH: 280,
      cx: 420,
      cy: 300,
      table: [70, 66, 62],
      vignette: 0.4,
      exposure: 0.62,
      noise: 12,
      seed: 53,
    }),
  "designed-gradient": () =>
    designed(720, 260, (x, y) => {
      const k = Math.min(1, (x / 720 + y / 260) / 2);
      return [120 + 135 * k, 200 + 55 * k, 210 + 45 * k];
    }, 3),
  "designed-illustration": () =>
    designed(720, 260, (x, y) => {
      if ((x - 40) ** 2 + (y - 30) ** 2 < 110 ** 2) return [250, 214, 222];
      if ((x - 690) ** 2 + (y - 250) ** 2 < 140 ** 2) return [206, 228, 250];
      if ((x - 470) ** 2 + (y + 20) ** 2 < 90 ** 2) return [250, 238, 196];
      return [255, 255, 255];
    }, 3),
  "designed-glow": () =>
    designed(720, 260, (x, y) => {
      const v = 255 - 110 * Math.min(1, ((x - 220) / 500) ** 2 + ((y - 70) / 200) ** 2);
      return [v, v, v];
    }, 0),
  "paper-on-desk": () =>
    printPhoto({ w: 900, h: 600, paper: [238, 236, 228], mark: printedWithDot(1.0, PRINT_INKS.ink, PRINT_INKS.greenTeal), tilt: 3, halfW: 320, halfH: 200, cx: 450, cy: 300, table: [128, 88, 56], sideLight: 0.85, noise: 4, seed: 59 }),
  // The same sheet on the desk, its small marks kept apart: the separator dot, a full stop, a ®.
  "paper-on-desk-marks": () =>
    printPhoto({ w: 900, h: 600, paper: [238, 236, 228], mark: printedWithMarks(1.0, PRINT_INKS.ink, PRINT_INKS.greenTeal), tilt: 3, halfW: 320, halfH: 200, cx: 450, cy: 300, table: [128, 88, 56], sideLight: 0.85, noise: 4, seed: 59 }),
  "paper-on-dark-desk": () =>
    printPhoto({ w: 900, h: 600, paper: [236, 234, 226], mark: printed(1.0, PRINT_INKS.navy, PRINT_INKS.teal), tilt: -4, halfW: 310, halfH: 200, cx: 440, cy: 310, table: [58, 58, 60], vignette: 0.3, noise: 5, seed: 61 }),
  "designed-dither-grey": () => designedWithDot(720, 260, (x, y) => {
      const v = 255 - 35 * (y / 260);
      return [v, v, v];
    }, 0.6),
  "designed-glow-grain": () =>
    designed(720, 260, (x, y) => {
      const v = 255 - 110 * Math.min(1, ((x - 220) / 500) ** 2 + ((y - 70) / 200) ** 2);
      return [v, v, v];
    }, 3),
  "designed-vignette": () =>
    designed(720, 260, (x, y) => {
      const k = 1 - 0.3 * (((x - 360) / 360) ** 2 + ((y - 130) / 130) ** 2) / 2;
      return [255 * k, 255 * Math.pow(k, 0.95), 255 * Math.pow(k, 0.9)];
    }, 0),
  "designed-band": () => designed(720, 260, (x, y) => (y > 214 ? [14, 116, 144] : [255, 255, 255]), 0),
  "designed-split": () => designed(720, 260, (x, y) => (x < 250 ? [220, 240, 236] : [255, 255, 255]), 0),
  "designed-glow-mark": () => {
    const dark: Colour = [12, 20, 40, 255];
    const words = [...letters(60, 70, 90, 7, WHITE)];
    const glow = blur(draw(720, 260, dark, letters(60, 70, 90, 7, [40, 200, 200, 255]), 2), 8);
    return draw(720, 260, (x, y) => {
      const i = (y * 720 + x) * 4;
      return [glow.data[i], glow.data[i + 1], glow.data[i + 2], 255];
    }, words, 2);
  },
  "wall-sign": () =>
    printPhoto({
      w: 900,
      h: 600,
      paper: [206, 204, 196],
      mark: {
        shapes: [{ inside: rect(-260, -90, 520, 180), c: [252, 252, 250, 255] }, ...letters(-220, -50, 70, 7, [16, 42, 92, 255])],
        box: [-262, -92, 262, 92],
      },
      sideLight: 0.9,
      shadow: { a: 1, b: 1.4, c: 900, depth: 0.65, soft: 6 },
      noise: 4,
      seed: 67,
    }),
  // Review round 2: designed cards and backgrounds in neutral colours, grained as a JPEG grains them.
  "designed-card-on-charcoal": () => cardOnPage([32, 32, 32], greyCard),
  "designed-card-on-black": () => cardOnPage([0, 0, 0], greyCard),
  "designed-card-on-white": () => cardOnPage([255, 255, 255], greyCard),
  "designed-card-grainy-page": () => cardOnPage([42, 42, 42], greyCard, 3),
  "designed-card-turned-on-black": () => cardOnPage([0, 0, 0], greyCard, 0, 4),
  "designed-two-tone": () =>
    designed(900, 560, (x, y) => {
      if (y >= 400) return [160 - 18 * ((y - 400) / 160), 164 - 18 * ((y - 400) / 160), 169 - 18 * ((y - 400) / 160)];
      const k = y / 400;
      return [243 - 24 * k, 241 - 24 * k, 238 - 24 * k];
    }, 1),
  "designed-diagonal-band": () =>
    designed(900, 560, (x, y) => {
      const t = (x + 1.6 * y) / (900 + 1.6 * 560);
      if (x + 1.6 * y > 1150) return [186 - 16 * t, 186 - 16 * t, 186 - 16 * t];
      return [242 - 30 * t, 242 - 30 * t, 242 - 30 * t];
    }, 1),
  "designed-warm-cool-panel": () =>
    designed(900, 560, (x) => {
      const t = x / 900;
      if (x >= 600) return [174 - 20 * t, 180 - 20 * t, 187 - 20 * t];
      return [246 - 48 * t, 242 - 40 * t, 236 - 30 * t];
    }, 1),
  "designed-grey-footer": () =>
    designed(900, 560, (x, y) => {
      if (y >= 480) return [168, 168, 168];
      const v = 244 - 26 * (y / 480);
      return [v, v, v];
    }, 1),
  // Review round 3: a grey gradient with a shallow diagonal corner accent (flat #B0B0B0 below the line
  // x + 1.4y = 1480), grained as an export, and without grain. Its crisp straight edge and the darker
  // flat corner read as a sheet's edge on a table to cleanPaperPhoto: only a camera photo is asked.
  "designed-corner-accent": () => designed(900, 560, cornerAccent, 1),
  "designed-corner-accent-flat": () => designed(900, 560, cornerAccent, 0),
  "designed-thin-bars": () => {
    const bars: Shape[] = [];
    for (let i = 0; i < 24; i++) bars.push({ inside: rect(60 + i * 14, 60, 2, 140), c: [0, 0, 0, 255] });
    return draw(480, 260, WHITE, bars, 2);
  },
} satisfies Record<string, () => Rgba>;
export type PrintFixtureName = keyof typeof PRINT_FIXTURES;
export const PRINT_FIXTURE_NAMES = Object.keys(PRINT_FIXTURES) as PrintFixtureName[];

/** A 4000 px export (for the time budget): the transparent mark, scaled up by drawing at 5×. */
export function hugeLogo(): Rgba {
  return draw(4000, 1400, WHITE, mark(200, 200, 5, NAVY, TEAL), 1);
}
