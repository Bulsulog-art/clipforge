import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LOCALES } from "../dentvideo";
import { plainText, solutionTexts } from "../guides/text";
import { SOLUTIONS, solutionOf, solutionPath } from "./index";
import { CLAIMS, findClaim, withoutClaims } from "./claims";
import { pageClaims } from "./page-claims";
import { ANSWERS_AVATAR } from "./answers-avatar";
import { solutionAltPaths } from "@/lib/dentvid/seo-guides";
import { sitemapXml } from "@/lib/dentvid/sitemap";
import { llmsFullTxt, llmsTxt } from "@/lib/dentvid/llms";

/**
 * The comparison round of 2026-12-10 (docs/SEO_PLAN.md §17): "DentVideo or an
 * AI avatar tool?" in all eight languages, and O360 and Dear Doctor added to
 * the English library comparison. These checks sit on top of the general
 * solutions and claims tests.
 */

const SEO_PLAN = readFileSync(path.resolve(__dirname, "../../../../docs/SEO_PLAN.md"), "utf8");
const LIBRARY = solutionOf("en", "vs-library")!;
const NEW_PAGES = [...ANSWERS_AVATAR, LIBRARY];
const NEW_CLAIMS = ["toothflix-en-es", "o360-library", "o360-social", "deardoctor-library", "heygen-plans", "heygen-accuracy", "synthesia-ads", "synthesia-condition"];

/** "Free", "best", "#1" and "guarantee" in every site language (the rendered competitor claims are taken out first). */
const BANNED: RegExp[] = [
  /\bfree\b/i,
  /\bbest\b/i,
  /#\s?1\b|\bno\.? ?1\b|\bnr\.? ?1\b|\bnumber one\b/i,
  /\bguarantee/i,
  /kostenlos|gratis|gratuit|ücretsiz|bedava|無料|مجان|darmow|bezpłatn/i,
  /\bbeste[nrs]?\b|\bmejor(es)?\b|meilleur|en iyi|最高|一番|الأفضل|najlepsz/i,
];

/** Everything a reader sees on a page, minus quoted examples of restricted wording („schmerzfrei“, «sin dolor» …). */
function visible(p: (typeof SOLUTIONS)[number]): string {
  const text = [p.seoTitle, p.seoDescription, p.h1, p.nav, p.anchor, p.blurb, ...solutionTexts(p)].map(plainText).join("\n");
  return withoutClaims(text, p.locale).replace(/“[^”]*”|„[^“”]*[“”]|«[^»]*»|「[^」]*」|"[^"]*"/g, " ");
}

describe("comparison round 2026-12-10: inventory", () => {
  it("the avatar comparison exists once in each of the eight languages, with unique slugs", () => {
    expect(ANSWERS_AVATAR.map((p) => p.locale).sort()).toEqual([...LOCALES].sort());
    for (const l of LOCALES) expect(SOLUTIONS.filter((p) => p.kind === "vs-avatar" && p.locale === l), l).toHaveLength(1);
  });

  it("every new or changed page is in the sitemap and llms.txt, and its text in llms-full.txt", () => {
    const xml = sitemapXml();
    const txt = llmsTxt();
    const full = llmsFullTxt();
    for (const p of NEW_PAGES) {
      const url = `https://dentvideo.com${solutionPath(p).replace("/dentvideo", "")}`;
      expect(xml, p.slug).toContain(`<loc>${url}</loc>`);
      expect(txt, p.slug).toContain(`(${url})`);
      expect(full, p.slug).toContain(`## ${p.h1}`);
    }
    // The quick answers name the avatar page and the two libraries added today.
    expect(txt).toContain(solutionPath(solutionOf("en", "vs-avatar")!).replace("/dentvideo", ""));
    expect(txt).toMatch(/O360/);
    expect(txt).toMatch(/Dear Doctor/);
  });
});

