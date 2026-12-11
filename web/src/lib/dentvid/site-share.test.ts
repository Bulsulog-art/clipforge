import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { dentvideoPublicUrl, routeForHost } from "./host";
import { DV_HOME_CARD_PATH, DV_OPEN_GRAPH, DV_TWITTER, notFoundShareMetadata } from "./site-share";

const APP = path.resolve(__dirname, "../../app/dentvideo");
const canonical = (p: string) => dentvideoPublicUrl(p, "https://dentvideo.com", "https://clipforge.bulsulabs.com");
const beforeCanonical = (p: string) => dentvideoPublicUrl(p, undefined, "https://clipforge.bulsulabs.com");

type Img = { url: string; width: number; height: number };
const images = (m: ReturnType<typeof notFoundShareMetadata>) => ({
  og: (m.openGraph as { images: Img[] }).images,
  tw: (m.twitter as { images: Img[] }).images,
});

describe("the 404's share card", () => {
  it("is the English landing's card at its visitor-facing address on dentvideo.com", () => {
    const { og, tw } = images(notFoundShareMetadata(canonical));
    expect(og).toEqual([expect.objectContaining({ url: "https://dentvideo.com/opengraph-image", width: 1200, height: 630 })]);
    expect(tw).toEqual(og);
  });

  it("is the in-app card on the app's own host before dentvideo.com is canonical", () => {
    const { og } = images(notFoundShareMetadata(beforeCanonical));
    expect(og[0].url).toBe("https://clipforge.bulsulabs.com/dentvideo/opengraph-image");
  });

  it("never carries the requested address: the old card was /dentvideo/<unknown>/opengraph-image, itself a 404", () => {
    for (const url of [canonical, beforeCanonical]) {
      const { og, tw } = images(notFoundShareMetadata(url));
      for (const img of [...og, ...tw]) expect(new URL(img.url).pathname).toMatch(/^(?:\/dentvideo)?\/opengraph-image$/);
    }
  });

  it("keeps the site's share text (an openGraph/twitter object replaces the layout's whole)", () => {
    const m = notFoundShareMetadata(canonical);
    expect(m.openGraph).toMatchObject(DV_OPEN_GRAPH);
    expect(m.twitter).toMatchObject(DV_TWITTER);
  });

  it("points at a card route that exists for every request: no parameters, not under a dynamic segment", () => {
    expect(DV_HOME_CARD_PATH).toBe("/dentvideo/opengraph-image");
    const file = path.join(APP, "opengraph-image.tsx");
    expect(fs.existsSync(file)).toBe(true);
    const src = fs.readFileSync(file, "utf8");
    expect(src).not.toMatch(/generateStaticParams|notFound\(/);
  });

  it("is what the DentVideo 404 uses, and the layout shares its text", () => {
    const notFound = fs.readFileSync(path.join(APP, "not-found.tsx"), "utf8");
    expect(notFound).toMatch(/\.\.\.notFoundShareMetadata\(\)/);
    const layout = fs.readFileSync(path.join(APP, "layout.tsx"), "utf8");
    // …and names the English landing's card at its public address (lib/dentvid/site-share shareImage).
    expect(layout).toMatch(/openGraph: \{ \.\.\.DV_OPEN_GRAPH, images: \[shareImage\("\/dentvideo"\)\] \}/);
    expect(layout).toMatch(/twitter: \{ \.\.\.DV_TWITTER, images: \[shareImage\("\/dentvideo"\)\] \}/);
  });

  it("its visitor-facing address is served by the dentvideo.com rewrite, like every card's", () => {
    expect(routeForHost("dentvideo.com", "/opengraph-image", "")).toEqual({ kind: "rewrite", path: DV_HOME_CARD_PATH });
    expect(routeForHost("dentvideo.com", "/tr/opengraph-image", "?adbcc936fd9e1b4d")).toEqual({ kind: "rewrite", path: "/dentvideo/tr/opengraph-image" });
    expect(routeForHost("dentvideo.com", "/guides/x/opengraph-image", "")).toEqual({ kind: "rewrite", path: "/dentvideo/guides/x/opengraph-image" });
    // The in-app address keeps working too (every other page's og:image still uses it).
    expect(routeForHost("dentvideo.com", DV_HOME_CARD_PATH, "")).toEqual({ kind: "next" });
  });
});
