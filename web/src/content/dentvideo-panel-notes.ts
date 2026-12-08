import type { Locale } from "./dentvideo-locales";

/**
 * Short lines the panel says at the points where a clinic hesitated (panel audit, 2026-12-08).
 * Each one states what the code does, nothing more:
 * - `ownAccount`: sharing saves the file and copies the caption; nothing is ever posted by us.
 * - `captionEdit`: the caption was checked as written; an edited sentence was not.
 * - `translationNote`: a change is made to the original video only (worker makeChange), the
 *   second-language version is made once and stays as it is.
 * - `stillMaking`: videos of this week that cannot be watched yet, next to "n of total approved".
 * `{n}` is filled in by fmt().
 */
export type PanelNotes = {
  /** On a flagged card: opens the player, where the video and its text are. */
  openVideo: string;
  translationNote: string;
  stillMaking: string;
  ownAccount: string;
  captionEdit: string;
  /** Settings → second language: the button saves that choice only. */
  saveSecondLanguage: string;
};

export const PANEL_NOTES: Record<Locale, PanelNotes> = {
  en: {
    openVideo: "Watch the video and read its text",
    translationNote: "A change to the original video does not change this version.",
    stillMaking: "{n} still being made",
    ownAccount: "You post from your clinic's own account. DentVideo never posts for you.",
    captionEdit: "You can edit this text before you post. Leave what it says about treatments and health as it is: our checks covered the text as written here.",
    saveSecondLanguage: "Save second language",
  },
  de: {
    openVideo: "Video ansehen und Text lesen",
    translationNote: "Eine Änderung am Originalvideo ändert diese Fassung nicht.",
    stillMaking: "{n} noch in Arbeit",
    ownAccount: "Sie posten über das eigene Konto Ihrer Praxis. DentVideo postet nie für Sie.",
    captionEdit: "Sie können diesen Text vor dem Posten bearbeiten. Lassen Sie die Aussagen zu Behandlungen und Gesundheit unverändert: Geprüft wurde der Text so, wie er hier steht.",
    saveSecondLanguage: "Zweite Sprache speichern",
  },
  es: {
    openVideo: "Ver el vídeo y leer su texto",
    translationNote: "Un cambio en el vídeo original no cambia esta versión.",
    stillMaking: "{n} aún en preparación",
    ownAccount: "Publicas desde la cuenta de tu clínica. DentVideo nunca publica por ti.",
    captionEdit: "Puedes editar este texto antes de publicar. Deja como está lo que dice sobre tratamientos y salud: nuestras comprobaciones cubrieron el texto tal como aparece aquí.",
    saveSecondLanguage: "Guardar segundo idioma",
  },
  tr: {
    openVideo: "Videoyu izleyin ve metnini okuyun",
    translationNote: "Asıl videoda yapılan değişiklik bu sürümü değiştirmez.",
    stillMaking: "{n} tanesi hâlâ hazırlanıyor",
    ownAccount: "Paylaşımı kliniğinizin kendi hesabından siz yaparsınız. DentVideo sizin adınıza paylaşım yapmaz.",
    captionEdit: "Bu metni paylaşmadan önce düzenleyebilirsiniz. Tedavi ve sağlıkla ilgili cümleleri olduğu gibi bırakın: kontrollerimiz metni burada yazdığı hâliyle inceledi.",
    saveSecondLanguage: "İkinci dili kaydet",
  },
  fr: {
    openVideo: "Voir la vidéo et lire son texte",
    translationNote: "Une modification de la vidéo d'origine ne modifie pas cette version.",
    stillMaking: "{n} encore en préparation",
    ownAccount: "Vous publiez depuis le compte de votre cabinet. DentVideo ne publie jamais à votre place.",
    captionEdit: "Vous pouvez modifier ce texte avant de publier. Laissez tel quel ce qu'il dit des soins et de la santé : nos vérifications ont porté sur le texte tel qu'il est écrit ici.",
    saveSecondLanguage: "Enregistrer la deuxième langue",
  },
  ja: {
    openVideo: "動画を見て、文章を読む",
    translationNote: "元の動画を変更しても、このバージョンは変わりません。",
    stillMaking: "{n}本は作成中",
    ownAccount: "投稿は医院ご自身のアカウントから行っていただきます。DentVideoが代わりに投稿することはありません。",
    captionEdit: "この文章は投稿前に編集できます。治療や健康に関する文はそのままにしてください。確認したのは、ここに書かれているとおりの文章です。",
    saveSecondLanguage: "第2言語を保存",
  },
  ar: {
    openVideo: "شاهدوا الفيديو واقرؤوا نصّه",
    translationNote: "تعديل الفيديو الأصلي لا يغيّر هذه النسخة.",
    stillMaking: "{n} قيد الإعداد",
    ownAccount: "أنتم من ينشر من حساب عيادتكم. DentVideo لا ينشر نيابةً عنكم أبدًا.",
    captionEdit: "يمكنكم تعديل هذا النص قبل النشر. اتركوا ما يقوله عن العلاجات والصحة كما هو: فحوصنا شملت النص كما هو مكتوب هنا.",
    saveSecondLanguage: "حفظ اللغة الثانية",
  },
  pl: {
    openVideo: "Obejrzyj film i przeczytaj jego tekst",
    translationNote: "Zmiana w oryginalnym filmie nie zmienia tej wersji.",
    stillMaking: "{n} jeszcze w przygotowaniu",
    ownAccount: "Publikują Państwo z własnego konta swojego gabinetu. DentVideo nigdy nie publikuje za Państwa.",
    captionEdit: "Mogą Państwo edytować ten tekst przed publikacją. To, co mówi o leczeniu i zdrowiu, prosimy zostawić bez zmian: nasze kontrole objęły tekst w brzmieniu podanym tutaj.",
    saveSecondLanguage: "Zapisz drugi język",
  },
};
