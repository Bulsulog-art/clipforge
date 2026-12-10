/**
 * Strings for account recovery: "forgot password", the reset email and the
 * page that sets a new password. Kept apart from dentvideo-app.ts so new site
 * languages can be added without touching the rest. Every site language has
 * its own entry (typed Record<Locale, …>; the parity test checks keys and
 * placeholders); only codes outside the site's languages fall back to English.
 * Tone per docs/MARKETS.md: です・ます for ja, plural أنتم for ar, "Państwo" for pl.
 */
import type { Locale } from "./dentvideo";

export type AuthCopy = {
  forgot: string;
  /** The eye button on the password field (aria-label). */
  showPassword: string;
  hidePassword: string;
  forgotTitle: string;
  forgotLead: string;
  sendLink: string;
  sent: string;
  backToSignIn: string;
  /** After sign-up, when signing in fails: never says whether the address already had an account. */
  signInFailedAfterSignup: string;
  /** Sign-up with an address that already has a login. */
  accountExists: string;
  /** Sign-up consent line (shown by default; DENTVIDEO_LEGAL_PAGES=off hides it); {terms} and {privacy} become links. */
  consent: string;
  termsLink: string;
  privacyLink: string;
  resetTitle: string;
  resetLead: string;
  newPassword: string;
  savePassword: string;
  saved: string;
  linkInvalid: string;
  tooShort: string;
  /** Liman refuses passwords over 72 bytes (lib/dentvid/password). */
  passwordTooLong: string;
  email: { subject: string; hello: string; body: string; button: string; ignore: string; footer: string };
};

