import fs from "node:fs/promises";
import path from "node:path";
import { AMERICAS_SPANISH } from "./locale.js";

/**
 * ElevenLabs narration for DentVideo and ClipForge (docs/TTS.md).
 *
 * The only narration provider since 2026-12-01 (owner decision: no OpenAI
 * spend). ELEVENLABS_API_KEY on the worker is required. A failed synthesis
 * (no key, a non-2xx answer, a timeout, an empty body) is tried once more and
 * then fails the video with a clear error (remotion/voiceover.ts
 * prepareVoiceover); there is no other provider to fall back to, and a silent
 * video is never made (dentvid/jobs.ts NarrationFailedError).
 *
 * Timing: the cuts are placed by silence detection on the mastered voice
 * (dental/audio-master.ts detectPauses + snapScenesToPauses), so the plain
 * endpoint is used, not /with-timestamps.
 */

/** The provider that spoke (metering keys `dv:tts:chars:<provider>:*`). Only ElevenLabs is left. */
export type TtsProvider = "elevenlabs";

/** "female" | "male" — the clinic's narrator choice (profile.narratorVoice). */
export type NarratorGender = "female" | "male";

export const ELEVEN_BASE = "https://api.elevenlabs.io/v1";
/** Speaks all ten profile languages (en, tr, de, es, fr, it, pt, ja, ar, pl). */
export const DEFAULT_ELEVEN_MODEL = "eleven_multilingual_v2";
export const ELEVEN_OUTPUT_FORMAT = "mp3_44100_128";
export const ELEVEN_TIMEOUT_MS = 60_000;

/**
 * Calm explainer narration. Stability 0.6 (up from the 0.5 default) keeps the
 * five videos of a week sounding like the same, unhurried person and avoids
 * the occasional over-acted line; similarity 0.8 stays close to the
 * recorded speaker's timbre; style 0 keeps it from sounding performed (style
 * also adds latency and instability); speaker boost is supported by
 * eleven_multilingual_v2. Speed is left at the voice's own pace: the cuts are
 * placed by silence detection afterwards.
 */
export const ELEVEN_VOICE_SETTINGS = { stability: 0.6, similarity_boost: 0.8, style: 0, use_speaker_boost: true } as const;

/**
 * The model per language where eleven_multilingual_v2 misreads it (KM-69).
 * Japanese: v2 read kanji with the wrong readings in the first render on this
 * stack (2026-12-01). Transcribed back, 冷たい水 came out 冷たい、誰が,
 * 歯石や着色 as 歯石やセキュロ, 根元 as 小物根, 歯科医に診て as 歯科医院くに来て, the
 * same words garbled with two other Japanese library voices; the same voice
 * and text on eleven_v3 (language_code ja) came back word for word.
 * Override per language without a deploy: DENTVID_ELEVEN_MODEL_<LANG>.
 */
export const ELEVEN_MODEL_BY_LANGUAGE: Readonly<Record<string, string>> = { ja: "eleven_v3" };

/**
 * eleven_v3 takes stability 0 (creative), 0.5 (natural) or 1 (robust) only;
 * the house 0.6 is snapped to the nearest, 0.5.
 */
export function elevenVoiceSettings(model: string): Record<string, number | boolean> {
  if (model !== "eleven_v3") return { ...ELEVEN_VOICE_SETTINGS };
  const stability = [0, 0.5, 1].reduce((a, b) => (Math.abs(b - ELEVEN_VOICE_SETTINGS.stability) < Math.abs(a - ELEVEN_VOICE_SETTINGS.stability) ? b : a));
  return { ...ELEVEN_VOICE_SETTINGS, stability };
}

/**
 * English: the voices the owner listened to and approved (Nov 2026).
 *   Sarah Explains  Nhs7eitvQWFTQBsf0yiT  female, clear explainer, US English
 *   Max             Gfpl8Yo74Is0W6cPUWWT  male, friendly eLearning, US English
 * Alternative heard but not chosen as the default:
 *   Elise           EST9Ui6982FZPSi7gCHi  female, warm natural US
 */
const SARAH = "Nhs7eitvQWFTQBsf0yiT";
const MAX = "Gfpl8Yo74Is0W6cPUWWT";

