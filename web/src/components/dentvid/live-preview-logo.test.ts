import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const src = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

// KM-100 review: the logo pipeline (a photographed print can take a second on a phone) used to
// re-run on every keystroke of the brand colour, because its input was the raw form value.
describe("the live preview re-reads the logo once the brand colour settles", () => {
  const s = src("./live-preview-player.tsx");
  it("feeds the logo pipeline the debounced colour, never the raw one", () => {
    const line = s.split("\n").find((l) => /const brandForLogo =/.test(l));
    expect(line).toBeDefined();
    expect(line).toMatch(/brandInput/);
    expect(line).not.toMatch(/profile\.brandColor/);
    // The debounce it reads is a real one, declared before it.
    expect(s.indexOf("const brandInput = useDebounced(")).toBeGreaterThan(-1);
    expect(s.indexOf("const brandInput = useDebounced(")).toBeLessThan(s.indexOf("const brandForLogo ="));
  });
  it("a fixed decision ignores the colour entirely", () => {
    expect(s).toMatch(/const brandForLogo = !fixedKey && brandInput \?/);
  });
});
