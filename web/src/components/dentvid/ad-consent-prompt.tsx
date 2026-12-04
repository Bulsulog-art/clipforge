"use client";

import { useEffect, useRef, useState } from "react";
import { fetchDvGeo } from "@/lib/dentvid/geo-client";
import { clickFrom, declineAdClick, declinedInTab, readAdClick, storeAdClick, type ClickType } from "@/lib/dentvid/ad-click";
import { isInternalBrowser } from "@/lib/dentvid/internal-flag";
import { CONSENT_BUTTON, consentBarClass, useConsentLayout } from "./consent-layout";

/**
 * The Google Ads click id and its consent prompt. Loaded on demand by
 * AdCapture (ad-consent.tsx) only when the URL carries a gclid / gbraid /
 * wbraid, so organic visitors never download it.
 *
 * The prompt names the recipient (Google Ads) and the transfer, as Google's
 * EU user consent policy, GDPR informed consent and KVKK explicit consent ask.
 *
 * The visitor's country is asked from /api/dentvideo/geo (our server's IP →
 * country lookup; one request per page, shared with the price tags via
 * lib/dentvid/geo-client). In the EU/EEA, the UK and Switzerland — or when the country is
 * unknown — a small prompt asks first, with equal Accept / Decline; the id is
 * stored only after Accept, and Decline drops it. Elsewhere (e.g. Türkiye) it
 * is stored straight away, as the privacy policy says. No cookie, no
 * third-party script.
 */

/** `details` opens `text` where the card is shortened to keep the page's main button clear (consent-layout.ts). */
type Copy = { title: string; text: string; details: string; accept: string; decline: string; privacy: string };

const COPY: Record<string, Copy> = {
  en: { title: "May we tell Google Ads which ad brought you?", text: "Only to measure our ads: we keep the ad click ID for 90 days and send it to Google if you sign up or subscribe. Never sold.", details: "Details", accept: "Accept", decline: "Decline", privacy: "Privacy" },
  de: { title: "Dürfen wir Google Ads melden, über welche Anzeige Sie kamen?", text: "Nur zur Messung unserer Anzeigen: Wir speichern die Klick-Kennung 90 Tage und übermitteln sie an Google, wenn Sie sich registrieren oder ein Abo abschließen. Nie verkauft.", details: "Details", accept: "Akzeptieren", decline: "Ablehnen", privacy: "Datenschutz" },
  es: { title: "¿Podemos indicar a Google Ads qué anuncio te trajo aquí?", text: "Solo para medir nuestros anuncios: guardamos el identificador del clic 90 días y lo enviamos a Google si te registras o te suscribes. Nunca se vende.", details: "Detalles", accept: "Aceptar", decline: "Rechazar", privacy: "Privacidad" },
  tr: { title: "Hangi reklamdan geldiğinizi Google Ads'e bildirmemize izin verir misiniz?", text: "Yalnızca reklam ölçümü için: tıklama kimliğini 90 gün saklarız; kaydolur veya abone olursanız Google'a (yurt dışına) aktarırız. Asla satılmaz.", details: "Ayrıntılar", accept: "Kabul et", decline: "Reddet", privacy: "Gizlilik" },
  fr: { title: "Pouvons-nous indiquer à Google Ads quelle annonce vous a amené ici ?", text: "Uniquement pour mesurer nos annonces : nous conservons l'identifiant du clic 90 jours et le transmettons à Google si vous vous inscrivez ou vous abonnez. Jamais vendu.", details: "Détails", accept: "Accepter", decline: "Refuser", privacy: "Confidentialité" },
  ja: { title: "どの広告からお越しいただいたかをGoogle広告に伝えてもよろしいですか？", text: "広告の効果測定のためだけに、広告クリックIDを90日間保存し、ご登録またはご契約の際にGoogleへ送信します。販売することはありません。", details: "詳細", accept: "許可する", decline: "許可しない", privacy: "プライバシー" },
  ar: { title: "هل تسمحون لنا بإبلاغ Google Ads بالإعلان الذي أوصلكم إلينا؟", text: "لقياس إعلاناتنا فقط: نحتفظ بمعرّف النقرة 90 يوماً ونرسله إلى Google إذا سجّلتم أو اشتركتم. لا يُباع أبداً.", details: "التفاصيل", accept: "موافق", decline: "رفض", privacy: "الخصوصية" },
  pl: { title: "Czy możemy przekazać Google Ads, która reklama Państwa do nas przyprowadziła?", text: "Wyłącznie do pomiaru naszych reklam: identyfikator kliknięcia przechowujemy 90 dni i przekazujemy Google, jeśli Państwo się zarejestrują lub wykupią plan. Nigdy nie jest sprzedawany.", details: "Szczegóły", accept: "Akceptuję", decline: "Odrzucam", privacy: "Prywatność" },
};