/**
 * Voice per profile language × narrator: a native speaker of each of
 * DentVideo's eight languages (docs/TTS.md "Voice map" has why each was
 * chosen and the sample takes). All are ElevenLabs Voice Library voices
 * picked on 2026-12-01 for calm, warm, educational delivery in the market's
 * standard accent; each sample was generated with eleven_multilingual_v2 from
 * a real DentVideo script line and transcribed back word for word.
 *
 * Italian and Portuguese are profile languages but not site languages; they
 * keep Sarah and Max until a native voice is picked.
 *
 * Override any entry without a deploy: DENTVID_ELEVEN_VOICE_<LANG>_<F|M>,
 * e.g. DENTVID_ELEVEN_VOICE_DE_F=<voice id>.
 */
export const ELEVEN_VOICES: Record<string, Record<NarratorGender, string>> = {
  en: { female: SARAH, male: MAX },
  // Burcu (Istanbul, educational narrator) / Cavit (calm, composed presenter).
  tr: { female: "ZgndNiUCwSn9oAFrs6rJ", male: "Q2IX97JeHBY3vNGzgM5s" },
  // Carla Blum (standard German, explainer/e-learning) / Helmut (warm, trustworthy narrator).
  de: { female: "rKiu7lQ4c5P3az3745s3", male: "TUKJhQmz3RPYBNAgC5A1" },
  // Lydia (Castilian, educational) / Emilio (Spain, warm e-learning narrator).
  es: { female: "SDVJaMLoJa7wc3s2sn7d", male: "ZCh4e9eZSUf41K4cmCEL" },
  // Koraly (Parisian, e-learning instructor) / Adam (training and education).
  fr: { female: "QbsdzCokdlo98elkq4Pc", male: "TGAegA0zNRi8I6nUdq3i" },
  // TODO: pick a native Italian voice (profile language, not a site language).
  it: { female: SARAH, male: MAX },
  // TODO: pick a native European Portuguese voice (profile language, not a site language).
  pt: { female: SARAH, male: MAX },
  // Sakura (standard Japanese, calm narration) / Nao (standard Japanese, calm e-learning).
  ja: { female: "EGPLqH9Wz2tNLu58EJVR", male: "tBfOvWrqvlfBiyUGpSAS" },
  // Razan (Modern Standard Arabic, educational) / Yousef (MSA, calm and reassuring).
  ar: { female: "EUojVLG1QfxaqqH4ce6s", male: "ZCXYdzd5Evtsll2EdoCi" },
  // Arleta (standard Polish, calm instructor) / Ryszard (standard Polish, e-learning).
  pl: { female: "F9eb9uZYeJuHuO7Uvs1R", male: "4JO8nSrlCNlFYx6PlAhC" },
};

export const VOICE_ID = /^[A-Za-z0-9]{8,64}$/;

/**
 * Spanish in the Americas (KM-87). Lydia and Emilio speak Castilian (labelled
 * "peninsular", es-ES): the θ of "encía", "cepillarse" and "hacer" in a US or
 * Mexican practice's video sounds imported to every patient who hears it. The
 * first real Practice week (2026-12-02, a US clinic with Spanish as its second
 * language) was narrated by Lydia. Clinics in these countries get neutral
 * Latin American voices instead, picked from the Voice Library like the map
 * above (informative/educational, adult, calm; a sample line transcribed back
 * word for word with local Whisper):
 *   Ninoska (Spanish Teacher)   zl1Ut8dvwcVSuQSB9XkG  female, neutral Latin American, warm
 *   Enrique M. Nieto            gbTn1bmCvNgk0QEAVyfM  male, Mexican, credible narrator
 * Not yet heard by the owner: swap either without a deploy with
 * DENTVID_ELEVEN_VOICE_ES_AMERICAS_<F|M>. Spain, and any country not listed,
 * keep Lydia and Emilio. The web plays these two voices' samples to a
 * Spanish clinic in the Americas (web/public/dentvideo/voices/es-americas-*.mp3)
 * and allows only them as its pick (allowedClinicVoice below): a Castilian id
 * stored by such a clinic, from the cards before they knew the country, is
 * not its choice of accent, so it is narrated by the Latin American voice of
 * the same narrator.
 */
export const ELEVEN_VOICES_ES_AMERICAS: Record<NarratorGender, string> = { female: "zl1Ut8dvwcVSuQSB9XkG", male: "gbTn1bmCvNgk0QEAVyfM" };

/** Does this clinic's Spanish narration use the Latin American voices? */
export function americasSpanish(language: string | undefined, country: string | undefined): boolean {
  return (language ?? "").toLowerCase().slice(0, 2) === "es" && AMERICAS_SPANISH.has((country ?? "").trim().toUpperCase());
}

