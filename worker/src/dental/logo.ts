import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import { crc32, deflateSync, inflateSync } from "node:zlib";
import path from "node:path";
import { promisify } from "node:util";
import { logger } from "../logger.js";
import { ownerAlert } from "../dentvid/ops.js";
import { logoCapCalibrationAlert } from "../dentvid/logo-fetch.js";
import { contrastRatio, hueDistance } from "../remotion/theme.js";
import type { LogoStyle, LogoTreatment } from "../remotion/logo-style.js";
import { NORMALISED_SIDE, logoOrigin, normaliseLogo, resample, type LogoQuality, type NormalisedLogo, type NormaliseOptions } from "../remotion/logo-normalise.js";
import { readLogoDecision } from "../remotion/logo-marker.js";
import { assertLocalMedia, logoDecodeArgs, logoPixelCeiling, safeInputArgs } from "../lib/media-input.js";

const run = promisify(execFile);

/**
 * The hard bound on every logo-only ffmpeg run (decode and PNG encode),
 * whatever the parser above missed: an address-space cap (`ulimit -v`, run
 * through /bin/sh, which every image has: no dependency on util-linux's
 * prlimit), one decoder and filter thread (thread arenas and stacks would
 * inflate the virtual size, not the work), and a time limit after which the
 * process is killed. Measured with ffmpeg 6.1 (PR #299): the largest accepted
 * decode needs about 980 MB of address space (25 MP 16-bit RGBA PNG, the
 * ClipForge branding limit; 804 MB at DentVideo's 16 MP); crafted files that
 * slip past a parser need far more and fail here instead. Another ffmpeg build
 * may need more: checkLogoCap proves the cap on this machine before the first
 * logo decode, and raises or lifts it for the process if it is too small.
 */
export const LOGO_FFMPEG_VM_KB = 1_200_000;
/** Where the self-check takes the cap when the default is too small for this machine's ffmpeg. */
export const LOGO_FFMPEG_RAISED_VM_KB = 2_000_000;
export const LOGO_FFMPEG_TIMEOUT_MS = 20_000;

/** The cap every logo ffmpeg of this process runs under (null: none). Set only by the self-check. */
let logoCapKb: number | null = LOGO_FFMPEG_VM_KB;
export const logoFfmpegCapKb = (): number | null => logoCapKb;

/** A logo decode stopped by the machine, not by the file (killed from outside, e.g. out of memory): transient. */
export class LogoDecodeInterruptedError extends Error {
  constructor(why: string) {
    super(`logo decode interrupted: ${why}`);
    this.name = "LogoDecodeInterruptedError";
  }
}

/** A local error (the work folder, the disk): not the file's fault, so never reported as an unusable logo. */
const isLocalError = (e: unknown) => typeof (e as { code?: unknown })?.code === "string" && /^E[A-Z]+$/.test((e as { code: string }).code) && (e as { code: string }).code !== "ENOMEM";

/** How one logo ffmpeg runs. `selfCheck`/`capKb`: the self-check's own decodes, at the cap it is testing. */
type LogoRunOptions = { maxBuffer?: number; buffer?: boolean; timeoutMs?: number; selfCheck?: { capKb: number | null } };

/** ffmpeg, for a logo: capped, single-threaded, timed. Failures are sorted into the file's fault and the machine's. */
export async function runLogoFfmpeg(args: string[], opts: LogoRunOptions = {}): Promise<{ stdout: Buffer | string }> {
  // The first logo ffmpeg of the process waits for the cap to be proven (once; it never throws).
  if (!opts.selfCheck) await checkLogoCap();
  const capKb = opts.selfCheck ? opts.selfCheck.capKb : logoCapKb;
  const timeoutMs = opts.timeoutMs ?? LOGO_FFMPEG_TIMEOUT_MS;
  try {
    return await run("sh", ["-c", `${capKb ? `ulimit -v ${capKb} && ` : ""}exec ffmpeg -nostdin -threads 1 -filter_threads 1 "$@"`, "ffmpeg", ...args], {
      ...(opts.buffer ? { encoding: "buffer" as const } : {}),
      maxBuffer: opts.maxBuffer ?? 1 << 20,
      timeout: timeoutMs,
      killSignal: "SIGKILL",
    });
  } catch (e) {
    throw classifyLogoFfmpegError(e, timeoutMs);
  }
}

