/**
 * How a DentVideo clip is narrated: the ElevenLabs voice per language and
 * narrator (dental/elevenlabs.ts), the speaking rate, and the spoken brief.
 *
 * Narration runs on ElevenLabs only since 2026-12-01 (owner decision: no
 * OpenAI spend). The OpenAI model settings (DENTVID_TTS_MODEL,
 * DENTVID_TTS_MODEL_<LANG>) are gone; a failed synthesis is retried once and
 * then fails the video (remotion/voiceover.ts prepareVoiceover).
 *
 * voiceInstructions() is kept: the written delivery brief per language (the
 * notes below), which the OpenAI steerable TTS models read. ElevenLabs takes
 * no brief, so nothing sends it today; it stays for a steerable model later.
 */
import { allowedClinicVoice, elevenSeed, resolveEleven, type ElevenConfig, type NarratorGender } from "./elevenlabs.js";

const LANGUAGE_NAMES: Record<string, string> = {
  tr: "Turkish",
  de: "German",
  es: "Spanish (Spain)",
  en: "American English",
  fr: "French",
  it: "Italian",
  pt: "European Portuguese",
  pl: "Polish",
  ar: "Modern Standard Arabic",
  ja: "standard Japanese (Tokyo)",
};

/**
 * One brief per language: the same character everywhere, plus the thing that
 * language's narration most often gets wrong when read by a TTS voice.
 */
const LANGUAGE_NOTES: Record<string, string> = {
  tr: "Pronounce Turkish dental terms correctly (diş taşı, kanal tedavisi, implant, diş eti). Keep Turkish vowel harmony and stress natural; do not anglicise.",
  de: "Pronounce German compounds as one word with the stress on the first part (Zahnreinigung, Wurzelbehandlung, Zahnfleisch). Formal 'Sie' sounds friendly, not stiff.",
  es: "Castilian Spanish pronunciation (Madrid). Pronounce dental terms clearly (endodoncia, blanqueamiento, encías). Relaxed, close, informal.",
  en: "Relaxed American English, like talking to one patient in the chair. Pronounce dental terms plainly (gingivitis, aligners, enamel).",
  fr: "Standard French pronunciation. Pronounce dental terms clearly (détartrage, gencives, dévitalisation).",
  it: "Standard Italian pronunciation. Pronounce dental terms clearly (devitalizzazione, gengive, sbiancamento).",
  pt: "European Portuguese from Lisbon, not Brazilian. Pronounce dental terms clearly (gengivas, alinhadores, desvitalização).",
  pl: "Standard Polish pronunciation. Pronounce dental terms clearly (kamień nazębny, leczenie kanałowe, dziąsła, wybielanie); keep the stress on the penultimate syllable.",
  ar: "Clear Modern Standard Arabic as spoken by a Gulf clinician, neutral and easy to follow; not Egyptian or Levantine colloquial. Pronounce dental terms clearly (تسوّس، اللثة، زراعة الأسنان، علاج العصب، تقويم شفاف).",
  ja: "Natural standard Japanese (Tokyo accent) with correct pitch accent; polite です・ます, soft and reassuring. Read dental terms correctly (歯周病, 歯石, 根管治療, 知覚過敏, マウスピース矯正).",
};

const BRITISH = new Set(["GB", "UK", "IE", "AU", "NZ"]);

export function voiceInstructions(language: string, country?: string): string {
  const lang = language.toLowerCase();
  const name = (lang === "en" && BRITISH.has((country ?? "").toUpperCase()) ? "British English (standard Southern British)" : undefined) ?? LANGUAGE_NAMES[lang] ?? language;
  return [
    `Speak native ${name}.`,
    "You are a warm, calm dentist speaking to one patient. Natural, unhurried pace with small pauses between ideas; reassuring, never salesy or announcer-like.",
    (lang === "en" && BRITISH.has((country ?? "").toUpperCase()) ? "Relaxed British English, like talking to one patient in the chair; British pronunciation of dental terms (hygienist, check-up)." : undefined) ?? LANGUAGE_NOTES[lang] ?? `Pronounce dental terms correctly in ${name}.`,
  ].join(" ");
}

/**
 * The voice LABEL a stored scene plan carries (plan.voiceover.voice: the
 * schema still uses the old OpenAI names). It only records the narrator
 * choice; ElevenLabs picks the real voice from the language and narrator.
 * Voices that did not carry a language well were swapped for one that does. The
 * planner picks "nova" (female) or "onyx" (male). Listening test for the new
 * languages (Nov 2026, tts-1-hd, gpt-4o-transcribe round trip + gpt-audio
 * judge, one clinic script each): Japanese and Polish were native-sounding in
 * every voice; in Arabic "onyx" garbled the opening words (13% character
 * error) and "nova" was judged slightly foreign-accented, while "shimmer"
 * (female) and "echo" (male) read it natively with no errors.
 */
