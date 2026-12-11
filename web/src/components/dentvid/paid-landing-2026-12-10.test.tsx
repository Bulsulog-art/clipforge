import { beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import path from "node:path";
import { LOCALES } from "@/content/dentvideo-locales";
import { LANDING } from "@/content/dentvideo";
import { DV_CLIENT_EVENTS, buildEventRow, parseClientEvent } from "@/lib/dentvid/events";
import { FUNNEL, stepCount } from "@/lib/dentvid/admin-metrics";
import { LANDING_PATH_SOURCE, PAID_ATTR, PAID_BOOT_SCRIPT, PAID_SOURCE, isLandingPath, isPaidSocialVisit } from "@/lib/dentvid/paid-landing";
import { bucketsReached, scrolledPercent, watchEngagement, type EngagementEnv } from "./engagement";

(globalThis as { React?: typeof React }).React = React;

/**
 * 2026-12-10: 45 US visitors from the first Meta ad (16 s video: "patient-education videos with your logo") and none
 * of them touched the page. Two changes: (1) landing_engaged tells a 2-second bounce from a reader; (2) a paid social
 * visit gets the playing sample and the clinic-name field on its first screen.
 */

const AD = "?utm_source=meta&utm_medium=paid_social&utm_campaign=us-meta-dentists-01&utm_content=logo_video_v1";

describe("landing_engaged: the allow-list", () => {
  it("is a browser event with coarse buckets only", () => {
    expect(DV_CLIENT_EVENTS).toContain("landing_engaged");
    const row = parseClientEvent(JSON.stringify({ name: "landing_engaged", locale: "en", props: { seconds: 10 } }), "US");
    expect(row).toEqual({ name: "landing_engaged", locale: "en", props: { seconds: 10, geo: "US" }, clinic_id: null });
    for (const s of [10, 30, 60]) expect(parseClientEvent(JSON.stringify({ name: "landing_engaged", props: { seconds: s } }))?.props).toEqual({ seconds: s });
    for (const p of [50, 90]) expect(parseClientEvent(JSON.stringify({ name: "landing_engaged", props: { scroll: p } }))?.props).toEqual({ scroll: p });
  });

  it("strips anything else: values between buckets, strings, unknown keys, free text", () => {
    const props = parseClientEvent(
      JSON.stringify({
        name: "landing_engaged",
        props: { seconds: 15, scroll: "50", path: "/pricing", email: "dr@clinic.example", ms: 12345, clinic: "Some Clinic Name", url: "https://x.example/a" },
      }),
    )?.props;
    expect(props).toEqual({});
    expect(parseClientEvent(JSON.stringify({ name: "landing_engaged", props: { seconds: 10.5, scroll: 100 } }))?.props).toEqual({});
    // The tab's first-touch source still rides along (the ad's tags), as on every event.
    expect(parseClientEvent(JSON.stringify({ name: "landing_engaged", props: { seconds: 30, utm_medium: "paid_social", utm_campaign: "us-meta-dentists-01", device: "mobile" } }))?.props).toEqual({
      seconds: 30,
      utm_medium: "paid_social",
      utm_campaign: "us-meta-dentists-01",
      device: "mobile",
    });
  });

  it("internal: only `true` from the browser, and the server's flag wins", () => {
    expect(parseClientEvent(JSON.stringify({ name: "landing_engaged", props: { seconds: 10, internal: true } }))?.props).toEqual({ seconds: 10, internal: true });
    expect(parseClientEvent(JSON.stringify({ name: "landing_engaged", props: { seconds: 10, internal: "yes" } }))?.props).toEqual({ seconds: 10 });
    expect(buildEventRow({ name: "landing_engaged", props: { scroll: 90 }, internal: true })?.props).toEqual({ scroll: 90, internal: true });
  });

  it("try_clicked knows the first screen's name field (hero_name)", () => {
    expect(parseClientEvent(JSON.stringify({ name: "try_clicked", props: { where: "hero_name" } }))?.props).toEqual({ where: "hero_name" });
    expect(parseClientEvent(JSON.stringify({ name: "try_clicked", props: { where: "hero_named" } }))?.props).toEqual({});
  });

  it("the admin funnel shows 10 s, 30 s and half-page rows right after the landing views", () => {
    const keys = FUNNEL.map((f) => f.key);
    expect(keys.slice(0, 4)).toEqual(["visit", "stay10", "stay30", "scroll50"]);
    const ev = (props: Record<string, unknown>) => ({ name: "landing_engaged", props, clinic_id: null, created_at: "2026-12-10T10:00:00Z", locale: "en" });
    const events = [ev({ seconds: 10 }), ev({ seconds: 10 }), ev({ seconds: 30 }), ev({ scroll: 50 }), ev({ scroll: 90 })] as never[];
    const count = (k: string) => stepCount(events, FUNNEL.find((f) => f.key === k)!);
    expect([count("stay10"), count("stay30"), count("scroll50")]).toEqual([2, 1, 1]);
  });
});

describe("landing_engaged: POST /api/dentvideo/event", () => {
  const inserted: { name: string; props: Record<string, unknown> }[] = [];
  const checked: string[][] = [];
  let limitOk = true;
  beforeEach(() => {
    inserted.length = 0;
    checked.length = 0;
    limitOk = true;
    vi.resetModules();
    vi.doMock("@/lib/dentvid/events-server", async (orig) => ({
      ...(await orig<typeof import("@/lib/dentvid/events-server")>()),
      insertEventRow: async (row: { name: string; props: Record<string, unknown> }) => {
        inserted.push(row);
        return true;
      },
    }));
    vi.doMock("@/lib/rate-limit-server", () => ({
      limitChecks: async (checks: { key: string }[]) => {
        checked.push(checks.map((c) => c.key));
        return { ok: limitOk, remaining: 0, retryAfterSec: 1 };
      },
    }));
  });
  const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
  const HEADLESS = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36";
  const post = async (body: unknown, ua = SAFARI) => {
    const { POST } = await import("@/app/api/dentvideo/event/route");
    return POST(new Request("https://dentvideo.com/api/dentvideo/event", { method: "POST", headers: { "content-type": "application/json", "x-real-ip": "203.0.113.9", "user-agent": ua }, body: JSON.stringify(body) }));
  };

  it("accepted: stored with its bucket only, unknown props stripped", async () => {
    const res = await post({ name: "landing_engaged", locale: "en", props: { seconds: 30, scroll: 33, email: "a@b.co" } });
    expect(res.status).toBe(204);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({ name: "landing_engaged", props: { seconds: 30 } });
    expect(inserted[0].props).not.toHaveProperty("scroll");
    expect(inserted[0].props).not.toHaveProperty("email");
    expect(inserted[0].props).not.toHaveProperty("internal");
  });

  it("an automated browser (our own checks) is stored tagged internal", async () => {
    await post({ name: "landing_engaged", props: { scroll: 50 } }, HEADLESS);
    expect(inserted[0].props).toMatchObject({ scroll: 50, internal: true });
  });

  it("rate-limited: per IP and per event name, dropped quietly (204, nothing stored)", async () => {
    limitOk = false;
    const res = await post({ name: "landing_engaged", props: { seconds: 10 } });
    expect(res.status).toBe(204);
    expect(inserted).toHaveLength(0);
    limitOk = true;
    await post({ name: "landing_engaged", props: { seconds: 10 } });
    expect(checked.flat()).toContain("rl:event:ipname:203.0.113.9:landing_engaged");
    expect(checked.flat()).toContain("rl:event:global");
  });

  it("an unknown event name is refused", async () => {
    const res = await post({ name: "landing_engagement", props: { seconds: 10 } });
    expect(res.status).toBe(400);
    expect(inserted).toHaveLength(0);
  });
});

describe("landing_engaged: when it is sent", () => {
  it("scrolledPercent and bucketsReached", () => {
    expect(scrolledPercent(0, 800, 8000)).toBe(10);
    expect(scrolledPercent(3200, 800, 8000)).toBe(50);
    expect(scrolledPercent(9000, 800, 8000)).toBe(100);
    expect(scrolledPercent(0, 800, 0)).toBe(0);
    expect(bucketsReached(35, [10, 30, 60], new Set([10]))).toEqual([30]);
  });

  function fakeEnv() {
    let t = 0;
    let visible = true;
    let tick: (() => void) | null = null;
    let vis: (() => void) | null = null;
    let onScroll: (() => void) | null = null;
    let pos = { y: 0, viewport: 800, height: 8000 };
    const frames: (() => void)[] = [];
    const env: EngagementEnv = {
      now: () => t,
      every: (fn) => ((tick = fn), 1),
      stop: () => void (tick = null),
      frame: (fn) => (frames.push(fn), frames.length),
      cancelFrame: () => {},
      visible: () => visible,
      onVisibility: (fn) => ((vis = fn), () => void (vis = null)),
      onScroll: (fn) => ((onScroll = fn), () => void (onScroll = null)),
      scroll: () => pos,
    };
    return {
      env,
      advance(sec: number) {
        for (let i = 0; i < sec; i++) {
          t += 1000;
          tick?.();
        }
      },
      hide(h: boolean) {
        visible = !h;
        vis?.();
      },
      scrollTo(y: number) {
        pos = { ...pos, y };
        onScroll?.();
        onScroll?.(); // two scroll events in one frame: one reading
        for (const fn of frames.splice(0)) fn();
      },
      get listening() {
        return { timer: tick !== null, scroll: onScroll !== null };
      },
    };
  }

  it("each time bucket once, counting only time in view; the timer stops after 60 s", () => {
    const sent: string[] = [];
    const f = fakeEnv();
    const stop = watchEngagement((p, b) => sent.push(`${p}:${b}`), f.env);
    f.advance(9);
    expect(sent).toEqual([]);
    f.hide(true);
    f.advance(100); // a background tab: not reading
    expect(sent).toEqual([]);
    f.hide(false);
    f.advance(1);
    expect(sent).toEqual(["seconds:10"]);
    f.advance(50);
    expect(sent).toEqual(["seconds:10", "seconds:30", "seconds:60"]);
    expect(f.listening.timer).toBe(false);
    f.advance(100);
    expect(sent).toHaveLength(3);
    stop();
  });

  it("each scroll bucket once; a jump past both sends both; the listener goes after 90 %", () => {
    const sent: string[] = [];
    const f = fakeEnv();
    const stop = watchEngagement((p, b) => sent.push(`${p}:${b}`), f.env);
    f.scrollTo(3000); // 47.5 %
    expect(sent).toEqual([]);
    f.scrollTo(3300);
    f.scrollTo(3400);
    expect(sent).toEqual(["scroll:50"]);
    f.scrollTo(7500);
    expect(sent).toEqual(["scroll:50", "scroll:90"]);
    expect(f.listening.scroll).toBe(false);
    stop();
    expect(f.listening.timer).toBe(false);
  });

  it("the component sends landing_engaged through trackDv, once per tab, landing and bucket; never to Meta", () => {
    const src = fs.readFileSync(path.join(__dirname, "engagement.tsx"), "utf8");
    expect(src).toMatch(/trackDv\("landing_engaged", \{ locale, props: \{ \[prop\]: b \}, once: `engaged:\$\{locale\}:\$\{prop\}\$\{b\}` \}\)/);
    expect(src).not.toMatch(/fbq|facebook|meta-lazy|metaPreviewEvent|meta-client/i);
    const landing = fs.readFileSync(path.join(__dirname, "landing.tsx"), "utf8");
    expect(landing).toContain("<LandingEngagement locale={locale} />");
  });
});

describe("paid social first screen", () => {
  it("who counts as a paid social visit", () => {
    expect(isPaidSocialVisit(AD, null)).toBe(true);
    expect(isPaidSocialVisit("?fbclid=IwZXh0bgNhZW0BMABhZGlkAasdf", null)).toBe(true);
    expect(isPaidSocialVisit("?utm_medium=Paid_Social", null)).toBe(true);
    expect(isPaidSocialVisit("?utm_medium=paid%5Fsocial", null)).toBe(true);
    expect(isPaidSocialVisit("", JSON.stringify({ utm_source: "meta", utm_medium: "paid_social" }))).toBe(true);
    for (const organic of ["", "?utm_source=google&utm_medium=cpc", "?utm_medium=paid_social_x", "?fbclid=short", "?utm_medium=%E0%A4%A"]) expect(isPaidSocialVisit(organic, null)).toBe(false);
    expect(isPaidSocialVisit("", JSON.stringify({ utm_medium: "cpc" }))).toBe(false);
    expect(isPaidSocialVisit("", "not json")).toBe(false);
  });

  it("the head script's rule is the same as the tested one", () => {
    const fn = new Function(`return (${PAID_SOURCE})`)() as (s: string, st: string | null) => boolean;
    const cases: [string, string | null][] = [
      [AD, null],
      ["?fbclid=IwZXh0bgNhZW0BMABhZGlkAasdf", null],
      ["?utm_medium=Paid_Social", null],
      ["?utm_medium=%E0%A4%A", null],
      ["", JSON.stringify({ utm_medium: "paid_social" })],
      ["", "{"],
      ["?utm_medium=cpc", null],
      ["", null],
    ];
    for (const [s, st] of cases) expect(fn(s, st)).toBe(isPaidSocialVisit(s, st));
  });

  function boot(pathname: string, search: string, stored: string | null = null, storageThrows = false) {
    const attrs = new Map<string, string>();
    const document = { documentElement: { setAttribute: (k: string, v: string) => void attrs.set(k, v) } };
    const location = { pathname, search };
    const sessionStorage = {
      getItem: (k: string) => {
        if (storageThrows) throw new Error("SecurityError");
        return k === "dv-attr" ? stored : null;
      },
    };
    new Function("document", "location", "sessionStorage", PAID_BOOT_SCRIPT)(document, location, sessionStorage);
    return attrs.get(PAID_ATTR) ?? null;
  }

  it("the <head> script marks only a landing reached from a paid social ad, in every language, on both hosts", () => {
    for (const p of ["/", "/de", "/tr/", "/ar", "/dentvideo", "/dentvideo/ja", "/dentvideo/pl/"]) expect(boot(p, AD)).toBe("1");
    expect(boot("/", "", JSON.stringify({ utm_medium: "paid_social" }))).toBe("1");
    expect(boot("/", AD, null, true)).toBe("1");
    // Organic, or not a landing.
    expect(boot("/", "")).toBeNull();
    expect(boot("/", "?utm_source=google&utm_medium=cpc")).toBeNull();
    expect(boot("/", "", null, true)).toBeNull();
    for (const p of ["/start", "/app", "/pricing", "/de/help", "/examples", "/dentvideo/start", "/guides/x"]) expect(boot(p, AD)).toBeNull();
    expect(isLandingPath("/")).toBe(true);
    expect(isLandingPath("/it")).toBe(false);
    expect(new RegExp(LANDING_PATH_SOURCE).test("/dentvideo/ad-checker")).toBe(false);
    // Reads, never moves or stores anything.
    expect(PAID_BOOT_SCRIPT).not.toMatch(/location\.(href|assign|replace)|location\s*=|setItem|fetch|sendBeacon/);
  });

  it("the root layout inlines it in <head>, after the language boot", () => {
    const layout = fs.readFileSync(path.join(__dirname, "../../app/layout.tsx"), "utf8");
    const head = layout.slice(layout.indexOf("<head>"), layout.indexOf("</head>"));
    expect(head).toContain("PAID_BOOT_SCRIPT");
  });

  // Home redesign 2026-12-10: the clinic-name field is now the one hero action for every visitor (the organic links are
  // gone); a paid visit keeps its own order (video first on phones) and the clinic plate over the video.
  it("every landing has the name field as its one hero action; the copy is the page's own", async () => {
    const { DentVideoLanding } = await import("./landing");
    for (const l of LOCALES) {
      const html = renderToStaticMarkup(<DentVideoLanding locale={l} />);
      const c = LANDING[l];
      const form = html.slice(html.indexOf("<form"), html.indexOf("</form>"));
      expect(form, l).not.toContain("dv-paid-only");
      expect(form, l).toContain('action="#try"');
      expect(form, l).toContain(`placeholder="${c.teaser.namePlaceholder.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`);
      expect(form, l).toMatch(/autocomplete="organization"/i);
      expect(form, l).toContain(">" + c.teaser.name.replace(/&/g, "&amp;") + "</label>");
      expect(html, l).not.toContain("dv-organic-only");
      // One hero: the video is still the sample player (poster first, nothing fetched before play).
      const hero = html.slice(0, html.indexOf('id="samples"'));
      expect(hero, l).toMatch(/<video[^>]*preload="none"/);
      expect(hero, l).toMatch(/<video[^>]*poster="\/dentvideo\/samples\//);
      expect(hero, l).toMatch(/<video[^>]*playsinline/i);
      expect(hero, l).toMatch(/<video[^>]*muted/);
      expect(hero.match(/data-hero-name/g)?.length, l).toBe(1);
    }
  });

  it("CSS: hidden by default, and the paid layout only under html[data-dv-paid]", () => {
    const css = fs.readFileSync(path.join(__dirname, "../../app/dentvideo/dentvideo.css"), "utf8");
    const block = css.slice(css.indexOf("/* Paid social first screen"));
    expect(block).toMatch(/^\.dv-paid-only \{\s*display: none;/m);
    // Every other rule in the block is scoped to the attribute: organic visitors get the page as it was.
    const selectors = [...block.matchAll(/^\s*([^@{}\n][^{}\n]*)\{/gm)].map((m) => m[1].trim()).filter((s) => s !== ".dv-paid-only");
    expect(selectors.length).toBeGreaterThan(8);
    for (const s of selectors) expect(s).toMatch(/^html\[data-dv-paid\] /);
    expect(block).toContain('grid-template-areas: "head" "phone" "actions" "lead" "hint" "facts"');
  });

  it("a typed name goes on to the one-screen start (fast-start.tsx), carried in the tab; an empty one to the preview", () => {
    // 2026-12-11 (fast checkout): the name is already on the sample's plate as it is typed, so the next screen is
    // the one-screen start, which shows it on the sample again and takes it into the account.
    const form = fs.readFileSync(path.join(__dirname, "hero-name.tsx"), "utf8");
    expect(form).toMatch(/if \(v\) \{\s*trackDv\("cta_clicked", \{ locale, props: \{ where: "hero_name" \} \}\);\s*carryName\(v\);\s*window\.location\.assign\(dvHref\(fastStartHref\(locale\)\)\);/);
    expect(form).toMatch(/trackDv\("try_clicked", \{ locale, props: \{ where: "hero_name" \} \}\)/);
    // The fast screen reads the same seed the landing's preview writes (name, colour, logo).
    const fast = fs.readFileSync(path.join(__dirname, "fast-start.tsx"), "utf8");
    expect(form).toContain("sessionStorage.setItem(TEASER_KEY");
    expect(fast).toContain("sessionStorage.getItem(TEASER_KEY)");
    // No claim, no number, no offer of its own: every word comes from the landing's copy.
    expect(form).not.toMatch(/>[^<{}]*[A-Za-z]{3,}[^<{}]*</);
  });
});

describe("audit follow-up 2026-12-10: the ad's promise on the first screen, one label, no 'free'", () => {
  it("the hero video carries a 'Your clinic' plate over the demo clinic's, only on a paid visit, following the typed name", async () => {
    const { DentVideoLanding } = await import("./landing");
    for (const l of LOCALES) {
      const html = renderToStaticMarkup(<DentVideoLanding locale={l} />);
      const hero = html.slice(0, html.indexOf('id="try"'));
      const at = hero.indexOf("data-clinic-badge");
      expect(at, l).toBeGreaterThan(hero.indexOf("<video"));
      const badge = hero.slice(hero.lastIndexOf("<div", at), hero.indexOf("</div>", at));
      expect(badge, l).toContain("dv-paid-only");
      expect(badge, l).toContain('aria-hidden="true"');
      expect(badge, l).toContain(`>${LANDING[l].teaser.namePlaceholder.replace(/'/g, "&#x27;")}</span>`);
    }
    const form = fs.readFileSync(path.join(__dirname, "hero-name.tsx"), "utf8");
    expect(form).toMatch(/onChange=\{\(e\) => \{[\s\S]*?window\.dispatchEvent\(new CustomEvent\(HERO_TYPING_EVENT, \{ detail: v \}\)\)/);
    expect(form).toMatch(/window\.addEventListener\(HERO_TYPING_EVENT, on\)/);
  });

  it("the 'Your clinic' plate takes the shape of the hero sample's own clinic plate (pill on the clinical look, square on the older one)", async () => {
    const { DentVideoLanding } = await import("./landing");
    const { landingSamples } = await import("@/content/dentvideo-samples");
    for (const l of LOCALES) {
      const html = renderToStaticMarkup(<DentVideoLanding locale={l} />);
      const hero = html.slice(0, html.indexOf('id="try"'));
      const first = landingSamples(l)[0];
      expect(hero, l).toContain(`data-clinic-badge="${first?.plate?.kind ?? "square"}"`);
      if (first?.plate) {
        // wider than the demo clinic's pill (left 7.6 %), so none of the demo name shows beside it
        const m = hero.match(/data-clinic-badge="pill"[\s\S]*?min-width:([\d.]+)%/);
        expect(Number(m?.[1]), l).toBeGreaterThan(first.plate.right - 7.6);
        expect(hero, l).toContain("left-[7%] top-[12.8%]");
      } else {
        expect(hero, l).toContain("right-[6.1%] top-[13.1%]");
      }
    }
    // The clinical-look samples (#363) are EN's week and TR's implant hero: each carries its pill.
    for (const [l, slug] of [["en", "whitening-myths-debunked"], ["en", "caring-for-clear-aligners"], ["en", "proper-brushing-technique"], ["tr", "implant-asamalari"]] as const) {
      expect(landingSamples(l).find((v) => v.slug === slug)?.plate?.kind, `${l}/${slug}`).toBe("pill");
    }
  });

  it("one label for the step into the preview: hero, closing section and header; name-led in every language", async () => {
    const { chromeWords } = await import("@/lib/dentvid/chrome-text");
    for (const l of LOCALES) {
      const c = LANDING[l];
      expect(c.final.cta, l).toBe(c.hero.cta);
      expect(chromeWords(l).start, l).toBe(c.hero.cta);
    }
    const src = fs.readFileSync(path.join(__dirname, "landing.tsx"), "utf8");
    expect(src).not.toMatch(/ctaPhone|ctaHintPhone/);
    expect(src).toContain("cta={c.hero.cta}");
  });

  it("the hint under it says the preview needs no sign-up, and never calls anything free", () => {
    const FREE = /\bfree\b|kostenlos|gratis|gratuit|ücretsiz|無料|مجان|bezpłat|darmow/i;
    const signUp: Record<string, RegExp> = { en: /sign-up/, de: /Anmeldung/, es: /registrarte/, tr: /kayıt/, fr: /inscription/, ja: /登録/, ar: /تسجيل/, pl: /rejestracji/ };
    for (const l of LOCALES) {
      const h = LANDING[l].hero;
      expect(h.ctaHint, l).not.toMatch(FREE);
      expect(h.cta, l).not.toMatch(FREE);
      expect(h.ctaHint, l).toMatch(signUp[l]);
    }
  });

  it("the first screen's button is the page's main button, so a consent prompt moves off it (consent-layout)", () => {
    const form = fs.readFileSync(path.join(__dirname, "hero-name.tsx"), "utf8");
    expect(form).toMatch(/<button type="submit" className="dv-btn dv-btn-primary /);
    const layout = fs.readFileSync(path.join(__dirname, "consent-layout.ts"), "utf8");
    expect(layout).toContain('document.querySelectorAll("main .dv-btn-primary")');
    // The hidden organic button (display: none) has no height and is skipped.
    expect(layout).toMatch(/r\.height > 0/);
  });
});
