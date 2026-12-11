import type { Faq, LandingContent } from "./types";
import type { Locale } from "../dentvideo-locales";
import { LANDING } from "../dentvideo";
import { ENTITY } from "../guides/entity";

/**
 * The home page (redesign 2026-12-10, scratchpad DENTVIDEO-TASARIM.md): five sections, and only part of the
 * landing copy. These pick from the copy each language already has, so the home page and the About page (where the
 * rest now lives, components/dentvid/landing-details) always show the same words.
 */

/**
 * The six questions the home page shows, in the owner-dentist's order: generic AI, advertising rules, new patients,
 * filming, posting, cancelling. The landing's FAQPage structured data lists exactly these (lib/dentvid/seo).
 */
export const HOME_FAQ = [0, 1, 2, 5, 6, 9] as const;

export function homeFaq(c: LandingContent): Faq[] {
  return HOME_FAQ.map((i) => c.faq[i]);
}

/** The other four (a video you don't like, your time, Canva or ChatGPT, an agency): on the About page. */
export function moreFaq(c: LandingContent): Faq[] {
  return c.faq.filter((_, i) => !(HOME_FAQ as readonly number[]).includes(i));
}

/** The About page's questions: its own, then the four the home page no longer shows. Its FAQPage lists the same. */
export function aboutFaq(locale: Locale): Faq[] {
  return [...ENTITY[locale].faq, ...moreFaq(LANDING[locale])];
}

/**
 * Three lines per plan card on the home page, out of each plan's five: Starter's videos, caption and checks;
 * Practice's seven videos, second language and own recordings. All five stay on the About page.
 */
export const HOME_TIER_FEATURES = [
  [0, 1, 3],
  [0, 1, 3],
] as const;

export function homeTierFeatures(c: LandingContent, tier: 0 | 1): string[] {
  return HOME_TIER_FEATURES[tier].map((i) => c.pricing.tiers[tier].features[i]);
}
