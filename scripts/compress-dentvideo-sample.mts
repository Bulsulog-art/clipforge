/**
 * Compress a rendered video into a website sample (web/public/dentvideo/samples),
 * with the loudness guard on the compressed file, and write its poster.
 *
 *   cd worker && npx tsx ../scripts/compress-dentvideo-sample.mts <render.mp4> <sample.mp4> [--poster sample.jpg] [--copy-video]
 *
 * --copy-video: the input is already a compressed sample; keep its video stream
 *   and redo only the audio (what fixed the KM-57 files).
 * --poster: frame 0.9 s at 1440x2560, JPEG -q:v 3 (about quality 85), as every sample's poster
 *   since video quality v2 (was 540x960 before; KM-199).
 *
 * Exits non-zero, and leaves the output as it was, when the compressed file
 * would peak over -1 dBTP or miss -14 ± 1 LUFS (worker/src/remotion/sample-compress.ts).
 * No API call.
 */
import { execFileSync } from "node:child_process";
import { compressSample } from "../worker/src/remotion/sample-compress.ts";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const copyVideo = args.includes("--copy-video");
if (copyVideo) args.splice(args.indexOf("--copy-video"), 1);
const poster = flag("poster");
const [input, output] = args;
if (!input || !output) {
  console.error("usage: compress-dentvideo-sample.mts <render.mp4> <sample.mp4> [--poster sample.jpg] [--copy-video]");
  process.exit(2);
}

const r = await compressSample(input, output, { video: copyVideo ? "copy" : "encode" });
console.log(
  `${output}: ${r.before.I} LUFS / ${r.before.TP} dBTP → ${r.after.I} LUFS / ${r.after.TP} dBTP` +
    ` (gain ${r.gainDb} dB, limiter ${r.marginDb} dB under the ceiling, ${r.attempts} attempt${r.attempts > 1 ? "s" : ""})`,
);
if (poster) {
  execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", "0.9", "-i", output, "-frames:v", "1", "-vf", "scale=1440:2560:flags=lanczos", "-q:v", "3", poster]);
  console.log(`${poster}: poster at 0.9 s`);
}