const COPY: Record<Locale, AuthCopy> = {
  en: {
    forgot: "Forgot your password?",
    showPassword: "Show password",
    hidePassword: "Hide password",
    forgotTitle: "Reset your password",
    forgotLead: "Enter the email you signed up with. We'll send you a link to choose a new password.",
    sendLink: "Send the link",
    sent: "If an account exists for this email, the link is on its way. It works for one hour. Check your spam folder too.",
    backToSignIn: "Back to sign in",
    signInFailedAfterSignup: "We couldn't sign you in with this email and password. If you already have an account, sign in below or reset your password.",
    accountExists: "There is already an account with this email. Sign in below with your password. If you don't remember it, use “Forgot your password?” (we have also emailed a reset link to this address).",
    consent: "By creating an account, you agree to the {terms} and the {privacy}.",
    termsLink: "Terms of Service",
    privacyLink: "Privacy Policy",
    resetTitle: "Choose a new password",
    resetLead: "At least 8 characters. You'll be signed in right after.",
    newPassword: "New password",
    savePassword: "Save and continue",
    saved: "Password saved. Taking you to your clinic…",
    linkInvalid: "This link has expired or was already used. Ask for a new one.",
    tooShort: "Use at least 8 characters.",
    passwordTooLong: "Use at most 72 characters for the password (fewer with accented letters).",
    email: {
      subject: "Reset your DentVideo password",
      hello: "Hello,",
      body: "Someone asked to reset the password for this DentVideo account. Use the button below to choose a new one. The link works for one hour.",
      button: "Choose a new password",
      ignore: "If this wasn't you, you can ignore this email. Your password stays the same.",
      footer: "You get this email because a password reset was requested on dentvideo.com.",
    },
  },
  tr: {
    forgot: "Şifrenizi mi unuttunuz?",
    showPassword: "Şifreyi göster",
    hidePassword: "Şifreyi gizle",
    forgotTitle: "Şifrenizi sıfırlayın",
    forgotLead: "Kayıt olduğunuz e-postayı yazın. Yeni şifre belirlemeniz için bir bağlantı gönderelim.",
    sendLink: "Bağlantıyı gönder",
    sent: "Bu e-postayla bir hesap varsa bağlantı yolda. Bir saat geçerli, spam klasörünüze de bakın.",
    backToSignIn: "Girişe dön",
    signInFailedAfterSignup: "Bu e-posta ve şifreyle giriş yapamadık. Zaten bir hesabınız varsa aşağıdan giriş yapın ya da şifrenizi sıfırlayın.",
    accountExists: "Bu e-postayla zaten bir hesap var. Aşağıdan şifrenizle giriş yapın. Şifrenizi hatırlamıyorsanız “Şifrenizi mi unuttunuz?” bağlantısını kullanın; bu adrese bir sıfırlama bağlantısı da gönderdik.",
    consent: "Hesap oluşturarak {terms} ve {privacy} metinlerini kabul etmiş olursunuz.",
    termsLink: "Kullanım Koşulları",
    privacyLink: "Gizlilik Politikası",
    resetTitle: "Yeni şifrenizi belirleyin",
    resetLead: "En az 8 karakter. Hemen ardından giriş yapmış olacaksınız.",
    newPassword: "Yeni şifre",
    savePassword: "Kaydet ve devam et",
    saved: "Şifre kaydedildi. Kliniğinize yönlendiriliyorsunuz…",
    linkInvalid: "Bu bağlantının süresi dolmuş ya da daha önce kullanılmış. Yeni bir bağlantı isteyin.",
    tooShort: "En az 8 karakter kullanın.",
    passwordTooLong: "Şifre en fazla 72 karakter olabilir (Türkçe harflerle biraz daha az).",
    email: {
      subject: "DentVideo şifrenizi sıfırlayın",
      hello: "Merhaba,",
      body: "Bu DentVideo hesabı için şifre sıfırlama istendi. Yeni şifrenizi belirlemek için aşağıdaki düğmeyi kullanın. Bağlantı bir saat geçerlidir.",
      button: "Yeni şifre belirle",
      ignore: "Bu isteği siz yapmadıysanız bu e-postayı dikkate almayın. Şifreniz değişmez.",
      footer: "Bu e-postayı dentvideo.com üzerinde şifre sıfırlama istendiği için alıyorsunuz.",
    },
  },
  de: {
    forgot: "Passwort vergessen?",
    showPassword: "Passwort anzeigen",
    hidePassword: "Passwort verbergen",
    forgotTitle: "Passwort zurücksetzen",
    forgotLead: "Geben Sie die E-Mail-Adresse Ihres Kontos ein. Wir senden Ihnen einen Link, um ein neues Passwort festzulegen.",
    sendLink: "Link senden",
    sent: "Falls ein Konto mit dieser Adresse existiert, ist der Link unterwegs. Er gilt eine Stunde. Bitte prüfen Sie auch den Spam-Ordner.",
    backToSignIn: "Zurück zur Anmeldung",
    signInFailedAfterSignup: "Mit dieser E-Mail-Adresse und diesem Passwort konnten wir Sie nicht anmelden. Wenn Sie bereits ein Konto haben, melden Sie sich unten an oder setzen Sie Ihr Passwort zurück.",
    accountExists: "Mit dieser E-Mail-Adresse gibt es bereits ein Konto. Melden Sie sich unten mit Ihrem Passwort an. Falls Sie es vergessen haben, klicken Sie auf „Passwort vergessen?“ (wir haben Ihnen außerdem einen Link zum Zurücksetzen an diese Adresse geschickt).",
    consent: "Mit dem Anlegen eines Kontos stimmen Sie den {terms} und der {privacy} zu.",
    termsLink: "Nutzungsbedingungen",
    privacyLink: "Datenschutzerklärung",
    resetTitle: "Neues Passwort festlegen",
    resetLead: "Mindestens 8 Zeichen. Danach sind Sie direkt angemeldet.",
    newPassword: "Neues Passwort",
    savePassword: "Speichern und weiter",
    saved: "Passwort gespeichert. Sie werden zu Ihrer Praxis weitergeleitet …",
    linkInvalid: "Dieser Link ist abgelaufen oder wurde bereits verwendet. Fordern Sie einen neuen an.",
    tooShort: "Bitte mindestens 8 Zeichen verwenden.",
    passwordTooLong: "Das Passwort darf höchstens 72 Zeichen lang sein (mit Umlauten etwas weniger).",
    email: {
      subject: "Ihr DentVideo-Passwort zurücksetzen",
      hello: "Guten Tag,",
      body: "für dieses DentVideo-Konto wurde das Zurücksetzen des Passworts angefordert. Über die Schaltfläche unten legen Sie ein neues fest. Der Link gilt eine Stunde.",
      button: "Neues Passwort festlegen",
      ignore: "Falls Sie das nicht waren, können Sie diese E-Mail ignorieren. Ihr Passwort bleibt unverändert.",
      footer: "Sie erhalten diese E-Mail, weil auf dentvideo.com ein neues Passwort angefordert wurde.",
    },
  },
  es: {
    forgot: "¿Olvidaste tu contraseña?",
    showPassword: "Mostrar contraseña",
    hidePassword: "Ocultar contraseña",
    forgotTitle: "Restablece tu contraseña",
    forgotLead: "Escribe el correo con el que te registraste. Te enviaremos un enlace para elegir una contraseña nueva.",
    sendLink: "Enviar el enlace",
    sent: "Si existe una cuenta con este correo, el enlace va en camino. Es válido durante una hora; revisa también la carpeta de spam.",
    backToSignIn: "Volver a iniciar sesión",
    signInFailedAfterSignup: "No pudimos iniciar sesión con este correo y esta contraseña. Si ya tienes una cuenta, inicia sesión abajo o restablece tu contraseña.",
    accountExists: "Ya existe una cuenta con este correo. Inicia sesión abajo con tu contraseña. Si no la recuerdas, usa «¿Olvidaste tu contraseña?»; también te hemos enviado un enlace para restablecerla a este correo.",
    consent: "Al crear una cuenta, aceptas los {terms} y la {privacy}.",
    termsLink: "Términos del servicio",
    privacyLink: "Política de privacidad",
    resetTitle: "Elige una contraseña nueva",
    resetLead: "Mínimo 8 caracteres. Iniciarás sesión justo después.",
    newPassword: "Contraseña nueva",
    savePassword: "Guardar y continuar",
    saved: "Contraseña guardada. Te llevamos a tu clínica…",
    linkInvalid: "Este enlace ha caducado o ya se usó. Pide uno nuevo.",
    tooShort: "Usa al menos 8 caracteres.",
    passwordTooLong: "La contraseña puede tener como máximo 72 caracteres (algo menos con tildes).",
    email: {
      subject: "Restablece tu contraseña de DentVideo",
      hello: "Hola:",
      body: "Se ha pedido restablecer la contraseña de esta cuenta de DentVideo. Usa el botón de abajo para elegir una nueva. El enlace es válido durante una hora.",
      button: "Elegir contraseña nueva",
      ignore: "Si no fuiste tú, ignora este correo: tu contraseña no cambia.",
      footer: "Recibes este correo porque se pidió restablecer una contraseña en dentvideo.com.",
    },
  },
  fr: {
    forgot: "Mot de passe oublié ?",
    showPassword: "Afficher le mot de passe",
    hidePassword: "Masquer le mot de passe",
    forgotTitle: "Réinitialiser votre mot de passe",
    forgotLead: "Indiquez l'e-mail de votre compte. Nous vous enverrons un lien pour choisir un nouveau mot de passe.",
    sendLink: "Envoyer le lien",
    sent: "Si un compte existe pour cet e-mail, le lien est en route. Il est valable une heure, pensez à vérifier vos spams.",
    backToSignIn: "Retour à la connexion",
    signInFailedAfterSignup: "Nous n'avons pas pu vous connecter avec cet e-mail et ce mot de passe. Si vous avez déjà un compte, connectez-vous ci-dessous ou réinitialisez votre mot de passe.",
    accountExists: "Un compte existe déjà avec cet e-mail. Connectez-vous ci-dessous avec votre mot de passe. Si vous l'avez oublié, utilisez « Mot de passe oublié ? » : nous avons aussi envoyé un lien de réinitialisation à cette adresse.",
    consent: "En créant un compte, vous acceptez les {terms} et la {privacy}.",
    termsLink: "Conditions d'utilisation",
    privacyLink: "Politique de confidentialité",
    resetTitle: "Choisissez un nouveau mot de passe",
    resetLead: "Au moins 8 caractères. Vous serez connecté juste après.",
    newPassword: "Nouveau mot de passe",
    savePassword: "Enregistrer et continuer",
    saved: "Mot de passe enregistré. Redirection vers votre cabinet…",
    linkInvalid: "Ce lien a expiré ou a déjà été utilisé. Demandez-en un nouveau.",
    tooShort: "Utilisez au moins 8 caractères.",
    passwordTooLong: "Le mot de passe peut contenir au plus 72 caractères (un peu moins avec des accents).",
    email: {
      subject: "Réinitialisez votre mot de passe DentVideo",
      hello: "Bonjour,",
      body: "Une réinitialisation du mot de passe a été demandée pour ce compte DentVideo. Utilisez le bouton ci-dessous pour en choisir un nouveau. Le lien est valable une heure.",
      button: "Choisir un nouveau mot de passe",
      ignore: "Si ce n'était pas vous, ignorez simplement cet e-mail. Votre mot de passe ne change pas.",
      footer: "Vous recevez cet e-mail car une réinitialisation a été demandée sur dentvideo.com.",
    },
  },
  ja: {
    forgot: "パスワードをお忘れですか？",
    showPassword: "パスワードを表示",
    hidePassword: "パスワードを隠す",
    forgotTitle: "パスワードの再設定",
    forgotLead: "ご登録のメールアドレスを入力してください。新しいパスワードを設定するためのリンクをお送りします。",
    sendLink: "リンクを送信する",
    sent: "このメールアドレスのアカウントがある場合は、リンクをお送りしました。有効期限は1時間です。迷惑メールフォルダもご確認ください。",
    backToSignIn: "ログイン画面に戻る",
    signInFailedAfterSignup: "このメールアドレスとパスワードではログインできませんでした。すでにアカウントをお持ちの場合は、下からログインするか、パスワードを再設定してください。",
    accountExists: "このメールアドレスのアカウントはすでにあります。下からパスワードでログインしてください。パスワードをお忘れの場合は「パスワードをお忘れですか？」から再設定できます。このアドレスには再設定用のリンクもお送りしました。",
    consent: "アカウントを作成すると、{terms}と{privacy}に同意したものとみなされます。",
    termsLink: "利用規約",
    privacyLink: "プライバシーポリシー",
    resetTitle: "新しいパスワードの設定",
    resetLead: "8文字以上で設定してください。設定後、そのままログインできます。",
    newPassword: "新しいパスワード",
    savePassword: "保存して続ける",
    saved: "パスワードを保存しました。医院のページに移動しています…",
    linkInvalid: "このリンクは有効期限が切れているか、すでに使用されています。もう一度リンクをお申し込みください。",
    tooShort: "8文字以上で入力してください。",
    passwordTooLong: "パスワードは半角英数字72文字以内にしてください（日本語などの文字はもっと少なくなります）。",
    email: {
      subject: "DentVideoのパスワード再設定",
      hello: "DentVideoをご利用いただきありがとうございます。",
      body: "このDentVideoアカウントのパスワード再設定のお申し込みがありました。下のボタンから新しいパスワードを設定してください。リンクの有効期限は1時間です。",
      button: "新しいパスワードを設定する",
      ignore: "お心当たりがない場合は、このメールを破棄してください。パスワードは変更されません。",
      footer: "このメールは、dentvideo.com でパスワードの再設定が申し込まれたためお送りしています。",
    },
  },
  ar: {
    forgot: "نسيتم كلمة المرور؟",
    showPassword: "إظهار كلمة المرور",
    hidePassword: "إخفاء كلمة المرور",
    forgotTitle: "إعادة تعيين كلمة المرور",
    forgotLead: "أدخلوا البريد الإلكتروني الذي سجّلتم به، وسنرسل إليكم رابطاً لاختيار كلمة مرور جديدة.",
    sendLink: "إرسال الرابط",
    sent: "إن كان هناك حساب بهذا البريد الإلكتروني فالرابط في طريقه إليكم. يبقى صالحاً لمدة ساعة، ويُرجى التحقق من مجلد الرسائل غير المرغوب فيها أيضاً.",
    backToSignIn: "العودة إلى تسجيل الدخول",
    signInFailedAfterSignup: "تعذّر تسجيل دخولكم بهذا البريد الإلكتروني وكلمة المرور. إن كان لديكم حساب بالفعل، فسجّلوا الدخول أدناه أو أعيدوا تعيين كلمة المرور.",
    accountExists: "يوجد حساب بهذا البريد الإلكتروني بالفعل. سجّلوا الدخول أدناه بكلمة المرور. إن نسيتموها فاستخدموا «نسيتم كلمة المرور؟»، وقد أرسلنا أيضاً رابط إعادة التعيين إلى هذا العنوان.",
    consent: "بإنشاء حساب، توافقون على {terms} و{privacy}.",
    termsLink: "شروط الخدمة",
    privacyLink: "سياسة الخصوصية",
    resetTitle: "اختاروا كلمة مرور جديدة",
    resetLead: "8 أحرف على الأقل، وبعدها يتم تسجيل دخولكم مباشرة.",
    newPassword: "كلمة المرور الجديدة",
    savePassword: "حفظ ومتابعة",
    saved: "تم حفظ كلمة المرور. جارٍ نقلكم إلى صفحة عيادتكم…",
    linkInvalid: "انتهت صلاحية هذا الرابط أو سبق استخدامه. اطلبوا رابطاً جديداً.",
    tooShort: "استخدموا 8 أحرف على الأقل.",
    passwordTooLong: "يجب ألا تزيد كلمة المرور على 72 حرفاً لاتينياً (وأقل من ذلك بالحروف العربية).",
    email: {
      subject: "إعادة تعيين كلمة مرور DentVideo",
      hello: "مرحباً،",
      body: "طُلبت إعادة تعيين كلمة المرور لهذا الحساب على DentVideo. استخدموا الزر أدناه لاختيار كلمة مرور جديدة. يبقى الرابط صالحاً لمدة ساعة.",
      button: "اختيار كلمة مرور جديدة",
      ignore: "إن لم تطلبوا ذلك فتجاهلوا هذه الرسالة، ولن تتغير كلمة المرور.",
      footer: "تصلكم هذه الرسالة لأنه طُلبت إعادة تعيين كلمة المرور على dentvideo.com.",
    },
  },
  pl: {
    forgot: "Nie pamiętają Państwo hasła?",
    showPassword: "Pokaż hasło",
    hidePassword: "Ukryj hasło",
    forgotTitle: "Resetowanie hasła",
    forgotLead: "Prosimy podać adres e-mail użyty przy rejestracji. Wyślemy link do ustawienia nowego hasła.",
    sendLink: "Wyślij link",
    sent: "Jeśli istnieje konto z tym adresem, link jest już w drodze. Jest ważny przez godzinę. Prosimy sprawdzić też folder spam.",
    backToSignIn: "Wróć do logowania",
    signInFailedAfterSignup: "Nie udało się zalogować tym adresem e-mail i hasłem. Jeśli mają już Państwo konto, prosimy zalogować się poniżej lub zresetować hasło.",
    accountExists: "Konto z tym adresem e-mail już istnieje. Prosimy zalogować się poniżej hasłem. Jeśli go Państwo nie pamiętają, prosimy użyć opcji „Nie pamiętają Państwo hasła?” (na ten adres wysłaliśmy też link do zresetowania hasła).",
    consent: "Zakładając konto, akceptują Państwo {terms} oraz {privacy}.",
    termsLink: "Regulamin",
    privacyLink: "Politykę prywatności",
    resetTitle: "Ustawienie nowego hasła",
    resetLead: "Co najmniej 8 znaków. Zaraz potem nastąpi automatyczne logowanie.",
    newPassword: "Nowe hasło",
    savePassword: "Zapisz i przejdź dalej",
    saved: "Hasło zapisane. Przechodzimy do Państwa gabinetu…",
    linkInvalid: "Ten link wygasł lub został już użyty. Prosimy poprosić o nowy.",
    tooShort: "Hasło musi mieć co najmniej 8 znaków.",
    passwordTooLong: "Hasło może mieć najwyżej 72 znaki (z polskimi znakami nieco mniej).",
    email: {
      subject: "Reset hasła do DentVideo",
      hello: "Dzień dobry,",
      body: "otrzymaliśmy prośbę o zresetowanie hasła do tego konta DentVideo. Nowe hasło można ustawić przyciskiem poniżej. Link jest ważny przez godzinę.",
      button: "Ustaw nowe hasło",
      ignore: "Jeśli to nie Państwo wysłali tę prośbę, wystarczy zignorować tę wiadomość. Hasło pozostanie bez zmian.",
      footer: "Otrzymują Państwo tę wiadomość, ponieważ na dentvideo.com poproszono o zresetowanie hasła.",
    },
  },
};

