import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { CONSENT_COUNTRIES } from "./ad-click";

/**
 * The Meta pixel by country (docs/ADS_TRACKING.md §9, 2026-12-08), against a
 * fake window. Outside the prompt countries a visit from a Meta ad loads the
 * pixel without a prompt; in the EU/EEA, the UK, Switzerland and Türkiye, and
 * when the country is unknown, nothing loads before Accept. Global Privacy
 * Control, Do Not Track and the opt-out always win, and the app never loads it.
 */

const PIXEL = "123456789012345";
const FBCLID = "IwAR2F4-dbP0l7Mn1IawQQGCINEz7PYXQvwjNwB_qa2ofrHyiLjcbCRxTDMgk";
const AD = `?fbclid=${FBCLID}&utm_source=facebook&utm_medium=paid_social&utm_campaign=us-test`;

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}

type Nav = { globalPrivacyControl?: boolean; doNotTrack?: string };

function fakeBrowser(pathname = "/", search = "", nav: Nav = {}, referrer = "") {
  const appended: { src: string }[] = [];
  const fetches: { url: string; init?: RequestInit }[] = [];
  const cookies: string[] = [];
  const local = memory();
  const session = memory();
  const win: Record<string, unknown> = { location: { pathname, search, hostname: "dentvideo.com" }, localStorage: local, sessionStorage: session };
  vi.stubGlobal("window", win);
  vi.stubGlobal("navigator", nav);
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", session);
  vi.stubGlobal("document", {
    referrer,
    createElement: () => ({}) as { src: string },
    head: { appendChild: (el: { src: string }) => void appended.push(el) },
    get cookie() {
      return "_fbp=fb.1.1764500000000.1116446470";
    },
    set cookie(v: string) {
      cookies.push(v);
    },
  });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    fetches.push({ url, init });
    return new Response(null, { status: 401 });
  });
  return { appended, fetches, cookies, local, win };
}

/** What /api/dentvideo/geo answered; counts how often it was asked. */
function geoOf(country: string | null | "fail") {
  const g = vi.fn(async () => (country === "fail" ? null : { country, consentRequired: true }));
  return g;
}

/** The consent rules (meta-ads) and the no-prompt, signal and opt-out rules (meta-basis). */
async function rules() {
  return { ...(await import("./meta-ads")), ...(await import("./meta-basis")) };
}

const queue = (b: { win: Record<string, unknown> }) => (b.win.fbq as { queue: unknown[][] } | undefined)?.queue ?? [];
const SCRIPT = [{ async: true, src: "https://connect.facebook.net/en_US/fbevents.js" }];

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", PIXEL);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("which countries are asked first", () => {
  it("every Google click-id consent country, Türkiye and anything unknown; not the US", async () => {
    const { metaPromptRequired, META_PROMPT_EXTRA } = await rules();
    for (const c of CONSENT_COUNTRIES) expect(metaPromptRequired(c), c).toBe(true);
    // Türkiye; Montenegro (where the company is); Gibraltar, Jersey, Guernsey and the Isle of Man (not "GB" in an IP database).
    expect([...META_PROMPT_EXTRA]).toEqual(["TR", "ME", "GI", "JE", "GG", "IM"]);
    for (const c of ["ME", "me", "GI", "JE", "GG", "IM"]) expect(metaPromptRequired(c), c).toBe(true);
    for (const c of ["TR", "tr", "DE", "GB", "CH", "NO", "", " ", "XX", "T1", "USA", null, undefined]) expect(metaPromptRequired(c), String(c)).toBe(true);
    // EU territory with its own ISO code (Réunion, Guadeloupe, Martinique, French Guiana, Mayotte, Saint-Martin, Åland) and placeholders.
    for (const c of ["RE", "GP", "MQ", "GF", "YT", "MF", "AX", "EU", "AP", "ZZ"]) expect(metaPromptRequired(c), c).toBe(true);
    for (const c of ["US", "us", "CA", "AU", "JP", "AE", "BR"]) expect(metaPromptRequired(c), c).toBe(false);
  });
});

