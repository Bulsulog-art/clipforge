import type { Locale } from "./dentvideo-locales";

/**
 * Words for the two reminders to an account that was created but never got a
 * clinic (lib/dentvid/account-nudge.ts). Without the clinic step nothing can
 * be made, and nothing else in the product ever writes to these accounts.
 *
 * Honest and plain: what is missing, what the form asks, what comes after it.
 * No discount, no deadline, no claim about patients or results. The second
 * one says it is the last. The greeting has no name (there is none yet); the
 * sign-off, the "unsubscribe" question and its link label are the lifecycle
 * emails' own (dentvideo-lifecycle.ts).
 */
export type AccountNudgeEmail = { subject: string; preheader: string; title: string; body: [string, string]; button: string };
export type AccountNudgeText = { first: AccountNudgeEmail; last: AccountNudgeEmail; footer: string };

const en: AccountNudgeText = {
  first: {
    subject: "One step left to set up DentVideo",
    preheader: "Add your clinic's details and see a preview with sample videos.",
    title: "Your account is ready. Your clinic is not set up yet.",
    body: [
      "You created a DentVideo account, but we do not have your clinic's details yet. Without them we cannot make anything for you.",
      "It is one short form: the clinic's name, country, language and the treatments you offer. After it you see a preview: sample videos about the treatments you entered, before you choose a plan or pay anything.",
    ],
    button: "Add my clinic",
  },
  last: {
    subject: "Your DentVideo clinic is still not set up",
    preheader: "The clinic details are still missing. This is our last reminder.",
    title: "Your clinic is still not set up",
    body: [
      "A few days ago you created a DentVideo account. The clinic details are still missing, so nothing has been made for you and nothing has been charged.",
      "If you want to continue, the form is where you left it. If DentVideo is not for you, you do not need to do anything: this is our last reminder about it. If you have a question, just reply to this email.",
    ],
    button: "Add my clinic",
  },
  footer: "You get this email because you created a DentVideo account with this address. We send at most two of these reminders.",
};

const de: AccountNudgeText = {
  first: {
    subject: "Noch ein Schritt, um DentVideo einzurichten",
    preheader: "Tragen Sie die Angaben zu Ihrer Praxis ein und sehen Sie eine Vorschau mit Beispielvideos.",
    title: "Ihr Konto ist bereit. Ihre Praxis ist noch nicht eingerichtet.",
    body: [
      "Sie haben ein DentVideo-Konto erstellt, aber uns fehlen noch die Angaben zu Ihrer Praxis. Ohne sie können wir nichts für Sie erstellen.",
      "Es ist ein kurzes Formular: Name der Praxis, Land, Sprache und die Behandlungen, die Sie anbieten. Danach sehen Sie eine Vorschau: Beispielvideos zu den Behandlungen, die Sie eingetragen haben, bevor Sie einen Tarif wählen oder etwas bezahlen.",
    ],
    button: "Praxis eintragen",
  },
  last: {
    subject: "Ihre Praxis ist bei DentVideo noch nicht eingerichtet",
    preheader: "Die Angaben zur Praxis fehlen noch. Dies ist unsere letzte Erinnerung.",
    title: "Ihre Praxis ist noch nicht eingerichtet",
    body: [
      "Vor einigen Tagen haben Sie ein DentVideo-Konto erstellt. Die Angaben zur Praxis fehlen noch, deshalb wurde nichts für Sie erstellt und nichts berechnet.",
      "Wenn Sie weitermachen möchten, finden Sie das Formular dort, wo Sie aufgehört haben. Wenn DentVideo nichts für Sie ist, müssen Sie nichts tun: Dies ist unsere letzte Erinnerung dazu. Bei Fragen antworten Sie einfach auf diese E-Mail.",
    ],
    button: "Praxis eintragen",
  },
  footer: "Sie erhalten diese E-Mail, weil Sie mit dieser Adresse ein DentVideo-Konto erstellt haben. Wir senden höchstens zwei dieser Erinnerungen.",
};

const es: AccountNudgeText = {
  first: {
    subject: "Falta un paso para configurar DentVideo",
    preheader: "Añade los datos de tu clínica y mira una vista previa con vídeos de muestra.",
    title: "Tu cuenta está lista. Tu clínica aún no está configurada.",
    body: [
      "Creaste una cuenta de DentVideo, pero todavía no tenemos los datos de tu clínica. Sin ellos no podemos preparar nada para ti.",
      "Es un formulario corto: el nombre de la clínica, el país, el idioma y los tratamientos que ofreces. Después verás una vista previa: vídeos de muestra sobre los tratamientos que hayas indicado, antes de elegir un plan o de pagar nada.",
    ],
    button: "Añadir mi clínica",
  },
  last: {
    subject: "Tu clínica aún no está configurada en DentVideo",
    preheader: "Siguen faltando los datos de la clínica. Este es nuestro último recordatorio.",
    title: "Tu clínica aún no está configurada",
    body: [
      "Hace unos días creaste una cuenta de DentVideo. Siguen faltando los datos de la clínica, así que no se ha preparado nada para ti ni se te ha cobrado nada.",
      "Si quieres continuar, el formulario está donde lo dejaste. Si DentVideo no es para ti, no tienes que hacer nada: este es nuestro último recordatorio sobre esto. Si tienes alguna pregunta, responde a este correo.",
    ],
    button: "Añadir mi clínica",
  },
  footer: "Recibes este correo porque creaste una cuenta de DentVideo con esta dirección. Enviamos como máximo dos de estos recordatorios.",
};

