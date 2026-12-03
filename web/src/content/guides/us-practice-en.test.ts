import { describe, expect, it } from "vitest";
import { GUIDES, LANDING_PATH, guidePath } from "../dentvideo";
import { MONEY } from "../compliance-words";
import { guideTexts, parseInline, translationsOf } from "./text";
import { US_PRACTICE_EN } from "./us-practice-en";
import { ALTERNATE_NAMES, ENTITY, OPERATOR, SAME_AS } from "./entity";
import { dentvideoSitemapEntries, guideAlternates, guideJsonLd, guideMetadata, guideSeoTitle, aboutJsonLd, aboutMetadata, organizationNode } from "@/lib/dentvid/seo-guides";
import { landingJsonLd, landingMetadata } from "@/lib/dentvid/seo";
import { LOCALES } from "../dentvideo";
import { llmsFullTxt, llmsTxt } from "@/lib/dentvid/llms";

/**
 * The 2026-12-03 US practice guides (captions and disability law, ChatGPT and
 * HIPAA, Spanish videos) and the brand entity pass: wired into the library,
 * sitemap, llms.txt and the guides that raise the same question; sourced from
 * official texts; and one consistent DentVideo entity on the landing and About.
 */

const SLUGS = ["captions-for-dental-videos-ada-accessibility", "chatgpt-for-dental-social-media-hipaa", "spanish-dental-patient-education-videos"];
const bySlug = (slug: string) => GUIDES.find((g) => g.slug === slug)!;
const linksOf = (g: (typeof GUIDES)[number]) => guideTexts(g).flatMap((t) => parseInline(t).flatMap((p) => (p.kind === "link" ? [p.target] : [])));
const hosts = (slug: string) => (bySlug(slug).sources ?? []).map((s) => new URL(s.url).hostname);
type Node = Record<string, unknown> & { "@type": string };

describe("US practice guides (2026-12-03)", () => {
  it("are the three English guides, in the library, with no price and a title that fits", () => {
    expect(US_PRACTICE_EN.map((g) => g.slug)).toEqual(SLUGS);
    for (const g of US_PRACTICE_EN) {
      expect(g.locale, g.slug).toBe("en");
      expect(GUIDES, g.slug).toContain(g);
      expect(JSON.stringify(g), g.slug).not.toMatch(MONEY);
      expect(guideSeoTitle(g).length, g.slug).toBeLessThanOrEqual(60);
    }
  });

  it("cite the official texts", () => {
    expect(hosts(SLUGS[0])).toEqual(expect.arrayContaining(["www.ada.gov", "www.law.cornell.edu", "www.govinfo.gov", "www.w3.org", "support.google.com"]));
    expect(hosts(SLUGS[1])).toEqual(expect.arrayContaining(["www.law.cornell.edu", "www.ftc.gov", "www.ada.org", "www.cda.org"]));
    expect(hosts(SLUGS[2])).toEqual(expect.arrayContaining(["www.census.gov", "medlineplus.gov", "www.nidcr.nih.gov", "www.law.cornell.edu", "www.govinfo.gov"]));
  });

  it("state the Section 504 dates as amended in 2026, not the 2024 originals", () => {
    const text = guideTexts(bySlug(SLUGS[0])).join(" ");
    expect(text).toContain("11 May 2027");
    expect(text).toContain("interim final rule");
    expect(hosts(SLUGS[0])).toContain("www.govinfo.gov");
    expect(text).toContain("10 May 2028");
    expect(text).not.toMatch(/May 2026, (with|for) (15|fifteen)/);
  });

  it("the rules guides link the ad checker and say they are not legal advice", () => {
    for (const slug of [SLUGS[0], SLUGS[1]]) {
      const g = bySlug(slug);
      expect(g.category, slug).toBe("rules");
      expect(linksOf(g), slug).toContain("checker:");
      expect(g.faq.some((f) => /^No\. It is a general overview/.test(f.a)), slug).toBe(true);
    }
  });

  it("each links three or more other guides, the landing and the free preview", () => {
    for (const g of US_PRACTICE_EN) {
      const targets = linksOf(g);
      expect(new Set(targets.filter((t) => t.startsWith("guide:"))).size, g.slug).toBeGreaterThanOrEqual(3);
      expect(targets, g.slug).toContain("landing:");
      expect(targets, g.slug).toContain("start:");
    }
  });

  it("are linked from the existing guides that raise the same question", () => {
    const from: Record<string, string[]> = {
      "dental-advertising-rules-us": [SLUGS[0], SLUGS[1]],
      "how-to-respond-to-negative-dental-reviews-hipaa": [SLUGS[1]],
      "dental-waiting-room-tv-videos": [SLUGS[0], SLUGS[2]],
    };
    for (const [slug, targets] of Object.entries(from)) for (const t of targets) expect(linksOf(bySlug(slug)), `${slug} → ${t}`).toContain(`guide:${t}`);
    const inbound = (t: string) => GUIDES.filter((g) => !SLUGS.includes(g.slug) && linksOf(g).includes(`guide:${t}`)).length;
    for (const t of SLUGS) expect(inbound(t), t).toBeGreaterThanOrEqual(1);
  });

  it("have a self canonical, no hreflang, a sitemap entry and FAQPage from the visible FAQ", () => {
    const entries = dentvideoSitemapEntries();
    for (const g of US_PRACTICE_EN) {
      expect(translationsOf(g), g.slug).toEqual([g]);
      expect(guideAlternates(g), g.slug).toBeUndefined();
      expect(String(guideMetadata(g).alternates!.canonical), g.slug).toMatch(new RegExp(`${guidePath(g)}$`));
      expect(entries.find((e) => e.path === guidePath(g))?.lastmod, g.slug).toBe(g.updated);
      const faq = (guideJsonLd(g)["@graph"] as Node[]).find((n) => n["@type"] === "FAQPage") as unknown as { mainEntity: { name: string }[] };
      expect(faq.mainEntity.map((q) => q.name), g.slug).toEqual(g.faq.map((f) => f.q));
    }
  });

  it("llms.txt answers each question from the guide's takeaways, and llms-full.txt carries the text", () => {
    const txt = llmsTxt();
    const full = llmsFullTxt();
    for (const g of US_PRACTICE_EN) {
      const url = `https://dentvideo.com/guides/${g.slug}`;
      const line = txt.split("\n").find((l) => l.includes(g.takeaways![0]));
      expect(line, g.slug).toContain(url);
      expect(full, g.slug).toContain(`URL: ${url}`);
    }
  });
});

