import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { clinicCountryFromGeo } from "./clinic-form";

const src = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

// Journey QA 2026-12-02 (before the paid Meta campaign): defects a paying clinic would meet.
describe("a new clinic starts in the country it is in", () => {
  it("takes the visitor's country when the form offers it", () => {
    expect(clinicCountryFromGeo("GB")).toBe("GB");
    expect(clinicCountryFromGeo("au")).toBe("AU");
    expect(clinicCountryFromGeo("US")).toBe("US");
  });
  it("keeps the language's default for an unknown or unoffered country", () => {
    expect(clinicCountryFromGeo(null)).toBeNull();
    expect(clinicCountryFromGeo("")).toBeNull();
    expect(clinicCountryFromGeo("IN")).toBeNull();
    expect(clinicCountryFromGeo("XX")).toBeNull();
  });
  it("asks only for a clinic with no saved country, and never overrides a pick", () => {
    const s = src("./clinic-form.tsx");
    expect(s).toMatch(/const countryPicked = useRef\(!!initial\?\.country\)/);
    expect(s).toMatch(/if \(k === "country"\) countryPicked\.current = true;/);
    expect(s).toMatch(/if \(!g \|\| !live \|\| countryPicked\.current\) return;/);
  });
});

describe("the live preview's caption lines are readable on the brand-tinted backdrop", () => {
  it("uses the body colour, not muted (axe: 4.05:1 on #e9d7c9 at 390 px)", () => {
    const s = src("./live-preview-player.tsx");
    expect(s).toContain('className="mt-0.5 min-h-8 text-center text-xs text-dv-body" aria-live="polite"');
    expect(s).toMatch(/text-dv-body" data-testid="dv-preview-no-sample"/);
  });
});

describe("the payment emails link a help answer that matches what they say", () => {
  it("the first failure says the plan still runs; the linked answer no longer says the videos are paused", async () => {
    const { sampleEmailFor } = await import("@/lib/dentvid/email-samples");
    const { HELP } = await import("@/content/help");
    const { LOCALES } = await import("@/content/dentvideo-locales");
    const before: Record<string, string> = { en: "videos are paused", tr: "duraklatıldı", de: "Videos sind pausiert" };
    for (const l of LOCALES) {
      const article = HELP[l].articles["payment-failed"];
      // Both the retrying email and the on-hold email link it, so it covers both moments.
      expect(sampleEmailFor("payment-failed", l).text, l).toContain(article.q);
      expect(sampleEmailFor("payment-hold", l).text, l).toContain(article.q);
      if (before[l]) expect(article.q, l).not.toContain(before[l]);
    }
    expect(HELP.en.articles["payment-failed"].q).toBe("Our payment didn't go through. What now?");
    expect(HELP.en.articles["payment-failed"].a).toMatch(/^At first your plan keeps running while the payment is tried again\./);
  });
});
