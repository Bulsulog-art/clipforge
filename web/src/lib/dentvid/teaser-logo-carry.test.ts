import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { teaserLogoFile } from "./teaser-seed";

// 1×1 transparent PNG.
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

describe("the landing's logo reaches the clinic step (teaserLogoFile)", () => {
  it("decodes the carried data URL into a File with its type, name and bytes", async () => {
    const f = teaserLogoFile(`data:image/png;base64,${PNG}`, "lakeside-logo.png")!;
    expect(f).toBeInstanceOf(File);
    expect(f.type).toBe("image/png");
    expect(f.name).toBe("lakeside-logo.png");
    const bytes = new Uint8Array(await f.arrayBuffer());
    expect(Array.from(bytes.slice(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(bytes.length).toBe(Buffer.from(PNG, "base64").length);
  });

  it("keeps an SVG's type and falls back to logo.png for a missing or blank name", () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString("base64");
    expect(teaserLogoFile(`data:image/svg+xml;base64,${svg}`)!.type).toBe("image/svg+xml");
    expect(teaserLogoFile(`data:image/png;base64,${PNG}`)!.name).toBe("logo.png");
    expect(teaserLogoFile(`data:image/png;base64,${PNG}`, "   ")!.name).toBe("logo.png");
  });

  it("refuses anything the teaser could not have written", () => {
    for (const bad of [
      undefined,
      null,
      42,
      "",
      "https://evil.example/logo.png",
      `data:text/html;base64,${PNG}`,
      "data:image/png,rawbytes",
      `data:image/png;base64,${PNG}<script>`,
      "data:image/png;base64,",
      `data:image/png;base64,${"A".repeat(3_000_001)}`,
    ]) {
      expect(teaserLogoFile(bad)).toBeNull();
    }
  });

  it("the wizard decodes it in place: no fetch() of the data URL, which the CSP refuses", () => {
    const src = fs.readFileSync(path.join(__dirname, "../../components/dentvid/onboarding.tsx"), "utf8");
    expect(src).toContain("teaserLogoFile(seed.logo, seed.logoName)");
    expect(src).not.toMatch(/fetch\(seed\.logo\)/);
  });

  it("the plan step's recap tile shows the clinic's initial when there is no logo, not an empty square", () => {
    const src = fs.readFileSync(path.join(__dirname, "../../components/dentvid/onboarding.tsx"), "utf8");
    expect(src).toMatch(/data-recap-initial[^>]*style=\{\{ color: inkOn\(preview\.brandColor \?\? ""\) \}\}>\s*\{clinicInitial\(preview\.name, locale\)\}/);
  });
});