const VOICE_SWAP: Record<string, Record<string, "shimmer" | "echo">> = {
  ar: { nova: "shimmer", onyx: "echo" },
};

/** The OpenAI voice for the clinic's narrator choice (profile.narratorVoice), before the per-language swap. */
export const OPENAI_NARRATOR: Record<NarratorGender, "nova" | "onyx"> = { female: "nova", male: "onyx" };

/** What the clinic chose in settings (worker/src/dental/profile.ts). */
export type NarratorProfile = { language?: string; narratorVoice?: NarratorGender; narratorVoiceId?: string; country?: string };

/**
 * The clinic's narrator and, when it picked one, its voice.
 *
 * - No choice: female, the language's default voice (as before voice choice).
 * - narratorVoice only: that narrator, the language's default voice.
 * - narratorVoiceId allowed for the clinic's language and country
 *   (elevenlabs.ts allowedClinicVoice): that voice, and its narrator wins over
 *   narratorVoice (the app saves both together, so they agree).
 * - narratorVoiceId NOT allowed (another language's voice after a language
 *   change, a Castilian voice on a Spanish clinic in the Americas or the
 *   reverse, a voice since removed from the map): `rejected` carries the id,
 *   the narrator falls back to narratorVoice and the language's default
 *   voice. The week is made all the same; clinicVoice logs it.
 */
export function narratorChoice(profile: NarratorProfile): { gender: NarratorGender; voiceId?: string; rejected?: string } {
  const picked = profile.narratorVoiceId ? allowedClinicVoice(profile.language, profile.narratorVoiceId, profile.country) : null;
  if (picked) return { gender: picked, voiceId: profile.narratorVoiceId };
  const gender: NarratorGender = profile.narratorVoice === "male" ? "male" : "female";
  return profile.narratorVoiceId ? { gender, rejected: profile.narratorVoiceId } : { gender };
}

/** The clinic's narrator: female unless it chose male in settings (or picked a male voice). */
export function narratorOf(profile: NarratorProfile): NarratorGender {
  return narratorChoice(profile).gender;
}

/**
 * The narration settings for one of the clinic's videos (week, change,
 * restyle): its language, its narrator and its own voice when allowed.
 * A voice that is not allowed is reported through `onFallback` (the caller
 * logs it) and the language's default voice speaks: never a failed week.
 */
export function clinicVoice(
  profile: NarratorProfile & { country?: string },
  env: Record<string, string | undefined> = process.env,
  onFallback?: (info: { language: string | undefined; rejected: string; used: string; gender: NarratorGender }) => void,
  /** "<clinic id>|<week>": the week's videos share one sampling seed (elevenlabs.ts elevenSeed). */
  seedKey?: string,
): VoiceConfig {
  const choice = narratorChoice(profile);
  const cfg = resolveVoice(profile.language, env, profile.country, choice.gender, choice.voiceId);
  if (choice.rejected) onFallback?.({ language: profile.language, rejected: choice.rejected, used: cfg.eleven.voiceId, gender: choice.gender });
  return seedKey ? { eleven: { ...cfg.eleven, seed: elevenSeed(seedKey) } } : cfg;
}

/** The OpenAI voice that speaks for this narrator in this language. */
export function openaiVoiceFor(language: string | undefined, gender: NarratorGender): "nova" | "onyx" | "shimmer" | "echo" {
  return voiceFor(language, OPENAI_NARRATOR[gender]);
}

export function voiceFor<V extends string>(language: string | undefined, voice: V): V | "shimmer" | "echo" {
  return VOICE_SWAP[(language ?? "").toLowerCase().slice(0, 2)]?.[voice] ?? voice;
}

/**
 * Speaking rate per language, applied after synthesis (ffmpeg atempo, pitch
 * unchanged — audio-master.ts). The factors (en 0.93, es 0.92, de 0.96) were
 * measured on OpenAI tts-1-hd, which read en/es at a presenter's ~175 words
 * a minute. ElevenLabs voices keep their own pace (factor 1); a model name
 * starting with "tts-1" (an old stored narration) still gets its factor.
 */
const TEMPO: Record<string, number> = { en: 0.93, es: 0.92, de: 0.96 };

export function speakingTempo(language: string | undefined, model: string | undefined): number {
  if (!model?.startsWith("tts-1")) return 1;
  return TEMPO[(language ?? "").toLowerCase().slice(0, 2)] ?? 1;
}

/** The narration settings for one video: ElevenLabs, always. */
export type VoiceConfig = { eleven: ElevenConfig };

export function resolveVoice(
  language: string | undefined,
  env: Record<string, string | undefined> = process.env,
  country?: string,
  narrator: NarratorGender = "female",
  voiceId?: string,
): VoiceConfig {
  const lang = (language ?? "").toLowerCase();
  // DentVideo's narration asks ElevenLabs to normalise numbers and units too (ClipForge does not).
  return { eleven: { ...resolveEleven(lang || undefined, narrator, env, voiceId, country), normalize: true } };
}
