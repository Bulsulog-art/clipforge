import { dimensions, type AspectId, type ScenePlan } from "./scene-plan.js";

/**
 * How sharp a DentVideo video is, and the rule that keeps it that way.
 *
 * Owner rule (2026-12-09): every video a clinic receives is at least 2K
 * (1440x2560 vertical), rendered natively, never a 1080 video stretched up,
 * and no picture in it is drawn larger than its own pixels.
 *
 * How it is met:
 *  - The compositions stay authored at 1080 wide (every size in theme.ts,
 *    primitives.tsx and the logo rules is in px at 1080). The render asks
 *    Chrome for OUTPUT_SCALE device pixels per CSS pixel (Remotion's `scale`),
 *    so text, shapes and the logo's vector edges are drawn at 1440x2560, not
 *    enlarged afterwards, and the layout is exactly the reviewed one.
 *  - Frames leave Chrome as PNG, not Remotion's default JPEG at quality 80,
 *    and x264 encodes them at ENCODE.crf (high profile, yuv420p, AAC, faststart).
 *  - Pictures: a stock clip, a library photo or a logo is drawn only when its
 *    own pixels cover what the frame asks of it, motion zoom included, within
 *    MAX_SOURCE_UPSCALE. A clip is taken from a rendition that large or the
 *    scene does without it; a photo without a 2K file is left out; a small
 *    logo is drawn smaller. What was drawn is reported (SourceSize) and the
 *    QA step (steps/qa.ts) fails a video whose output or any source breaks
 *    the rule (KM-192).
 */

/** The smallest frame a customer video may have, per aspect: 2K. */
export const MIN_OUTPUT: Record<AspectId, { width: number; height: number }> = {
  "9:16": { width: 1440, height: 2560 },
  "1:1": { width: 1440, height: 1440 },
  "16:9": { width: 2560, height: 1440 },
};

/** Device pixels per authored (1080-wide) pixel: 1080x1920 → 1440x2560. */
export const OUTPUT_SCALE = 4 / 3;

/**
 * How far a picture may be enlarged before it reads soft. 1.1 leaves room
 * for rounding and a hair of motion, nothing more.
 */
export const MAX_SOURCE_UPSCALE = 1.1;

/**
 * The largest zoom the composition applies on top of "cover", per kind:
 * photos drift between 1.04 and 1.12 (background-layer.tsx photoFrame),
 * footage creeps to 1.06 (animation.ts kenBurns). Tested against the code.
 */
export const MOTION_ZOOM = { footage: 1.06, photo: 1.12, logo: 1 } as const;

/** What the final encode is asked for (render-plan.ts). */
export const ENCODE = {
  /** x264 constant quality. 23 (the old value) smeared fine serif strokes and photo grain; 17 keeps them. */
  crf: 17,
  /** Frames leave Chrome lossless. Remotion's default is JPEG at quality 80 for h264. */
  imageFormat: "png" as "png" | "jpeg",
  /** Only read when imageFormat is "jpeg" (the bench's comparison). */
  jpegQuality: undefined as number | undefined,
  pixelFormat: "yuv420p" as const,
  /** Instagram and TikTok recompress; AAC at 192k leaves their encoder a clean source. */
  audioBitrate: "192k" as `${number}k`,
};

/**
 * The scale DentVideo renders at: OUTPUT_SCALE, or DENTVID_OUTPUT_SCALE when
 * it asks for more (1.5 = 1620x2880, 2 = 2160x3840). Never less: a value
 * under OUTPUT_SCALE, or one that is not a number, gives OUTPUT_SCALE.
 */
export function dentvidOutputScale(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.DENTVID_OUTPUT_SCALE);
  if (!env.DENTVID_OUTPUT_SCALE?.trim() || !Number.isFinite(n)) return OUTPUT_SCALE;
  return Math.min(2, Math.max(OUTPUT_SCALE, n));
}

/** The output frame for an authored size at `scale` (Remotion rounds the same way). */
export function outputSize(authored: { width: number; height: number }, scale: number): { width: number; height: number } {
  return { width: Math.round(authored.width * scale), height: Math.round(authored.height * scale) };
}

type Size = { width: number; height: number };

/** The frame a DentVideo render of `plan` comes out at (what QA expects). */
export function dentvidFrame(plan: Pick<ScenePlan, "aspect">, env: Record<string, string | undefined> = process.env): Size {
  return outputSize(dimensions(plan as ScenePlan), dentvidOutputScale(env));
}