/**
 * The voices a clinic may pick for its language (profile.narratorVoiceId,
 * clinic settings and the sign-up's voice cards): exactly the voices of
 * ELEVEN_VOICES for that language, so a clinic can only ever be narrated by
 * a voice that was chosen for its language and added to the account; for a
 * Spanish clinic in the Americas (`country`, KM-87) exactly the two of
 * ELEVEN_VOICES_ES_AMERICAS. The web keeps the same lists with the 18
 * samples the clinic listens to (web/src/lib/dentvid/voices.ts;
 * voices.test.ts there reads these maps).
 *
 * Returns the voice's narrator, or null when the id is not allowed for the
 * language (another language's voice, a voice since removed from the map,
 * anything else). A null is never an error: the video is narrated by the
 * language's default voice (voice.ts clinicVoice logs it).
 */
export function allowedClinicVoice(language: string | undefined, voiceId: string | undefined, country?: string): NarratorGender | null {
  if (!voiceId || !VOICE_ID.test(voiceId)) return null;
  const voices = americasSpanish(language, country) ? ELEVEN_VOICES_ES_AMERICAS : ELEVEN_VOICES[(language ?? "").toLowerCase().slice(0, 2)];
  if (!voices) return null;
  if (voices.female === voiceId) return "female";
  if (voices.male === voiceId) return "male";
  return null;
}

/**
 * The voice for a language and narrator: the owner's env override, then the
 * clinic's own pick when it is allowed for the language, then the map, then
 * the English voice. The env override stays first: it is the owner's way to
 * swap a voice for every clinic without a deploy (docs/TTS.md).
 */
export function elevenVoiceId(
  language: string | undefined,
  gender: NarratorGender = "female",
  env: Record<string, string | undefined> = process.env,
  chosen?: string,
  /** The clinic's country: Spanish in the Americas has its own voices (ELEVEN_VOICES_ES_AMERICAS). */
  country?: string,
): string {
  const lang = (language ?? "en").toLowerCase().slice(0, 2);
  const g = gender === "male" ? "M" : "F";
  const americas = americasSpanish(lang, country);
  // The owner's overrides first: the regional one, then the language's (docs/TTS.md).
  const regional = americas ? env[`DENTVID_ELEVEN_VOICE_ES_AMERICAS_${g}`]?.trim() : undefined;
  if (regional && VOICE_ID.test(regional)) return regional;
  const override = env[`DENTVID_ELEVEN_VOICE_${lang.toUpperCase()}_${g}`]?.trim();
  if (override && VOICE_ID.test(override)) return override;
  if (chosen && allowedClinicVoice(lang, chosen, country) === gender) return chosen;
  if (americas) return ELEVEN_VOICES_ES_AMERICAS[gender];
  return (ELEVEN_VOICES[lang] ?? ELEVEN_VOICES.en)[gender];
}

/**
 * ElevenLabs documents `language_code` (language enforcement) for the
 * turbo/flash v2.5 and v3 models; eleven_multilingual_v2 detects the
 * language from the text, and a model that does not support the field may
 * answer an error. So it is sent only to the models listed here.
 */
const LANGUAGE_CODE_MODELS = new Set(["eleven_turbo_v2_5", "eleven_flash_v2_5", "eleven_v3"]);

export function elevenSupportsLanguageCode(model: string): boolean {
  return LANGUAGE_CODE_MODELS.has(model);
}

export type ElevenConfig = {
  voiceId: string;
  model: string;
  /** ISO 639-1, sent only when the model supports it. */
  languageCode?: string;
  /**
   * The sampling seed (0..4294967295): the same for one clinic and one week
   * (elevenSeed), so a re-voiced video of that week sounds like its siblings.
   * ElevenLabs documents determinism as best effort, not guaranteed.
   */
  seed?: number;
  /**
   * Ask for apply_text_normalization "on" (when the model takes it). DentVideo's
   * narration opts in (voice.ts resolveVoice); ClipForge does not, so its
   * request stays as it was.
   */
  normalize?: boolean;
};

/**
 * `apply_text_normalization: "on"` makes the model spell out numbers, dates
 * and units it would otherwise guess at. Sent only to eleven_multilingual_v2:
 * ElevenLabs documents that turbo/flash v2.5 take "on" on Enterprise plans
 * only (an error otherwise), and v3 (Japanese, KM-69) is unverified, so those
 * keep the API's default ("auto"). Our own speech-text.ts runs first either
 * way; this is the safety net for what it leaves (design §3). DentVideo only:
 * ClipForge's narration keeps the API default (ElevenConfig.normalize).
 */
