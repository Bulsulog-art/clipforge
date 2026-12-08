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
  /**
   * Shown once the plan is active: three small things to do in the hour the videos take
   * (first-customer audit, 2026-12-05: the keenest hour had nothing to do). The first two are in Settings.
   */
  whileYouWait: { title: string; items: [string, string, string]; settings: string };
};

export const FIRST_WEEK_TEXT: Record<Locale, FirstWeekText> = {
  en: {
    firstWeekDelayed: "Your first videos are taking longer than usual. We've been alerted and are on it, and we'll email you as soon as they're ready. You don't need to do anything.",
    firstWeekProcessing: "Your bank is still processing the payment. This page updates by itself as soon as it goes through.",
    firstWeekAction: "Your bank asked for one more step (for example a confirmation in your banking app). Finish it there; this page updates by itself. If you closed that window, write to {email} before paying again.",
    firstWeekWeekend: "You paid over the weekend, so these first videos are your week of Monday {monday}. The next new ones arrive on Monday {next}.",
    whileYouWait: { title: "While you wait", items: ["Add your Instagram or TikTok handle: it appears from next week's videos on.", "Write your own closing line for the captions, if you want one: it is used from next week's videos on.", "Open this page on your phone: the videos are saved to the phone and posted from the Instagram or TikTok app on it."], settings: "Open Settings" },
  },
  de: {
    firstWeekDelayed: "Ihre ersten Videos brauchen länger als üblich. Wir sind informiert und kümmern uns darum. Sie bekommen eine E-Mail, sobald sie fertig sind; Sie müssen nichts tun.",
    firstWeekProcessing: "Ihre Bank bearbeitet die Zahlung noch. Diese Seite aktualisiert sich selbst, sobald sie durch ist.",
    firstWeekAction: "Ihre Bank verlangt noch einen Schritt (zum Beispiel eine Bestätigung in Ihrer Banking-App). Schließen Sie ihn dort ab; diese Seite aktualisiert sich selbst. Haben Sie das Fenster geschlossen, schreiben Sie an {email}, bevor Sie erneut zahlen.",
    firstWeekWeekend: "Sie haben am Wochenende bezahlt: Diese ersten Videos sind Ihre Woche ab Montag, {monday}. Die nächsten neuen kommen am Montag, {next}.",
    whileYouWait: { title: "Während Sie warten", items: ["Tragen Sie Ihren Instagram- oder TikTok-Namen ein: Er erscheint ab den Videos der nächsten Woche.", "Schreiben Sie Ihren eigenen Schlusssatz für die Beitragstexte, wenn Sie einen möchten: Er gilt ab den Videos der nächsten Woche.", "Öffnen Sie diese Seite auf Ihrem Handy: Die Videos werden auf dem Handy gesichert und von dort in der Instagram- oder TikTok-App gepostet."], settings: "Einstellungen öffnen" },
  },
  es: {
    firstWeekDelayed: "Tus primeros vídeos están tardando más de lo habitual. Ya estamos avisados y trabajando en ello; te escribiremos en cuanto estén listos. No tienes que hacer nada.",
    firstWeekProcessing: "Tu banco todavía está procesando el pago. Esta página se actualiza sola en cuanto se complete.",
    firstWeekAction: "Tu banco pide un paso más (por ejemplo, una confirmación en la app del banco). Complétalo allí; esta página se actualiza sola. Si cerraste esa ventana, escribe a {email} antes de volver a pagar.",
    firstWeekWeekend: "Pagaste durante el fin de semana, así que estos primeros vídeos son tu semana del lunes {monday}. Los siguientes llegan el lunes {next}.",
    whileYouWait: { title: "Mientras esperas", items: ["Añade tu usuario de Instagram o TikTok: aparecerá a partir de los vídeos de la próxima semana.", "Escribe tu propia frase de cierre para los textos, si quieres una: se usará a partir de los vídeos de la próxima semana.", "Abre esta página en tu móvil: los vídeos se guardan en el móvil y se publican desde la app de Instagram o TikTok que tienes en él."], settings: "Abrir Ajustes" },
  },
  tr: {
    firstWeekDelayed: "İlk videolarınız her zamankinden uzun sürüyor. Durumdan haberimiz var ve ilgileniyoruz; hazır olur olmaz size e-posta göndereceğiz. Sizin bir şey yapmanız gerekmiyor.",
    firstWeekProcessing: "Bankanız ödemeyi hâlâ işliyor. Ödeme tamamlanınca bu sayfa kendiliğinden güncellenir.",
    firstWeekAction: "Bankanız bir adım daha istedi (örneğin banka uygulamanızda bir onay). Bu adımı orada tamamlayın; bu sayfa kendiliğinden güncellenir. O pencereyi kapattıysanız tekrar ödeme yapmadan önce {email} adresine yazın.",
    firstWeekWeekend: "Ödemeyi hafta sonu yaptığınız için bu ilk videolar {monday} pazartesi haftanızın videoları. Sonraki yeni videolar {next} pazartesi gelir.",
    whileYouWait: { title: "Beklerken", items: ["Instagram ya da TikTok kullanıcı adınızı ekleyin; gelecek haftanın videolarından itibaren yer alır.", "İsterseniz paylaşım açıklamalarının sonuna eklenecek kendi kapanış cümlenizi yazın; gelecek haftanın videolarından itibaren kullanılır.", "Bu sayfayı telefonunuzda açın: videolar telefona kaydedilir ve oradaki Instagram ya da TikTok uygulamasından paylaşılır."], settings: "Ayarlar'ı açın" },
  },
  fr: {
    firstWeekDelayed: "Vos premières vidéos prennent plus de temps que d'habitude. Nous sommes prévenus et nous nous en occupons ; nous vous écrivons dès qu'elles sont prêtes. Vous n'avez rien à faire.",
    firstWeekProcessing: "Votre banque traite encore le paiement. Cette page se met à jour d'elle-même dès qu'il est passé.",
    firstWeekAction: "Votre banque demande une étape de plus (par exemple une confirmation dans votre application bancaire). Terminez-la là-bas ; cette page se met à jour d'elle-même. Si vous avez fermé cette fenêtre, écrivez à {email} avant de payer à nouveau.",
    firstWeekWeekend: "Vous avez payé pendant le week-end : ces premières vidéos sont votre semaine du lundi {monday}. Les suivantes arrivent le lundi {next}.",
    whileYouWait: { title: "En attendant", items: ["Ajoutez votre compte Instagram ou TikTok : il apparaîtra à partir des vidéos de la semaine prochaine.", "Rédigez votre propre phrase de fin pour les textes, si vous en souhaitez une : elle sera utilisée à partir des vidéos de la semaine prochaine.", "Ouvrez cette page sur votre téléphone : les vidéos s'enregistrent sur le téléphone et se publient depuis l'application Instagram ou TikTok qui s'y trouve."], settings: "Ouvrir les Réglages" },
  },
  ja: {
    firstWeekDelayed: "最初の動画の制作に通常より時間がかかっています。こちらで把握して対応中です。完成次第メールでお知らせしますので、お手続きは不要です。",
    firstWeekProcessing: "銀行でお支払いを処理中です。完了すると、このページは自動で更新されます。",
    firstWeekAction: "銀行から追加の手続き（銀行アプリでの承認など）を求められています。そちらで完了してください。このページは自動で更新されます。その画面を閉じてしまった場合は、もう一度お支払いになる前に {email} までご連絡ください。",
    firstWeekWeekend: "週末にお支払いいただいたため、この最初の動画は{monday}（月）の週の分です。次の新しい動画は{next}（月）に届きます。",
    whileYouWait: { title: "お待ちの間に", items: ["InstagramまたはTikTokのアカウント名を追加してください。来週の動画から反映されます。", "ご希望であれば、投稿文の最後に添える締めの一文をご用意ください。来週の動画から使われます。", "このページをスマートフォンで開いておいてください。動画はスマートフォンに保存し、そこからInstagramやTikTokのアプリで投稿します。"], settings: "設定を開く" },
  },
  ar: {
    firstWeekDelayed: "تستغرق فيديوهاتكم الأولى وقتاً أطول من المعتاد. نحن على علم ونعمل على ذلك، وسنراسلكم فور جاهزيتها. لا تحتاجون إلى فعل أي شيء.",
    firstWeekProcessing: "ما زال المصرف يعالج الدفعة. ستتحدّث هذه الصفحة تلقائياً فور اكتمالها.",
    firstWeekAction: "طلب المصرف خطوة إضافية (مثل تأكيد في تطبيق المصرف). أكملوها هناك، وستتحدّث هذه الصفحة تلقائياً. إن أغلقتم تلك النافذة فراسلونا على {email} قبل الدفع مرة أخرى.",
    firstWeekWeekend: "دفعتم في عطلة نهاية الأسبوع، لذا فهذه الفيديوهات الأولى هي أسبوعكم الذي يبدأ يوم الاثنين {monday}. وتصل الفيديوهات الجديدة التالية يوم الاثنين {next}.",
    whileYouWait: { title: "في أثناء الانتظار", items: ["أضيفوا اسم حسابكم على إنستغرام أو تيك توك، ليظهر ابتداءً من فيديوهات الأسبوع القادم.", "اكتبوا جملتكم الختامية للنصوص المرافقة، إن رغبتم؛ تُستخدم ابتداءً من فيديوهات الأسبوع القادم.", "افتحوا هذه الصفحة على هاتفكم: تُحفظ الفيديوهات على الهاتف وتُنشر من تطبيق إنستغرام أو تيك توك الموجود عليه."], settings: "فتح الإعدادات" },
  },
  pl: {
    firstWeekDelayed: "Pierwsze filmy powstają dłużej niż zwykle. Wiemy o tym i już się tym zajmujemy; napiszemy, gdy będą gotowe. Nie muszą Państwo nic robić.",
    firstWeekProcessing: "Bank wciąż przetwarza płatność. Ta strona odświeży się sama, gdy płatność przejdzie.",
    firstWeekAction: "Bank prosi o jeszcze jeden krok (np. potwierdzenie w aplikacji bankowej). Prosimy go tam dokończyć; ta strona odświeży się sama. Jeśli to okno zostało zamknięte, prosimy napisać na {email}, zanim zapłacą Państwo ponownie.",
    firstWeekWeekend: "Płatność przyszła w weekend, więc te pierwsze filmy to Państwa tydzień od poniedziałku {monday}. Kolejne nowe filmy przyjdą w poniedziałek {next}.",
    whileYouWait: { title: "W czasie oczekiwania", items: ["Warto dodać nazwę konta na Instagramie lub TikToku: pojawi się w filmach od przyszłego tygodnia.", "Można napisać własne zdanie końcowe do opisów, jeśli chcą je Państwo mieć: będzie używane od filmów z przyszłego tygodnia.", "Prosimy otworzyć tę stronę na telefonie: filmy zapisują się w telefonie i publikuje się je z aplikacji Instagram lub TikTok, która jest na nim zainstalowana."], settings: "Otwórz Ustawienia" },
  },
};
