import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dentvideo/app",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LOCALES, type Locale } from "@/content/dentvideo";
import { APP_TEXT } from "@/content/dentvideo-app";
import { WEEK_OPTIONS_TEXT, weekOptionsText } from "@/content/dentvideo-week-options";
import { SHARE_PAGES_TEXT, shareLinkText } from "@/content/dentvideo-share-pages";
import { skippableWeeks, SKIP_AHEAD_WEEKS, SKIP_MAX } from "@/lib/dentvid/skip-weeks";
import { ItemCard, type LibraryExtras, type LibraryItem } from "./library";
import { SkipWeeks } from "./skip-weeks";
import { WaitingRoomLink } from "./share-links";

(globalThis as { React?: typeof React }).React = React;
const decode = (h: string) => h.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const html = (el: React.ReactElement) => decode(renderToStaticMarkup(el));

const item = (over: Partial<LibraryItem> = {}): LibraryItem => ({
  id: "i1",
  kind: "generated",
  status: "ready",
  approval: "pending",
  title: "Bleeding gums",
  week_of: "2026-12-07",
  caption: "Two minutes, twice a day.",
  hashtags: ["dentist"],
  reasons: [],
  videoUrl: "/v.mp4",
  thumbUrl: "/v.jpg",
  photos: { suggested: ["a", "b"], chosen: [] },
  ...over,
} as LibraryItem);
const extrasOf = (l: Locale): LibraryExtras => ({ replacement: weekOptionsText(l).replacement, share: shareLinkText(l) });
const card = (l: Locale, it: LibraryItem, extras?: LibraryExtras) =>
  html(<ItemCard item={it} t={APP_TEXT[l].library} posted={false} locale={l} decide={async () => true} onChanged={() => {}} onOpen={() => {}} extras={extras} />);

describe("library cards: replacement and patient link", () => {
  it.each(LOCALES)("%s: a declined card says what happens with its replacement, in each state", (l) => {
    for (const state of ["making", "done", "notMade"] as const) {
      const h = card(l, item({ approval: "rejected", replacement: { state } }), extrasOf(l));
      expect(h).toContain(`data-replacement="${state}"`);
      expect(h).toContain(WEEK_OPTIONS_TEXT[l].replacement[state]);
    }
  });

  it("a declined card with no replacement says nothing about one", () => {
    expect(card("en", item({ approval: "rejected" }), extrasOf("en"))).not.toContain("data-replacement");
  });

  it.each(LOCALES)("%s: a replacement is labelled as one", (l) => {
    const h = card(l, item({ isReplacement: true }), extrasOf(l));
    expect(h).toContain("data-replacement-label");
    expect(h).toContain(WEEK_OPTIONS_TEXT[l].replacement.label);
  });

  it("the patient link is offered on an approved video only", () => {
    const e = extrasOf("en");
    const offered = (h: string) => h.includes("data-patient-link") && h.includes(SHARE_PAGES_TEXT.en.video.button);
    expect(offered(card("en", item({ approval: "approved", patientLink: null }), e))).toBe(true);
    expect(offered(card("en", item({ approval: "approved", patientLink: "https://dentvideo.com/dentvideo/watch/abc.def" }), e))).toBe(true);
    expect(offered(card("en", item({ approval: "pending", patientLink: null }), e))).toBe(false);
    expect(offered(card("en", item({ approval: "rejected", patientLink: null }), e))).toBe(false);
    // Not offered at all (table missing): the item carries no patientLink.
    expect(offered(card("en", item({ approval: "approved" }), e))).toBe(false);
  });

  it("without the words (an older caller), the card shows none of it and does not break", () => {
    const h = card("en", item({ approval: "approved", patientLink: null, isReplacement: true }));
    expect(h).not.toContain("data-replacement-label");
    expect(h).not.toContain("data-patient-link");
  });
});

describe("Settings: skip a week and the waiting-room link", () => {
  const now = new Date("2026-12-09T10:00:00Z");
  it.each(LOCALES)("%s: the billing sentence is always on the card, and promises nothing", (l) => {
    const text = weekOptionsText(l).skip;
    const weeks = skippableWeeks(now).map((week, i) => ({ week, skipped: i === 0, locked: false }));
    const h = html(<SkipWeeks view={{ text, locale: l, weeks, limits: { ahead: SKIP_AHEAD_WEEKS, max: SKIP_MAX } } as never} />);
    expect(h).toContain(text.billing);
    expect(h).toContain(text.title);
    expect(weeks).toHaveLength(SKIP_AHEAD_WEEKS);
  });

  it.each(LOCALES)("%s: the waiting-room card offers a link, then shows it with a way to switch it off", (l) => {
    const t = shareLinkText(l);
    expect(html(<WaitingRoomLink text={t} initialUrl={null} />)).toContain(t.tv.create);
    const on = html(<WaitingRoomLink text={t} initialUrl="https://dentvideo.com/dentvideo/tv/abc.def" />);
    expect(on).toContain("https://dentvideo.com/dentvideo/tv/abc.def");
    expect(on).toContain(t.tv.revoke);
  });
});
