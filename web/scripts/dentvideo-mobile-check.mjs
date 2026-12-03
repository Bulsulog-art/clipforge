#!/usr/bin/env node
/**
 * DentVideo on a phone, the checks only a browser can make (mobile pass 2026-12-03):
 *
 *   1. Meta's consent bar (a visit from a Facebook or Instagram ad, ?fbclid=) leaves the hero's
 *      button in view, in every language, in Instagram's in-app browser on an iPhone 15
 *      (393 × 672 CSS px under Instagram's own bars) and on an iPhone SE (375 × 560); it reports
 *      meta_consent_shown with its layout, and Decline reports meta_consent_answered. Skipped when
 *      the build has no NEXT_PUBLIC_META_PIXEL_ID (then there is no bar).
 *      The Google Ads card (?gclid=) leaves it in view too, in Safari on an iPhone 15 and an SE
 *      (393 × 659, 375 × 553).
 *   2. Every text field on the public pages is at least 16px: below that, iOS Safari zooms the
 *      page in on focus.
 *   3. The footer's Instagram link: on every page and language, a 44 × 44 tap, a new tab, noopener.
 *   4. Scrolling a landing to its end does not prefetch the pages its links point to (it fetched
 *      31 of them, 683 KB, before).
 *   5. A Meta ad visitor taps the hero's button and types a clinic name: the top of the preview
 *      (the name sits there) comes into view above the consent bar (its top was at 668 of 672).
 *   6. The landing's funnel events: the hero's sample link (samples_clicked), a sample's first
 *      play (sample_played), a preview whose plan cannot load (preview_failed, stage load).
 *
 * Events are answered here (204) and never reach the server.
 *
 *   NEXT_PUBLIC_META_PIXEL_ID=1234567890 DENTVIDEO_DEV_PREVIEW=1 pnpm build && pnpm start -p 3100
 *   node scripts/dentvideo-mobile-check.mjs http://localhost:3100
 *
 * Pages are asked for as dentvideo.com (x-forwarded-host). Nothing leaves the machine: requests to
 * any other host are dropped (the pixel never loads; the prompt is ours). Needs Playwright
 * (`playwright`, or `playwright-core` with CHROME_PATH). Exits 1 on any finding.
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
function chromiumLauncher() {
  try {
    return { chromium: require("playwright").chromium, opts: {} };
  } catch {
    return { chromium: require("playwright-core").chromium, opts: { executablePath: process.env.CHROME_PATH } };
  }
}
const { chromium, opts } = chromiumLauncher();
const base = (process.argv[2] ?? "http://localhost:3100").replace(/\/+$/, "");
const LOCALES = ["en", "de", "es", "tr", "fr", "ja", "ar", "pl"];
const pre = (l) => (l === "en" ? "" : `/${l}`);
const IG_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 334.0.4.32.98 (iPhone15,4; iOS 17_5; en_US; en; scale=3.00; 1179x2556; 609459210)";

const browser = await chromium.launch(opts);
const findings = [];
const notes = [];
async function phone(width = 393, height = 672) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent: IG_UA,
    reducedMotion: "reduce",
    extraHTTPHeaders: { "x-forwarded-host": "dentvideo.com", "x-dv-internal": "1" },
  });
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  return ctx;
}
async function open(ctx, path) {
  const page = await ctx.newPage();
  const res = await page.goto(base + path, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("load", { timeout: 20000 }).catch(() => {});
  return { page, status: res?.status() ?? 0 };
}

// Events the page sends, answered here (they never reach the server).
async function recordEvents(ctx) {
  const events = [];
  await ctx.route("**/api/dentvideo/event", async (r) => {
    try {
      events.push(JSON.parse(r.request().postData() ?? "{}"));
    } catch {
      // not ours
    }
    await r.fulfill({ status: 204, body: "" });
  });
  return events;
}
const sent = (events, name) => events.filter((e) => e.name === name);

