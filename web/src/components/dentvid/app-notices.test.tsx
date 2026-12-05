import { describe, expect, it, vi } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dentvideo/app",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import { AppHomeView, RecordView, SettingsView } from "./app-screens";
import { appNoticesText, APP_NOTICE_LOCALES } from "@/content/dentvideo-app-notices";
import { billingText } from "@/content/dentvideo-billing";
import { LOCALES } from "@/content/dentvideo";
import { dvAvailablePlans } from "@/lib/dentvid/billing";
import type { ClinicPlan } from "@/lib/dentvid/plan";

(globalThis as { React?: typeof React }).React = React;

// RELIABILITY R5 / R10: the clinic is told what it could not otherwise see.

const decode = (h: string) => h.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const plans = dvAvailablePlans({});
const practice: ClinicPlan = { plan: "active", tier: "practice", renewsAt: null, canMake: true };
const bounced = { issue: { kind: "bounced" as const, at: "2026-12-05T09:00:00Z" }, email: "dr@clinic.example" };
const failed = { uploadedAt: "2026-12-04T10:00:00.000Z", reason: "unreadable" as const };

const home = (locale: (typeof LOCALES)[number], extra: Partial<React.ComponentProps<typeof AppHomeView>> = {}) =>
  decode(renderToStaticMarkup(<AppHomeView locale={locale} plan={practice} items={[]} firstWeek={false} madeThisWeek={false} notice={null} plans={plans} currentWeek="2026-11-09" {...extra} />));

describe("the notices' copy", () => {
  it("every app language has every line, with the same placeholders as English", () => {
    expect([...APP_NOTICE_LOCALES].sort()).toEqual([...LOCALES].sort());
    const en = appNoticesText("en");
    const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    for (const l of LOCALES) {
      const t = appNoticesText(l);
      for (const part of ["email", "recording"] as const) {
        for (const [k, v] of Object.entries(en[part])) {
          const mine = (t[part] as Record<string, string>)[k];
          expect(mine, `${l} ${part}.${k}`).toBeTruthy();
          expect(holes(mine), `${l} ${part}.${k}`).toBe(holes(v));
          if (l !== "en") expect(mine, `${l} ${part}.${k} is translated`).not.toBe(v);
        }
      }
    }
  });
  it("no promises: no credit, discount, free video or date", () => {
    for (const l of LOCALES) expect(JSON.stringify(appNoticesText(l)), l).not.toMatch(/discount|coupon|free|credit|guarantee|indirim|ücretsiz|garanti/i);
  });
  it("'This address is right' never promises that our email gets through (Resend still suppresses it)", () => {
    // Every language says we'll check and write, and that email may still not arrive until then.
    expect(appNoticesText("en").email.saved).toBe("Thanks. We'll check it on our side and write to you. Until then, our emails may still not reach this address.");
    expect(appNoticesText("tr").email.saved).toMatch(/ulaşmayabilir/);
    for (const l of LOCALES) {
      const saved = appNoticesText(l).email.saved;
      expect(saved, l).not.toMatch(/keep sending|weiter an|Seguiremos escribiéndote|devam edeceğiz|continuerons|引き続き|سنواصل|Nadal będziemy/);
    }
  });
  it("there is no clinic-facing delay copy (delays go to the owner only)", () => {
    for (const l of LOCALES) expect(Object.keys(appNoticesText(l).email).some((k) => /delay/i.test(k)), l).toBe(false);
  });
});

describe("email that could not reach the clinic (R5)", () => {
  it("home and Settings show the banner with the address and the confirm button, in EN and TR", () => {
    const en = home("en", { emailIssue: bounced });
    expect(en).toContain("We couldn't deliver our email to you");
    expect(en).toContain("Our last email to dr@clinic.example came back undelivered");
    expect(en).toContain("This address is right");
    const tr = home("tr", { emailIssue: bounced });
    expect(tr).toContain("E-postamız size ulaşmadı");
    expect(tr).toContain("dr@clinic.example adresine gönderdiğimiz son e-posta geri döndü");
    expect(tr).toContain("Bu adres doğru");
    const settings = decode(renderToStaticMarkup(<SettingsView locale="tr" plan={practice} plans={plans} emailIssue={{ issue: { kind: "complained", at: "x" }, email: "dr@clinic.example" }} />));
    expect(settings).toContain("E-postamız spam olarak işaretlendi");
  });
  it("no banner without an issue", () => {
    expect(home("en")).not.toContain('data-testid="email-issue"');
  });
});

describe("a recording that failed for good (R10 b)", () => {
  it("home shows what happened, why and a re-upload link; the record page shows it above the upload", () => {
    const en = home("en", { recordingFailure: failed });
    expect(en).toContain("We couldn't process your recording");
    expect(en).toContain("The recording you uploaded on 4 December 2026 didn't turn into clips.");
    expect(en).toContain("save it as an MP4 or MOV video");
    expect(en).toContain('data-testid="recording-failed-upload"');
    const tr = decode(renderToStaticMarkup(<RecordView locale="tr" cards={[]} plan={practice} recordingFailure={{ ...failed, reason: "too_long" }} />));
    expect(tr).toContain("Kaydınızı işleyemedik");
    expect(tr).toContain("Lütfen daha kısa bir kayıt yükleyin.");
    // Already on the upload page: no link to itself.
    expect(tr).not.toContain('data-testid="recording-failed-upload"');
  });
  it("a Starter clinic's record page (no upload there) does not show it", () => {
    const starter: ClinicPlan = { ...practice, tier: "starter" };
    expect(decode(renderToStaticMarkup(<RecordView locale="en" cards={[]} plan={starter} recordingFailure={failed} />))).not.toContain("We couldn't process your recording");
  });
});

describe("a paused clinic's app already says why and how to fix billing (R10 a)", () => {
  it("chargeback: 'payment under review, write to us'; lapsed/on hold: 'update your payment'", () => {
    const paused: ClinicPlan = { plan: "paused", tier: "practice", renewsAt: null, canMake: false };
    for (const l of ["en", "tr"] as const) {
      const c = billingText(l).copy.panel;
      expect(home(l, { plan: paused, billingIssue: { kind: "disputed" } }), l).toContain(c.disputedTitle);
      expect(home(l, { plan: paused, billingIssue: { kind: "update_payment", selfServe: true } }), l).toContain(c.title);
    }
  });
});
