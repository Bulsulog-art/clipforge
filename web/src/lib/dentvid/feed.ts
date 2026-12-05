import { GUIDES, guidePath, type Locale } from "@/content/dentvideo";
import { SOLUTIONS, solutionPath } from "@/content/solutions";
import { guideSeoTitle } from "./seo-guides";
import { PUBLISHER_NAME } from "@/content/guides/entity";
import { dentvideoPublicUrl } from "./host";

/**
 * dentvideo.com/feed.xml: an Atom feed of the guides and the /videos pages,
 * newest change first. Feed readers and aggregators pick new pages up from it,
 * and Google Search Console and Bing Webmaster Tools accept it as a sitemap for
 * recently changed URLs (alongside the full sitemap.xml). Built from content/,
 * like llms.txt, and always on dentvideo.com URLs (it is only served there).
 */
const abs = (path: string) => dentvideoPublicUrl(path, "https://dentvideo.com", "");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** How many entries the feed carries: enough to cover a few months of new pages. */
export const FEED_SIZE = 60;

export type FeedEntry = { url: string; title: string; summary: string; locale: Locale; published: string; updated: string };

export function feedEntries(): FeedEntry[] {
  const guides: FeedEntry[] = GUIDES.filter((g) => g.published).map((g) => ({
    url: abs(guidePath(g)),
    title: guideSeoTitle(g),
    summary: g.seoDescription ?? g.description,
    locale: g.locale,
    published: g.published!,
    updated: g.updated ?? g.published!,
  }));
  const pages: FeedEntry[] = SOLUTIONS.map((p) => ({
    url: abs(solutionPath(p)),
    title: p.h1,
    summary: p.seoDescription,
    locale: p.locale,
    published: p.published,
    updated: p.updated ?? p.published,
  }));
  return [...guides, ...pages]
    .sort((a, b) => (a.updated === b.updated ? b.published.localeCompare(a.published) || a.url.localeCompare(b.url) : b.updated.localeCompare(a.updated)))
    .slice(0, FEED_SIZE);
}

export function atomFeed(): string {
  const entries = feedEntries();
  const newest = entries[0]?.updated ?? "2026-11-08";
  const body = entries
    .map(
      (e) => `  <entry xml:lang="${e.locale}">
    <title>${esc(e.title)}</title>
    <link rel="alternate" type="text/html" href="${esc(e.url)}"/>
    <id>${esc(e.url)}</id>
    <published>${e.published}T00:00:00Z</published>
    <updated>${e.updated}T00:00:00Z</updated>
    <summary>${esc(e.summary)}</summary>
  </entry>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>DentVideo guides for dental clinics</title>
  <subtitle>Social media, patient-education video and health-advertising rules for dentists, in eight languages.</subtitle>
  <link rel="self" type="application/atom+xml" href="https://dentvideo.com/feed.xml"/>
  <link rel="alternate" type="text/html" href="https://dentvideo.com/guides"/>
  <id>https://dentvideo.com/feed.xml</id>
  <updated>${newest}T00:00:00Z</updated>
  <author><name>${esc(PUBLISHER_NAME)}</name><uri>https://dentvideo.com/about</uri></author>
  <icon>https://dentvideo.com/icon-512.png</icon>
${body}
</feed>
`;
}
