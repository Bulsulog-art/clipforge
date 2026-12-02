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
 *
 * Spanish has two pairs (KM-87): a clinic in the Americas (AMERICAS_SPANISH:
 * the US, Canada, Mexico, Central and South America, the Caribbean) is
 * narrated by the Latin American voices and hears their samples
 * (es-americas-<female|male>.mp3); Spain, and every other country, by the
 * Castilian ones. Every function below that takes a language also takes the
 * clinic's country for that reason.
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
 * Spanish in the Americas (KM-87). Mirrors worker/src/dental/elevenlabs.ts
 * ELEVEN_VOICES_ES_AMERICAS and dental/locale.ts AMERICAS_SPANISH (voices.test.ts
 * reads both). Ninoska is neutral Latin American, Enrique M. Nieto Mexican.
 */
export const VOICE_CATALOG_ES_AMERICAS: Record<NarratorVoice, CatalogVoice> = {
  female: { id: "zl1Ut8dvwcVSuQSB9XkG", name: "Ninoska" },
  male: { id: "gbTn1bmCvNgk0QEAVyfM", name: "Enrique" },
};

/** The countries whose Spanish is narrated by the Latin American voices (worker dental/locale.ts AMERICAS_SPANISH). */
export const AMERICAS_SPANISH: ReadonlySet<string> = new Set([
  "US", "CA", "MX", "GT", "SV", "HN", "NI", "CR", "PA", "CU", "DO", "PR",
  "CO", "VE", "EC", "PE", "BO", "CL", "AR", "UY", "PY",
]);

/** Is this clinic's Spanish narrated by the Latin American voices? (worker elevenlabs.ts americasSpanish) */
export function americasSpanish(language: string | undefined | null, country: string | undefined | null): boolean {
  return (language ?? "").toLowerCase().slice(0, 2) === "es" && AMERICAS_SPANISH.has((country ?? "").trim().toUpperCase());
}

/** The voice pair a clinic chooses from: its language's, or Latin American Spanish's for a Spanish clinic in the Americas. */
function voicePair(language: string, country?: string | null): Record<NarratorVoice, CatalogVoice> | undefined {
  return americasSpanish(language, country) ? VOICE_CATALOG_ES_AMERICAS : VOICE_CATALOG[language as VoiceLanguage];
}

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

/**
 * The Latin American Spanish samples speak the same sentence: it has nothing
 * only Spain says (no vosotros, no Spain-only words; dental/locale.ts
 * variantRule), and "cepillarte" is how Mexico and most of Latin America
 * address one person, so the transcript under the cards stays the same.
 */
export const VOICE_SAMPLE_TEXT_ES_AMERICAS: string = VOICE_SAMPLE_TEXT.es!;

/** The 8 languages with a native voice pair and a sample of each. */
export const SAMPLE_LANGUAGES = Object.keys(VOICE_SAMPLE_TEXT) as VoiceLanguage[];

/** The sentence under the cards for this clinic, or undefined when its language has no sample (it, pt). */
export function voiceSampleText(language: string, country?: string | null): string | undefined {
  return americasSpanish(language, country) ? VOICE_SAMPLE_TEXT_ES_AMERICAS : VOICE_SAMPLE_TEXT[language as VoiceLanguage];
}

/**
 * The sample a clinic hears for its language, country and narrator, or null
 * when there is none (it, pt). A Spanish clinic in the Americas hears the
 * Latin American voices (es-americas-<narrator>.mp3), every other one its
 * language's (<lang>-<narrator>.mp3).
 */
export function voiceSampleUrl(language: string, narrator: NarratorVoice, country?: string | null): string | null {
  if (!(language in VOICE_SAMPLE_TEXT)) return null;
  return `/dentvideo/voices/${americasSpanish(language, country) ? "es-americas" : language}-${narrator}.mp3`;
}

/** The voice that narrates a clinic's videos for a narrator (the id the app stores as profile.narratorVoiceId). */
export function catalogVoice(language: string, narrator: NarratorVoice, country?: string | null): CatalogVoice | null {
  return voicePair(language, country)?.[narrator] ?? null;
}

/**
 * Which narrator a voice id is for this clinic, or null when the voice is
 * not one of the two its language and country are offered (another
 * language's voice, Castilian on a clinic in the Americas or the reverse, a
 * removed one, anything else). Same rule as the worker's allowedClinicVoice.
 */
export function allowedVoice(language: string, voiceId: string | undefined | null, country?: string | null): NarratorVoice | null {
  const pair = voicePair(language, country);
  if (!pair || !voiceId) return null;
  if (pair.female.id === voiceId) return "female";
  if (pair.male.id === voiceId) return "male";
  return null;
}
