import type { Locale } from "./dentvideo-locales";

/**
 * Words for the second recipient of the Monday email (lib/dentvid/extra-recipient.ts):
 * the Settings card, the confirmation email to the new address, the note and
 * the stop link in every copy it gets, and the pages its links open.
 *
 * The card says plainly what the owner is handing over: the Monday email
 * carries links that approve and post the week's videos without a sign-in.
 * The emails to the second person say who added them and why, that nothing
 * comes without their confirmation, and how to stop. No promise, no pressure.
 * `{clinic}`, `{email}` and `{days}` are filled in by fillText().
 */
export type RecipientText = {
  card: {
    title: string;
    lead: string;
    label: string;
    save: string;
    saving: string;
    remove: string;
    /** Status lines under the field. */
    pending: string;
    confirmed: string;
    /** After a save. */
    sent: string;
    removed: string;
    errors: { invalid: string; same: string; notSent: string; failed: string; unavailable: string };
  };
  /** The one email a new address gets before it confirmed. */
  confirm: {
    subject: string;
    preheader: string;
    title: string;
    who: string;
    what: string;
    button: string;
    ifNot: string;
    stopAsk: string;
    stopLabel: string;
    footer: string;
  };
  /** Under every Monday email the second recipient gets. */
  copy: { footer: string; stopAsk: string; stopLabel: string };
  page: {
    confirmAskTitle: string;
    confirmAskBody: string;
    confirmButton: string;
    confirmedTitle: string;
    confirmedBody: string;
    stopAskTitle: string;
    stopAskBody: string;
    stopButton: string;
    stoppedTitle: string;
    stoppedBody: string;
    invalidTitle: string;
    invalidBody: string;
    expiredTitle: string;
    expiredBody: string;
    errorTitle: string;
    errorBody: string;
    back: string;
  };
};

const en: RecipientText = {
  card: {
    title: "A second person for the Monday email",
    lead: "For example the team member who posts your videos. They get the same Monday email as you, with the same links, and whoever has those links can approve and post that week's videos without signing in. Add only someone you trust with that. We send the address one email asking for confirmation. Nothing else is sent until they confirm, and they can stop the emails at any time.",
    label: "Their email address",
    save: "Send confirmation email",
    saving: "Sending…",
    remove: "Remove this address",
    pending: "Waiting for {email} to confirm. We sent an email with a link.",
    confirmed: "{email} confirmed and gets the Monday email.",
    sent: "We emailed {email}. The Monday email goes there once they confirm.",
    removed: "Removed. This address gets no more Monday emails.",
    errors: {
      invalid: "Please enter a valid email address.",
      same: "This is your own address. You already get the Monday email.",
      notSent: "We could not send the confirmation email. Please try again.",
      failed: "Not saved. Please try again.",
      unavailable: "This is not available yet. Please try again later.",
    },
  },
  confirm: {
    subject: "{clinic} would like to send you its weekly DentVideo email",
    preheader: "Confirm only if you work with {clinic}. Nothing is sent otherwise.",
    title: "Get {clinic}'s weekly email?",
    who: "{clinic} uses DentVideo to make short patient-education videos. Someone at the clinic entered this address so that you also get the weekly email saying the new videos are ready.",
    what: "That email has links that approve and post the clinic's videos, so please confirm only if you work with {clinic}.",
    button: "Yes, send me the weekly email",
    ifNot: "If you do not confirm, you will not get the weekly email. This link works for {days} days.",
    stopAsk: "Not meant for you?",
    stopLabel: "Remove my address",
    footer: "You got this one email because {clinic} entered your address in DentVideo.",
  },
  copy: {
    footer: "You get this email because {clinic} added your address as a second recipient and you confirmed it.",
    stopAsk: "No longer want it?",
    stopLabel: "Stop these emails",
  },
  page: {
    confirmAskTitle: "Get {clinic}'s weekly email?",
    confirmAskBody: "Each Monday you would get the email that says {clinic}'s new videos are ready. It has links that approve and post them, so confirm only if you work with the clinic.",
    confirmButton: "Yes, send it to me",
    confirmedTitle: "Confirmed",
    confirmedBody: "You will get {clinic}'s weekly DentVideo email from the next delivery on. Every one has a link to stop them.",
    stopAskTitle: "Stop these emails?",
    stopAskBody: "You will no longer get {clinic}'s weekly DentVideo email, and we delete your address.",
    stopButton: "Stop the emails",
    stoppedTitle: "Done",
    stoppedBody: "Your address was removed. You will not get the weekly email any more.",
    invalidTitle: "This link no longer works",
    invalidBody: "The address may already have been removed or changed. If you still get emails you do not want, write to {email}.",
    expiredTitle: "This link has expired",
    expiredBody: "Confirmation links work for {days} days. If you still want the weekly email, ask {clinic} to enter your address again.",
    errorTitle: "Something went wrong",
    errorBody: "Please try again in a few minutes, or write to {email}.",
    back: "DentVideo home",
  },
};

