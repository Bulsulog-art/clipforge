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
import { POSTING_TEXT } from "@/content/dentvideo-posting";
import { REQUESTS_TEXT } from "@/content/dentvideo-requests";
import { ACCOUNT_TEXT } from "@/content/dentvideo-account";
import { BILLING_CONFIRM_COPY } from "@/content/dentvideo-billing-confirm";
import { Library, type LibraryItem } from "./library";

(globalThis as { React?: typeof React }).React = React;

/**
 * The signed-in app swept in Turkish and English at 390, 768 and 1280 px on 2026-12-05
 * (every state of /dentvideo/dev/app). Each block is one item that was fixed.
 */

const decode = (h: string) => h.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const html = (el: React.ReactElement) => decode(renderToStaticMarkup(el));
const WEEK = "2026-11-30";
let seq = 0;
const item = (over: Partial<LibraryItem> = {}): LibraryItem => ({
  id: `s${++seq}`,
  kind: "generated",
  status: "ready",
  approval: "approved",
  title: "Bleeding gums",
  week_of: WEEK,
  caption: "Two minutes, twice a day.",
  hashtags: ["dentist"],
  reasons: [],
  videoUrl: "/v.mp4",
  thumbUrl: "/v.jpg",
  ...over,
});

describe("'Undo' says what it undoes", () => {
  it.each(LOCALES)("%s: an approved card offers 'undo approval', a declined one 'undo decline', and the two differ", (l: Locale) => {
    const t = APP_TEXT[l].library;
    expect(t.undo).not.toBe(t.undoDecline);
    const approved = html(<Library locale={l} items={[item()]} canStartWeek={false} currentWeek={WEEK} />);
    expect(approved).toContain(t.undo);
    expect(approved).not.toContain(t.undoDecline);
    const declined = html(<Library locale={l} items={[item({ approval: "rejected" })]} canStartWeek={false} currentWeek={WEEK} />);
    expect(declined).toContain(t.undoDecline);
  });
});

describe("Turkish: one word for the library, and no refund promised on a plan switch", () => {
  const tr = JSON.stringify([APP_TEXT.tr, POSTING_TEXT.tr, REQUESTS_TEXT.tr, ACCOUNT_TEXT.tr, BILLING_CONFIRM_COPY.tr]);

  it("the library is always 'kütüphane', never 'kitaplık'", () => {
    expect(tr).not.toMatch(/kitaplı/i);
  });

  it("a plan switch credits the difference (as the terms say), it does not 'refund' it", () => {
    expect(tr).not.toContain("iade edilir");
    expect(ACCOUNT_TEXT.tr.changeLead).toContain("alacak olarak yansıtılır");
  });

  it("the Record tab is 'Çekim' (not 'Kayıt', which reads as sign-up next to 'Çıkış yap')", () => {
    expect(APP_TEXT.tr.chrome.record).toBe("Çekim");
  });

  it("the last first-week step is a whole sentence", () => {
    expect(APP_TEXT.tr.onboarding.firstWeekSteps.email).toMatch(/göndeririz$/);
  });
});
