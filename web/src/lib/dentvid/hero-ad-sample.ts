import type { Locale } from "@/content/dentvideo-locales";

/**
 * The landing's hero video follows the ad that was clicked. Each Meta ad shows
 * one of the sample videos and names it in its utm_content
 * (docs/META_LAUNCH.md "URL parameters": a-sample-whitening, b-time-brushing,
 * c-checked-aligners); a visitor who tapped the brushing video and then met
 * the whitening one first had to wonder whether this was the same product.
 *
 * Only a sample of that landing's own week is ever shown (never another
 * language's), and a tag nobody knows changes nothing. The topic is the tag's
 * last word, so a renamed ad ("d-price-brushing") still finds its video.
 */
export const AD_HERO_SAMPLES: Partial<Record<Locale, Readonly<Record<string, string>>>> = {
  en: {
    whitening: "whitening-myths-debunked",
    brushing: "proper-brushing-technique",
    aligners: "caring-for-clear-aligners",
  },
};

/** utm_content as our ads write it: a short lower-case slug. */
const AD_TAG = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** The sample slug an ad's utm_content asks for on this landing, or null (no tag, unknown tag, no ads in this language). */
export function adHeroSlug(locale: Locale, utmContent: string | null | undefined): string | null {
  const tag = (utmContent ?? "").trim().toLowerCase();
  if (!AD_TAG.test(tag)) return null;
  const topic = tag.split("-").pop() ?? "";
  const byTopic = AD_HERO_SAMPLES[locale];
  return (byTopic && Object.prototype.hasOwnProperty.call(byTopic, topic) && byTopic[topic]) || null;
}

/** utm_content of this visit: the address first, else what the tab came in with (lib/dentvid/attribution, sessionStorage "dv-attr"). */
export function adContentOfVisit(search: string, stored: string | null): string | null {
  try {
    const now = new URLSearchParams(search).get("utm_content");
    if (now) return now;
    const kept = stored ? (JSON.parse(stored) as { utm_content?: unknown }).utm_content : null;
    return typeof kept === "string" ? kept : null;
  } catch {
    return null;
  }
}
