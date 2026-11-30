import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dentvideo/app",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import * as React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { LOCALES, type Locale } from "@/content/dentvideo";
import { APP_TEXT } from "@/content/dentvideo-app";
import { REQUESTS_TEXT } from "@/content/dentvideo-requests";
import { HELP } from "@/content/help";
import { samplePost } from "@/lib/dentvid/posting-samples";
import { ItemCard, type LibraryItem } from "./library";

// Under vitest the components compile with the classic JSX runtime (tsconfig keeps "preserve" for Next).
(globalThis as { React?: typeof React }).React = React;
const decode = (h: string) => h.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const html = (el: React.ReactElement) => decode(renderToStaticMarkup(el));
const read = (rel: string) => readFileSync(path.resolve(__dirname, rel), "utf8");

const item = (over: Partial<LibraryItem> = {}): LibraryItem => ({
  id: "i1",
  kind: "generated",
  status: "ready",
  approval: "pending",
  title: "Bleeding gums",
  week_of: "2026-11-30",
  caption: "Two minutes, twice a day.",
  hashtags: ["dentist"],
  reasons: [],
  videoUrl: "/v.mp4",
  thumbUrl: "/v.jpg",
  photos: { suggested: ["a", "b"], chosen: [] },
  ...over,
} as LibraryItem);
const card = (l: Locale, it: LibraryItem) =>
  html(<ItemCard item={it} t={APP_TEXT[l].library} posted={false} locale={l} decide={async () => true} onChanged={() => {}} onOpen={() => {}} />);

/**
 * Defects from the 2026-11-30 sweep of the signed-in clinic app (library in every state, settings,
 * record, approve-and-share page, onboarding steps; 8 languages × 375/1280 from the dev previews),
 * each pinned where a test can see it.
 */
describe("UI sweep 2026-11-30 (clinic app)", () => {
  it.each(LOCALES)("%s: a card whose change is being made does not say \"Updating photos\"", (l) => {
    const t = APP_TEXT[l].library;
    const h = card(l, item({ change: { status: "working", reason: null, at: "2026-11-30T08:00:00.000Z" } }));
    expect(h).not.toContain(`${t.state.updating}</span>`);
    expect(h).toContain(`${t.state.making}</span>`);
    // A real photo update still says so.
    const photos = card(l, item({ photos: { suggested: ["a"], chosen: ["a"], status: "queued" } as LibraryItem["photos"] }));
    expect(photos).toContain(`${t.state.updating}</span>`);
  });

  it("the posting checklist wraps a long title onto two lines instead of cutting it (TR/ES/FR at 375px)", () => {
    const src = read("library.tsx");
    const line = src.split("\n").find((s) => s.includes("{v.title}</span>")) ?? "";
    expect(line).toContain("line-clamp-2");
    expect(line).not.toMatch(/\btruncate\b/);
  });

  it("the card's \"Caption and hashtags · Background photos\" row keeps its padding when it wraps (DE, PL at 375px)", () => {
    const src = read("library.tsx");
    const summary = src.split("\n").find((s) => s.includes("<summary") && s.includes("text-dv-teal")) ?? "";
    expect(summary).toMatch(/\bpy-2\b/);
  });

  it("Arabic names the subtitle format SRT: \"(.srt)\" was drawn as \"(srt.)\" right to left", () => {
    expect(REQUESTS_TEXT.ar.subtitles.download).not.toContain(".srt");
    expect(REQUESTS_TEXT.ar.subtitles.download).toContain("(SRT)");
    expect(HELP.ar.articles.captions.a).not.toMatch(/\.srt/);
    // The help still quotes the button as it reads.
    expect(HELP.ar.articles.captions.a).toContain(REQUESTS_TEXT.ar.subtitles.download);
  });

  it("the formal/informal choice speaks the page's language, not a list of four (DE, ES, TR, FR)", () => {
    const own: Partial<Record<Locale, [string, string]>> = { de: ["Sie", "du"], es: ["usted", "tú"], tr: ["siz", "sen"], fr: ["vous", "tu"] };
    for (const [l, [formal, informal]] of Object.entries(own) as [Locale, [string, string]][]) {
      const s = JSON.stringify(APP_TEXT[l]);
      expect(s, l).not.toContain("Sie, usted, vous, siz");
      expect(s, l).not.toContain("du, tú, tu, sen");
      expect(s, l).toContain(`(${l === "es" ? "de " : ""}${formal})`);
      expect(s, l).toContain(`(${l === "es" ? "de " : ""}${informal})`);
    }
  });

  it("dev previews: the share page plays a video in the page's language, the library shows the clinic's currency", () => {
    for (const l of LOCALES) expect(samplePost(l).videoUrl, l).toContain(`/samples/${l}/`);
    const dev = read("../../app/dentvideo/dev/app/page.tsx");
    expect(dev).toMatch(/<AppHomeView[\s\S]*?country=\{demoProfile\(locale\)\.country\}/);
  });
});