// MARK: - Proving the cap on this machine

/**
 * The self-check's image: 5000 × 5000 16-bit RGBA, the largest and most
 * expensive shape any logo decode accepts (ClipForge's branding limit, 25 MP;
 * DentVideo's is 16 MP). Measured with ffmpeg 6.1: about 1 s to make, 1.1 s to
 * decode, 980 MB of address space, 551 MB resident.
 */
export const LOGO_CAP_CHECK_SIDE = 5000;
const CHECK_MEGAPIXELS = 25;

export type LogoCapCheck = {
  /**
   * default: the cap holds. raised: out of memory under it, LOGO_FFMPEG_RAISED_VM_KB used. disabled: out of memory
   * under both, or the cap itself breaks ffmpeg here: no cap. unchecked: the check could not tell, the default is kept.
   */
  outcome: "default" | "raised" | "disabled" | "unchecked";
  capKb: number | null;
  /** Why the cap was changed: the decode ran out of memory under it, or the cap itself broke ffmpeg. */
  cause?: "memory" | "cap";
  /** ffmpeg's version line. */
  ffmpeg: string;
  ms: number;
  detail?: string;
};

let capCheck: Promise<LogoCapCheck> | undefined;

/**
 * Proves, once per process, that the largest logo this worker accepts decodes
 * under the cap with this machine's ffmpeg: the cap was measured on one ffmpeg
 * build, and a build or C library that needs more address space would make
 * every large, honest logo fail as "unusable", silently. Run lazily before the
 * first logo ffmpeg (a job that decodes no logo never pays for it), memoised
 * (concurrent callers wait for the same check), and it never throws: the check
 * itself can never stop a clinic's week.
 */
export function checkLogoCap(): Promise<LogoCapCheck> {
  return (capCheck ??= selfCheckLogoCap());
}

/** Tests only: forget the check and its verdict. */
export function _resetLogoCapCheck(): void {
  capCheck = undefined;
  logoCapKb = LOGO_FFMPEG_VM_KB;
}

/**
 * Tests only: take the default cap as proven, so a test file that decodes logos does not pay for
 * the check (2-4 s, 550 MB) under its time limit. logo-cap-check.test.ts covers every branch of
 * the check, and logo-crafted.test.ts runs it for real once.
 */
export function _assumeLogoCapProven(): void {
  logoCapKb = LOGO_FFMPEG_VM_KB;
  capCheck = Promise.resolve({ outcome: "default", capKb: LOGO_FFMPEG_VM_KB, ffmpeg: "assumed by a test", ms: 0 });
}

const message = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 500);

async function ffmpegVersion(): Promise<string> {
  try {
    const { stdout } = await run("ffmpeg", ["-version"], { timeout: 10_000, killSignal: "SIGKILL" });
    return String(stdout).split("\n")[0].replace(/\s+Copyright.*$/, "").trim() || "unknown";
  } catch (e) {
    return `unknown (${message(e)})`;
  }
}

/** A plain non-zero exit that points at the cap itself: the shell's exit 2, or its words about ulimit. */
function pointsAtCap(e: unknown): boolean {
  const err = e as { code?: unknown; stderr?: unknown };
  return err?.code === 2 || /ulimit/i.test(String(err?.stderr ?? ""));
}

