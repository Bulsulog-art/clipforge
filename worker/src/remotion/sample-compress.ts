import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { SOCIAL_TARGET, measureLoudness, type LoudnessTarget } from "../dental/audio-master.js";
import { TOLERANCE_LU, type Loudness } from "./loudness-guard.js";

/**
 * The website samples' compression (web/public/dentvideo/samples, docs/PREVIEW_RERENDER.md),
 * with the loudness guard built in.
 *
 * The samples were a render squeezed to about 1 MB: H.264 at ~240 kbps and AAC at
 * 96 kbps, which threw away most of what the 2K render holds (KM-199). Since
 * video quality v2 (2026-12-10) the video is H.264 CRF 19 at the render's own
 * 1440x2560, capped at 6 Mbps (about 3-6 Mbps for a sample), audio AAC 96 kbps. That second AAC encode used to be a bare ffmpeg command with no limiter.
 * A low-bitrate AAC encode rebuilds the waveform with overshoots, so a render that
 * left the guard at -1.5 dBTP came out of it at up to 0.0 dBTP (KM-57: five
 * published samples between -0.6 and 0.0). So the compression is not finished
 * until its own output is measured:
 *
 *  1. one linear gain onto the target if the source is more than half the
 *     tolerance off it (a mastered render is not touched);
 *  2. a 4x-oversampled true-peak limiter `marginDb` under the ceiling, leaving
 *     the AAC encoder room to overshoot;
 *  3. encode, measure the encoded file (EBU R128 true peak, with 0.2 dB of
 *     measured headroom under the ceiling);
 *  4. still over the ceiling or off the loudness target: try again with a
 *     larger margin (the video is encoded once and copied after that);
 *  5. no margin works: throw. A hot file is never written to `output`.
 */

/** The samples' encode: constant quality (CRF 18-20 band), capped so a busy scene cannot balloon the file. About 8-20 MB for 20-30 s. */
export const SAMPLE_VIDEO = { crf: 19, maxKbps: 6000, bufKbps: 12000 } as const;
export const SAMPLE_AUDIO_KBPS = 96;

/** Limiter ceilings tried, in dB under the target's true-peak ceiling. 96 kbps AAC overshoots by up to ~1.5 dB. */
export const SAMPLE_LIMIT_MARGINS_DB = [1, 1.5, 2, 2.5, 3] as const;

/** The gain a source needs: none when it is already within half the tolerance (or silent). */
export function sampleGainDb(m: Loudness, target: LoudnessTarget = SOCIAL_TARGET): number {
  if (!Number.isFinite(m.I) || m.I < -50) return 0;
  const off = target.I - m.I;
  return Math.abs(off) <= TOLERANCE_LU / 2 ? 0 : Math.round(off * 100) / 100;
}

/** Gain, then a 4x-oversampled (true-peak) limiter `marginDb` under the ceiling, back to 48 kHz. */
export function sampleAudioFilter(gainDb: number, marginDb: number, target: LoudnessTarget = SOCIAL_TARGET): string {
  const ceiling = Math.pow(10, (target.TP - marginDb) / 20).toFixed(4);
  return [
    ...(gainDb ? [`volume=${gainDb}dB`] : []),
    "aresample=192000",
    `alimiter=limit=${ceiling}:attack=1:release=60:level=false:latency=true`,
    "aresample=48000",
  ].join(",");
}

/**
 * Measured headroom kept under the ceiling. ffmpeg's ebur128 summary prints one
 * decimal, so a file reading "-1.0" may really peak at -0.96: a pass needs -1.2.
 */
export const SAMPLE_TP_HEADROOM_DB = 0.2;

/** Does a measured file pass: true peak SAMPLE_TP_HEADROOM_DB under the ceiling and integrated loudness within the tolerance. */
export function samplePasses(m: Loudness, target: LoudnessTarget = SOCIAL_TARGET): boolean {
  return Number.isFinite(m.TP) && m.TP <= target.TP - SAMPLE_TP_HEADROOM_DB && Number.isFinite(m.I) && Math.abs(m.I - target.I) <= TOLERANCE_LU;
}

export type SampleVideoMode =
  /** Encode the video to the sample budget (a fresh render). */
  | "encode"
  /** Copy the video stream as it is (a file that is already a compressed sample: only its audio is redone). */
  | "copy";

