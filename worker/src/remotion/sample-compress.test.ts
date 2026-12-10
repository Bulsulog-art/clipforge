import { beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { measureLoudness } from "../dental/audio-master.js";
import { TOLERANCE_LU } from "./loudness-guard.js";
import {
  SAMPLE_AUDIO_KBPS,
  SAMPLE_LIMIT_MARGINS_DB,
  compressSample,
  sampleArgs,
  sampleAudioFilter,
  sampleGainDb,
  samplePasses,
} from "./sample-compress.js";

describe("sample compression settings (KM-57)", () => {
  it("leaves a mastered render's loudness alone and corrects one that is off", () => {
    expect(sampleGainDb({ I: -14.4, TP: -0.1 })).toBe(0); // es/primer-diente: on target, peaks too hot
    expect(sampleGainDb({ I: -14.3, TP: -2 })).toBe(0);
    expect(sampleGainDb({ I: -14.6, TP: -2 })).toBe(0.6);
    expect(sampleGainDb({ I: -16.2, TP: -4 })).toBe(2.2);
    expect(sampleGainDb({ I: NaN, TP: NaN })).toBe(0); // never raises silence
  });

  it("limits at true peak (4x oversampled) under the ceiling before the AAC encode", () => {
    const f = sampleAudioFilter(0, 1);
    expect(f).not.toContain("volume=");
    expect(f).toContain("aresample=192000");
    expect(f).toMatch(/alimiter=limit=0\.7943/); // 10^(-2/20): 1 dB under -1 dBTP
    expect(sampleAudioFilter(1.2, 2)).toMatch(/^volume=1\.2dB,.*alimiter=limit=0\.7079/);
    expect(SAMPLE_LIMIT_MARGINS_DB[0]).toBeGreaterThanOrEqual(1);
  });

  it("passes only at or under -1.2 dBTP (0.2 dB measured headroom) and within the loudness tolerance", () => {
    expect(samplePasses({ I: -14.3, TP: -1.4 })).toBe(true);
    expect(samplePasses({ I: -14.3, TP: -1.2 })).toBe(true);
    expect(samplePasses({ I: -14.3, TP: -1.0 })).toBe(false); // one decimal: may really be -0.96
    expect(samplePasses({ I: -14.3, TP: -1.1 })).toBe(false);
    expect(samplePasses({ I: -14.4, TP: 0 })).toBe(false); // es/primer-diente as published
    expect(samplePasses({ I: -14.1, TP: -0.6 })).toBe(false); // pl/bol-po-lodach as published
    expect(samplePasses({ I: -14 - TOLERANCE_LU - 0.1, TP: -3 })).toBe(false);
    expect(samplePasses({ I: -14, TP: NaN })).toBe(false); // a failed measurement is not a pass
  });

  it("encodes to the sample budget, or copies the video when only the audio is redone", () => {
    const enc = sampleArgs({ audioSource: "a.mp4", videoSource: "a.mp4", output: "o.mp4", video: "encode", gainDb: 0, marginDb: 1 });
    expect(enc.join(" ")).toContain("-c:v libx264 -preset slow -profile:v high -pix_fmt yuv420p -crf 19 -maxrate 6000k -bufsize 12000k");
    expect(enc.join(" ")).toContain(`-c:a aac -b:a ${SAMPLE_AUDIO_KBPS}k`);
    expect(enc.join(" ")).toContain("-movflags +faststart");
    expect(enc[enc.indexOf("-af") + 1]).toContain("alimiter");
    const copy = sampleArgs({ audioSource: "a.mp4", videoSource: "v.mp4", output: "o.mp4", video: "copy", gainDb: 0, marginDb: 2 });
    expect(copy.join(" ")).toContain("-c:v copy");
    expect(copy.join(" ")).toContain("-map 1:v:0 -map 0:a:0");
  });
});

const hasFfmpeg = (() => {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!hasFfmpeg)("compressSample on a real render", () => {
  /** A render the guard left at -1.3 dBTP / -13.4 LUFS, which a bare 96 kbps AAC encode pushes over -1 dBTP. */
  const hotRender = (dir: string) => {
    const file = path.join(dir, "render.mp4");
    execFileSync("ffmpeg", [
      "-v", "error", "-y",
      "-f", "lavfi", "-i", "color=c=0x0E7490:s=108x192:d=6:r=30",
      "-f", "lavfi", "-i", "anoisesrc=d=6:c=pink:a=0.5:seed=1,volume=7.5dB,aresample=192000,alimiter=limit=0.8414:attack=1:release=60:level=false,aresample=48000",
      "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", file,
    ]);
    return file;
  };

  it("the bare 96 kbps compression overshoots; the guarded one ends at or under -1 dBTP on -14 ± 1 LUFS", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "samplecomp-"));
    const src = hotRender(dir);
    // What docs/PREVIEW_RERENDER.md used to run: no limiter.
    const bare = path.join(dir, "bare.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", src, "-c:v", "copy", "-c:a", "aac", "-b:a", "96k", bare]);
    expect((await measureLoudness(bare)).TP).toBeGreaterThan(-1); // the test source reproduces KM-57

    const out = path.join(dir, "sample.mp4");
    const r = await compressSample(src, out);
    const m = await measureLoudness(out);
    expect(m.TP).toBeLessThanOrEqual(-1.2);
    expect(Math.abs(m.I - -14)).toBeLessThanOrEqual(TOLERANCE_LU);
    expect(r.after.TP).toBe(m.TP);
    const probe = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,bit_rate", "-of", "csv=p=0", out]).toString();
    expect(probe).toMatch(/h264/);
    expect(probe).toMatch(/aac,9\d{4}/); // ~96 kbps
    fs.rmSync(dir, { recursive: true, force: true });
  }, 120_000);

  it("redoes only the audio of an already compressed sample, in place, video stream untouched", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "samplecomp-"));
    const src = hotRender(dir);
    const sample = path.join(dir, "sample.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", src, "-c:v", "copy", "-c:a", "aac", "-b:a", "96k", sample]);
    const videoMd5 = () => execFileSync("ffmpeg", ["-v", "error", "-i", sample, "-map", "0:v", "-c", "copy", "-f", "md5", "-"]).toString();
    const before = videoMd5();
    await compressSample(sample, sample, { video: "copy" });
    expect(videoMd5()).toBe(before);
    expect((await measureLoudness(sample)).TP).toBeLessThanOrEqual(-1);
    fs.rmSync(dir, { recursive: true, force: true });
  }, 120_000);

  it("fails closed: no margin passes → throws and never writes the output", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "samplecomp-"));
    const out = path.join(dir, "out.mp4");
    const src = path.join(dir, "src.mp4");
    execFileSync("ffmpeg", [
      "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=black:s=64x64:d=1:r=10",
      "-f", "lavfi", "-i", "sine=f=440:d=1", "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", src,
    ]);
    // A measurement that always reads hot: every attempt fails.
    const measure = async () => ({ I: -14, TP: 0.5, LRA: 1 });
    await expect(compressSample(src, out, { measure })).rejects.toThrow(/no limiter margin/);
    expect(fs.existsSync(out)).toBe(false);
    expect(fs.readdirSync(dir).sort()).toEqual(["src.mp4"]); // no temporary files left
    fs.rmSync(dir, { recursive: true, force: true });
  }, 60_000);
});

