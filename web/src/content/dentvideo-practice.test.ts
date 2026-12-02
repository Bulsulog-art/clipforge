import { describe, expect, it } from "vitest";
import { LANDING, LOCALES } from "./dentvideo";
import { PRACTICE_TEXT, secondLanguageName, versionLabel } from "./dentvideo-practice";
import { APP_TEXT } from "./dentvideo-app";
import { HELP } from "./help";
import { BILLING_CONFIRM_COPY } from "./dentvideo-billing-confirm";
import { LEGAL } from "./legal";
import { SECOND_LANGUAGES } from "@/lib/dentvid/entitlements";

/**
 * Practice (7 videos a week, each also in a second language) is described in all 8 languages,
 * in each language's own words, and honestly: no outcome claims, no free or discounted anything.
 */
const SEVEN: Record<string, RegExp> = { en: /seven/i, de: /sieben/i, es: /siete/i, tr: /yedi/i, fr: /sept/i, ja: /7本/, ar: /سبعة/, pl: /(siedem|siedmioma)/i };
const SECOND: Record<string, RegExp> = { en: /second language/i, de: /zweiten Sprache/i, es: /segundo idioma/i, tr: /ikinci (bir )?dil/i, fr: /deuxième langue/i, ja: /2つ目の言語/, ar: /(بلغة ثانية|اللغة الثانية|بلغتكم الثانية)/, pl: /drugi(m)? język/i };
const DISHONEST = /more patients|mehr Patienten|más pacientes|daha fazla hasta|plus de patients|患者.*増|المزيد من المرضى|więcej pacjentów|free|gratis|kostenlos|ücretsiz|gratuit|無料|مجان|darmow|discount|Rabatt|descuento|indirim|remise|割引|خصم|rabat|guarantee|garanti|保証|ضمان|gwarancj/i;

describe("Practice copy in every language", () => {
  it("the second-language texts are complete, and the version label names the language", () => {
    for (const l of LOCALES) {
      const t = PRACTICE_TEXT[l];
      for (const [k, v] of Object.entries(t)) expect(v.trim(), `${l} ${k}`).not.toBe("");
      expect(t.version).toContain("{language}");
      expect(versionLabel(l, "es")).not.toContain("{language}");
      expect(versionLabel(l, "es")).not.toMatch(/\bes\b/);
      if (l !== "en") expect(t.lead, l).not.toBe(PRACTICE_TEXT.en.lead);
    }
    expect(versionLabel("en", "es")).toBe("Spanish version");
    expect(versionLabel("tr", "en")).toBe("İngilizce sürüm");
    expect(versionLabel("ja", "en")).toBe("英語版");
    expect(secondLanguageName("de", "tr")).toBe("Türkisch");
    for (const code of SECOND_LANGUAGES) expect(secondLanguageName("en", code)).not.toBe(code);
  });

  it("the plan card, landing, help, billing email and terms say seven videos and the second language, in each language", () => {
    for (const l of LOCALES) {
      const app = APP_TEXT[l].billing.tiers.practice.features.join(" ");
      expect(app, `${l} app`).toMatch(SEVEN[l]);
      expect(app, `${l} app`).toMatch(SECOND[l]);
      const landing = LANDING[l].pricing.tiers[1].features.join(" ");
      expect(landing, `${l} landing`).toMatch(SEVEN[l]);
      expect(landing, `${l} landing`).toMatch(SECOND[l]);
      expect(HELP[l].articles.plans.a, `${l} help`).toMatch(SEVEN[l]);
      expect(BILLING_CONFIRM_COPY[l].changed.practice, `${l} email`).toMatch(SECOND[l]);
      const terms = JSON.stringify(LEGAL[l].docs.terms);
      expect(terms, `${l} terms`).toMatch(SECOND[l]);
      // Starter is unchanged: five a week.
      expect(APP_TEXT[l].billing.tiers.starter.features.join(" ")).not.toMatch(SEVEN[l]);
    }
  });

  // Sweep 2026-12-02: the plan step's lead sat right above the Practice card and still said "five
  // every Monday" in six languages, while Japanese and Arabic had the Practice clause on the plan step
  // but not on Settings' trial lead; the first week's progress said "writing five scripts" to a
  // Practice clinic that gets seven.
  it("every lead that names the weekly count also names Practice's seven and the second language", () => {
    for (const l of LOCALES) {
      for (const key of ["planLead"] as const) {
        expect(APP_TEXT[l].onboarding[key], `${l} ${key}`).toMatch(SEVEN[l]);
        expect(APP_TEXT[l].onboarding[key], `${l} ${key}`).toMatch(SECOND[l]);
      }
      expect(APP_TEXT[l].billing.leadTrial, `${l} leadTrial`).toMatch(SEVEN[l]);
      expect(APP_TEXT[l].billing.leadTrial, `${l} leadTrial`).toMatch(SECOND[l]);
      // The first week of a Practice clinic is seven videos: the progress step names no number.
      expect(APP_TEXT[l].onboarding.firstWeekSteps.writing, `${l} writing`).not.toMatch(/five|fünf|cinco|beş|cinq|خمسة|pięć|[57]本|\b[57]\b/i);
    }
  });

  it("honest: no more-patients, free, discount or guarantee wording in what Practice now says", () => {
    for (const l of LOCALES) {
      const all = [
        ...Object.values(PRACTICE_TEXT[l]),
        APP_TEXT[l].billing.tiers.practice.blurb,
        ...APP_TEXT[l].billing.tiers.practice.features,
        LANDING[l].pricing.tiers[1].blurb,
        ...LANDING[l].pricing.tiers[1].features,
        HELP[l].articles.plans.a,
        BILLING_CONFIRM_COPY[l].changed.practice,
      ].join("\n");
      expect(all, l).not.toMatch(DISHONEST);
    }
  });
});
