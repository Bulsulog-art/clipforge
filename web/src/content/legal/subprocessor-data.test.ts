import { describe, expect, it } from "vitest";
import { LEGAL } from "./index";

/**
 * What each AI sub-processor receives must be complete. The worker sends the
 * transcript of a dentist's uploaded recording to the text provider
 * (worker/src/dental/recording.ts: moment scoring, the compliance and
 * accuracy reviews, the post text), so Anthropic's data list names it in
 * every language. OpenAI is no longer used (2026-12-01): narration and the
 * transcription fallback run on ElevenLabs.
 */
const TRANSCRIPTS: Record<string, RegExp> = {
  en: /transcripts of uploaded recordings/,
  de: /Transkripte hochgeladener Aufnahmen/,
  es: /transcripciones de las grabaciones subidas/,
  fr: /transcriptions des enregistrements envoyés/,
  tr: /yüklenen kayıtların yazıya dökülmüş metni/,
  ja: /アップロードされた録画の文字起こし/,
  ar: /النصوص المفرّغة من التسجيلات المرفوعة/,
  pl: /transkrypcje przesłanych nagrań/,
};
describe("AI sub-processors: complete data, ElevenLabs for the voice, no OpenAI", () => {
  for (const [locale, text] of Object.entries(LEGAL)) {
    it(`${locale}: Anthropic receives the transcripts of uploaded recordings; ElevenLabs narrates and transcribes; OpenAI is gone`, () => {
      expect(TRANSCRIPTS[locale], locale).toBeDefined();
      expect(text.subprocessors.anthropic.data).toMatch(TRANSCRIPTS[locale]);
      expect(text.subprocessors.elevenlabs.purpose.length).toBeGreaterThan(20);
      expect(text.subprocessors.elevenlabs.data.length).toBeGreaterThan(10);
      expect(JSON.stringify(text.subprocessors)).not.toMatch(/openai/i);
      expect(Object.keys(text.subprocessors)).not.toContain("openai");
    });
  }
});
