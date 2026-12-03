import type { Locale } from "./dentvideo-locales";

/**
 * The site header's and footer's own words that no other module has. The
 * header's start button reuses the landing hero's button ("See it with your
 * logo", content/landing/*.ts hero.cta) through lib/dentvid/chrome-text.ts;
 * only the skip link, which keyboard and screen-reader visitors meet first on
 * every page, and the name of the footer's Instagram link (an icon, so its
 * words are only heard) need strings of their own.
 */
export const HEADER_TEXT: Record<Locale, { skip: string; instagram: string }> = {
  en: { skip: "Skip to content", instagram: "DentVideo on Instagram" },
  de: { skip: "Zum Inhalt springen", instagram: "DentVideo auf Instagram" },
  es: { skip: "Ir al contenido", instagram: "DentVideo en Instagram" },
  tr: { skip: "İçeriğe geç", instagram: "Instagram'da DentVideo" },
  fr: { skip: "Aller au contenu", instagram: "DentVideo sur Instagram" },
  ja: { skip: "本文へスキップ", instagram: "DentVideoのInstagram" },
  ar: { skip: "الانتقال إلى المحتوى", instagram: "DentVideo على إنستغرام" },
  pl: { skip: "Przejdź do treści", instagram: "DentVideo na Instagramie" },
};
