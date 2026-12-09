import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * The pixel's URL guard against real ad links (funnel QA 2026-12-09).
 *
 * Before: any query key outside a short list switched the pixel off for that
 * page. Meta's "URL parameters" field is routinely filled from its dynamic
 * values (campaign_id={{campaign.id}}, adset_id, ad_id, placement,
 * site_source_name), Instagram adds igshid / igsh to a shared link and
 * attribution tools add their own (h_ad_id): one such key and the paid click
 * was not measured at all.
 *
 * Now: Meta's own keys are allowed; a key this site does not know is taken out
 * of the address before the pixel loads (so it still never reaches Meta); a
 * private key (a demo token, a signed link) keeps the pixel off, as before.
 */

const PIXEL = "123456789012345";
const FBCLID = "IwZXh0bgNhZW0BMABhZGlkAasYkT3p0HdicmlkETFQdnZ5c0J4Y2l4bVRwRGJMAR4";
/** An ad link as Meta delivers it when the URL parameters use its dynamic values, clicked in Instagram. */
const META_AD =
  `?utm_source=meta&utm_medium=paid_social&utm_campaign=us-meta-dentists-01&utm_content=b-time-brushing&utm_term=Instagram_Reels&utm_id=120215551234560123` +
  `&campaign_id=120215551234560123&adset_id=120215551234570123&ad_id=120215551234580123&placement=Instagram_Reels&site_source_name=ig&h_ad_id=120215551234580123` +
  `&igshid=MzRlODBiNWFlZA%3D%3D&fbclid=${FBCLID}`;

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