const de: RecipientText = {
  card: {
    title: "Eine zweite Person für die Montags-E-Mail",
    lead: "Zum Beispiel das Teammitglied, das Ihre Videos postet. Diese Person erhält dieselbe Montags-E-Mail wie Sie, mit denselben Links, und wer diese Links hat, kann die Videos der Woche ohne Anmeldung freigeben und posten. Tragen Sie nur jemanden ein, dem Sie das anvertrauen. Wir senden an die Adresse eine E-Mail mit der Bitte um Bestätigung. Bis zur Bestätigung wird nichts weiter gesendet, und die Person kann die E-Mails jederzeit abbestellen.",
    label: "E-Mail-Adresse der Person",
    save: "Bestätigungs-E-Mail senden",
    saving: "Wird gesendet…",
    remove: "Diese Adresse entfernen",
    pending: "Wir warten auf die Bestätigung von {email}. Wir haben eine E-Mail mit einem Link gesendet.",
    confirmed: "{email} hat bestätigt und erhält die Montags-E-Mail.",
    sent: "Wir haben {email} eine E-Mail gesendet. Nach der Bestätigung geht die Montags-E-Mail auch dorthin.",
    removed: "Entfernt. Diese Adresse erhält keine Montags-E-Mails mehr.",
    errors: {
      invalid: "Bitte geben Sie eine gültige E-Mail-Adresse ein.",
      same: "Das ist Ihre eigene Adresse. Sie erhalten die Montags-E-Mail bereits.",
      notSent: "Wir konnten die Bestätigungs-E-Mail nicht senden. Bitte versuchen Sie es noch einmal.",
      failed: "Nicht gespeichert. Bitte versuchen Sie es noch einmal.",
      unavailable: "Das ist noch nicht verfügbar. Bitte versuchen Sie es später noch einmal.",
    },
  },
  confirm: {
    subject: "{clinic} möchte Ihnen die wöchentliche DentVideo-E-Mail senden",
    preheader: "Bitte nur bestätigen, wenn Sie mit {clinic} zusammenarbeiten. Sonst wird nichts gesendet.",
    title: "Die wöchentliche E-Mail von {clinic} erhalten?",
    who: "{clinic} erstellt mit DentVideo kurze Aufklärungsvideos für Patienten. Jemand aus der Praxis hat diese Adresse eingetragen, damit auch Sie die wöchentliche E-Mail erhalten, die sagt, dass die neuen Videos fertig sind.",
    what: "Diese E-Mail enthält Links, mit denen die Videos der Praxis freigegeben und gepostet werden. Bitte bestätigen Sie deshalb nur, wenn Sie mit {clinic} zusammenarbeiten.",
    button: "Ja, die wöchentliche E-Mail senden",
    ifNot: "Wenn Sie nicht bestätigen, erhalten Sie die wöchentliche E-Mail nicht. Dieser Link gilt {days} Tage.",
    stopAsk: "Nicht für Sie bestimmt?",
    stopLabel: "Meine Adresse entfernen",
    footer: "Sie haben diese eine E-Mail erhalten, weil {clinic} Ihre Adresse bei DentVideo eingetragen hat.",
  },
  copy: {
    footer: "Sie erhalten diese E-Mail, weil {clinic} Ihre Adresse als zweiten Empfänger eingetragen hat und Sie das bestätigt haben.",
    stopAsk: "Möchten Sie sie nicht mehr?",
    stopLabel: "Diese E-Mails abbestellen",
  },
  page: {
    confirmAskTitle: "Die wöchentliche E-Mail von {clinic} erhalten?",
    confirmAskBody: "Jeden Montag bekämen Sie die E-Mail, die sagt, dass die neuen Videos von {clinic} fertig sind. Sie enthält Links, mit denen die Videos freigegeben und gepostet werden. Bitte bestätigen Sie nur, wenn Sie mit der Praxis zusammenarbeiten.",
    confirmButton: "Ja, bitte senden",
    confirmedTitle: "Bestätigt",
    confirmedBody: "Ab der nächsten Lieferung erhalten Sie die wöchentliche DentVideo-E-Mail von {clinic}. Jede enthält einen Link zum Abbestellen.",
    stopAskTitle: "Diese E-Mails abbestellen?",
    stopAskBody: "Sie erhalten die wöchentliche DentVideo-E-Mail von {clinic} dann nicht mehr, und wir löschen Ihre Adresse.",
    stopButton: "E-Mails abbestellen",
    stoppedTitle: "Erledigt",
    stoppedBody: "Ihre Adresse wurde entfernt. Sie erhalten die wöchentliche E-Mail nicht mehr.",
    invalidTitle: "Dieser Link funktioniert nicht mehr",
    invalidBody: "Die Adresse wurde möglicherweise bereits entfernt oder geändert. Wenn Sie weiterhin unerwünschte E-Mails erhalten, schreiben Sie an {email}.",
    expiredTitle: "Dieser Link ist abgelaufen",
    expiredBody: "Bestätigungslinks gelten {days} Tage. Wenn Sie die wöchentliche E-Mail weiterhin möchten, bitten Sie {clinic}, Ihre Adresse noch einmal einzutragen.",
    errorTitle: "Etwas ist schiefgegangen",
    errorBody: "Bitte versuchen Sie es in einigen Minuten noch einmal oder schreiben Sie an {email}.",
    back: "Zur DentVideo-Startseite",
  },
};