const tr: AccountNudgeText = {
  first: {
    subject: "DentVideo kurulumu için bir adım kaldı",
    preheader: "Kliniğinizin bilgilerini ekleyin ve örnek videoların yer aldığı önizlemeyi görün.",
    title: "Hesabınız hazır. Kliniğiniz henüz tanımlanmadı.",
    body: [
      "Bir DentVideo hesabı oluşturdunuz, ancak kliniğinizin bilgileri henüz bizde yok. Bu bilgiler olmadan sizin için bir şey hazırlayamayız.",
      "Kısa bir form: kliniğin adı, ülkesi, dili ve sunduğunuz tedaviler. Formdan sonra, bir plan seçmeden ve herhangi bir ödeme yapmadan önce bir önizleme görürsünüz: girdiğiniz tedavilerle ilgili örnek videolar.",
    ],
    button: "Kliniğimi ekle",
  },
  last: {
    subject: "DentVideo'da kliniğiniz hâlâ tanımlanmadı",
    preheader: "Klinik bilgileri hâlâ eksik. Bu, son hatırlatmamız.",
    title: "Kliniğiniz hâlâ tanımlanmadı",
    body: [
      "Birkaç gün önce bir DentVideo hesabı oluşturdunuz. Klinik bilgileri hâlâ eksik, bu yüzden sizin için bir şey hazırlanmadı ve sizden bir ücret alınmadı.",
      "Devam etmek isterseniz form bıraktığınız yerde duruyor. DentVideo size uygun değilse bir şey yapmanıza gerek yok: bu konudaki son hatırlatmamız budur. Sorunuz varsa bu e-postayı yanıtlamanız yeterli.",
    ],
    button: "Kliniğimi ekle",
  },
  footer: "Bu e-postayı, bu adresle bir DentVideo hesabı oluşturduğunuz için alıyorsunuz. Bu hatırlatmalardan en fazla iki tane göndeririz.",
};

const fr: AccountNudgeText = {
  first: {
    subject: "Encore une étape pour configurer DentVideo",
    preheader: "Ajoutez les informations de votre cabinet et voyez un aperçu avec des vidéos d'exemple.",
    title: "Votre compte est prêt. Votre cabinet n'est pas encore configuré.",
    body: [
      "Vous avez créé un compte DentVideo, mais nous n'avons pas encore les informations de votre cabinet. Sans elles, nous ne pouvons rien préparer pour vous.",
      "C'est un court formulaire : le nom du cabinet, le pays, la langue et les soins que vous proposez. Ensuite, vous voyez un aperçu : des vidéos d'exemple sur les soins que vous avez indiqués, avant de choisir une formule ou de payer quoi que ce soit.",
    ],
    button: "Ajouter mon cabinet",
  },
  last: {
    subject: "Votre cabinet n'est toujours pas configuré sur DentVideo",
    preheader: "Les informations du cabinet manquent encore. Ceci est notre dernier rappel.",
    title: "Votre cabinet n'est toujours pas configuré",
    body: [
      "Il y a quelques jours, vous avez créé un compte DentVideo. Les informations du cabinet manquent encore : rien n'a donc été préparé pour vous et rien ne vous a été facturé.",
      "Si vous souhaitez continuer, le formulaire est là où vous l'avez laissé. Si DentVideo n'est pas pour vous, vous n'avez rien à faire : ceci est notre dernier rappel à ce sujet. Pour toute question, répondez simplement à cet e-mail.",
    ],
    button: "Ajouter mon cabinet",
  },
  footer: "Vous recevez cet e-mail parce que vous avez créé un compte DentVideo avec cette adresse. Nous envoyons au maximum deux de ces rappels.",
};

