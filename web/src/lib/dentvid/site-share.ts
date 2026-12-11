import type { Metadata } from "next";
import { dvUrl } from "./host";

/**
 * DentVideo's site-wide share text (app/dentvideo/layout.tsx), and the share
 * card of its 404 (app/dentvideo/not-found.tsx).
 */
export const DV_OPEN_GRAPH = {
  siteName: "DentVideo",
  type: "website",
  title: "DentVideo: patient-education videos for dental clinics",
  description: "Five narrated, captioned patient-education videos for dental clinics every Monday, with your logo. Software-checked. You approve. You post.",
} as const satisfies NonNullable<Metadata["openGraph"]>;

export const DV_TWITTER = {
  card: "summary_large_image",
  title: "DentVideo: patient-education videos for dental clinics",
  description: "Five narrated, captioned patient-education videos for dental clinics every Monday, with your logo. Software-checked. You approve. You post.",
} as const satisfies NonNullable<Metadata["twitter"]>;

/** The in-app path of a page's own share card: the opengraph-image route next to it ("/dentvideo/de" → "/dentvideo/de/opengraph-image"). */
export function cardPathOf(pagePath: string): string {
  return `${pagePath.replace(/\/+$/, "")}/opengraph-image`;
}

/**
 * A page's share image, at its public address.
 *
 * Next fills og:image and twitter:image from an opengraph-image.tsx route by its
 * in-app path, so on dentvideo.com every card was announced as
 * dentvideo.com/dentvideo/…/opengraph-image: an address that exists only to be
 * redirected or rewritten, and one Search Console listed as "crawled, not
 * indexed" (9 of 10 such URLs on 2026-12-10). Naming the image in the page's own
 * metadata takes precedence over the file-based one, so the card is announced at
 * the clean address (dentvideo.com/de/opengraph-image), which the middleware
 * rewrites to the same route.
 */
export function shareImage(pagePath: string, alt = "DentVideo", url: (path: string) => string = dvUrl) {
  return { url: url(cardPathOf(pagePath)), width: 1200, height: 630, alt, type: "image/png" };
}

/** `meta` with its og:image and twitter:image set to the page's own card at its public address. */
export function withShareCard(meta: Metadata, pagePath: string, url: (path: string) => string = dvUrl): Metadata {
  const image = shareImage(pagePath, "DentVideo", url);
  return {
    ...meta,
    openGraph: { ...(meta.openGraph ?? {}), images: [image] },
    twitter: { ...(meta.twitter ?? {}), images: [image] },
  };
}

/** The in-app path of the English landing's card (app/dentvideo/opengraph-image.tsx): no parameters, so it always exists. */
export const DV_HOME_CARD_PATH = "/dentvideo/opengraph-image";

/**
 * The 404's share card: the English landing's.
 *
 * Without it, Next filled the 404's og:image from the deepest share-card file
 * on the requested path, with the unknown address as its parameter:
 * dentvideo.com/videos and /xyz got /dentvideo/videos/opengraph-image and
 * /dentvideo/xyz/opengraph-image ([locale]/opengraph-image.tsx), /guides/xyz
 * got guides/[slug]'s. Those routes render only known parameters
 * (og-build isKnownOgParams), so every 404's card was itself a 404. An image
 * set in the 404's own metadata takes precedence over the file-based ones.
 *
 * The URL is the visitor-facing one (dentvideo.com/opengraph-image, which the
 * middleware rewrites to the card) once dentvideo.com is canonical.
 */
export function notFoundShareMetadata(url: (path: string) => string = dvUrl): Pick<Metadata, "openGraph" | "twitter"> {
  const image = { url: url(DV_HOME_CARD_PATH), width: 1200, height: 630, alt: "DentVideo", type: "image/png" };
  return {
    openGraph: { ...DV_OPEN_GRAPH, images: [image] },
    twitter: { ...DV_TWITTER, images: [image] },
  };
}