/** A window whose history.replaceState really changes the address (as a browser's does), or has no history at all. */
function fakeBrowser(pathname: string, search = "", opts: { referrer?: string; history?: boolean; webdriver?: boolean } = {}) {
  const appended: { src: string }[] = [];
  const replaced: string[] = [];
  const local = memory();
  const location = { pathname, search, hash: "", hostname: "dentvideo.com" };
  const history = {
    state: { __NA: true },
    replaceState: (state: unknown, _t: string, url: string) => {
      replaced.push(url);
      const u = new URL(url, "https://dentvideo.com");
      location.pathname = u.pathname;
      location.search = u.search;
      location.hash = u.hash;
      history.state = state as { __NA: boolean };
    },
  };
  const win: Record<string, unknown> = { location, localStorage: local, sessionStorage: memory(), ...(opts.history === false ? {} : { history }) };
  vi.stubGlobal("window", win);
  vi.stubGlobal("navigator", { webdriver: opts.webdriver === true });
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", win.sessionStorage);
  vi.stubGlobal("document", { referrer: opts.referrer ?? "", createElement: () => ({}) as { src: string }, head: { appendChild: (el: { src: string }) => void appended.push(el) }, cookie: "" });
  vi.stubGlobal("fetch", async () => new Response(null, { status: 204 }));
  return { appended, replaced, location, history };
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

describe("Meta pixel: a real ad link does not switch measurement off", () => {
  it("every key of a Meta ad link is allowed as it stands, and the address is left alone", async () => {
    const { metaAllowedUrl, metaQueryVerdict } = await import("./meta-ads");
    expect(metaQueryVerdict(META_AD)).toBe("ok");
    expect(metaAllowedUrl({ pathname: "/", search: META_AD }, "https://l.instagram.com/", "dentvideo.com")).toBe(true);
    for (const key of ["fbclid", "utm_id", "campaign_id", "adset_id", "ad_id", "campaign_name", "adset_name", "ad_name", "placement", "site_source_name", "h_ad_id", "igshid", "igsh", "mibextid"]) {
      expect(metaQueryVerdict(`?${key}=1`), key).toBe("ok");
    }

    const b = fakeBrowser("/", META_AD, { referrer: "https://l.instagram.com/" });
    const m = await grantedClient();
    expect(m.loadMetaPixel()).toBe(true);
    expect(b.appended).toHaveLength(1);
    expect(b.replaced).toEqual([]);
    expect(b.location.search).toBe(META_AD);
    expect(m.metaTrack("Lead", { content_name: "logo_preview" })).not.toBeNull();
  });

  it("the ad link in a prompt country still gets the prompt, and outside them the pixel, with the dynamic keys present", async () => {
    fakeBrowser("/", META_AD);
    let m = await import("./meta-client");
    expect(await m.startMeta(async () => ({ country: "TR", consentRequired: true }))).toBe("prompt");

    vi.resetModules();
    const b = fakeBrowser("/", META_AD);
    m = await import("./meta-client");
    expect(await m.startMeta(async () => ({ country: "US", consentRequired: false }))).toBe("loaded");
    expect(b.appended).toHaveLength(1);
  });

  it("a key this site does not know no longer disables the pixel: it is taken out of the address first, so Meta never gets it", async () => {
    const b = fakeBrowser("/", `?fbclid=${FBCLID}&utm_medium=paid_social&ttclid=E.C.P.abc123&some_tool=x%20y&lang=en`);
    b.location.hash = "#try";
    const m = await grantedClient();
    expect(m.loadMetaPixel()).toBe(true);
    expect(b.appended).toHaveLength(1);
    // Allowed keys kept in order, the two foreign ones gone, the hash and the history state (Next's router) untouched.
    expect(b.replaced).toEqual([`/?fbclid=${FBCLID}&utm_medium=paid_social&lang=en#try`]);
    expect(b.location.search).not.toMatch(/ttclid|some_tool/);
    expect(b.history.state).toEqual({ __NA: true });
    // fbclid is still there for Meta's own click cookie and ours.
    expect((await import("./meta-ads")).fbclidFrom(b.location.search)).toBe(FBCLID);
  });

  it("where the address cannot be rewritten, a foreign key keeps the pixel off (fail closed, as before)", async () => {
    const b = fakeBrowser("/", `?fbclid=${FBCLID}&some_tool=x`, { history: false });
    const m = await grantedClient();
    expect(m.loadMetaPixel()).toBe(false);
    expect(m.metaTrack("PageView")).toBeNull();
    expect(b.appended).toEqual([]);
  });

  it("security: M1 holds. A token or personal key keeps the pixel off and is never rewritten away", async () => {
    const { metaQueryVerdict, metaCleanSearch, metaMayRun } = await import("./meta-ads");
    for (const key of ["demo", "DEMO", "t", "token", "token_hash", "sig", "code", "email", "key", "id", "dv_internal"]) {
      expect(metaQueryVerdict(`?utm_source=meta&${key}=Ab3dEf6hJk&fbclid=${FBCLID}`), key).toBe("private");
      expect(metaCleanSearch(`?${key}=Ab3dEf6hJk`), key).toBeNull();
      expect(metaMayRun({ pathname: "/start", search: `?${key}=Ab3dEf6hJk` }), key).toBe(false);
    }
    // Next to a foreign key too: private wins, nothing is rewritten, nothing loads.
    const b = fakeBrowser("/start", `?demo=Ab3dEf6hJk&some_tool=x&fbclid=${FBCLID}`);
    const m = await grantedClient();
    expect(m.loadMetaPixel()).toBe(false);
    expect(m.metaSignal("signup-id-001")).toBeNull();
    expect(b.replaced).toEqual([]);
    expect(b.appended).toEqual([]);
  });

  it("security: a referrer of ours cannot be rewritten, so a token or a foreign key in it keeps the pixel off; another site's referrer is theirs", async () => {
    const { metaMayRun, metaAllowedUrl } = await import("./meta-ads");
    const here = { pathname: "/start", search: "?lang=en" };
    for (const ref of ["https://dentvideo.com/start?demo=Ab3dEf6hJk", "https://dentvideo.com/d/Ab3dEf6hJk", "https://dentvideo.com/?some_tool=x", "not a url"]) {
      expect(metaMayRun(here, ref, "dentvideo.com"), ref).toBe(false);
      expect(metaAllowedUrl(here, ref, "dentvideo.com"), ref).toBe(false);
    }
    expect(metaMayRun(here, `https://dentvideo.com/${META_AD}`, "dentvideo.com")).toBe(true);
    expect(metaMayRun(here, "https://l.facebook.com/l.php?u=x&h=AT0abc", "dentvideo.com")).toBe(true);
    // Blocked paths stay blocked whatever the query.
    expect(metaMayRun({ pathname: "/app", search: META_AD })).toBe(false);
  });

  it("metaCleanSearch: only allowed keys survive, repeated keys and encoding included", async () => {
    const { metaCleanSearch } = await import("./meta-ads");
    expect(metaCleanSearch("")).toBe("");
    expect(metaCleanSearch("?x=1")).toBe("");
    expect(metaCleanSearch("?utm_source=meta&x=1&x=2&utm_term=Instagram%20Reels")).toBe("?utm_source=meta&utm_term=Instagram+Reels");
  });
});

describe("Meta pixel: every query key a public page reads is classified", () => {
  /** Pages the pixel may run on: every DentVideo page.tsx whose route is not blocked by metaAllowedPath. */
  function pages(dir: string, out: string[] = []): string[] {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) pages(f, out);
      else if (e.name === "page.tsx") out.push(f);
    }
    return out;
  }

  it("a key read from searchParams on an allowed page is either allowed (stays, sent) or private (pixel off): never left to be stripped", async () => {
    const { metaAllowedPath, metaQueryVerdict } = await import("./meta-ads");
    const root = path.resolve(__dirname, "../../app/dentvideo");
    const seen: string[] = [];
    for (const file of pages(root)) {
      const route = "/" + path.relative(root, path.dirname(file)).split(path.sep).filter((s) => s && !s.startsWith("(")).map((s) => (s.startsWith("[") ? "x" : s)).join("/");
      if (!metaAllowedPath(route)) continue;
      const src = fs.readFileSync(file, "utf8");
      for (const m of src.matchAll(/searchParams\??:\s*Promise<\{([^}]*)\}>/g)) {
        for (const k of m[1].matchAll(/(\w+)\??:/g)) {
          seen.push(k[1]);
          expect(metaQueryVerdict(`?${k[1]}=x`), `${route} reads ?${k[1]}=: add it to QUERY_OK or QUERY_PRIVATE in meta-ads.ts`).not.toBe("foreign");
        }
      }
    }
    // The walk found the funnel's page (a rename must not empty this test).
    expect(seen).toEqual(expect.arrayContaining(["lang", "step", "demo"]));
  });
});
