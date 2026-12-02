import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Security round 2026-12-02 (docs/SECURITY.md "Round 2026-12-02"). Each
 * `security:` test failed before its fix.
 *
 * M1: Meta's pixel sends the page address (dl) and the referrer (rl) with
 * every event. A personal demo link's token (/dentvideo/start?demo=…, and the
 * /d/<token> page it comes from) must never reach Meta, even for a visitor who
 * accepted the Meta prompt earlier.
 */

const PIXEL = "123456789012345";

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}

function fakeBrowser(path: string, search = "", referrer = "") {
  const appended: { src: string }[] = [];
  const local = memory();
  const win: Record<string, unknown> = { location: { pathname: path, search, hostname: "dentvideo.com" }, localStorage: local, sessionStorage: memory() };
  vi.stubGlobal("window", win);
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", win.sessionStorage);
  vi.stubGlobal("document", {
    referrer,
    createElement: () => ({}) as { src: string },
    head: { appendChild: (el: { src: string }) => void appended.push(el) },
    cookie: "",
  });
  vi.stubGlobal("fetch", async () => new Response(null, { status: 204 }));
  return { appended, win };
}

async function grantedClient() {
  (await import("./meta-ads")).writeMetaConsent("granted");
  return import("./meta-client");
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", PIXEL);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("security: M1 Meta pixel never carries a demo link's token", () => {
  it("security: M1 no pixel on /start?demo=<token> (the token would be in Meta's page address)", async () => {
    const b = fakeBrowser("/start", "?demo=Ab3dEf6hJk");
    const m = await grantedClient();
    expect(m.loadMetaPixel()).toBe(false);
    expect(m.metaSignal("signup-id-001")).toBeNull();
    expect(b.appended).toEqual([]);
  });

  it("security: M1 no pixel and no event when the referrer is a demo page or carries a token", async () => {
    for (const ref of ["https://dentvideo.com/d/Ab3dEf6hJk", "https://dentvideo.com/tr/d/Ab3dEf6hJk", "https://dentvideo.com/start?demo=Ab3dEf6hJk", "https://clipforge.bulsulabs.com/dentvideo/d/Ab3dEf6hJk"]) {
      vi.resetModules();
      const b = fakeBrowser("/start", "", ref);
      const m = await grantedClient();
      expect(m.loadMetaPixel(), ref).toBe(false);
      expect(m.metaTrack("Lead"), ref).toBeNull();
      expect(b.appended, ref).toEqual([]);
    }
  });

  it("an unknown query key keeps the pixel off; ad and funnel keys do not", async () => {
    let b = fakeBrowser("/", "?t=abc.def");
    expect((await grantedClient()).loadMetaPixel()).toBe(false);
    expect(b.appended).toEqual([]);

    vi.resetModules();
    b = fakeBrowser("/start", "?fbclid=IwAR2F4-dbP0l7Mn1&utm_source=facebook&utm_campaign=x&lang=tr&mode=signin&step=plan", "https://dentvideo.com/pricing?utm_source=facebook");
    expect((await grantedClient()).loadMetaPixel()).toBe(true);
    expect(b.appended).toHaveLength(1);

    vi.resetModules();
    b = fakeBrowser("/", "", "https://www.google.com/");
    expect((await grantedClient()).loadMetaPixel()).toBe(true);
  });

  it("metaAllowedUrl: the pure rule", async () => {
    const { metaAllowedUrl } = await import("./meta-ads");
    expect(metaAllowedUrl({ pathname: "/start", search: "?demo=Ab3dEf6hJk" })).toBe(false);
    expect(metaAllowedUrl({ pathname: "/start", search: "?DEMO=x" })).toBe(false);
    expect(metaAllowedUrl({ pathname: "/app", search: "" })).toBe(false);
    expect(metaAllowedUrl({ pathname: "/pricing", search: "?utm_source=fb&fbclid=abc" })).toBe(true);
    expect(metaAllowedUrl({ pathname: "/", search: "" }, "https://dentvideo.com/d/tok", "dentvideo.com")).toBe(false);
    expect(metaAllowedUrl({ pathname: "/", search: "" }, "not a url", "dentvideo.com")).toBe(false);
    expect(metaAllowedUrl({ pathname: "/", search: "" }, "https://l.facebook.com/", "dentvideo.com")).toBe(true);
  });
});

describe("checked safe: sign-in targets never leave the site (#291)", () => {
  it("?next= and ?step= accept only named screens; the hash only a plain #id", async () => {
    const { appAfterSignIn, stepAfterSignIn } = await import("./start-mode");
    const { appNext, signInAgainHref, signInFor } = await import("./app-next");
    const hostile = ["//evil.example", "https://evil.example", "/\\evil.example", "settings/../../x", "settings?x", " settings", "Settings", "javascript:alert(1)", "%2F%2Fevil.example", "record#x"];
    for (const v of hostile) {
      expect(appAfterSignIn(new URLSearchParams({ next: v })), v).toBeNull();
      expect(appNext(v), v).toBeNull();
      expect(stepAfterSignIn(new URLSearchParams({ step: v })), v).toBeNull();
    }
    expect(appAfterSignIn(new URLSearchParams({ next: "settings" }), "#billing-title")).toBe("/dentvideo/app/settings#billing-title");
    for (const h of ["#javascript:alert(1)", "#a b", "#x\"><svg>", "#" + "a".repeat(60), "#/evil"]) {
      expect(appAfterSignIn(new URLSearchParams({ next: "record" }), h), h).toBe("/dentvideo/app/record");
    }
    for (const t of [signInFor(), signInFor("settings"), signInAgainHref("plan"), signInAgainHref("settings"), signInAgainHref("app")]) {
      expect(t.startsWith("/dentvideo/start?mode=signin"), t).toBe(true);
    }
  });
});
