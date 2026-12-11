import { describe, expect, it, vi } from "vitest";

// next/font only works inside Next's compiler: any font is a class name here.
vi.mock("next/font/google", () => {
  const font = () => ({ className: "font", variable: "font", style: {} });
  return { IBM_Plex_Sans_Arabic: font, Noto_Sans_JP: font, Instrument_Serif: font, Plus_Jakarta_Sans: font };
});
vi.mock("next/navigation", () => ({
  usePathname: () => "/dentvideo",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import * as React from "react";
import { createElement } from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { LOCALES } from "@/content/dentvideo";
import { ar } from "@/content/landing/ar";
import { AboutPage } from "./about";
import { Breadcrumbs } from "./guide-parts";

// Under vitest the components compile with the classic JSX runtime (tsconfig keeps "preserve" for Next).
(globalThis as { React?: typeof React }).React = React;
const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const DIR = path.resolve(__dirname);
const read = (rel: string) => readFileSync(path.resolve(DIR, rel), "utf8");

/** Every string inside a content object. */
function strings(v: unknown, out: string[] = []): string[] {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => strings(x, out));
  return out;
}

/**
 * Defects from the 2026-11-30 sweep of the public pages (home, pricing, guides, examples, sign-up,
 * log-in; 8 languages × 360/768/1280), each pinned where a test can see it.
 */
describe("UI sweep 2026-11-30 (public pages)", () => {
  it("a keyboard user sees where the logo upload is: the box around a hidden input gets the focus ring", () => {
    const css = read("../../app/dentvideo/dentvideo.css");
    // Was `label:has(> input.sr-only…)`: the teaser's file input sits in a span inside the label, so no ring.
    expect(css).toMatch(/\.dv :has\(> input\.sr-only:focus-visible\)\s*[,{]/);
    expect(css).not.toContain("label:has(> input.sr-only:focus-visible)");
    // The input is the direct child of the dashed box that draws the field.
    const teaser = read("teaser.tsx");
    const box = teaser.indexOf("border-dashed");
    const input = teaser.indexOf('<input type="file"');
    expect(box).toBeGreaterThan(-1);
    expect(input).toBeGreaterThan(box);
    expect(teaser.slice(box, input)).not.toMatch(/<\/span>\s*<\/label>/);
  });

  it("the play button on a sample phone is a circle (h-9 under the 44px dv-btn floor made it a 36×44 oval)", () => {
    const phone = read("phone.tsx");
    const cls = phone.match(/className="(dv-btn absolute bottom-2[^"]*)"/)?.[1] ?? "";
    expect(cls).toContain("h-11");
    expect(cls).toContain("w-11");
    // No smaller size at any breakpoint: .dv-btn keeps min-height 2.75rem, so width must match it.
    expect(cls).not.toMatch(/(^|\s)(\w+:)?[hw]-(8|9|10)(\s|$)/);
  });

  it("brand-colour swatches take a 44px tap on touch (32px dots in 44px buttons: polish 2026-12-02)", () => {
    const teaser = read("teaser.tsx");
    // dv-hit around dots 40px apart overlapped its neighbours by 4px; each dot is now its own 44px button.
    expect(teaser).toMatch(/className="dv-hit group flex h-11 w-11 items-center justify-center rounded-full"/);
    expect(teaser).toMatch(/<label className="dv-hit flex h-11 w-11 cursor-pointer/);
  });

  // The legal links sat in the landing's "Who is behind DentVideo"; since the home redesign (2026-12-10) on the About page.
  it.each(LOCALES)("%s: the trust section's legal links are at least 44px wide on touch (返金, Terms were 28-40px)", (l) => {
    const page = html(createElement(AboutPage, { locale: l }));
    // The one-word links (the long "Read the data processing agreement" link is wide anyway).
    const links = [...page.matchAll(/<a class="([^"]*min-h-11[^"]*lg:min-h-0[^"]*)" href="[^"]*\/(terms|privacy|refunds|dpa|imprint)"/g)];
    expect(links.length).toBeGreaterThanOrEqual(5);
    for (const [, cls] of links) expect(cls.split(" "), cls).toContain("min-w-11");
  });

  it("a guide's other-language links are at least 44px wide on touch (العربية was 36px)", () => {
    const guide = readFileSync(path.resolve(DIR, "../../app/dentvideo/guides/[slug]/page.tsx"), "utf8");
    const cls = guide.match(/hrefLang=\{o\.locale\} lang=\{o\.locale\} className="([^"]*)"/)?.[1] ?? "";
    expect(cls.split(" ")).toEqual(expect.arrayContaining(["min-h-11", "min-w-11", "justify-center"]));
  });

  it.each(LOCALES)("%s: a guide's breadcrumb links take a 44px-wide tap (the Arabic crumb was 21px)", (l) => {
    const crumbs = html(createElement(Breadcrumbs, { locale: l, items: [{ name: "DentVideo", href: "/dentvideo" }, { name: "x", href: "/dentvideo/guides" }, { name: "Page" }] }));
    const links = [...crumbs.matchAll(/<a [^>]*class="([^"]*)"/g)].map((m) => m[1]);
    expect(links).toHaveLength(2);
    for (const cls of links) expect(cls.split(" ")).toEqual(expect.arrayContaining(["dv-hit", "min-h-11"]));
    // The mirrored chevron (a transform, so painted above) must not swallow the tap box in Arabic.
    const chevrons = [...crumbs.matchAll(/<svg [^>]*class="([^"]*)"/g)].map((m) => m[1]);
    expect(chevrons).toHaveLength(2);
    for (const cls of chevrons) expect(cls.split(" ")).toContain("pointer-events-none");
  });

  it("Arabic: an English gloss in brackets never breaks over two lines (it rendered as 'merchant of) … (record')", () => {
    const glosses = strings(ar).flatMap((s) => s.match(/\([A-Za-z][^()]*\)/g) ?? []);
    expect(glosses.length).toBeGreaterThan(0);
    for (const g of glosses) expect(g, g).not.toMatch(/ /);
    expect(glosses).toContain("(merchant of record)");
  });
});