const ja: AccountNudgeText = {
  first: {
    subject: "DentVideoの設定はあと1ステップです",
    preheader: "医院の情報を入力すると、サンプル動画のプレビューをご覧いただけます。",
    title: "アカウントは作成済みです。医院の設定がまだ完了していません。",
    body: [
      "DentVideoのアカウントは作成されましたが、医院の情報がまだ登録されていません。この情報がないと、動画を作成できません。",
      "入力は短いフォーム1つです。医院名、国、言語、提供している治療を入力します。入力後、プランの選択やお支払いの前に、入力された治療に関するサンプル動画のプレビューをご覧いただけます。",
    ],
    button: "医院を登録する",
  },
  last: {
    subject: "DentVideoの医院設定がまだ完了していません",
    preheader: "医院の情報がまだ登録されていません。これが最後のお知らせです。",
    title: "医院の設定がまだ完了していません",
    body: [
      "数日前にDentVideoのアカウントを作成されました。医院の情報がまだ登録されていないため、動画は作成されておらず、料金も発生していません。",
      "続ける場合は、フォームが前回の続きから開きます。DentVideoがご希望に合わない場合は、何もしていただく必要はありません。この件についてのお知らせはこれが最後です。ご質問があれば、このメールにご返信ください。",
    ],
    button: "医院を登録する",
  },
  footer: "このメールは、このアドレスでDentVideoのアカウントを作成された方にお送りしています。このお知らせは最大2通までです。",
};

const ar: AccountNudgeText = {
  first: {
    subject: "بقيت خطوة واحدة لإعداد DentVideo",
    preheader: "أضيفوا بيانات عيادتكم وشاهدوا معاينة فيها مقاطع نموذجية.",
    title: "حسابكم جاهز. لم تُعدّ عيادتكم بعد.",
    body: [
      "أنشأتم حسابًا في DentVideo، لكن بيانات عيادتكم ليست لدينا بعد. من دونها لا نستطيع إعداد أي شيء لكم.",
      "هو نموذج قصير: اسم العيادة والبلد واللغة والعلاجات التي تقدمونها. بعده تشاهدون معاينة: مقاطع نموذجية عن العلاجات التي أدخلتموها، قبل اختيار أي باقة أو دفع أي مبلغ.",
    ],
    button: "إضافة عيادتي",
  },
  last: {
    subject: "لم تُعدّ عيادتكم في DentVideo بعد",
    preheader: "بيانات العيادة ما زالت ناقصة. هذا آخر تذكير منا.",
    title: "لم تُعدّ عيادتكم بعد",
    body: [
      "قبل أيام أنشأتم حسابًا في DentVideo. بيانات العيادة ما زالت ناقصة، ولذلك لم يُعدّ لكم شيء ولم يُخصم منكم أي مبلغ.",
      "إن أردتم المتابعة فالنموذج حيث تركتموه. وإن لم يكن DentVideo مناسبًا لكم فلا حاجة إلى فعل أي شيء: هذا آخر تذكير منا بهذا الشأن. وإن كان لديكم سؤال فيكفي الرد على هذه الرسالة.",
    ],
    button: "إضافة عيادتي",
  },
  footer: "تصلكم هذه الرسالة لأنكم أنشأتم حسابًا في DentVideo بهذا العنوان. نرسل تذكيرين على الأكثر.",
};

const pl: AccountNudgeText = {
  first: {
    subject: "Jeszcze jeden krok, aby skonfigurować DentVideo",
    preheader: "Dodaj dane gabinetu i zobacz podgląd z przykładowymi filmami.",
    title: "Konto jest gotowe. Gabinet nie został jeszcze skonfigurowany.",
    body: [
      "Konto DentVideo zostało utworzone, ale nie mamy jeszcze danych gabinetu. Bez nich nie możemy niczego przygotować.",
      "To jeden krótki formularz: nazwa gabinetu, kraj, język i oferowane zabiegi. Po jego wypełnieniu można zobaczyć podgląd: przykładowe filmy o podanych zabiegach, jeszcze przed wyborem planu i przed jakąkolwiek płatnością.",
    ],
    button: "Dodaj gabinet",
  },
  last: {
    subject: "Gabinet w DentVideo nadal nie jest skonfigurowany",
    preheader: "Nadal brakuje danych gabinetu. To nasze ostatnie przypomnienie.",
    title: "Gabinet nadal nie jest skonfigurowany",
    body: [
      "Kilka dni temu zostało utworzone konto DentVideo. Nadal brakuje danych gabinetu, dlatego nic nie zostało przygotowane i nic nie zostało pobrane.",
      "Aby kontynuować, wystarczy wrócić do formularza: czeka tam, gdzie został przerwany. Jeśli DentVideo nie jest dla Państwa, nie trzeba nic robić: to nasze ostatnie przypomnienie w tej sprawie. W razie pytań wystarczy odpowiedzieć na tę wiadomość.",
    ],
    button: "Dodaj gabinet",
  },
  footer: "Ta wiadomość została wysłana, ponieważ na ten adres utworzono konto DentVideo. Wysyłamy najwyżej dwa takie przypomnienia.",
};

export const ACCOUNT_NUDGE_TEXT: Record<Locale, AccountNudgeText> = { en, de, es, tr, fr, ja, ar, pl };

export function accountNudgeText(locale: Locale): AccountNudgeText {
  return ACCOUNT_NUDGE_TEXT[locale];
}
