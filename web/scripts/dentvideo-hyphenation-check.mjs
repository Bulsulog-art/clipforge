#!/usr/bin/env node
/**
 * German and Polish hyphenation: no word of 9 letters or fewer is split across two lines
 * ("Vi-deos", "Pra-xis", "Tik-Tok" read as mistakes), and no word sticks out of its box instead.
 * Long compounds may still hyphenate (that is how they fit a phone). At 390 and 1280 px.
 *
 *   DENTVIDEO_DEV_PREVIEW=1 pnpm build && DENTVIDEO_DEV_PREVIEW=1 pnpm start -p 3100
 *   node scripts/dentvideo-hyphenation-check.mjs http://localhost:3100
 *
 * A word is "split" when its text spans two line boxes (Range.getClientRects). Needs Playwright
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
const SHORT = 10;
const pages = ["de", "pl"].flatMap((l) => [
  `/${l}`,
  `/${l}/about`,
  `/${l}/help`,
  `/${l}/examples`,
  `/${l}/guides`,
  `/dev/funnel?step=plan&lang=${l}`,
  `/dev/app?screen=settings&lang=${l}`,
  `/dev/app?screen=settings&lang=${l}&state=trial`,
  `/dev/app?screen=library&lang=${l}&state=trial`,
  `/dev/app?screen=library&state=mixed&lang=${l}`,
  `/dev/post?lang=${l}`,
]);

const browser = await chromium.launch(opts);
const findings = [];
let splits = 0;
for (const path of pages) {
  for (const width of [390, 1280]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce", extraHTTPHeaders: { "x-forwarded-host": "dentvideo.com", "x-dv-internal": "1" } });
    const page = await ctx.newPage();
    const res = await page.goto(base + path, { waitUntil: "load" });
    if (!res || res.status() >= 400) {
      findings.push(`${path} @${width}: HTTP ${res?.status()}`);
      await ctx.close();
      continue;
    }
    await page.waitForTimeout(400);
    const out = await page.evaluate((SHORT) => {
      const split = [];
      const over = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement;
        if (!el || el.closest("[aria-hidden=true], script, style, noscript, .sr-only")) continue;
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden") continue;
        const re = /[\p{L}\p{N}]+/gu;
        for (let m = re.exec(n.data); m; m = re.exec(n.data)) {
          const r = document.createRange();
          r.setStart(n, m.index);
          r.setEnd(n, m.index + m[0].length);
          const rects = [...r.getClientRects()].filter((x) => x.width > 0);
          if (new Set(rects.map((x) => Math.round(x.top))).size > 1) split.push(m[0]);
          // Sticking out of the nearest block that clips nothing: the word's right or left edge past its box.
          const box = el.closest("p, li, h1, h2, h3, h4, dd, td, button, a, label, summary");
          if (box && rects.length) {
            const b = box.getBoundingClientRect();
            if (rects.some((x) => x.right > b.right + 2 || x.left < b.left - 2) && getComputedStyle(box).overflowX === "visible") over.push(m[0]);
          }
        }
      }
      return { split, short: split.filter((w) => [...w].length < SHORT), over };
    }, SHORT);
    splits += out.split.length;
    for (const w of out.short) findings.push(`${path} @${width}: "${w}" (${[...w].length} letters) is split across two lines`);
    for (const w of out.over) findings.push(`${path} @${width}: "${w}" sticks out of its box`);
    console.log(`${path} @${width}: ${out.split.length} long words hyphenated, ${out.short.length} short ones split, ${out.over.length} sticking out`);
    await ctx.close();
  }
}
await browser.close();
console.log(`\n${splits} words split in all`);
if (findings.length) {
  console.error(`\n${findings.length} finding(s):\n${findings.join("\n")}`);
  process.exit(1);
}
console.log("Hyphenation: no short word split, nothing sticking out.");
