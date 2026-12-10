/**
 * English pages that answered the same question and were merged into one
 * (2026-12-10, docs/GROWTH_LOG.md). Six pages competed for "agency or
 * software?" and "how do I get patient-education videos?" on a site Google
 * had barely crawled, so it could not tell which one to show. Two remain:
 *
 * - /guides/dental-video-marketing-agency-or-software: who should make the
 *   videos (agency, freelancer, in-house, software), the cost and effort of
 *   each, the hidden costs and the questions to ask before signing.
 * - /videos/ways-to-make-dental-patient-education-videos: the five ways a
 *   clinic can get the videos, with other companies' published prices quoted
 *   from their own pages and dated.
 *
 * The other four answer with a permanent redirect (301) to the page that now
 * holds their content, so links and anything already indexed carry over.
 * Paths are as visitors see them on dentvideo.com (no /dentvideo prefix).
 */
export const AGENCY_OR_SOFTWARE_PATH = "/guides/dental-video-marketing-agency-or-software";
export const WAYS_TO_MAKE_PATH = "/videos/ways-to-make-dental-patient-education-videos";

export const MERGED_PAGES: Readonly<Record<string, string>> = {
  "/guides/dental-marketing-agency-vs-patient-education-video-software": AGENCY_OR_SOFTWARE_PATH,
  "/videos/dentvideo-vs-dental-marketing-agency": AGENCY_OR_SOFTWARE_PATH,
  "/guides/best-way-to-get-patient-education-videos": WAYS_TO_MAKE_PATH,
  "/videos/dentvideo-vs-agency-canva-chatgpt": WAYS_TO_MAKE_PATH,
};

/** The status the merged pages answer with: permanent, and the one search engines document for a moved page. */
export const MERGED_STATUS = 301;

/** Where a merged page now lives (with the query kept), or null when the path is not one. A trailing slash is ignored. */
export function mergedPageFor(pathname: string, search: string): string | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const to = MERGED_PAGES[path.toLowerCase()];
  return to ? `${to}${search}` : null;
}
