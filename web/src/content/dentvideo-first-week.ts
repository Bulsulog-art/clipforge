import type { Locale } from "./dentvideo";

/**
 * The first-week card's extra lines (journey C2, C3, C10), read only by components/dentvid/first-week.tsx.
 * Kept apart from dentvideo-app.ts, which every signed-in screen and the sign-up form ship in all eight
 * languages: these lines load only with the card (review #334 #7).
 */
export type FirstWeekText = {
  /** Every attempt failed and the owner is alerted: leads with "taking longer than usual", no button (nothing for the clinic to do). */
  firstWeekDelayed: string;
  /** Dodo returned with status=processing: the bank is still on it. */
  firstWeekProcessing: string;
  /** Dodo returned with status=requires_customer_action (3-D Secure etc.); {email}. */
  firstWeekAction: string;
  /** Paid between Saturday 18:00 and Monday (UTC): which Monday these are for, and when the next ones come. {monday} {next}. */
  firstWeekWeekend: string;
};

export const FIRST_WEEK_TEXT: Record<Locale, FirstWeekText> = {
  en: {
    firstWeekDelayed: "Your first videos are taking longer than usual. We've been alerted and are on it, and we'll email you as soon as they're ready. You don't need to do anything.",
    firstWeekProcessing: "Your bank is still processing the payment. This page updates by itself as soon as it goes through.",
    firstWeekAction: "Your bank asked for one more step (for example a confirmation in your banking app). Finish it there; this page updates by itself. If you closed that window, write to {email} before paying again.",
    firstWeekWeekend: "You paid over the weekend, so these first videos are your week of Monday {monday}. The next new ones arrive on Monday {next}.",
  },
  de: {
    firstWeekDelayed: "Ihre ersten Videos brauchen länger als üblich. Wir sind informiert und kümmern uns darum. Sie bekommen eine E-Mail, sobald sie fertig sind; Sie müssen nichts tun.",
    firstWeekProcessing: "Ihre Bank bearbeitet die Zahlung noch. Diese Seite aktualisiert sich selbst, sobald sie durch ist.",
    firstWeekAction: "Ihre Bank verlangt noch einen Schritt (zum Beispiel eine Bestätigung in Ihrer Banking-App). Schließen Sie ihn dort ab; diese Seite aktualisiert sich selbst. Haben Sie das Fenster geschlossen, schreiben Sie an {email}, bevor Sie erneut zahlen.",
    firstWeekWeekend: "Sie haben am Wochenende bezahlt: Diese ersten Videos sind Ihre Woche ab Montag, {monday}. Die nächsten neuen kommen am Montag, {next}.",
  },
  es: {
    firstWeekDelayed: "Tus primeros vídeos están tardando más de lo habitual. Ya estamos avisados y trabajando en ello; te escribiremos en cuanto estén listos. No tienes que hacer nada.",
    firstWeekProcessing: "Tu banco todavía está procesando el pago. Esta página se actualiza sola en cuanto se complete.",
    firstWeekAction: "Tu banco pide un paso más (por ejemplo, una confirmación en la app del banco). Complétalo allí; esta página se actualiza sola. Si cerraste esa ventana, escribe a {email} antes de volver a pagar.",
    firstWeekWeekend: "Pagaste durante el fin de semana, así que estos primeros vídeos son tu semana del lunes {monday}. Los siguientes llegan el lunes {next}.",
  },
  tr: {
    firstWeekDelayed: "İlk videolarınız her zamankinden uzun sürüyor. Durumdan haberimiz var ve ilgileniyoruz; hazır olur olmaz size e-posta göndereceğiz. Sizin bir şey yapmanız gerekmiyor.",
    firstWeekProcessing: "Bankanız ödemeyi hâlâ işliyor. Ödeme tamamlanınca bu sayfa kendiliğinden güncellenir.",
    firstWeekAction: "Bankanız bir adım daha istedi (örneğin banka uygulamanızda bir onay). Bu adımı orada tamamlayın; bu sayfa kendiliğinden güncellenir. O pencereyi kapattıysanız tekrar ödeme yapmadan önce {email} adresine yazın.",
    firstWeekWeekend: "Ödemeyi hafta sonu yaptığınız için bu ilk videolar {monday} pazartesi haftanızın videoları. Sonraki yeni videolar {next} pazartesi gelir.",
  },
  fr: {
    firstWeekDelayed: "Vos premières vidéos prennent plus de temps que d'habitude. Nous sommes prévenus et nous nous en occupons ; nous vous écrivons dès qu'elles sont prêtes. Vous n'avez rien à faire.",
    firstWeekProcessing: "Votre banque traite encore le paiement. Cette page se met à jour d'elle-même dès qu'il est passé.",
    firstWeekAction: "Votre banque demande une étape de plus (par exemple une confirmation dans votre application bancaire). Terminez-la là-bas ; cette page se met à jour d'elle-même. Si vous avez fermé cette fenêtre, écrivez à {email} avant de payer à nouveau.",
    firstWeekWeekend: "Vous avez payé pendant le week-end : ces premières vidéos sont votre semaine du lundi {monday}. Les suivantes arrivent le lundi {next}.",
  },
  ja: {
    firstWeekDelayed: "最初の動画の制作に通常より時間がかかっています。こちらで把握して対応中です。完成次第メールでお知らせしますので、お手続きは不要です。",
    firstWeekProcessing: "銀行でお支払いを処理中です。完了すると、このページは自動で更新されます。",
    firstWeekAction: "銀行から追加の手続き（銀行アプリでの承認など）を求められています。そちらで完了してください。このページは自動で更新されます。その画面を閉じてしまった場合は、もう一度お支払いになる前に {email} までご連絡ください。",
    firstWeekWeekend: "週末にお支払いいただいたため、この最初の動画は{monday}（月）の週の分です。次の新しい動画は{next}（月）に届きます。",
  },
  ar: {
    firstWeekDelayed: "تستغرق فيديوهاتكم الأولى وقتاً أطول من المعتاد. نحن على علم ونعمل على ذلك، وسنراسلكم فور جاهزيتها. لا تحتاجون إلى فعل أي شيء.",
    firstWeekProcessing: "ما زال المصرف يعالج الدفعة. ستتحدّث هذه الصفحة تلقائياً فور اكتمالها.",
    firstWeekAction: "طلب المصرف خطوة إضافية (مثل تأكيد في تطبيق المصرف). أكملوها هناك، وستتحدّث هذه الصفحة تلقائياً. إن أغلقتم تلك النافذة فراسلونا على {email} قبل الدفع مرة أخرى.",
    firstWeekWeekend: "دفعتم في عطلة نهاية الأسبوع، لذا فهذه الفيديوهات الأولى هي أسبوعكم الذي يبدأ يوم الاثنين {monday}. وتصل الفيديوهات الجديدة التالية يوم الاثنين {next}.",
  },
  pl: {
    firstWeekDelayed: "Pierwsze filmy powstają dłużej niż zwykle. Wiemy o tym i już się tym zajmujemy; napiszemy, gdy będą gotowe. Nie muszą Państwo nic robić.",
    firstWeekProcessing: "Bank wciąż przetwarza płatność. Ta strona odświeży się sama, gdy płatność przejdzie.",
    firstWeekAction: "Bank prosi o jeszcze jeden krok (np. potwierdzenie w aplikacji bankowej). Prosimy go tam dokończyć; ta strona odświeży się sama. Jeśli to okno zostało zamknięte, prosimy napisać na {email}, zanim zapłacą Państwo ponownie.",
    firstWeekWeekend: "Płatność przyszła w weekend, więc te pierwsze filmy to Państwa tydzień od poniedziałku {monday}. Kolejne nowe filmy przyjdą w poniedziałek {next}.",
  },
};