/** How much a picture is enlarged to cover `frame` (object-fit: cover). Below 1 it is shrunk. */
export function coverScale(src: Size, frame: Size): number {
  if (!(src.width > 0) || !(src.height > 0)) return Infinity;
  return Math.max(frame.width / src.width, frame.height / src.height);
}

/** The enlargement of a full-frame picture at its largest moment: cover, then the composition's zoom. */
export function fullFrameUpscale(kind: "footage" | "photo", src: Size, frame: Size): number {
  return coverScale(src, frame) * MOTION_ZOOM[kind];
}

/** Whether a full-frame picture this size may be drawn in `frame`. */
export function coversFrame(kind: "footage" | "photo", src: Size, frame: Size, max = MAX_SOURCE_UPSCALE): boolean {
  return fullFrameUpscale(kind, src, frame) <= max + 1e-9;
}

/** One picture a render drew: what it is, its own size and how much it was enlarged at most. */
export type SourceSize = {
  kind: "footage" | "photo" | "logo";
  /** A Pexels id, a library id, "logo": enough for the owner to find it. */
  name: string;
  width: number;
  height: number;
  upscale: number;
};

/**
 * The QA verdict on sharpness: the output frame against the 2K floor, and
 * every picture against MAX_SOURCE_UPSCALE. Empty when the video is sharp.
 */
export function sharpnessIssues(
  output: Size,
  opts: { aspect?: AspectId; sources?: readonly SourceSize[]; max?: number } = {},
): string[] {
  const min = MIN_OUTPUT[opts.aspect ?? (output.width < output.height ? "9:16" : output.width > output.height ? "16:9" : "1:1")];
  const max = opts.max ?? MAX_SOURCE_UPSCALE;
  const issues: string[] = [];
  if (output.width < min.width || output.height < min.height) {
    issues.push(`resolution ${output.width}x${output.height} is below 2K (${min.width}x${min.height})`);
  }
  for (const s of opts.sources ?? []) {
    if (!(s.upscale <= max + 1e-9)) {
      issues.push(`${s.kind} ${s.name} (${s.width}x${s.height}) drawn ${Number.isFinite(s.upscale) ? s.upscale.toFixed(2) : "?"}x its size (max ${max}x)`);
    }
  }
  return issues;
}

/**
 * The size a logo's pixels allow it to be drawn at, in authored px, when
 * every authored px is `scale` device px: the logo pipeline already never
 * draws a logo above LOGO_MAX_UPSCALE times its pixels (logo-style.ts); at a
 * higher output scale the same CSS size needs more pixels, so the pixels the
 * style is given are reduced until the cap lands at MAX_SOURCE_UPSCALE in
 * device pixels. A large logo is not affected (its box is set by the frame).
 */
export function logoPixelsForScale(pixels: Size, scale: number, logoMaxUpscale: number, max = MAX_SOURCE_UPSCALE): Size {
  const k = max / (logoMaxUpscale * scale);
  return { width: Math.max(1, Math.floor(pixels.width * k)), height: Math.max(1, Math.floor(pixels.height * k)) };
}

/**
 * Width and height of a PNG or JPEG from its header, or undefined. Enough to
 * measure what a render is about to draw without decoding it.
 */
export function imageSize(buf: Uint8Array): Size | undefined {
  // PNG: signature, then IHDR's width and height (big-endian) at 16 and 20.
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf[12] === 0x49 && buf[13] === 0x48 && buf[14] === 0x44 && buf[15] === 0x52) {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const width = dv.getUint32(16);
    const height = dv.getUint32(20);
    return width > 0 && height > 0 ? { width, height } : undefined;
  }
  // JPEG: walk the segments to the first frame header (SOF0-SOF15 but DHT, JPG and DAC).
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) return undefined;
      const marker = buf[i + 1];
      if (marker === 0xff) {
        i++;
        continue;
      }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        i += 2;
        continue;
      }
      const len = (buf[i + 2] << 8) | buf[i + 3];
      if (len < 2) return undefined;
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        const height = (buf[i + 5] << 8) | buf[i + 6];
        const width = (buf[i + 7] << 8) | buf[i + 8];
        return width > 0 && height > 0 ? { width, height } : undefined;
      }
      if (marker === 0xd9 || marker === 0xda) return undefined;
      i += 2 + len;
    }
  }
  return undefined;
}
