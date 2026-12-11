import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("next/font/google", () => {
  const font = () => ({ className: "font", variable: "font", style: {} });
  return { IBM_Plex_Sans_Arabic: font, Noto_Sans_JP: font, Instrument_Serif: font, Plus_Jakarta_Sans: font };
});

import { GUIDES, LANDING, LOCALES, findGuide } from "@/content/dentvideo";
import { ENTITY, SAME_AS } from "@/content/guides/entity";
import { parseInline, solutionTexts } from "@/content/guides/text";
import { guideTexts } from "@/content/guides/text";
import { SOLUTIONS, findSolution } from "@/content/solutions";
import { MERGED_PAGES, MERGED_STATUS, mergedPageFor } from "./merged-pages";
import { NOINDEX_LEGAL_KINDS, dentvideoSitemapEntries, legalMetadata, organizationNode, softwareNode } from "./seo-guides";
import { LEGAL_KINDS, legalPath } from "@/content/legal";
import { sitemapXml } from "./sitemap";
import { llmsFullTxt, llmsTxt } from "./llms";
import { DV_OPEN_GRAPH, DV_TWITTER } from "./site-share";
import { aliasFor } from "./host-alias";
import { movedAsset } from "./moved-assets";
import { middleware } from "@/middleware";

/**
 * SEO/GEO round 2026-12-10 (docs/GROWTH_LOG.md): six English pages answering
 * the same two questions became two, the old addresses answer 301, the
 * homepage names "dental" in its H1 and description in every language, and
 * the one definition of DentVideo is the same in llms.txt and the structured data.
 */

const slugOf = (path: string) => path.split("/").pop()!;
const pageExists = (path: string) =>
  path.startsWith("/guides/") ? Boolean(findGuide(slugOf(path))) : path.startsWith("/videos/") ? Boolean(findSolution(slugOf(path))) : false;

describe("merged pages: 301 to the page that holds their content", () => {
  it("lists four old addresses, each to one of the two pages that remain", () => {
    expect(Object.keys(MERGED_PAGES)).toHaveLength(4);
    expect(new Set(Object.values(MERGED_PAGES))).toEqual(
      new Set(["/guides/dental-video-marketing-agency-or-software", "/videos/ways-to-make-dental-patient-education-videos"]),
    );
    expect(MERGED_STATUS).toBe(301);
  });

  it("the old pages are gone from the content and the targets exist", () => {
    for (const [from, to] of Object.entries(MERGED_PAGES)) {
      expect(pageExists(from), from).toBe(false);
      expect(pageExists(to), to).toBe(true);
      // Neither the targets nor the old addresses collide with a guessed-address alias or a moved file.
      expect(aliasFor(from, ""), from).toBeNull();
      expect(movedAsset(from), from).toBeNull();
    }
  });

  it("keeps the query, ignores a trailing slash and case, and leaves every other path alone", () => {
    expect(mergedPageFor("/guides/best-way-to-get-patient-education-videos/", "?utm_source=x")).toBe(
      "/videos/ways-to-make-dental-patient-education-videos?utm_source=x",
    );
    expect(mergedPageFor("/Videos/DentVideo-vs-Dental-Marketing-Agency", "")).toBe("/guides/dental-video-marketing-agency-or-software");
    for (const p of ["/", "/guides", "/guides/dental-video-marketing-agency-or-software", "/videos/ways-to-make-dental-patient-education-videos", "/de/videos/dentvideo-oder-zahnarzt-marketing-agentur"]) {
      expect(mergedPageFor(p, ""), p).toBeNull();
    }
  });

  it.each(Object.entries(MERGED_PAGES))("middleware on dentvideo.com: %s answers 301 to %s", async (from, to) => {
    const res = await middleware(new NextRequest(`https://dentvideo.com${from}?a=1`, { headers: { host: "dentvideo.com" } }));
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe(`https://dentvideo.com${to}?a=1`);
  });

  it("a page that remains is not redirected", async () => {
    const res = await middleware(new NextRequest("https://dentvideo.com/videos/ways-to-make-dental-patient-education-videos", { headers: { host: "dentvideo.com" } }));
    expect(res.status).not.toBe(301);
    expect(res.headers.get("location")).toBeNull();
  });

  it("no sitemap entry, llms.txt line or internal link points at an old address", () => {
    const xml = sitemapXml();
    const llms = llmsTxt() + llmsFullTxt();
    for (const from of Object.keys(MERGED_PAGES)) {
      expect(xml, from).not.toContain(`https://dentvideo.com${from}<`);
      expect(xml, from).not.toContain(`https://dentvideo.com${from}"`);
      expect(llms, from).not.toContain(`https://dentvideo.com${from}`);
    }
    const old = new Set(Object.keys(MERGED_PAGES).map(slugOf));
    const texts = [...GUIDES.flatMap((g) => guideTexts(g)), ...SOLUTIONS.flatMap((p) => solutionTexts(p))];
    for (const t of texts) {
      for (const part of parseInline(t)) if (part.kind === "link") expect(old.has(part.target.replace(/^(guide|video):/, "")), part.target).toBe(false);
    }
    for (const p of SOLUTIONS) for (const s of p.guides) expect(old.has(s), `${p.slug} → ${s}`).toBe(false);
  });

  it("llms.txt gives one count for the ways to get videos (five), never four", () => {
    const txt = llmsTxt();
    expect(txt).not.toMatch(/\bfour (ways|options)\b/i);
    expect(txt).toMatch(/Five: film them yourself/);
  });
});

