import { logger } from "../logger.js";
import { DEFAULT_ELEVEN_MODEL, synthesizeEleven, type ElevenConfig } from "../dental/elevenlabs.js";

/**
 * Text-to-speech → MP3 file on disk, on ElevenLabs (the only TTS provider
 * since 2026-12-01: no OpenAI spend). ELEVENLABS_API_KEY on the worker.
 *
 *   • DentVideo passes its own `eleven` settings (dental/elevenlabs.ts
 *     resolveEleven: a native voice per language and narrator).
 *   • ClipForge passes `elevenLabsVoiceId` (a user's cloned voice), or only
 *     `voiceId`: the voice label a scene plan carries (the planner still
 *     writes the old names alloy, echo, fable, onyx, nova, shimmer) or a
 *     persona id (alex, maya, theo, iris), mapped below to an ElevenLabs
 *     voice. eleven_multilingual_v2 detects the language from the text.
 *
 * Throws on any failure; there is no fallback provider.
 */
type TTSArgs = {
  text: string;
  /** Plan voice label or persona id (see CLIPFORGE_VOICES). Ignored when `eleven` or `elevenLabsVoiceId` is set. */
  voiceId: string;
  /** A user's cloned ElevenLabs voice; wins over `voiceId`. */
  elevenLabsVoiceId?: string;
  /** Full ElevenLabs settings (DentVideo); win over both ids. */
  eleven?: ElevenConfig;
  workDir: string;
  /** filename label (e.g. 'avatar-script') */
  label?: string;
  /** Tests: the HTTP client and environment. */
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
};

/**
 * ElevenLabs voices for ClipForge's plan labels and personas: the two English
 * voices the owner approved for DentVideo (Nov 2026; dental/elevenlabs.ts),
 * a female and a male one, both multilingual.
 *   Sarah Explains  Nhs7eitvQWFTQBsf0yiT  female, clear explainer
 *   Max             Gfpl8Yo74Is0W6cPUWWT  male, friendly
 */
const SARAH = "Nhs7eitvQWFTQBsf0yiT";
const MAX = "Gfpl8Yo74Is0W6cPUWWT";
export const CLIPFORGE_VOICES: Record<string, string> = {
  nova: SARAH,
  shimmer: SARAH,
  maya: SARAH,
  iris: SARAH,
  alloy: MAX,
  echo: MAX,
  fable: MAX,
  onyx: MAX,
  alex: MAX,
  theo: MAX,
};

/** The ElevenLabs voice for a plan label or persona; an unknown one gets the female default. */
export function clipforgeVoiceId(label: string | undefined): string {
  return CLIPFORGE_VOICES[(label ?? "").toLowerCase()] ?? SARAH;
}

export async function synthesizeSpeech(a: TTSArgs): Promise<{
  audioPath: string;
  bytes: number;
}> {
  const cfg: ElevenConfig = a.eleven ?? { voiceId: a.elevenLabsVoiceId || clipforgeVoiceId(a.voiceId), model: DEFAULT_ELEVEN_MODEL };
  const r = await synthesizeEleven({ text: a.text, workDir: a.workDir, label: a.label, cfg, env: a.env, fetchImpl: a.fetchImpl });
  logger.info({ provider: "elevenlabs", voiceId: cfg.voiceId, model: cfg.model, bytes: r.bytes, file: r.audioPath }, "tts synthesized");
  return { audioPath: r.audioPath, bytes: r.bytes };
}