// 1. The consent bar and the hero's button (a fresh browser per page: an answer is remembered).
{
  let shown = 0;
  for (const [w, h] of [[393, 672], [375, 560]]) {
    for (const l of LOCALES) {
      const ctx = await phone(w, h);
      const events = await recordEvents(ctx);
      const { page } = await open(ctx, `${pre(l) || "/"}?fbclid=mobilecheck${l}`);
      const bar = await page.waitForSelector("[data-meta-consent]", { timeout: 8000 }).catch(() => null);
      if (bar) {
        shown++;
        await page.waitForTimeout(300);
        const r = await page.evaluate(() => {
          const b = document.querySelector("[data-meta-consent]").getBoundingClientRect();
          const c = document.querySelector('main a[data-cta="hero"]').getBoundingClientRect();
          return { layout: document.querySelector("[data-meta-consent]").getAttribute("data-meta-consent"), barTop: Math.round(b.top), barBottom: Math.round(b.bottom), ctaTop: Math.round(c.top), ctaBottom: Math.round(c.bottom) };
        });
        const where = `${l} @${w}×${h}`;
        if (r.ctaBottom > r.barTop && r.ctaTop < r.barBottom) findings.push(`${where}: the consent bar (${r.layout}, ${r.barTop}–${r.barBottom}) covers the hero button (${r.ctaTop}–${r.ctaBottom})`);
        if (r.ctaBottom > h) findings.push(`${where}: the hero button ends below the screen (${r.ctaBottom})`);
        const shownEv = sent(events, "meta_consent_shown");
        if (shownEv.length !== 1 || shownEv[0].props?.layout !== r.layout) findings.push(`${where}: meta_consent_shown ${JSON.stringify(shownEv.map((e) => e.props))} (expected one, layout ${r.layout})`);
        await page.click("[data-meta-consent-decline]");
        await page.waitForTimeout(300);
        const answered = sent(events, "meta_consent_answered");
        if (answered.length !== 1 || answered[0].props?.answer !== "declined" || answered[0].props?.layout !== r.layout) findings.push(`${where}: meta_consent_answered ${JSON.stringify(answered.map((e) => e.props))}`);
        if (await page.$("[data-meta-consent]")) findings.push(`${where}: the bar stayed after Decline`);
        notes.push(`${where}: bar ${r.layout} ${r.barTop}–${r.barBottom}, hero button ${r.ctaTop}–${r.ctaBottom}`);
      }
      await ctx.close();
    }
  }
  if (shown === 0) notes.push("no Meta consent bar in this build (NEXT_PUBLIC_META_PIXEL_ID unset): check 1 skipped");
}

// 1b. The Google Ads card (?gclid=, a consent country or an unknown one) in Safari on an iPhone 15 and an SE.
{
  for (const [w, h] of [[393, 659], [375, 553]]) {
    for (const l of LOCALES) {
      const ctx = await phone(w, h);
      await recordEvents(ctx);
      const { page } = await open(ctx, `${pre(l) || "/"}?gclid=mobilecheck${l}`);
      const card = await page.waitForSelector("[data-ad-consent]", { timeout: 8000 }).catch(() => null);
      const where = `${l} @${w}×${h} (Google Ads)`;
      if (!card) notes.push(`${where}: no consent card (the server said no consent is needed here)`);
      else {
        await page.waitForTimeout(300);
        const r = await page.evaluate(() => {
          const b = document.querySelector("[data-ad-consent]").getBoundingClientRect();
          const c = document.querySelector('main a[data-cta="hero"]').getBoundingClientRect();
          return { layout: document.querySelector("[data-ad-consent]").getAttribute("data-ad-consent"), barTop: Math.round(b.top), barBottom: Math.round(b.bottom), ctaTop: Math.round(c.top), ctaBottom: Math.round(c.bottom) };
        });
        if (r.ctaBottom > r.barTop && r.ctaTop < r.barBottom) findings.push(`${where}: the consent card (${r.layout}, ${r.barTop}–${r.barBottom}) covers the hero button (${r.ctaTop}–${r.ctaBottom})`);
        notes.push(`${where}: card ${r.layout} ${r.barTop}–${r.barBottom}, hero button ${r.ctaTop}–${r.ctaBottom}`);
        await page.click("[data-ad-consent-decline]");
        await page.waitForTimeout(200);
        if (await page.$("[data-ad-consent]")) findings.push(`${where}: the card stayed after Decline`);
      }
      await ctx.close();
    }
  }
}

