import fs from "node:fs";

export type Word = { word: string; start: number; end: number };
export type Transcript = { language: string; text: string; words: Word[] };

/**
 * Transcribe audio → text + word timestamps. No OpenAI (owner decision
 * 2026-12-01: no OpenAI spend). The wire shape both backends produce is
 * identical, so callers don't care which path ran:
 *
 *   1. Local faster-whisper service (preferred: no per-minute cost).
 *      Activated when `WHISPER_LOCAL_URL` is set (e.g. http://whisper:8080
 *      inside the docker-compose network). Hits POST /v1/audio/transcriptions
 *      on that host. See worker/whisper-service/ (FastAPI + faster-whisper).
 *
 *   2. ElevenLabs Speech-to-Text (Scribe), `ELEVENLABS_API_KEY`.
 *      Used when WHISPER_LOCAL_URL is unset or blank, or when the local
 *      service errors out (network drop, OOM, model still loading), so a
 *      whisper-service restart does not break the pipeline. Billed per
 *      minute of audio on the ElevenLabs plan.
 *
 *   WHISPER_NO_FALLBACK=1 — local only, throw on a miss (no ElevenLabs call).
 *   ELEVENLABS_STT_MODEL  — Scribe model id (default scribe_v1).
 */
export async function transcribe(filePath: string, language = "en"): Promise<Transcript> {
  const localUrl = (process.env.WHISPER_LOCAL_URL ?? "").trim();
  if (localUrl) {
    try {
      return await transcribeLocal(localUrl, filePath, language);
    } catch (err) {
      if (process.env.WHISPER_NO_FALLBACK === "1") throw err;
      // eslint-disable-next-line no-console
      console.warn(
        `[transcribe] local whisper-service failed (${(err as Error).message}); falling back to ElevenLabs Speech-to-Text`,
      );
    }
  }
  return transcribeEleven(filePath, language);
}

// ── Local faster-whisper service ─────────────────────────────────────────────
//
// The service speaks an OpenAI-compatible multipart form, so we just rebuild
// a FormData with the same field names and POST it. The JSON shape that comes
// back matches our `Transcript` type (see worker/whisper-service/server.py).
export async function transcribeLocal(
  baseUrl: string,
  filePath: string,
  language: string,
): Promise<Transcript> {
  const form = new FormData();
  const buf = await fs.promises.readFile(filePath);
  // Filename hint helps the server pick the right ffmpeg demuxer.
  const ext = filePath.split(".").pop() ?? "m4a";
  form.append("file", new Blob([buf]), `audio.${ext}`);
  form.append("language", language);
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities", "word");

  const url = `${baseUrl.replace(/\/$/, "")}/v1/audio/transcriptions`;
  const res = await fetch(url, { method: "POST", body: form as unknown as BodyInit });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`whisper-service ${res.status}: ${body.slice(0, 200)}`);
  }
  const r = (await res.json()) as {
    language: string;
    text: string;
    words?: Word[];
    segments?: { start: number; end: number; text: string }[];
  };
  return {
    language: r.language,
    text: r.text,
    words:
      r.words ??
      (r.segments ?? []).map((s) => ({ word: s.text.trim(), start: s.start, end: s.end })),
  };
}

// ── ElevenLabs Speech-to-Text (Scribe) fallback ──────────────────────────────

export const ELEVEN_STT_URL = "https://api.elevenlabs.io/v1/speech-to-text";
export const DEFAULT_ELEVEN_STT_MODEL = "scribe_v1";

type ScribeWord = { text?: string; start?: number; end?: number; type?: string };
type ScribeReply = { language_code?: string; text?: string; words?: ScribeWord[] };

/** Scribe's reply in our Transcript shape: spoken words only (no spacing or audio-event tokens). */
export function fromScribe(r: ScribeReply, requested: string): Transcript {
  const text = (r.text ?? "").trim();
  const words: Word[] = (r.words ?? [])
    .filter((w) => (w.type ?? "word") === "word" && typeof w.text === "string" && w.text.trim() && Number.isFinite(w.start) && Number.isFinite(w.end))
    .map((w) => ({ word: w.text!.trim(), start: w.start!, end: w.end! }));
  // Scribe answers ISO 639-3 ("eng"); the pipeline speaks ISO 639-1, which the caller asked in.
  const code = (r.language_code ?? "").toLowerCase();
  return { language: code.length === 2 ? code : requested, text, words: restorePunctuation(words, text) };
}

export async function transcribeEleven(
  filePath: string,
  language: string,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<Transcript> {
  const apiKey = env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) throw new Error("transcription failed: ELEVENLABS_API_KEY is not set (and no local whisper-service answered)");
  const buf = await fs.promises.readFile(filePath);
  const ext = filePath.split(".").pop() ?? "m4a";
  const form = new FormData();
  form.append("file", new Blob([buf]), `audio.${ext}`);
  form.append("model_id", env.ELEVENLABS_STT_MODEL?.trim() || DEFAULT_ELEVEN_STT_MODEL);
  if (language) form.append("language_code", language);
  form.append("timestamps_granularity", "word");
  form.append("tag_audio_events", "false");
  form.append("diarize", "false");
  const res = await fetchImpl(ELEVEN_STT_URL, {
    method: "POST",
    headers: { "xi-api-key": apiKey },
    body: form as unknown as BodyInit,
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`elevenlabs speech-to-text failed (${res.status}): ${body.slice(0, 200)}`);
  }
  return fromScribe((await res.json()) as ScribeReply, language);
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/**
 * Some transcribers (whisper-1 did) return word timestamps without punctuation or sentence case,
 * while their full `text` has both. Walk the two in order and give each timed
 * word its punctuated, cased form from the text. Captions then read like
 * sentences ("Zuerst: Solange …" rather than "zuerst solange …"), and
 * sentence segmentation finds real sentence ends again. Words that cannot be
 * matched are left exactly as they were.
 */
export function restorePunctuation(words: Word[], text: string): Word[] {
  const tokens = text.split(/\s+/).filter(Boolean);
  let j = 0;
  return words.map((w) => {
    const target = norm(w.word);
    if (!target) return w;
    // Look a few tokens ahead: the text occasionally splits or joins words.
    for (let k = j; k < Math.min(tokens.length, j + 4); k++) {
      if (norm(tokens[k]) === target) {
        j = k + 1;
        return { ...w, word: tokens[k] };
      }
    }
    return w;
  });
}