describe("homepage says 'dental' in its title, H1 and description, in every language", () => {
  const DENTAL: Record<string, RegExp> = {
    en: /dental/i,
    de: /zahn/i,
    es: /dental/i,
    tr: /diş/i,
    fr: /dentaire|dentiste/i,
    ja: /歯科/,
    ar: /أسنان/,
    pl: /stomatolog/i,
  };
  it.each(LOCALES)("%s", (l) => {
    const c = LANDING[l];
    expect(c.meta.title, l).toMatch(DENTAL[l]);
    expect(c.hero.h1, l).toMatch(DENTAL[l]);
    expect(c.meta.description, l).toMatch(DENTAL[l]);
    expect(c.meta.description.length, l).toBeLessThanOrEqual(155);
  });

  it("English H1 says dental first; the clinic's two steps close the lead (home redesign 2026-12-10)", () => {
    expect(LANDING.en.hero.h1).toBe("Dental patient-education videos, every Monday.");
    expect(LANDING.en.hero.lead).toMatch(/You approve, then post/);
  });
});

describe("site-wide metadata describes today's product", () => {
  const OLD = /own voice|phone recording|five-minute|5-minute/i;

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("the layout's default description and the share cards name the weekly videos, not the old recording product", async () => {
    const { metadata } = await import("@/app/dentvideo/layout");
    for (const t of [String(metadata.description), DV_OPEN_GRAPH.description, DV_TWITTER.description]) {
      expect(t).not.toMatch(OLD);
      expect(t).toMatch(/patient-education videos/);
      expect(t).toMatch(/Monday/);
      expect(t).toMatch(/dental/);
      expect(t.length).toBeLessThanOrEqual(160);
    }
  });

  it("Bing verification: an msvalidate.01 meta only when DENTVIDEO_BING_SITE_VERIFICATION is set (no token in the code)", async () => {
    vi.stubEnv("DENTVIDEO_BING_SITE_VERIFICATION", "");
    vi.stubEnv("DENTVIDEO_GOOGLE_SITE_VERIFICATION", "");
    vi.resetModules();
    const off = (await import("@/app/dentvideo/layout")).metadata;
    expect(off.verification).toBeUndefined();

    vi.stubEnv("DENTVIDEO_BING_SITE_VERIFICATION", "test-bing-token");
    vi.resetModules();
    const on = (await import("@/app/dentvideo/layout")).metadata;
    expect(on.verification?.other).toEqual({ "msvalidate.01": "test-bing-token" });
    expect(on.verification?.google).toBeUndefined();
  });
});

describe("one definition of DentVideo everywhere", () => {
  it("llms.txt, the SoftwareApplication node, the Organization's Brand node and the About page use the same words", () => {
    const d = ENTITY.en.definition;
    expect(llmsTxt()).toContain(`> ${d}`);
    expect(softwareNode("en").description).toBe(d);
    const org = organizationNode() as { brand: { description: string; sameAs?: string[] } };
    expect(org.brand.description).toBe(d);
    expect(org.brand.sameAs).toEqual([...SAME_AS]);
  });

  it("sameAs lists only the profiles that exist today (Instagram; LinkedIn added on the owner's instruction 2026-12-11)", () => {
    expect([...SAME_AS]).toEqual(["https://www.instagram.com/dentvideo/", "https://www.linkedin.com/company/dentvideo"]);
  });
});

describe("legal documents stay reachable but out of the index", () => {
  it("terms, privacy, refunds and the DPA say noindex, follow and are not in the sitemap, in every language", () => {
    expect([...NOINDEX_LEGAL_KINDS].sort()).toEqual(["dpa", "privacy", "refunds", "terms"]);
    const paths = new Set(dentvideoSitemapEntries().map((e) => e.path));
    for (const k of NOINDEX_LEGAL_KINDS) {
      for (const l of LOCALES) {
        expect(legalMetadata(k, l).robots, `${k} ${l}`).toEqual({ index: false, follow: true });
        expect(paths.has(legalPath(k, l)), `${k} ${l}`).toBe(false);
      }
    }
  });

  it("the imprint stays indexable and in the sitemap (company facts)", () => {
    expect(LEGAL_KINDS).toContain("imprint");
    const paths = new Set(dentvideoSitemapEntries().map((e) => e.path));
    for (const l of LOCALES) {
      expect(legalMetadata("imprint", l).robots, l).toBeUndefined();
      expect(paths.has(legalPath("imprint", l)), l).toBe(true);
    }
  });
});
