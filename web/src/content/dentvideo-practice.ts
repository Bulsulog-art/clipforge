import type { Locale } from "./dentvideo";

/**
 * Practice's second language (lib/dentvid/entitlements.ts): the settings section, the picker on
 * the Practice plan card, and the label of a second-language version in the library. Language
 * names come from Intl.DisplayNames in the reader's language (secondLanguageName), so "{language}"
 * reads "Spanish" in English, "İspanyolca" in Turkish, "スペイン語" in Japanese.
 */
export type PracticeText = {
  title: string;
  lead: string;
  label: string;
  none: string;
  save: string;
  saving: string;
  saved: string;
  failed: string;
  /** Above the picker on the Practice plan card (sign-up). */
  planCard: string;
  /** The picker's empty choice there. */
  planCardNone: string;
  /** A second-language version's label in the library: "Spanish version". */
  version: string;
};

export const PRACTICE_TEXT: Record<Locale, PracticeText> = {
  en: {
    title: "Second language (Practice)",
    lead: "Every weekly video is also made in this language: narrated with that language's voice and captioned, with the same software checks for your country's rules. Each version is a separate video in your library, to approve and download on its own.",
    label: "Second language",
    none: "None",
    save: "Save",
    saving: "Saving…",
    saved: "Saved. It applies from the next videos we make.",
    failed: "Could not save. Please try again.",
    planCard: "Second language for your videos",
    planCardNone: "Choose later in Settings",
    version: "{language} version",
  },
  de: {
    title: "Zweite Sprache (Practice)",
    lead: "Jedes Wochenvideo entsteht zusätzlich in dieser Sprache: vertont mit der Stimme dieser Sprache und untertitelt, mit denselben Software-Prüfungen für die Regeln Ihres Landes. Jede Fassung ist ein eigenes Video in Ihrer Bibliothek, das Sie einzeln freigeben und herunterladen.",
    label: "Zweite Sprache",
    none: "Keine",
    save: "Speichern",
    saving: "Wird gespeichert…",
    saved: "Gespeichert. Gilt ab den nächsten Videos, die wir erstellen.",
    failed: "Speichern nicht möglich. Bitte versuchen Sie es erneut.",
    planCard: "Zweite Sprache Ihrer Videos",
    planCardNone: "Später in den Einstellungen wählen",
    version: "Fassung auf {language}",
  },
  es: {
    title: "Segundo idioma (Practice)",
    lead: "Cada vídeo semanal se crea también en este idioma: con la voz de ese idioma y subtítulos, y con las mismas revisiones por software según las normas de tu país. Cada versión es un vídeo aparte en tu biblioteca, que apruebas y descargas por separado.",
    label: "Segundo idioma",
    none: "Ninguno",
    save: "Guardar",
    saving: "Guardando…",
    saved: "Guardado. Se aplica a los próximos vídeos que hagamos.",
    failed: "No se ha podido guardar. Inténtalo de nuevo.",
    planCard: "Segundo idioma de tus vídeos",
    planCardNone: "Elegir más tarde en Ajustes",
    version: "Versión en {language}",
  },
  tr: {
    title: "İkinci dil (Practice)",
    lead: "Her haftalık video bu dilde de hazırlanır: o dilin sesiyle seslendirilir ve altyazılanır, ülkenizin kurallarına göre aynı yazılım kontrollerinden geçer. Her sürüm kütüphanenizde ayrı bir videodur; ayrıca onaylar ve indirirsiniz.",
    label: "İkinci dil",
    none: "Yok",
    save: "Kaydet",
    saving: "Kaydediliyor…",
    saved: "Kaydedildi. Hazırlayacağımız sonraki videolardan itibaren geçerli.",
    failed: "Kaydedilemedi. Lütfen tekrar deneyin.",
    planCard: "Videolarınızın ikinci dili",
    planCardNone: "Daha sonra Ayarlar'dan seçin",
    version: "{language} sürüm",
  },
  fr: {
    title: "Deuxième langue (Practice)",
    lead: "Chaque vidéo de la semaine est aussi réalisée dans cette langue : commentée avec la voix de cette langue et sous-titrée, avec les mêmes contrôles logiciels selon les règles de votre pays. Chaque version est une vidéo à part dans votre bibliothèque, à valider et télécharger séparément.",
    label: "Deuxième langue",
    none: "Aucune",
    save: "Enregistrer",
    saving: "Enregistrement…",
    saved: "Enregistré. S'applique aux prochaines vidéos que nous réalisons.",
    failed: "Enregistrement impossible. Veuillez réessayer.",
    planCard: "Deuxième langue de vos vidéos",
    planCardNone: "Choisir plus tard dans les Réglages",
    version: "Version en {language}",
  },
  ja: {
    title: "2つ目の言語（Practice）",
    lead: "毎週の動画を、この言語でも制作します。その言語のナレーションと字幕付きで、貴院の国のルールに沿った同じソフトウェアチェックを行います。各言語版はライブラリに別の動画として表示され、個別に承認・ダウンロードできます。",
    label: "2つ目の言語",
    none: "なし",
    save: "保存",
    saving: "保存中…",
    saved: "保存しました。次に制作する動画から反映されます。",
    failed: "保存できませんでした。もう一度お試しください。",
    planCard: "動画の2つ目の言語",
    planCardNone: "あとで設定から選ぶ",
    version: "{language}版",
  },
  ar: {
    title: "اللغة الثانية (Practice)",
    lead: "يُعدّ كل فيديو أسبوعي بهذه اللغة أيضاً: بتعليق صوتي بصوت تلك اللغة ونص على الشاشة، ومع الفحوص البرمجية نفسها وفق قواعد بلدكم. كل نسخة فيديو مستقل في مكتبتكم، تعتمدونه وتنزّلونه وحده.",
    label: "اللغة الثانية",
    none: "لا شيء",
    save: "حفظ",
    saving: "جارٍ الحفظ…",
    saved: "تم الحفظ. يسري على الفيديوهات التالية التي نعدّها.",
    failed: "تعذّر الحفظ. يُرجى المحاولة مرة أخرى.",
    planCard: "اللغة الثانية لفيديوهاتكم",
    planCardNone: "اختاروا لاحقاً من الإعدادات",
    version: "النسخة {language}",
  },
  pl: {
    title: "Drugi język (Practice)",
    lead: "Każdy cotygodniowy film powstaje także w tym języku: z lektorem w tym języku i napisami, z tymi samymi kontrolami programowymi według zasad Państwa kraju. Każda wersja to osobny film w bibliotece, do osobnej akceptacji i pobrania.",
    label: "Drugi język",
    none: "Brak",
    save: "Zapisz",
    saving: "Zapisywanie…",
    saved: "Zapisano. Obowiązuje od kolejnych filmów, które przygotujemy.",
    failed: "Nie udało się zapisać. Prosimy spróbować ponownie.",
    planCard: "Drugi język filmów",
    planCardNone: "Wybierz później w Ustawieniach",
    version: "Wersja: {language}",
  },
};

/**
 * A language's name in the reader's language ("Spanish", "İspanyolca"). Arabic's "العربية" style
 * comes back with the article, which "النسخة {language}" needs. Falls back to the code.
 */
export function secondLanguageName(locale: Locale, code: string): string {
  try {
    const name = new Intl.DisplayNames([locale], { type: "language" }).of(code);
    if (!name || name === code) return code;
    // Turkish, Spanish, French and Polish write language names in lower case mid-sentence; a label starts with a capital where the template begins with the name.
    return PRACTICE_TEXT[locale].version.startsWith("{language}") ? name.charAt(0).toLocaleUpperCase(locale) + name.slice(1) : name;
  } catch {
    return code;
  }
}

/** "Spanish version" in the reader's language. */
export function versionLabel(locale: Locale, code: string): string {
  return PRACTICE_TEXT[locale].version.replace("{language}", secondLanguageName(locale, code));
}
