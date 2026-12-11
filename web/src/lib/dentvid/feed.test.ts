import { describe, expect, it } from "vitest";
import { GUIDES, findGuide, guidePath } from "@/content/dentvideo";
import { SOLUTIONS, solutionPath } from "@/content/solutions";
import { FEED_SIZE, atomFeed, feedEntries } from "./feed";
import { robotsTxt } from "./robots";
import { sitemapUrls } from "./sitemap";
import { guidesIndexMetadata } from "./seo-guides";
import { llmsTxt } from "./llms";
import { GET } from "@/app/dentvideo/feed.xml/route";

const NEW_PAGES = {
  waitingRoomDe: "wartezimmer-tv-zahnarztpraxis",
  aiKvkkTr: "dis-hekimi-yapay-zeka-sosyal-medya-kvkk",
  librariesEn: "dental-patient-education-video-libraries-compared",
};

describe("Atom feed (dentvideo.com/feed.xml)", () => {
  it("is well-formed enough for a feed reader: one feed, unique ids, escaped text, ISO times", () => {
    const xml = atomFeed();
    expect(xml.startsWith('<?xml version="1.0" encoding="utf-8"?>')).toBe(true);
    expect(xml.match(/<feed /g)).toHaveLength(1);
    const ids = [...xml.matchAll(/<id>([^<]+)<\/id>/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    // No raw ampersand or angle bracket inside text nodes.
    for (const m of xml.matchAll(/<(title|summary)>([^<]*)<\/\1>/g)) expect(m[2], m[2]).not.toMatch(/&(?!amp;|lt;|gt;|quot;)/);
    for (const t of xml.matchAll(/<(updated|published)>([^<]+)</g)) expect(t[2]).toMatch(/^\d{4}-\d{2}-\d{2}T00:00:00Z$/);
  });

  it("lists the newest changes first, only dentvideo.com URLs that are in the sitemap, at most FEED_SIZE", () => {
    const entries = feedEntries();
    expect(entries.length).toBeGreaterThan(10);
    expect(entries.length).toBeLessThanOrEqual(FEED_SIZE);
    const sitemap = new Set(sitemapUrls());
    for (let i = 1; i < entries.length; i++) expect(entries[i - 1].updated >= entries[i].updated, entries[i].url).toBe(true);
    for (const e of entries) {
      expect(e.url).toMatch(/^https:\/\/dentvideo\.com\//);
      expect(sitemap.has(e.url), e.url).toBe(true);
    }
    // The newest change of the whole library is in the feed.
    const newest = [...GUIDES.map((g) => g.updated ?? g.published ?? ""), ...SOLUTIONS.map((p) => p.updated ?? p.published)].sort().at(-1);
    expect(entries[0].updated).toBe(newest);
  });

  it("carries this round's new pages", () => {
    const urls = feedEntries().map((e) => e.url);
    expect(urls).toContain(`https://dentvideo.com${guidePath(findGuide(NEW_PAGES.waitingRoomDe)!).replace("/dentvideo", "")}`);
    expect(urls).toContain(`https://dentvideo.com${guidePath(findGuide(NEW_PAGES.aiKvkkTr)!).replace("/dentvideo", "")}`);
    expect(urls).toContain(`https://dentvideo.com${solutionPath(SOLUTIONS.find((p) => p.slug === NEW_PAGES.librariesEn)!).replace("/dentvideo", "")}`);
  });

  it("is served as Atom and named in robots.txt and on the guide hubs", async () => {
    const res = GET();
    expect(res.headers.get("content-type")).toContain("application/atom+xml");
    expect(await res.text()).toBe(atomFeed());
    expect(robotsTxt()).toContain("Sitemap: https://dentvideo.com/feed.xml");
    expect(robotsTxt()).toContain("Sitemap: https://dentvideo.com/sitemap.xml");
    const types = guidesIndexMetadata("de").alternates?.types as Record<string, string> | undefined;
    expect(types?.["application/atom+xml"]).toMatch(/\/feed\.xml$/);
  });
});

describe("organic round 2026-12-05: the three new pages", () => {
  it("the German waiting room guide cites the BGH ruling and the contribution table, and states no amount", () => {
    const g = findGuide(NEW_PAGES.waitingRoomDe)!;
    expect(g.locale).toBe("de");
    const text = JSON.stringify(g);
    expect(text).toContain("I ZR 14/14");
    expect(text).toContain("C-135/10");
    expect(g.sources!.map((s) => s.url)).toEqual(
      expect.arrayContaining(["https://www.bundesgerichtshof.de/SharedDocs/Pressemitteilungen/DE/2015/2015101.html", "https://www.rundfunkbeitrag.de/unternehmen_und_institutionen/index_ger.html"]),
    );
    expect(text).not.toMatch(/\d\s?(€|Euro)/);
  });

  it("the Turkish AI guide cites the KVKK text itself and the regulation, and is linked from the ad-ban guide", () => {
    const g = findGuide(NEW_PAGES.aiKvkkTr)!;
    expect(g.locale).toBe("tr");
    expect(g.category).toBe("rules");
    expect(g.sources!.map((s) => s.url)).toEqual(expect.arrayContaining(["https://www.mevzuat.gov.tr/mevzuatmetin/1.5.6698.pdf", "https://www.resmigazete.gov.tr/eskiler/2025/11/20251112-2.htm"]));
    expect(JSON.stringify(findGuide("dis-hekimi-reklam-yasagi"))).toContain(`(guide:${NEW_PAGES.aiKvkkTr})`);
  });

  it("each new guide is linked from another guide of its language", () => {
    for (const slug of [NEW_PAGES.waitingRoomDe, NEW_PAGES.aiKvkkTr]) {
      const me = findGuide(slug)!;
      const from = GUIDES.filter((g) => g.slug !== slug && g.locale === me.locale && JSON.stringify(g).includes(`(guide:${slug})`));
      expect(from.length, slug).toBeGreaterThanOrEqual(1);
    }
  });

  it("the English library comparison is linked from the guides that send readers to libraries, and answered in llms.txt", () => {
    for (const slug of ["patient-education-videos", "free-dental-patient-education-videos", "dental-waiting-room-tv-videos"]) {
      expect(JSON.stringify(findGuide(slug)), slug).toContain(`(video:${NEW_PAGES.librariesEn})`);
    }
    const llms = llmsTxt();
    expect(llms).toContain("Toothflix, Spear, ViewMedica, Optio, O360, Dear Doctor or DentVideo?");
    expect(llms).toContain(`https://dentvideo.com/videos/${NEW_PAGES.librariesEn}`);
    // Every library fact in the answer carries the library's own page and the date it was read.
    expect(llms).toMatch(/speareducation\.com\/patient-education, as of 2026-12-05/);
  });
});
