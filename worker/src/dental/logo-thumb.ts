/**
 * A small, area-averaged copy of a decoded logo (at most 64 px on its longest side, RGBA), so the
 * invariant test can compare this branch's pixels with main's within a tolerance on a machine whose
 * ffmpeg decodes a JPEG a rounding apart (review round 4). Shared by freeze-main.mts and the test.
 * It lives in src/ because the worker image compiles src/ alone (tsc includes the tests).
 */
export type Thumb = { width: number; height: number; data: string };

export function thumb(img: { width: number; height: number; data: ArrayLike<number> }, side = 64): Thumb {
  const s = Math.max(1, Math.max(img.width, img.height) / side);
  const w = Math.max(1, Math.round(img.width / s));
  const h = Math.max(1, Math.round(img.height / s));
  const sum = new Float64Array(w * h * 4);
  const count = new Float64Array(w * h);
  for (let y = 0; y < img.height; y++) {
    const ty = Math.min(h - 1, Math.floor((y * h) / img.height));
    for (let x = 0; x < img.width; x++) {
      const t = ty * w + Math.min(w - 1, Math.floor((x * w) / img.width));
      const i = (y * img.width + x) * 4;
      for (let c = 0; c < 4; c++) sum[t * 4 + c] += img.data[i + c];
      count[t]++;
    }
  }
  const out = Buffer.alloc(w * h * 4);
  for (let t = 0; t < w * h; t++) for (let c = 0; c < 4; c++) out[t * 4 + c] = Math.round(sum[t * 4 + c] / Math.max(1, count[t]));
  return { width: w, height: h, data: out.toString("base64") };
}

/** Mean and largest absolute difference per channel value (0-255) between two thumbs of one size. */
export function thumbDiff(a: Thumb, b: Thumb): { mean: number; max: number } {
  if (a.width !== b.width || a.height !== b.height) return { mean: Infinity, max: Infinity };
  const x = Buffer.from(a.data, "base64");
  const y = Buffer.from(b.data, "base64");
  let total = 0;
  let max = 0;
  for (let i = 0; i < x.length; i++) {
    const d = Math.abs(x[i] - y[i]);
    total += d;
    if (d > max) max = d;
  }
  return { mean: total / Math.max(1, x.length), max };
}
