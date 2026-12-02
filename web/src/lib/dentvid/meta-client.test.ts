import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * The browser side of Meta measurement, against a fake window: the rule is
 * "no consent → no script, no cookie, no request to Meta".
 */

const PIXEL = "123456789012345";
const AT = Date.now() - 60_000;
const FBCLID = "IwAR2F4-dbP0l7Mn1IawQQGCINEz7PYXQvwjNwB_qa2ofrHyiLjcbCRxTDMgk";

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}

type Fake = {
  appended: { src: string }[];
  fetches: { url: string; init?: RequestInit }[];
  cookies: string[];
  local: ReturnType<typeof memory>;
  win: Record<string, unknown>;
  /** What our server answers (DELETE /api/dentvideo/meta: 204 done, 401 signed out, 503 failed; "throw": offline). */
  server: { status: number | "throw" };
};

function fakeBrowser(path = "/", search = ""): Fake {
  const appended: { src: string }[] = [];
  const fetches: { url: string; init?: RequestInit }[] = [];
  const cookies: string[] = [];
  const local = memory();
  const session = memory();
  const win: Record<string, unknown> = { location: { pathname: path, search, hostname: "dentvideo.com" }, localStorage: local, sessionStorage: session };
  vi.stubGlobal("window", win);
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", session);
  vi.stubGlobal("document", {
    createElement: () => ({}) as { src: string },
    head: { appendChild: (el: { src: string }) => void appended.push(el) },
    get cookie() {
      return "_fbp=fb.1.1764500000000.1116446470";
    },
    set cookie(v: string) {
      cookies.push(v);
    },
  });
  const server: Fake["server"] = { status: 204 };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    fetches.push({ url, init });
    if (server.status === "throw") throw new TypeError("Failed to fetch");
    return new Response(null, { status: server.status });
  });
  return { appended, fetches, cookies, local, win, server };
}

