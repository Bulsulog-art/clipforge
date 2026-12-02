#!/usr/bin/env node
/**
 * The numbers behind the "DV Arabic …" fallback faces in app/dentvideo/dentvideo.css: for each
 * system Arabic font this machine has, size-adjust = IBM Plex Sans Arabic's width ÷ the font's own
 * for the Arabic text of the /ar pages (per weight), and ascent/descent-override = Plex's metrics
 * ÷ size-adjust (the overrides apply before the scaling). Measured in Chrome with canvas measureText.
 * Re-run when the Plex files change, and copy the printed values into the CSS.
 *
 *   node scripts/dentvideo-arabic-font-metrics.mjs http://localhost:3100
 *
 * Needs Playwright (`playwright`, or `playwright-core` with CHROME_PATH) and the fonts installed
 * (Debian/Ubuntu: fonts-noto-core, fonts-dejavu-core).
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
const FONTS = ['"Noto Sans Arabic"', '"Noto Naskh Arabic"', '"DejaVu Sans"'];
const WEIGHTS = [400, 500, 600, 700];

const browser = await chromium.launch(opts);
const ctx = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-host": "dentvideo.com", "x-dv-internal": "1" } });
const page = await ctx.newPage();
const texts = [];
for (const p of ["/ar", "/ar/terms", "/ar/help", "/ar/about"]) {
  await page.goto(base + p, { waitUntil: "load" });
  texts.push(await page.evaluate(() => document.querySelector("main")?.innerText ?? ""));
}
const rows = await page.evaluate(
  async ({ texts, FONTS, WEIGHTS }) => {
    const plex = '"IBM Plex Sans Arabic"';
    // The Arabic letters and the spaces between them (the faces cover both).
    const text = texts.join(" ").replace(/[^؀-ۿ\s]/g, "").replace(/\s+/g, " ").trim();
    for (const w of WEIGHTS) await document.fonts.load(`${w} 16px ${plex}`, "ب ");
    const c = document.createElement("canvas").getContext("2d");
    const measure = (f, w) => {
      c.font = `${w} 100px ${f}`;
      const m = c.measureText(text);
      return { width: m.width, ascent: m.fontBoundingBoxAscent, descent: m.fontBoundingBoxDescent };
    };
    const out = [];
    for (const f of FONTS) {
      for (const w of WEIGHTS) {
        const p = measure(plex, w);
        const s = measure(f, w);
        const sa = p.width / s.width;
        out.push({ font: f, weight: w, sizeAdjust: (sa * 100).toFixed(2), ascent: (p.ascent / sa).toFixed(2), descent: (p.descent / sa).toFixed(2) });
      }
    }
    return out;
  },
  { texts, FONTS, WEIGHTS },
);
for (const r of rows) console.log(`${r.font.padEnd(22)} ${r.weight}  size-adjust: ${r.sizeAdjust}%; ascent-override: ${r.ascent}%; descent-override: ${r.descent}%;`);
await browser.close();