const es: RecipientText = {
  card: {
    title: "Una segunda persona para el correo del lunes",
    lead: "Por ejemplo, la persona del equipo que publica tus vídeos. Recibe el mismo correo del lunes que tú, con los mismos enlaces, y quien tenga esos enlaces puede aprobar y publicar los vídeos de esa semana sin iniciar sesión. Añade solo a alguien en quien confíes para eso. Enviamos a esa dirección un correo para pedirle confirmación. No se envía nada más hasta que confirme, y puede dejar de recibir los correos cuando quiera.",
    label: "Su dirección de correo",
    save: "Enviar correo de confirmación",
    saving: "Enviando…",
    remove: "Quitar esta dirección",
    pending: "Esperando a que {email} confirme. Le hemos enviado un correo con un enlace.",
    confirmed: "{email} ha confirmado y recibe el correo del lunes.",
    sent: "Hemos escrito a {email}. El correo del lunes le llegará cuando confirme.",
    removed: "Quitada. Esta dirección ya no recibe el correo del lunes.",
    errors: {
      invalid: "Escribe una dirección de correo válida.",
      same: "Esta es tu propia dirección. Ya recibes el correo del lunes.",
      notSent: "No hemos podido enviar el correo de confirmación. Inténtalo de nuevo.",
      failed: "No se ha guardado. Inténtalo de nuevo.",
      unavailable: "Todavía no está disponible. Inténtalo más tarde.",
    },
  },
  confirm: {
    subject: "{clinic} quiere enviarte su correo semanal de DentVideo",
    preheader: "Confirma solo si trabajas con {clinic}. Si no, no se envía nada.",
    title: "¿Recibir el correo semanal de {clinic}?",
    who: "{clinic} usa DentVideo para crear vídeos breves de educación para pacientes. Alguien de la clínica ha introducido esta dirección para que tú también recibas el correo semanal que avisa de que los nuevos vídeos están listos.",
    what: "Ese correo incluye enlaces que aprueban y publican los vídeos de la clínica, así que confirma solo si trabajas con {clinic}.",
    button: "Sí, enviadme el correo semanal",
    ifNot: "Si no confirmas, no recibirás el correo semanal. Este enlace funciona durante {days} días.",
    stopAsk: "¿No es para ti?",
    stopLabel: "Quitar mi dirección",
    footer: "Has recibido este único correo porque {clinic} introdujo tu dirección en DentVideo.",
  },
  copy: {
    footer: "Recibes este correo porque {clinic} añadió tu dirección como segundo destinatario y tú lo confirmaste.",
    stopAsk: "¿Ya no lo quieres?",
    stopLabel: "Dejar de recibir estos correos",
  },
  page: {
    confirmAskTitle: "¿Recibir el correo semanal de {clinic}?",
    confirmAskBody: "Cada lunes recibirías el correo que avisa de que los nuevos vídeos de {clinic} están listos. Incluye enlaces que los aprueban y publican, así que confirma solo si trabajas con la clínica.",
    confirmButton: "Sí, enviádmelo",
    confirmedTitle: "Confirmado",
    confirmedBody: "Recibirás el correo semanal de DentVideo de {clinic} a partir de la próxima entrega. Todos llevan un enlace para dejar de recibirlos.",
    stopAskTitle: "¿Dejar de recibir estos correos?",
    stopAskBody: "Ya no recibirás el correo semanal de DentVideo de {clinic} y borraremos tu dirección.",
    stopButton: "Dejar de recibirlos",
    stoppedTitle: "Hecho",
    stoppedBody: "Hemos quitado tu dirección. Ya no recibirás el correo semanal.",
    invalidTitle: "Este enlace ya no funciona",
    invalidBody: "Es posible que la dirección ya se haya quitado o cambiado. Si sigues recibiendo correos que no quieres, escribe a {email}.",
    expiredTitle: "Este enlace ha caducado",
    expiredBody: "Los enlaces de confirmación funcionan durante {days} días. Si aún quieres el correo semanal, pide a {clinic} que vuelva a introducir tu dirección.",
    errorTitle: "Algo ha salido mal",
    errorBody: "Inténtalo de nuevo en unos minutos o escribe a {email}.",
    back: "Inicio de DentVideo",
  },
};