async function client() {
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

describe("Meta pixel in the browser", () => {
  it("no consent: no script, no fbq, no event, no request to Meta or to our Lead endpoint", async () => {
    const b = fakeBrowser("/", `?fbclid=${FBCLID}`);
    const m = await client();
    expect(m.loadMetaPixel()).toBe(false);
    expect(m.metaTrack("ViewContent")).toBeNull();
    m.metaLead();
    expect(m.metaSignal()).toBeNull();
    expect(b.appended).toEqual([]);
    expect(b.win.fbq).toBeUndefined();
    expect(b.fetches).toEqual([]);
    expect(b.cookies).toEqual([]);
  });

  it("declined: the same, and the click is not kept", async () => {
    const b = fakeBrowser("/", `?fbclid=${FBCLID}`);
    const ads = await import("./meta-ads");
    ads.writeMetaConsent("denied");
    ads.storeMetaClick({ fbclid: FBCLID, at: Date.now() });
    const m = await client();
    expect(m.loadMetaPixel()).toBe(false);
    expect(b.appended).toEqual([]);
    expect(b.local.m.has(ads.META_CLICK_KEY)).toBe(false);
  });

  it("consent given: Meta's script loads once, init + PageView with automatic config off, then events carry their event id", async () => {
    const b = fakeBrowser("/tr", "");
    const ads = await import("./meta-ads");
    ads.writeMetaConsent("granted");
    ads.storeMetaClick({ fbclid: FBCLID, at: AT });
    const m = await client();
    expect(m.loadMetaPixel()).toBe(true);
    expect(m.loadMetaPixel()).toBe(true);
    expect(b.appended).toEqual([{ async: true, src: "https://connect.facebook.net/en_US/fbevents.js" }]);
    const fbq = b.win.fbq as { queue: unknown[][]; disablePushState: boolean };
    expect(fbq.disablePushState).toBe(true);
    expect(fbq.queue).toEqual([["set", "autoConfig", false, PIXEL], ["init", PIXEL], ["track", "PageView"]]);

    expect(m.metaTrack("ViewContent", { content_name: "logo_preview" }, "view-id-0001")).toBe("view-id-0001");
    expect(fbq.queue.at(-1)).toEqual(["track", "ViewContent", { content_name: "logo_preview" }, { eventID: "view-id-0001" }]);

    // Lead: the browser event and its server copy share one id (Meta deduplicates on event_name + event_id).
    m.metaLead();
    m.metaLead(); // once per tab
    const lead = fbq.queue.at(-1) as [string, string, unknown, { eventID: string }];
    expect(lead.slice(0, 2)).toEqual(["track", "Lead"]);
    expect(b.fetches).toHaveLength(1);
    expect(b.fetches[0].url).toBe("/api/dentvideo/meta");
    const posted = JSON.parse(String(b.fetches[0].init?.body));
    expect(posted).toEqual({ event: "Lead", path: "/tr", consent: "granted", eventId: lead[3].eventID, fbc: `fb.1.${AT}.${FBCLID}`, fbp: "fb.1.1764500000000.1116446470" });

    // The sign-up's signal.
    expect(m.metaSignal("signup-id-001")).toEqual({ consent: "granted", eventId: "signup-id-001", fbc: `fb.1.${AT}.${FBCLID}`, fbp: "fb.1.1764500000000.1116446470" });
  });

  it("never on signed-in or per-clinic pages, never for an internal browser, never without a pixel id", async () => {
    for (const path of ["/app", "/d/demo-token", "/admin"]) {
      vi.resetModules();
      const b = fakeBrowser(path);
      (await import("./meta-ads")).writeMetaConsent("granted");
      const m = await client();
      expect(m.loadMetaPixel(), path).toBe(false);
      expect(b.appended, path).toEqual([]);
    }
    vi.resetModules();
    let b = fakeBrowser("/");
    (await import("./meta-ads")).writeMetaConsent("granted");
    b.local.setItem("dv-internal", "1");
    expect((await client()).loadMetaPixel()).toBe(false);
    expect(b.appended).toEqual([]);

    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "");
    b = fakeBrowser("/");
    (await import("./meta-ads")).writeMetaConsent("granted");
    const m = await client();
    expect(m.loadMetaPixel()).toBe(false);
    expect(m.metaSignal()).toBeNull();
    expect(b.appended).toEqual([]);
  });

  it("withdraw: the answer becomes 'denied', the click goes, Meta's cookies are expired and the server row is deleted", async () => {
    const b = fakeBrowser("/privacy");
    const ads = await import("./meta-ads");
    ads.writeMetaConsent("granted");
    ads.storeMetaClick({ fbclid: FBCLID, at: Date.now() });
    const m = await client();
    m.loadMetaPixel();
    const done = m.withdrawMetaConsent();
    expect(ads.readMetaConsent()?.v).toBe("denied");
    expect(b.local.m.has(ads.META_CLICK_KEY)).toBe(false);
    expect((b.win.fbq as { queue: unknown[][] }).queue.at(-1)).toEqual(["consent", "revoke"]);
    for (const name of ["_fbp", "_fbc"]) expect(b.cookies.some((c) => c.startsWith(`${name}=;`) && c.includes("1970") && c.includes("domain=.dentvideo.com"))).toBe(true);
    expect(b.fetches.map((f) => [f.url, f.init?.method])).toEqual([["/api/dentvideo/meta", "DELETE"]]);
    expect(m.loadMetaPixel()).toBe(false);
    expect(m.metaTrack("ViewContent")).toBeNull();
    // Signed in (204): it reached the account at once, nothing is left pending.
    expect(await done).toBe("applied");
    expect(ads.metaWithdrawalPending()).toBe(false);
    expect(ads.readMetaConsent()?.v).toBe("denied");
  });

  it("withdraw while signed out (security round 2026-12-02 M3b): kept in this browser and applied to the account at the next sign-in, once", async () => {
    const b = fakeBrowser("/privacy");
    const ads = await import("./meta-ads");
    ads.writeMetaConsent("granted");
    const m = await client();
    b.server.status = 401;
    expect(await m.withdrawMetaConsent()).toBe("pending");
    expect(ads.metaWithdrawalPending()).toBe(true);
    expect(JSON.parse(b.local.getItem(ads.META_CONSENT_KEY)!)).toEqual({ v: "denied", at: expect.any(Number), w: true });
    // Nothing loads or is sent while it waits.
    expect(m.loadMetaPixel()).toBe(false);
    expect(m.metaSignal()).toBeNull();

    // Still signed out (another page load): stays pending.
    expect(await m.syncMetaWithdrawal()).toBe("pending");
    expect(ads.metaWithdrawalPending()).toBe(true);
    // Signed in now: the account gets it, the mark goes, the "denied" answer stays.
    b.server.status = 204;
    expect(await m.syncMetaWithdrawal()).toBe("applied");
    expect(ads.metaWithdrawalPending()).toBe(false);
    expect(ads.readMetaConsent()?.v).toBe("denied");
    expect(b.fetches.map((f) => [f.url, f.init?.method, f.init?.credentials])).toEqual([
      ["/api/dentvideo/meta", "DELETE", "same-origin"],
      ["/api/dentvideo/meta", "DELETE", "same-origin"],
      ["/api/dentvideo/meta", "DELETE", "same-origin"],
    ]);
    // Done: later sign-ins send nothing more.
    expect(await m.syncMetaWithdrawal()).toBe("none");
    expect(b.fetches).toHaveLength(3);
  });

  it("the server failing or the network down keeps the withdrawal pending (tried again later); no withdrawal: no request", async () => {
    const b = fakeBrowser("/start");
    const ads = await import("./meta-ads");
    const m = await client();
    expect(await m.syncMetaWithdrawal()).toBe("none");
    ads.writeMetaConsent("granted");
    expect(await m.syncMetaWithdrawal()).toBe("none");
    ads.writeMetaConsent("denied");
    expect(await m.syncMetaWithdrawal()).toBe("none");
    expect(b.fetches).toEqual([]);
    ads.writeMetaWithdrawal();
    b.server.status = 503;
    expect(await m.syncMetaWithdrawal()).toBe("pending");
    b.server.status = "throw";
    expect(await m.syncMetaWithdrawal()).toBe("pending");
    expect(ads.metaWithdrawalPending()).toBe(true);
  });

  it("storage blocked: the withdrawal still reaches a signed-in account", async () => {
    const b = fakeBrowser("/privacy");
    const blocked = {
      getItem: () => null,
      setItem: () => {
        throw new Error("SecurityError");
      },
      removeItem: () => {},
    };
    vi.stubGlobal("localStorage", blocked);
    b.win.localStorage = blocked;
    const m = await client();
    expect(await m.withdrawMetaConsent()).toBe("applied");
    expect(b.fetches.map((f) => f.init?.method)).toEqual(["DELETE"]);
  });

  it("the browser's CompleteRegistration carries no user data: no email, no advanced matching, only the server's event id", async () => {
    const b = fakeBrowser("/start", "");
    (await import("./meta-ads")).writeMetaConsent("granted");
    const m = await client();
    m.loadMetaPixel();
    expect(m.metaTrack("CompleteRegistration", {}, "dvreg-0123456789abcdef0123456789abcdef")).toBe("dvreg-0123456789abcdef0123456789abcdef");
    const fbq = b.win.fbq as { queue: unknown[][] };
    expect(fbq.queue.at(-1)).toEqual(["track", "CompleteRegistration", {}, { eventID: "dvreg-0123456789abcdef0123456789abcdef" }]);
    // init without a user-data argument (that is how the pixel would hash and send an email itself).
    expect(fbq.queue.filter((c) => c[0] === "init")).toEqual([["init", PIXEL]]);
    expect(JSON.stringify(fbq.queue)).not.toMatch(/@|"em"|"ph"|"fn"|"ln"|external_id/);
  });

  it("server render: the layout's Meta component and the consent prompt render nothing before the browser runs", async () => {
    const { MetaPixel } = await import("@/components/dentvid/meta-pixel");
    expect(renderToStaticMarkup(createElement(MetaPixel))).toBe("");
  });
});
