import { describe, expect, it, vi } from "vitest";

// next/font only works inside Next's compiler: any font is a class name here.
vi.mock("next/font/google", () => {
  const font = () => ({ className: "font", variable: "font", style: {} });
  return { IBM_Plex_Sans_Arabic: font, Noto_Sans_JP: font, Instrument_Serif: font, Plus_Jakarta_Sans: font };
});
vi.mock("next/navigation", () => ({
  usePathname: () => "/dentvideo/app",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import * as React from "react";
import { createElement } from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { LOCALES } from "@/content/dentvideo";
import { APP_TEXT } from "@/content/dentvideo-app";
import { HELP } from "@/content/help";
import { chromeWords } from "@/lib/dentvid/chrome-text";
import { fieldDir } from "@/lib/dentvid/field-dir";
import { SiteHeader } from "./chrome";
import { TopicRequests, enterSends } from "./clinic-requests";

// Under vitest the components compile with the classic JSX runtime (tsconfig keeps "preserve" for Next).
(globalThis as { React?: typeof React }).React = React;
const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const DIR = path.resolve(__dirname);

/** Defects from the 2026-11-30 sweep of the signed-in app and the sign-up funnel (8 languages × 390/820/1440). */
describe("UI sweep 2026-11-30", () => {
  it.each(LOCALES)("%s: the topic field has three lines, so the example and a long sentence are not cut off on a phone", (l) => {
    const form = html(createElement(TopicRequests, { locale: l, initial: [] }));
    // Three since 2026-12-07: with two, the German and Spanish examples lost their last line at 360 and 390 px.
    expect(form).toMatch(/<textarea[^>]*rows="3"/);
    expect(form).not.toMatch(/<input[^>]*type="text"/);
    // The button stays at the field's top beside it (sm+), not stretched to the two-line height.
    expect(form).toMatch(/<button[^>]*sm:self-start[^>]*data-topic-submit/);
  });

  it.each(LOCALES)("%s: an empty topic field follows the page's direction (Arabic example was left-aligned)", (l) => {
    const form = html(createElement(TopicRequests, { locale: l, initial: [] }));
    const field = form.match(/<textarea[^>]*>/)![0];
    expect(field).not.toContain('dir="auto"');
  });

  it("free-text fields: empty follows the page, typed text decides its own direction", () => {
    expect(fieldDir("")).toBeUndefined();
    expect(fieldDir("أقصر")).toBe("auto");
    expect(fieldDir("Shorter")).toBe("auto");
    const sources = ["clinic-requests.tsx", "account-panel.tsx"].map((f) => readFileSync(path.resolve(DIR, f), "utf8"));
    for (const src of sources) expect(src).not.toMatch(/<(textarea|input)[^>]*dir="auto"/);
  });

  it("Enter sends a topic; Shift+Enter and the Enter that ends an IME conversion do not", () => {
    expect(enterSends({ key: "Enter", shiftKey: false, isComposing: false })).toBe(true);
    expect(enterSends({ key: "Enter", shiftKey: true, isComposing: false })).toBe(false);
    expect(enterSends({ key: "Enter", shiftKey: false, isComposing: true })).toBe(false);
    expect(enterSends({ key: "a", shiftKey: false, isComposing: false })).toBe(false);
  });

  it("French says 'valider' throughout the review (no 'approuver' beside 'Valider' buttons)", () => {
    const fr = JSON.stringify(APP_TEXT.fr);
    expect(fr).not.toMatch(/approuv/i);
    expect(APP_TEXT.fr.library.review.start).toBe("Regarder et valider");
  });

  it.each(LOCALES)("%s: the help article quotes the review button exactly as the app labels it", (l) => {
    const steps = HELP[l].articles.approve.steps ?? [];
    expect(steps.join(" ")).toContain(APP_TEXT[l].library.review.start);
  });

  it.each(LOCALES)("%s: header links are 44px tall on a tablet (they were 39px)", (l) => {
    const out = html(createElement(SiteHeader, { t: chromeWords(l), locale: l, ready: true, quiet: false, signedIn: false }));
    const links = [...out.matchAll(/<a [^>]*class="hidden whitespace-nowrap[^"]*"/g)].map((m) => m[0]);
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) expect(a).toMatch(/py-2\.5 leading-6/);
  });

  it("app footer legal links are at least 44px wide on touch ('Terms', '返金' were 26-37px)", () => {
    const chrome = readFileSync(path.resolve(DIR, "chrome.tsx"), "utf8");
    const app = chrome.slice(chrome.indexOf("function AppFooter"));
    expect(app).toContain("inline-flex min-h-11 min-w-11 items-center rounded-md");
    expect(app).toContain("lg:min-h-0 lg:min-w-0");
  });

  it("plan-switch tiles drop the icon from sm up, so a two-line label is not split from it (de, pl)", () => {
    const panel = readFileSync(path.resolve(DIR, "account-panel.tsx"), "utf8");
    expect(panel).toContain('<ArrowLeftRight className="h-4 w-4 shrink-0 sm:hidden" aria-hidden="true" />');
    expect(panel).toMatch(/<Mail className="h-4 w-4 shrink-0 sm:hidden" aria-hidden="true" \/>\s*\{GROUP_CONTACT\[locale\]\.cta\}/);
  });
});
