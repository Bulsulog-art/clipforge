import type { Locale } from "./dentvideo";

/**
 * The one-tap choices next to a change request's note: shorter, calmer tone,
 * other voice, different photos (lib/dentvid/clinic-requests.ts, worker
 * dental/change-presets.ts keeps the same list). Any mix, with or without a
 * note, is one change of the week's three. Same forms of address as the rest
 * of the app (dentvideo-requests.ts): German Sie, Spanish tú, French vous,
 * Turkish siz, Japanese です・ます, Arabic plural, Polish Państwo.
 */

// The list itself is a file of its own so the app's browser bundle can carry it without these
// words in eight languages; they load with the chips (components/dentvid/change-presets.tsx).
import type { ChangePreset } from "./dentvideo-change-presets-list";
export { CHANGE_PRESETS, type ChangePreset, type PresetAvailability } from "./dentvideo-change-presets-list";

export type PresetText = {
  /** Above the choices. */
  legend: string;
  hint: string;
  chips: Record<ChangePreset, string>;
  /** The note's label once a choice is tapped: the note is then optional. */
  noteOptional: string;
  /** Under the note while "Different photos" is not chosen: a change keeps the video's photos. */
  photosKept: string;
  /** Why a choice is off for this video, in one plain sentence. */
  off: { voice: string; photos: string };
  errors: {
    /** Neither a note of 3–300 characters nor a choice. */
    empty: string;
    /** A choice not on the list (an old app, a direct call). */
    invalid: string;
    /** The choice was sent but the database does not take it yet (migration 0041). */
    unavailable: string;
  };
};

const en: PresetText = {
  legend: "Quick changes",
  hint: "Tap any that fit. You can add a note too, or send just these.",
  chips: { shorter: "Shorter", calmer: "Calmer tone", voice: "Other voice", photos: "Different photos" },
  noteOptional: "Your note (optional)",
  photosKept: "The photos stay the same. For new ones, tap Different photos.",
  off: {
    voice: "Other voice isn't possible: this video has no narration.",
    photos: "Different photos isn't possible: our library has no other photos that fit this video.",
  },
  errors: {
    empty: "Write a note of 3 to 300 characters, or tap a quick change.",
    invalid: "Please choose from the quick changes shown.",
    unavailable: "Quick changes aren't available yet. Please write the change in your note.",
  },
};

const de: PresetText = {
  legend: "Schnelle Änderungen",
  hint: "Tippen Sie an, was passt. Sie können zusätzlich eine Notiz schreiben oder nur diese senden.",
  chips: { shorter: "Kürzer", calmer: "Ruhigerer Ton", voice: "Andere Stimme", photos: "Andere Fotos" },
  noteOptional: "Ihre Notiz (optional)",
  photosKept: "Die Fotos bleiben gleich. Für neue tippen Sie auf Andere Fotos.",
  off: {
    voice: "Eine andere Stimme ist nicht möglich: Dieses Video hat keinen Sprechertext.",
    photos: "Andere Fotos sind nicht möglich: Unsere Bibliothek hat keine weiteren Fotos, die zu diesem Video passen.",
  },
  errors: {
    empty: "Schreiben Sie eine Notiz mit 3 bis 300 Zeichen oder tippen Sie eine schnelle Änderung an.",
    invalid: "Bitte wählen Sie aus den angezeigten schnellen Änderungen.",
    unavailable: "Schnelle Änderungen sind noch nicht verfügbar. Bitte beschreiben Sie die Änderung in Ihrer Notiz.",
  },
};

const es: PresetText = {
  legend: "Cambios rápidos",
  hint: "Toca los que encajen. Puedes añadir también una nota o enviar solo estos.",
  chips: { shorter: "Más corto", calmer: "Tono más tranquilo", voice: "Otra voz", photos: "Otras fotos" },
  noteOptional: "Tu nota (opcional)",
  photosKept: "Las fotos se mantienen. Para cambiarlas, toca Otras fotos.",
  off: {
    voice: "No es posible cambiar la voz: este vídeo no tiene narración.",
    photos: "No es posible cambiar las fotos: nuestra biblioteca no tiene otras fotos que encajen con este vídeo.",
  },
  errors: {
    empty: "Escribe una nota de 3 a 300 caracteres o toca un cambio rápido.",
    invalid: "Elige entre los cambios rápidos que ves.",
    unavailable: "Los cambios rápidos aún no están disponibles. Escribe el cambio en tu nota.",
  },
};