// 2. Text fields at 16px or more.
{
  const ctx = await phone(360, 780);
  for (const path of [...LOCALES.map((l) => pre(l) || "/"), "/help", "/de/help", "/ad-checker", "/tr/ad-checker"]) {
    const { page, status } = await open(ctx, path);
    if (status >= 400) findings.push(`${path}: HTTP ${status}`);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll("input:not([type=hidden]):not([type=file]):not([type=color]):not([type=checkbox]):not([type=radio]), textarea, select")]
        .filter((e) => e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 16)
        .map((e) => `${e.tagName.toLowerCase()}[${e.getAttribute("type") ?? ""}] ${getComputedStyle(e).fontSize} "${e.getAttribute("placeholder") ?? e.getAttribute("aria-label") ?? ""}"`),
    );
    for (const s of small) findings.push(`${path} @360: text field under 16px (iOS zooms on focus): ${s}`);
    await page.close();
  }
  await ctx.close();
}

// 3. The footer's Instagram link.
{
  const ctx = await phone(390, 844);
  const pages = [...LOCALES.map((l) => pre(l) || "/"), "/about", "/ar/about", "/guides", "/de/guides", "/no-such-page"];
  for (const path of pages) {
    const { page } = await open(ctx, path);
    // A 404 streams its body in; React reveals it a moment after the load event.
    await page.waitForSelector("footer a[data-footer-instagram]", { timeout: 5000 }).catch(() => {});
    const r = await page.evaluate(() => {
      const a = document.querySelectorAll("footer a[data-footer-instagram]");
      if (a.length !== 1) return { count: a.length };
      const el = a[0];
      el.scrollIntoView({ block: "center" });
      const b = el.getBoundingClientRect();
      return { count: 1, w: b.width, h: b.height, href: el.getAttribute("href"), target: el.getAttribute("target"), rel: el.getAttribute("rel") ?? "", label: el.getAttribute("aria-label") ?? "" };
    });
    if (r.count !== 1) findings.push(`${path}: ${r.count} Instagram links in the footer (expected 1)`);
    else {
      if (r.w < 44 || r.h < 44) findings.push(`${path}: Instagram link is ${Math.round(r.w)}×${Math.round(r.h)} (under 44×44)`);
      if (!/^https:\/\/www\.instagram\.com\/dentvideo\/?$/.test(r.href ?? "")) findings.push(`${path}: Instagram link goes to ${r.href}`);
      if (r.target !== "_blank" || !/\bnoopener\b/.test(r.rel)) findings.push(`${path}: Instagram link target=${r.target} rel=${r.rel}`);
      if (!r.label) findings.push(`${path}: Instagram link has no accessible name`);
    }
    await page.close();
  }
  await ctx.close();
}

// 4. No prefetch storm while scrolling a landing.
{
  for (const path of ["/", "/de", "/ar"]) {
    const ctx = await phone(393, 672);
    const page = await ctx.newPage();
    const prefetched = [];
    page.on("request", (r) => {
      const h = r.headers();
      if (h["next-router-prefetch"] || /[?&]_rsc=/.test(r.url())) prefetched.push(r.url().replace(base, ""));
    });
    await page.goto(base + path, { waitUntil: "load" });
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 600) {
      await page.evaluate((y) => window.scrollTo(0, y), y);
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(1500);
    // The sign-up page (pricing buttons) may be prefetched: it is where the page sends people.
    const others = prefetched.filter((u) => !/^\/start\?/.test(u));
    if (others.length > 0) findings.push(`${path}: scrolling to the end prefetched ${others.length} pages: ${others.slice(0, 6).join(" ")}${others.length > 6 ? " …" : ""}`);
    await ctx.close();
  }
}

