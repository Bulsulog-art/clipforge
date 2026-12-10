import { KNOWN_OG_PATHS } from "./og-paths.generated";

/**
 * Share cards render on the first request and Next keeps every answer of such a
 * route in its route cache on disk, a 404 included: each unknown slug became a
 * directory and two files under .next/server/route-cache (measured on
 * dentvideo.com 2026-11-30: `/dentvideo/guides/<anything>/opengraph-image` answered
 * 404 MISS, then 404 HIT). A loop over random slugs filled the VPS disk and inodes.
 * The middleware answers every share-card address that is not a real card with a
 * plain 404 before the route (and its cache) is reached.
 *
 * The list is the generated og-paths.generated.ts (from og-params.ts and the route
 * folders, kept in step by og-guard.test.ts), so the middleware does not pull in the
 * page content.
 */
const KNOWN = new Set<string>(KNOWN_OG_PATHS);
const OG_SEGMENT = /\/opengraph-image(?:\/|$)/;

function decoded(path: string): string | null {
  try {
    return decodeURIComponent(path);
  } catch {
    return null;
  }
}

/** True for an in-app share-card path (…/opengraph-image or below it) that no route serves. */
export function isUnknownOgPath(pathname: string): boolean {
  if (!OG_SEGMENT.test(pathname)) return false;
  if (KNOWN.has(pathname)) return false;
  const d = decoded(pathname);
  return !(d && KNOWN.has(d));
}

/**
 * A real share card (an in-app path in KNOWN_OG_PATHS). The middleware answers these with
 * `X-Robots-Tag: noindex`: a card is for link previews, not a search result of its own. Search
 * Console listed them as "crawled, not indexed" (2026-12-10). Link-preview scrapers (Facebook,
 * LinkedIn, X, Slack) fetch the card for og:image and do not read X-Robots-Tag, so previews
 * keep working; robots.txt is not used for this, since X's scraper honours robots.txt.
 */
export function isKnownOgPath(pathname: string): boolean {
  return OG_SEGMENT.test(pathname) && !isUnknownOgPath(pathname);
}

/** The X-Robots-Tag value sent with every share card. */
export const OG_ROBOTS = "noindex";
