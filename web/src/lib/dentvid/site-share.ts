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
