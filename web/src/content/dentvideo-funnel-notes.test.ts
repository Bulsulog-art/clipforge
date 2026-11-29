import { describe, expect, it } from "vitest";
import { LOCALES } from "./dentvideo-locales";
import { NO_SAMPLE, PLAN_AFTER_CODE, funnelNote } from "./dentvideo-funnel-notes";

describe("funnel notes", () => {
  it("exist in every site language with their placeholder, once", () => {
    for (const l of LOCALES) {
      expect(NO_SAMPLE[l].split("{services}").length - 1, l).toBe(1);
      expect(PLAN_AFTER_CODE[l].split("{plan}").length - 1, l).toBe(1);
    }
  });

  it("promise nothing the product does not do (no free, guarantee or discount words)", () => {
    for (const l of LOCALES) {
      for (const s of [NO_SAMPLE[l], PLAN_AFTER_CODE[l]]) expect(s, l).not.toMatch(/free|guarant|discount|gratis|kostenlos|ücretsiz|garanti|rabatt|descuento|gratuit|réduction|無料|保証|مجان|ضمان|darmow|gwaranc|zniżk/i);
    }
  });

  it("fall back to English for a language the site does not speak", () => {
    expect(funnelNote(NO_SAMPLE, "it")).toBe(NO_SAMPLE.en);
    expect(funnelNote(PLAN_AFTER_CODE, undefined)).toBe(PLAN_AFTER_CODE.en);
    expect(funnelNote(PLAN_AFTER_CODE, "tr")).toBe(PLAN_AFTER_CODE.tr);
  });
});