async function selfCheckLogoCap(): Promise<LogoCapCheck> {
  const started = performance.now();
  const ffmpeg = await ffmpegVersion();
  let dir: string | undefined;
  let verdict: Omit<LogoCapCheck, "ffmpeg" | "ms">;
  try {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "logo-cap-check-"));
    const file = path.join(dir, "largest-logo.png");
    let made = true;
    try {
      // Made without the cap (it is not a logo decode), with a time limit.
      await run("ffmpeg", ["-nostdin", "-v", "error", "-y", "-f", "lavfi", "-i", `testsrc2=s=${LOGO_CAP_CHECK_SIDE}x${LOGO_CAP_CHECK_SIDE}`, "-frames:v", "1", "-pix_fmt", "rgba64be", "-compression_level", "1", file], {
        timeout: 30_000,
        killSignal: "SIGKILL",
      });
    } catch (e) {
      made = false;
      verdict = { outcome: "unchecked", capKb: logoCapKb, detail: `the test image could not be made: ${decodeFailureDetail(e)}` };
    }
    if (made) {
      // Exactly the production decode (readyLogo's), at the cap under test.
      const at = (capKb: number | null) =>
        decodeRgba(file, NORMALISED_SIDE, CHECK_MEGAPIXELS, { capKb }).then(
          () => null,
          (e: unknown) => e,
        );
      const first = await at(LOGO_FFMPEG_VM_KB);
      const said = (e: unknown) => decodeFailureDetail(e);
      if (!first) verdict = { outcome: "default", capKb: LOGO_FFMPEG_VM_KB };
      else if (first instanceof LogoOverMemoryError) {
        // Out of memory at the default: the larger cap, once. Off only if that runs out of memory too.
        const second = await at(LOGO_FFMPEG_RAISED_VM_KB);
        if (!second) verdict = { outcome: "raised", capKb: LOGO_FFMPEG_RAISED_VM_KB, cause: "memory", detail: `out of memory at ${LOGO_FFMPEG_VM_KB} kB: ${said(first)}` };
        else if (second instanceof LogoOverMemoryError) verdict = { outcome: "disabled", capKb: null, cause: "memory", detail: `out of memory at ${LOGO_FFMPEG_VM_KB} kB and at ${LOGO_FFMPEG_RAISED_VM_KB} kB: ${said(second)}` };
        // Something else at the larger cap (a slow machine's time limit): the larger cap, still a bound.
        else verdict = { outcome: "raised", capKb: LOGO_FFMPEG_RAISED_VM_KB, cause: "memory", detail: `out of memory at ${LOGO_FFMPEG_VM_KB} kB; at ${LOGO_FFMPEG_RAISED_VM_KB} kB it failed for another reason: ${said(second)}` };
      } else if (first instanceof LogoUnsafeError || first instanceof LogoDecodeInterruptedError || !pointsAtCap(first)) {
        // A time-limit kill, a kill from outside, or an ordinary decoder error: a hiccup or the file,
        // not the cap. Kept, and logged; the next worker start checks again.
        verdict = { outcome: "unchecked", capKb: logoCapKb, detail: `the test decode failed, not because of the cap: ${said(first)}` };
      } else {
        // The cap itself may be what breaks ffmpeg here (`ulimit -v` refused by the shell, sh exits 2:
        // every logo would fail). The same decode without it tells.
        const bare = await at(null);
        verdict = bare
          ? { outcome: "unchecked", capKb: logoCapKb, detail: `the test decode failed with and without the cap, so not because of it: ${said(first)}` }
          : { outcome: "disabled", capKb: null, cause: "cap", detail: `the test decode fails under the cap but not without it: ${said(first)}` };
      }
      logoCapKb = verdict.capKb;
    }
  } catch (e) {
    verdict = { outcome: "unchecked", capKb: logoCapKb, detail: message(e) };
  } finally {
    if (dir) await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
  const result: LogoCapCheck = { ...verdict!, ffmpeg, ms: Math.round(performance.now() - started) };
  const fields = { ffmpeg, outcome: result.outcome, capKb: result.capKb, defaultKb: LOGO_FFMPEG_VM_KB, ms: result.ms, detail: result.detail };
  if (result.outcome === "default") logger.info(fields, "logo: ffmpeg memory cap proven on this machine");
  else logger.error(fields, "logo: ffmpeg memory cap self-check did not pass at the default cap");
  if (result.outcome === "raised" || result.outcome === "disabled") {
    // One email a day (deliverAlert dedupes per key and day); a failed alert changes nothing here.
    await ownerAlert(logoCapCalibrationAlert({ outcome: result.outcome, cause: result.cause ?? "memory", ffmpeg, defaultKb: LOGO_FFMPEG_VM_KB, capKb: result.capKb, detail: result.detail ?? "" })).catch((e: unknown) =>
      logger.error({ err: message(e) }, "logo: cap calibration alert failed"),
    );
  }
  return result;
}

