"use client";

import { useEffect, useState } from "react";
import { metaConsentGranted } from "@/lib/dentvid/meta-ads";
import { withdrawMetaConsent } from "@/lib/dentvid/meta-client";
import type { Locale } from "@/content/dentvideo-locales";

/**
 * On the privacy page (§3): the visitor's Meta answer in this browser, and a
 * button to withdraw it (stops the pixel, deletes Meta's _fbp / _fbc cookies
 * and the click we held). Reads only this site's own storage.
 */

type Copy = { on: string; off: string; withdraw: string; done: string };

const COPY: Record<Locale, Copy> = {
  en: { on: "In this browser you have allowed Meta ad measurement.", off: "Meta ad measurement is off in this browser.", withdraw: "Withdraw consent", done: "Done: Meta ad measurement is now off in this browser and its cookies are deleted." },
  de: { on: "In diesem Browser haben Sie der Meta-Anzeigenmessung zugestimmt.", off: "Die Meta-Anzeigenmessung ist in diesem Browser aus.", withdraw: "Einwilligung widerrufen", done: "Erledigt: Die Meta-Anzeigenmessung ist in diesem Browser jetzt aus, ihre Cookies sind gelöscht." },
  es: { on: "En este navegador has permitido la medición de anuncios de Meta.", off: "La medición de anuncios de Meta está desactivada en este navegador.", withdraw: "Retirar el consentimiento", done: "Hecho: la medición de anuncios de Meta queda desactivada en este navegador y sus cookies se han borrado." },
  tr: { on: "Bu tarayıcıda Meta reklam ölçümüne izin verdiniz.", off: "Bu tarayıcıda Meta reklam ölçümü kapalı.", withdraw: "İznimi geri al", done: "Tamam: Bu tarayıcıda Meta reklam ölçümü artık kapalı, çerezleri silindi." },
  fr: { on: "Dans ce navigateur, vous avez accepté la mesure publicitaire de Meta.", off: "La mesure publicitaire de Meta est désactivée dans ce navigateur.", withdraw: "Retirer mon consentement", done: "C'est fait : la mesure publicitaire de Meta est désactivée dans ce navigateur et ses cookies sont supprimés." },
  ja: { on: "このブラウザでは、Metaによる広告計測を許可されています。", off: "このブラウザでは、Metaによる広告計測はオフです。", withdraw: "同意を取り消す", done: "取り消しました。このブラウザではMetaによる広告計測がオフになり、そのCookieも削除しました。" },
  ar: { on: "سمحتم في هذا المتصفح بقياس إعلانات Meta.", off: "قياس إعلانات Meta متوقف في هذا المتصفح.", withdraw: "سحب الموافقة", done: "تم: توقف قياس إعلانات Meta في هذا المتصفح وحُذفت ملفات تعريف الارتباط الخاصة به." },
  pl: { on: "W tej przeglądarce wyrazili Państwo zgodę na pomiar reklam Meta.", off: "Pomiar reklam Meta jest w tej przeglądarce wyłączony.", withdraw: "Wycofaj zgodę", done: "Gotowe: pomiar reklam Meta jest w tej przeglądarce wyłączony, a jego pliki cookie zostały usunięte." },
};

export const META_SETTINGS_COPY = COPY;

export function MetaConsentSettings({ locale }: { locale: Locale }) {
  const c = COPY[locale] ?? COPY.en;
  const [state, setState] = useState<"unknown" | "on" | "off" | "done">("unknown");
  useEffect(() => setState(metaConsentGranted() ? "on" : "off"), []);
  return (
    <div data-meta-settings className="mt-4 rounded-2xl bg-white p-4 text-sm leading-relaxed text-dv-body ring-1 ring-dv-line" aria-live="polite">
      {state === "on" ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p>{c.on}</p>
          <button
            type="button"
            data-meta-withdraw
            onClick={() => {
              withdrawMetaConsent();
              setState("done");
            }}
            className="inline-flex min-h-10 items-center justify-center rounded-full bg-white px-4 font-semibold text-dv-ink ring-1 ring-dv-edge transition hover:bg-dv-sand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dv-teal"
          >
            {c.withdraw}
          </button>
        </div>
      ) : (
        <p>{state === "done" ? c.done : c.off}</p>
      )}
    </div>
  );
}
