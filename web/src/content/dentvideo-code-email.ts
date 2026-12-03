import type { Locale } from "./dentvideo-locales";

/**
 * "Continue your setup" in the sign-up code email (lib/dentvid/verify-email-message.ts).
 *
 * The code email goes out the moment the account is made, before the clinic
 * step. A dentist who signed up from an Instagram ad often stops there and
 * comes back later in Safari or on a computer, where nothing is signed in:
 * the email is their way back. The link opens /start?mode=signin in the
 * email's language. Signed out (another device or browser), that is the
 * sign-in form, and after it /start lands on the step the clinic reached
 * (lib/dentvid/onboarding.ts resolveStep: the clinic step, the preview, the
 * plans, or the app once it pays). Signed in, /start goes straight there.
 *
 * The code itself works for 15 minutes. The plan step asks for a new one by
 * itself when none is waiting (components/dentvid/verify-email.tsx, "send"
 * with onlyIfNone), so "we'll send you a new one" is what happens.
 *
 * Server only: email copy never ships to the browser (the code card's own
 * words in dentvideo-auth.ts are in the /start bundle).
 */
export type CodeEmailResume = {
  /** The line above the button. */
  line: string;
  /** The button. */
  button: string;
};

export const CODE_EMAIL_RESUME: Record<Locale, CodeEmailResume> = {
  en: {
    line: "Not finished yet? Pick up where you left off, on this device or another. If this code has expired by then, we'll send you a new one.",
    button: "Continue your setup",
  },
  de: {
    line: "Noch nicht fertig? Machen Sie dort weiter, wo Sie aufgehört haben, auf diesem oder einem anderen Gerät. Ist der Code bis dahin abgelaufen, schicken wir Ihnen einen neuen.",
    button: "Einrichtung fortsetzen",
  },
  es: {
    line: "¿Aún no has terminado? Sigue donde lo dejaste, en este dispositivo o en otro. Si para entonces el código ha caducado, te enviaremos uno nuevo.",
    button: "Continuar la configuración",
  },
  tr: {
    line: "Henüz bitirmediniz mi? Kaldığınız yerden bu cihazda ya da başka bir cihazda devam edin. Kodun süresi o zamana kadar dolarsa size yeni bir kod göndeririz.",
    button: "Kuruluma devam edin",
  },
  fr: {
    line: "Pas encore terminé ? Reprenez où vous en étiez, sur cet appareil ou un autre. Si le code a expiré d'ici là, nous vous en enverrons un nouveau.",
    button: "Continuer la configuration",
  },
  ja: {
    line: "まだ設定の途中でしたら、続きから再開できます（別の端末からでも可能です）。それまでにコードの有効期限が切れた場合は、新しいコードをお送りします。",
    button: "設定を続ける",
  },
  ar: {
    line: "لم تُكملوا الإعداد بعد؟ تابعوا من حيث توقفتم، على هذا الجهاز أو غيره. وإن انتهت صلاحية الرمز حتى ذلك الحين فسنرسل إليكم رمزاً جديداً.",
    button: "متابعة الإعداد",
  },
  pl: {
    line: "Konfiguracja nie jest jeszcze skończona? Można ją dokończyć w dowolnej chwili, na tym lub innym urządzeniu. Jeśli kod do tego czasu wygaśnie, wyślemy nowy.",
    button: "Kontynuuj konfigurację",
  },
};

/** Where "Continue your setup" goes: /start in sign-in mode, in the email's language (absolute; `base` like https://dentvideo.com). */
export function resumeSetupUrl(base: string, lang: string): string {
  const root = /^https:\/\//.test(base) ? base.replace(/\/+$/, "") : "https://dentvideo.com";
  return `${root}/start?mode=signin&lang=${encodeURIComponent(lang)}`;
}
