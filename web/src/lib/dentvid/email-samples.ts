import { cancelledEmail, planChangedEmail } from "./billing-confirm-email";
import { delayEmail, readyEmail } from "./email";
import type { Rendered } from "./email-layout";
import { lowestMonthlyFor } from "./lifecycle";
import {
  monthlyEmail,
  notPostedEmail,
  objectionsEmail,
  paymentProblemEmail,
  sampleEmail,
  startEmail,
  welcomeEmail,
} from "./lifecycle-email";
import { pickPreviews } from "./preview-library";
import { resetEmail } from "./reset-email";
import { retentionEmail } from "./retention-email";
import { codeEmail } from "./verify-email-message";
import { videoRows } from "./ready-notice";
import { nudgeVideoRows } from "./nudge-videos";
import { samplePostTexts } from "./posting-samples";
import { asLocale } from "./locale";

/**
 * Every email DentVideo sends, rendered with sample data — for the dev
 * preview route (/dentvideo/dev/email?kind=…), the tests (every kind in every
 * language) and design review. No I/O.
 */
export const SAMPLE_KINDS = [
  "code",
  "reset",
  "welcome",
  "start",
  "sample",
  "objections",
  "ready",
  "ready-first",
  "ready-short",
  "ready-recording",
  "ready-practice",
  "week-late",
  "first-week-late",
  "not-posted",
  "monthly",
  "payment-failed",
  "payment-hold",
  "payment-lapsed",
  "payment-disputed",
  "payment-dispute-closed",
  "plan-cancelled",
  "plan-changed",
  "retention-14",
  "retention-1",
] as const;
export type SampleKind = (typeof SAMPLE_KINDS)[number];

const BASE = "https://dentvideo.com";
const CLINIC = "00000000-0000-4000-8000-000000000001";
const UNSUB = `${BASE}/api/dentvideo/unsubscribe?t=${CLINIC}.sample-signature`;
/** A sample https image (the DentVideo app icon) standing in for logos and posters. */
const IMG = `${BASE}/dentvideo/icon-512.png`;

export function sampleEmailFor(kind: SampleKind, language: string, opts: { brand?: boolean } = {}): Rendered {
  const clinicName = "Smile & Co Dental";
  const brand = opts.brand === false ? undefined : { color: "#2E7D6B", logoUrl: null };
  const nudge = { language, clinicName, unsubscribeUrl: UNSUB, brand };
  const preview = `${BASE}/start?step=preview&lang=${language}`;
  const plan = `${BASE}/start?step=plan&lang=${language}`;
  switch (kind) {
    case "code":
      return codeEmail({ language, code: "482913", base: BASE });
    case "reset":
      return resetEmail({ language, link: `${BASE}/reset?token_hash=pkce_0123456789abcdef&lang=${language}` });
    case "welcome":
      return welcomeEmail({ language, clinicName, appUrl: `${BASE}/app`, brand });
    case "start":
      return startEmail({ ...nudge, url: preview });
    case "sample":
      return sampleEmail({ ...nudge, url: preview, titles: pickPreviews(["Implants", "Teeth whitening", "Cleanings"], language).map((e) => e.title) });
    case "objections":
      // The sample clinic sits in the reader's market: Türkiye for Turkish, Germany for German, else the USD markets.
      return objectionsEmail({ ...nudge, url: plan, from: lowestMonthlyFor(language === "tr" ? "TR" : language === "de" ? "DE" : null) });
    case "ready":
    case "ready-first":
    case "ready-short":
    case "ready-recording":
    case "ready-practice": {
      // ready-first: the clinic's first week (welcome, three steps, next Monday, the Settings nudge).
      // ready-short: a routine week with four of its five videos (one the checks refused).
      // ready-practice: a Practice week, seven videos and their seven Spanish versions (German for a Spanish clinic).
      // ready-recording: clips from the clinic's own recording; no approve-all link (ready-notice.ts makes one for weeks only).
      const short = kind === "ready-short";
      const practice = kind === "ready-practice";
      const recording = kind === "ready-recording";
      return readyEmail({
        kind: recording ? "recording" : "week",
        counts: short ? { ready: 3, flagged: 1 } : practice ? { ready: 6, flagged: 1 } : { ready: 4, flagged: 1 },
        clinicName,
        language,
        appUrl: `${BASE}/app`,
        thumbs: sampleTitles(language, 4).map((title) => ({ url: IMG, title, href: `${BASE}/app` })),
        approveUrl: recording ? null : `${BASE}/api/dentvideo/approve?t=${CLINIC}.2026-11-09.1790000000.sample-signature`,
        videos: recording ? undefined : sampleVideos(language, short ? 4 : practice ? 7 : 5),
        brand,
        ...(kind === "ready-first" ? { first: true, nextDate: "2026-11-16", nudge: "both" as const } : {}),
        ...(short ? { missing: 1, missingReason: "checks" as const } : {}),
        ...(practice ? { versions: { count: 7, language: language === "es" ? "de" : "es" } } : {}),
      })!;
    }
    case "week-late":
    case "first-week-late":
      // The week is queued and on its way (the usual case); email.test.ts covers the "alerted, on it" wording too.
      return delayEmail({ kind: kind === "week-late" ? "late" : "first-late", queued: true, clinicName, language, brand });
    case "not-posted":
      // Thursday: three approved, two waiting, none posted; each with its one-tap link (nudge-videos.ts).
      return notPostedEmail({ ...nudge, url: `${BASE}/app`, approved: 3, pending: 2, videos: sampleNudgeVideos(language) });
    case "monthly":
      return monthlyEmail({ ...nudge, url: `${BASE}/app`, year: 2026, month: 10, stats: { made: 20, approved: 17, shared: 6 } });
    case "payment-failed":
    case "payment-hold":
      return paymentProblemEmail({ language, clinicName, kind: kind === "payment-failed" ? "failed" : "on_hold", fix: "portal", appUrl: `${BASE}/app`, brand });
    case "payment-lapsed":
      // The nightly billing check paused a plan whose renewal never arrived (notify kind "paused").
      return paymentProblemEmail({ language, clinicName, kind: "lapsed", fix: "portal", appUrl: `${BASE}/app`, brand });
    case "payment-disputed":
      // A chargeback paused the clinic (billing webhook): write to us, never a new plan.
      return paymentProblemEmail({ language, clinicName, kind: "disputed", fix: "email", appUrl: `${BASE}/app`, brand });
    case "payment-dispute-closed":
      // A chargeback already lost or accepted when we first heard of it: the payment went back to the card.
      return paymentProblemEmail({ language, clinicName, kind: "dispute_closed", fix: "email", appUrl: `${BASE}/app`, brand });
    case "plan-cancelled":
      // The written confirmation of a cancellation (billing webhook): videos until the paid-through date, library 90 days after.
      return cancelledEmail({ language, clinicName, endsAt: new Date("2026-12-10T12:00:00Z"), timeZone: "UTC", appUrl: `${BASE}/app`, brand });
    case "plan-changed":
      // A switch to Practice through the self-serve plan change, which Dodo prorates at once.
      return planChangedEmail({ language, clinicName, tier: "practice", prorated: true, appUrl: `${BASE}/app`, brand });
    case "retention-14":
    case "retention-1":
      // Before a cancelled clinic's library is deleted: 14 days before, then the day before (retention-email.ts).
      return retentionEmail({
        language,
        clinicName,
        days: kind === "retention-14" ? 14 : 1,
        endedAt: new Date("2026-12-10T12:00:00Z"),
        deleteOn: new Date("2027-03-10T12:00:00Z"),
        timeZone: "UTC",
        appUrl: `${BASE}/app`,
        brand,
      });
  }
}

