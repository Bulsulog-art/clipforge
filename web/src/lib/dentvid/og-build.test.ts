import { afterEach, describe, expect, it } from "vitest";
import { isKnownOgParams, prerenderOgCards } from "./og-build";

describe("og-build", () => {
  afterEach(() => {
    delete process.env.PRERENDER_OG;
  });

  it("renders share cards on demand unless PRERENDER_OG=1", () => {
    expect(prerenderOgCards()).toBe(false);
    process.env.PRERENDER_OG = "0";
    expect(prerenderOgCards()).toBe(false);
    process.env.PRERENDER_OG = "1";
    expect(prerenderOgCards()).toBe(true);
  });

  it("accepts only known parameter sets", () => {
    const known = [
      { locale: "tr", slug: "implant" },
      { locale: "de", slug: "implant" },
    ];
    expect(isKnownOgParams(known, { locale: "tr", slug: "implant" })).toBe(true);
    expect(isKnownOgParams(known, { locale: "tr", slug: "nope" })).toBe(false);
    expect(isKnownOgParams(known, { locale: "xx", slug: "implant" })).toBe(false);
    expect(isKnownOgParams(known, { locale: "tr" })).toBe(false);
    expect(isKnownOgParams(known, { locale: "tr", slug: "implant", extra: "1" })).toBe(false);
    expect(isKnownOgParams([], { slug: "a" })).toBe(false);
  });
});
