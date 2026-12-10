import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Metadata } from "next";
import { NextRequest } from "next/server";
import { GUIDES, GUIDE_HUB_LOCALES, LANDING_PATH, LOCALES, guidePath } from "@/content/dentvideo";
import { LEGAL_KINDS, legalPath } from "@/content/legal";
import { SOLUTIONS, solutionPath } from "@/content/solutions";
import { EXAMPLES, EXAMPLES_PATH, examplePath } from "@/content/dentvideo-examples";
import { HELP_PATH } from "@/content/help";
import { ABOUT_PATH, CHECKER_PATH, GUIDES_INDEX_PATH } from "@/content/guides/ui";
import { landingMetadata } from "./seo";
import {
  aboutMetadata,
  checkerMetadata,
  dentvideoSitemapEntries,
  exampleMetadata,
  examplesHubMetadata,
  guideMetadata,
  guidesIndexMetadata,
  helpMetadata,
  legalMetadata,
  solutionMetadata,
} from "./seo-guides";
import { KNOWN_OG_PATHS } from "./og-paths.generated";
import { OG_ROBOTS, isKnownOgPath } from "./og-guard";
import { cardPathOf, shareImage, withShareCard } from "./site-share";
import { demoMetadata } from "@/components/dentvid/demo-page";

/**
 * Search Console, 2026-12-10: 9 of the 10 "crawled, not indexed" URLs were share cards at
 * dentvideo.com/dentvideo/…/opengraph-image. Next names a file-based card by its in-app path; every
 * page now names its own card at the public address, and the cards say noindex.
 */

const ORIGIN = "https://dentvideo.com";
beforeAll(() => vi.stubEnv("NEXT_PUBLIC_DENTVIDEO_URL", ORIGIN));
afterAll(() => vi.unstubAllEnvs());

/** Every page type in every language, as the page builds its metadata (called after the env is set). */
function pages(): { path: string; meta: () => Metadata }[] {
  return [
    ...LOCALES.map((l) => ({ path: LANDING_PATH[l], meta: () => landingMetadata(l) })),
    ...GUIDE_HUB_LOCALES.map((l) => ({ path: GUIDES_INDEX_PATH[l], meta: () => guidesIndexMetadata(l) })),
    ...LOCALES.map((l) => ({ path: ABOUT_PATH[l], meta: () => aboutMetadata(l) })),
    ...LOCALES.map((l) => ({ path: CHECKER_PATH[l], meta: () => checkerMetadata(l) })),
    ...LOCALES.map((l) => ({ path: EXAMPLES_PATH[l], meta: () => examplesHubMetadata(l) })),
    ...LOCALES.map((l) => ({ path: HELP_PATH[l], meta: () => helpMetadata(l) })),
    ...EXAMPLES.map((e) => ({ path: examplePath(e), meta: () => exampleMetadata(e) })),
    ...GUIDES.map((g) => ({ path: guidePath(g), meta: () => guideMetadata(g) })),
    ...SOLUTIONS.map((p) => ({ path: solutionPath(p), meta: () => solutionMetadata(p) })),
    // The noindex legal pages too: a shared link to them unfurls all the same.
    ...LEGAL_KINDS.flatMap((k) => LOCALES.map((l) => ({ path: legalPath(k, l), meta: () => legalMetadata(k, l) }))),
  ];
}

type Img = { url: string; width?: number; height?: number; type?: string };
const imagesOf = (m: Metadata) => ({
  og: ((m.openGraph as { images?: Img[] } | undefined)?.images ?? []) as Img[],
  tw: ((m.twitter as { images?: Img[] } | undefined)?.images ?? []) as Img[],
});