/**
 * What a failed logo decode says, for the log and the owner's email: the
 * decoder's own last lines (its error), not the command line that execFile
 * puts first in its message. At most 500 characters, the end kept.
 */
export function decodeFailureDetail(e: unknown): string {
  const stderr = String((e as { stderr?: unknown })?.stderr ?? "");
  const lines = stderr.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const text = lines.length ? lines.slice(-3).join(" | ") : String((e as Error)?.message ?? e);
  return text.length > 500 ? `…${text.slice(-499)}` : text;
}

/**
 * What a failed logo ffmpeg run means. Our own limits (the time limit kill,
 * the memory cap) mean the file is not usable: LogoUnsafeError. A kill from
 * outside (the kernel's OOM killer, a restart) says nothing about the file:
 * LogoDecodeInterruptedError, retried. Anything else is the decoder's own
 * verdict, passed on as it is.
 */
export function classifyLogoFfmpegError(e: unknown, timeoutMs = LOGO_FFMPEG_TIMEOUT_MS): unknown {
  const err = e as { killed?: boolean; signal?: string | null; stderr?: Buffer | string };
  const stderr = String(err?.stderr ?? "");
  if (err?.killed) return new LogoUnsafeError(`the decode took longer than ${Math.round(timeoutMs / 100) / 10} s`);
  // Under the cap: a failed allocation, a library that cannot be mapped, a thread that cannot be made.
  if (/Cannot allocate memory|out of memory|ENOMEM|bad_alloc|failed to map segment|Resource temporarily unavailable/i.test(stderr) || err?.signal === "SIGSEGV" || err?.signal === "SIGABRT") {
    return new LogoOverMemoryError();
  }
  if (err?.signal) return new LogoDecodeInterruptedError(`ffmpeg killed by ${err.signal}`);
  return e;
}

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
/** No side may be longer than this (the largest WebP; any logo fits well inside). */
export const MAX_LOGO_SIDE = 16384;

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

/** The decode ran out of the memory a logo may use (the cap): a LogoUnsafeError for a file, the cap's own test for the self-check. */
export class LogoOverMemoryError extends LogoUnsafeError {
  constructor() {
    super("the decode needed more memory than a logo may");
    this.name = "LogoOverMemoryError";
  }
}

/**
 * The JPEG's markers as ffmpeg's decoder reads them: SOI, segments, the scan,
 * up to the first image's EOI. A byte pair FF xx with xx below 0xC0 is not a
 * marker to it, so it is skipped one byte at a time (as stray bytes are,
 * libjpeg-style). Refused: markers whose content it would scan for markers
 * itself (JPG, DNL, DHP, EXP, JPG0–JPG13: a frame header could hide there), a
 * segment that runs past the end, a DQT or DHT whose length is not exactly
 * its tables (ffmpeg stops reading and scans the rest), and a second frame
 * header (it decodes the last).
 */
