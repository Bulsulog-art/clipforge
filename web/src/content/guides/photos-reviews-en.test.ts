import { describe, expect, it } from "vitest";
import { GUIDES, guidePath } from "../dentvideo";
import { BODY_BANNED, MONEY, SNIPPET_BANNED, unquoted } from "../compliance-words";
import { guideTexts, parseInline, plainText, translationsOf } from "./text";
import { PHOTOS_REVIEWS_EN } from "./photos-reviews-en";
import { dentvideoSitemapEntries, guideAlternates, guideJsonLd, guideMetadata, guideSeoTitle } from "@/lib/dentvid/seo-guides";
import { llmsFullTxt, llmsTxt } from "@/lib/dentvid/llms";

/**
 * The 2026-12-12 rules guides for the organic-only phase: before-and-after
 * photos across the six English-speaking markets, and US patient testimonials
 * and reviews. Every legal statement is tied to an official text listed under
 * Sources; these tests pin the ones that are easiest to get wrong.
 */

const BA = "dental-before-and-after-photos-rules";
const TR = "dental-patient-testimonials-reviews-ftc-rules";
const bySlug = (slug: string) => GUIDES.find((g) => g.slug === slug)!;
const linksOf = (slug: string) => guideTexts(bySlug(slug)).flatMap((t) => parseInline(t).flatMap((p) => (p.kind === "link" ? [p.target] : [])));
const hosts = (slug: string) => (bySlug(slug).sources ?? []).map((s) => new URL(s.url).hostname);
const text = (slug: string) => guideTexts(bySlug(slug)).join(" ");
type Node = Record<string, unknown> & { "@type": string };

describe("before-and-after and testimonial guides (2026-12-12)", () => {
  it("are two English rules guides in the library, reviewed on the day, with no money figure or superlative", () => {
    expect(PHOTOS_REVIEWS_EN.map((g) => g.slug)).toEqual([BA, TR]);
    for (const g of PHOTOS_REVIEWS_EN) {
      expect(g.locale, g.slug).toBe("en");
      expect(g.category, g.slug).toBe("rules");
      expect(GUIDES, g.slug).toContain(g);
      expect(g.reviewed, g.slug).toBe("2026-12-12");
      expect(JSON.stringify(g), g.slug).not.toMatch(MONEY);
      expect(guideSeoTitle(g).length, g.slug).toBeLessThanOrEqual(60);
      expect((g.seoDescription ?? "").length, g.slug).toBeLessThanOrEqual(155);
      for (const t of [g.title, g.h1, g.seoTitle ?? "", g.seoDescription ?? ""]) expect(unquoted(t), g.slug).not.toMatch(SNIPPET_BANNED);
      for (const t of guideTexts(g)) expect(unquoted(plainText(t)), g.slug).not.toMatch(BODY_BANNED);
    }
  });

  it("cite the regulators' and the FTC's own texts", () => {
    expect(hosts(BA)).toEqual(
      expect.arrayContaining(["www.ecfr.gov", "www.law.cornell.edu", "www.gdc-uk.org", "www.asa.org.uk", "www.ahpra.gov.au", "dcnz.org.nz", "www.dentalcouncil.ie", "adstandards.ie", "cdn.agilitycms.com", "www.ontario.ca"]),
    );
    expect(hosts(TR)).toEqual(expect.arrayContaining(["www.ecfr.gov", "www.ftc.gov", "www.law.cornell.edu", "www.ada.org", "support.google.com"]));
  });

  it("state the rules as the texts word them", () => {
    const ba = text(BA);
    expect(ba).toContain("“Actual results may vary”");
    expect(ba).toContain("§ 108.57(d)");
    expect(ba).toContain("255.2(b)");
    expect(ba).toContain("164.514(b)(2)(i)(Q)");
    expect(ba).toMatch(/signed and dated proof/);
    expect(ba).toMatch(/typical, not the exceptional/);
    expect(ba).toContain("11.7(b)");
    expect(ba).toMatch(/under 18/);
    // Ontario's texts do not name before-and-after images: the guide must not say they are allowed or banned there.
    expect(ba).toMatch(/do not name before-and-after images/);
    const tr = text(TR);
    for (const s of ["465.4", "465.5", "465.7(a)", "465.7(b)", "465.2(d)", "255.2(d)", "255.5", "164.508", "§ 108.57(c)(8)", "5.F.2", "5.F.7"]) expect(tr, s).toContain(s);
    expect(tr).toContain("21 October 2024");
    expect(tr).toMatch(/Example 11/);
    expect(tr).toMatch(/Consumer Review Fairness Act/);
  });

  it("do not claim the ADA Code mentions testimonials or before-and-after images by name", () => {
    for (const g of GUIDES.filter((x) => x.locale === "en")) {
      expect(guideTexts(g).join(" "), g.slug).not.toMatch(/advisory opinions address[^.]*(testimonials|before-and-after)/);
    }
  });

  it("each links the market or US guides, the checker, the landing and the preview, and is linked back", () => {
    for (const slug of [BA, TR]) {
      const targets = linksOf(slug);
      expect(new Set(targets.filter((t) => t.startsWith("guide:"))).size, slug).toBeGreaterThanOrEqual(3);
      for (const t of ["checker:", "landing:", "start:", "guide:dental-advertising-rules-us"]) expect(targets, `${slug} ${t}`).toContain(t);
      expect(bySlug(slug).faq.some((f) => /^No\. It is a general overview/.test(f.a)), slug).toBe(true);
    }
    for (const m of ["dental-advertising-rules-uk-gdc-asa", "dental-advertising-rules-australia-ahpra", "dental-advertising-rules-canada", "dental-advertising-rules-new-zealand", "dental-advertising-rules-ireland"]) {
      expect(linksOf(BA), m).toContain(`guide:${m}`);
    }
    expect(linksOf("dental-advertising-rules-us")).toEqual(expect.arrayContaining([`guide:${BA}`, `guide:${TR}`]));
    expect(linksOf("patient-consent-dental-social-media")).toContain(`guide:${BA}`);
    expect(linksOf("how-to-respond-to-negative-dental-reviews-hipaa")).toContain(`guide:${TR}`);
    expect(linksOf("google-business-profile-for-dentists")).toContain(`guide:${TR}`);
  });

  it("have a self canonical, no hreflang, a sitemap entry, FAQPage from the visible FAQ, and llms.txt answers", () => {
    const entries = dentvideoSitemapEntries();
    const txt = llmsTxt();
    const full = llmsFullTxt();
    for (const g of PHOTOS_REVIEWS_EN) {
      expect(translationsOf(g), g.slug).toEqual([g]);
      expect(guideAlternates(g), g.slug).toBeUndefined();
      expect(String(guideMetadata(g).alternates!.canonical), g.slug).toMatch(new RegExp(`${guidePath(g)}$`));
      expect(entries.find((e) => e.path === guidePath(g))?.lastmod, g.slug).toBe(g.updated);
      const faq = (guideJsonLd(g)["@graph"] as Node[]).find((n) => n["@type"] === "FAQPage") as unknown as { mainEntity: { name: string }[] };
      expect(faq.mainEntity.map((q) => q.name), g.slug).toEqual(g.faq.map((f) => f.q));
      const url = `https://dentvideo.com/guides/${g.slug}`;
      expect(txt.split("\n").find((l) => l.includes(g.takeaways![0])), g.slug).toContain(url);
      expect(full, g.slug).toContain(`URL: ${url}`);
    }
  });
});