const tr: RecipientText = {
  card: {
    title: "Pazartesi e-postası için ikinci bir kişi",
    lead: "Örneğin videolarınızı paylaşan ekip üyesi. Bu kişi sizinle aynı Pazartesi e-postasını, aynı bağlantılarla alır ve bu bağlantılara sahip olan herkes o haftanın videolarını giriş yapmadan onaylayıp paylaşabilir. Yalnızca bu konuda güvendiğiniz birini ekleyin. Adrese onay isteyen bir e-posta göndeririz. Kişi onaylayana kadar başka hiçbir şey gönderilmez ve e-postaları istediği zaman durdurabilir.",
    label: "Kişinin e-posta adresi",
    save: "Onay e-postası gönder",
    saving: "Gönderiliyor…",
    remove: "Bu adresi kaldır",
    pending: "{email} adresinin onayı bekleniyor. Bağlantı içeren bir e-posta gönderdik.",
    confirmed: "{email} onayladı ve Pazartesi e-postasını alıyor.",
    sent: "{email} adresine e-posta gönderdik. Onayladıktan sonra Pazartesi e-postası oraya da gider.",
    removed: "Kaldırıldı. Bu adres artık Pazartesi e-postası almaz.",
    errors: {
      invalid: "Lütfen geçerli bir e-posta adresi yazın.",
      same: "Bu sizin kendi adresiniz. Pazartesi e-postasını zaten alıyorsunuz.",
      notSent: "Onay e-postasını gönderemedik. Lütfen tekrar deneyin.",
      failed: "Kaydedilemedi. Lütfen tekrar deneyin.",
      unavailable: "Bu özellik henüz kullanılamıyor. Lütfen daha sonra tekrar deneyin.",
    },
  },
  confirm: {
    subject: "{clinic} size haftalık DentVideo e-postasını göndermek istiyor",
    preheader: "Yalnızca {clinic} ile çalışıyorsanız onaylayın. Aksi halde hiçbir şey gönderilmez.",
    title: "{clinic} kliniğinin haftalık e-postasını almak ister misiniz?",
    who: "{clinic}, hastaları bilgilendiren kısa videolar hazırlamak için DentVideo kullanıyor. Klinikten biri, yeni videoların hazır olduğunu bildiren haftalık e-postayı sizin de almanız için bu adresi girdi.",
    what: "Bu e-postada kliniğin videolarını onaylayan ve paylaşan bağlantılar bulunur. Bu yüzden lütfen yalnızca {clinic} ile çalışıyorsanız onaylayın.",
    button: "Evet, haftalık e-postayı gönderin",
    ifNot: "Onaylamazsanız haftalık e-postayı almazsınız. Bu bağlantı {days} gün geçerlidir.",
    stopAsk: "Size gönderilmemesi mi gerekiyordu?",
    stopLabel: "Adresimi kaldır",
    footer: "Bu tek e-postayı, {clinic} adresinizi DentVideo'ya girdiği için aldınız.",
  },
  copy: {
    footer: "Bu e-postayı, {clinic} adresinizi ikinci alıcı olarak eklediği ve siz de onayladığınız için alıyorsunuz.",
    stopAsk: "Artık almak istemiyor musunuz?",
    stopLabel: "Bu e-postaları durdur",
  },
  page: {
    confirmAskTitle: "{clinic} kliniğinin haftalık e-postasını almak ister misiniz?",
    confirmAskBody: "Her Pazartesi, {clinic} kliniğinin yeni videolarının hazır olduğunu bildiren e-postayı alırsınız. E-postada videoları onaylayan ve paylaşan bağlantılar bulunur. Bu yüzden yalnızca klinikle çalışıyorsanız onaylayın.",
    confirmButton: "Evet, gönderin",
    confirmedTitle: "Onaylandı",
    confirmedBody: "Bir sonraki teslimattan itibaren {clinic} kliniğinin haftalık DentVideo e-postasını alacaksınız. Her e-postada durdurma bağlantısı bulunur.",
    stopAskTitle: "Bu e-postalar durdurulsun mu?",
    stopAskBody: "{clinic} kliniğinin haftalık DentVideo e-postasını artık almazsınız ve adresinizi sileriz.",
    stopButton: "E-postaları durdur",
    stoppedTitle: "Tamamlandı",
    stoppedBody: "Adresiniz kaldırıldı. Haftalık e-postayı artık almayacaksınız.",
    invalidTitle: "Bu bağlantı artık çalışmıyor",
    invalidBody: "Adres daha önce kaldırılmış veya değiştirilmiş olabilir. İstemediğiniz e-postalar almaya devam ederseniz {email} adresine yazın.",
    expiredTitle: "Bu bağlantının süresi doldu",
    expiredBody: "Onay bağlantıları {days} gün geçerlidir. Haftalık e-postayı hâlâ istiyorsanız {clinic} kliniğinden adresinizi yeniden girmesini isteyin.",
    errorTitle: "Bir sorun oluştu",
    errorBody: "Lütfen birkaç dakika sonra tekrar deneyin veya {email} adresine yazın.",
    back: "DentVideo ana sayfası",
  },
};

