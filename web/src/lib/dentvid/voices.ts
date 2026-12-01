import type { ClinicProfile, NarratorVoice } from "./profile";

/**
 * The narrator voices a clinic can choose from, one female and one male per
 * language, and the short sample of each that it hears before choosing.
 *
 * Mirrors worker/src/dental/elevenlabs.ts ELEVEN_VOICES exactly (the worker
 * is what speaks; voices.test.ts reads that file and fails on any
 * difference). docs/TTS.md "Voice map" says why each voice was chosen.
 *
 * The samples are static files made ONCE (worker/scripts/dentvid-voice-samples.ts,
 * 2026-12-01, ElevenLabs, the same model and settings as a real video) and
 * served from public/dentvideo/voices/. Nothing is generated when a page
 * loads. Italian and Portuguese are profile languages without a native voice
 * yet (they use the English voices) and without a sample.
 */
export type VoiceLanguage = ClinicProfile["language"];

export type CatalogVoice = { id: string; name: string };

const SARAH: CatalogVoice = { id: "Nhs7eitvQWFTQBsf0yiT", name: "Sarah" };
const MAX: CatalogVoice = { id: "Gfpl8Yo74Is0W6cPUWWT", name: "Max" };

export const VOICE_CATALOG: Record<VoiceLanguage, Record<NarratorVoice, CatalogVoice>> = {
  en: { female: SARAH, male: MAX },
  tr: { female: { id: "ZgndNiUCwSn9oAFrs6rJ", name: "Burcu" }, male: { id: "Q2IX97JeHBY3vNGzgM5s", name: "Cavit" } },
  de: { female: { id: "rKiu7lQ4c5P3az3745s3", name: "Carla" }, male: { id: "TUKJhQmz3RPYBNAgC5A1", name: "Helmut" } },
  es: { female: { id: "SDVJaMLoJa7wc3s2sn7d", name: "Lydia" }, male: { id: "ZCh4e9eZSUf41K4cmCEL", name: "Emilio" } },
  fr: { female: { id: "QbsdzCokdlo98elkq4Pc", name: "Koraly" }, male: { id: "TGAegA0zNRi8I6nUdq3i", name: "Adam" } },
  it: { female: SARAH, male: MAX },
  pt: { female: SARAH, male: MAX },
  ja: { female: { id: "EGPLqH9Wz2tNLu58EJVR", name: "Sakura" }, male: { id: "tBfOvWrqvlfBiyUGpSAS", name: "Nao" } },
  ar: { female: { id: "EUojVLG1QfxaqqH4ce6s", name: "Razan" }, male: { id: "ZCXYdzd5Evtsll2EdoCi", name: "Yousef" } },
  pl: { female: { id: "F9eb9uZYeJuHuO7Uvs1R", name: "Arleta" }, male: { id: "4JO8nSrlCNlFYx6PlAhC", name: "Ryszard" } },
};

/**
 * The sentence each sample speaks, in the language's own words: a short,
 * neutral line about brushing, no claim, no price, no clinic. Shown under
 * the play button too, as the sample's transcript.
 */
export const VOICE_SAMPLE_TEXT: Partial<Record<VoiceLanguage, string>> = {
  en: "Hi there. Today we'll look at how to brush gently along the gumline, twice a day, for two minutes.",
  tr: "Merhaba. Bugün dişlerinizi diş eti hizasında nazikçe, günde iki kez ve ikişer dakika nasıl fırçalayacağınızı anlatıyoruz.",
  de: "Hallo. Heute zeigen wir Ihnen, wie Sie zweimal täglich zwei Minuten lang sanft am Zahnfleischrand entlang putzen.",
  es: "Hola. Hoy vemos cómo cepillarte con suavidad junto a la encía, dos veces al día y durante dos minutos.",
  fr: "Bonjour. Aujourd'hui, nous voyons comment brosser doucement le long de la gencive, deux fois par jour, pendant deux minutes.",
  ja: "こんにちは。今日は、歯ぐきの境目に沿ってやさしく歯をみがく方法を、一日二回、二分ずつご紹介します。",
  ar: "مرحبًا. نتعرّف اليوم على طريقة تنظيف الأسنان بلطف على امتداد خط اللثة، مرتين يوميًا لمدة دقيقتين.",
  pl: "Dzień dobry. Dziś pokażemy, jak delikatnie szczotkować zęby wzdłuż linii dziąseł, dwa razy dziennie przez dwie minuty.",
};

/** The 8 languages with a native voice pair and a sample of each. */
export const SAMPLE_LANGUAGES = Object.keys(VOICE_SAMPLE_TEXT) as VoiceLanguage[];

/** The sample a clinic hears for a language and narrator, or null when there is none (it, pt). */
export function voiceSampleUrl(language: string, narrator: NarratorVoice): string | null {
  if (!(language in VOICE_SAMPLE_TEXT)) return null;
  return `/dentvideo/voices/${language}-${narrator}.mp3`;
}

/** The voice that narrates a language for a narrator (the id the app stores as profile.narratorVoiceId). */
export function catalogVoice(language: string, narrator: NarratorVoice): CatalogVoice | null {
  return VOICE_CATALOG[language as VoiceLanguage]?.[narrator] ?? null;
}

/**
 * Which narrator a voice id is for this language, or null when the voice is
 * not one of the language's two (another language's voice, a removed one,
 * anything else). Same rule as the worker's allowedClinicVoice.
 */
export function allowedVoice(language: string, voiceId: string | undefined | null): NarratorVoice | null {
  const pair = VOICE_CATALOG[language as VoiceLanguage];
  if (!pair || !voiceId) return null;
  if (pair.female.id === voiceId) return "female";
  if (pair.male.id === voiceId) return "male";
  return null;
}
