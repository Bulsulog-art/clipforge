import { describe, expect, it } from "vitest";
import { GUIDES, guidePath } from "../dentvideo";
import { MONEY } from "../compliance-words";
import { guideTexts, parseInline, translationsOf } from "./text";
import { MARKETS_EN } from "./markets-en";
import { SAME_AS } from "./entity";
import { dentvideoSitemapEntries, guideAlternates, guideJsonLd, guideMetadata, guideSeoTitle, organizationNode } from "@/lib/dentvid/seo-guides";
import { landingJsonLd } from "@/lib/dentvid/seo";
import { llmsFullTxt, llmsTxt } from "@/lib/dentvid/llms";

/**
 * The 2026-12-11 market guides for English-speaking countries the ads reach
 * without a guide until then: Australia (Ahpra, s 133 National Law) and Canada
 * (provincial regulators, Ontario's RCDSO), the country table on the hub, and
 * the LinkedIn sameAs.
 */

const AU = "dental-advertising-rules-australia-ahpra";
const CA = "dental-advertising-rules-canada";
const SLUGS = [AU, CA];
const bySlug = (slug: string) => GUIDES.find((g) => g.slug === slug)!;
const linksOf = (g: (typeof GUIDES)[number]) => guideTexts(g).flatMap((t) => parseInline(t).flatMap((p) => (p.kind === "link" ? [p.target] : [])));
const hosts = (slug: string) => (bySlug(slug).sources ?? []).map((s) => new URL(s.url).hostname);
const text = (slug: string) => guideTexts(bySlug(slug)).join(" ");
type Node = Record<string, unknown> & { "@type": string };

describe("market guides: Australia and Canada (2026-12-11)", () => {
  it("are two English rules guides in the library, with no money figure and a title that fits", () => {
    expect(MARKETS_EN.map((g) => g.slug)).toEqual(SLUGS);
    for (const g of MARKETS_EN) {
      expect(g.locale, g.slug).toBe("en");
      expect(g.category, g.slug).toBe("rules");
      expect(GUIDES, g.slug).toContain(g);
      expect(JSON.stringify(g), g.slug).not.toMatch(MONEY);
      expect(guideSeoTitle(g).length, g.slug).toBeLessThanOrEqual(60);
    }
  });

  it("cite the regulators' own pages", () => {
    expect(hosts(AU)).toEqual(expect.arrayContaining(["www.ahpra.gov.au", "www.dentalboard.gov.au"]));
    expect(hosts(CA)).toEqual(expect.arrayContaining(["rcdso.org", "www.ontario.ca", "www.cdraf.org"]));
  });

  it("state the law's own limits: the five limbs of s 133 and Ontario's paragraphs 60 and 61", () => {
    const au = text(AU);
    for (const limb of ["(a)", "(b)", "(c)", "(d)", "(e)"]) expect(au).toContain(limb);
    expect(au).toContain("clinical aspect");
    expect(au).toContain("2 September 2025");
    expect(au).toContain("dental veneers");
    const ca = text(CA);
    expect(ca).toContain("853/93");
    expect(ca).toMatch(/general practitioner or a specialist/);
    expect(ca).toContain("state of the art");
  });

  it("say what DentVideo does not check for these markets, link the checker and are not legal advice", () => {
    expect(text(AU)).toMatch(/does not apply Ahpra's cosmetic guideline/);
    expect(text(CA)).toMatch(/does not add Ontario's general practitioner or specialist statement/);
    for (const slug of SLUGS) {
      expect(linksOf(bySlug(slug)), slug).toContain("checker:");
      expect(text(slug), slug).toContain("Another country (general rules)");
      expect(bySlug(slug).faq.some((f) => /^No\. It is a general overview/.test(f.a)), slug).toBe(true);
    }
  });

  it("each links three or more guides, the landing and the preview, and is linked from the country table", () => {
    const hub = bySlug("dental-social-media-advertising-rules");
    for (const slug of SLUGS) {
      const targets = linksOf(bySlug(slug));
      expect(new Set(targets.filter((t) => t.startsWith("guide:"))).size, slug).toBeGreaterThanOrEqual(3);
      expect(targets, slug).toContain("landing:");
      expect(targets, slug).toContain("start:");
      expect(linksOf(hub), slug).toContain(`guide:${slug}`);
    }
  });

  it("the country table covers all six English ad markets, each with an official source", () => {
    const hub = bySlug("dental-social-media-advertising-rules");
    const rows = hub.sections.flatMap((s) => s.table?.rows ?? []).map((r) => r[0]);
    expect(rows).toEqual(expect.arrayContaining(["United Kingdom", "United States", "Canada", "Australia", "New Zealand", "Ireland"]));
    const h = (hub.sources ?? []).map((s) => new URL(s.url).hostname);
    expect(h).toEqual(expect.arrayContaining(["www.ahpra.gov.au", "rcdso.org", "dcnz.org.nz", "www.dentalcouncil.ie"]));
    expect(hub.updated).toBe("2026-12-11");
  });

  it("have a self canonical, no hreflang, a sitemap entry and FAQPage from the visible FAQ", () => {
    const entries = dentvideoSitemapEntries();
    for (const g of MARKETS_EN) {
      expect(translationsOf(g), g.slug).toEqual([g]);
      expect(guideAlternates(g), g.slug).toBeUndefined();
      expect(String(guideMetadata(g).alternates!.canonical), g.slug).toMatch(new RegExp(`${guidePath(g)}$`));
      expect(entries.find((e) => e.path === guidePath(g))?.lastmod, g.slug).toBe(g.updated);
      const faq = (guideJsonLd(g)["@graph"] as Node[]).find((n) => n["@type"] === "FAQPage") as unknown as { mainEntity: { name: string }[] };
      expect(faq.mainEntity.map((q) => q.name), g.slug).toEqual(g.faq.map((f) => f.q));
    }
  });

  it("llms.txt answers each market question from the takeaways, and llms-full.txt carries the text", () => {
    const txt = llmsTxt();
    const full = llmsFullTxt();
    for (const g of MARKETS_EN) {
      const url = `https://dentvideo.com/guides/${g.slug}`;
      const line = txt.split("\n").find((l) => l.includes(g.takeaways![0]));
      expect(line, g.slug).toContain(url);
      expect(full, g.slug).toContain(`URL: ${url}`);
    }
  });
});

describe("sameAs: LinkedIn (2026-12-11)", () => {
  it("lists the LinkedIn company page next to Instagram, on the organization and the landing graph", () => {
    expect(SAME_AS).toEqual(["https://www.instagram.com/dentvideo/", "https://www.linkedin.com/company/dentvideo"]);
    expect((organizationNode().brand as { sameAs?: string[] }).sameAs).toContain("https://www.linkedin.com/company/dentvideo");
    expect(JSON.stringify(landingJsonLd("en"))).toContain("https://www.linkedin.com/company/dentvideo");
  });
});