export const AUTH_LANGUAGES = Object.keys(COPY) as Locale[];
export const AUTH_COPY: Readonly<Record<Locale, AuthCopy>> = COPY;

export function authText(locale: string | undefined | null): AuthCopy {
  return (COPY as Record<string, AuthCopy>)[(locale ?? "en").slice(0, 2)] ?? COPY.en;
}

// ---------------------------------------------------------------------------
// Email ownership: the 6-digit code after sign-up (lib/dentvid/verify-email).
// Every site language has its own entry — the parity test checks the keys and
// placeholders match English. {email}, {n}, {s} and {code} are filled in by fmtAuth.

export type VerifyCopy = {
  title: string;
  /** {email} */
  lead: string;
  /** {email}. Right after sign-up (the clinic step), where the code can wait: "now, or later, before you choose a plan". */
  leadEarly: string;
  /** The button that puts the early card away. */
  later: string;
  /** Confirmed on the clinic step (no plans on that screen to point at). */
  doneEarly: string;
  codeLabel: string;
  codeHint: string;
  submit: string;
  checking: string;
  resend: string;
  /** {s} seconds */
  resendIn: string;
  /** {email} */
  resent: string;
  changeEmail: string;
  newEmailLabel: string;
  saveEmail: string;
  cancel: string;
  done: string;
  /** {n} tries left */
  wrong: string;
  expired: string;
  locked: string;
  none: string;
  malformed: string;
  emailTaken: string;
  /** "Change email" on a login another app on Liman also uses. */
  sharedLogin: string;
  failed: string;
  checkoutBlocked: string;
  email: {
    /** {code} */
    subject: string;
    /** The big line at the top of the email. */
    title: string;
    hello: string;
    body: string;
    expires: string;
    ignore: string;
    footer: string;
  };
};

