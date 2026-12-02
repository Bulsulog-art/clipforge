import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { inAppBrowser, isIos } from "@/lib/dentvid/in-app-browser";
import { IN_APP_TEXT } from "@/content/dentvideo-in-app";
import { LOCALES } from "@/content/dentvideo-locales";

vi.mock("@/lib/dentvid/events-client", () => ({ trackDv: () => {}, deviceKind: () => "mobile" }));
import { OpenInBrowser, useSaveAndCopy } from "./share-kit";

(globalThis as { React?: typeof React }).React = React;

/** Real user agents, as these apps send them (2025–2026 builds). */
const UA = {
  instagramIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101 (iPhone15,2; iOS 18_1; en_US; en; scale=3.00; 1179x2556; 658404541)",
  instagramAndroid:
    "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.6723.102 Mobile Safari/537.36 Instagram 356.0.0.41.101 Android (34/14; 480dpi; 1080x2340; samsung; SM-S918B; dm3q; qcom; en_GB; 655225032)",
  facebookIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/485.0.0.40.109;FBBV/650134016;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.6;FBSS/3;FBID/phone;FBLC/en_US;FBOP/5;FBRV/652316720]",
  facebookAndroid:
    "Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A.230901.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/484.0.0.52.109;]",
  messengerIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 LightSpeed [FBAN/MessengerLiteForiOS;FBAV/470.0.0.32.106;FBBV/621003133;FBDV/iPhone13,2;FBMD/iPhone;FBSN/iOS;FBSV/17.5;FBSS/3;FBCR/;FBID/phone;FBLC/en_US;FBOP/0]",
  messengerAndroid:
    "Mozilla/5.0 (Linux; Android 12; SM-A525F Build/SP1A.210812.016; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/128.0.6613.127 Mobile Safari/537.36 [FB_IAB/MESSENGER;FBAV/474.0.0.42.109;]",
  tiktokIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_34.5.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US ByteFullLocale/en isDarkMode/0 WKWebView/1 RevealType/Dialog BytedanceWebview/d8a21c6",
  tiktokAndroid:
    "Mozilla/5.0 (Linux; Android 14; 2201117TY Build/UKQ1.231003.002; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/127.0.6533.103 Mobile Safari/537.36 trill_350403 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/trill app_version/35.4.3 ByteLocale/en ByteFullLocale/en Region/GB BytedanceWebview/d8a21c6",
  safariIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  chromeIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  chromeAndroid: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  samsungInternet: "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
  desktopChrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  macSafari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
};

describe("inAppBrowser: which app's built-in browser this is", () => {
  it.each([
    ["instagramIos", "instagram"],
    ["instagramAndroid", "instagram"],
    ["facebookIos", "facebook"],
    ["facebookAndroid", "facebook"],
    ["messengerIos", "messenger"],
    ["messengerAndroid", "messenger"],
    ["tiktokIos", "tiktok"],
    ["tiktokAndroid", "tiktok"],
  ] as const)("%s → %s", (k, app) => {
    expect(inAppBrowser(UA[k])).toBe(app);
  });

  it.each(["safariIos", "chromeIos", "chromeAndroid", "samsungInternet", "desktopChrome", "macSafari"] as const)("%s is a real browser (null)", (k) => {
    expect(inAppBrowser(UA[k])).toBeNull();
  });

  it("no user agent is not an in-app browser", () => {
    expect(inAppBrowser("")).toBeNull();
    expect(inAppBrowser(null)).toBeNull();
    expect(inAppBrowser(undefined)).toBeNull();
  });

  it("iOS: iPhone user agents, and an iPad asking for the desktop site (Macintosh + touch)", () => {
    expect(isIos(UA.instagramIos)).toBe(true);
    expect(isIos(UA.tiktokIos)).toBe(true);
    expect(isIos(UA.instagramAndroid)).toBe(false);
    expect(isIos(UA.macSafari, 0)).toBe(false);
    expect(isIos(UA.macSafari, 5)).toBe(true);
  });
});

/* ---------------------------------------------------- the save button */

