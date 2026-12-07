import type { Locale } from "./dentvideo-locales";
import { asLocale } from "@/lib/dentvid/locale";

/**
 * A DentVideo page that could not be shown (app/dentvideo/error.tsx). Before, a failed page fell through
 * to the root's English "Something went wrong", whatever the clinic's language. Same forms of address as
 * the app. The support address follows the body.
 */
export type ErrorPageText = { title: string; body: string; retry: string };

export const ERROR_PAGE_TEXT: Record<Locale, ErrorPageText> = {
  en: { title: "Something went wrong", body: "This page could not be loaded. Please try again. If it keeps happening, write to us:", retry: "Try again" },
  de: { title: "Etwas ist schiefgelaufen", body: "Die Seite konnte nicht geladen werden. Bitte versuchen Sie es erneut. Wenn das weiter passiert, schreiben Sie uns:", retry: "Erneut versuchen" },
  es: { title: "Algo ha salido mal", body: "No se ha podido cargar la página. Inténtalo de nuevo. Si sigue ocurriendo, escríbenos:", retry: "Reintentar" },
  tr: { title: "Bir sorun oluştu", body: "Sayfa yüklenemedi. Lütfen tekrar deneyin. Sorun devam ederse bize yazın:", retry: "Tekrar dene" },
  fr: { title: "Une erreur s'est produite", body: "La page n'a pas pu être chargée. Veuillez réessayer. Si le problème persiste, écrivez-nous :", retry: "Réessayer" },
  ja: { title: "問題が発生しました", body: "ページを読み込めませんでした。もう一度お試しください。解決しない場合は、こちらまでご連絡ください：", retry: "もう一度試す" },
  ar: { title: "حدث خطأ ما", body: "تعذّر تحميل الصفحة. يُرجى المحاولة مرة أخرى. إذا استمرت المشكلة، راسلونا:", retry: "إعادة المحاولة" },
  pl: { title: "Coś poszło nie tak", body: "Nie udało się wczytać strony. Prosimy spróbować ponownie. Jeśli problem się powtarza, prosimy napisać do nas:", retry: "Spróbuj ponownie" },
};

/**
 * The language to say it in: the one on <html> when a page or the app's header set one; on a first load
 * that failed (<html> still says "en" for an app address) the visitor's remembered language.
 */
export function errorPageLocale(htmlLang: string | null | undefined, remembered: string | null | undefined): Locale {
  const page = asLocale(htmlLang);
  return page && page !== "en" ? page : (asLocale(remembered) ?? page ?? "en");
}