const fr: RecipientText = {
  card: {
    title: "Une deuxième personne pour l'e-mail du lundi",
    lead: "Par exemple le membre de l'équipe qui publie vos vidéos. Cette personne reçoit le même e-mail du lundi que vous, avec les mêmes liens, et toute personne qui a ces liens peut approuver et publier les vidéos de la semaine sans se connecter. N'ajoutez que quelqu'un à qui vous confiez cela. Nous envoyons à l'adresse un e-mail pour lui demander confirmation. Rien d'autre n'est envoyé avant sa confirmation, et elle peut arrêter les e-mails à tout moment.",
    label: "Son adresse e-mail",
    save: "Envoyer l'e-mail de confirmation",
    saving: "Envoi…",
    remove: "Retirer cette adresse",
    pending: "En attente de la confirmation de {email}. Nous lui avons envoyé un e-mail avec un lien.",
    confirmed: "{email} a confirmé et reçoit l'e-mail du lundi.",
    sent: "Nous avons écrit à {email}. L'e-mail du lundi lui sera envoyé après sa confirmation.",
    removed: "Retirée. Cette adresse ne reçoit plus l'e-mail du lundi.",
    errors: {
      invalid: "Veuillez saisir une adresse e-mail valide.",
      same: "C'est votre propre adresse. Vous recevez déjà l'e-mail du lundi.",
      notSent: "Nous n'avons pas pu envoyer l'e-mail de confirmation. Veuillez réessayer.",
      failed: "Non enregistré. Veuillez réessayer.",
      unavailable: "Ce n'est pas encore disponible. Veuillez réessayer plus tard.",
    },
  },
  confirm: {
    subject: "{clinic} souhaite vous envoyer son e-mail hebdomadaire DentVideo",
    preheader: "Ne confirmez que si vous travaillez avec {clinic}. Sinon, rien n'est envoyé.",
    title: "Recevoir l'e-mail hebdomadaire de {clinic} ?",
    who: "{clinic} utilise DentVideo pour créer de courtes vidéos d'information pour les patients. Une personne du cabinet a saisi cette adresse pour que vous receviez aussi l'e-mail hebdomadaire qui annonce que les nouvelles vidéos sont prêtes.",
    what: "Cet e-mail contient des liens qui approuvent et publient les vidéos du cabinet. Merci de ne confirmer que si vous travaillez avec {clinic}.",
    button: "Oui, envoyez-moi l'e-mail hebdomadaire",
    ifNot: "Si vous ne confirmez pas, vous ne recevrez pas l'e-mail hebdomadaire. Ce lien est valable {days} jours.",
    stopAsk: "Cet e-mail ne vous est pas destiné ?",
    stopLabel: "Retirer mon adresse",
    footer: "Vous avez reçu cet unique e-mail parce que {clinic} a saisi votre adresse dans DentVideo.",
  },
  copy: {
    footer: "Vous recevez cet e-mail parce que {clinic} a ajouté votre adresse comme deuxième destinataire et que vous l'avez confirmé.",
    stopAsk: "Vous n'en voulez plus ?",
    stopLabel: "Arrêter ces e-mails",
  },
  page: {
    confirmAskTitle: "Recevoir l'e-mail hebdomadaire de {clinic} ?",
    confirmAskBody: "Chaque lundi, vous recevriez l'e-mail qui annonce que les nouvelles vidéos de {clinic} sont prêtes. Il contient des liens qui les approuvent et les publient : ne confirmez que si vous travaillez avec le cabinet.",
    confirmButton: "Oui, envoyez-le-moi",
    confirmedTitle: "Confirmé",
    confirmedBody: "Vous recevrez l'e-mail hebdomadaire DentVideo de {clinic} à partir de la prochaine livraison. Chacun contient un lien pour les arrêter.",
    stopAskTitle: "Arrêter ces e-mails ?",
    stopAskBody: "Vous ne recevrez plus l'e-mail hebdomadaire DentVideo de {clinic}, et nous supprimons votre adresse.",
    stopButton: "Arrêter les e-mails",
    stoppedTitle: "C'est fait",
    stoppedBody: "Votre adresse a été retirée. Vous ne recevrez plus l'e-mail hebdomadaire.",
    invalidTitle: "Ce lien ne fonctionne plus",
    invalidBody: "L'adresse a peut-être déjà été retirée ou modifiée. Si vous recevez encore des e-mails dont vous ne voulez pas, écrivez à {email}.",
    expiredTitle: "Ce lien a expiré",
    expiredBody: "Les liens de confirmation sont valables {days} jours. Si vous souhaitez toujours l'e-mail hebdomadaire, demandez à {clinic} de saisir à nouveau votre adresse.",
    errorTitle: "Une erreur s'est produite",
    errorBody: "Veuillez réessayer dans quelques minutes ou écrire à {email}.",
    back: "Accueil DentVideo",
  },
};

