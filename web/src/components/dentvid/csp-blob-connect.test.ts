import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * The live preview reads a just-picked logo back from its object URL with fetch()
 * (lib/dentvid/logo-prepare logoBlobOfUrl). On dentvideo.com that fetch was refused by
 * connect-src ("Connecting to 'blob:…' violates … connect-src"), seen in the browser
 * console on the landing teaser, so the preview skipped the camera-photo check the
 * worker runs. blob: is page-local, so allowing it widens nothing off the site.
 */
describe("CSP: the page may read back its own object URLs", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function directive(name: string): Promise<string> {
    const { default: config } = await import("../../../next.config");
    const rules = await config.headers!();
    const v = rules.find((r) => r.source === "/(.*)")!.headers.find((x) => x.key === "Content-Security-Policy")!.value;
    return v.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";
  }

  it("connect-src lists blob: and no wildcard host", async () => {
    const d = await directive("connect-src");
    expect(d.split(" ")).toContain("blob:");
    expect(d).not.toMatch(/ \*( |$)|https:\/\/\*( |$)|data:/);
  });

  it("img-src and media-src keep blob: too", async () => {
    expect((await directive("img-src")).split(" ")).toContain("blob:");
    expect((await directive("media-src")).split(" ")).toContain("blob:");
  });
});