describe("a visit from a Meta ad, by country", () => {
  it("US: the pixel loads without a prompt, with the events it sends today and nothing through our server", async () => {
    const b = fakeBrowser("/", AD);
    const m = await import("./meta-client");
    const geo = geoOf("US");
    expect(await m.startMeta(geo)).toBe("loaded");
    expect(geo).toHaveBeenCalledTimes(1);
    expect(m.metaBasis()).toBe("no_prompt");
    expect(b.appended).toEqual(SCRIPT);
    // No advanced matching: init carries the pixel id only, automatic configuration is off.
    expect(queue(b)).toEqual([["set", "autoConfig", false, PIXEL], ["init", PIXEL], ["track", "PageView"]]);

    // No consent was given: nothing is recorded as one, and the click id is not kept.
    const ads = await rules();
    expect(b.local.m.has(ads.META_CONSENT_KEY)).toBe(false);
    expect(b.local.m.has(ads.META_CLICK_KEY)).toBe(false);
    expect(JSON.parse(b.local.m.get(ads.META_NO_PROMPT_KEY)!)).toEqual({ at: expect.any(Number) });

    // The landing's events: browser only. No Lead copy to our server, no sign-up signal (so no consent row,
    // no Conversions API event and no hashed email for this visitor).
    expect(m.metaTrack("ViewContent", { content_name: "logo_preview" }, "view-id-0001")).toBe("view-id-0001");
    m.metaLead();
    expect((queue(b).at(-1) as unknown[]).slice(0, 3)).toEqual(["track", "Lead", { content_name: "logo_preview" }]);
    expect(m.metaSignal()).toBeNull();
    expect(b.fetches).toEqual([]);
    // CompleteRegistration (start-form): no user data.
    expect(m.metaTrack("CompleteRegistration", {}, "reg-id-00001")).toBe("reg-id-00001");
    expect(queue(b).at(-1)).toEqual(["track", "CompleteRegistration", {}, { eventID: "reg-id-00001" }]);
    for (const call of queue(b)) expect(JSON.stringify(call)).not.toMatch(/@|em"|external_id|ph"/);
  });

  it("the sign-up form sends the no-prompt CompleteRegistration without user data and only on that basis", () => {
    const src = readFileSync(path.join(__dirname, "../../components/dentvid/start-form.tsx"), "utf8");
    expect(src).toMatch(/else if \(meta && !metaAds && !body\.existing && meta\.metaBasis\(\) === "no_prompt"\) meta\.metaTrack\("CompleteRegistration"\);/);
  });

  it("US: a later visit without the ad's link loads it again for 90 days, the country asked each time; not after that", async () => {
    let b = fakeBrowser("/", "");
    let ads = await rules();
    ads.writeMetaNoPrompt();
    let m = await import("./meta-client");
    expect(await m.startMeta(geoOf("US"))).toBe("loaded");
    expect(b.appended).toEqual(SCRIPT);

    // The same browser, now in Germany: nothing loads, and with no ad link nothing is asked either.
    vi.resetModules();
    b = fakeBrowser("/", "");
    ads = await rules();
    ads.writeMetaNoPrompt();
    m = await import("./meta-client");
    expect(await m.startMeta(geoOf("DE"))).toBe("off");
    expect(b.appended).toEqual([]);

    // 91 days on: forgotten, and the country is not even asked.
    vi.resetModules();
    b = fakeBrowser("/", "");
    ads = await rules();
    ads.writeMetaNoPrompt(undefined, Date.now() - 91 * 86_400_000);
    m = await import("./meta-client");
    const geo = geoOf("US");
    expect(await m.startMeta(geo)).toBe("off");
    expect(geo).not.toHaveBeenCalled();
    expect(b.appended).toEqual([]);
    expect(b.local.m.has(ads.META_NO_PROMPT_KEY)).toBe(false);
  });

  it("which landing URLs count as one of our ads: fbclid AND utm_medium=paid_social", async () => {
    const { metaPaidVisit } = await rules();
    expect(metaPaidVisit(AD)).toBe(true);
    expect(metaPaidVisit(`?utm_medium=Paid_Social&fbclid=${FBCLID}`)).toBe(true);
    for (const s of ["", `?fbclid=${FBCLID}`, `?fbclid=${FBCLID}&utm_medium=social`, `?fbclid=${FBCLID}&utm_source=paid_social`, "?utm_medium=paid_social", "?fbclid=x&utm_medium=paid_social", `?fbclid=${FBCLID}&utm_medium=paid_social_x`])
      expect(metaPaidVisit(s), s).toBe(false);
  });

  it.each([`?fbclid=${FBCLID}`, `?fbclid=${FBCLID}&utm_source=facebook&utm_medium=social`])(
    "US, a link from Facebook that is not one of our ads (%s): nothing loads, nothing is asked, nothing is remembered",
    async (search) => {
      const b = fakeBrowser("/", search);
      const m = await import("./meta-client");
      expect(await m.startMeta(geoOf("US"))).toBe("off");
      expect(m.metaBasis()).toBeNull();
      expect(m.loadMetaPixel()).toBe(false);
      expect(m.metaTrack("PageView")).toBeNull();
      expect(b.appended).toEqual([]);
      expect(b.win.fbq).toBeUndefined();
      expect(b.local.m.has((await rules()).META_NO_PROMPT_KEY)).toBe(false);
    },
  );

  it("US, a bare fbclid in a browser that came from one of our ads before: the pixel runs, the 90 days are not restarted", async () => {
    const b = fakeBrowser("/", `?fbclid=${FBCLID}`);
    const ads = await rules();
    const at = Date.now() - 30 * 86_400_000;
    ads.writeMetaNoPrompt(undefined, at);
    const m = await import("./meta-client");
    expect(await m.startMeta(geoOf("US"))).toBe("loaded");
    expect(b.appended).toEqual(SCRIPT);
    expect(JSON.parse(b.local.m.get(ads.META_NO_PROMPT_KEY)!)).toEqual({ at });
  });

  it("Germany, a bare fbclid: still asked first (the prompt does not depend on the ad's tags)", async () => {
    const b = fakeBrowser("/", `?fbclid=${FBCLID}`);
    const m = await import("./meta-client");
    expect(await m.startMeta(geoOf("DE"))).toBe("prompt");
    expect(b.appended).toEqual([]);
  });

  it.each(["ME", "GI", "JE", "GG", "IM"])("%s: one of our ads is asked first, nothing loads; a later visit without the link gets nothing", async (country) => {
    let b = fakeBrowser("/", AD);
    let m = await import("./meta-client");
    expect(await m.startMeta(geoOf(country))).toBe("prompt");
    expect(m.metaBasis()).toBeNull();
    expect(m.loadMetaPixel()).toBe(false);
    expect(b.appended).toEqual([]);
    expect(b.win.fbq).toBeUndefined();
    expect(b.local.m.has((await rules()).META_NO_PROMPT_KEY)).toBe(false);

    vi.resetModules();
    b = fakeBrowser("/", "");
    (await rules()).writeMetaNoPrompt();
    m = await import("./meta-client");
    expect(await m.startMeta(geoOf(country))).toBe("off");
    expect(b.appended).toEqual([]);
  });

  it("Decline at the prompt switches measurement off for good: a later ad visit from the US loads nothing, even after the 180-day answer lapsed", async () => {
    // What the prompt does on Decline (meta-consent-prompt.tsx): the answer, then the opt-out.
    const src = readFileSync(path.join(__dirname, "../../components/dentvid/meta-consent-prompt.tsx"), "utf8");
    const answer = src.slice(src.indexOf("const answer = (yes: boolean)"), src.indexOf("onAnswer(yes)"));
    expect(answer).toMatch(/writeMetaConsent\(yes \? "granted" : "denied"\);[\s\S]*if \(!yes\) writeMetaOptOut\(\);/);

    let b = fakeBrowser("/", AD);
    let ads = await rules();
    ads.writeMetaNoPrompt();
    ads.writeMetaConsent("denied");
    ads.writeMetaOptOut();
    expect(b.local.m.get(ads.META_OPTOUT_KEY)).toBe("1");
    expect(b.local.m.has(ads.META_NO_PROMPT_KEY)).toBe(false);
    let m = await import("./meta-client");
    let geo = geoOf("US");
    expect(await m.startMeta(geo)).toBe("off");
    expect(geo).not.toHaveBeenCalled();

    // 181 days on the "denied" answer is gone; the opt-out is not.
    vi.resetModules();
    b = fakeBrowser("/", AD);
    b.local.setItem("dv-meta-optout", "1");
    ads = await rules();
    expect(ads.readMetaConsent()).toBeNull();
    m = await import("./meta-client");
    geo = geoOf("US");
    expect(await m.startMeta(geo)).toBe("off");
    expect(geo).not.toHaveBeenCalled();
    expect(m.metaBasis()).toBeNull();
    expect(b.appended).toEqual([]);
    expect(b.win.fbq).toBeUndefined();

    // Accept does not write it.
    expect(answer.match(/writeMetaOptOut/g)).toHaveLength(1);
  });

  it("an organic US visit (no ad link, never came from one): nothing, and no country request", async () => {
    const b = fakeBrowser("/", "?utm_source=newsletter");
    const m = await import("./meta-client");
    const geo = geoOf("US");
    expect(await m.startMeta(geo)).toBe("off");
    expect(geo).not.toHaveBeenCalled();
    expect(b.appended).toEqual([]);
    expect(b.win.fbq).toBeUndefined();
  });

  it.each(["DE", "FR", "GB", "CH", "TR"])("%s: asks first; nothing from Meta before Accept, the pixel after it, nothing after Decline", async (country) => {
    let b = fakeBrowser("/", AD);
    let m = await import("./meta-client");
    expect(await m.startMeta(geoOf(country))).toBe("prompt");
    expect(m.metaBasis()).toBeNull();
    expect(m.loadMetaPixel()).toBe(false);
    expect(m.metaTrack("PageView")).toBeNull();
    m.metaLead();
    expect(b.appended).toEqual([]);
    expect(b.win.fbq).toBeUndefined();
    expect(b.fetches).toEqual([]);
    expect(b.cookies).toEqual([]);
    expect([...b.local.m.keys()]).toEqual([]);

    // Accept (meta-consent-prompt writes the answer, then meta-pixel-run loads the pixel).
    let ads = await rules();
    ads.writeMetaConsent("granted");
    expect(m.metaBasis()).toBe("consent");
    expect(m.loadMetaPixel()).toBe(true);
    expect(b.appended).toEqual(SCRIPT);
    expect(m.metaSignal("signup-id-001")?.consent).toBe("granted");

    // Decline: nothing, on this page and on the next one, and the country is not asked again.
    vi.resetModules();
    b = fakeBrowser("/", AD);
    ads = await rules();
    ads.writeMetaConsent("denied");
    m = await import("./meta-client");
    const geo = geoOf(country);
    expect(await m.startMeta(geo)).toBe("off");
    expect(geo).not.toHaveBeenCalled();
    expect(b.appended).toEqual([]);
  });

  it.each([null, "", "XX", "T1", "fail"] as const)("unknown country (%s): asks first, loads nothing", async (country) => {
    const b = fakeBrowser("/", AD);
    const m = await import("./meta-client");
    expect(await m.startMeta(geoOf(country))).toBe("prompt");
    expect(m.metaBasis()).toBeNull();
    expect(m.loadMetaPixel()).toBe(false);
    expect(b.appended).toEqual([]);
    expect(b.win.fbq).toBeUndefined();
  });

  it("the country request throwing: asks first, loads nothing", async () => {
    const b = fakeBrowser("/", AD);
    const m = await import("./meta-client");
    expect(await m.startMeta(() => Promise.reject(new Error("offline")))).toBe("prompt");
    expect(b.appended).toEqual([]);
  });

  it("a US visitor who declined a prompt earlier (e.g. while abroad) stays off", async () => {
    const b = fakeBrowser("/", AD);
    (await rules()).writeMetaConsent("denied");
    const m = await import("./meta-client");
    expect(await m.startMeta(geoOf("US"))).toBe("off");
    expect(b.appended).toEqual([]);
  });
});