const ja: RecipientText = {
  card: {
    title: "月曜のメールを受け取るもう一人",
    lead: "たとえば、動画を投稿するスタッフの方です。その方には、同じ月曜のメールが同じリンク付きで届きます。このリンクを持っている人は、ログインせずにその週の動画を承認し、投稿できます。それを任せられる方だけを追加してください。入力されたアドレスには、確認をお願いするメールを1通お送りします。ご本人が確認するまでほかのメールは送られず、ご本人はいつでも配信を止められます。",
    label: "その方のメールアドレス",
    save: "確認メールを送る",
    saving: "送信中…",
    remove: "このアドレスを削除",
    pending: "{email} の確認を待っています。リンク付きのメールをお送りしました。",
    confirmed: "{email} は確認済みで、月曜のメールが届きます。",
    sent: "{email} にメールをお送りしました。確認が済むと、月曜のメールがそちらにも届きます。",
    removed: "削除しました。このアドレスに月曜のメールは届かなくなります。",
    errors: {
      invalid: "有効なメールアドレスを入力してください。",
      same: "これはご自身のアドレスです。月曜のメールはすでに届いています。",
      notSent: "確認メールを送信できませんでした。もう一度お試しください。",
      failed: "保存できませんでした。もう一度お試しください。",
      unavailable: "この機能はまだご利用いただけません。しばらくしてからもう一度お試しください。",
    },
  },
  confirm: {
    subject: "{clinic} が、DentVideo の週次メールをあなたにも送りたいと希望しています",
    preheader: "{clinic} と一緒に働いている場合のみ確認してください。確認しなければ何も送られません。",
    title: "{clinic} の週次メールを受け取りますか？",
    who: "{clinic} は DentVideo を使って、患者さん向けの短い説明動画を作っています。新しい動画ができたことを知らせる週次メールがあなたにも届くように、医院の方がこのアドレスを入力しました。",
    what: "そのメールには、医院の動画を承認して投稿するためのリンクが含まれています。{clinic} と一緒に働いている場合のみ確認してください。",
    button: "はい、週次メールを受け取ります",
    ifNot: "確認しなければ、週次メールは届きません。このリンクは{days}日間有効です。",
    stopAsk: "お心当たりがない場合は",
    stopLabel: "アドレスを削除する",
    footer: "このメールは、{clinic} があなたのアドレスを DentVideo に入力したため、1通だけお送りしています。",
  },
  copy: {
    footer: "このメールは、{clinic} があなたのアドレスを2人目の受信者として追加し、あなたが確認したためお送りしています。",
    stopAsk: "不要になった場合は",
    stopLabel: "このメールの配信を止める",
  },
  page: {
    confirmAskTitle: "{clinic} の週次メールを受け取りますか？",
    confirmAskBody: "毎週月曜に、{clinic} の新しい動画ができたことを知らせるメールが届きます。動画を承認して投稿するためのリンクが含まれますので、医院と一緒に働いている場合のみ確認してください。",
    confirmButton: "はい、受け取ります",
    confirmedTitle: "確認しました",
    confirmedBody: "次回の配信から、{clinic} の DentVideo 週次メールが届きます。どのメールにも配信を止めるリンクがあります。",
    stopAskTitle: "このメールの配信を止めますか？",
    stopAskBody: "{clinic} の DentVideo 週次メールは届かなくなり、アドレスは削除されます。",
    stopButton: "配信を止める",
    stoppedTitle: "完了しました",
    stoppedBody: "アドレスを削除しました。週次メールは今後届きません。",
    invalidTitle: "このリンクは使えなくなりました",
    invalidBody: "アドレスがすでに削除または変更されている可能性があります。不要なメールが引き続き届く場合は、{email} までご連絡ください。",
    expiredTitle: "このリンクは期限切れです",
    expiredBody: "確認リンクの有効期間は{days}日間です。週次メールを引き続きご希望の場合は、{clinic} にアドレスをもう一度入力してもらってください。",
    errorTitle: "問題が発生しました",
    errorBody: "数分後にもう一度お試しいただくか、{email} までご連絡ください。",
    back: "DentVideo ホーム",
  },
};

