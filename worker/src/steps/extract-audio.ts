import ffmpeg from "fluent-ffmpeg";
import path from "node:path";
import { logger } from "../logger.js";
import { PROTOCOL_WHITELIST } from "../lib/media-input.js";

/**
 * Extract a small mono 16 kHz MP3 from the source before transcription.
 *
 * transcribe() reads the whole input file into memory (the local whisper
 * service and the ElevenLabs fallback both buffer it). For an uploaded video
 * that can be hundreds of MB to multiple GB — the largest per-job memory spike,
 * and it bills the ElevenLabs transcription fallback on a huge file. faster-whisper
 * and ElevenLabs Scribe both handle 16 kHz mono audio, so transcription quality
 * is unchanged while the file shrinks to a few MB.
 *
 * Falls back to the original path if extraction fails, so transcription never
 * breaks because of this optimization, except when the source has no audio
 * stream: then it throws instead of uploading a silent video to the transcriber. No new dependency — fluent-ffmpeg is
 * already used by download/render.
 */
export async function extractAudio(
  sourcePath: string,
  workDir: string,
  /** Only the first `maxSec` seconds (a free account's window on a longer source). */
  opts: { maxSec?: number } = {},
): Promise<string> {
  const out = path.join(workDir, "audio.mp3");
  try {
    await new Promise<void>((resolve, reject) => {
      const cmd = ffmpeg(sourcePath)
        // A local file only: no http/concat/… even if the "video" is a playlist in disguise.
        .inputOptions(["-protocol_whitelist", PROTOCOL_WHITELIST]);
      if (opts.maxSec && opts.maxSec > 0) cmd.duration(opts.maxSec);
      cmd
        .noVideo()
        .audioChannels(1)
        .audioFrequency(16000)
        .audioCodec("libmp3lame")
        .audioQuality(9)
        .on("end", () => resolve())
        // fluent-ffmpeg's message is only the last stderr lines; the "no
        // stream" line comes earlier, so the full stderr is kept for the check.
        .on("error", (e: Error, _stdout: string | null, stderr: string | null) => reject(Object.assign(e, { stderr: stderr ?? "" })))
        .save(out);
    });
    return out;
  } catch (e) {
    // With a window, the full file must not be transcribed instead: that is
    // the part of the video this job did not pay for.
    if (opts.maxSec) throw e;
    // No audio stream at all: the full file has nothing to transcribe either,
    // and sending a whole video to the transcriber costs money for nothing.
    const detail = `${(e as Error).message ?? ""}\n${(e as { stderr?: string }).stderr ?? ""}`;
    if (/does not contain any stream|matches no streams|no audio/i.test(detail)) throw e;
    logger.warn(
      { err: (e as Error).message },
      "audio extraction failed — transcribing the full source file instead",
    );
    return sourcePath;
  }
}
