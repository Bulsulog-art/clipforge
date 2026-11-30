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

  // The standalone output only carries the files Next traced from imports. A file read at
  // runtime from process.cwd() (/app in the runner) is there only if the Dockerfile copies
  // its folder: share cards returned 500 live when assets/ was missing. Every such read in
  // web/src is listed here with the folder it reads; a new one fails this test until it is.
  const CWD_READS: Record<string, string> = {
    "lib/dentvid/og-text.tsx": "assets", // brand fonts of every share card
    "lib/dentvid/og.tsx": "public", // the landing card's sample poster
    "lib/dentvid/geo-ip.ts": "geoip", // the IP → country database
  };

  it("every runtime read from process.cwd() in web/src reads a folder the runner copies", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const src = path.resolve(__dirname, "../..");
    const readers: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.tsx?$/.test(e.name) && !/\.(test|spec)\.tsx?$/.test(e.name) && fs.readFileSync(p, "utf8").includes("process.cwd()")) {
          readers.push(path.relative(src, p).split(path.sep).join("/"));
        }
      }
    };
    walk(src);
    expect(readers.sort()).toEqual(Object.keys(CWD_READS).sort());

    const dockerfile = fs.readFileSync(path.resolve(__dirname, "../../../Dockerfile"), "utf8");
    const runner = dockerfile.slice(dockerfile.indexOf("AS runner"));
    for (const [file, dir] of Object.entries(CWD_READS)) {
      expect(runner, `${file} reads ${dir}/`).toMatch(new RegExp(`COPY --from=builder [^\\n]*/app/${dir} \\./${dir}\\n`));
    }
  });

  it("the landing cards' sample posters are in public/, which the runner copies", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const { LOCALES } = await import("@/content/dentvideo-locales");
    const { sampleSrc, samplesFor } = await import("@/content/dentvideo-samples");
    const og = fs.readFileSync(path.resolve(__dirname, "og.tsx"), "utf8");
    // og.tsx reads the first sample's jpg under public/, as below.
    expect(og).toContain(`join(process.cwd(), "public", sampleSrc(locale, sample.slug, "jpg"))`);
    expect(og).toContain("samplesFor(locale)?.[0]");
    for (const locale of LOCALES) {
      const sample = samplesFor(locale)?.[0];
      if (!sample) continue;
      const file = path.resolve(__dirname, "../../../public", `.${sampleSrc(locale, sample.slug, "jpg")}`);
      expect(fs.existsSync(file), file).toBe(true);
    }
  });

  it("the country database is built into geoip/, the folder geo-ip.ts reads and the runner copies", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const { GEOIP_DB_FILE } = await import("./geo-ip");
    expect(GEOIP_DB_FILE.startsWith("geoip/")).toBe(true);
    const dockerfile = fs.readFileSync(path.resolve(__dirname, "../../../Dockerfile"), "utf8");
    const builder = dockerfile.slice(dockerfile.indexOf("AS builder"), dockerfile.indexOf("AS runner"));
    expect(builder).toMatch(/mkdir -p geoip && \(node scripts\/fetch-geoip\.mjs geoip \|\| true\)/);
    const fetcher = fs.readFileSync(path.resolve(__dirname, "../../../scripts/fetch-geoip.mjs"), "utf8");
    expect(fetcher).toContain(`"${path.basename(GEOIP_DB_FILE)}"`);
  });
});