const tr: PresetText = {
  legend: "Hızlı değişiklikler",
  hint: "Uyanlara dokunun. İsterseniz not da ekleyin, isterseniz yalnızca bunları gönderin.",
  chips: { shorter: "Daha kısa", calmer: "Daha sakin ton", voice: "Diğer ses", photos: "Farklı fotoğraflar" },
  noteOptional: "Notunuz (isteğe bağlı)",
  photosKept: "Fotoğraflar aynı kalır. Yenileri için Farklı fotoğraflar seçeneğine dokunun.",
  off: {
    voice: "Diğer ses seçilemiyor: Bu videoda seslendirme yok.",
    photos: "Farklı fotoğraf seçilemiyor: Kütüphanemizde bu videoya uyan başka fotoğraf yok.",
  },
  errors: {
    empty: "3 ile 300 karakter arasında bir not yazın ya da hızlı bir değişikliğe dokunun.",
    invalid: "Lütfen gösterilen hızlı değişikliklerden seçin.",
    unavailable: "Hızlı değişiklikler henüz kullanılamıyor. Lütfen değişikliği notunuza yazın.",
  },
};

const fr: PresetText = {
  legend: "Modifications rapides",
  hint: "Touchez celles qui conviennent. Vous pouvez aussi ajouter une note, ou n'envoyer que celles-ci.",
  chips: { shorter: "Plus courte", calmer: "Ton plus calme", voice: "Autre voix", photos: "Autres photos" },
  noteOptional: "Votre note (facultative)",
  photosKept: "Les photos restent les mêmes. Pour en avoir d'autres, touchez Autres photos.",
  off: {
    voice: "Une autre voix n'est pas possible : cette vidéo n'a pas de narration.",
    photos: "D'autres photos ne sont pas possibles : notre photothèque n'a pas d'autres photos qui conviennent à cette vidéo.",
  },
  errors: {
    empty: "Écrivez une note de 3 à 300 caractères, ou touchez une modification rapide.",
    invalid: "Choisissez parmi les modifications rapides affichées.",
    unavailable: "Les modifications rapides ne sont pas encore disponibles. Décrivez la modification dans votre note.",
  },
};

const ja: PresetText = {
  legend: "かんたん修正",
  hint: "当てはまるものをタップしてください。メモも書けますし、これだけを送ることもできます。",
  chips: { shorter: "もっと短く", calmer: "落ち着いた口調", voice: "別の声", photos: "別の写真" },
  noteOptional: "メモ（任意）",
  photosKept: "写真はそのままです。別の写真にするには「別の写真」をタップしてください。",
  off: {
    voice: "別の声は選べません。この動画にはナレーションがありません。",
    photos: "別の写真は選べません。この動画に合う写真がライブラリにほかにありません。",
  },
  errors: {
    empty: "3〜300文字のメモを書くか、かんたん修正をタップしてください。",
    invalid: "表示されているかんたん修正から選んでください。",
    unavailable: "かんたん修正はまだご利用いただけません。変更内容をメモにお書きください。",
  },
};

const ar: PresetText = {
  legend: "تعديلات سريعة",
  hint: "اضغطوا على ما يناسب. يمكنكم إضافة ملاحظة أيضاً، أو إرسال هذه وحدها.",
  chips: { shorter: "أقصر", calmer: "نبرة أهدأ", voice: "صوت آخر", photos: "صور أخرى" },
  noteOptional: "ملاحظتكم (اختيارية)",
  photosKept: "تبقى الصور كما هي. لصور جديدة، اضغطوا على صور أخرى.",
  off: {
    voice: "لا يمكن اختيار صوت آخر: هذا الفيديو بلا تعليق صوتي.",
    photos: "لا يمكن اختيار صور أخرى: لا توجد في مكتبتنا صور أخرى تناسب هذا الفيديو.",
  },
  errors: {
    empty: "اكتبوا ملاحظة من 3 إلى 300 حرف، أو اضغطوا على تعديل سريع.",
    invalid: "يُرجى الاختيار من التعديلات السريعة المعروضة.",
    unavailable: "التعديلات السريعة غير متاحة بعد. يُرجى كتابة التعديل في ملاحظتكم.",
  },
};

const pl: PresetText = {
  legend: "Szybkie zmiany",
  hint: "Proszę dotknąć tych, które pasują. Można też dodać notatkę albo wysłać tylko je.",
  chips: { shorter: "Krócej", calmer: "Spokojniejszy ton", voice: "Inny głos", photos: "Inne zdjęcia" },
  noteOptional: "Notatka (opcjonalnie)",
  photosKept: "Zdjęcia pozostają te same. Aby je zmienić, proszę dotknąć Inne zdjęcia.",
  off: {
    voice: "Inny głos nie jest możliwy: ten film nie ma lektora.",
    photos: "Inne zdjęcia nie są możliwe: w naszej bibliotece nie ma innych zdjęć pasujących do tego filmu.",
  },
  errors: {
    empty: "Proszę napisać notatkę od 3 do 300 znaków albo dotknąć szybkiej zmiany.",
    invalid: "Proszę wybrać spośród pokazanych szybkich zmian.",
    unavailable: "Szybkie zmiany nie są jeszcze dostępne. Proszę opisać zmianę w notatce.",
  },
};

export const PRESET_TEXT: Record<Locale, PresetText> = { en, de, es, tr, fr, ja, ar, pl };

export function presetText(locale: string | null | undefined): PresetText {
  return PRESET_TEXT[(locale ?? "en") as Locale] ?? en;
}
