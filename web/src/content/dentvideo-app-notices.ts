import type { Locale } from "./dentvideo-locales";

/**
 * Two banners in the clinic app that say something went wrong where the
 * clinic would otherwise never find out:
 *
 *   email      our email to the account address bounced, was marked as spam,
 *              or is delayed (Resend webhook, lib/dentvid/email-issues.ts).
 *              "This address is right" clears it; the address itself is
 *              changed by writing to us (the app has no address field).
 *   recording  the clinic's newest recording could not be turned into clips
 *              (lib/dentvid/recording-status.ts): what to do next.
 *
 * Placeholders: {email} the account address, {contact} our address, {date}
 * the upload date. Plain and honest: no promise of a fix by a date, no
 * credit or discount. Every locale is written natively.
 */
export type AppNotices = {
  email: {
    bouncedTitle: string;
    bouncedBody: string;
    complainedTitle: string;
    complainedBody: string;
    delayedTitle: string;
    delayedBody: string;
    /** What to do, under every kind. {contact} */
    howTo: string;
    confirm: string;
    saving: string;
    saved: string;
    failed: string;
  };
  recording: {
    title: string;
    /** {date} */
    lead: string;
    tooLong: string;
    tooLarge: string;
    unreadable: string;
    other: string;
    upload: string;
    /** {contact} */
    help: string;
  };
};

