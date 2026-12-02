import type { Locale } from "./dentvideo";
import type { CountText } from "./dentvideo-app";

/**
 * Words for the library's weeks: the quiet link under the folded weeks that
 * loads twelve more, and the line that says when the next videos
 * arrive (no count: Starter weeks bring five, Practice weeks seven). Same forms of address as the rest of the app (dentvideo-app.ts):
 * German Sie, Spanish tú, French vous, Turkish siz, Japanese です・ます,
 * Arabic plural, Polish Państwo.
 *
 * `{date}` is the Monday as weekLabelDate prints it in the clinic's language
 * and country ("December 7", "7 December", "7. Dezember", "12月7日"), filled
 * by fmt().
 */
export type LibraryWeeksText = {
  /** Under the last folded week, when older weeks exist. */
  showEarlier: string;
  /** The week card when there is nothing left to do this week. */
  nextDelivery: string;
  /**
   * The week card's bulk button when some of the week's videos need a look first (those are left
   * out): "Approve the 2 ready videos", not "Approve both videos" under "3 videos are waiting".
   * Kept here, not in dentvideo-app.ts, because only the library uses it (the public pages carry that file).
   */
  approveReady: CountText;
};

export const LIBRARY_WEEKS_TEXT: Record<Locale, LibraryWeeksText> = {
  en: {
    showEarlier: "Show earlier weeks",
    nextDelivery: "Your next videos arrive on Monday, {date}.",
    approveReady: { one: "Approve the ready video", two: "Approve the 2 ready videos", other: "Approve the {n} ready videos" },
  },
  de: {
    showEarlier: "Frühere Wochen anzeigen",
    nextDelivery: "Ihre nächsten Videos kommen am Montag, {date}.",
    approveReady: { one: "Das freigabebereite Video freigeben", two: "Die 2 freigabebereiten Videos freigeben", other: "Die {n} freigabebereiten Videos freigeben" },
  },
  es: {
    showEarlier: "Ver semanas anteriores",
    nextDelivery: "Tus próximos vídeos llegan el lunes {date}.",
    approveReady: { one: "Aprobar el vídeo listo", two: "Aprobar los 2 vídeos listos", other: "Aprobar los {n} vídeos listos" },
  },
  tr: {
    showEarlier: "Önceki haftaları göster",
    nextDelivery: "Sonraki videolarınız {date} Pazartesi günü gelir.",
    approveReady: { one: "Hazır videoyu onayla", two: "Hazır 2 videoyu onayla", other: "Hazır {n} videoyu onayla" },
  },
  fr: {
    showEarlier: "Afficher les semaines précédentes",
    nextDelivery: "Vos prochaines vidéos arrivent le lundi {date}.",
    approveReady: { one: "Valider la vidéo prête", two: "Valider les 2 vidéos prêtes", other: "Valider les {n} vidéos prêtes" },
  },
  ja: {
    showEarlier: "以前の週を表示",
    nextDelivery: "次の動画は{date}（月）に届きます。",
    approveReady: { one: "承認待ちの動画を承認", two: "承認待ちの2本を承認", other: "承認待ちの{n}本を承認" },
  },
  ar: {
    showEarlier: "عرض الأسابيع السابقة",
    nextDelivery: "تصل فيديوهاتكم التالية يوم الاثنين {date}.",
    approveReady: { one: "اعتماد الفيديو الجاهز", two: "اعتماد الفيديوهين الجاهزين", other: "اعتماد الفيديوهات الـ{n} الجاهزة" },
  },
  pl: {
    showEarlier: "Pokaż wcześniejsze tygodnie",
    nextDelivery: "Kolejne filmy otrzymają Państwo w poniedziałek, {date}.",
    approveReady: { one: "Zatwierdź gotowy film", two: "Zatwierdź 2 gotowe filmy", few: "Zatwierdź {n} gotowe filmy", other: "Zatwierdź {n} gotowych filmów" },
  },
};

export function libraryWeeksText(locale: string): LibraryWeeksText {
  return LIBRARY_WEEKS_TEXT[locale as Locale] ?? LIBRARY_WEEKS_TEXT.en;
}
