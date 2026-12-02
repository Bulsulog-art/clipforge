/**
 * The Arabic font stack: IBM Plex Sans Arabic first, then the metric-matched system fallbacks
 * declared in app/dentvideo/dentvideo.css ("DV Arabic …", local fonts scaled to Plex's measure, so
 * the page does not jump when Plex arrives), then next/font's own fallbacks (its Arial-based face,
 * Geeza Pro, Segoe UI, Tahoma, sans-serif). Shared by every next/font instance of the face.
 */
export const ARABIC_FALLBACKS = ['"DV Arabic Noto Sans"', '"DV Arabic Noto Naskh"', '"DV Arabic DejaVu"', '"DV Arabic Latin"'] as const;

/** next/font's `style.fontFamily` ("'IBM Plex Sans Arabic', 'IBM Plex Sans Arabic Fallback', …") with the matched fallbacks after the face. */
export function arabicStack(nextFontFamily: string | undefined): string {
  const [face = '"IBM Plex Sans Arabic"', ...rest] = String(nextFontFamily ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return [face, ...ARABIC_FALLBACKS, ...rest].join(", ");
}
