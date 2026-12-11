import type { Metadata } from "next";
import { dvUrl as absoluteUrl } from "@/lib/dentvid/host";
import { withShareCard } from "./site-share";
import { LANDING, LANDING_PATH, LOCALES, HREFLANG, type Locale } from "@/content/dentvideo";
import { sampleSrc, samplesFor } from "@/content/dentvideo-samples";
import { homeFaq } from "@/content/landing/home";
import { dentvideoSitemapEntries } from "./seo-guides";

/** hreflang map for the landings: every locale plus x-default (English). */
export function landingAlternates(): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const l of LOCALES) languages[HREFLANG[l]] = absoluteUrl(LANDING_PATH[l]);
  languages["x-default"] = absoluteUrl(LANDING_PATH.en);
  return languages;
}

import { OG_ALTERNATE_LOCALES, OG_LOCALE, ORG_ID, SAMPLE_UPLOAD_DATE, organizationNode, softwareNode, websiteNode } from "./seo-guides";

export function landingMetadata(locale: Locale): Metadata {
  const c = LANDING[locale];
  const url = absoluteUrl(LANDING_PATH[locale]);
  return withShareCard({
    title: { absolute: c.meta.title },
    description: c.meta.description,
    alternates: { canonical: url, languages: landingAlternates() },
    openGraph: {
      title: c.meta.title,
      description: c.meta.ogDescription,
      url,
      type: "website",
      siteName: "DentVideo",
      locale: OG_LOCALE[locale],
      ...(OG_ALTERNATE_LOCALES[locale] ? { alternateLocale: OG_ALTERNATE_LOCALES[locale] } : {}),
    },
    // Otherwise the layout's English X card text would apply to every language.
    twitter: { card: "summary_large_image", title: c.meta.title, description: c.meta.ogDescription },
  }, LANDING_PATH[locale]);
}

// The same organisation, product and site nodes (stable @ids) as the About pages, guides and commercial pages.
const PUBLISHER = { "@id": ORG_ID };

function faqPage(faq: { q: string; a: string }[]) {
  return {
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}

export function landingJsonLd(locale: Locale) {
  const c = LANDING[locale];
  return {
    "@context": "https://schema.org",
    "@graph": [
      websiteNode(locale),
      organizationNode(),
      // The same product node as the About pages and guides (one @id, one description, one set of offers),
      // so an answer engine reads the same facts about DentVideo wherever it lands.
      softwareNode(locale),
      // The six questions the home page shows (content/landing/home.ts), no more: the FAQPage matches the visible FAQ.
      ...[{ ...faqPage(homeFaq(c)), inLanguage: locale }],
      // The sample week shown on this landing, in this landing's language.
      ...(samplesFor(locale) ?? []).map((v) => ({
        "@type": "VideoObject",
        name: v.name,
        description: `${c.samples.heading} (DentVideo)`,
        thumbnailUrl: absoluteUrl(sampleSrc(locale, v.slug, "jpg")),
        contentUrl: absoluteUrl(sampleSrc(locale, v.slug, "mp4")),
        uploadDate: SAMPLE_UPLOAD_DATE,
        duration: `PT${v.seconds}S`,
        inLanguage: locale,
        publisher: PUBLISHER,
      })),
    ],
  };
}

// Guides, guides indexes, About pages and the sitemap live in seo-guides.ts.
export { guideJsonLd, guideMetadata } from "./seo-guides";

/** Every public DentVideo path, for the sitemap. */
export function dentvideoPaths(): string[] {
  return dentvideoSitemapEntries().map((e) => e.path);
}
