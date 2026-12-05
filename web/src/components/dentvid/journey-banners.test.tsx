import { describe, expect, it, vi } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dentvideo/app",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import { AppHomeView } from "./app-screens";
import { FirstWeek } from "./first-week";
import { LOCALES } from "@/content/dentvideo";
import { appText } from "@/content/dentvideo-app";
import { FIRST_WEEK_TEXT } from "@/content/dentvideo-first-week";
import { PRACTICE_MISSING_TEXT } from "@/content/dentvideo-practice-missing";
import { DELIVERY_NOTICES } from "@/content/dentvideo-delivery-notices";
import { dvAvailablePlans } from "@/lib/dentvid/billing";
import { downgradeText } from "@/lib/dentvid/week-downgrade";
import type { ClinicPlan } from "@/lib/dentvid/plan";

(globalThis as { React?: typeof React }).React = React;

const decode = (h: string) => h.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const plans = dvAvailablePlans({});
const practice: ClinicPlan = { plan: "active", tier: "practice", renewsAt: null, canMake: true };

type HomeProps = React.ComponentProps<typeof AppHomeView>;
const home = (over: Partial<HomeProps> = {}) =>
  decode(renderToStaticMarkup(<AppHomeView locale="en" plan={practice} items={[]} firstWeek={false} madeThisWeek={false} notice={null} plans={plans} currentWeek="2026-11-09" {...over} />));

describe("library banners (journey C8, B2)", () => {
  it("a Practice clinic without a second language is told where to choose it, in every language", () => {
    for (const locale of LOCALES) {
      const t = PRACTICE_MISSING_TEXT[locale];
      const h = decode(
        renderToStaticMarkup(
          <AppHomeView locale={locale} plan={practice} items={[]} firstWeek={false} madeThisWeek={false} notice={null} plans={plans} currentWeek="2026-11-09" secondLanguageMissing={{ text: t.missing, action: t.missingAction }} />,
        ),
      );
      expect(h, locale).toContain(PRACTICE_MISSING_TEXT[locale].missing);
      expect(h, locale).toContain("/dentvideo/app/settings#dv-second-language");
    }
    expect(home()).not.toContain('data-testid="second-language-missing"');
  });

  it("a downgraded week says how many of how many so far, that the rest (and the second-language versions) follow, and never 'we don't replace them'", () => {
    const h = home({ downgrade: downgradeText("en", { made: 5, promised: 7, secondLanguage: true }) });
    expect(h).toContain("This week: 5 of 7 so far; the rest follow.");
    expect(h).toContain(DELIVERY_NOTICES.en.downgrade.second);
    expect(h).not.toMatch(/replace them automatically/);
    expect(home({ downgrade: downgradeText("en", { made: 5, promised: 7, secondLanguage: false }) })).not.toContain(DELIVERY_NOTICES.en.downgrade.second);
    expect(home()).not.toContain('data-testid="week-downgrade"');
    const tr = decode(renderToStaticMarkup(<AppHomeView locale="tr" plan={practice} items={[]} firstWeek={false} madeThisWeek={false} notice={null} plans={plans} currentWeek="2026-11-09" downgrade={downgradeText("tr", { made: 5, promised: 7, secondLanguage: false })} />));
    expect(tr).toContain("Bu hafta: şimdilik 7 videodan 5 tanesi hazır; kalanlar ardından gelecek.");
    expect(tr).not.toMatch(/otomatik/);
  });
});

describe("first-week card (journey C10, C2, C3)", () => {
  const card = (props: Partial<React.ComponentProps<typeof FirstWeek>>) => decode(renderToStaticMarkup(<FirstWeek locale="en" lines={FIRST_WEEK_TEXT.en} paid={false} {...props} />));

  it("before confirmation: 'confirming', never 'payment received', and 'don't pay again'", () => {
    const h = card({});
    expect(h).toContain("We're confirming your payment…");
    expect(h).toContain("Confirming your payment");
    expect(h).toContain("Please don't pay again");
    expect(h).not.toMatch(/Payment received|Payment confirmed/);
  });

  it("processing and requires_customer_action get their own line", () => {
    expect(card({ returnStatus: "processing" })).toContain(FIRST_WEEK_TEXT.en.firstWeekProcessing);
    expect(card({ returnStatus: "requires_customer_action" })).toMatch(/one more step.*hello@dentvideo\.com/);
  });

  it("delayed: leads with 'taking longer than usual' and offers no button", () => {
    const h = card({ paid: true, delay: "delayed" });
    expect(h).toContain("Your first videos are taking longer than usual.");
    expect(h).not.toContain(appText("en").home.retryNow);
  });

  it("a weekend payment says which Monday and when the next ones come", () => {
    expect(card({ paid: true, weekend: { monday: "7 December", next: "14 December" } })).toContain("week of Monday 7 December. The next new ones arrive on Monday 14 December.");
    expect(card({ paid: true })).not.toContain("over the weekend");
  });
});
