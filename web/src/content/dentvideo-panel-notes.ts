import type { Locale } from "./dentvideo-locales";

/**
 * Short lines the panel says at the points where a clinic hesitated (panel audit, 2026-12-08).
 * Each one states what the code does, nothing more:
 * - `ownAccount`: sharing saves the file and copies the caption; nothing is ever posted by us.
 * - `captionEdit`: the clinic edits the text here ("Edit text", lib/dentvid/caption-edit.ts); its version
 *   passes the same fixed checks as ours before it is saved. What it changes later in Instagram or TikTok
 *   is not checked.
 * - `captionEditPasted`: where the text cannot be edited here (the email's share page, or before 0041):
 *   it is edited in Instagram or TikTok after pasting, and our check covered it as written.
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
  captionEditPasted: string;
  /** The button that opens the clinic's own version of the text (caption-edit-lazy.tsx). */
  editCaption: string;
  /** Next to a text the clinic changed from ours. */
  captionEdited: string;
  /** Settings → second language: the button saves that choice only. */
  saveSecondLanguage: string;
};

export const PANEL_NOTES: Record<Locale, PanelNotes> = {
  en: {
    openVideo: "Watch the video and read its text",
    translationNote: "A change to the original video does not change this version.",
    stillMaking: "{n} still being made",
    ownAccount: "You post from your clinic's own account. DentVideo never posts for you.",
    captionEdit: "You can change this text here with Edit text, and your version goes through the same checks as ours before it is saved. Changes you make later in Instagram or TikTok are not checked, so leave what it says about treatments and health as it is.",
    captionEditPasted: "You can edit this text in Instagram or TikTok after you paste it. Leave what it says about treatments and health as it is, because our checks covered the text as written here.",
    editCaption: "Edit text",
    captionEdited: "Edited by you",
    saveSecondLanguage: "Save second language",
  },
  de: {
    openVideo: "Video ansehen und Text lesen",
    translationNote: "Eine Änderung am Originalvideo ändert diese Fassung nicht.",
    stillMaking: "{n} noch in Arbeit",
    ownAccount: "Sie posten über das eigene Konto Ihrer Praxis. DentVideo postet nie für Sie.",
    captionEdit: "Mit „Text bearbeiten“ ändern Sie ihn hier, und Ihre Fassung durchläuft vor dem Speichern dieselben Prüfungen wie unsere. Änderungen, die Sie später in Instagram oder TikTok machen, werden nicht geprüft, lassen Sie die Aussagen zu Behandlungen und Gesundheit dort also unverändert.",
    captionEditPasted: "Sie können diesen Text nach dem Einfügen in Instagram oder TikTok bearbeiten. Lassen Sie die Aussagen zu Behandlungen und Gesundheit bitte unverändert, denn geprüft wurde der Text so, wie er hier steht.",
    editCaption: "Text bearbeiten",
    captionEdited: "Von Ihnen bearbeitet",
    saveSecondLanguage: "Zweite Sprache speichern",
  },
  es: {
    openVideo: "Ver el vídeo y leer su texto",
    translationNote: "Un cambio en el vídeo original no cambia esta versión.",
    stillMaking: "{n} aún en preparación",
    ownAccount: "Publicas desde la cuenta de tu clínica. DentVideo nunca publica por ti.",
    captionEdit: "Con «Editar texto» lo cambias aquí, y tu versión pasa las mismas revisiones que la nuestra antes de guardarse. Lo que cambies después en Instagram o TikTok no se revisa, así que deja como está lo que dice sobre tratamientos y salud.",
    captionEditPasted: "Puedes editar este texto en Instagram o TikTok después de pegarlo. Deja como está lo que dice sobre tratamientos y salud, porque lo que revisamos es el texto tal como aparece aquí.",
    editCaption: "Editar texto",
    captionEdited: "Editado por ti",
    saveSecondLanguage: "Guardar segundo idioma",
  },
  tr: {
    openVideo: "Videoyu izleyin ve metnini okuyun",
    translationNote: "Asıl videoda yapılan değişiklik bu sürümü değiştirmez.",
    stillMaking: "{n} tanesi hâlâ hazırlanıyor",
    ownAccount: "Paylaşımı kliniğinizin kendi hesabından siz yaparsınız. DentVideo sizin adınıza paylaşım yapmaz.",
    captionEdit: "\"Metni düzenle\" ile metni burada değiştirebilirsiniz, sizin hâliniz kaydedilmeden önce bizimkiyle aynı kontrollerden geçer. Instagram ya da TikTok'ta sonradan yaptığınız değişiklikler kontrol edilmez, bu yüzden tedavi ve sağlıkla ilgili cümleleri olduğu gibi bırakın.",
    captionEditPasted: "Bu metni Instagram ya da TikTok'a yapıştırdıktan sonra orada düzenleyebilirsiniz. Tedavi ve sağlıkla ilgili cümleleri olduğu gibi bırakın, çünkü kontrolden geçen metin burada yazan hâlidir.",
    editCaption: "Metni düzenle",
    captionEdited: "Sizin düzenlemeniz",
    saveSecondLanguage: "İkinci dili kaydet",
  },
  fr: {
    openVideo: "Voir la vidéo et lire son texte",
    translationNote: "Une modification de la vidéo d'origine ne modifie pas cette version.",
    stillMaking: "{n} encore en préparation",
    ownAccount: "Vous publiez depuis le compte de votre cabinet. DentVideo ne publie jamais à votre place.",
    captionEdit: "« Modifier le texte » le change ici, et votre version passe les mêmes vérifications que la nôtre avant d'être enregistrée. Ce que vous modifiez ensuite dans Instagram ou TikTok n'est pas vérifié, alors laissez tel quel ce qu'il dit des soins et de la santé.",
    captionEditPasted: "Vous pouvez modifier ce texte dans Instagram ou TikTok après l'avoir collé. Laissez tel quel ce qu'il dit des soins et de la santé, car nos vérifications ont porté sur le texte tel qu'il est écrit ici.",
    editCaption: "Modifier le texte",
    captionEdited: "Modifié par vous",
    saveSecondLanguage: "Enregistrer la deuxième langue",
  },
  ja: {
    openVideo: "動画を見て、文章を読む",
    translationNote: "元の動画を変更しても、このバージョンは変わりません。",
    stillMaking: "{n}本は作成中",
    ownAccount: "投稿は医院ご自身のアカウントから行っていただきます。DentVideoが代わりに投稿することはありません。",
    captionEdit: "「文章を編集」でここで変更でき、保存前に私たちの文章と同じ確認が行われます。あとからInstagramやTikTokで変えた部分は確認されないため、治療や健康に関する文はそのままにしてください。",
    captionEditPasted: "この文章は、InstagramやTikTokに貼り付けたあとで編集できます。治療や健康に関する文はそのままにしてください。確認したのは、ここに書かれているとおりの文章です。",
    editCaption: "文章を編集",
    captionEdited: "編集済み",
    saveSecondLanguage: "第2言語を保存",
  },
  ar: {
    openVideo: "شاهدوا الفيديو واقرؤوا نصّه",
    translationNote: "تعديل الفيديو الأصلي لا يغيّر هذه النسخة.",
    stillMaking: "{n} قيد الإعداد",
    ownAccount: "أنتم من ينشر من حساب عيادتكم. DentVideo لا ينشر نيابةً عنكم أبدًا.",
    captionEdit: "يمكنكم تغيير هذا النص هنا عبر «تعديل النص»، ويمرّ نصّكم قبل حفظه بالفحوص نفسها التي يمرّ بها نصّنا. التعديلات التي تجرونها لاحقًا في إنستغرام أو تيك توك لا تُفحص، لذا اتركوا ما يقوله عن العلاجات والصحة كما هو.",
    captionEditPasted: "يمكنكم تعديل هذا النص في إنستغرام أو تيك توك بعد لصقه. اتركوا ما يقوله عن العلاجات والصحة كما هو، فقد شملت فحوصنا النص كما هو مكتوب هنا.",
    editCaption: "تعديل النص",
    captionEdited: "عدّلتموه أنتم",
    saveSecondLanguage: "حفظ اللغة الثانية",
  },
  pl: {
    openVideo: "Obejrzyj film i przeczytaj jego tekst",
    translationNote: "Zmiana w oryginalnym filmie nie zmienia tej wersji.",
    stillMaking: "{n} jeszcze w przygotowaniu",
    ownAccount: "Publikują Państwo z własnego konta swojego gabinetu. DentVideo nigdy nie publikuje za Państwa.",
    captionEdit: "Przyciskiem „Edytuj tekst” mogą Państwo zmienić go tutaj, a Państwa wersja przed zapisem przechodzi te same kontrole co nasza. Zmiany wprowadzone później na Instagramie lub TikToku nie są sprawdzane, dlatego to, co mówi o leczeniu i zdrowiu, prosimy zostawić bez zmian.",
    captionEditPasted: "Mogą Państwo edytować ten tekst na Instagramie lub TikToku po jego wklejeniu. To, co mówi o leczeniu i zdrowiu, prosimy zostawić bez zmian, bo sprawdziliśmy tekst dokładnie w tym brzmieniu.",
    editCaption: "Edytuj tekst",
    captionEdited: "Zmienione przez Państwa",
    saveSecondLanguage: "Zapisz drugi język",
  },
};
