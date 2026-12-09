import type { Locale } from "./dentvideo-locales";

/**
 * A second use for the clinic's approved videos, beyond social (owner direction 2026-12-09):
 *
 *   tv     "Waiting-room screen": one link per clinic to a page that plays its
 *          approved videos one after another, for a TV or tablet in the practice
 *   video  "Link for a patient": one link per approved video, to send to a
 *          patient after a visit (aftercare)
 *
 * Both pages are read-only, need no sign-in and show only the clinic's logo,
 * name and approved videos. They collect nothing about who watches: no
 * cookies, no analytics, no forms (lib/dentvid/share-links.ts). The copy says
 * so, and says what a link is: anyone who has it can watch, and turning it off
 * stops it at once. No outcome claims; the patient page says the video is
 * general information.
 *
 * `{clinic}` is filled by the caller.
 */
export type SharePagesText = {
  tv: {
    title: string;
    body: string;
    privacy: string;
    create: string;
    open: string;
    revoke: string;
    revokeNote: string;
  };
  video: {
    button: string;
    body: string;
    create: string;
    revoke: string;
  };
  copy: string;
  copied: string;
  failed: string;
  unavailable: string;
  /** The public pages themselves (shown to people in the waiting room, or to a patient). */
  page: {
    tvTitle: string;
    sound: string;
    empty: string;
    gone: string;
    busy: string;
    /** Under the one video a patient opens. */
    info: string;
    play: string;
  };
};

