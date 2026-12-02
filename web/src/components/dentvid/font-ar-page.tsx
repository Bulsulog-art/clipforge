import { IBM_Plex_Sans_Arabic } from "next/font/google";
import { arabicStack } from "./font-ar-stack";

/**
 * IBM Plex Sans Arabic for the Arabic pages (app/dentvideo/ar/layout.tsx): as font-ar, but the
 * face's Latin files are preloaded too. Every Arabic page needs them (the spaces between Arabic
 * words, digits, "DentVideo"), and fetched late they swapped in after the first paint and moved
 * the text (CLS 0.06–0.07 on /ar/terms at 390 px over 4G even with matched fallbacks; 0 with them
 * preloaded). Only here: the app and the other pages that may show Arabic keep font-ar, which
 * preloads nothing Latin for the many clinics that never read Arabic.
 */
const ar = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  fallback: ["Geeza Pro", "Segoe UI", "Tahoma", "sans-serif"],
});

/** Points the DentVideo surface's Arabic font variable at the loaded face (see dentvideo.css). */
export function ArabicPageFont() {
  return <style>{`body .dv{--dv-font-ar:${arabicStack(ar.style.fontFamily)};}`}</style>;
}