// 5. After the hero's button and a typed name, the preview's top is on screen (above a consent bar).
{
  for (const [w, h, l] of [[393, 672, "en"], [375, 560, "en"], [393, 672, "de"], [390, 844, "ar"]]) {
    const ctx = await phone(w, h);
    await recordEvents(ctx);
    const { page } = await open(ctx, `${pre(l) || "/"}?fbclid=mobilecheckpreview`);
    await page.waitForSelector("[data-meta-consent]", { timeout: 8000 }).catch(() => null);
    await page.tap('main a[data-cta="hero"]');
    await page.waitForTimeout(900);
    await page.fill('#try input[autocomplete="organization"]', "Lakeside Family Dental");
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => {
      const box = document.querySelector("#try [data-teaser-preview]");
      if (!box) return null;
      const p = box.getBoundingClientRect();
      const bar = document.querySelector("[data-meta-consent]")?.getBoundingClientRect();
      const field = document.querySelector('#try input[autocomplete="organization"]').getBoundingClientRect();
      const header = document.querySelector("header").getBoundingClientRect();
      const bottom = bar && bar.top > innerHeight / 2 ? bar.top : innerHeight;
      return { previewTop: Math.round(p.top), shown: Math.round(Math.min(p.bottom, bottom) - p.top), fieldTop: Math.round(field.top), fieldBottom: Math.round(field.bottom), top: Math.round(Math.max(header.bottom, bar && bar.top <= 1 ? bar.bottom : 0)), bottom: Math.round(bottom) };
    });
    const where = `${l} @${w}×${h}`;
    if (!r) {
      findings.push(`${where}: no [data-teaser-preview] in #try`);
      await ctx.close();
      continue;
    }
    notes.push(`${where}: after the name, preview top ${r.previewTop}, ${r.shown}px of it above ${r.bottom}; name field ${r.fieldTop}–${r.fieldBottom}`);
    // While an unanswered consent notice sits at the top (375 × 560: the full notice, 155–190 px, kept whole
    // because it is what the visitor consents to), the band between it and the screen's foot is ~370 px and
    // the name field stays in it: 80 px of the preview (its name line) is what fits. 120 px everywhere else.
    const min = r.top > 100 ? 80 : 120;
    if (r.shown < min) findings.push(`${where}: after typing a name only ${r.shown}px of the preview are on screen (top ${r.previewTop}, screen ends at ${r.bottom})`);
    if (r.fieldTop < r.top - 1 || r.fieldBottom > r.bottom) findings.push(`${where}: the name field left the screen (${r.fieldTop}–${r.fieldBottom}, visible ${r.top}–${r.bottom})`);
    await ctx.close();
  }
}

// 6. The landing's funnel events: the samples link, a sample's first play, a preview that cannot load.
{
  const ctx = await phone(393, 672);
  const events = await recordEvents(ctx);
  await ctx.route("**/dentvideo/preview/**/*.json", (r) => r.abort());
  const { page } = await open(ctx, "/");
  await page.tap('main a[href="#samples"]');
  await page.waitForTimeout(800);
  if (sent(events, "samples_clicked").length !== 1 || sent(events, "samples_clicked")[0].props?.where !== "hero") findings.push(`samples link: ${JSON.stringify(sent(events, "samples_clicked"))}`);
  const play = page.locator("#samples button[aria-label]").first();
  await play.scrollIntoViewIfNeeded();
  await play.tap();
  await page.waitForTimeout(800);
  const played = sent(events, "sample_played");
  if (played.length !== 1 || played[0].props?.where !== "landing" || !/^[a-z0-9-]+$/.test(played[0].props?.video ?? "")) findings.push(`sample play: ${JSON.stringify(played.map((e) => e.props))}`);
  await page.evaluate(() => document.getElementById("try")?.scrollIntoView());
  await page.waitForTimeout(3500);
  const failed = sent(events, "preview_failed");
  if (failed.length !== 1 || failed[0].props?.where !== "landing" || failed[0].props?.stage !== "load") findings.push(`preview that cannot load: ${JSON.stringify(failed.map((e) => e.props))}`);
  await ctx.close();
}

await browser.close();
for (const n of notes) console.log(`note: ${n}`);
if (findings.length) {
  console.log(`${findings.length} finding(s):`);
  for (const f of findings) console.log(`  ${f}`);
  process.exit(1);
}
console.log("mobile check: no findings");