function walkJpeg(b: Uint8Array): { sof: number; width: number; height: number; end: number } {
  const be16 = (i: number) => (b[i] << 8) | b[i + 1];
  let sof: { m: number; width: number; height: number } | undefined;
  let i = 2;
  while (i + 1 < b.length) {
    if (b[i] !== 0xff || b[i + 1] < 0xc0 || b[i + 1] === 0xff) {
      i++; // not a marker: skip a byte
      continue;
    }
    const m = b[i + 1];
    if (m === 0xd9) {
      if (!sof) throw new LogoUnsafeError("no frame header before the end of the image");
      return { sof: sof.m, width: sof.width, height: sof.height, end: i + 2 };
    }
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7)) {
      i += 2;
      continue;
    }
    // Accepted: baseline, extended and progressive frames (C0-C2), DHT, DQT, DRI, SOS, APPn and COM.
    // The rest (lossless, arithmetic, hierarchical, DAC, DNL, JPEG-LS, JPGn) are what no logo
    // uses, and several of them ffmpeg does not read at all: it scans their content for markers.
    if (m === 0xc3 || (m >= 0xc5 && m <= 0xcf) || m === 0xdc || m === 0xde || m === 0xdf || (m >= 0xf0 && m <= 0xfd)) throw new LogoUnsafeError(`a JPEG marker FF${m.toString(16).toUpperCase()} is not accepted in a logo`);
    if (i + 3 >= b.length) throw new LogoUnsafeError("a JPEG segment cut off");
    const len = be16(i + 2);
    if (len < 2 || i + 2 + len > b.length) throw new LogoUnsafeError("a JPEG segment runs past the end of the file");
    const p = i + 4;
    const end = i + 2 + len;
    if (m === 0xdb) {
      // DQT: each table is 1 + 64 (8-bit) or 1 + 128 (16-bit) bytes, and they fill the segment exactly.
      let q = p;
      while (q < end) {
        const pq = b[q] >> 4;
        if (pq > 1 || (b[q] & 0x0f) > 3) throw new LogoUnsafeError("a broken JPEG quantisation table");
        q += 1 + 64 * (pq + 1);
      }
      if (q !== end) throw new LogoUnsafeError("a JPEG quantisation segment with bytes left over");
    } else if (m === 0xc4) {
      // DHT: each table is 1 + 16 counts + the sum of the counts, and they fill the segment exactly.
      let q = p;
      while (q < end) {
        if (q + 17 > end || b[q] >> 4 > 1 || (b[q] & 0x0f) > 3) throw new LogoUnsafeError("a broken JPEG Huffman table");
        let n = 0;
        for (let k = 1; k <= 16; k++) n += b[q + k];
        q += 17 + n;
      }
      if (q !== end) throw new LogoUnsafeError("a JPEG Huffman segment with bytes left over");
    } else if (m >= 0xc0 && m <= 0xc2) {
      if (sof) throw new LogoUnsafeError("two frame headers in one JPEG");
      // Exactly 8 + 3 bytes per component: ffmpeg reads that much and scans the rest for markers.
      if (len < 8 || len !== 8 + 3 * b[i + 9]) throw new LogoUnsafeError("a broken JPEG frame header");
      sof = { m, width: be16(i + 7), height: be16(i + 5) };
    } else if (m === 0xda) {
      // Exactly 6 + 2 bytes per component, for the same reason (ffmpeg drops a longer one and scans its tail).
      if (len < 3 || len !== 6 + 2 * b[i + 4]) throw new LogoUnsafeError("a broken JPEG scan header");
    } else if (m === 0xdd) {
      if (len !== 4) throw new LogoUnsafeError("a broken JPEG restart interval");
    }
    // ffmpeg skips some APP segments one byte short and scans on from their last byte: a
    // last byte FF and a marker code (C0-FE) after it, not itself starting with FF, would be a
    // marker to it and not to us. FF then a byte below C0 is a stray byte to both.
    if (b[end - 1] === 0xff && end < b.length && b[end] >= 0xc0 && b[end] !== 0xff) throw new LogoUnsafeError("a JPEG segment ending in half a marker");
    i = end;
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
/**
 * An iTXt chunk's compression flag (the byte after its keyword's NUL): an
 * uncompressed one is never inflated, so it may be large (Adobe's XMP is often
 * tens of kB). Unreadable counts as compressed.
 */
