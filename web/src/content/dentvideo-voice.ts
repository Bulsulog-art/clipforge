import type { Locale } from "./dentvideo";

/**
 * The narrator voice cards (clinic settings and the sign-up's preview step:
 * components/dentvid/clinic-form.tsx NarratorVoiceField), in every interface
 * language. Kept out of dentvideo-app.ts so the sign-up page's account form,
 * which carries that module, does not grow (client-bundle.test.ts).
 */
export type VoiceText = {
  femaleCard: string;
  maleCard: string;
  listen: string;
  stop: string;
  chosen: string;
  /** Italian and Portuguese videos: no native voice, no sample yet. */
  noSample: string;
  /** Settings: a new choice is for new videos; a draft changes only when the clinic updates it (restyle). */
  draftsNote: string;
  /** The sign-up's voice section. */
  heading: string;
  lead: string;
};

export const VOICE_TEXT: Record<Locale, VoiceText> = {
  en: {
    femaleCard: "Female voice",
    maleCard: "Male voice",
    listen: "Listen",
    stop: "Stop",
    chosen: "Chosen",
    noSample: "No sample in this language yet.",
    draftsNote: "New videos use this voice. Videos you already have keep theirs unless you update them.",
    heading: "Choose the voice",
    lead: "Listen to both and pick one. You can change it later in Settings.",
  },
  de: {
    femaleCard: "Weibliche Stimme",
    maleCard: "Männliche Stimme",
    listen: "Anhören",
    stop: "Stopp",
    chosen: "Ausgewählt",
    noSample: "Für diese Sprache gibt es noch keine Hörprobe.",
    draftsNote: "Neue Videos verwenden diese Stimme. Vorhandene Videos behalten ihre, bis Sie sie aktualisieren.",
    heading: "Stimme wählen",
    lead: "Hören Sie beide an und wählen Sie eine. Sie können sie später in den Einstellungen ändern.",
  },
  es: {
    femaleCard: "Voz femenina",
    maleCard: "Voz masculina",
    listen: "Escuchar",
    stop: "Detener",
    chosen: "Elegida",
    noSample: "Aún no hay muestra en este idioma.",
    draftsNote: "Los vídeos nuevos usan esta voz. Los que ya tienes mantienen la suya salvo que los actualices.",
    heading: "Elige la voz",
    lead: "Escucha las dos y elige una. Puedes cambiarla después en Ajustes.",
  },
  tr: {
    femaleCard: "Kadın sesi",
    maleCard: "Erkek sesi",
    listen: "Dinle",
    stop: "Durdur",
    chosen: "Seçili",
    noSample: "Bu dilde henüz örnek ses yok.",
    draftsNote: "Yeni videolar bu sesle hazırlanır. Elinizdeki videolar, siz güncellemedikçe kendi seslerini korur.",
    heading: "Sesi seçin",
    lead: "İkisini de dinleyip birini seçin. Daha sonra Ayarlar'dan değiştirebilirsiniz.",
  },
  fr: {
    femaleCard: "Voix féminine",
    maleCard: "Voix masculine",
    listen: "Écouter",
    stop: "Arrêter",
    chosen: "Choisie",
    noSample: "Pas encore d'extrait dans cette langue.",
    draftsNote: "Les nouvelles vidéos utilisent cette voix. Vos vidéos existantes gardent la leur, sauf si vous les mettez à jour.",
    heading: "Choisissez la voix",
    lead: "Écoutez les deux et choisissez-en une. Vous pourrez la changer plus tard dans les Réglages.",
  },
  ja: {
    femaleCard: "女性の声",
    maleCard: "男性の声",
    listen: "聞く",
    stop: "停止",
    chosen: "選択中",
    noSample: "この言語のサンプルはまだありません。",
    draftsNote: "新しい動画はこの声で作られます。お手元の動画は、更新しない限り元の声のままです。",
    heading: "声を選ぶ",
    lead: "両方を聞いて、ひとつ選んでください。あとから設定で変更できます。",
  },
  ar: {
    femaleCard: "صوت نسائي",
    maleCard: "صوت رجالي",
    listen: "استمعوا",
    stop: "إيقاف",
    chosen: "المختار",
    noSample: "لا توجد عيّنة بهذه اللغة بعد.",
    draftsNote: "تُسجَّل الفيديوهات الجديدة بهذا الصوت، أما فيديوهاتكم الحالية فتحتفظ بصوتها ما لم تحدّثوها.",
    heading: "اختاروا الصوت",
    lead: "استمعوا إلى الصوتين واختاروا أحدهما. يمكنكم تغييره لاحقًا من الإعدادات.",
  },
  pl: {
    femaleCard: "Głos kobiecy",
    maleCard: "Głos męski",
    listen: "Odsłuchaj",
    stop: "Zatrzymaj",
    chosen: "Wybrany",
    noSample: "Dla tego języka nie ma jeszcze próbki.",
    draftsNote: "Nowe filmy będą czytane tym głosem. Filmy, które już Państwo mają, zachowują swój głos, dopóki ich Państwo nie zaktualizują.",
    heading: "Wybór głosu",
    lead: "Prosimy odsłuchać oba i wybrać jeden. Można go później zmienić w Ustawieniach.",
  },
};

export const voiceText = (locale: Locale): VoiceText => VOICE_TEXT[locale] ?? VOICE_TEXT.en;
