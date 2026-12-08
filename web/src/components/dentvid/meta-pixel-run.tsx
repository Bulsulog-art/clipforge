"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { usePathname } from "next/navigation";
import { fbclidFrom, metaPixelId, metaWithdrawalPending, storeMetaClick } from "@/lib/dentvid/meta-ads";
import { loadMetaPixel, metaTrack, startMeta, syncMetaWithdrawal } from "@/lib/dentvid/meta-client";
import { isInternalBrowser } from "@/lib/dentvid/internal-flag";
import { hasDvSessionCookie } from "@/lib/dentvid/session-cookie";

/**
 * Meta ad measurement (loaded by MetaPixel, meta-pixel.tsx, only when
 * NEXT_PUBLIC_META_PIXEL_ID was set at build: a separate chunk).
 *
 * What happens is decided by meta-client startMeta:
 * - Accepted before (dv-meta-consent): the pixel loads and counts page views,
 *   on allowed pages only (never the app, admin, approval or demo pages).
 * - A visit from one of our ads (fbclid and utm_medium=paid_social) outside
 *   the prompt countries (meta-basis.ts; country from /api/dentvideo/geo):
 *   the pixel loads without a prompt, and again on that browser's later
 *   visits for 90 days.
 * - A visit from a Meta ad in those countries, or when the country is
 *   unknown, with no answer yet: the consent prompt (meta-consent-prompt, a
 *   separate chunk) asks first; nothing from Meta loads unless the visitor
 *   presses Accept.
 * - Otherwise (organic visit, declined, opted out, Global Privacy Control or
 *   Do Not Track, internal browser): nothing at all.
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
      void startMeta().then((r) => {
        if (r === "prompt") {
          import("./meta-consent-prompt").then((m) => setPrompt(() => m.MetaConsentPrompt)).catch(() => {});
          return;
        }
        // "off" too: a later client-side move to an allowed page may load it (loadMetaPixel checks every rule again).
        loaded.current = r === "loaded";
        lastPath.current = window.location.pathname;
      });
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