const VERIFY: Record<Locale, VerifyCopy> = {
  en: {
    title: "Confirm your email",
    lead: "We sent a 6-digit code to {email}. Enter it to choose your plan.",
    leadEarly: "We sent a 6-digit code to {email}. Enter it now, or later, before you choose a plan.",
    later: "I'll do this later",
    doneEarly: "Email confirmed.",
    codeLabel: "6-digit code",
    codeHint: "Can't find it? Check your spam folder. The code works for 15 minutes.",
    submit: "Confirm",
    checking: "Checking…",
    resend: "Send a new code",
    resendIn: "New code in {s} s",
    resent: "A new code is on its way to {email}.",
    changeEmail: "Change email",
    newEmailLabel: "Your email address",
    saveEmail: "Send the code here",
    cancel: "Cancel",
    done: "Email confirmed. Choose your plan below.",
    wrong: "That code doesn't match. {n} tries left.",
    expired: "This code has expired. Send a new one.",
    locked: "Too many wrong tries. Send a new code.",
    none: "No code is waiting for this address. Send a new one.",
    malformed: "Enter the 6 digits from the email.",
    emailTaken: "Another account already uses this email.",
    sharedLogin: "This email is also your login for another app, so it can't be changed here. Enter the code we sent to it.",
    failed: "That didn't work. Please try again in a moment.",
    checkoutBlocked: "Please confirm your email first: enter the 6-digit code we sent you.",
    email: {
      subject: "Your DentVideo verification code: {code}",
      title: "Confirm your email address",
      hello: "Hello,",
      body: "Enter this code on dentvideo.com to confirm your email address:",
      expires: "The code works for 15 minutes.",
      ignore: "If you didn't create a DentVideo account, you can ignore this email. We won't send you anything else.",
      footer: "You get this email because this address was used to sign up on dentvideo.com.",
    },
  },
  de: {
    title: "E-Mail-Adresse bestätigen",
    lead: "Wir haben einen 6-stelligen Code an {email} gesendet. Geben Sie ihn ein, um Ihren Tarif zu wählen.",
    leadEarly: "Wir haben einen 6-stelligen Code an {email} gesendet. Geben Sie ihn jetzt ein oder später, bevor Sie Ihren Tarif wählen.",
    later: "Später",
    doneEarly: "E-Mail-Adresse bestätigt.",
    codeLabel: "6-stelliger Code",
    codeHint: "Nicht gefunden? Bitte prüfen Sie den Spam-Ordner. Der Code gilt 15 Minuten.",
    submit: "Bestätigen",
    checking: "Wird geprüft …",
    resend: "Neuen Code senden",
    resendIn: "Neuer Code in {s} s",
    resent: "Ein neuer Code ist unterwegs an {email}.",
    changeEmail: "E-Mail-Adresse ändern",
    newEmailLabel: "Ihre E-Mail-Adresse",
    saveEmail: "Code an diese Adresse senden",
    cancel: "Abbrechen",
    done: "E-Mail-Adresse bestätigt. Wählen Sie unten Ihren Tarif.",
    wrong: "Der Code stimmt nicht. Noch {n} Versuche.",
    expired: "Dieser Code ist abgelaufen. Fordern Sie einen neuen an.",
    locked: "Zu viele falsche Versuche. Fordern Sie einen neuen Code an.",
    none: "Für diese Adresse liegt kein Code vor. Fordern Sie einen neuen an.",
    malformed: "Geben Sie die 6 Ziffern aus der E-Mail ein.",
    emailTaken: "Diese E-Mail-Adresse wird bereits von einem anderen Konto verwendet.",
    sharedLogin: "Diese E-Mail-Adresse ist auch Ihr Login für eine andere App und kann hier nicht geändert werden. Geben Sie den Code ein, den wir an sie geschickt haben.",
    failed: "Das hat nicht geklappt. Bitte versuchen Sie es gleich noch einmal.",
    checkoutBlocked: "Bitte bestätigen Sie zuerst Ihre E-Mail-Adresse: Geben Sie den 6-stelligen Code ein, den wir Ihnen gesendet haben.",
    email: {
      subject: "Ihr DentVideo-Bestätigungscode: {code}",
      title: "Bestätigen Sie Ihre E-Mail-Adresse",
      hello: "Guten Tag,",
      body: "geben Sie diesen Code auf dentvideo.com ein, um Ihre E-Mail-Adresse zu bestätigen:",
      expires: "Der Code gilt 15 Minuten.",
      ignore: "Falls Sie kein DentVideo-Konto angelegt haben, können Sie diese E-Mail ignorieren. Sie erhalten dann keine weiteren Nachrichten.",
      footer: "Sie erhalten diese E-Mail, weil diese Adresse auf dentvideo.com für eine Registrierung verwendet wurde.",
    },
  },
  es: {
    title: "Confirma tu correo",
    lead: "Hemos enviado un código de 6 dígitos a {email}. Escríbelo para elegir tu plan.",
    leadEarly: "Hemos enviado un código de 6 dígitos a {email}. Escríbelo ahora o más tarde, antes de elegir tu plan.",
    later: "Más tarde",
    doneEarly: "Correo confirmado.",
    codeLabel: "Código de 6 dígitos",
    codeHint: "¿No lo encuentras? Revisa la carpeta de spam. El código es válido durante 15 minutos.",
    submit: "Confirmar",
    checking: "Comprobando…",
    resend: "Enviar un código nuevo",
    resendIn: "Código nuevo en {s} s",
    resent: "Un código nuevo va de camino a {email}.",
    changeEmail: "Cambiar el correo",
    newEmailLabel: "Tu correo electrónico",
    saveEmail: "Enviar el código aquí",
    cancel: "Cancelar",
    done: "Correo confirmado. Elige tu plan abajo.",
    wrong: "Ese código no coincide. Te quedan {n} intentos.",
    expired: "Este código ha caducado. Pide uno nuevo.",
    locked: "Demasiados intentos fallidos. Pide un código nuevo.",
    none: "No hay ningún código pendiente para este correo. Pide uno nuevo.",
    malformed: "Escribe los 6 dígitos del correo.",
    emailTaken: "Otra cuenta ya usa este correo.",
    sharedLogin: "Este correo también es tu acceso a otra aplicación, así que no se puede cambiar aquí. Escribe el código que te enviamos.",
    failed: "No ha funcionado. Inténtalo de nuevo en un momento.",
    checkoutBlocked: "Primero confirma tu correo: escribe el código de 6 dígitos que te hemos enviado.",
    email: {
      subject: "Tu código de verificación de DentVideo: {code}",
      title: "Confirma tu correo electrónico",
      hello: "Hola:",
      body: "Escribe este código en dentvideo.com para confirmar tu correo electrónico:",
      expires: "El código es válido durante 15 minutos.",
      ignore: "Si no has creado una cuenta de DentVideo, ignora este correo: no volverás a recibir nada.",
      footer: "Recibes este correo porque esta dirección se usó para registrarse en dentvideo.com.",
    },
  },
  tr: {
    title: "E-postanızı doğrulayın",
    lead: "{email} adresine 6 haneli bir kod gönderdik. Planınızı seçmek için kodu girin.",
    leadEarly: "{email} adresine 6 haneli bir kod gönderdik. Kodu şimdi ya da daha sonra, plan seçmeden önce girebilirsiniz.",
    later: "Daha sonra",
    doneEarly: "E-posta doğrulandı.",
    codeLabel: "6 haneli kod",
    codeHint: "Bulamadınız mı? Spam klasörünüze bakın. Kod 15 dakika geçerlidir.",
    submit: "Doğrula",
    checking: "Kontrol ediliyor…",
    resend: "Yeni kod gönder",
    resendIn: "{s} sn sonra yeni kod",
    resent: "Yeni kod {email} adresine gönderiliyor.",
    changeEmail: "E-postayı değiştir",
    newEmailLabel: "E-posta adresiniz",
    saveEmail: "Kodu bu adrese gönder",
    cancel: "Vazgeç",
    done: "E-posta doğrulandı. Aşağıdan planınızı seçin.",
    wrong: "Kod eşleşmiyor. {n} deneme hakkınız kaldı.",
    expired: "Bu kodun süresi doldu. Yeni bir kod isteyin.",
    locked: "Çok fazla hatalı deneme. Yeni bir kod isteyin.",
    none: "Bu adres için bekleyen bir kod yok. Yeni bir kod isteyin.",
    malformed: "E-postadaki 6 haneyi girin.",
    emailTaken: "Bu e-posta başka bir hesapta kullanılıyor.",
    sharedLogin: "Bu e-posta başka bir uygulamada da giriş adresiniz olduğu için burada değiştirilemez. Bu adrese gönderdiğimiz kodu girin.",
    failed: "Olmadı. Lütfen biraz sonra tekrar deneyin.",
    checkoutBlocked: "Önce e-postanızı doğrulayın: size gönderdiğimiz 6 haneli kodu girin.",
    email: {
      subject: "DentVideo doğrulama kodunuz: {code}",
      title: "E-posta adresinizi doğrulayın",
      hello: "Merhaba,",
      body: "E-posta adresinizi doğrulamak için bu kodu dentvideo.com'da girin:",
      expires: "Kod 15 dakika geçerlidir.",
      ignore: "DentVideo hesabı oluşturmadıysanız bu e-postayı dikkate almayın. Size başka e-posta gönderilmez.",
      footer: "Bu e-postayı, bu adres dentvideo.com'da kayıt için kullanıldığı için alıyorsunuz.",
    },
  },
  fr: {
    title: "Confirmez votre e-mail",
    lead: "Nous avons envoyé un code à 6 chiffres à {email}. Saisissez-le pour choisir votre formule.",
    leadEarly: "Nous avons envoyé un code à 6 chiffres à {email}. Saisissez-le maintenant ou plus tard, avant de choisir votre formule.",
    later: "Plus tard",
    doneEarly: "E-mail confirmé.",
    codeLabel: "Code à 6 chiffres",
    codeHint: "Introuvable ? Vérifiez vos spams. Le code est valable 15 minutes.",
    submit: "Confirmer",
    checking: "Vérification…",
    resend: "Envoyer un nouveau code",
    resendIn: "Nouveau code dans {s} s",
    resent: "Un nouveau code est en route vers {email}.",
    changeEmail: "Changer d'e-mail",
    newEmailLabel: "Votre adresse e-mail",
    saveEmail: "Envoyer le code ici",
    cancel: "Annuler",
    done: "E-mail confirmé. Choisissez votre formule ci-dessous.",
    wrong: "Ce code ne correspond pas. Encore {n} essais.",
    expired: "Ce code a expiré. Demandez-en un nouveau.",
    locked: "Trop d'essais erronés. Demandez un nouveau code.",
    none: "Aucun code en attente pour cette adresse. Demandez-en un nouveau.",
    malformed: "Saisissez les 6 chiffres reçus par e-mail.",
    emailTaken: "Un autre compte utilise déjà cet e-mail.",
    sharedLogin: "Cet e-mail sert aussi d'identifiant pour une autre application : il ne peut pas être modifié ici. Saisissez le code que nous y avons envoyé.",
    failed: "Cela n'a pas fonctionné. Réessayez dans un instant.",
    checkoutBlocked: "Confirmez d'abord votre e-mail : saisissez le code à 6 chiffres que nous vous avons envoyé.",
    email: {
      subject: "Votre code de vérification DentVideo : {code}",
      title: "Confirmez votre adresse e-mail",
      hello: "Bonjour,",
      body: "Saisissez ce code sur dentvideo.com pour confirmer votre adresse e-mail :",
      expires: "Le code est valable 15 minutes.",
      ignore: "Si vous n'avez pas créé de compte DentVideo, ignorez simplement cet e-mail. Vous ne recevrez rien d'autre.",
      footer: "Vous recevez cet e-mail car cette adresse a servi à créer un compte sur dentvideo.com.",
    },
  },
  ja: {
    title: "メールアドレスの確認",
    lead: "{email} に6桁の確認コードをお送りしました。コードを入力すると、プランを選べます。",
    leadEarly: "{email} に6桁の確認コードをお送りしました。今すぐ、またはプランを選ぶ前にご入力ください。",
    later: "あとで",
    doneEarly: "メールアドレスを確認しました。",
    codeLabel: "6桁の確認コード",
    codeHint: "見つからない場合は迷惑メールフォルダをご確認ください。コードの有効期限は15分です。",
    submit: "確認する",
    checking: "確認中…",
    resend: "コードを再送する",
    resendIn: "{s}秒後に再送できます",
    resent: "{email} に新しいコードをお送りしました。",
    changeEmail: "メールアドレスを変更",
    newEmailLabel: "メールアドレス",
    saveEmail: "このアドレスに送る",
    cancel: "キャンセル",
    done: "メールアドレスを確認しました。下からプランをお選びください。",
    wrong: "コードが一致しません。あと{n}回入力できます。",
    expired: "このコードは有効期限が切れています。新しいコードをお送りください。",
    locked: "入力の誤りが多すぎます。新しいコードをお送りください。",
    none: "このアドレスに有効なコードがありません。新しいコードをお送りください。",
    malformed: "メールに記載の6桁の数字を入力してください。",
    emailTaken: "このメールアドレスは別のアカウントで使われています。",
    sharedLogin: "このメールアドレスは別のアプリのログインにも使われているため、ここでは変更できません。お送りしたコードを入力してください。",
    failed: "うまくいきませんでした。少し時間をおいて、もう一度お試しください。",
    checkoutBlocked: "先にメールアドレスの確認をお願いします。お送りした6桁のコードを入力してください。",
    email: {
      subject: "DentVideoの確認コード：{code}",
      title: "メールアドレスの確認",
      hello: "DentVideoをご利用いただきありがとうございます。",
      body: "dentvideo.com で次のコードを入力し、メールアドレスの確認を完了してください。",
      expires: "このコードの有効期限は15分です。",
      ignore: "DentVideoのアカウントを作成した覚えがない場合は、このメールを破棄してください。今後メールが届くことはありません。",
      footer: "このメールは、dentvideo.com の登録にこのアドレスが使われたためお送りしています。",
    },
  },
  ar: {
    title: "أكّدوا بريدكم الإلكتروني",
    lead: "أرسلنا رمزاً من 6 أرقام إلى {email}. أدخلوه لاختيار باقتكم.",
    leadEarly: "أرسلنا رمزاً من 6 أرقام إلى {email}. أدخلوه الآن أو لاحقاً قبل اختيار باقتكم.",
    later: "لاحقاً",
    doneEarly: "تم تأكيد البريد الإلكتروني.",
    codeLabel: "الرمز المكوّن من 6 أرقام",
    codeHint: "لم تجدوه؟ تحقّقوا من مجلد الرسائل غير المرغوب فيها. الرمز صالح لمدة 15 دقيقة.",
    submit: "تأكيد",
    checking: "جارٍ التحقق…",
    resend: "إرسال رمز جديد",
    resendIn: "رمز جديد بعد {s} ث",
    resent: "رمز جديد في طريقه إلى {email}.",
    changeEmail: "تغيير البريد الإلكتروني",
    newEmailLabel: "بريدكم الإلكتروني",
    saveEmail: "أرسلوا الرمز إلى هذا العنوان",
    cancel: "إلغاء",
    done: "تم تأكيد البريد الإلكتروني. اختاروا باقتكم أدناه.",
    wrong: "الرمز غير صحيح. المحاولات المتبقية: {n}.",
    expired: "انتهت صلاحية هذا الرمز. اطلبوا رمزاً جديداً.",
    locked: "محاولات خاطئة كثيرة. اطلبوا رمزاً جديداً.",
    none: "لا يوجد رمز بانتظار هذا العنوان. اطلبوا رمزاً جديداً.",
    malformed: "أدخلوا الأرقام الستة الواردة في الرسالة.",
    emailTaken: "هذا البريد الإلكتروني مستخدم في حساب آخر.",
    sharedLogin: "هذا البريد هو أيضاً بيانات دخولكم إلى تطبيق آخر، لذا لا يمكن تغييره هنا. أدخلوا الرمز الذي أرسلناه إليه.",
    failed: "لم ينجح ذلك. يُرجى المحاولة مجدداً بعد قليل.",
    checkoutBlocked: "يُرجى تأكيد بريدكم الإلكتروني أولاً: أدخلوا الرمز المكوّن من 6 أرقام الذي أرسلناه إليكم.",
    email: {
      subject: "رمز التحقق من DentVideo: {code}",
      title: "تأكيد بريدكم الإلكتروني",
      hello: "مرحباً،",
      body: "أدخلوا هذا الرمز على dentvideo.com لتأكيد بريدكم الإلكتروني:",
      expires: "الرمز صالح لمدة 15 دقيقة.",
      ignore: "إن لم تُنشئوا حساباً على DentVideo فتجاهلوا هذه الرسالة، ولن تصلكم رسائل أخرى.",
      footer: "تصلكم هذه الرسالة لأن هذا العنوان استُخدم للتسجيل على dentvideo.com.",
    },
  },
  pl: {
    title: "Potwierdzenie adresu e-mail",
    lead: "Wysłaliśmy 6-cyfrowy kod na adres {email}. Prosimy go wpisać, aby wybrać plan.",
    leadEarly: "Wysłaliśmy 6-cyfrowy kod na adres {email}. Można go wpisać teraz lub później, przed wyborem planu.",
    later: "Później",
    doneEarly: "Adres e-mail potwierdzony.",
    codeLabel: "6-cyfrowy kod",
    codeHint: "Nie ma go w skrzynce? Prosimy sprawdzić folder spam. Kod jest ważny przez 15 minut.",
    submit: "Potwierdź",
    checking: "Sprawdzanie…",
    resend: "Wyślij nowy kod",
    resendIn: "Nowy kod za {s} s",
    resent: "Nowy kod jest w drodze na adres {email}.",
    changeEmail: "Zmień adres e-mail",
    newEmailLabel: "Adres e-mail",
    saveEmail: "Wyślij kod na ten adres",
    cancel: "Anuluj",
    done: "Adres e-mail potwierdzony. Plan można wybrać poniżej.",
    wrong: "Kod się nie zgadza. Pozostałe próby: {n}.",
    expired: "Ten kod wygasł. Prosimy poprosić o nowy.",
    locked: "Zbyt wiele błędnych prób. Prosimy poprosić o nowy kod.",
    none: "Dla tego adresu nie czeka żaden kod. Prosimy poprosić o nowy.",
    malformed: "Prosimy wpisać 6 cyfr z wiadomości e-mail.",
    emailTaken: "Ten adres e-mail jest już używany przez inne konto.",
    sharedLogin: "Ten adres e-mail jest też loginem do innej aplikacji, więc nie można go tu zmienić. Prosimy wpisać kod, który na niego wysłaliśmy.",
    failed: "Nie udało się. Prosimy spróbować ponownie za chwilę.",
    checkoutBlocked: "Prosimy najpierw potwierdzić adres e-mail. Wystarczy wpisać 6-cyfrowy kod, który wysłaliśmy.",
    email: {
      subject: "Kod weryfikacyjny DentVideo: {code}",
      title: "Potwierdzenie adresu e-mail",
      hello: "Dzień dobry,",
      body: "prosimy wpisać ten kod na dentvideo.com, aby potwierdzić adres e-mail:",
      expires: "Kod jest ważny przez 15 minut.",
      ignore: "Jeśli nie zakładali Państwo konta w DentVideo, wystarczy zignorować tę wiadomość. Nie wyślemy niczego więcej.",
      footer: "Otrzymują Państwo tę wiadomość, ponieważ ten adres został użyty do rejestracji na dentvideo.com.",
    },
  },
};

export const VERIFY_COPY: Readonly<Record<Locale, VerifyCopy>> = VERIFY;

export function verifyText(locale: string | undefined | null): VerifyCopy {
  return (VERIFY as Record<string, VerifyCopy>)[(locale ?? "en").slice(0, 2)] ?? VERIFY.en;
}

/** "{email}" → value. Placeholders without a value stay as they are. */
export function fmtAuth(s: string, vars: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
