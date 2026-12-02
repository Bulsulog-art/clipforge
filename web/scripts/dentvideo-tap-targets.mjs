#!/usr/bin/env node
/**
 * DentVideo tap targets: the small-looking controls that must still take a full 44 × 44 px tap
 * (Apple's minimum; WCAG 2.5.5), in every language, right to left included, at 390 and 1280 px.
 * A control passes when every point of the 44 px square on its centre hits it (elementFromPoint),
 * so a hit area that a neighbour covers, or a box with nothing to extend it, fails.
 *
 *   landing "Try it" colour swatches and picker   #try [data-swatch]
 *   help center: each answer's link icon          [data-help-article] h3 a
 *   Settings: the services quick chips            [data-service-chips] button
 *   caption tabs (Instagram / TikTok-Shorts)      [role=tablist] [role=tab] on the email's post page
 *
 *   DENTVIDEO_DEV_PREVIEW=1 pnpm build && DENTVIDEO_DEV_PREVIEW=1 pnpm start -p 3100
 *   node scripts/dentvideo-tap-targets.mjs http://localhost:3100
 *
 * Needs Playwright (`playwright`, or `playwright-core` with CHROME_PATH). Exits 1 on any finding.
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
const WIDTHS = [390, 1280];
const pre = (l) => (l === "en" ? "" : `/${l}`);
const checks = LOCALES.flatMap((l) => [
  { path: pre(l) || "/", sel: "#try [data-swatch]", min: 7 },
  { path: `${pre(l)}/help`, sel: "[data-help-article] h3 a", min: 10 },
  { path: `/dev/app?screen=settings&lang=${l}`, sel: "[data-service-chips] button", min: 3 },
  { path: `/dev/post?lang=${l}&state=approved`, sel: "[role=tablist] [role=tab]", min: 2 },
]);

const browser = await chromium.launch(opts);
const findings = [];
for (const { path, sel, min } of checks) {
  for (const width of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 500, hasTouch: width < 500, reducedMotion: "reduce", extraHTTPHeaders: { "x-forwarded-host": "dentvideo.com", "x-dv-internal": "1" } });
    const page = await ctx.newPage();
    const res = await page.goto(base + path, { waitUntil: "load" });
    if (!res || res.status() >= 400) {
      findings.push(`${path} @${width}: HTTP ${res?.status()}`);
      await ctx.close();
      continue;
    }
    await page.waitForTimeout(400);
    const out = await page.evaluate((sel) => {
      const rows = [];
      for (const el of document.querySelectorAll(sel)) {
        if (!el.getClientRects().length) continue;
        el.scrollIntoView({ block: "center", inline: "center" });
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        let hit = 0;
        let n = 0;
        for (let dx = -21.5; dx <= 21.5; dx += 4.3) {
          for (let dy = -21.5; dy <= 21.5; dy += 4.3) {
            n++;
            const t = document.elementFromPoint(cx + dx, cy + dy);
            if (t && (t === el || el.contains(t))) hit++;
          }
        }
        rows.push({ label: (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 32), w: Math.round(r.width), h: Math.round(r.height), hit: Math.round((100 * hit) / n) });
      }
      return { dir: document.documentElement.dir || getComputedStyle(document.body).direction, rows };
    }, sel);
    if (out.rows.length < min) findings.push(`${path} @${width}: found ${out.rows.length} of at least ${min} "${sel}"`);
    const bad = out.rows.filter((x) => x.hit < 100);
    for (const b of bad) findings.push(`${path} @${width} (${out.dir}): "${b.label}" ${b.w}×${b.h}, only ${b.hit}% of its 44 px square taps it`);
    console.log(`${path} @${width} ${out.dir}: ${out.rows.length} × ${sel}, smallest box ${Math.min(...out.rows.map((x) => Math.min(x.w, x.h)))} px, ${bad.length ? `${bad.length} short` : "all 44 px"}`);
    await ctx.close();
  }
}
await browser.close();
if (findings.length) {
  console.error(`\n${findings.length} finding(s):\n${findings.join("\n")}`);
  process.exit(1);
}
console.log("\nTap targets: every control takes a full 44 px tap.");
