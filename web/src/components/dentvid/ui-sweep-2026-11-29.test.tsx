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
import { LANDING, LOCALES } from "@/content/dentvideo";
import { APP_TEXT, fmt } from "@/content/dentvideo-app";
import { DentVideoLanding } from "./landing";
import { TopicRequests, type TopicView } from "./clinic-requests";
import { HelpLink } from "./help-link";
import { Library, type LibraryItem } from "./library";

// Under vitest the components compile with the classic JSX runtime (tsconfig keeps "preserve" for Next).
(globalThis as { React?: typeof React }).React = React;
const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const DIR = path.resolve(__dirname);

const WEEK = "2026-11-23";
let seq = 0;
const item = (over: Partial<LibraryItem> = {}): LibraryItem => ({
  id: `i${String(++seq).padStart(3, "0")}`,
  kind: "generated",
  status: "ready",
  approval: "pending",
  title: `Video ${seq}`,
  week_of: WEEK,
  reasons: [],
  videoUrl: "/v.mp4",
  thumbUrl: "/v.jpg",
  ...over,
});
const topics: TopicView[] = [{ id: "00000000-0000-4000-8000-0000000000a1", text: "What happens at a check-up", status: "pending", reason: null, week_of: null }];

/** Defects from the 2026-11-29 sweep (8 languages × 390/768/1440), each pinned where a test can see it. */
describe("UI sweep 2026-11-29", () => {
  it.each(LOCALES)("%s: the topic form puts the counter under the field, and the button beside the field at its height", (l) => {
    const form = html(createElement(TopicRequests, { locale: l, initial: topics }));
    const input = form.indexOf("<textarea");
    const count = form.indexOf("-count\"");
    const button = form.indexOf("data-topic-submit");
    // Phones read field, counter, button (the counter used to sit under the button).
    expect(input).toBeGreaterThan(-1);
    expect(count).toBeGreaterThan(input);
    expect(button).toBeGreaterThan(count);
    // The field's own top margin pushed it 6px below the button's top on desktop.
    expect(form).toMatch(/<textarea[^>]*class="[^"]*!mt-0/);
    expect(form).toMatch(/<button[^>]*sm:row-start-1[^>]*data-topic-submit/);
  });

  it("the week's skipped topics continue the list of weeks, above the suggestion card (not glued under it)", () => {
    const items = [...Array.from({ length: 4 }, () => item()), item({ title: "Implants for everyone over 60", status: "rejected", reasons: ["skipped"], videoUrl: undefined, thumbUrl: undefined })];
    const page = html(createElement(Library, { locale: "en", items, canStartWeek: false, currentWeek: WEEK, topics }));
    const notMade = page.indexOf(fmt(APP_TEXT.en.library.notMadeHeading, { n: 1 }));
    const card = page.indexOf("What happens at a check-up");
    expect(notMade).toBeGreaterThan(-1);
    expect(card).toBeGreaterThan(notMade);
  });

  it("the week line keeps 'This week · date' together and gives the clinic its own line on a phone (no line ends on '·')", () => {
    const page = html(createElement(Library, { locale: "en", items: [item()], canStartWeek: false, currentWeek: WEEK, clinicName: "Sample Dental Practice" }));
    expect(page).toMatch(/max-sm:basis-full[^>]*>(<[^>]+>)*Sample Dental Practice/);
    expect(page).toContain('class="whitespace-nowrap">This week');
  });

  it("a help link that wraps keeps its icon on the first line", () => {
    const link = html(createElement(HelpLink, { locale: "en", id: "topics" }));
    expect(link).toContain("items-start");
    expect(link).not.toContain("items-center");
    expect(link).toContain("mt-0.5 h-4 w-4");
  });

  it.each(LOCALES)("%s: Group is one row only from lg (on a tablet its text was a column of five short lines)", (l) => {
    const page = html(createElement(DentVideoLanding, { locale: l }));
    const group = page.match(/<li class="([^"]*)" data-tier="group"/)?.[1] ?? "";
    expect(group.split(" ")).toContain("lg:flex-row");
    expect(group).not.toContain("md:flex-row");
  });

  it("a currency in running copy never wraps away from its number", () => {
    expect(LANDING.tr.compare.cost.agency).toContain("65.000 TL");
    expect(LANDING.de.compare.cost.agency).toContain("800 €");
    expect(LANDING.de.compare.cost.agency).toContain("2.000 €");
  });

  it("compact controls get a 44px tap area (dv-hit): caption tabs, service chips, sub-processor links", () => {
    const css = readFileSync(path.resolve(DIR, "../../app/dentvideo/dentvideo.css"), "utf8");
    expect(css).toMatch(/\.dv-hit::after\s*\{[^}]*width: max\(100%, 2\.75rem\);[^}]*height: max\(100%, 2\.75rem\);/);
    for (const f of ["share-kit.tsx", "clinic-form.tsx", "legal-page.tsx", "help-check-sources.tsx"]) expect(readFileSync(path.resolve(DIR, f), "utf8"), f).toContain("dv-hit");
  });

  it("footer links that wrap to two lines keep the one-line rows' spacing on touch", () => {
    const chrome = readFileSync(path.resolve(DIR, "chrome.tsx"), "utf8");
    expect(chrome).toContain('const tap = "inline-flex min-h-11 min-w-11 items-center py-2.5 leading-snug lg:min-h-0 lg:min-w-0 lg:py-0"');
  });
});
