import type { Locale } from "./dentvideo-locales";

/**
 * Under the sign-up's two voice cards: the phone preview beside them plays one
 * sample narration whichever card is chosen, and the clinic's weekly videos
 * use the voice picked here. Without it a clinic chose "Male voice" and kept
 * hearing the same voice in the preview (first-customer audit, 2026-12-05).
 *
 * Server-only: /start passes its own language's line to the wizard, so the
 * table stays out of the browser bundle (client-bundle.test.ts).
 */
export const VOICE_PREVIEW_NOTE: Record<Locale, string> = {
  en: "The preview plays one sample voice. Your weekly videos use the voice you choose here: tap Listen to hear both.",
  de: "Die Vorschau spielt nur eine Beispielstimme. Ihre Wochenvideos werden mit der Stimme gesprochen, die Sie hier wählen: Mit „Anhören“ hören Sie beide.",
  es: "La vista previa suena con una sola voz de muestra. Tus vídeos semanales usan la voz que elijas aquí: toca «Escuchar» para oír las dos.",
  tr: "Önizlemedeki seslendirme tek bir örnek sestir. Haftalık videolarınız burada seçtiğiniz sesle hazırlanır; “Dinle” ile ikisini de duyabilirsiniz.",
  fr: "L'aperçu utilise une seule voix d'exemple. Vos vidéos de la semaine sont réalisées avec la voix choisie ici : touchez « Écouter » pour entendre les deux.",
  ja: "プレビューの音声はサンプルの声ひとつです。毎週の動画は、ここで選んだ声で作られます。「聞く」で両方の声を確認できます。",
  ar: "المعاينة تُشغَّل بصوت نموذجي واحد. أما فيديوهاتكم الأسبوعية فتُسجَّل بالصوت الذي تختارونه هنا: اضغطوا «استمعوا» لسماع الصوتين.",
  pl: "Podgląd odtwarza jeden przykładowy głos. Cotygodniowe filmy będą czytane głosem wybranym tutaj: „Odsłuchaj” pozwala usłyszeć oba.",
};

export const voicePreviewNote = (locale: string): string => (Object.hasOwn(VOICE_PREVIEW_NOTE, locale) ? VOICE_PREVIEW_NOTE[locale as Locale] : VOICE_PREVIEW_NOTE.en);
