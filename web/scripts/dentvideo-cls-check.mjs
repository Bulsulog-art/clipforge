#!/usr/bin/env node
/**
 * DentVideo layout shift (CLS) on load, measured with a buffered PerformanceObserver("layout-shift")
 * in Chrome: the largest session window (shifts < 1 s apart, window < 5 s), as Core Web Vitals count it.
 * Each page at 390 px (phone) and 1280 px, unthrottled and over a simulated 4G line, several runs.
 *
 *   DENTVIDEO_DEV_PREVIEW=1 pnpm build && DENTVIDEO_DEV_PREVIEW=1 pnpm start -p 3100
 *   node scripts/dentvideo-cls-check.mjs http://localhost:3100
 *   PAGES=/ar,/ar/terms RUNS=5 NETS=none,4g,3g node scripts/dentvideo-cls-check.mjs …
 *
 * Pages are asked for as dentvideo.com (x-forwarded-host), so /ar is the Arabic landing. Needs
 * Playwright: `playwright`, or `playwright-core` with CHROME_PATH=/path/to/chrome. Exits 1 when a
 * page goes over LIMIT (default 0.1, Google's "good"). Read-only page loads.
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
const PAGES = (process.env.PAGES ?? "/ar,/ar/terms,/ar/help,/ar/about,/ar/guides,/ar/examples,/ja,/,/de").split(",");
const RUNS = Number(process.env.RUNS ?? 3);
const LIMIT = Number(process.env.LIMIT ?? 0.1);
const NETS = (process.env.NETS ?? "none,4g").split(",");
const NET = {
  none: null,
  "4g": { offline: false, latency: 150, downloadThroughput: (4 * 1024 * 1024) / 8, uploadThroughput: (1024 * 1024) / 8 },
  "3g": { offline: false, latency: 300, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 },
};
const VIEWS = [
  { name: "390", width: 390, height: 844, mobile: true },
  { name: "1280", width: 1280, height: 800, mobile: false },
];

const browser = await chromium.launch(opts);
const findings = [];
for (const path of PAGES) {
  for (const v of VIEWS) {
    for (const net of NETS) {
      const values = [];
      for (let r = 0; r < RUNS; r++) {
        const ctx = await browser.newContext({
          viewport: { width: v.width, height: v.height },
          isMobile: v.mobile,
          hasTouch: v.mobile,
          reducedMotion: "reduce",
          // Our own measurement: the server marks these requests internal (lib/dentvid/internal-request.ts).
          extraHTTPHeaders: { "x-forwarded-host": "dentvideo.com", "x-dv-internal": "1" },
        });
        const page = await ctx.newPage();
        if (NET[net]) {
          const cdp = await ctx.newCDPSession(page);
          await cdp.send("Network.enable");
          await cdp.send("Network.emulateNetworkConditions", NET[net]);
        }
        await page.addInitScript(() => {
          window.__dvShifts = [];
          new PerformanceObserver((list) => {
            for (const e of list.getEntries()) if (!e.hadRecentInput) window.__dvShifts.push({ t: e.startTime, v: e.value });
          }).observe({ type: "layout-shift", buffered: true });
        });
        const res = await page.goto(base + path, { waitUntil: "load", timeout: 90_000 });
        if (!res || res.status() >= 400) findings.push(`${path}: HTTP ${res?.status()}`);
        await page.waitForTimeout(2500);
        const shifts = await page.evaluate(() => window.__dvShifts);
        let cls = 0;
        let cur = 0;
        let start = -1;
        let last = -1;
        for (const s of shifts) {
          if (start < 0 || s.t - last > 1000 || s.t - start > 5000) {
            cur = 0;
            start = s.t;
          }
          cur += s.v;
          last = s.t;
          cls = Math.max(cls, cur);
        }
        values.push(cls);
        await ctx.close();
      }
      const worst = Math.max(...values);
      console.log(`${path}\t${v.name}px\t${net}\tCLS ${worst.toFixed(3)}\t[${values.map((x) => x.toFixed(3)).join(", ")}]`);
      if (worst >= LIMIT) findings.push(`${path} @${v.name}px ${net}: CLS ${worst.toFixed(3)} ≥ ${LIMIT}`);
    }
  }
}
await browser.close();
if (findings.length) {
  console.error(`\n${findings.length} finding(s):\n${findings.join("\n")}`);
  process.exit(1);
}
console.log("\nCLS check: every page under the limit.");
