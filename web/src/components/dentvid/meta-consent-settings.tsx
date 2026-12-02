"use client";

import { useEffect, useState } from "react";
import { metaConsentGranted } from "@/lib/dentvid/meta-ads";
import { withdrawMetaConsent } from "@/lib/dentvid/meta-client";
import type { Locale } from "@/content/dentvideo-locales";

/**
 * On the privacy page (§3): the visitor's Meta answer in this browser, and a
 * button to withdraw it (stops the pixel, deletes Meta's _fbp / _fbc cookies
 * and the click we held). Signed in, the withdrawal also reaches the account
 * at once (`done`); signed out, at the next sign-in or sign-up in this browser
 * (`donePending`; lib/dentvid/meta-client syncMetaWithdrawal). Reads only this
 * site's own storage.
 */

type Copy = { on: string; off: string; withdraw: string; done: string; donePending: string };

const COPY: Record<Locale, Copy> = {
  en: {
    on: "In this browser you have allowed Meta ad measurement.",
    off: "Meta ad measurement is off in this browser.",
    withdraw: "Withdraw consent",
    done: "Done: Meta ad measurement is now off in this browser and for your account, and its cookies are deleted.",
    donePending: "Done: Meta ad measurement is now off in this browser and its cookies are deleted. If you have an account, this also applies to it the next time you sign in on this browser.",
  },
  de: {
    on: "In diesem Browser haben Sie der Meta-Anzeigenmessung zugestimmt.",
    off: "Die Meta-Anzeigenmessung ist in diesem Browser aus.",
    withdraw: "Einwilligung widerrufen",
    done: "Erledigt: Die Meta-Anzeigenmessung ist in diesem Browser und für Ihr Konto jetzt aus, ihre Cookies sind gelöscht.",
    donePending: "Erledigt: Die Meta-Anzeigenmessung ist in diesem Browser jetzt aus, ihre Cookies sind gelöscht. Haben Sie ein Konto, gilt der Widerruf auch dafür, sobald Sie sich das nächste Mal in diesem Browser anmelden.",
  },
  es: {
    on: "En este navegador has permitido la medición de anuncios de Meta.",
    off: "La medición de anuncios de Meta está desactivada en este navegador.",
    withdraw: "Retirar el consentimiento",
    done: "Hecho: la medición de anuncios de Meta queda desactivada en este navegador y en tu cuenta, y sus cookies se han borrado.",
    donePending: "Hecho: la medición de anuncios de Meta queda desactivada en este navegador y sus cookies se han borrado. Si tienes una cuenta, también se aplicará a ella la próxima vez que inicies sesión en este navegador.",
  },
  tr: {
    on: "Bu tarayıcıda Meta reklam ölçümüne izin verdiniz.",
    off: "Bu tarayıcıda Meta reklam ölçümü kapalı.",
    withdraw: "İznimi geri al",
    done: "Tamam: Meta reklam ölçümü bu tarayıcıda ve hesabınızda artık kapalı, çerezleri silindi.",
    donePending: "Tamam: Bu tarayıcıda Meta reklam ölçümü artık kapalı, çerezleri silindi. Bir hesabınız varsa, bu tarayıcıdan bir sonraki girişinizde hesabınız için de geçerli olur.",
  },
  fr: {
    on: "Dans ce navigateur, vous avez accepté la mesure publicitaire de Meta.",
    off: "La mesure publicitaire de Meta est désactivée dans ce navigateur.",
    withdraw: "Retirer mon consentement",
    done: "C'est fait : la mesure publicitaire de Meta est désactivée dans ce navigateur et pour votre compte, et ses cookies sont supprimés.",
    donePending: "C'est fait : la mesure publicitaire de Meta est désactivée dans ce navigateur et ses cookies sont supprimés. Si vous avez un compte, le retrait s'y appliquera aussi lors de votre prochaine connexion dans ce navigateur.",
  },
  ja: {
    on: "このブラウザでは、Metaによる広告計測を許可されています。",
    off: "このブラウザでは、Metaによる広告計測はオフです。",
    withdraw: "同意を取り消す",
    done: "取り消しました。このブラウザとお客様のアカウントでMetaによる広告計測がオフになり、そのCookieも削除しました。",
    donePending: "取り消しました。このブラウザではMetaによる広告計測がオフになり、そのCookieも削除しました。アカウントをお持ちの場合は、次にこのブラウザでログインした時点でアカウントにも適用されます。",
  },
  ar: {
    on: "سمحتم في هذا المتصفح بقياس إعلانات Meta.",
    off: "قياس إعلانات Meta متوقف في هذا المتصفح.",
    withdraw: "سحب الموافقة",
    done: "تم: توقف قياس إعلانات Meta في هذا المتصفح وفي حسابكم، وحُذفت ملفات تعريف الارتباط الخاصة به.",
    donePending: "تم: توقف قياس إعلانات Meta في هذا المتصفح وحُذفت ملفات تعريف الارتباط الخاصة به. وإذا كان لديكم حساب، فسيسري السحب عليه أيضاً عند تسجيل دخولكم التالي من هذا المتصفح.",
  },
  pl: {
    on: "W tej przeglądarce wyrazili Państwo zgodę na pomiar reklam Meta.",
    off: "Pomiar reklam Meta jest w tej przeglądarce wyłączony.",
    withdraw: "Wycofaj zgodę",
    done: "Gotowe: pomiar reklam Meta jest wyłączony w tej przeglądarce i dla Państwa konta, a jego pliki cookie zostały usunięte.",
    donePending: "Gotowe: pomiar reklam Meta jest w tej przeglądarce wyłączony, a jego pliki cookie zostały usunięte. Jeśli mają Państwo konto, wycofanie obejmie je przy następnym logowaniu w tej przeglądarce.",
  },
};

export const META_SETTINGS_COPY = COPY;

export function MetaConsentSettings({ locale }: { locale: Locale }) {
  const c = COPY[locale] ?? COPY.en;
  const [state, setState] = useState<"unknown" | "on" | "working" | "off" | "done" | "donePending">("unknown");
  useEffect(() => setState(metaConsentGranted() ? "on" : "off"), []);
  return (
    <div data-meta-settings className="mt-4 rounded-2xl bg-white p-4 text-sm leading-relaxed text-dv-body ring-1 ring-dv-line" aria-live="polite">
      {state === "on" || state === "working" ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p>{c.on}</p>
          <button
            type="button"
            data-meta-withdraw
            disabled={state === "working"}
            onClick={() => {
              setState("working");
              // The pixel, its cookies and this browser's answer change at once; the account's part takes a request.
              withdrawMetaConsent().then(
                (r) => setState(r === "applied" ? "done" : "donePending"),
                () => setState("donePending"),
              );
            }}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-white px-4 font-semibold text-dv-ink ring-1 ring-dv-edge transition hover:bg-dv-sand disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dv-teal"
          >
            {c.withdraw}
          </button>
        </div>
      ) : (
        <p>{state === "done" ? c.done : state === "donePending" ? c.donePending : c.off}</p>
      )}
    </div>
  );
}