describe("brand entity (2026-12-03)", () => {
  const graphOf = (ld: unknown) => (ld as { "@graph": Node[] })["@graph"];
  const find = (g: Node[], type: string) => g.find((n) => n["@type"] === type)!;

  it("the alternate names cover the two-word and domain spellings", () => {
    expect(ALTERNATE_NAMES).toEqual(expect.arrayContaining(["Dent Video", "DentVideo.com"]));
  });

  it("the landing and About in every language carry the same WebSite, Organization with Brand, and SoftwareApplication", () => {
    for (const l of LOCALES) {
      for (const graph of [graphOf(landingJsonLd(l)), graphOf(aboutJsonLd(l))]) {
        const site = find(graph, "WebSite");
        expect(site.name, l).toBe("DentVideo");
        expect(site.alternateName, l).toEqual([...ALTERNATE_NAMES]);
        const org = find(graph, "Organization");
        expect(org.legalName, l).toBe(OPERATOR.legalName);
        expect(org.alternateName, l).toEqual([OPERATOR.shortName]);
        const brand = org.brand as Node;
        expect(brand["@type"], l).toBe("Brand");
        expect(brand.name, l).toBe("DentVideo");
        expect(String(brand.logo), l).toMatch(/icon-512\.png$/);
        const app = find(graph, "SoftwareApplication");
        expect(app.name, l).toBe("DentVideo");
        expect(app["@id"], l).toBe(site.about && (site.about as { "@id": string })["@id"]);
        expect(app.creator, l).toEqual({ "@id": org["@id"] });
      }
    }
  });

  it("sameAs lists only real profile URLs, the same on the brand and the product", () => {
    for (const u of SAME_AS) expect(u).toMatch(/^https:\/\/(www\.)?[a-z0-9.-]+\.[a-z]+\/\S+$/);
    const org = organizationNode();
    expect((org.brand as { sameAs?: string[] }).sameAs ?? []).toEqual([...SAME_AS]);
  });

  it("the brand is in the title, og:site_name and H1 or definition of the English landing and About", () => {
    const landing = landingMetadata("en");
    expect(String((landing.title as { absolute: string }).absolute)).toMatch(/^DentVideo/);
    expect((landing.openGraph as { siteName?: string }).siteName).toBe("DentVideo");
    const about = aboutMetadata("en");
    expect(String(JSON.stringify(about.title))).toContain("DentVideo");
    expect((about.openGraph as { siteName?: string }).siteName).toBe("DentVideo");
    expect(ENTITY.en.h1).toContain("DentVideo");
    expect(LANDING_PATH.en).toBeTruthy();
  });

  it("the About publisher fact names the company, its city and the contact address in every language", () => {
    for (const l of LOCALES) {
      const fact = ENTITY[l].facts.find((f) => f.value.includes("bulsulabs.com"))!;
      expect(fact.value, l).toContain(OPERATOR.legalName);
      expect(fact.value, l).toContain(OPERATOR.productEmail);
      expect(fact.value, l).toMatch(/Podgoric|ポドゴリツァ|بودغوريتسا/);
    }
  });
});
