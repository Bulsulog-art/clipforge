import { describe, expect, it, vi } from "vitest";

// next/font only works inside Next's compiler: any font is a family name here.
vi.mock("next/font/google", () => {
  const font = (o: { subsets?: string[] }) => ({ className: "font", variable: "font", style: { fontFamily: `'IBM Plex Sans Arabic', 'IBM Plex Sans Arabic Fallback', Geeza Pro, sans-serif` }, subsets: o?.subsets });
  return { IBM_Plex_Sans_Arabic: font, Noto_Sans_JP: font, Instrument_Serif: font, Plus_Jakarta_Sans: font };
});

import * as React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { arabicStack, ARABIC_FALLBACKS } from "./font-ar-stack";
import { ArabicPageFont } from "./font-ar-page";
import { ArabicFont } from "./font-ar";

(globalThis as { React?: typeof React }).React = React;
const DIR = path.resolve(__dirname);
const read = (rel: string) => readFileSync(path.resolve(DIR, rel), "utf8");
const css = read("../../app/dentvideo/dentvideo.css");
/** The declarations of the first rule whose selector contains `selector`. */
const rule = (selector: string) => {
  const i = css.indexOf(selector);
  expect(i, selector).toBeGreaterThan(-1);
  return css.slice(css.indexOf("{", i) + 1, css.indexOf("}", i));
};

/**
 * Polish after the UI sweep of 2026-12-02. The measurements behind each block (Playwright, local
 * production build) are in the PR; the scripts that repeat them are web/scripts/dentvideo-tap-targets.mjs,
 * dentvideo-hyphenation-check.mjs and dentvideo-cls-check.mjs.
 */
describe("tap targets: 44 px on controls that look smaller", () => {
  it("the design system's hit box is at least 44 px each way, centred on the control", () => {
    const hit = rule(":where(.dv) .dv-hit::after");
    expect(hit).toContain("width: max(100%, 2.75rem)");
    expect(hit).toContain("height: max(100%, 2.75rem)");
    expect(hit).toContain("translate(-50%, -50%)");
  });

  it("landing swatches: 32 px dots in 44 px buttons side by side, the colour picker in a 44 px label (no shared hit areas)", () => {
    const teaser = read("teaser.tsx");
    // dv-hit too: a rounded-full box is hit-tested as its circle (measured: 85% of the 44 px square without it).
    expect(teaser).toContain('className="dv-hit group flex h-11 w-11 items-center justify-center rounded-full"');
    expect(teaser).toMatch(/<label className="dv-hit flex h-11 w-11 cursor-pointer[^"]*"[^>]*>\s*<span className="relative inline-flex h-8 w-8/);
    // No gap between the 44 px buttons (a gap would only move the dots further apart), and the row may wrap whole rows.
    expect(teaser).toMatch(/className="-ms-1\.5 mt-1\.5 flex min-h-12 flex-wrap items-center" role="group"/);
    expect(teaser).not.toMatch(/dv-hit h-8 w-8/);
  });

  it("Settings swatches: the same 44 px square", () => {
    expect(read("clinic-form.tsx")).toContain('className="dv-hit group flex h-11 w-11 items-center justify-center rounded-full"');
  });

  it("help center: each answer's link icon (a 32 px box) takes a 44 px tap", () => {
    expect(read("help-center.tsx")).toMatch(/className="dv-hit -m-2 inline-flex shrink-0 rounded-md p-2[^"]*" aria-label=\{a\.q\}/);
  });

  it("Settings service chips and the caption tabs (36 px tall) carry the 44 px hit box", () => {
    expect(read("clinic-form.tsx")).toMatch(/className=\{`dv-hit inline-flex min-h-9 items-center gap-1 rounded-full/);
    expect(read("share-kit.tsx")).toMatch(/className=\{`dv-hit min-h-9 rounded-full px-3/);
  });
});