describe("comparison round 2026-12-10: hreflang", () => {
  it("the eight avatar pages name each other and x-default (English), all reciprocal", () => {
    const en = solutionPath(solutionOf("en", "vs-avatar")!);
    for (const p of ANSWERS_AVATAR) {
      const alt = solutionAltPaths(p)!;
      expect(Object.keys(alt).sort(), p.slug).toEqual([...LOCALES, "x-default"].sort());
      expect(alt["x-default"]).toBe(en);
      for (const o of ANSWERS_AVATAR) {
        expect(alt[o.locale], `${p.slug} → ${o.locale}`).toBe(solutionPath(o));
        expect(solutionAltPaths(o), `${o.slug} ↔ ${p.slug}`).toEqual(alt);
      }
    }
  });

  it("the sitemap carries the same alternates for every avatar page", () => {
    const xml = sitemapXml();
    for (const p of ANSWERS_AVATAR) {
      for (const o of ANSWERS_AVATAR) {
        expect(xml, `${p.slug} → ${o.locale}`).toContain(`hreflang="${o.locale}" href="https://dentvideo.com/videos/${o.slug}"`);
      }
    }
  });
});

describe("comparison round 2026-12-10: wording", () => {
  it("no page says free, best, #1 or guarantee in any language (outside quoted examples and sourced claims)", () => {
    for (const p of NEW_PAGES) for (const re of BANNED) expect(visible(p), `${p.slug}: ${re}`).not.toMatch(re);
  });

  it("each avatar page links the live preview and a guide of its own language, and names no price of DentVideo's own", () => {
    for (const p of ANSWERS_AVATAR) {
      const t = solutionTexts(p).join(" ");
      expect(t, p.slug).toContain("(start:)");
      expect(t, p.slug).toMatch(/\(guide:[a-z0-9-]+\)/);
      expect(withoutClaims(t, p.locale), p.slug).not.toMatch(/[$€£₺]\s?\d|\d\s?(€|TL\b|zł)/);
    }
  });

  it("the library page opens with a direct answer of 40 to 60 words, and answers the implant question", () => {
    const words = LIBRARY.intro.split(/\s+/).length;
    expect(words).toBeGreaterThanOrEqual(40);
    expect(words).toBeLessThanOrEqual(60);
    expect(LIBRARY.sections.some((s) => /dental implants/.test(s.heading))).toBe(true);
    const options = solutionOf("en", "options")!;
    const social = options.sections.find((s) => /social media/.test(s.heading) && /post/.test(s.heading))!;
    const n = social.paragraphs.join(" ").split(/\s+/).length;
    expect(n).toBeGreaterThanOrEqual(40);
    expect(n).toBeLessThanOrEqual(70);
  });
});

describe("comparison round 2026-12-10: sources", () => {
  it("every claim quoted on the new pages is in the source list in docs/SEO_PLAN.md, with its URL and date", () => {
    const quoted = new Set(NEW_PAGES.flatMap((p) => pageClaims(p).map((c) => c.id)));
    for (const id of NEW_CLAIMS) expect(quoted.has(id), `${id} is not quoted on any new page`).toBe(true);
    for (const id of quoted) {
      const c = findClaim(id);
      const row = SEO_PLAN.split("\n").find((l) => l.includes(`\`${c.id}\``));
      expect(row, `${c.id} is missing from the SEO_PLAN source list`).toBeDefined();
      expect(row!, c.id).toContain(c.url);
      expect(row!, c.id).toContain(c.checked);
    }
  });

  it("each avatar page quotes HeyGen and Synthesia only through dated claims from their own sites", () => {
    for (const p of ANSWERS_AVATAR) {
      const ids = pageClaims(p).map((c) => c.id).sort();
      expect(ids, p.slug).toEqual(["heygen-accuracy", "heygen-plans", "synthesia-ads", "synthesia-condition"]);
    }
    for (const c of CLAIMS.filter((x) => NEW_CLAIMS.includes(x.id))) expect(c.checked).toBe("2026-12-10");
  });
});
