import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dentvideo/app",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { LOCALES, type Locale } from "@/content/dentvideo";
import { APP_TEXT, countText, fmt } from "@/content/dentvideo-app";
import { LIBRARY_WEEKS_TEXT } from "@/content/dentvideo-library-weeks";
import { REQUESTS_TEXT } from "@/content/dentvideo-requests";
import { HELP } from "@/content/help";
import type { ClinicPlan } from "@/lib/dentvid/plan";
import { Library, NextStep, asCounted, type LibraryItem } from "./library";
import { AppHomeView, SettingsView } from "./app-screens";

// Under vitest the components compile with the classic JSX runtime (tsconfig keeps "preserve" for Next).
(globalThis as { React?: typeof React }).React = React;
const decode = (h: string) => h.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const html = (el: React.ReactElement) => decode(renderToStaticMarkup(el));

const WEEK = "2026-11-30";
let seq = 0;
const item = (over: Partial<LibraryItem> = {}): LibraryItem => ({
  id: `i${++seq}`,
  kind: "generated",
  status: "ready",
  approval: "pending",
  title: "Bleeding gums",
  week_of: WEEK,
  caption: "Two minutes, twice a day.",
  hashtags: ["dentist"],
  reasons: [],
  videoUrl: "/v.mp4",
  thumbUrl: "/v.jpg",
  photos: { suggested: ["a", "b"], chosen: [] },
  ...over,
});
const changing = (over: Partial<LibraryItem> = {}) => item({ change: { status: "working", reason: null, at: "2026-11-30T08:00:00.000Z" }, ...over });
const plan = (p: ClinicPlan["plan"], over: Partial<ClinicPlan> = {}): ClinicPlan => ({ plan: p, tier: p === "active" ? "practice" : null, renewsAt: null, canMake: p === "active", ...over });

/**
 * Defects from the 2026-12-01 sweep of the signed-in clinic app (library in every state, review,
 * posting, settings, record, first week; 8 languages at 375/768/1280 from the dev previews),
 * each pinned where a test can see it.
 */
describe("UI sweep 2026-12-01 (clinic app)", () => {
  it.each(LOCALES)("%s: \"3 videos are waiting\" with one that needs a look: the bulk button names the 2 it approves", (l: Locale) => {
    const h = html(<NextStep locale={l} action="review" thisWeek={[item(), item(), item({ status: "flagged", reasons: ["wording"] })]} currentWeek={WEEK} onReview={() => {}} onPost={() => {}} />);
    expect(h).toContain(countText(APP_TEXT[l].home.reviewMany, 3, l));
    expect(h).toContain(countText(LIBRARY_WEEKS_TEXT[l].approveReady, 2, l));
    // "Approve both videos" under "3 videos are waiting" left the dentist guessing which two.
    expect(h).not.toContain(countText(APP_TEXT[l].library.approveAll, 2, l));
    // All of them ready: "Approve all 3 videos", as before.
    const all = html(<NextStep locale={l} action="review" thisWeek={[item(), item(), item()]} currentWeek={WEEK} onReview={() => {}} onPost={() => {}} />);
    expect(all).toContain(countText(APP_TEXT[l].library.approveAll, 3, l));
  });

  it("a video whose change is being made is not counted as waiting, and is never approved in bulk (the old version)", () => {
    const week = [changing(), item(), item(), item({ status: "flagged", reasons: ["wording"] })];
    const h = html(<NextStep locale="en" action="review" thisWeek={week} currentWeek={WEEK} onReview={() => {}} onPost={() => {}} />);
    expect(h).toContain("3 videos are waiting for your approval");
    expect(h).not.toContain("4 videos are waiting");
    expect(h).toContain("Approve the 2 ready videos");
    expect(h).not.toContain("Approve all 3 videos");
    // The same rule as the card: a change being made reads as an update; a declined video stays declined.
    expect(asCounted(changing()).photos?.status).toBe("queued");
    expect(asCounted(item()).photos?.status).toBeUndefined();
    const waitingOnlyForChange = html(<Library locale="en" items={[changing(), item({ approval: "approved" })]} canStartWeek={false} currentWeek={WEEK} />);
    expect(waitingOnlyForChange).not.toContain("1 video is waiting for your approval");
    expect(waitingOnlyForChange).toContain(APP_TEXT.en.home.makingTitle);
  });

  it.each(LOCALES)("%s: with no plan (paused, ended, not paid) no card offers \"Ask for a change\" (the server refuses it: no_plan)", (l: Locale) => {
    const ask = REQUESTS_TEXT[l].change.button;
    const week = [item({ approval: "approved" }), item()];
    expect(html(<Library locale={l} items={week} canStartWeek={false} currentWeek={WEEK} />)).toContain(ask);
    expect(html(<Library locale={l} items={week} canStartWeek={false} currentWeek={WEEK} locked />)).not.toContain(ask);
  });

  it.each(LOCALES)("%s: an ended plan's deletion date is not contradicted by \"Your videos stay in your library\"", (l: Locale) => {
    const keep = APP_TEXT[l].billing.keepVideos;
    const view = (p: ClinicPlan) =>
      html(<AppHomeView locale={l} plan={p} items={[item({ approval: "approved" })]} firstWeek={false} madeThisWeek={false} notice={null} plans={[]} currentWeek={WEEK} />);
    // Paused (a failed payment): the videos do stay, and the panel says so.
    expect(view(plan("paused"))).toContain(keep);
    // Ended: the notice above says until when they stay; an open-ended "they stay" under it is gone.
    const ended = view(plan("cancelled", { retention: { endedAt: "2026-11-01T00:00:00.000Z", deleteOn: "2027-01-30T00:00:00.000Z" } }));
    expect(ended).not.toContain(keep);
  });

  it.each(LOCALES)("%s: settings without a plan yet does not offer \"How do we cancel?\" or invoices", (l: Locale) => {
    const cancel = HELP[l].articles.cancel.q;
    const invoices = HELP[l].articles.invoices.q;
    const settings = (p: ClinicPlan) => html(<SettingsView locale={l} plan={p} plans={[]} profile={{ name: "Sample Dental Practice" }} />);
    const trial = settings(plan("trial"));
    expect(trial).not.toContain(cancel);
    expect(trial).not.toContain(invoices);
    const active = settings(plan("active"));
    expect(active).toContain(cancel);
    expect(active).toContain(invoices);
  });

  it("the first week's \"Try again now\" says when it did not go through (it used to look as if it had worked)", () => {
    const src = readFileSync(path.resolve(__dirname, "first-week.tsx"), "utf8");
    const retry = src.slice(src.indexOf("async function retry()"), src.indexOf("// Much longer than"));
    expect(retry).toMatch(/if \(!res\?\.ok\)/);
    expect(retry).toContain("errors.couldNotStart");
    expect(src).toMatch(/\{retryFailed && \(\s*<p role="alert"/);
  });
});
