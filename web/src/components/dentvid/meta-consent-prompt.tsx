"use client";

import { useState } from "react";
import { writeMetaConsent } from "@/lib/dentvid/meta-ads";

/**
 * The Meta consent prompt. Loaded on demand by MetaPixel (meta-pixel.tsx)
 * only when the pixel is configured and the visit came from a Meta ad
 * (fbclid) with no answer yet. Shown in every country: Meta's pixel sets
 * cookies and sends data to Meta (PECR / ePrivacy, GDPR, KVKK explicit
 * consent for the transfer abroad). Equal Accept / Decline; nothing from Meta
 * loads before Accept. Same look as the Google Ads prompt (ad-consent-prompt).
 */

type Copy = { title: string; text: string; accept: string; decline: string; privacy: string };

const COPY: Record<string, Copy> = {
  en: {
    title: "May we measure our Facebook and Instagram ads?",
    text: "If you allow it, Meta's pixel loads on this site and sets its cookies. Meta then learns which of our pages you visit and whether you sign up or subscribe; at those two steps we also send Meta your email address, hashed. Only to measure our ads. You can withdraw any time.",
    accept: "Accept",
    decline: "Decline",
    privacy: "Privacy",
  },
  de: {
    title: "Dürfen wir unsere Facebook- und Instagram-Anzeigen messen?",
    text: "Wenn Sie zustimmen, wird das Meta-Pixel auf dieser Website geladen und setzt seine Cookies. Meta erfährt dann, welche unserer Seiten Sie aufrufen und ob Sie sich registrieren oder ein Abo abschließen; bei diesen beiden Schritten übermitteln wir Meta zusätzlich Ihre E-Mail-Adresse in gehashter Form. Nur zur Messung unserer Anzeigen. Sie können jederzeit widerrufen.",
    accept: "Akzeptieren",
    decline: "Ablehnen",
    privacy: "Datenschutz",
  },
  es: {
    title: "¿Podemos medir nuestros anuncios de Facebook e Instagram?",
    text: "Si lo permites, el píxel de Meta se carga en este sitio y guarda sus cookies. Así Meta sabe qué páginas nuestras visitas y si te registras o te suscribes; en esos dos pasos también le enviamos tu correo electrónico cifrado con hash. Solo para medir nuestros anuncios. Puedes retirar tu permiso cuando quieras.",
    accept: "Aceptar",
    decline: "Rechazar",
    privacy: "Privacidad",
  },
  tr: {
    title: "Facebook ve Instagram reklamlarımızı ölçmemize izin verir misiniz?",
    text: "İzin verirseniz Meta pikseli bu sitede yüklenir ve kendi çerezlerini kaydeder. Meta böylece hangi sayfalarımızı ziyaret ettiğinizi, kaydolup olmadığınızı veya abone olup olmadığınızı öğrenir; bu iki adımda e-posta adresinizi de karma (hash) biçiminde Meta'ya (yurt dışına) aktarırız. Yalnızca reklam ölçümü için. İzninizi istediğiniz zaman geri alabilirsiniz.",
    accept: "Kabul et",
    decline: "Reddet",
    privacy: "Gizlilik",
  },
  fr: {
    title: "Pouvons-nous mesurer nos publicités Facebook et Instagram ?",
    text: "Si vous l'acceptez, le pixel de Meta se charge sur ce site et dépose ses cookies. Meta sait alors quelles pages vous consultez chez nous et si vous vous inscrivez ou vous abonnez ; à ces deux étapes, nous lui transmettons aussi votre adresse e-mail sous forme hachée. Uniquement pour mesurer nos annonces. Vous pouvez retirer votre accord à tout moment.",
    accept: "Accepter",
    decline: "Refuser",
    privacy: "Confidentialité",
  },
  ja: {
    title: "FacebookとInstagramの広告効果を計測してもよろしいですか？",
    text: "許可いただくと、このサイトでMetaピクセルが読み込まれ、MetaのCookieが保存されます。Metaは、当社のどのページをご覧になったか、ご登録やご契約をされたかを把握します。この2つの場面では、メールアドレスもハッシュ化した形でMetaに送信します。広告の効果測定のためだけに使います。許可はいつでも取り消せます。",
    accept: "許可する",
    decline: "許可しない",
    privacy: "プライバシー",
  },
  ar: {
    title: "هل تسمحون لنا بقياس إعلاناتنا على فيسبوك وإنستغرام؟",
    text: "إذا سمحتم بذلك، يُحمَّل بكسل Meta على هذا الموقع ويحفظ ملفات تعريف الارتباط الخاصة به. وتعرف Meta حينها أي صفحاتنا زرتم وما إذا سجّلتم أو اشتركتم، وفي هاتين الخطوتين نرسل إليها أيضاً عنوان بريدكم الإلكتروني بصيغة مُجزّأة (hash). لقياس إعلاناتنا فقط. يمكنكم سحب الموافقة في أي وقت.",
    accept: "موافق",
    decline: "رفض",
    privacy: "الخصوصية",
  },
  pl: {
    title: "Czy możemy mierzyć skuteczność naszych reklam na Facebooku i Instagramie?",
    text: "Jeśli Państwo pozwolą, na tej stronie załaduje się piksel Meta i zapisze swoje pliki cookie. Meta dowie się wtedy, które nasze strony Państwo odwiedzają oraz czy zakładają Państwo konto lub wykupują plan; przy tych dwóch krokach przekażemy Meta także Państwa adres e-mail w postaci zahashowanej. Wyłącznie do pomiaru naszych reklam. Zgodę można w każdej chwili wycofać.",
    accept: "Akceptuję",
    decline: "Odrzucam",
    privacy: "Prywatność",
  },
};