/**
 * Video titles as the clinic would see them, in its own language (the preview
 * library's sample titles), so a design review reads a real email, not
 * English titles in a Japanese one. Seven for a Practice week.
 */
function sampleTitles(language: string, count: number): string[] {
  const pool = pickPreviews(["Implants", "Teeth whitening", "Cleanings", "Orthodontics", "Kids", "Gum disease", "Crowns"], language, 10).map((e) => e.title);
  return Array.from({ length: count }, (_, i) => pool[i % Math.max(1, pool.length)] ?? "Video");
}

/** The week's videos as the Thursday reminder lists them: three approved, two waiting for the dentist's OK, none posted. */
function sampleNudgeVideos(language: string) {
  const items = sampleTitles(language, 5).map((title, n) => ({
    id: `00000000-0000-4000-8000-${String(n + 1).padStart(12, "0")}`,
    title,
    week_of: "2026-11-09",
    thumb_path: `sample/${n}.jpg`,
    status: "ready",
    approval: n < 3 ? "approved" : "pending",
    posted_at: null,
  }));
  return nudgeVideoRows(items, { week: "2026-11-09", language, base: BASE, clinicId: CLINIC, secret: "sample-secret", thumbUrl: () => IMG, now: new Date("2026-11-12T10:00:00Z") });
}

/** The week's videos as the ready email lists them: all ready (approve & share) but the fourth, flagged for a look (seven on Practice). */
function sampleVideos(language: string, count = 5) {
  const texts = samplePostTexts(asLocale(language) ?? "en");
  const titles = sampleTitles(language, count);
  const items = titles.map((title, n) => ({
    id: `00000000-0000-4000-8000-${String(n + 1).padStart(12, "0")}`,
    title,
    week_of: "2026-11-09",
    thumb_path: `sample/${n}.jpg`,
    status: n === 3 ? "flagged" : "ready",
    approval: "pending",
    kind: "generated",
    copy: { post: { instagram: texts.instagram, short: texts.short } },
  }));
  return videoRows(items, { week: "2026-11-09", language, base: BASE, clinicId: CLINIC, secret: "sample-secret", thumbUrl: () => IMG, now: new Date("2026-11-09T06:00:00Z") });
}
