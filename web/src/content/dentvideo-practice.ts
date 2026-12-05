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
  /** Library banner for a Practice clinic that has not chosen its second language yet (C8). */
  missing: string;
  /** The banner's link to Settings. */
  missingAction: string;
  /** The same reminder as one line in the "videos ready" email. */
  missingEmail: string;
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
    missing: "Practice includes every video in a second language too, but you haven't chosen one yet. Choose it in Settings and your next videos come in both languages.",
    missingAction: "Choose a second language",
    missingEmail: "Your plan includes every video in a second language too, but none is chosen yet. Choose one in Settings → Second language and your next videos come in both.",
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
    missing: "Practice enthält jedes Video auch in einer zweiten Sprache, aber Sie haben noch keine gewählt. Wählen Sie sie in den Einstellungen, dann kommen Ihre nächsten Videos in beiden Sprachen.",
    missingAction: "Zweite Sprache wählen",
    missingEmail: "Ihr Tarif enthält jedes Video auch in einer zweiten Sprache, aber es ist noch keine gewählt. Wählen Sie sie unter Einstellungen → Zweite Sprache, dann kommen Ihre nächsten Videos in beiden Sprachen.",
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
    missing: "Practice incluye cada vídeo también en un segundo idioma, pero aún no has elegido uno. Elígelo en Ajustes y tus próximos vídeos llegarán en los dos idiomas.",
    missingAction: "Elegir el segundo idioma",
    missingEmail: "Tu plan incluye cada vídeo también en un segundo idioma, pero aún no has elegido uno. Elígelo en Ajustes → Segundo idioma y tus próximos vídeos llegarán en los dos.",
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
    missing: "Practice planınız her videoyu ikinci bir dilde de içerir, ama henüz bir dil seçmediniz. Ayarlar'dan seçtiğinizde sonraki videolarınız iki dilde gelir.",
    missingAction: "İkinci dili seçin",
    missingEmail: "Planınız her videoyu ikinci bir dilde de içerir, ama henüz bir dil seçilmedi. Ayarlar → İkinci dil bölümünden seçtiğinizde sonraki videolarınız iki dilde gelir.",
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
    missing: "Practice inclut chaque vidéo aussi dans une deuxième langue, mais vous n'en avez pas encore choisi. Choisissez-la dans les Réglages et vos prochaines vidéos arriveront dans les deux langues.",
    missingAction: "Choisir une deuxième langue",
    missingEmail: "Votre formule inclut chaque vidéo aussi dans une deuxième langue, mais aucune n'est encore choisie. Choisissez-la dans Réglages → Deuxième langue et vos prochaines vidéos arriveront dans les deux.",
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
    missing: "Practiceでは各動画を2つ目の言語でもお届けしますが、まだ言語が選ばれていません。設定で選ぶと、次回以降の動画が両方の言語で届きます。",
    missingAction: "2つ目の言語を選ぶ",
    missingEmail: "ご契約のプランでは各動画を2つ目の言語でもお届けしますが、まだ言語が選ばれていません。設定 → 2つ目の言語で選ぶと、次回以降の動画が両方の言語で届きます。",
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
    missing: "تتضمن باقة Practice كل فيديو بلغة ثانية أيضاً، لكنكم لم تختاروها بعد. اختاروها من الإعدادات لتصلكم الفيديوهات التالية باللغتين.",
    missingAction: "اختيار اللغة الثانية",
    missingEmail: "تتضمن باقتكم كل فيديو بلغة ثانية أيضاً، لكنكم لم تختاروها بعد. اختاروها من الإعدادات ← اللغة الثانية لتصلكم الفيديوهات التالية باللغتين.",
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
    missing: "Plan Practice obejmuje każdy film także w drugim języku, ale nie wybrano go jeszcze. Wystarczy wybrać go w Ustawieniach, a kolejne filmy przyjdą w obu językach.",
    missingAction: "Wybierz drugi język",
    missingEmail: "Państwa plan obejmuje każdy film także w drugim języku, ale nie wybrano go jeszcze. Wystarczy wybrać go w Ustawieniach → Drugi język, a kolejne filmy przyjdą w obu językach.",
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