function iTXtCompressed(b: Uint8Array, data: number, len: number): boolean {
  const end = Math.min(data + len, b.length);
  const nul = b.subarray(data, Math.min(end, data + 80)).indexOf(0);
  return nul < 0 || data + nul + 1 >= end || b[data + nul + 1] !== 0;
}

function checkPngChunks(b: Uint8Array): void {
  // A palette PNG must give its palette before its pixels: ffmpeg decodes one that does not
  // with an empty palette (a blank logo, measured), browsers refuse it.
  const paletted = b.length > 25 && b[25] === 3;
  let palette = false;
  let i = 8;
  while (i + 12 <= b.length) {
    const len = ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
    const type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
    if ((type === "zTXt" || (type === "iTXt" && iTXtCompressed(b, i + 8, len)) || type === "iCCP") && len > MAX_PNG_COMPRESSED_CHUNK) throw new LogoUnsafeError(`a ${len}-byte ${type} chunk`);
    if (type === "IHDR" && i !== 8) throw new LogoUnsafeError("a second PNG header");
    if (type === "PLTE") palette = true;
    if (type === "IDAT" && paletted && !palette) throw new LogoUnsafeError("a palette PNG whose pixels come before its palette");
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
          // Inflated under the same bound a profile may have (a 64 kB chunk can hold 67 MB of zeros).
          return new Uint8Array(inflateSync(body.subarray(nul + 2), { maxOutputLength: MAX_ICC_PROFILE }));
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

/** The largest ICC profile a logo's colour may carry (sRGB 3 kB, Display P3 0.5 kB; a 64 kB one is generous). */
const MAX_ICC_PROFILE = 64 * 1024;
/** The colour chunks besides iCCP that travel with a PNG's pixels, and their only valid sizes. */
const COLOUR_CHUNK_SIZE: Record<string, number> = { sRGB: 1, gAMA: 4, cHRM: 32 };

/**
 * The colour chunks of a source, as fresh PNG chunks for the re-encoded logo,
 * so a browser draws its pixels as it drew the upload's: its ICC profile
 * (from a PNG's first iCCP or a JPEG's APP2 parts, inflated under a 64 kB
 * bound, RGB only: the logo is RGBA) as ONE new iCCP chunk of at most 64 kB;
 * without one, from a PNG at most one each of sRGB, gAMA and cHRM, of their fixed sizes. ffmpeg decodes
 * the raw values and does not convert them, so the metadata must travel with
 * them; nothing else does (every overlay decode would inflate what is carried).
 */
export function colourChunks(b: Uint8Array): Uint8Array[] {
  try {
    const format = sniffLogo(b);
    if (format !== "png" && format !== "jpeg") return [];
    const out: Uint8Array[] = [];
    const p = iccProfile(b);
    if (p && p.length >= 128 && p.length <= MAX_ICC_PROFILE && String.fromCharCode(p[16], p[17], p[18], p[19]) === "RGB ") {
      const data = Buffer.concat([Buffer.from("ICC Profile\0\0", "latin1"), deflateSync(p)]);
      // Within the limit our own header check puts on an iCCP (an incompressible 64 kB profile is not).
      if (data.length <= MAX_PNG_COMPRESSED_CHUNK) out.push(pngChunk("iCCP", data));
    }
    // With an ICC profile, the PNG spec leaves out sRGB, gAMA and cHRM (the profile says it all).
    if (format === "png" && !out.length) {
      const seen = new Set<string>();
      let i = 8;
      while (i + 12 <= b.length) {
        const len = ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
        const type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
        if (type === "IDAT" || type === "IEND" || i + 12 + len > b.length) break;
        if (COLOUR_CHUNK_SIZE[type] === len && !seen.has(type)) {
          seen.add(type);
          out.push(pngChunk(type, b.subarray(i + 8, i + 8 + len)));
        }
        i += 12 + len;
      }
    }
    return out;
  } catch {
    return [];
  }
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const c = Buffer.alloc(12 + data.length);
  c.writeUInt32BE(data.length, 0);
  c.write(type, 4, "latin1");
  Buffer.from(data).copy(c, 8);
  c.writeUInt32BE(crc32(c.subarray(4, 8 + data.length)), 8 + data.length);
  return new Uint8Array(c);
}

/** A PNG file with chunks inserted right after its IHDR (a no-op without any). */
export async function addPngChunks(file: string, chunks: Uint8Array[]): Promise<void> {
  if (!chunks.length) return;
  const png = new Uint8Array(await fs.readFile(file));
  if (sniffLogo(png) !== "png") return;
  await fs.writeFile(file, Buffer.concat([png.subarray(0, 33), ...chunks, png.subarray(33)]));
}

/**
 * The size a logo file may be decoded at, from its header: its own size up to
 * MAX_LOGO_MEGAPIXELS; a baseline JPEG up to MAX_SOURCE_MEGAPIXELS is decoded
 * by the decoder at 1/2–1/8 (`lowres`), never in full. Anything else over the
 * limit (a PNG, a WebP, a progressive JPEG, whose decoders cannot do that)
 * throws LogoTooLargeError before any decoder runs.
 */
export function decodePlan(b: Uint8Array, maxMegapixels = MAX_LOGO_MEGAPIXELS): { header: ImageHeader; lowres: number; decoded: { width: number; height: number } } {
  const header = imageHeader(b);
  if (!header) throw new Error("cannot read logo size");
  const pixels = header.width * header.height;
  // Over the pixel limit, or a side over MAX_LOGO_SIDE (an extreme shape costs memory out of all proportion to its pixels).
  const tooBig = (d: { width: number; height: number }) => d.width * d.height > maxMegapixels * 1_000_000 || Math.max(d.width, d.height) > MAX_LOGO_SIDE;
  let lowres = 0;
  let decoded = { width: header.width, height: header.height };
  if (tooBig(decoded)) {
    // A baseline JPEG is decoded at 1/2-1/8 by the decoder itself: the limits apply to that size.
    if (header.format !== "jpeg" || !header.baseline || pixels > MAX_SOURCE_MEGAPIXELS * 1_000_000) throw new LogoTooLargeError(header.width, header.height);
    while (tooBig(decoded) && lowres < 3) {
      lowres++;
      decoded = { width: Math.ceil(header.width / 2 ** lowres), height: Math.ceil(header.height / 2 ** lowres) };
    }
    if (tooBig(decoded)) throw new LogoTooLargeError(header.width, header.height);
  }
  return { header, lowres, decoded };
}

/** Decodes an image to RGBA at most `side` px on its longest edge, turned by its EXIF orientation. */
export async function decodeRgba(
  file: string,
  side = ANALYSIS_SIDE,
  maxMegapixels = MAX_LOGO_MEGAPIXELS,
  /** The cap self-check's own decode, at the cap it tests (checkLogoCap). */
  selfCheck?: { capKb: number | null },
): Promise<Rgba & { sourceWidth: number; sourceHeight: number }> {
  assertLocalMedia(file);
  // A logo is at most a few MB (MAX_LOGO_BYTES): its header is read in full, in JS, first.
  const bytes = new Uint8Array(await fs.readFile(file));
  const { header, lowres, decoded } = decodePlan(bytes, maxMegapixels);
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
    : `${ORIENT_FILTER[orientation] ?? ""}scale=${width}:${height}:flags=area+accurate_rnd,format=rgba`;
  const { stdout } = await runLogoFfmpeg(
    [
      "-v", "error", "-noautorotate",
      // The decoder checks the frame it is about to allocate against the size the header promised (checked
      // before -lowres), whatever else is in the file, and no single allocation may pass 256 MB.
      ...logoDecodeArgs(logoPixelCeiling(header.width, header.height)),
      ...(lowres ? ["-lowres", String(lowres)] : []), ...safeInputArgs("image"), "-i", assertLocalMedia(file),
      "-frames:v", "1", "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgba", "pipe:1",
    ],
    { buffer: true, maxBuffer: width * height * 4 + 1024, selfCheck },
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
    await runLogoFfmpeg([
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
      /**
       * The cleaned mark's own colours (cleaned here, not measured only). `analysis` reads the file as
       * uploaded: for a photographed print that is mostly paper, shadow and table (logoBrandAnalysis).
       */
      colours?: { brand?: string; accent?: string };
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
  /**
   * The upload's own size limit (default MAX_LOGO_MEGAPIXELS). ClipForge branding allows 25 MP (a 5000 px
   * square export); the address-space cap still bounds what any decode may use.
   */
  maxMegapixels?: number;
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
  let colour: Uint8Array[] = [];
  try {
    const clean = firstImage(bytes);
    decodePlan(clean, opts.maxMegapixels);
    await fs.writeFile(raw, clean);
    const img = await decodeRgba(raw, NORMALISED_SIDE, opts.maxMegapixels);
    source = { width: img.sourceWidth, height: img.sourceHeight };
    await encodePng(img, file, workDir);
    // The upload's colour profile and gamma travel with its pixels (a P3 logo stays P3 in Chrome).
    colour = colourChunks(clean);
    await addPngChunks(file, colour);
  } catch (e) {
    await fs.rm(file, { force: true });
    // Not the file's fault (the machine killed ffmpeg, the disk is full): the caller retries, the clinic is not told.
    if (e instanceof LogoDecodeInterruptedError || isLocalError(e)) throw e;
    return { ok: false, reason: e instanceof LogoTooLargeError ? "too-large" : "undecodable", detail: decodeFailureDetail(e) };
  } finally {
    await fs.rm(raw, { force: true });
  }
  let analysis: LogoAnalysis;
  try {
    analysis = await analyse(file);
  } catch (e) {
    await fs.rm(file, { force: true });
    if (e instanceof LogoDecodeInterruptedError || isLocalError(e)) throw e;
    return { ok: false, reason: e instanceof LogoTooLargeError ? "too-large" : "undecodable", detail: decodeFailureDetail(e) };
  }
  const normalise = opts.normalise === undefined ? normaliseLogoFile : opts.normalise;
  if (!normalise) return { ok: true, file, analysis };
  try {
    // The file's own marker first (logo-marker.ts): it wins over anything stored or guessed.
    const marker = readLogoDecision(bytes);
    const fixed = marker ? { treatment: marker.treatment, plate: marker.plate } : opts.fixed;
    const mode = marker ? marker.mode : opts.mode;
    const original = mode === "original";
    // Where the upload came from (camera tags, a lossless file), read off its own bytes: the PNG
    // re-encoded above says nothing of it. Only a camera photo is ever cleaned as a photographed print.
    const origin = logoOrigin(bytes);
    // Decided before (the browser cleaned it, or the clinic chose its original): measured only.
    if (fixed) {
      const n = await normalise(file, workDir, { keepOriginal: true, fixed, brandColor: opts.brandColor, origin });
      const quality: LogoQuality = { ...n.result.quality, mode: mode ?? "cleaned", source: bounded(source) };
      return { ok: true, file, analysis, style: n.result.style, quality, ...(marker ? { marked: true } : {}) };
    }
    const n = await normalise(file, workDir, { keepOriginal: original, brandColor: opts.brandColor, origin });
    if (n.file !== file) await addPngChunks(n.file, colour);
    // The clinic's own file, as it chose: drawn as before, only never larger than its pixels allow.
    const style: LogoStyle = original ? { ...logoStyleOf(analysis), pixels: n.result.style.pixels, layout: n.result.style.layout } : n.result.style;
    // Only a photographed print cleaned here lends the cleaned mark's colours (logoBrandAnalysis); every
    // other logo keeps main's reading of the upload.
    const colours = original || !n.result.report.print ? undefined : { brand: n.result.report.brand, accent: n.result.report.accent };
    return { ok: true, file: original ? file : n.file, analysis, style, quality: { ...n.result.quality, source: bounded(source) }, ...(colours ? { colours } : {}) };
  } catch {
    return { ok: true, file, analysis };
  }
}
