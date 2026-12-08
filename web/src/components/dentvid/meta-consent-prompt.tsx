"use client";

import { useEffect, useRef, useState } from "react";
import { writeMetaConsent } from "@/lib/dentvid/meta-ads";
import { writeMetaOptOut } from "@/lib/dentvid/meta-basis";
import { trackDv } from "@/lib/dentvid/events-client";
import { CONSENT_BUTTON, consentBarClass, useConsentLayout } from "./consent-layout";

/**
 * The Meta consent prompt. Loaded on demand by MetaPixel (meta-pixel.tsx)
 * only when the pixel is configured and the visit came from a Meta ad
 * (fbclid) with no answer yet, in the EU/EEA, the UK, Switzerland and
 * Türkiye or when the country is unknown (meta-client startMeta): Meta's
 * pixel sets cookies and sends data to Meta (PECR / ePrivacy, GDPR, KVKK
 * explicit consent for the transfer abroad). Elsewhere the pixel runs
 * without it (docs/ADS_TRACKING.md §9). Equal Accept / Decline; nothing from Meta
 * loads before Accept. Same look as the Google Ads prompt (ad-consent-prompt).
 */

/**
 * `title` + `short` are the first layer (always on screen, kept to a few lines
 * so the bar covers at most about a fifth of a phone screen and the hero's
 * button stays visible); `text` is the full notice behind "Details".
 */
type Copy = { title: string; short: string; details: string; text: string; accept: string; decline: string; privacy: string };

