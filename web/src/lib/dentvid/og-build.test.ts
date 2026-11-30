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

describe("runner image", () => {
  it("ships the fonts the on-demand share cards read from process.cwd()/assets", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const dockerfile = fs.readFileSync(path.resolve(__dirname, "../../../Dockerfile"), "utf8");
    const runner = dockerfile.slice(dockerfile.indexOf("AS runner"));
    expect(runner).toMatch(/COPY --from=builder [^\n]*\/app\/assets \.\/assets/);
    const ogText = fs.readFileSync(path.resolve(__dirname, "og-text.tsx"), "utf8");
    for (const font of ogText.matchAll(/"(assets\/fonts\/[^"]+)"/g)) {
      expect(fs.existsSync(path.resolve(__dirname, "../../..", font[1])), font[1]).toBe(true);
    }
  });
});
