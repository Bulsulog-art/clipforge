import { describe, expect, it } from "vitest";
import { GUIDES, guidePath } from "../dentvideo";
import { MONEY } from "../compliance-words";
import { guideTexts, parseInline, translationsOf } from "./text";
import { SOCIAL_VIDEO_EN } from "./social-video-en";
import { GUIDE_UI } from "./ui";
import { dentvideoSitemapEntries, guideAlternates, guideJsonLd, guideMetadata, guideSeoTitle } from "@/lib/dentvid/seo-guides";
import { llmsFullTxt, llmsTxt } from "@/lib/dentvid/llms";

/**
 * The 2026-11-29 US-first social video guides (AI labels, music, free videos):
 * wired into the library, sitemap, llms.txt and the existing guides that
 * raise the same questions, sourced from the platforms' and regulators' own
 * pages, with no prices and no hreflang to translations that do not exist.
 */

const SLUGS = ["do-ai-dental-videos-need-a-label", "music-for-dental-videos", "free-dental-patient-education-videos"];
const bySlug = (slug: string) => GUIDES.find((g) => g.slug === slug)!;
const linksOf = (g: (typeof GUIDES)[number]) => guideTexts(g).flatMap((t) => parseInline(t).flatMap((p) => (p.kind === "link" ? [p.target] : [])));
const hosts = (slug: string) => (bySlug(slug).sources ?? []).map((s) => new URL(s.url).hostname);

describe("social video guides (2026-11-29)", () => {
  it("are the three English guides, in the library, with no price", () => {
    expect(SOCIAL_VIDEO_EN.map((g) => g.slug)).toEqual(SLUGS);
    for (const g of SOCIAL_VIDEO_EN) {
      expect(g.locale, g.slug).toBe("en");
      expect(GUIDES, g.slug).toContain(g);
      expect(JSON.stringify(g), g.slug).not.toMatch(MONEY);
      expect(guideSeoTitle(g).length, g.slug).toBeLessThanOrEqual(60);
    }
  });

  it("cite the platforms' and regulators' own pages", () => {
    expect(hosts("do-ai-dental-videos-need-a-label")).toEqual(
      expect.arrayContaining(["about.fb.com", "www.tiktok.com", "support.google.com", "www.ecfr.gov", "www.ada.org", "www.mbc.ca.gov"]),
    );
    expect(hosts("music-for-dental-videos")).toEqual(expect.arrayContaining(["www.facebook.com", "ads.tiktok.com", "support.google.com", "www.law.cornell.edu"]));
    expect(hosts("free-dental-patient-education-videos")).toEqual(
      expect.arrayContaining(["www.youtube.com", "www.nidcr.nih.gov", "medlineplus.gov", "www.law.cornell.edu", "www.copyright.gov"]),
    );
  });

  it("the AI label guide is a rules guide that links the ad checker and says it is not legal advice", () => {
    const g = bySlug("do-ai-dental-videos-need-a-label");
    expect(g.category).toBe("rules");
    expect(linksOf(g)).toContain("checker:");
    expect(g.faq.some((f) => /not legal advice|^No\. It is a general overview/.test(f.a))).toBe(true);
  });

  it("each links three or more other guides, the landing and the free preview", () => {
    for (const g of SOCIAL_VIDEO_EN) {
      const targets = linksOf(g);
      expect(new Set(targets.filter((t) => t.startsWith("guide:"))).size, g.slug).toBeGreaterThanOrEqual(3);
      expect(targets, g.slug).toContain("landing:");
      expect(targets, g.slug).toContain("start:");
    }
  });

  it("are linked from the existing guides that raise the same question", () => {
    const from: Record<string, string[]> = {
      "tiktok-for-dentists": ["music-for-dental-videos", "do-ai-dental-videos-need-a-label"],
      "youtube-shorts-for-dentists": ["do-ai-dental-videos-need-a-label"],
      "dental-videos-without-being-on-camera": ["do-ai-dental-videos-need-a-label"],
      "dental-waiting-room-tv-videos": ["music-for-dental-videos", "free-dental-patient-education-videos"],
      "patient-education-videos": ["free-dental-patient-education-videos"],
      "dental-advertising-rules-us": ["do-ai-dental-videos-need-a-label"],
    };
    for (const [slug, targets] of Object.entries(from)) for (const t of targets) expect(linksOf(bySlug(slug)), `${slug} → ${t}`).toContain(`guide:${t}`);
  });

  it("have a self canonical, no hreflang, a sitemap entry and FAQPage from the visible FAQ", () => {
    const entries = dentvideoSitemapEntries();
    for (const g of SOCIAL_VIDEO_EN) {
      expect(translationsOf(g), g.slug).toEqual([g]);
      expect(guideAlternates(g), g.slug).toBeUndefined();
      expect(String(guideMetadata(g).alternates!.canonical), g.slug).toMatch(new RegExp(`${guidePath(g)}$`));
      expect(entries.find((e) => e.path === guidePath(g))?.lastmod, g.slug).toBe(g.updated);
      const faq = (guideJsonLd(g)["@graph"] as Record<string, unknown>[]).find((n) => n["@type"] === "FAQPage") as { mainEntity: { name: string }[] };
      expect(faq.mainEntity.map((q) => q.name), g.slug).toEqual(g.faq.map((f) => f.q));
    }
  });

  it("llms.txt answers each question from the guide's takeaways, and llms-full.txt carries the text", () => {
    const txt = llmsTxt();
    const full = llmsFullTxt();
    for (const g of SOCIAL_VIDEO_EN) {
      const url = `https://dentvideo.com/guides/${g.slug}`;
      const line = txt.split("\n").find((l) => l.includes(g.takeaways![0]));
      expect(line, g.slug).toBeDefined();
      expect(line, g.slug).toContain(url);
      expect(full, g.slug).toContain(`URL: ${url}`);
    }
  });

  it("the English guides hub title fits in 60 characters", () => {
    expect(GUIDE_UI.en.index.title.length).toBeLessThanOrEqual(60);
    expect(GUIDE_UI.en.index.title).toContain("DentVideo");
  });
});