export const META_CONSENT_LOCALES = Object.keys(COPY);
export const META_CONSENT_COPY = COPY;
/** The privacy policy's cookies section (legal-page.tsx ids s1, s2, …), which names Meta and holds the withdraw button. */
export const META_CONSENT_PRIVACY_SECTION = "s3";

function privacyHref(l: string): string {
  const p = window.location.pathname;
  const base = p === "/dentvideo" || p.startsWith("/dentvideo/") ? "/dentvideo" : "";
  return `${base}${l === "en" ? "" : `/${l}`}/privacy#${META_CONSENT_PRIVACY_SECTION}`;
}

function pageLocale(): string {
  const lang = (document.documentElement.lang || "").slice(0, 2).toLowerCase();
  if (lang in COPY) return lang;
  const seg = window.location.pathname.split("/").filter(Boolean);
  const first = seg[0] === "dentvideo" ? seg[1] : seg[0];
  return first && first in COPY ? first : "en";
}

export function MetaConsentPrompt({ onAnswer }: { onAnswer: (yes: boolean) => void }) {
  const [locale] = useState(pageLocale);
  const c = COPY[locale] ?? COPY.en;
  const answer = (yes: boolean) => {
    writeMetaConsent(yes ? "granted" : "denied");
    onAnswer(yes);
  };
  // Accept and Decline look and weigh the same.
  const btn =
    "inline-flex min-h-10 flex-1 items-center justify-center rounded-full bg-white px-4 text-sm font-semibold text-dv-ink ring-1 ring-dv-edge transition hover:bg-dv-sand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dv-teal";
  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="dv-meta-consent-title"
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      data-meta-consent
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md rounded-2xl bg-white p-4 shadow-lg ring-1 ring-dv-line sm:inset-x-auto sm:bottom-4 sm:end-4"
    >
      <p id="dv-meta-consent-title" className="text-[0.9375rem] font-semibold leading-snug text-dv-ink">
        {c.title}
      </p>
      <p className="mt-1 text-sm leading-relaxed text-dv-body">
        {c.text}{" "}
        <a href={privacyHref(locale)} className="text-dv-teal underline underline-offset-2">
          {c.privacy}
        </a>
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" className={btn} onClick={() => answer(true)} data-meta-consent-accept>
          {c.accept}
        </button>
        <button type="button" className={btn} onClick={() => answer(false)} data-meta-consent-decline>
          {c.decline}
        </button>
      </div>
    </div>
  );
}