/**
 * The published files themselves (KM-57): every sample on dentvideo.com is at or
 * under -1 dBTP and on -14 ± 1 LUFS. A sample compressed without the guard fails here.
 */
const samplesDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../web/public/dentvideo/samples");
const sampleFiles = fs.existsSync(samplesDir)
  ? fs.readdirSync(samplesDir).flatMap((lang) =>
      fs.statSync(path.join(samplesDir, lang)).isDirectory()
        ? fs.readdirSync(path.join(samplesDir, lang)).filter((f) => f.endsWith(".mp4")).map((f) => `${lang}/${f}`)
        : [],
    )
  : [];

describe.skipIf(!hasFfmpeg || sampleFiles.length === 0)("published sample loudness (KM-57)", () => {
  it("covers every sample", () => {
    expect(sampleFiles.length).toBeGreaterThanOrEqual(24);
  });
  // Measured once, four files at a time: 24 ffmpeg processes at once slowed the
  // rest of the suite into its 5 s timeouts.
  const measured = new Map<string, Awaited<ReturnType<typeof measureLoudness>>>();
  beforeAll(async () => {
    const queue = [...sampleFiles];
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        for (let f = queue.shift(); f; f = queue.shift()) measured.set(f, await measureLoudness(path.join(samplesDir, f)));
      }),
    );
  }, 300_000);
  it.each(sampleFiles)("%s peaks at or under -1 dBTP on -14 ± 1 LUFS", (f) => {
    const m = measured.get(f)!;
    expect(m.TP, `${f} true peak`).toBeLessThanOrEqual(-1);
    expect(Math.abs(m.I - -14), `${f} loudness ${m.I}`).toBeLessThanOrEqual(TOLERANCE_LU);
  }, 30_000);
});
