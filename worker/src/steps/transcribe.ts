import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import * as Sentry from "@sentry/node";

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
 *
 * `language` "auto" lets the transcriber detect the spoken language (ClipForge:
 * a creator's video can be in any language). A real code (DentVideo passes the
 * clinic's) is passed through unchanged.
 *
 * Both calls are bounded by a timeout scaled to the audio length
 * (`opts.audioSec`). The local call used to inherit Node fetch's fixed 300 s
 * header timeout, so any transcription that took longer on CPU fell back to
 * the paid Scribe call (CF-COST-6). `opts.noFallback` makes one caller local-only
 * without changing the process-wide WHISPER_NO_FALLBACK.
 */
export type TranscribeOptions = { audioSec?: number; noFallback?: boolean };

/** Wall time allowed for a local CPU transcription: about 0.4 s per audio second, at least 5 min. */
export function localTimeoutMs(audioSec = 600): number {
  return Math.max(300_000, 120_000 + Math.max(0, audioSec) * 400);
}

/** Wall time allowed for the Scribe call. */
export function scribeTimeoutMs(audioSec = 600): number {
  return 120_000 + Math.max(0, audioSec) * 200;
}

export async function transcribe(filePath: string, language = "en", opts: TranscribeOptions = {}): Promise<Transcript> {
  const localUrl = (process.env.WHISPER_LOCAL_URL ?? "").trim();
  if (localUrl) {
    try {
      return await transcribeLocal(localUrl, filePath, language, localTimeoutMs(opts.audioSec));
    } catch (err) {
      if (process.env.WHISPER_NO_FALLBACK === "1" || opts.noFallback) throw err;
      const reason = (err as Error).message;
      // eslint-disable-next-line no-console
      console.warn(`[transcribe] local whisper-service failed (${reason}); falling back to ElevenLabs Speech-to-Text`);
      // A paid fallback must be visible, not only a log line.
      Sentry.captureMessage("transcribe: Scribe fallback", {
        level: "warning",
        extra: { reason: reason.slice(0, 200), audioSec: opts.audioSec ?? null },
      });
    }
  } else if (opts.noFallback) {
    throw new Error("transcription failed: no local whisper-service configured and the paid fallback is off");
  }
  return transcribeEleven(filePath, language, process.env, fetch, scribeTimeoutMs(opts.audioSec));
}

// ── Local faster-whisper service ─────────────────────────────────────────────
//
// The service speaks an OpenAI-compatible multipart form, so we just rebuild
// a FormData with the same field names and POST it. The JSON shape that comes
// back matches our `Transcript` type (see worker/whisper-service/server.py).
async function transcribeLocal(
  baseUrl: string,
  filePath: string,
  language: string,
  timeoutMs: number,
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
  const res = await postForm(url, form, timeoutMs);
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`whisper-service ${res.status}: ${res.body.slice(0, 200)}`);
  }
  const r = JSON.parse(res.body) as {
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

/**
 * POST a multipart form with node:http and one overall timeout. Node's fetch
 * cannot take a longer header timeout without the undici package, and a long
 * CPU transcription answers only when it is done.
 */
async function postForm(url: string, form: FormData, timeoutMs: number): Promise<{ status: number; body: string }> {
  const encoded = new Request(url, { method: "POST", body: form });
  const contentType = encoded.headers.get("content-type") ?? "multipart/form-data";
  const payload = Buffer.from(await encoded.arrayBuffer());
  const target = new URL(url);
  const lib = target.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const req = lib.request(
      target,
      { method: "POST", headers: { "content-type": contentType, "content-length": String(payload.length) } },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", reject);
      },
    );
    const timer = setTimeout(() => req.destroy(new Error(`whisper-service timed out after ${Math.round(timeoutMs / 1000)} s`)), timeoutMs);
    req.on("close", () => clearTimeout(timer));
    req.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    req.end(payload);
  });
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
  // Scribe answers ISO 639-3 ("eng"); the pipeline speaks ISO 639-1.
  const code = (r.language_code ?? "").toLowerCase();
  const iso1 = code.length === 2 ? code : ISO_639_3_TO_1[code];
  const fallback = requested && requested !== "auto" ? requested : "en";
  return { language: iso1 ?? fallback, text, words: restorePunctuation(words, text) };
}

/** Scribe's ISO 639-3 codes for the languages people actually upload in. */
const ISO_639_3_TO_1: Record<string, string> = {
  eng: "en", tur: "tr", spa: "es", por: "pt", fra: "fr", deu: "de", ita: "it", ara: "ar",
  rus: "ru", nld: "nl", pol: "pl", hin: "hi", jpn: "ja", kor: "ko", zho: "zh", cmn: "zh",
  ukr: "uk", srp: "sr", hrv: "hr", bos: "bs", ron: "ro", ell: "el", swe: "sv", nor: "no",
  dan: "da", fin: "fi", ces: "cs", hun: "hu", ind: "id", vie: "vi", tha: "th", heb: "he",
  fas: "fa", urd: "ur", ben: "bn", msa: "ms", fil: "tl", tgl: "tl", bul: "bg", slk: "sk",
  slv: "sl", cat: "ca", aze: "az", kaz: "kk", sqi: "sq", mkd: "mk",
};

export async function transcribeEleven(
  filePath: string,
  language: string,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = scribeTimeoutMs(),
): Promise<Transcript> {
  const apiKey = env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) throw new Error("transcription failed: ELEVENLABS_API_KEY is not set (and no local whisper-service answered)");
  const buf = await fs.promises.readFile(filePath);
  const ext = filePath.split(".").pop() ?? "m4a";
  const form = new FormData();
  form.append("file", new Blob([buf]), `audio.${ext}`);
  form.append("model_id", env.ELEVENLABS_STT_MODEL?.trim() || DEFAULT_ELEVEN_STT_MODEL);
  // "auto": no code, Scribe detects the spoken language.
  if (language && language !== "auto") form.append("language_code", language);
  form.append("timestamps_granularity", "word");
  form.append("tag_audio_events", "false");
  form.append("diarize", "false");
  const res = await fetchImpl(ELEVEN_STT_URL, {
    method: "POST",
    headers: { "xi-api-key": apiKey },
    body: form as unknown as BodyInit,
    signal: AbortSignal.timeout(timeoutMs),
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