const NORMALIZATION_ON_MODELS = new Set(["eleven_multilingual_v2"]);

export function elevenNormalizes(model: string): boolean {
  return NORMALIZATION_ON_MODELS.has(model);
}

/** A seed stable for one key (clinic id | week), FNV-1a 32 bit, in ElevenLabs' range 0..4294967295. */
export function elevenSeed(key: string): number {
  let h = 0x811c9dc5;
  for (const ch of key) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** ElevenLabs settings for one video: the voice for its language and narrator, the model, and the language code when the model takes one. */
export function resolveEleven(
  language: string | undefined,
  gender: NarratorGender = "female",
  env: Record<string, string | undefined> = process.env,
  chosenVoiceId?: string,
  country?: string,
): ElevenConfig {
  const lang = (language ?? "").toLowerCase().slice(0, 2);
  // Per-language env, then the global env, then the language's own model (KM-69), then the default.
  const model =
    (lang ? env[`DENTVID_ELEVEN_MODEL_${lang.toUpperCase()}`]?.trim() : undefined) ||
    env.DENTVID_ELEVEN_MODEL?.trim() ||
    ELEVEN_MODEL_BY_LANGUAGE[lang] ||
    DEFAULT_ELEVEN_MODEL;
  return {
    voiceId: elevenVoiceId(lang || "en", gender, env, chosenVoiceId, country),
    model,
    ...(lang && elevenSupportsLanguageCode(model) ? { languageCode: lang } : {}),
  };
}

export type ElevenRequest = { url: string; init: { method: "POST"; headers: Record<string, string>; body: string } };

/** The exact request, built apart from sending it so tests can read it. */
export function elevenRequest(text: string, cfg: ElevenConfig, apiKey: string): ElevenRequest {
  const body: Record<string, unknown> = {
    text,
    model_id: cfg.model,
    voice_settings: elevenVoiceSettings(cfg.model),
  };
  if (cfg.languageCode && elevenSupportsLanguageCode(cfg.model)) body.language_code = cfg.languageCode;
  if (cfg.normalize && elevenNormalizes(cfg.model)) body.apply_text_normalization = "on";
  if (Number.isInteger(cfg.seed) && cfg.seed! >= 0 && cfg.seed! <= 0xffffffff) body.seed = cfg.seed;
  return {
    url: `${ELEVEN_BASE}/text-to-speech/${encodeURIComponent(cfg.voiceId)}?output_format=${ELEVEN_OUTPUT_FORMAT}`,
    init: {
      method: "POST",
      headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify(body),
    },
  };
}

export type ElevenSynthArgs = {
  text: string;
  workDir: string;
  /** File name without extension; `<label>.mp3` is written. */
  label?: string;
  cfg: ElevenConfig;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

/**
 * One narration → `<workDir>/<label>.mp3`. Throws on anything but a non-empty
 * 2xx audio body; the caller tries once more, then fails the video.
 */
export async function synthesizeEleven(a: ElevenSynthArgs): Promise<{ audioPath: string; bytes: number; chars: number }> {
  const env = a.env ?? process.env;
  const apiKey = env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY is not set");
  const req = elevenRequest(a.text, a.cfg, apiKey);
  const ctrl = new AbortController();
  const timeoutMs = a.timeoutMs ?? ELEVEN_TIMEOUT_MS;
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let buf: Buffer;
  try {
    const res = await (a.fetchImpl ?? fetch)(req.url, { ...req.init, signal: ctrl.signal });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`elevenlabs tts failed (${res.status}): ${errText.slice(0, 240)}`);
    }
    buf = Buffer.from(await res.arrayBuffer());
  } catch (e) {
    if (ctrl.signal.aborted) throw new Error(`elevenlabs tts timed out after ${timeoutMs} ms`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
  if (!buf.length) throw new Error("elevenlabs tts returned no audio");
  const out = path.join(a.workDir, `${a.label ?? "tts"}.mp3`);
  await fs.writeFile(out, buf);
  return { audioPath: out, bytes: buf.length, chars: ttsChars(a.text) };
}

// ---- Metering ----------------------------------------------------------------

/**
 * Characters sent to the voice. Code points, not UTF-16 units, so Japanese
 * and Arabic are counted as written. What ElevenLabs bills for them is
 * ttsCredits below: fewer credits than characters.
 */
export function ttsChars(text: string): number {
  return [...text].length;
}

/**
 * Credits ElevenLabs bills per character sent. Measured, not assumed: the
 * paid voice eval V1 (2026-12-06) was billed 206 credits for 468 characters,
 * 110 for 249, 145 for 329, 92 for 209, 160 for 363 and 127 for 288, on
 * eleven_multilingual_v2 and on v4 alike: 0.44 a character, rounded up. The
 * estimate used to assume one credit a character, about 2.3x too high
 * (KM-149). Set DENTVID_ELEVEN_CREDITS_PER_CHAR if a model or plan bills
 * differently.
 */
export const ELEVEN_CREDITS_PER_CHAR = 0.44;
/**
 * What the spend guard RESERVES per character: one credit, the old
 * assumption, on purpose. A reservation is a ceiling, not the bill, and a
 * lower one would let more jobs through the same caps. The measured factor
 * above corrects the estimate (the metered cost in the logs, docs/TTS.md),
 * and no cap or reservation moves with it.
 */
export const RESERVED_CREDITS_PER_CHAR = 1;

export function elevenCreditsPerChar(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.DENTVID_ELEVEN_CREDITS_PER_CHAR);
  return env.DENTVID_ELEVEN_CREDITS_PER_CHAR?.trim() && Number.isFinite(n) && n > 0 ? n : ELEVEN_CREDITS_PER_CHAR;
}

/** Estimated credits ElevenLabs bills for one synthesis of `chars` characters. */
export function ttsCredits(chars: number, env: Record<string, string | undefined> = process.env): number {
  return Math.ceil(chars * elevenCreditsPerChar(env) - 1e-9);
}

/**
 * USD per 1000 credits, deliberately on the high side (the spend guard
 * caps the bill, it is not the bill): ElevenLabs Creator is $22 / 100k
 * credits ($0.22 per 1k) with overage at about $0.30 per 1k; Pro is cheaper.
 * Set DENTVID_ELEVEN_USD_PER_1K_CHARS to the plan actually bought (the name
 * is from when a character was taken for a credit; the spend guard still
 * reserves it per 1000 characters).
 */
export const DEFAULT_ELEVEN_USD_PER_1K = 0.3;
/**
 * The narration price per 1k characters the spend guard's base estimates
 * (spend-guard.ts COST_DEFAULTS_*) already include: they were measured when
 * narration cost $0.03 per 1k. ElevenLabs costs more; the difference is
 * added per narrated video (elevenSurchargePerVideoUsd).
 */
export const BASE_TTS_USD_PER_1K = 0.03;
/** A DentVideo narration is ~370-410 characters; budget a little more. */
export const CHARS_PER_VIDEO_ESTIMATE = 450;

function num(v: string | undefined, fallback: number): number {
  const n = Number(v);
  return v !== undefined && v.trim() !== "" && Number.isFinite(n) && n >= 0 ? n : fallback;
}

export function elevenUsdPer1k(env: Record<string, string | undefined> = process.env): number {
  return num(env.DENTVID_ELEVEN_USD_PER_1K_CHARS, DEFAULT_ELEVEN_USD_PER_1K);
}

/**
 * Estimated cost of one ElevenLabs synthesis of `chars` characters: the
 * credits it is billed (ttsCredits) at the plan's rate. The metered side
 * (spend-guard.ts recordTts, the "narration tts metered" log, the benches).
 */
export function ttsCostUsd(chars: number, env: Record<string, string | undefined> = process.env): number {
  return (ttsCredits(chars, env) / 1000) * elevenUsdPer1k(env);
}

/**
 * What one video's narration is RESERVED at on ElevenLabs above the narration
 * price already in the spend guard's base estimates. Used to raise the
 * per-operation reservations (spend-guard.ts), and through them the default
 * daily and per-clinic caps. Deliberately still one credit a character
 * (RESERVED_CREDITS_PER_CHAR), not the measured 0.44: correcting the estimate
 * must not lower a reservation, which would let more jobs through the same
 * monthly cap (KM-149). DENTVID_ELEVEN_CREDITS_PER_CHAR does not reach it.
 */
export function elevenSurchargePerVideoUsd(env: Record<string, string | undefined> = process.env): number {
  const chars = num(env.DENTVID_TTS_CHARS_PER_VIDEO, CHARS_PER_VIDEO_ESTIMATE);
  const reserved = ((chars * RESERVED_CREDITS_PER_CHAR) / 1000) * elevenUsdPer1k(env);
  return Math.max(0, reserved - (chars / 1000) * BASE_TTS_USD_PER_1K);
}