describe("share-card URLs", () => {
  it("cover every sitemap page and every language", () => {
    const covered = new Set(pages().map((p) => p.path));
    for (const e of dentvideoSitemapEntries()) expect(covered.has(e.path), e.path).toBe(true);
    const langs = new Set(pages().map((p) => p.path.split("/")[2] ?? "en"));
    for (const l of LOCALES.filter((x) => x !== "en")) expect(langs.has(l), l).toBe(true);
  });

  it("name the page's own card at its public address, never under /dentvideo/", () => {
    for (const p of pages()) {
      const { og, tw } = imagesOf(p.meta());
      const want = `${ORIGIN}${cardPathOf(p.path).replace(/^\/dentvideo/, "")}`;
      expect(og, p.path).toEqual([expect.objectContaining({ url: want, width: 1200, height: 630, type: "image/png" })]);
      expect(tw, p.path).toEqual(og);
      expect(new URL(want).pathname, p.path).not.toMatch(/^\/dentvideo(\/|$)/);
    }
  });

  it("point at a card that the app really serves (og-paths.generated)", () => {
    const known = new Set(KNOWN_OG_PATHS);
    for (const p of pages()) expect(known.has(cardPathOf(p.path)), cardPathOf(p.path)).toBe(true);
  });

  it("are the English landing's at the site root", () => {
    expect(shareImage("/dentvideo").url).toBe(`${ORIGIN}/opengraph-image`);
    expect(shareImage("/dentvideo/de").url).toBe(`${ORIGIN}/de/opengraph-image`);
    expect(shareImage("/dentvideo/guides/patient-education-videos").url).toBe(`${ORIGIN}/guides/patient-education-videos/opengraph-image`);
  });

  it("keep the in-app address on the app's own host before dentvideo.com is canonical", () => {
    const before = (p: string) => `https://clipforge.bulsulabs.com${p}`;
    expect(shareImage("/dentvideo/de", "DentVideo", before).url).toBe("https://clipforge.bulsulabs.com/dentvideo/de/opengraph-image");
  });

  it("keep the rest of the share text", () => {
    const m = withShareCard({ openGraph: { title: "T", description: "D" }, twitter: { card: "summary_large_image", title: "T" } }, "/dentvideo/fr");
    expect(m.openGraph).toMatchObject({ title: "T", description: "D" });
    expect(m.twitter).toMatchObject({ card: "summary_large_image", title: "T" });
  });

  it("on a clinic's demo page are the landing's card at its public address", () => {
    for (const l of LOCALES) {
      const m = demoMetadata(l, { clinicName: "Klinik", hasLogo: false, colour: "#0f766e" } as never);
      const { og, tw } = imagesOf(m);
      const want = `${ORIGIN}${cardPathOf(LANDING_PATH[l]).replace(/^\/dentvideo/, "")}`;
      expect(og[0]?.url, l).toBe(want);
      expect(String(tw[0]), l).toBe(want);
    }
  });

  it("are never built from an in-app path by hand in a page or component", () => {
    const roots = [path.resolve(__dirname, "../../app/dentvideo"), path.resolve(__dirname, "../../components/dentvid")];
    const walk = (d: string): string[] =>
      fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(d, e.name);
        if (e.isDirectory()) return walk(p);
        return /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : [];
      });
    const files = roots.flatMap(walk);
    for (const f of files) expect(fs.readFileSync(f, "utf8"), f).not.toMatch(/\/opengraph-image`/);
  });
});

describe("every DentVideo page names its share card itself", () => {
  // Next attaches the nearest opengraph-image file to every page below it, at its in-app address, unless the
  // page's own metadata names an image; the layout's images do not count (measured in a production build).
  const NAMES_CARD =
    /withShareCard|shareImage|notFoundShareMetadata|adminMeta|devPreviewMeta|demoRouteMetadata|\b(landing|guide|guidesIndex|about|checker|help|solution|examplesHub|example|legal)Metadata\(/;

  function pageFiles(d = path.resolve(__dirname, "../../app/dentvideo")): string[] {
    return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(d, e.name);
      if (e.isDirectory()) return pageFiles(p);
      return /^(page|not-found)\.tsx$/.test(e.name) ? [p] : [];
    });
  }

  /**
   * Known gap (measured in a production build of Next 15.5.29, 2026-12-10): on these signed-in or e-mailed,
   * noindex, dynamically rendered pages og:image stays the in-app card (dentvideo.com/dentvideo/opengraph-image?…)
   * even when the page, or a layout of its own, names the card; twitter:image is right (from the DentVideo layout).
   * The card itself answers 200 with X-Robots-Tag: noindex. Not fixed here; see the PR.
   */
  const KNOWN_GAP = /dentvideo\/(app|post|reset|account-deleted|admin|dev|preview-demo)\//;

  it("every page with metadata uses a helper that names the card at its public address", () => {
    const files = pageFiles();
    expect(files.length).toBeGreaterThan(40);
    for (const f of files) {
      const src = fs.readFileSync(f, "utf8");
      if (!/generateMetadata|export const metadata/.test(src) || KNOWN_GAP.test(f)) continue;
      // A page whose metadata only ever 404s names nothing (the DentVideo 404's own metadata applies).
      if (/generateMetadata\(\)[^{]*\{\s*notFound\(\);/.test(src)) continue;
      expect(src, path.relative(process.cwd(), f)).toMatch(NAMES_CARD);
    }
  });
});

describe("share cards are not for the index", () => {
  vi.mock("@supabase/ssr", () => ({
    createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }),
  }));
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:9";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";

  async function get(host: string, p: string) {
    const { middleware } = await import("@/middleware");
    return middleware(new NextRequest(`https://${host}${p}`, { headers: { host } }));
  }

  it("recognises only real cards", () => {
    expect(isKnownOgPath("/dentvideo/de/opengraph-image")).toBe(true);
    expect(isKnownOgPath("/dentvideo/opengraph-image")).toBe(true);
    expect(isKnownOgPath("/dentvideo/de")).toBe(false);
    expect(isKnownOgPath("/dentvideo/guides/zz-not-real/opengraph-image")).toBe(false);
  });

  it.each(["/opengraph-image", "/de/opengraph-image", "/ja/guides/opengraph-image", "/guides/patient-education-videos/opengraph-image"])(
    "says noindex on the public card dentvideo.com%s, which still reaches the card route",
    async (p) => {
      const res = await get("dentvideo.com", p);
      expect(res.headers.get("x-robots-tag")).toBe(OG_ROBOTS);
      expect(new URL(res.headers.get("x-middleware-rewrite") ?? "").pathname).toBe(`/dentvideo${p}`);
    },
  );

  it("says noindex on the old in-app address too (already crawled), and serves it in place", async () => {
    const res = await get("dentvideo.com", "/dentvideo/de/opengraph-image");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(res.headers.get("x-robots-tag")).toBe(OG_ROBOTS);
  });

  it.each(["/", "/de", "/guides/patient-education-videos"])("leaves the page dentvideo.com%s indexable", async (p) => {
    const res = await get("dentvideo.com", p);
    expect(res.headers.get("x-robots-tag")).toBeNull();
  });

  it("still 404s an unknown card before the route", async () => {
    const res = await get("dentvideo.com", "/guides/zz-not-real-xq1/opengraph-image");
    expect(res.status).toBe(404);
    expect(res.headers.get("x-robots-tag")).toBeNull();
  });
});