export const SHARE_PAGES_TEXT: Record<Locale, SharePagesText> = {
  en: {
    tv: {
      title: "Waiting-room screen",
      body: "A page that plays your approved videos one after another, full screen. Open the link in the browser of a TV or tablet in your practice.",
      privacy: "The page shows only your logo, your practice's name and your approved videos. Anyone who has the link can watch, so use it only on your own screens. It collects nothing about who watches.",
      create: "Create the link",
      open: "Open the page",
      revoke: "Turn the link off",
      revokeNote: "The link stops working at once. You can create a new one at any time.",
    },
    video: {
      button: "Link for a patient",
      body: "A page with only this video, to send to a patient after a visit. No sign-in and no forms: nothing is collected about who opens it. Anyone who has the link can watch.",
      create: "Create the link",
      revoke: "Turn the link off",
    },
    copy: "Copy link",
    copied: "Copied",
    failed: "That did not work. Please try again.",
    unavailable: "This is not available yet.",
    page: {
      tvTitle: "Videos from {clinic}",
      sound: "Tap for sound",
      empty: "There are no videos to show yet.",
      gone: "This link is no longer active.",
      busy: "Too many requests. Please try again in a few minutes.",
      info: "General information from {clinic}. It does not replace the advice your dentist gave you.",
      play: "Play",
    },
  },
  de: {
    tv: {
      title: "Wartezimmer-Bildschirm",
      body: "Eine Seite, die Ihre freigegebenen Videos nacheinander im Vollbild abspielt. Öffnen Sie den Link im Browser eines Fernsehers oder Tablets in Ihrer Praxis.",
      privacy: "Die Seite zeigt nur Ihr Logo, den Namen Ihrer Praxis und Ihre freigegebenen Videos. Jeder, der den Link hat, kann zusehen; verwenden Sie ihn daher nur auf Ihren eigenen Bildschirmen. Über die Zuschauer wird nichts erfasst.",
      create: "Link erstellen",
      open: "Seite öffnen",
      revoke: "Link abschalten",
      revokeNote: "Der Link funktioniert sofort nicht mehr. Sie können jederzeit einen neuen erstellen.",
    },
    video: {
      button: "Link für Patienten",
      body: "Eine Seite nur mit diesem Video, zum Versenden an Patienten nach dem Besuch. Ohne Anmeldung und ohne Formulare: Es wird nichts darüber erfasst, wer sie öffnet. Jeder, der den Link hat, kann das Video ansehen.",
      create: "Link erstellen",
      revoke: "Link abschalten",
    },
    copy: "Link kopieren",
    copied: "Kopiert",
    failed: "Das hat nicht funktioniert. Bitte versuchen Sie es erneut.",
    unavailable: "Das ist noch nicht verfügbar.",
    page: {
      tvTitle: "Videos von {clinic}",
      sound: "Für Ton antippen",
      empty: "Es gibt noch keine Videos zu zeigen.",
      gone: "Dieser Link ist nicht mehr aktiv.",
      busy: "Zu viele Anfragen. Bitte versuchen Sie es in einigen Minuten erneut.",
      info: "Allgemeine Informationen von {clinic}. Sie ersetzen nicht den Rat Ihrer Zahnärztin oder Ihres Zahnarztes.",
      play: "Abspielen",
    },
  },
  es: {
    tv: {
      title: "Pantalla de la sala de espera",
      body: "Una página que reproduce tus vídeos aprobados uno tras otro, a pantalla completa. Abre el enlace en el navegador de un televisor o una tableta de tu clínica.",
      privacy: "La página muestra solo tu logotipo, el nombre de tu clínica y tus vídeos aprobados. Cualquiera que tenga el enlace puede verlos, así que úsalo solo en tus propias pantallas. No recoge nada sobre quién los ve.",
      create: "Crear el enlace",
      open: "Abrir la página",
      revoke: "Desactivar el enlace",
      revokeNote: "El enlace deja de funcionar al instante. Puedes crear uno nuevo cuando quieras.",
    },
    video: {
      button: "Enlace para un paciente",
      body: "Una página solo con este vídeo, para enviársela a un paciente después de la visita. Sin registro ni formularios: no se recoge nada sobre quién la abre. Cualquiera que tenga el enlace puede verlo.",
      create: "Crear el enlace",
      revoke: "Desactivar el enlace",
    },
    copy: "Copiar enlace",
    copied: "Copiado",
    failed: "No ha funcionado. Inténtalo de nuevo.",
    unavailable: "Esto aún no está disponible.",
    page: {
      tvTitle: "Vídeos de {clinic}",
      sound: "Toca para oír el sonido",
      empty: "Todavía no hay vídeos que mostrar.",
      gone: "Este enlace ya no está activo.",
      busy: "Demasiadas solicitudes. Vuelve a intentarlo en unos minutos.",
      info: "Información general de {clinic}. No sustituye las indicaciones que te dio tu dentista.",
      play: "Reproducir",
    },
  },
  tr: {
    tv: {
      title: "Bekleme salonu ekranı",
      body: "Onayladığınız videoları tam ekranda art arda oynatan bir sayfa. Bağlantıyı kliniğinizdeki bir televizyonun ya da tabletin tarayıcısında açın.",
      privacy: "Sayfada yalnızca logonuz, kliniğinizin adı ve onayladığınız videolar görünür. Bağlantıya sahip olan herkes izleyebilir; bu yüzden yalnızca kendi ekranlarınızda kullanın. İzleyenler hakkında hiçbir şey toplanmaz.",
      create: "Bağlantıyı oluştur",
      open: "Sayfayı aç",
      revoke: "Bağlantıyı kapat",
      revokeNote: "Bağlantı hemen çalışmaz olur. İstediğiniz zaman yenisini oluşturabilirsiniz.",
    },
    video: {
      button: "Hasta için bağlantı",
      body: "Yalnızca bu videonun bulunduğu, ziyaretten sonra hastaya gönderebileceğiniz bir sayfa. Giriş ya da form yok: açan kişi hakkında hiçbir şey toplanmaz. Bağlantıya sahip olan herkes izleyebilir.",
      create: "Bağlantıyı oluştur",
      revoke: "Bağlantıyı kapat",
    },
    copy: "Bağlantıyı kopyala",
    copied: "Kopyalandı",
    failed: "Bu olmadı. Lütfen tekrar deneyin.",
    unavailable: "Bu henüz kullanılamıyor.",
    page: {
      tvTitle: "{clinic} videoları",
      sound: "Ses için dokunun",
      empty: "Henüz gösterilecek video yok.",
      gone: "Bu bağlantı artık etkin değil.",
      busy: "Çok fazla istek. Lütfen birkaç dakika sonra tekrar deneyin.",
      info: "{clinic} tarafından paylaşılan genel bilgidir. Diş hekiminizin size verdiği önerilerin yerini tutmaz.",
      play: "Oynat",
    },
  },
  fr: {
    tv: {
      title: "Écran de salle d'attente",
      body: "Une page qui lit vos vidéos validées l'une après l'autre, en plein écran. Ouvrez le lien dans le navigateur d'un téléviseur ou d'une tablette de votre cabinet.",
      privacy: "La page n'affiche que votre logo, le nom de votre cabinet et vos vidéos validées. Toute personne qui a le lien peut les regarder : utilisez-le uniquement sur vos propres écrans. Rien n'est collecté sur les personnes qui regardent.",
      create: "Créer le lien",
      open: "Ouvrir la page",
      revoke: "Désactiver le lien",
      revokeNote: "Le lien cesse de fonctionner immédiatement. Vous pouvez en créer un nouveau à tout moment.",
    },
    video: {
      button: "Lien pour un patient",
      body: "Une page avec cette seule vidéo, à envoyer à un patient après sa visite. Sans connexion ni formulaire : rien n'est collecté sur la personne qui l'ouvre. Toute personne qui a le lien peut la regarder.",
      create: "Créer le lien",
      revoke: "Désactiver le lien",
    },
    copy: "Copier le lien",
    copied: "Copié",
    failed: "Cela n'a pas fonctionné. Merci de réessayer.",
    unavailable: "Ce n'est pas encore disponible.",
    page: {
      tvTitle: "Vidéos de {clinic}",
      sound: "Touchez pour activer le son",
      empty: "Il n'y a pas encore de vidéo à afficher.",
      gone: "Ce lien n'est plus actif.",
      busy: "Trop de demandes. Merci de réessayer dans quelques minutes.",
      info: "Information générale de {clinic}. Elle ne remplace pas les conseils de votre dentiste.",
      play: "Lire",
    },
  },
  ja: {
    tv: {
      title: "待合室の画面",
      body: "承認済みの動画を全画面で順番に再生するページです。院内のテレビやタブレットのブラウザでリンクを開いてください。",
      privacy: "ページに表示されるのは、ロゴ、医院名、承認済みの動画だけです。リンクを知っている人は誰でも視聴できるため、院内の画面でのみお使いください。視聴者に関する情報は一切収集しません。",
      create: "リンクを作成",
      open: "ページを開く",
      revoke: "リンクを無効にする",
      revokeNote: "リンクはすぐに使えなくなります。新しいリンクはいつでも作成できます。",
    },
    video: {
      button: "患者さん用リンク",
      body: "この動画だけを表示するページです。来院後に患者さんへ送れます。ログインも入力フォームもなく、開いた方に関する情報は収集しません。リンクを知っている人は誰でも視聴できます。",
      create: "リンクを作成",
      revoke: "リンクを無効にする",
    },
    copy: "リンクをコピー",
    copied: "コピーしました",
    failed: "うまくいきませんでした。もう一度お試しください。",
    unavailable: "この機能はまだご利用いただけません。",
    page: {
      tvTitle: "{clinic}の動画",
      sound: "タップで音声を再生",
      empty: "表示できる動画はまだありません。",
      gone: "このリンクは現在無効です。",
      busy: "リクエストが多すぎます。数分後にもう一度お試しください。",
      info: "{clinic}からの一般的な情報です。担当の歯科医師からの説明に代わるものではありません。",
      play: "再生",
    },
  },
  ar: {
    tv: {
      title: "شاشة غرفة الانتظار",
      body: "صفحة تعرض فيديوهاتكم المعتمدة واحداً تلو الآخر بملء الشاشة. افتحوا الرابط في متصفح تلفاز أو جهاز لوحي في عيادتكم.",
      privacy: "تعرض الصفحة شعاركم واسم عيادتكم وفيديوهاتكم المعتمدة فقط. كل من لديه الرابط يستطيع المشاهدة، لذا استخدموه على شاشاتكم فقط. لا تُجمع أي معلومات عمّن يشاهد.",
      create: "إنشاء الرابط",
      open: "فتح الصفحة",
      revoke: "إيقاف الرابط",
      revokeNote: "يتوقف الرابط عن العمل فوراً. يمكنكم إنشاء رابط جديد في أي وقت.",
    },
    video: {
      button: "رابط للمريض",
      body: "صفحة فيها هذا الفيديو فقط، لإرسالها إلى المريض بعد الزيارة. بلا تسجيل دخول وبلا نماذج: لا تُجمع أي معلومات عمّن يفتحها. كل من لديه الرابط يستطيع المشاهدة.",
      create: "إنشاء الرابط",
      revoke: "إيقاف الرابط",
    },
    copy: "نسخ الرابط",
    copied: "تم النسخ",
    failed: "لم ينجح ذلك. يُرجى المحاولة مرة أخرى.",
    unavailable: "هذه الميزة غير متاحة بعد.",
    page: {
      tvTitle: "فيديوهات {clinic}",
      sound: "اضغطوا لتشغيل الصوت",
      empty: "لا توجد فيديوهات للعرض بعد.",
      gone: "هذا الرابط لم يعد فعّالاً.",
      busy: "طلبات كثيرة. يُرجى المحاولة بعد بضع دقائق.",
      info: "معلومات عامة من {clinic}. لا تغني عن إرشادات طبيب أسنانكم.",
      play: "تشغيل",
    },
  },
  pl: {
    tv: {
      title: "Ekran w poczekalni",
      body: "Strona, która odtwarza zatwierdzone filmy jeden po drugim na pełnym ekranie. Link należy otworzyć w przeglądarce telewizora lub tabletu w gabinecie.",
      privacy: "Strona pokazuje tylko logo, nazwę gabinetu i zatwierdzone filmy. Każdy, kto ma link, może je oglądać, dlatego prosimy używać go tylko na własnych ekranach. Nie zbieramy żadnych informacji o oglądających.",
      create: "Utwórz link",
      open: "Otwórz stronę",
      revoke: "Wyłącz link",
      revokeNote: "Link od razu przestaje działać. Nowy można utworzyć w każdej chwili.",
    },
    video: {
      button: "Link dla pacjenta",
      body: "Strona tylko z tym filmem, do wysłania pacjentowi po wizycie. Bez logowania i bez formularzy: nie zbieramy żadnych informacji o osobie, która ją otwiera. Każdy, kto ma link, może obejrzeć film.",
      create: "Utwórz link",
      revoke: "Wyłącz link",
    },
    copy: "Kopiuj link",
    copied: "Skopiowano",
    failed: "Nie udało się. Prosimy spróbować ponownie.",
    unavailable: "To nie jest jeszcze dostępne.",
    page: {
      tvTitle: "Filmy: {clinic}",
      sound: "Dotknij, aby włączyć dźwięk",
      empty: "Nie ma jeszcze filmów do pokazania.",
      gone: "Ten link nie jest już aktywny.",
      busy: "Zbyt wiele żądań. Prosimy spróbować ponownie za kilka minut.",
      info: "Ogólne informacje od: {clinic}. Nie zastępują zaleceń lekarza dentysty.",
      play: "Odtwórz",
    },
  },
};

const isLocale = (l: string | null | undefined): l is Locale => !!l && l in SHARE_PAGES_TEXT;

export function sharePagesText(locale: string | null | undefined): SharePagesText {
  return SHARE_PAGES_TEXT[isLocale(locale) ? locale : "en"];
}

/** The cards' words without the public pages' own (those never reach the browser bundle or the app's payload). */
export function shareLinkText(locale: string | null | undefined): Omit<SharePagesText, "page"> {
  const { page: _page, ...rest } = sharePagesText(locale);
  return rest;
}
