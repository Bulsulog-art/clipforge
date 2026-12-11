import type { Locale } from "./dentvideo-locales";

/**
 * The one-screen start (components/dentvid/fast-start.tsx): clinic name, treatments, country, email,
 * password, plan, then the emailed code on the same screen and straight on to Dodo's checkout.
 * Honest copy only (CLAUDE.md): what the plan delivers, no free videos, trials, discounts or guarantees.
 * "{name}" is the clinic's name as typed.
 */
export type FastStartText = {
  /** With a clinic name. */
  title: string;
  /** Before a name is typed. */
  titleNoName: string;
  lead: string;
  /** What a subscription delivers, word for word what the product does. */
  gets: [string, string, string, string];
  treatments: string;
  treatmentsHelp: string;
  logo: string;
  logoHelp: string;
  logoChoose: string;
  logoChange: string;
  account: string;
  plan: string;
  monthlyNote: string;
  submit: string;
  busy: string;
  codeTitle: string;
  /** The code card's line: "{email}" is the address the code went to. */
  codeLead: string;
  opening: string;
  /** Under the plans: what moves to after payment. */
  later: string;
  /** An address that already has an account (the password did not match). */
  existing: string;
  signIn: string;
  edit: string;
  sampleCaption: string;
};

export const FAST_START: Readonly<Record<Locale, FastStartText>> = {
  en: {
    title: "{name}: five patient videos every Monday",
    titleNoName: "Your clinic: five patient videos every Monday",
    lead: "Short, narrated, captioned patient-education videos with your clinic's name, logo and colors. Every script is software-checked for clinical accuracy and your country's health-advertising rules before you see it. You approve each one, then post it from your own accounts.",
    gets: [
      "Five narrated, captioned videos every Monday",
      "Your clinic's name, logo and colors on every video",
      "Checked against your country's health-advertising rules",
      "Nothing goes out until you approve it; you post from your own accounts",
    ],
    treatments: "Treatments you offer",
    treatmentsHelp: "Videos are only made about these. Tap to add or remove; you can change them later.",
    logo: "Logo (optional)",
    logoHelp: "Add it now to have it on your first videos. You can change it later in Settings.",
    logoChoose: "Choose a logo file",
    logoChange: "Change logo",
    account: "Your account",
    plan: "Your plan",
    monthlyNote: "Billed monthly. Cancel anytime.",
    submit: "Continue to secure payment",
    busy: "Setting up your account…",
    codeTitle: "Last step before payment",
    codeLead: "We sent a 6-digit code to {email}. Enter it and the secure payment page opens.",
    opening: "Opening the secure payment page…",
    later: "Topics, narrator voice, Instagram or TikTok handle and a second language can be set in Settings after you subscribe.",
    existing: "This email already has a DentVideo account. Sign in to continue.",
    signIn: "Sign in",
    edit: "Edit",
    sampleCaption: "A real DentVideo sample, with your clinic's name",
  },
  de: {
    title: "{name}: fünf Patientenvideos jeden Montag",
    titleNoName: "Ihre Praxis: fünf Patientenvideos jeden Montag",
    lead: "Kurze, vertonte Aufklärungsvideos mit Untertiteln, mit Namen, Logo und Farben Ihrer Praxis. Jedes Skript wird per Software auf fachliche Richtigkeit und die Werberegeln für Heilberufe Ihres Landes geprüft, bevor Sie es sehen. Sie geben jedes Video frei und posten es über Ihre eigenen Konten.",
    gets: [
      "Fünf vertonte Videos mit Untertiteln jeden Montag",
      "Name, Logo und Farben Ihrer Praxis in jedem Video",
      "Geprüft nach den Werberegeln für Heilberufe Ihres Landes",
      "Nichts geht ohne Ihre Freigabe raus; Sie posten über Ihre eigenen Konten",
    ],
    treatments: "Ihre Behandlungen",
    treatmentsHelp: "Videos entstehen nur zu diesen Themen. Antippen zum Hinzufügen oder Entfernen; später änderbar.",
    logo: "Logo (optional)",
    logoHelp: "Jetzt hinzufügen, dann ist es in Ihren ersten Videos. Später in den Einstellungen änderbar.",
    logoChoose: "Logo-Datei wählen",
    logoChange: "Logo ändern",
    account: "Ihr Konto",
    plan: "Ihr Tarif",
    monthlyNote: "Monatliche Abrechnung. Jederzeit kündbar.",
    submit: "Weiter zur sicheren Zahlung",
    busy: "Ihr Konto wird angelegt…",
    codeTitle: "Letzter Schritt vor der Zahlung",
    codeLead: "Wir haben einen 6-stelligen Code an {email} gesendet. Geben Sie ihn ein, dann öffnet sich die sichere Zahlungsseite.",
    opening: "Die sichere Zahlungsseite wird geöffnet…",
    later: "Themen, Sprecherstimme, Instagram- oder TikTok-Name und eine zweite Sprache stellen Sie nach dem Abschluss in den Einstellungen ein.",
    existing: "Für diese E-Mail gibt es schon ein DentVideo-Konto. Melden Sie sich an, um weiterzumachen.",
    signIn: "Anmelden",
    edit: "Ändern",
    sampleCaption: "Ein echtes DentVideo-Beispiel, mit dem Namen Ihrer Praxis",
  },
  es: {
    title: "{name}: cinco vídeos para pacientes cada lunes",
    titleNoName: "Tu clínica: cinco vídeos para pacientes cada lunes",
    lead: "Vídeos cortos de educación para pacientes, narrados y subtitulados, con el nombre, el logo y los colores de tu clínica. Un software revisa cada guion por su exactitud clínica y por las normas de publicidad sanitaria de tu país antes de que lo veas. Tú apruebas cada vídeo y lo publicas desde tus propias cuentas.",
    gets: [
      "Cinco vídeos narrados y subtitulados cada lunes",
      "El nombre, el logo y los colores de tu clínica en cada vídeo",
      "Revisados según las normas de publicidad sanitaria de tu país",
      "No sale nada sin tu aprobación; publicas desde tus propias cuentas",
    ],
    treatments: "Tratamientos que ofreces",
    treatmentsHelp: "Solo se hacen vídeos sobre estos temas. Toca para añadir o quitar; puedes cambiarlos después.",
    logo: "Logo (opcional)",
    logoHelp: "Añádelo ahora para tenerlo en tus primeros vídeos. Puedes cambiarlo después en Ajustes.",
    logoChoose: "Elegir archivo del logo",
    logoChange: "Cambiar logo",
    account: "Tu cuenta",
    plan: "Tu plan",
    monthlyNote: "Pago mensual. Cancela cuando quieras.",
    submit: "Continuar al pago seguro",
    busy: "Creando tu cuenta…",
    codeTitle: "Último paso antes del pago",
    codeLead: "Hemos enviado un código de 6 cifras a {email}. Introdúcelo y se abre la página de pago seguro.",
    opening: "Abriendo la página de pago seguro…",
    later: "Los temas, la voz del narrador, tu usuario de Instagram o TikTok y un segundo idioma se ajustan en Ajustes después de suscribirte.",
    existing: "Este correo ya tiene una cuenta de DentVideo. Inicia sesión para continuar.",
    signIn: "Iniciar sesión",
    edit: "Cambiar",
    sampleCaption: "Un ejemplo real de DentVideo, con el nombre de tu clínica",
  },
  tr: {
    title: "{name}: her pazartesi beş hasta videosu",
    titleNoName: "Kliniğiniz: her pazartesi beş hasta videosu",
    lead: "Kliniğinizin adı, logosu ve renkleriyle, seslendirmeli ve altyazılı kısa hasta bilgilendirme videoları. Her metin, siz görmeden önce klinik doğruluk ve ülkenizin sağlık tanıtım kuralları açısından yazılımla kontrol edilir. Her videoyu siz onaylar, kendi hesaplarınızdan paylaşırsınız.",
    gets: [
      "Her pazartesi seslendirmeli ve altyazılı beş video",
      "Her videoda kliniğinizin adı, logosu ve renkleri",
      "Ülkenizin sağlık tanıtım kurallarına göre kontrol edilir",
      "Onayınız olmadan hiçbir şey yayınlanmaz; kendi hesaplarınızdan paylaşırsınız",
    ],
    treatments: "Sunduğunuz tedaviler",
    treatmentsHelp: "Videolar yalnızca bu konularda hazırlanır. Eklemek ya da çıkarmak için dokunun; sonra değiştirebilirsiniz.",
    logo: "Logo (isteğe bağlı)",
    logoHelp: "Şimdi eklerseniz ilk videolarınızda yer alır. Sonra Ayarlar'dan değiştirebilirsiniz.",
    logoChoose: "Logo dosyası seçin",
    logoChange: "Logoyu değiştirin",
    account: "Hesabınız",
    plan: "Paketiniz",
    monthlyNote: "Aylık ödeme. İstediğiniz zaman iptal edebilirsiniz.",
    submit: "Güvenli ödemeye geçin",
    busy: "Hesabınız oluşturuluyor…",
    codeTitle: "Ödemeden önce son adım",
    codeLead: "{email} adresine 6 haneli bir kod gönderdik. Kodu girin, güvenli ödeme sayfası açılsın.",
    opening: "Güvenli ödeme sayfası açılıyor…",
    later: "Konular, seslendirme sesi, Instagram ya da TikTok kullanıcı adı ve ikinci dil, abonelikten sonra Ayarlar'dan belirlenir.",
    existing: "Bu e-postayla zaten bir DentVideo hesabı var. Devam etmek için giriş yapın.",
    signIn: "Giriş yapın",
    edit: "Değiştir",
    sampleCaption: "Gerçek bir DentVideo örneği, kliniğinizin adıyla",
  },
  fr: {
    title: "{name} : cinq vidéos patients chaque lundi",
    titleNoName: "Votre cabinet : cinq vidéos patients chaque lundi",
    lead: "De courtes vidéos d'information patients, narrées et sous-titrées, avec le nom, le logo et les couleurs de votre cabinet. Chaque script est vérifié par logiciel pour son exactitude clinique et les règles de publicité en santé de votre pays avant que vous le voyiez. Vous validez chaque vidéo, puis la publiez depuis vos propres comptes.",
    gets: [
      "Cinq vidéos narrées et sous-titrées chaque lundi",
      "Le nom, le logo et les couleurs de votre cabinet sur chaque vidéo",
      "Vérifiées selon les règles de publicité en santé de votre pays",
      "Rien ne sort sans votre validation ; vous publiez depuis vos propres comptes",
    ],
    treatments: "Soins que vous proposez",
    treatmentsHelp: "Les vidéos ne portent que sur ces sujets. Touchez pour ajouter ou retirer ; modifiable plus tard.",
    logo: "Logo (facultatif)",
    logoHelp: "Ajoutez-le maintenant pour l'avoir sur vos premières vidéos. Modifiable plus tard dans les Réglages.",
    logoChoose: "Choisir le fichier du logo",
    logoChange: "Changer de logo",
    account: "Votre compte",
    plan: "Votre formule",
    monthlyNote: "Facturation mensuelle. Résiliable à tout moment.",
    submit: "Continuer vers le paiement sécurisé",
    busy: "Création de votre compte…",
    codeTitle: "Dernière étape avant le paiement",
    codeLead: "Nous avons envoyé un code à 6 chiffres à {email}. Saisissez-le et la page de paiement sécurisé s'ouvre.",
    opening: "Ouverture de la page de paiement sécurisé…",
    later: "Les sujets, la voix du narrateur, votre compte Instagram ou TikTok et une deuxième langue se règlent dans les Réglages après l'abonnement.",
    existing: "Cet e-mail a déjà un compte DentVideo. Connectez-vous pour continuer.",
    signIn: "Se connecter",
    edit: "Modifier",
    sampleCaption: "Un vrai exemple DentVideo, avec le nom de votre cabinet",
  },
  ja: {
    title: "{name}：毎週月曜日に患者さん向け動画を5本",
    titleNoName: "貴院へ：毎週月曜日に患者さん向け動画を5本",
    lead: "貴院の名前・ロゴ・色を入れた、ナレーションと字幕付きの短い患者さん向け説明動画です。どの台本も、お手元に届く前にソフトウェアで医学的な正確さと貴国の医療広告ルールを確認します。動画は1本ずつ承認していただき、貴院のアカウントから投稿します。",
    gets: [
      "毎週月曜日に、ナレーションと字幕付きの動画を5本",
      "すべての動画に貴院の名前・ロゴ・色",
      "貴国の医療広告ルールに沿って確認済み",
      "承認なしには何も公開されません。投稿は貴院のアカウントから",
    ],
    treatments: "提供している診療",
    treatmentsHelp: "動画はこれらのテーマでのみ作成します。タップで追加・削除でき、後から変更できます。",
    logo: "ロゴ（任意）",
    logoHelp: "今追加すると最初の動画から入ります。後から設定で変更できます。",
    logoChoose: "ロゴファイルを選択",
    logoChange: "ロゴを変更",
    account: "アカウント",
    plan: "プラン",
    monthlyNote: "月払い。いつでも解約できます。",
    submit: "安全なお支払いへ進む",
    busy: "アカウントを作成しています…",
    codeTitle: "お支払い前の最後のステップ",
    codeLead: "{email} に6桁のコードをお送りしました。入力すると安全なお支払いページが開きます。",
    opening: "安全なお支払いページを開いています…",
    later: "テーマ、ナレーターの声、InstagramまたはTikTokのアカウント名、第二言語は、ご契約後に設定で選べます。",
    existing: "このメールアドレスのDentVideoアカウントはすでにあります。続けるにはログインしてください。",
    signIn: "ログイン",
    edit: "変更",
    sampleCaption: "実際のDentVideoサンプル（貴院の名前入り）",
  },
  ar: {
    title: "{name}: خمسة فيديوهات للمرضى كل يوم اثنين",
    titleNoName: "عيادتكم: خمسة فيديوهات للمرضى كل يوم اثنين",
    lead: "فيديوهات قصيرة لتثقيف المرضى، بتعليق صوتي وترجمة نصية، تحمل اسم عيادتكم وشعارها وألوانها. يراجع برنامج كل نص من حيث الدقة السريرية وقواعد الإعلان الصحي في بلدكم قبل أن تروه. توافقون على كل فيديو، ثم تنشرونه من حساباتكم.",
    gets: [
      "خمسة فيديوهات بتعليق صوتي وترجمة نصية كل يوم اثنين",
      "اسم عيادتكم وشعارها وألوانها في كل فيديو",
      "مراجَعة وفق قواعد الإعلان الصحي في بلدكم",
      "لا يُنشر شيء دون موافقتكم، وتنشرون من حساباتكم",
    ],
    treatments: "العلاجات التي تقدمونها",
    treatmentsHelp: "لا تُصنع الفيديوهات إلا عن هذه المواضيع. المسوا للإضافة أو الإزالة، ويمكن تغييرها لاحقًا.",
    logo: "الشعار (اختياري)",
    logoHelp: "أضيفوه الآن ليظهر في أول فيديوهاتكم. يمكن تغييره لاحقًا من الإعدادات.",
    logoChoose: "اختيار ملف الشعار",
    logoChange: "تغيير الشعار",
    account: "حسابكم",
    plan: "باقتكم",
    monthlyNote: "دفع شهري. يمكنكم الإلغاء في أي وقت.",
    submit: "المتابعة إلى الدفع الآمن",
    busy: "جارٍ إنشاء حسابكم…",
    codeTitle: "الخطوة الأخيرة قبل الدفع",
    codeLead: "أرسلنا رمزًا من 6 أرقام إلى {email}. أدخلوه لتُفتح صفحة الدفع الآمن.",
    opening: "جارٍ فتح صفحة الدفع الآمن…",
    later: "تُضبط المواضيع وصوت الراوي واسم الحساب على إنستغرام أو تيك توك ولغة ثانية من الإعدادات بعد الاشتراك.",
    existing: "لهذا البريد حساب DentVideo بالفعل. سجّلوا الدخول للمتابعة.",
    signIn: "تسجيل الدخول",
    edit: "تعديل",
    sampleCaption: "نموذج حقيقي من DentVideo باسم عيادتكم",
  },
  pl: {
    title: "{name}: pięć filmów dla pacjentów w każdy poniedziałek",
    titleNoName: "Państwa gabinet: pięć filmów dla pacjentów w każdy poniedziałek",
    lead: "Krótkie filmy edukacyjne dla pacjentów, z lektorem i napisami, z nazwą, logo i kolorami gabinetu. Każdy scenariusz jest sprawdzany programowo pod kątem poprawności klinicznej i zasad reklamy w ochronie zdrowia w Państwa kraju, zanim go Państwo zobaczą. Każdy film Państwo zatwierdzają i publikują z własnych kont.",
    gets: [
      "Pięć filmów z lektorem i napisami w każdy poniedziałek",
      "Nazwa, logo i kolory gabinetu w każdym filmie",
      "Sprawdzone według zasad reklamy w ochronie zdrowia w Państwa kraju",
      "Nic nie wychodzi bez Państwa zgody; publikują Państwo z własnych kont",
    ],
    treatments: "Oferowane zabiegi",
    treatmentsHelp: "Filmy powstają tylko na te tematy. Dotknij, aby dodać lub usunąć; można to później zmienić.",
    logo: "Logo (opcjonalnie)",
    logoHelp: "Dodane teraz pojawi się w pierwszych filmach. Można je później zmienić w Ustawieniach.",
    logoChoose: "Wybierz plik z logo",
    logoChange: "Zmień logo",
    account: "Konto",
    plan: "Plan",
    monthlyNote: "Płatność miesięczna. Można zrezygnować w każdej chwili.",
    submit: "Przejdź do bezpiecznej płatności",
    busy: "Zakładamy konto…",
    codeTitle: "Ostatni krok przed płatnością",
    codeLead: "Wysłaliśmy 6-cyfrowy kod na adres {email}. Po jego wpisaniu otworzy się strona bezpiecznej płatności.",
    opening: "Otwieramy stronę bezpiecznej płatności…",
    later: "Tematy, głos lektora, nazwę konta na Instagramie lub TikToku i drugi język ustawia się w Ustawieniach po wykupieniu planu.",
    existing: "Ten adres ma już konto DentVideo. Prosimy się zalogować, aby kontynuować.",
    signIn: "Zaloguj się",
    edit: "Zmień",
    sampleCaption: "Prawdziwy przykład DentVideo, z nazwą gabinetu",
  },
};

export function fastStartText(locale: Locale): FastStartText {
  return FAST_START[locale] ?? FAST_START.en;
}