const ar: RecipientText = {
  card: {
    title: "شخص ثانٍ يستلم بريد الاثنين",
    lead: "مثلًا عضو الفريق الذي ينشر فيديوهاتكم. يستلم هذا الشخص بريد الاثنين نفسه الذي تستلمونه وبالروابط نفسها، ومن يملك هذه الروابط يستطيع الموافقة على فيديوهات ذلك الأسبوع ونشرها من دون تسجيل الدخول. أضيفوا فقط من تثقون به في ذلك. نرسل إلى العنوان رسالة واحدة نطلب فيها التأكيد. لا يُرسل أي شيء آخر قبل أن يؤكد، ويستطيع إيقاف الرسائل في أي وقت.",
    label: "عنوان بريده الإلكتروني",
    save: "إرسال رسالة التأكيد",
    saving: "جارٍ الإرسال…",
    remove: "إزالة هذا العنوان",
    pending: "بانتظار تأكيد {email}. أرسلنا إليه رسالة فيها رابط.",
    confirmed: "أكّد {email} وهو يستلم بريد الاثنين.",
    sent: "أرسلنا رسالة إلى {email}. سيصله بريد الاثنين بعد أن يؤكد.",
    removed: "تمت الإزالة. لن يستلم هذا العنوان بريد الاثنين بعد الآن.",
    errors: {
      invalid: "يُرجى إدخال عنوان بريد إلكتروني صحيح.",
      same: "هذا عنوانكم أنتم. أنتم تستلمون بريد الاثنين بالفعل.",
      notSent: "لم نتمكن من إرسال رسالة التأكيد. يُرجى المحاولة مرة أخرى.",
      failed: "لم يتم الحفظ. يُرجى المحاولة مرة أخرى.",
      unavailable: "هذه الميزة غير متاحة بعد. يُرجى المحاولة لاحقًا.",
    },
  },
  confirm: {
    subject: "{clinic} ترغب في إرسال بريد DentVideo الأسبوعي إليكم",
    preheader: "أكّدوا فقط إذا كنتم تعملون مع {clinic}. وإلا فلن يُرسل شيء.",
    title: "هل تودون استلام البريد الأسبوعي من {clinic}؟",
    who: "تستخدم {clinic} خدمة DentVideo لإعداد فيديوهات قصيرة لتثقيف المرضى. أدخل أحد العاملين في العيادة هذا العنوان لتستلموا أنتم أيضًا البريد الأسبوعي الذي يخبر بأن الفيديوهات الجديدة جاهزة.",
    what: "يحتوي ذلك البريد على روابط توافق على فيديوهات العيادة وتنشرها، لذا يُرجى التأكيد فقط إذا كنتم تعملون مع {clinic}.",
    button: "نعم، أرسلوا إليّ البريد الأسبوعي",
    ifNot: "إذا لم تؤكدوا فلن تستلموا البريد الأسبوعي. يعمل هذا الرابط لمدة {days} يومًا.",
    stopAsk: "ليست موجهة إليكم؟",
    stopLabel: "إزالة عنواني",
    footer: "وصلتكم هذه الرسالة الواحدة لأن {clinic} أدخلت عنوانكم في DentVideo.",
  },
  copy: {
    footer: "تستلمون هذا البريد لأن {clinic} أضافت عنوانكم كمستلم ثانٍ وأنتم أكدتم ذلك.",
    stopAsk: "لم تعودوا تريدونه؟",
    stopLabel: "إيقاف هذه الرسائل",
  },
  page: {
    confirmAskTitle: "هل تودون استلام البريد الأسبوعي من {clinic}؟",
    confirmAskBody: "ستستلمون كل يوم اثنين البريد الذي يخبر بأن فيديوهات {clinic} الجديدة جاهزة. يحتوي على روابط توافق عليها وتنشرها، لذا أكّدوا فقط إذا كنتم تعملون مع العيادة.",
    confirmButton: "نعم، أرسلوه إليّ",
    confirmedTitle: "تم التأكيد",
    confirmedBody: "ستستلمون بريد DentVideo الأسبوعي من {clinic} ابتداءً من التسليم القادم. في كل رسالة رابط لإيقافها.",
    stopAskTitle: "هل تريدون إيقاف هذه الرسائل؟",
    stopAskBody: "لن تستلموا بعد الآن بريد DentVideo الأسبوعي من {clinic}، وسنحذف عنوانكم.",
    stopButton: "إيقاف الرسائل",
    stoppedTitle: "تم",
    stoppedBody: "أُزيل عنوانكم. لن تستلموا البريد الأسبوعي بعد الآن.",
    invalidTitle: "هذا الرابط لم يعد يعمل",
    invalidBody: "ربما أُزيل العنوان أو تغيّر من قبل. إذا استمر وصول رسائل لا تريدونها فاكتبوا إلى {email}.",
    expiredTitle: "انتهت صلاحية هذا الرابط",
    expiredBody: "تعمل روابط التأكيد لمدة {days} يومًا. إذا كنتم ما زلتم تريدون البريد الأسبوعي فاطلبوا من {clinic} إدخال عنوانكم من جديد.",
    errorTitle: "حدث خطأ",
    errorBody: "يُرجى المحاولة بعد بضع دقائق أو الكتابة إلى {email}.",
    back: "الصفحة الرئيسية لـ DentVideo",
  },
};

