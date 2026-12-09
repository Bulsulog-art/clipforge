import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { INTERNAL_KEY, isInternalClient } from "./internal-flag";

/**
 * One internal check for everything the browser reports (funnel QA 2026-12-09).
 *
 * Before: funnel events were tagged internal for a flagged browser OR an
 * automated one (navigator.webdriver), but the sign-up asked only for the
 * flag. A QA script without the flag made an account that counted as a real
 * clinic (and could carry an ad click and a Meta registration) while its own
 * events were left out of the funnel.
 */

const store = (init: Record<string, string> = {}) => ({ getItem: (k: string) => init[k] ?? null });

afterEach(() => vi.unstubAllGlobals());

describe("isInternalClient", () => {
  it("true for a flagged browser, true for automation, false for a clinic's browser", () => {
    expect(isInternalClient(store({ [INTERNAL_KEY]: "1" }), { webdriver: false })).toBe(true);
    expect(isInternalClient(store(), { webdriver: true })).toBe(true);
    expect(isInternalClient(store(), { webdriver: false })).toBe(false);
    expect(isInternalClient(store(), {})).toBe(false);
    expect(isInternalClient(store(), null)).toBe(false);
  });

  it("reads the page's own navigator and storage; blocked storage or no navigator is not internal", () => {
    vi.stubGlobal("localStorage", store());
    vi.stubGlobal("navigator", { webdriver: true });
    expect(isInternalClient()).toBe(true);
    vi.stubGlobal("navigator", { webdriver: false });
    expect(isInternalClient()).toBe(false);
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("SecurityError");
      },
    });
    expect(isInternalClient()).toBe(false);
    vi.stubGlobal("navigator", undefined);
    expect(isInternalClient()).toBe(false);
  });
});

describe("every client event path uses the same check", () => {
  const SRC = path.resolve(__dirname, "../..");
  function files(dir: string, out: string[] = []): string[] {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) files(f, out);
      else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) out.push(f);
    }
    return out;
  }
  const sources = [...files(path.join(SRC, "components/dentvid")), ...files(path.join(SRC, "lib/dentvid"))].map((f) => [path.relative(SRC, f), fs.readFileSync(f, "utf8")] as const);

  it("no component or browser module asks for the flag alone, or reads navigator.webdriver on its own, to decide what is internal", () => {
    const flagOnly = sources.filter(([f, src]) => f !== "lib/dentvid/internal-flag.ts" && /\bisInternalBrowser\s*\(/.test(src)).map(([f]) => f);
    expect(flagOnly).toEqual([]);
    // demo-client keeps its early return for automation (a scanner is not a clinic looking) and nothing else reads it.
    const ownWebdriver = sources.filter(([f, src]) => !["lib/dentvid/internal-flag.ts", "components/dentvid/demo-client.tsx"].includes(f) && /navigator\.webdriver/.test(src)).map(([f]) => f);
    expect(ownWebdriver).toEqual([]);
  });

  it("the sign-up, the funnel events, the share mark, the ad click, the demo view and the Meta pixel all call isInternalClient", () => {
    for (const f of [
      "components/dentvid/start-form.tsx",
      "lib/dentvid/events-client.ts",
      "components/dentvid/post-now.tsx",
      "components/dentvid/ad-consent-prompt.tsx",
      "components/dentvid/demo-client.tsx",
      "components/dentvid/meta-pixel-run.tsx",
      "lib/dentvid/meta-client.ts",
    ]) {
      const src = sources.find(([name]) => name === f)?.[1] ?? "";
      expect(/\bisInternalClient\s*\(/.test(src), f).toBe(true);
    }
    // The sign-up sends the mark the server stores on the account (handlers/signup.ts → app_metadata.internal).
    const form = sources.find(([name]) => name === "components/dentvid/start-form.tsx")![1];
    expect(form).toMatch(/const internal = isInternalClient\(\);/);
    expect(form).toMatch(/\.\.\.\(internal \? \{ internal: true \} : \{\}\)/);
  });
});

describe("an automated browser without the flag", () => {
  it("never loads the Meta pixel, even with consent and a real ad link", async () => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "123456789012345");
    const mem = new Map<string, string>();
    const local = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    const appended: unknown[] = [];
    vi.stubGlobal("window", { location: { pathname: "/", search: "?fbclid=IwAR2F4-dbP0l7Mn1&utm_medium=paid_social", hostname: "dentvideo.com" }, localStorage: local });
    vi.stubGlobal("localStorage", local);
    vi.stubGlobal("sessionStorage", local);
    vi.stubGlobal("document", { referrer: "", createElement: () => ({}), head: { appendChild: (el: unknown) => void appended.push(el) }, cookie: "" });
    vi.stubGlobal("navigator", { webdriver: true });
    (await import("./meta-ads")).writeMetaConsent("granted");
    const m = await import("./meta-client");
    expect(m.loadMetaPixel()).toBe(false);
    expect(await m.startMeta(async () => ({ country: "US", consentRequired: false }))).toBe("off");
    expect(appended).toEqual([]);

    vi.stubGlobal("navigator", { webdriver: false });
    expect(m.loadMetaPixel()).toBe(true);
    vi.unstubAllEnvs();
  });
});