export const AD_CONSENT_LOCALES = Object.keys(COPY);
export const AD_CONSENT_COPY = COPY;
/** The privacy policy's "Who receives it" section (legal-page.tsx ids sections s1, s2, …), which names Google Ads. */
export const AD_CONSENT_PRIVACY_SECTION = "s5";

/** The privacy page in the page's language (English at the root); "/dentvideo" kept off dentvideo.com. */
function privacyHref(l: string): string {
  const p = window.location.pathname;
  const base = p === "/dentvideo" || p.startsWith("/dentvideo/") ? "/dentvideo" : "";
  return `${base}${l === "en" ? "" : `/${l}`}/privacy#${AD_CONSENT_PRIVACY_SECTION}`;
}

function pageLocale(): string {
  const lang = (document.documentElement.lang || "").slice(0, 2).toLowerCase();
  if (lang in COPY) return lang;
  const seg = window.location.pathname.split("/").filter(Boolean);
  const first = seg[0] === "dentvideo" ? seg[1] : seg[0];
  return first && first in COPY ? first : "en";
}

/** Anything but a clear "not required" from the server (a failed request too) asks first. */
async function needsConsent(): Promise<boolean> {
  return (await fetchDvGeo())?.consentRequired ?? true;
}

export function AdConsent() {
  const [pending, setPending] = useState<{ type: ClickType; id: string; at: number } | null>(null);
  const [locale, setLocale] = useState("en");

  useEffect(() => {
    let cancelled = false;
    try {
      const click = clickFrom(window.location.search);
      if (!click) return;
      // Internal traffic (owner, QA, e2e; lib/dentvid/internal-flag): never keep an ad click — QA used test gclids.
      if (isInternalBrowser()) return;
      // Already stored (a reload of the ad's URL) or declined in this tab: do not ask again.
      if (readAdClick()?.id === click.id || declinedInTab()) return;
      const at = Date.now();
      void needsConsent().then((ask) => {
        if (cancelled) return;
        if (!ask) storeAdClick({ ...click, at, consent: "not_required" });
        else {
          setLocale(pageLocale());
          setPending({ ...click, at });
        }
      });
    } catch {
      // never break the page
    }
    return () => {
      cancelled = true;
    };
  }, []);

  if (!pending) return null;
  const answer = (yes: boolean) => {
    if (yes) storeAdClick({ ...pending, consent: "granted" });
    else declineAdClick();
    setPending(null);
  };
  return <AdConsentCard locale={locale} onAnswer={answer} />;
}

/**
 * The same bar as Meta's prompt (consent-layout.ts): the floating card covered the hero's button in every
 * language in Safari on an iPhone 15 (393 × 659). Where the full text would cover it, Details holds it.
 */
function AdConsentCard({ locale, onAnswer }: { locale: string; onAnswer: (yes: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const { layout } = useConsentLayout(ref);
  const c = COPY[locale] ?? COPY.en;
  // dv-hit: a 44px tap around the small inline links; the 14px gap above the buttons keeps it off them.
  const link = "dv-hit text-dv-teal underline underline-offset-2";
  // Accept and Decline look and weigh the same, each a full 44px tap (as the Meta prompt's).
  const btn = CONSENT_BUTTON;
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="false"
      aria-labelledby="dv-ad-consent-title"
      aria-describedby="dv-ad-consent-text"
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      data-ad-consent={layout}
      className={consentBarClass(layout)}
    >
      <p className="text-[0.8125rem] leading-snug text-dv-body">
        <strong id="dv-ad-consent-title" className="font-semibold text-dv-ink">
          {c.title}
        </strong>{" "}
        <span id="dv-ad-consent-text" className={layout !== "compact" || open ? undefined : "sr-only"}>
          {c.text}
        </span>{" "}
        {layout === "compact" && (
          <>
            <span className="whitespace-nowrap">
              <button type="button" aria-expanded={open} aria-controls="dv-ad-consent-text" onClick={() => setOpen((o) => !o)} className={`${link} font-medium`} data-ad-consent-details>
                {c.details}
              </button>
              <span aria-hidden="true">&nbsp;·</span>
            </span>{" "}
          </>
        )}
        <a href={privacyHref(locale)} className={link}>
          {c.privacy}
        </a>
      </p>
      <div className="mt-3.5 flex gap-2">
        <button type="button" className={btn} onClick={() => onAnswer(true)} data-ad-consent-accept>
          {c.accept}
        </button>
        <button type="button" className={btn} onClick={() => onAnswer(false)} data-ad-consent-decline>
          {c.decline}
        </button>
      </div>
    </div>
  );
}