/**
 * ffmpeg arguments for one attempt. Audio always comes from `audioSource`, the
 * video from `videoSource` (the same file on the first attempt; the first
 * attempt's output after that, copied).
 */
export function sampleArgs(a: {
  audioSource: string;
  videoSource: string;
  output: string;
  video: SampleVideoMode;
  gainDb: number;
  marginDb: number;
  target?: LoudnessTarget;
}): string[] {
  const video =
    a.video === "encode"
      ? [
          "-c:v", "libx264", "-preset", "slow", "-profile:v", "high", "-pix_fmt", "yuv420p",
          "-crf", String(SAMPLE_VIDEO.crf), "-maxrate", `${SAMPLE_VIDEO.maxKbps}k`, "-bufsize", `${SAMPLE_VIDEO.bufKbps}k`,
        ]
      : ["-c:v", "copy"];
  return [
    "-y",
    "-i", a.audioSource,
    "-i", a.videoSource,
    "-map", "1:v:0", "-map", "0:a:0",
    ...video,
    "-af", sampleAudioFilter(a.gainDb, a.marginDb, a.target),
    "-c:a", "aac", "-b:a", `${SAMPLE_AUDIO_KBPS}k`, "-ar", "48000",
    "-movflags", "+faststart",
    a.output,
  ];
}

function ffmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) =>
    execFile("ffmpeg", ["-hide_banner", "-nostats", "-v", "error", ...args], { maxBuffer: 16 << 20 }, (err, _o, stderr) =>
      err ? reject(new Error(`ffmpeg: ${String(stderr).trim().split("\n").slice(-2).join(" | ") || err.message}`)) : resolve(),
    ),
  );
}

export type SampleCompressResult = { before: Loudness; after: Loudness; gainDb: number; marginDb: number; attempts: number };

/**
 * Compress `input` into `output` as a website sample, and prove its loudness:
 * resolves only when `output` measures SAMPLE_TP_HEADROOM_DB under the true-peak ceiling and
 * within TOLERANCE_LU of the target. Otherwise rejects and leaves `output`
 * untouched. `input` and `output` may be the same file.
 */
export async function compressSample(
  input: string,
  output: string,
  opts: { video?: SampleVideoMode; target?: LoudnessTarget; measure?: (f: string) => Promise<Loudness> } = {},
): Promise<SampleCompressResult> {
  const target = opts.target ?? SOCIAL_TARGET;
  const measure = opts.measure ?? measureLoudness;
  const before = await measure(input);
  if (!Number.isFinite(before.I) || before.I < -50) throw new Error(`${input}: no audible audio (${before.I} LUFS)`);
  const gainDb = sampleGainDb(before, target);
  const base = output.replace(/\.mp4$/i, "");
  const firstVideo = `${base}.sample-video.mp4`;
  const tries: string[] = [];
  let videoSource = input;
  let video: SampleVideoMode = opts.video ?? "encode";
  try {
    for (const [i, marginDb] of SAMPLE_LIMIT_MARGINS_DB.entries()) {
      const tmp = `${base}.sample-try${i}.mp4`;
      await ffmpeg(sampleArgs({ audioSource: input, videoSource, output: tmp, video, gainDb, marginDb, target }));
      const after = await measure(tmp);
      tries.push(`${marginDb} dB → ${after.I} LUFS / ${after.TP} dBTP`);
      if (samplePasses(after, target)) {
        await fs.rename(tmp, output);
        return { before, after, gainDb, marginDb, attempts: i + 1 };
      }
      // Encode the video once; later attempts only redo the audio.
      if (videoSource === input && video === "encode") {
        await fs.rename(tmp, firstVideo);
        videoSource = firstVideo;
        video = "copy";
      } else {
        await fs.rm(tmp, { force: true });
      }
    }
  } finally {
    await fs.rm(firstVideo, { force: true }).catch(() => {});
    for (const i of SAMPLE_LIMIT_MARGINS_DB.keys()) await fs.rm(`${base}.sample-try${i}.mp4`, { force: true }).catch(() => {});
  }
  throw new Error(`${path.basename(input)}: no limiter margin brings it to ≤ ${target.TP - SAMPLE_TP_HEADROOM_DB} dBTP at ${target.I} ± ${TOLERANCE_LU} LUFS (${tries.join("; ")})`);
}