const COPY: Record<string, Copy> = {
  en: {
    title: "May we measure our Facebook and Instagram ads?",
    short: "Meta's pixel would set cookies and receive your email, hashed, when you sign up or subscribe. You can withdraw any time.",
    details: "Details",
    text: "If you allow it, Meta's pixel loads on this site and sets its cookies. Meta then learns which of our pages you visit and whether you sign up or subscribe; at those two steps we also send Meta your email address, hashed. Only to measure our ads. You can withdraw any time.",
    accept: "Accept",
    decline: "Decline",
    privacy: "Privacy",
  },
  de: {
    title: "Dürfen wir unsere Facebook- und Instagram-Anzeigen messen?",
    short: "Das Meta-Pixel setzt dann Cookies und erhält bei Registrierung oder Abo Ihre E-Mail-Adresse gehasht. Jederzeit widerrufbar.",
    details: "Details",
    text: "Wenn Sie zustimmen, wird das Meta-Pixel auf dieser Website geladen und setzt seine Cookies. Meta erfährt dann, welche unserer Seiten Sie aufrufen und ob Sie sich registrieren oder ein Abo abschließen; bei diesen beiden Schritten übermitteln wir Meta zusätzlich Ihre E-Mail-Adresse in gehashter Form. Nur zur Messung unserer Anzeigen. Sie können jederzeit widerrufen.",
    accept: "Akzeptieren",
    decline: "Ablehnen",
    privacy: "Datenschutz",
  },
  es: {
    title: "¿Podemos medir nuestros anuncios de Facebook e Instagram?",
    short: "El píxel de Meta guardaría cookies y recibiría tu correo cifrado con hash al registrarte o suscribirte. Puedes retirarlo cuando quieras.",
    details: "Detalles",
    text: "Si lo permites, el píxel de Meta se carga en este sitio y guarda sus cookies. Así Meta sabe qué páginas nuestras visitas y si te registras o te suscribes; en esos dos pasos también le enviamos tu correo electrónico cifrado con hash. Solo para medir nuestros anuncios. Puedes retirar tu permiso cuando quieras.",
    accept: "Aceptar",
    decline: "Rechazar",
    privacy: "Privacidad",
  },
  tr: {
    title: "Facebook ve Instagram reklamlarımızı ölçmemize izin verir misiniz?",
    short: "Meta pikseli çerez kaydeder; kayıt veya abonelikte e-postanız karma (hash) biçiminde yurt dışına (Meta'ya) aktarılır. İzni her zaman geri alabilirsiniz.",
    details: "Ayrıntılar",
    text: "İzin verirseniz Meta pikseli bu sitede yüklenir ve kendi çerezlerini kaydeder. Meta böylece hangi sayfalarımızı ziyaret ettiğinizi, kaydolup olmadığınızı veya abone olup olmadığınızı öğrenir; bu iki adımda e-posta adresinizi de karma (hash) biçiminde Meta'ya (yurt dışına) aktarırız. Yalnızca reklam ölçümü için. İzninizi istediğiniz zaman geri alabilirsiniz.",
    accept: "Kabul et",
    decline: "Reddet",
    privacy: "Gizlilik",
  },
  fr: {
    title: "Pouvons-nous mesurer nos publicités Facebook et Instagram ?",
    short: "Le pixel de Meta déposerait des cookies et recevrait votre e-mail haché à l'inscription ou à l'abonnement. Retrait possible à tout moment.",
    details: "Détails",
    text: "Si vous l'acceptez, le pixel de Meta se charge sur ce site et dépose ses cookies. Meta sait alors quelles pages vous consultez chez nous et si vous vous inscrivez ou vous abonnez ; à ces deux étapes, nous lui transmettons aussi votre adresse e-mail sous forme hachée. Uniquement pour mesurer nos annonces. Vous pouvez retirer votre accord à tout moment.",
    accept: "Accepter",
    decline: "Refuser",
    privacy: "Confidentialité",
  },
  ja: {
    title: "FacebookとInstagramの広告効果を計測してもよろしいですか？",
    short: "MetaピクセルがCookieを保存し、ご登録・ご契約時にはハッシュ化したメールアドレスをMetaに送信します。許可はいつでも取り消せます。",
    details: "詳細",
    text: "許可いただくと、このサイトでMetaピクセルが読み込まれ、MetaのCookieが保存されます。Metaは、当社のどのページをご覧になったか、ご登録やご契約をされたかを把握します。この2つの場面では、メールアドレスもハッシュ化した形でMetaに送信します。広告の効果測定のためだけに使います。許可はいつでも取り消せます。",
    accept: "許可する",
    decline: "許可しない",
    privacy: "プライバシー",
  },
  ar: {
    title: "هل تسمحون لنا بقياس إعلاناتنا على فيسبوك وإنستغرام؟",
    short: "سيحفظ بكسل Meta ملفات تعريف الارتباط ويتلقى بريدكم الإلكتروني بصيغة مُجزّأة عند التسجيل أو الاشتراك. يمكنكم سحب الموافقة في أي وقت.",
    details: "التفاصيل",
    text: "إذا سمحتم بذلك، يُحمَّل بكسل Meta على هذا الموقع ويحفظ ملفات تعريف الارتباط الخاصة به. وتعرف Meta حينها أي صفحاتنا زرتم وما إذا سجّلتم أو اشتركتم، وفي هاتين الخطوتين نرسل إليها أيضاً عنوان بريدكم الإلكتروني بصيغة مُجزّأة (hash). لقياس إعلاناتنا فقط. يمكنكم سحب الموافقة في أي وقت.",
    accept: "موافق",
    decline: "رفض",
    privacy: "الخصوصية",
  },
  pl: {
    title: "Czy możemy mierzyć skuteczność naszych reklam na Facebooku i Instagramie?",
    short: "Piksel Meta zapisze pliki cookie, a przy zakładaniu konta lub zakupie planu otrzyma Państwa e-mail w postaci zahashowanej. Zgodę można wycofać w każdej chwili.",
    details: "Szczegóły",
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
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  // Clear of the page's main button (consent-layout.ts); counted once settled, ours, not Meta's.
  const { layout, settled } = useConsentLayout(ref);
  const c = COPY[locale] ?? COPY.en;
  useEffect(() => {
    if (settled) trackDv("meta_consent_shown", { locale, props: { layout }, once: "meta-consent-shown" });
  }, [settled, layout, locale]);
  const answer = (yes: boolean) => {
    writeMetaConsent(yes ? "granted" : "denied");
    // A decline also switches Meta measurement off in this browser (dv-meta-optout), as the privacy page's
    // button does: it must not lapse with the 180-day answer and let the pixel load without a prompt later.
    if (!yes) writeMetaOptOut();
    trackDv("meta_consent_answered", { locale, props: { answer: yes ? "accepted" : "declined", layout }, once: "meta-consent-answered" });
    onAnswer(yes);
  };
  // Accept and Decline look and weigh the same.
  const btn = CONSENT_BUTTON;
  // dv-hit: a 44px tap around the small inline links; the 14px gap above the buttons keeps it off them.
  const link = "dv-hit text-dv-teal underline underline-offset-2";
  // A compact bar: at most about a fifth of a 390 × 844 phone screen in every language. The first layer
  // names Meta, the cookies, the hashed email and the withdrawal; "Details" opens the full notice.
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="false"
      aria-labelledby="dv-meta-consent-title"
      aria-describedby="dv-meta-consent-short"
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      data-meta-consent={layout}
      className={consentBarClass(layout)}
    >
      <p className="text-[0.8125rem] leading-snug text-dv-body">
        <strong id="dv-meta-consent-title" className="font-semibold text-dv-ink">
          {c.title}
        </strong>{" "}
        <span id="dv-meta-consent-short" className={layout === "compact" ? "sr-only" : undefined}>
          {c.short}
        </span>{" "}
        <span className="whitespace-nowrap">
          <button type="button" aria-expanded={open} aria-controls="dv-meta-consent-details" onClick={() => setOpen((o) => !o)} className={`${link} font-medium`} data-meta-consent-details>
            {c.details}
          </button>
          <span aria-hidden="true">&nbsp;·</span>
        </span>{" "}
        <a href={privacyHref(locale)} className={link}>
          {c.privacy}
        </a>
      </p>
      {open && (
        <p id="dv-meta-consent-details" className="mt-2 max-h-[30vh] overflow-y-auto text-[0.8125rem] leading-relaxed text-dv-body">
          {c.text}
        </p>
      )}
      <div className="mt-3.5 flex gap-2">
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