describe("Global Privacy Control and Do Not Track", () => {
  it.each([
    ["GPC", { globalPrivacyControl: true }],
    ["DNT", { doNotTrack: "1" }],
  ] as [string, Nav][])("%s, US ad visit: the pixel never loads and the country is not asked", async (_n, nav) => {
    const b = fakeBrowser("/", AD, nav);
    const m = await import("./meta-client");
    const geo = geoOf("US");
    expect(await m.startMeta(geo)).toBe("off");
    expect(geo).not.toHaveBeenCalled();
    expect(m.metaBasis()).toBeNull();
    expect(m.loadMetaPixel()).toBe(false);
    expect(m.metaTrack("PageView")).toBeNull();
    expect(b.appended).toEqual([]);
    expect(b.win.fbq).toBeUndefined();
    expect([...b.local.m.keys()]).toEqual([]);
  });

  it("GPC, German ad visit: no prompt and no pixel; an earlier Accept does not override the signal", async () => {
    let b = fakeBrowser("/", AD, { globalPrivacyControl: true });
    let m = await import("./meta-client");
    expect(await m.startMeta(geoOf("DE"))).toBe("off");
    expect(b.appended).toEqual([]);

    vi.resetModules();
    b = fakeBrowser("/", AD, { globalPrivacyControl: true });
    (await rules()).writeMetaConsent("granted");
    m = await import("./meta-client");
    expect(await m.startMeta(geoOf("DE"))).toBe("off");
    expect(m.loadMetaPixel()).toBe(false);
    expect(m.metaSignal()).toBeNull();
    expect(b.appended).toEqual([]);
  });

  it("the signal reader: only a clear 'on' counts", async () => {
    const { metaPrivacySignal } = await rules();
    expect(metaPrivacySignal({ globalPrivacyControl: true }, {})).toBe(true);
    expect(metaPrivacySignal({ doNotTrack: "1" }, {})).toBe(true);
    expect(metaPrivacySignal({ doNotTrack: "yes" }, {})).toBe(true);
    expect(metaPrivacySignal({}, { doNotTrack: "1" })).toBe(true);
    expect(metaPrivacySignal({ msDoNotTrack: "1" }, {})).toBe(true);
    for (const nav of [{}, { globalPrivacyControl: false }, { doNotTrack: "0" }, { doNotTrack: "unspecified" }, { doNotTrack: null }]) expect(metaPrivacySignal(nav, {}), JSON.stringify(nav)).toBe(false);
  });
});

