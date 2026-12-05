import type { Locale } from "./dentvideo";

/**
 * "Your video change is ready" / "We couldn't make your video change" (journey C4): email-only copy,
 * read on the server by lib/dentvid/change-notice.ts. Kept out of dentvideo-requests.ts, which the
 * library ships to the browser in every language (review #334: no email text in the client bundle).
 * The reason line of a change that was not made is the app's own (REQUESTS_TEXT[l].change.reasons).
 */
export type ChangeEmailText = { doneSubject: string; doneBody: string; notSubject: string; button: string; footer: string };

const en: ChangeEmailText = {
  doneSubject: "Your video change is ready",
  doneBody: "We made the change you asked for. Please watch the video again in your library before you approve it.",
  notSubject: "We couldn't make your video change",
  button: "Open my library",
  footer: "You get this email because you asked for a change to a video in DentVideo.",
};

const de: ChangeEmailText = {
  doneSubject: "Ihre Videoänderung ist fertig",
  doneBody: "Wir haben die gewünschte Änderung vorgenommen. Bitte sehen Sie sich das Video in Ihrer Bibliothek noch einmal an, bevor Sie es freigeben.",
  notSubject: "Ihre Videoänderung war nicht möglich",
  button: "Bibliothek öffnen",
  footer: "Sie erhalten diese E-Mail, weil Sie in DentVideo eine Änderung an einem Video angefragt haben.",
};

const es: ChangeEmailText = {
  doneSubject: "Tu cambio de vídeo está listo",
  doneBody: "Hicimos el cambio que pediste. Vuelve a ver el vídeo en tu biblioteca antes de aprobarlo.",
  notSubject: "No pudimos hacer el cambio de tu vídeo",
  button: "Abrir mi biblioteca",
  footer: "Recibes este correo porque pediste un cambio en un vídeo de DentVideo.",
};

const tr: ChangeEmailText = {
  doneSubject: "Video değişikliğiniz hazır",
  doneBody: "İstediğiniz değişikliği yaptık. Onaylamadan önce lütfen videoyu kütüphanenizde yeniden izleyin.",
  notSubject: "Video değişikliğinizi yapamadık",
  button: "Kütüphanemi aç",
  footer: "Bu e-postayı, DentVideo'da bir video için değişiklik istediğiniz için alıyorsunuz.",
};

const fr: ChangeEmailText = {
  doneSubject: "Votre modification de vidéo est prête",
  doneBody: "Nous avons fait la modification demandée. Regardez à nouveau la vidéo dans votre bibliothèque avant de la valider.",
  notSubject: "Nous n'avons pas pu modifier votre vidéo",
  button: "Ouvrir ma bibliothèque",
  footer: "Vous recevez cet e-mail parce que vous avez demandé une modification d'une vidéo dans DentVideo.",
};

const ja: ChangeEmailText = {
  doneSubject: "動画の修正が完了しました",
  doneBody: "ご依頼の修正を行いました。承認する前に、ライブラリで動画をもう一度ご確認ください。",
  notSubject: "動画の修正ができませんでした",
  button: "ライブラリを開く",
  footer: "DentVideoで動画の修正をご依頼いただいたため、このメールをお送りしています。",
};

const ar: ChangeEmailText = {
  doneSubject: "تعديل الفيديو جاهز",
  doneBody: "أجرينا التعديل الذي طلبتموه. يُرجى مشاهدة الفيديو مرة أخرى في مكتبتكم قبل اعتماده.",
  notSubject: "تعذّر علينا تعديل الفيديو",
  button: "فتح مكتبتي",
  footer: "تصلكم هذه الرسالة لأنكم طلبتم تعديل فيديو في DentVideo.",
};

const pl: ChangeEmailText = {
  doneSubject: "Zmiana filmu jest gotowa",
  doneBody: "Wprowadziliśmy zamówioną zmianę. Prosimy obejrzeć film ponownie w bibliotece przed akceptacją.",
  notSubject: "Nie udało się zmienić filmu",
  button: "Otwórz bibliotekę",
  footer: "Otrzymują Państwo ten e-mail, ponieważ zamówili Państwo zmianę filmu w DentVideo.",
};

export const CHANGE_EMAIL_TEXT: Record<Locale, ChangeEmailText> = { en, de, es, tr, fr, ja, ar, pl };