type Share = ReturnType<typeof useSaveAndCopy>;
const labels = { sharedHint: "SHARED", downloadedHint: "DOWNLOADED", failed: "FAILED" };
function handle(): Share {
  let share: Share | null = null;
  function Probe() {
    share = useSaveAndCopy({ videoUrl: "https://liman.example/v.mp4", title: "Bleeding gums", text: "caption", labels });
    return null;
  }
  renderToStaticMarkup(<Probe />);
  return share!;
}

const g = globalThis as Record<string, unknown>;
let saved: Record<string, unknown>;
let clicks: number;
let opened: string[];

function useUa(ua: string) {
  Object.defineProperty(globalThis, "navigator", { value: { userAgent: ua, maxTouchPoints: 5, clipboard: { writeText: async () => {} } }, configurable: true, writable: true });
}

beforeEach(() => {
  clicks = 0;
  opened = [];
  saved = { window: g.window, document: g.document, fetch: g.fetch, navigator: g.navigator };
  g.window = { setTimeout, clearTimeout, open: (u: string) => void opened.push(u) };
  g.document = { createElement: () => ({ click: () => void clicks++, remove() {} }), body: { appendChild() {} } };
  g.fetch = vi.fn(async () => new Response(new Blob(["mp4"], { type: "video/mp4" })));
});
afterEach(() => {
  for (const [k, v] of Object.entries(saved)) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
});

describe("save in an app's built-in browser: no pretend download", () => {
  it.each(["instagramIos", "facebookAndroid", "messengerIos", "tiktokAndroid"] as const)("%s: the tap downloads nothing, fetches nothing, opens nothing and reports nothing as saved", async (k) => {
    useUa(UA[k]);
    const share = handle();
    expect(await share.run()).toBeNull();
    await share.download();
    expect(clicks).toBe(0);
    expect(g.fetch).not.toHaveBeenCalled();
    expect(opened).toEqual([]);
  });

  it("the caller's own step (approving) still runs first", async () => {
    useUa(UA.instagramIos);
    const order: string[] = [];
    await handle().run(() => order.push("approve"));
    expect(order).toEqual(["approve"]);
  });

  it("success path, a real browser: the file is fetched and the download link is clicked", async () => {
    useUa(UA.chromeAndroid);
    expect(await handle().run()).toBe("download");
    expect(clicks).toBe(1);
  });

  it("failure path, a real browser: a file that could not be fetched is never reported as downloaded", async () => {
    useUa(UA.desktopChrome);
    g.fetch = vi.fn(async () => new Response("nope", { status: 403 }));
    expect(await handle().run()).toBeNull();
    expect(clicks).toBe(0);
  });
});

describe("the open-in-browser instruction", () => {
  const html = (locale: (typeof LOCALES)[number], ios: boolean, app: "instagram" | "tiktok" = "instagram") => renderToStaticMarkup(<OpenInBrowser locale={locale} inApp={{ app, ios }} />);

  it("renders nothing in a real browser", () => {
    expect(renderToStaticMarkup(<OpenInBrowser locale="en" inApp={null} />)).toBe("");
  });

  it.each(LOCALES)("%s: names the app, Safari / Chrome, the ••• menu on iOS and ⋮ on Android, and a copy-link button", (l) => {
    const t = IN_APP_TEXT[l];
    for (const v of Object.values(t)) expect(v.trim(), l).not.toBe("");
    expect(t.title, l).toMatch(/Safari/);
    expect(t.title, l).toMatch(/Chrome/);
    expect(t.ios, l).toContain("•••");
    expect(t.android, l).toContain("⋮");
    expect(t.body, l).toContain("{app}");
    const ios = html(l, true, "tiktok");
    expect(ios).toContain("TikTok");
    expect(ios).toContain("•••");
    expect(ios).toContain('role="alert"');
    expect(ios).toContain(t.copyLink);
    expect(html(l, false)).toContain("⋮");
  });

  it("is shown by both save buttons: the app's post step and the email's post page", async () => {
    const { readFileSync } = await import("node:fs");
    for (const f of ["./review-player.tsx", "./post-now.tsx"]) {
      expect(readFileSync(new URL(f, import.meta.url), "utf8"), f).toContain("<OpenInBrowser locale={locale} inApp={share.inApp} />");
    }
  });
});