describe("German and Polish hyphenation", () => {
  it("only long words hyphenate: 10 letters or more, at least 4 on each side (and Safari's own limits)", () => {
    const body = rule(".dv :lang(de) :is(p, li, dd, td)");
    expect(body).toContain("hyphens: auto");
    expect(body).toContain("hyphenate-limit-chars: 10 4 4");
    expect(body).toContain("-webkit-hyphenate-limit-before: 4");
    expect(body).toContain("-webkit-hyphenate-limit-after: 4");
  });

  it("headlines, labels, buttons and plan card features never hyphenate, and a long compound wraps instead of sticking out", () => {
    const keep = rule(".dv :lang(de) :is(h1, h2, h3, h4,");
    expect(keep).toContain("hyphens: manual");
    expect(keep).toContain("overflow-wrap: break-word");
    for (const s of ["h1", "h2", "h3", "button", "label", ".dv-btn", ".dv-display", ".dv-keep-words *"]) {
      expect(css).toMatch(new RegExp(`\\.dv :lang\\(de\\) :is\\([^)]*${s.replace(/[.*]/g, (c) => `\\${c}`)}[,)]`));
      expect(css).toMatch(new RegExp(`\\.dv :lang\\(pl\\) :is\\([^)]*${s.replace(/[.*]/g, (c) => `\\${c}`)}[,)]`));
    }
    // It outranks the "auto" rule on an <li>: a class in its :is() list.
    expect(read("landing.tsx")).toContain('<ul className="dv-keep-words mt-6 space-y-3 border-t border-dv-line pt-6">');
    expect(read("plan-panel.tsx")).toContain('<ul className="dv-keep-words mt-6 space-y-3 border-t border-dv-line pt-6">');
  });
});

describe("Arabic web font: no layout shift when it arrives", () => {
  it("metric-matched local fallbacks for every weight band, nothing downloaded", () => {
    const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]);
    for (const name of ["DV Arabic Noto Sans", "DV Arabic Noto Naskh", "DV Arabic DejaVu"]) {
      const mine = faces.filter((f) => f.includes(`font-family: "${name}"`));
      expect(mine.map((f) => /font-weight: ([\d ]+);/.exec(f)?.[1]), name).toEqual(["1 450", "451 549", "550 649", "650 1000"]);
      for (const f of mine) {
        expect(f).toMatch(/src: (local\("[^"]+"\)(, )?)+;/);
        expect(f).not.toContain("url(");
        for (const d of ["size-adjust", "ascent-override", "descent-override", "line-gap-override"]) expect(f, `${name} ${d}`).toMatch(new RegExp(`${d}: \\d+(\\.\\d+)?%;`));
        // The Arabic letters and the spaces between them only: Latin is left to the Latin fallbacks.
        expect(f).toMatch(/unicode-range: U\+0020, U\+00A0, U\+0600-06FF/);
      }
    }
    expect(faces.some((f) => f.includes('font-family: "DV Arabic Latin"') && f.includes('local("Liberation Sans")') && f.includes("size-adjust: 101.17%"))).toBe(true);
  });

  it("the stack: Plex, then the matched fallbacks, then next/font's own", () => {
    expect(arabicStack("'IBM Plex Sans Arabic', 'IBM Plex Sans Arabic Fallback', Geeza Pro, sans-serif")).toBe(
      `'IBM Plex Sans Arabic', ${ARABIC_FALLBACKS.join(", ")}, 'IBM Plex Sans Arabic Fallback', Geeza Pro, sans-serif`,
    );
    expect(arabicStack(undefined).startsWith('"IBM Plex Sans Arabic", "DV Arabic Noto Sans"')).toBe(true);
    for (const el of [React.createElement(ArabicPageFont), React.createElement(ArabicFont)]) {
      expect(renderToStaticMarkup(el)).toContain(`--dv-font-ar:'IBM Plex Sans Arabic', "DV Arabic Noto Sans", "DV Arabic Noto Naskh", "DV Arabic DejaVu", "DV Arabic Latin", 'IBM Plex Sans Arabic Fallback'`);
    }
    expect(css).toContain('--dv-font-ar: "IBM Plex Sans Arabic", "DV Arabic Noto Sans", "DV Arabic Noto Naskh", "DV Arabic DejaVu", "DV Arabic Latin";');
  });

  it("the Arabic pages preload the face's Latin files too; the app (every clinic) does not", () => {
    expect(read("font-ar-page.tsx")).toMatch(/subsets: \["arabic", "latin"\]/);
    expect(read("font-ar.tsx")).toMatch(/subsets: \["arabic"\]/);
    expect(read("font-ar-face.tsx")).toMatch(/subsets: \["arabic"\],[\s\S]*preload: false/);
    const layout = read("../../app/dentvideo/ar/layout.tsx");
    expect(layout).toContain("<ArabicPageFont />");
    expect(layout).not.toContain("<ArabicFont />");
    // Still swap: the brand face replaces the matched fallback once it is in (optional would keep the fallback on a first visit over 4G).
    for (const f of ["font-ar-page.tsx", "font-ar.tsx", "font-ar-face.tsx"]) expect(read(f), f).toContain('display: "swap"');
  });
});