describe("the opt-out (privacy page §3)", () => {
  it("US: opting out stops a running pixel, expires Meta's cookies and keeps it off on the next ad visit", async () => {
    let b = fakeBrowser("/privacy", AD);
    let m = await import("./meta-client");
    expect(await m.startMeta(geoOf("US"))).toBe("loaded");
    const before = queue(b).length;

    await m.withdrawMetaConsent();
    const ads = await rules();
    expect(b.local.m.get(ads.META_OPTOUT_KEY)).toBe("1");
    expect(b.local.m.has(ads.META_NO_PROMPT_KEY)).toBe(false);
    expect(queue(b).at(-1)).toEqual(["consent", "revoke"]);
    expect(b.cookies.some((c) => c.startsWith("_fbp=; expires=Thu, 01 Jan 1970"))).toBe(true);
    expect(b.cookies.some((c) => c.startsWith("_fbc=; expires=Thu, 01 Jan 1970"))).toBe(true);
    expect(m.metaBasis()).toBeNull();
    expect(m.metaTrack("PageView")).toBeNull();
    expect(queue(b)).toHaveLength(before + 1);

    // A new ad click in the same browser, even after the 180-day answer has expired: still off, country not asked.
    vi.resetModules();
    const kept = b.local.m.get(ads.META_OPTOUT_KEY)!;
    b = fakeBrowser("/", AD);
    b.local.setItem("dv-meta-optout", kept);
    m = await import("./meta-client");
    const geo = geoOf("US");
    expect(await m.startMeta(geo)).toBe("off");
    expect(geo).not.toHaveBeenCalled();
    expect(m.loadMetaPixel()).toBe(false);
    expect(b.appended).toEqual([]);
    expect(b.win.fbq).toBeUndefined();
  });

  it("opting out before any ad visit: a later US ad visit loads nothing, a later German one is not asked", async () => {
    for (const country of ["US", "DE"]) {
      vi.resetModules();
      const b = fakeBrowser("/", AD);
      (await rules()).writeMetaOptOut();
      const m = await import("./meta-client");
      expect(await m.startMeta(geoOf(country)), country).toBe("off");
      expect(b.appended, country).toEqual([]);
    }
  });

  it("an opt-out beats an earlier Accept", async () => {
    const b = fakeBrowser("/", "");
    const ads = await rules();
    ads.writeMetaConsent("granted");
    ads.writeMetaOptOut();
    const m = await import("./meta-client");
    expect(await m.startMeta(geoOf("DE"))).toBe("off");
    expect(m.loadMetaPixel()).toBe(false);
    expect(b.appended).toEqual([]);
  });

  it("opting out while the country is being looked up: the pixel does not load", async () => {
    const b = fakeBrowser("/", AD);
    const m = await import("./meta-client");
    const ads = await rules();
    const r = await m.startMeta(async () => {
      ads.writeMetaOptOut();
      return { country: "US", consentRequired: false };
    });
    expect(r).toBe("off");
    expect(b.appended).toEqual([]);
  });

  it("storage that cannot be read (an opt-out could not be kept there): the pixel stays off", async () => {
    const b = fakeBrowser("/", AD);
    const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
    b.win.localStorage = blocked;
    vi.stubGlobal("localStorage", blocked);
    const m = await import("./meta-client");
    expect(await m.startMeta(geoOf("US"))).toBe("off");
    expect(b.appended).toEqual([]);
    const { metaOptedOut } = await rules();
    expect(metaOptedOut(null)).toBe(true);
  });

  it("the privacy page's control: opt-out button with no answer, withdraw after Accept, in every language", async () => {
    const { META_SETTINGS_COPY } = await import("../../components/dentvid/meta-consent-settings");
    const { LOCALES } = await import("@/content/dentvideo-locales");
    expect(META_SETTINGS_COPY.en.optOut).toBe("Don't use my visit for ad measurement");
    const seen = new Set<string>();
    for (const l of LOCALES) {
      const c = META_SETTINGS_COPY[l];
      for (const k of ["on", "off", "open", "optOut", "withdraw", "done", "donePending"] as const) expect(c[k].trim(), `${l}.${k}`).not.toBe("");
      expect(c.open, l).toMatch(/Meta/);
      expect(c.optOut, l).not.toBe(c.withdraw);
      seen.add(c.optOut);
    }
    expect(seen.size).toBe(LOCALES.length);
    const src = readFileSync(path.join(__dirname, "../../components/dentvid/meta-consent-settings.tsx"), "utf8");
    expect(src).toMatch(/if \(metaOptedOut\(\) \|\| metaPrivacySignal\(\) \|\| readMetaConsent\(\)\?\.v === "denied"\) setState\("off"\);/);
    expect(src).toMatch(/\{shown === "on" \? c\.withdraw : c\.optOut\}/);
    expect(src).toMatch(/withdrawMetaConsent\(\)/);
  });
});

