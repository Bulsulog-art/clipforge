"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { usePathname } from "next/navigation";
import { fbclidFrom, metaAllowedPath, metaPixelId, metaWithdrawalPending, readMetaConsent, storeMetaClick } from "@/lib/dentvid/meta-ads";
import { loadMetaPixel, metaTrack, syncMetaWithdrawal } from "@/lib/dentvid/meta-client";
import { isInternalBrowser } from "@/lib/dentvid/internal-flag";
import { hasDvSessionCookie } from "@/lib/dentvid/session-cookie";

/**
 * Meta ad measurement (loaded by MetaPixel, meta-pixel.tsx, only when
 * NEXT_PUBLIC_META_PIXEL_ID was set at build: a separate chunk).
 *
 * - Accepted before (dv-meta-consent): the pixel loads and counts page views,
 *   on allowed pages only (never the app, admin, approval or demo pages).
 * - A visit from a Meta ad (fbclid) with no answer yet: the consent prompt
 *   (meta-consent-prompt, a separate chunk) asks first; nothing from Meta loads
 *   unless the visitor presses Accept.
 * - Otherwise (organic visit, declined, internal browser): nothing at all.
 * - A withdrawal made here that has not reached an account yet (its try at
 *   sign-in failed): tried again on a page load with a session.
 */
export function MetaPixelRun() {
  const pathname = usePathname();
  const [Prompt, setPrompt] = useState<ComponentType<{ onAnswer: (yes: boolean) => void }> | null>(null);
  const loaded = useRef(false);
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    try {
      const pixel = metaPixelId();
      if (!pixel || isInternalBrowser()) return;
      if (metaWithdrawalPending() && hasDvSessionCookie(document.cookie)) void syncMetaWithdrawal();
      const fbclid = fbclidFrom(window.location.search);
      const consent = readMetaConsent();
      if (consent?.v === "granted") {
        if (fbclid) storeMetaClick({ fbclid, at: Date.now() });
        loaded.current = loadMetaPixel(pixel);
        lastPath.current = window.location.pathname;
        return;
      }
      if (consent?.v === "denied" || !fbclid || !metaAllowedPath(window.location.pathname)) return;
      import("./meta-consent-prompt").then((m) => setPrompt(() => m.MetaConsentPrompt)).catch(() => {});
    } catch {
      // never break the page
    }
  }, []);

  // Client-side navigation: one PageView per new allowed path (the first one is sent by init).
  useEffect(() => {
    try {
      if (!pathname || lastPath.current === null || lastPath.current === window.location.pathname) return;
      lastPath.current = window.location.pathname;
      if (!loaded.current) loaded.current = loadMetaPixel();
      else metaTrack("PageView");
    } catch {
      // never break the page
    }
  }, [pathname]);

  if (!Prompt) return null;
  const answer = (yes: boolean) => {
    setPrompt(null);
    if (!yes) return;
    const fbclid = fbclidFrom(window.location.search);
    if (fbclid) storeMetaClick({ fbclid, at: Date.now() });
    loaded.current = loadMetaPixel();
    lastPath.current = window.location.pathname;
  };
  return <Prompt onAnswer={answer} />;
}