const pl: RecipientText = {
  card: {
    title: "Druga osoba do poniedziałkowego e-maila",
    lead: "Na przykład osoba z zespołu, która publikuje filmy. Dostaje ten sam poniedziałkowy e-mail z tymi samymi linkami, a każdy, kto ma te linki, może zatwierdzić i opublikować filmy z danego tygodnia bez logowania. Prosimy dodać tylko kogoś, komu można to powierzyć. Na ten adres wysyłamy jeden e-mail z prośbą o potwierdzenie. Do czasu potwierdzenia nie wysyłamy nic więcej, a ta osoba może w każdej chwili zrezygnować z e-maili.",
    label: "Adres e-mail tej osoby",
    save: "Wyślij e-mail z potwierdzeniem",
    saving: "Wysyłanie…",
    remove: "Usuń ten adres",
    pending: "Czekamy na potwierdzenie z adresu {email}. Wysłaliśmy e-mail z linkiem.",
    confirmed: "Adres {email} został potwierdzony i dostaje poniedziałkowy e-mail.",
    sent: "Wysłaliśmy e-mail na adres {email}. Po potwierdzeniu poniedziałkowy e-mail będzie trafiał także tam.",
    removed: "Usunięto. Ten adres nie dostaje już poniedziałkowych e-maili.",
    errors: {
      invalid: "Prosimy wpisać poprawny adres e-mail.",
      same: "To adres tego konta. Poniedziałkowy e-mail już na niego trafia.",
      notSent: "Nie udało się wysłać e-maila z potwierdzeniem. Prosimy spróbować ponownie.",
      failed: "Nie zapisano. Prosimy spróbować ponownie.",
      unavailable: "Ta funkcja nie jest jeszcze dostępna. Prosimy spróbować później.",
    },
  },
  confirm: {
    subject: "{clinic} chce wysyłać Państwu cotygodniowy e-mail DentVideo",
    preheader: "Prosimy potwierdzić tylko w przypadku współpracy z {clinic}. W przeciwnym razie nic nie wyślemy.",
    title: "Czy chcą Państwo otrzymywać cotygodniowy e-mail od {clinic}?",
    who: "{clinic} korzysta z DentVideo, aby tworzyć krótkie filmy edukacyjne dla pacjentów. Ktoś z gabinetu podał ten adres, aby cotygodniowy e-mail z informacją, że nowe filmy są gotowe, trafiał także do Państwa.",
    what: "Ten e-mail zawiera linki, które zatwierdzają i publikują filmy gabinetu, dlatego prosimy potwierdzić tylko w przypadku współpracy z {clinic}.",
    button: "Tak, proszę wysyłać cotygodniowy e-mail",
    ifNot: "Bez potwierdzenia cotygodniowy e-mail nie będzie wysyłany. Ten link działa przez {days} dni.",
    stopAsk: "To nie do Państwa?",
    stopLabel: "Usuń mój adres",
    footer: "Ten jeden e-mail został wysłany, ponieważ {clinic} podał Państwa adres w DentVideo.",
  },
  copy: {
    footer: "Otrzymują Państwo ten e-mail, ponieważ {clinic} dodał Państwa adres jako drugiego odbiorcę, a Państwo to potwierdzili.",
    stopAsk: "Nie chcą go Państwo już otrzymywać?",
    stopLabel: "Zrezygnuj z tych e-maili",
  },
  page: {
    confirmAskTitle: "Czy chcą Państwo otrzymywać cotygodniowy e-mail od {clinic}?",
    confirmAskBody: "W każdy poniedziałek przychodziłby e-mail z informacją, że nowe filmy {clinic} są gotowe. Zawiera linki, które je zatwierdzają i publikują, dlatego prosimy potwierdzić tylko w przypadku współpracy z gabinetem.",
    confirmButton: "Tak, proszę wysyłać",
    confirmedTitle: "Potwierdzono",
    confirmedBody: "Od następnej dostawy będą Państwo otrzymywać cotygodniowy e-mail DentVideo od {clinic}. Każdy zawiera link do rezygnacji.",
    stopAskTitle: "Zrezygnować z tych e-maili?",
    stopAskBody: "Cotygodniowy e-mail DentVideo od {clinic} nie będzie już przychodził, a Państwa adres usuniemy.",
    stopButton: "Zrezygnuj z e-maili",
    stoppedTitle: "Gotowe",
    stoppedBody: "Państwa adres został usunięty. Cotygodniowy e-mail nie będzie już przychodził.",
    invalidTitle: "Ten link już nie działa",
    invalidBody: "Adres mógł zostać wcześniej usunięty lub zmieniony. Jeśli nadal przychodzą niechciane e-maile, prosimy napisać na {email}.",
    expiredTitle: "Ten link wygasł",
    expiredBody: "Linki z potwierdzeniem działają przez {days} dni. Jeśli nadal chcą Państwo otrzymywać cotygodniowy e-mail, prosimy poprosić {clinic} o ponowne podanie adresu.",
    errorTitle: "Coś poszło nie tak",
    errorBody: "Prosimy spróbować ponownie za kilka minut lub napisać na {email}.",
    back: "Strona główna DentVideo",
  },
};

export const RECIPIENT_TEXT: Record<Locale, RecipientText> = { en, de, es, tr, fr, ja, ar, pl };

export function recipientText(locale: string | null | undefined): RecipientText {
  return RECIPIENT_TEXT[locale as Locale] ?? en;
}
