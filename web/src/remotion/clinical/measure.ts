// GENERATED from worker/src/remotion/clinical/measure.ts by scripts/sync-remotion.mjs — do not edit here.
// Edit the worker file and re-run the script; web/src/remotion/sync.test.ts checks they match.
import { estimateMeasure, type Measure } from "./layout";

/**
 * Text width measured on the real glyphs: a canvas in the renderer's Chromium
 * (and in the browser preview), with the same system fonts the frame uses.
 * Outside a browser (tests) it falls back to the generous estimate.
 */
let ctx: CanvasRenderingContext2D | null | undefined;

export const measureText: Measure = (text, size, weight, font) => {
  if (ctx === undefined) {
    ctx = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
  }
  if (!ctx) return estimateMeasure(text, size, weight, font);
  ctx.font = `${weight} ${size}px ${font}`;
  return ctx.measureText(text).width;
};

/** Width with letter-spacing (em) added between glyphs, as CSS draws it. */
export function measureTracked(text: string, size: number, weight: number, font: string, tracking: number): number {
  return measureText(text, size, weight, font) + Math.max(0, [...text].length) * tracking * size;
}