describe("the clinic app, sign-in links, admin and demo pages never load it", () => {
  const BLOCKED = ["/app", "/app/settings", "/tr/app", "/admin", "/admin/ads", "/approve/abc", "/d/demo-token", "/post/abc", "/reset", "/verify-email", "/dentvideo/app", "/dentvideo/admin"];

  it.each(BLOCKED)("%s: a US ad visit loads nothing and asks nothing", async (p) => {
    const b = fakeBrowser(p, AD);
    const m = await import("./meta-client");
    const geo = geoOf("US");
    expect(await m.startMeta(geo)).toBe("off");
    expect(geo).not.toHaveBeenCalled();
    expect(b.appended).toEqual([]);
    expect(b.win.fbq).toBeUndefined();
    expect([...b.local.m.keys()]).toEqual([]);
  });

  it("a browser measured without a prompt: nothing is sent from the app, nor from a page reached from a demo link", async () => {
    // Loaded on the landing, then a client-side move into the app: events stop.
    let b = fakeBrowser("/", AD);
    let m = await import("./meta-client");
    expect(await m.startMeta(geoOf("US"))).toBe("loaded");
    const n = queue(b).length;
    (b.win.location as { pathname: string; search: string }).pathname = "/app";
    (b.win.location as { pathname: string; search: string }).search = "";
    expect(m.metaTrack("PageView")).toBeNull();
    expect(m.metaTrack("CompleteRegistration")).toBeNull();
    expect(queue(b)).toHaveLength(n);

    // A later full load of the app by the same browser.
    vi.resetModules();
    b = fakeBrowser("/app", "");
    (await rules()).writeMetaNoPrompt();
    m = await import("./meta-client");
    expect(await m.startMeta(geoOf("US"))).toBe("off");
    expect(b.appended).toEqual([]);

    // A demo token in the address or in the referrer keeps it off (security round 2026-12-02 M1).
    for (const [p, s, ref] of [["/start", `?demo=tok&fbclid=${FBCLID}`, ""], ["/", AD, "https://dentvideo.com/d/demo-token"]] as const) {
      vi.resetModules();
      b = fakeBrowser(p, s, {}, ref);
      m = await import("./meta-client");
      expect(await m.startMeta(geoOf("US")), p).toBe("off");
      expect(b.appended, p).toEqual([]);
    }
  });

  it("an internal browser and a build without a pixel id: nothing in any country", async () => {
    let b = fakeBrowser("/", AD);
    b.local.setItem("dv-internal", "1");
    let m = await import("./meta-client");
    expect(await m.startMeta(geoOf("US"))).toBe("off");
    expect(b.appended).toEqual([]);

    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "");
    b = fakeBrowser("/", AD);
    m = await import("./meta-client");
    const geo = geoOf("US");
    expect(await m.startMeta(geo)).toBe("off");
    expect(geo).not.toHaveBeenCalled();
    expect(b.appended).toEqual([]);
  });

  it("the page runner leaves the decision to startMeta and shows the prompt only when it says so", () => {
    const src = readFileSync(path.join(__dirname, "../../components/dentvid/meta-pixel-run.tsx"), "utf8");
    expect(src).toMatch(/void startMeta\(\)\.then\(\(r\) => \{\s*if \(r === "prompt"\) \{\s*import\("\.\/meta-consent-prompt"\)/);
    // No other way to the prompt or the pixel on load.
    expect(src.match(/import\("\.\/meta-consent-prompt"\)/g)).toHaveLength(1);
    expect(src).not.toMatch(/readMetaConsent|metaConsentGranted/);
  });
});