const NOTICES: Record<Locale, AppNotices> = {
  en: {
    email: {
      bouncedTitle: "We couldn't deliver our email to you",
      bouncedBody: "Our last email to {email} came back undelivered, so you may be missing messages from us, such as when your videos are ready.",
      complainedTitle: "Our email to you was marked as spam",
      complainedBody: "An email we sent to {email} was marked as spam, so we can't send you messages there any more, such as when your videos are ready.",
      delayedTitle: "Our email to you is being delayed",
      delayedBody: "Your email provider hasn't accepted our last email to {email} yet. It may still arrive.",
      howTo: "If the address is right, tell us below. If it has changed or has a typo, write to {contact} and we'll update it.",
      confirm: "This address is right",
      saving: "Saving…",
      saved: "Thanks. We'll keep sending to this address.",
      failed: "That didn't work. Please try again, or write to {contact}.",
    },
    recording: {
      title: "We couldn't process your recording",
      lead: "The recording you uploaded on {date} didn't turn into clips.",
      tooLong: "It is longer than we can process. Please upload a shorter recording.",
      tooLarge: "The file is too large. Please upload a shorter or smaller recording.",
      unreadable: "We couldn't read the file. Please save it as an MP4 or MOV video and upload it again.",
      other: "Something went wrong on our side. You can upload it again, and we have been told about it.",
      upload: "Upload a recording",
      help: "Questions? Write to {contact}.",
    },
  },
  de: {
    email: {
      bouncedTitle: "Unsere E-Mail hat Sie nicht erreicht",
      bouncedBody: "Unsere letzte E-Mail an {email} kam unzustellbar zurück. Ihnen fehlen also womöglich Nachrichten von uns, etwa wenn Ihre Videos fertig sind.",
      complainedTitle: "Unsere E-Mail wurde als Spam markiert",
      complainedBody: "Eine E-Mail von uns an {email} wurde als Spam markiert. Wir können Ihnen dorthin daher keine Nachrichten mehr schicken, etwa wenn Ihre Videos fertig sind.",
      delayedTitle: "Unsere E-Mail an Sie verzögert sich",
      delayedBody: "Ihr E-Mail-Anbieter hat unsere letzte E-Mail an {email} noch nicht angenommen. Sie kann noch ankommen.",
      howTo: "Wenn die Adresse stimmt, sagen Sie es uns unten. Hat sie sich geändert oder enthält sie einen Tippfehler, schreiben Sie an {contact}, dann ändern wir sie.",
      confirm: "Die Adresse stimmt",
      saving: "Wird gespeichert…",
      saved: "Danke. Wir schreiben weiter an diese Adresse.",
      failed: "Das hat nicht geklappt. Bitte versuchen Sie es noch einmal oder schreiben Sie an {contact}.",
    },
    recording: {
      title: "Ihre Aufnahme konnte nicht verarbeitet werden",
      lead: "Aus der Aufnahme, die Sie am {date} hochgeladen haben, sind keine Clips entstanden.",
      tooLong: "Sie ist länger, als wir verarbeiten können. Bitte laden Sie eine kürzere Aufnahme hoch.",
      tooLarge: "Die Datei ist zu groß. Bitte laden Sie eine kürzere oder kleinere Aufnahme hoch.",
      unreadable: "Wir konnten die Datei nicht lesen. Bitte speichern Sie sie als MP4- oder MOV-Video und laden Sie sie erneut hoch.",
      other: "Bei uns ist etwas schiefgegangen. Sie können sie erneut hochladen; wir wurden bereits informiert.",
      upload: "Aufnahme hochladen",
      help: "Fragen? Schreiben Sie an {contact}.",
    },
  },
  es: {
    email: {
      bouncedTitle: "No hemos podido hacerte llegar nuestro correo",
      bouncedBody: "Nuestro último correo a {email} fue devuelto, así que puede que no te lleguen nuestros avisos, como cuando tus vídeos están listos.",
      complainedTitle: "Nuestro correo se marcó como spam",
      complainedBody: "Un correo que enviamos a {email} se marcó como spam, así que ya no podemos escribirte a esa dirección, por ejemplo para avisarte de que tus vídeos están listos.",
      delayedTitle: "Nuestro correo se está retrasando",
      delayedBody: "Tu proveedor de correo aún no ha aceptado nuestro último correo a {email}. Puede que todavía llegue.",
      howTo: "Si la dirección es correcta, dínoslo aquí abajo. Si ha cambiado o tiene un error, escribe a {contact} y la actualizamos.",
      confirm: "La dirección es correcta",
      saving: "Guardando…",
      saved: "Gracias. Seguiremos escribiéndote a esta dirección.",
      failed: "No ha funcionado. Inténtalo de nuevo o escribe a {contact}.",
    },
    recording: {
      title: "No hemos podido procesar tu grabación",
      lead: "La grabación que subiste el {date} no se ha convertido en clips.",
      tooLong: "Es más larga de lo que podemos procesar. Sube una grabación más corta.",
      tooLarge: "El archivo es demasiado grande. Sube una grabación más corta o más ligera.",
      unreadable: "No hemos podido leer el archivo. Guárdalo como vídeo MP4 o MOV y vuelve a subirlo.",
      other: "Algo ha fallado por nuestra parte. Puedes volver a subirla; ya nos ha llegado el aviso.",
      upload: "Subir una grabación",
      help: "¿Dudas? Escribe a {contact}.",
    },
  },
  tr: {
    email: {
      bouncedTitle: "E-postamız size ulaşmadı",
      bouncedBody: "{email} adresine gönderdiğimiz son e-posta geri döndü. Videolarınızın hazır olduğu gibi bildirimlerimizi kaçırıyor olabilirsiniz.",
      complainedTitle: "E-postamız spam olarak işaretlendi",
      complainedBody: "{email} adresine gönderdiğimiz bir e-posta spam olarak işaretlendi. Bu yüzden o adrese artık bildirim gönderemiyoruz, videolarınız hazır olduğunda da.",
      delayedTitle: "E-postamız gecikiyor",
      delayedBody: "E-posta sağlayıcınız {email} adresine gönderdiğimiz son e-postayı henüz kabul etmedi. Yine de ulaşabilir.",
      howTo: "Adres doğruysa aşağıdan bize bildirin. Adres değiştiyse ya da yazımında hata varsa {contact} adresine yazın, güncelleyelim.",
      confirm: "Bu adres doğru",
      saving: "Kaydediliyor…",
      saved: "Teşekkürler. Bu adrese yazmaya devam edeceğiz.",
      failed: "Olmadı. Lütfen tekrar deneyin ya da {contact} adresine yazın.",
    },
    recording: {
      title: "Kaydınızı işleyemedik",
      lead: "{date} tarihinde yüklediğiniz kayıttan klip çıkaramadık.",
      tooLong: "Kayıt, işleyebileceğimizden daha uzun. Lütfen daha kısa bir kayıt yükleyin.",
      tooLarge: "Dosya çok büyük. Lütfen daha kısa ya da daha küçük bir kayıt yükleyin.",
      unreadable: "Dosyayı açamadık. Lütfen MP4 ya da MOV video olarak kaydedip yeniden yükleyin.",
      other: "Bizim tarafımızda bir sorun çıktı. Kaydı yeniden yükleyebilirsiniz; durumdan haberimiz var.",
      upload: "Kayıt yükle",
      help: "Sorunuz mu var? {contact} adresine yazın.",
    },
  },
  fr: {
    email: {
      bouncedTitle: "Notre e-mail ne vous est pas parvenu",
      bouncedBody: "Notre dernier e-mail à {email} nous est revenu. Vous ne recevez donc peut-être pas nos messages, par exemple quand vos vidéos sont prêtes.",
      complainedTitle: "Notre e-mail a été signalé comme spam",
      complainedBody: "Un e-mail envoyé à {email} a été signalé comme spam : nous ne pouvons donc plus vous écrire à cette adresse, par exemple quand vos vidéos sont prêtes.",
      delayedTitle: "Notre e-mail est retardé",
      delayedBody: "Votre messagerie n’a pas encore accepté notre dernier e-mail à {email}. Il peut encore arriver.",
      howTo: "Si l’adresse est correcte, dites-le-nous ci-dessous. Si elle a changé ou contient une faute, écrivez à {contact} et nous la mettrons à jour.",
      confirm: "Cette adresse est correcte",
      saving: "Enregistrement…",
      saved: "Merci. Nous continuerons à vous écrire à cette adresse.",
      failed: "Cela n’a pas fonctionné. Réessayez ou écrivez à {contact}.",
    },
    recording: {
      title: "Nous n’avons pas pu traiter votre enregistrement",
      lead: "L’enregistrement envoyé le {date} n’a pas pu être transformé en clips.",
      tooLong: "Il est plus long que ce que nous pouvons traiter. Envoyez un enregistrement plus court.",
      tooLarge: "Le fichier est trop volumineux. Envoyez un enregistrement plus court ou plus léger.",
      unreadable: "Nous n’avons pas pu lire le fichier. Enregistrez-le en vidéo MP4 ou MOV et envoyez-le à nouveau.",
      other: "Un problème est survenu de notre côté. Vous pouvez l’envoyer à nouveau ; nous avons été prévenus.",
      upload: "Envoyer un enregistrement",
      help: "Une question ? Écrivez à {contact}.",
    },
  },
  ja: {
    email: {
      bouncedTitle: "メールをお届けできませんでした",
      bouncedBody: "{email} 宛ての最新のメールが届かずに戻ってきました。動画の準備ができたお知らせなどが届いていない可能性があります。",
      complainedTitle: "メールが迷惑メールとして報告されました",
      complainedBody: "{email} 宛てに送ったメールが迷惑メールとして報告されたため、このアドレスには動画の準備ができたお知らせなどをお送りできなくなりました。",
      delayedTitle: "メールの配信が遅れています",
      delayedBody: "{email} 宛ての最新のメールを、ご利用のメールサービスがまだ受け付けていません。この後届く可能性もあります。",
      howTo: "アドレスが正しい場合は、下のボタンでお知らせください。変更や入力ミスがある場合は {contact} までご連絡いただければ更新いたします。",
      confirm: "このアドレスで正しい",
      saving: "保存しています…",
      saved: "ありがとうございます。引き続きこのアドレスにお送りします。",
      failed: "うまくいきませんでした。もう一度お試しいただくか、{contact} までご連絡ください。",
    },
    recording: {
      title: "録画を処理できませんでした",
      lead: "{date} にアップロードされた録画からクリップを作成できませんでした。",
      tooLong: "処理できる長さを超えています。短い録画をアップロードしてください。",
      tooLarge: "ファイルが大きすぎます。短い、またはサイズの小さい録画をアップロードしてください。",
      unreadable: "ファイルを読み込めませんでした。MP4 または MOV 形式で保存し、もう一度アップロードしてください。",
      other: "こちらで問題が発生しました。もう一度アップロードしていただけます。担当者にも通知済みです。",
      upload: "録画をアップロード",
      help: "ご不明な点は {contact} までご連絡ください。",
    },
  },
  ar: {
    email: {
      bouncedTitle: "لم يصلكم بريدنا الإلكتروني",
      bouncedBody: "عادت رسالتنا الأخيرة إلى {email} دون أن تُسلَّم، لذا قد تفوتكم رسائلنا، مثل إشعار جاهزية الفيديوهات.",
      complainedTitle: "تم تصنيف رسالتنا كبريد مزعج",
      complainedBody: "تم تصنيف رسالة أرسلناها إلى {email} كبريد مزعج، لذا لم يعد بإمكاننا مراسلتكم على هذا العنوان، ومنها إشعار جاهزية الفيديوهات.",
      delayedTitle: "رسالتنا إليكم متأخرة",
      delayedBody: "لم يقبل مزوّد بريدكم رسالتنا الأخيرة إلى {email} بعد. قد تصل لاحقاً.",
      howTo: "إن كان العنوان صحيحاً فأخبرونا بالزر أدناه. وإن تغيّر أو كان فيه خطأ فراسلونا على {contact} وسنحدّثه.",
      confirm: "هذا العنوان صحيح",
      saving: "جارٍ الحفظ…",
      saved: "شكراً. سنواصل مراسلتكم على هذا العنوان.",
      failed: "لم تنجح العملية. يُرجى المحاولة مرة أخرى أو مراسلتنا على {contact}.",
    },
    recording: {
      title: "تعذّرت معالجة تسجيلكم",
      lead: "لم نتمكن من تحويل التسجيل الذي رفعتموه في {date} إلى مقاطع.",
      tooLong: "التسجيل أطول مما يمكننا معالجته. يُرجى رفع تسجيل أقصر.",
      tooLarge: "الملف كبير جداً. يُرجى رفع تسجيل أقصر أو أصغر حجماً.",
      unreadable: "تعذّرت قراءة الملف. يُرجى حفظه بصيغة MP4 أو MOV ثم رفعه مرة أخرى.",
      other: "حدث خطأ من جهتنا. يمكنكم رفعه مرة أخرى، وقد وصلنا إشعار بالمشكلة.",
      upload: "رفع تسجيل",
      help: "لديكم سؤال؟ راسلونا على {contact}.",
    },
  },
  pl: {
    email: {
      bouncedTitle: "Nasz e-mail do Państwa nie dotarł",
      bouncedBody: "Nasza ostatnia wiadomość na adres {email} wróciła jako niedostarczona, więc mogą Państwo nie dostawać od nas powiadomień, np. o gotowych filmach.",
      complainedTitle: "Nasz e-mail oznaczono jako spam",
      complainedBody: "Wiadomość wysłana na adres {email} została oznaczona jako spam, dlatego nie możemy już tam pisać, np. z informacją o gotowych filmach.",
      delayedTitle: "Nasz e-mail do Państwa się opóźnia",
      delayedBody: "Państwa dostawca poczty nie przyjął jeszcze naszej ostatniej wiadomości na adres {email}. Może jeszcze dotrzeć.",
      howTo: "Jeśli adres jest poprawny, prosimy dać nam znać poniżej. Jeśli się zmienił lub zawiera literówkę, prosimy napisać na {contact}, a go zaktualizujemy.",
      confirm: "Ten adres jest poprawny",
      saving: "Zapisywanie…",
      saved: "Dziękujemy. Nadal będziemy pisać na ten adres.",
      failed: "Nie udało się. Prosimy spróbować ponownie lub napisać na {contact}.",
    },
    recording: {
      title: "Nie udało się przetworzyć nagrania",
      lead: "Z nagrania przesłanego {date} nie powstały klipy.",
      tooLong: "Jest dłuższe, niż możemy przetworzyć. Prosimy przesłać krótsze nagranie.",
      tooLarge: "Plik jest za duży. Prosimy przesłać krótsze lub mniejsze nagranie.",
      unreadable: "Nie udało się odczytać pliku. Prosimy zapisać go jako wideo MP4 lub MOV i przesłać ponownie.",
      other: "Coś poszło nie tak po naszej stronie. Można przesłać nagranie ponownie; wiemy już o problemie.",
      upload: "Prześlij nagranie",
      help: "Pytania? Prosimy pisać na {contact}.",
    },
  },
};

export function appNoticesText(locale: Locale): AppNotices {
  return NOTICES[locale] ?? NOTICES.en;
}

export const APP_NOTICE_LOCALES = Object.keys(NOTICES) as Locale[];
