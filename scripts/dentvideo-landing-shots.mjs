// The landing's "How it works" app shots: one element of a real app screen per step, in all eight languages.
//
//   setup  the clinic details card of Settings (name, language, services; the rest of the long form hidden)
//   week   the week card of the library ("5 videos are waiting for your approval", 0 of 5 approved)
//   card   the week's first video card, ready to approve
//
// Captured from the dev harness (/dev/app, DENTVIDEO_DEV_PREVIEW=1) in its "five" state: Starter, the five videos a
// week brings, all ready to approve, so the numbers agree with "Five videos every Monday". Each element is shot on a
// transparent background at device scale 2 (the landing never shows it wider than it was laid out, so it is >= 2x),
// without its shadow (the landing adds one), and with the help links ("How this works") and the week card's buttons
// hidden: a help link inside a section called "How it works" and a big green button that does nothing on the landing
// both read wrong there. The card is laid out at 780 px (two columns, so it is 358 px wide like the other two) where its thumbnail is 7rem
// wide instead of 5.5rem. The ja, ar and pl samples carry no clinic logo (they were rendered without one).
//
// Writes web/public/dentvideo/landing/<locale>/how-{setup,week,card}.webp and the sizes in
// web/src/content/landing/how-shots.ts (the landing's width/height attributes; how-shots.test.ts checks them).
//
//   DENTVIDEO_DEV_PREVIEW=1 npx next dev -p 3100   (in web/)
//   node scripts/dentvideo-landing-shots.mjs [http://localhost:3100] [locale ...]
//
// No network beyond the local server, no paid API.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const PLAYWRIGHT = process.env.PLAYWRIGHT_PATH ?? "/opt/node22/lib/node_modules/playwright/";
const { chromium } = require(PLAYWRIGHT);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOCALES = ["en", "de", "es", "fr", "tr", "ja", "ar", "pl"];
const args = process.argv.slice(2);
const base = args[0]?.startsWith("http") ? args.shift() : "http://localhost:3100";
const langs = args.length ? args : LOCALES;
const QUALITY = 0.82;

/**
 * The card's thumbnail: the poster (frame 0.9 s) is a big headline, which at 7rem is a smudge under the play button.
 * A later frame of the same sample video instead: its photo on top, one short line below the play button.
 * Seconds into public/dentvideo/samples/<locale>/<slug>.mp4 (the demo week's first video, demo-samples.ts).
 */
const THUMB_AT = {
  en: ["proper-brushing-technique", 8.3],
  de: ["bleaching-zahnschmelz", 9.3],
  es: ["primer-diente", 5.3],
  fr: ["blanchiment-email", 9.3],
  tr: ["dis-tasi-temizligi", 3.3],
  ja: ["ha-ga-nuketa-mama", 4.3],
  ar: ["qahwa-baad-altabyid", 5.3],
  pl: ["wybielanie-przed-slubem", 8.3],
};
/** One frame as a JPEG data URL (ffmpeg, local file only). */
function frame(locale) {
  const [slug, at] = THUMB_AT[locale];
  const mp4 = path.join(root, `web/public/dentvideo/samples/${locale}/${slug}.mp4`);
  const jpg = execFileSync("ffmpeg", ["-loglevel", "error", "-ss", String(at), "-i", mp4, "-frames:v", "1", "-vf", "scale=360:640", "-q:v", "3", "-f", "image2pipe", "-vcodec", "mjpeg", "-"]);
  return { src: `/dentvideo/samples/${locale}/${slug}`, data: `data:image/jpeg;base64,${jpg.toString("base64")}` };
}
const DPR = 2;

/** What each shot shows: the page, the viewport width, and how to find (and trim) the element. */
const SHOTS = {
  setup: { url: (l) => `/dev/app?screen=settings&lang=${l}`, width: 390 },
  week: { url: (l) => `/dev/app?state=five&lang=${l}`, width: 390 },
  card: { url: (l) => `/dev/app?state=five&lang=${l}`, width: 780 },
};

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome" });
const sizesFile = path.join(root, "web/src/content/landing/how-shots.ts");
const sizes = readSizes();

for (const locale of langs) {
  for (const [name, shot] of Object.entries(SHOTS)) {
    const ctx = await browser.newContext({
      viewport: { width: shot.width, height: 900 },
      deviceScaleFactor: DPR,
      reducedMotion: "reduce",
      extraHTTPHeaders: { "x-forwarded-host": "dentvideo.com" },
    });
    const page = await ctx.newPage();
    await page.goto(base + shot.url(locale), { waitUntil: "networkidle", timeout: 240_000 });
    await page.evaluate(() => document.fonts.ready);
    // The dev overlay, sticky bars (they would cover an element scrolled under them) and every help link.
    await page.addStyleTag({ content: "nextjs-portal{display:none!important} .sticky,.fixed{position:static!important} [data-help-link]{display:none!important}" });
    const problem = await page.evaluate(({ name, thumb }) => {
      const mark = (el) => el?.setAttribute("data-how-shot", "");
      if (name === "setup") {
        const card = document.querySelector("main section.dv-card");
        const grid = card?.querySelector(":scope > div.grid");
        if (!card || !grid) return "no clinic details card";
        const kids = [...grid.children];
        const nameField = kids.findIndex((k) => k.querySelector('[data-field="name"]'));
        const services = kids.findIndex((k) => k.querySelector("[data-service-chips]"));
        // Between the name and the services: city, country, the language of the videos and, where the language
        // has one (de, fr, es, tr, pl...), the form of address. The selects that are not the country stay.
        const keep = kids.map((k, i) => i === nameField || i === services || (i > nameField && i < services && !!k.querySelector("select:not([data-field=country])")));
        if (nameField !== 0 || services < 2 || keep.filter(Boolean).length < 3) return `form layout changed (name ${nameField}, services ${services})`;
        // Clinic name, language (and form of address), services with their note; the rest of the long form (city,
        // country, tone, handle, booking link, closing line, narrator voice) and the quick-add chips stay out of the shot.
        kids.forEach((k, i) => {
          if (!keep[i]) k.style.display = "none";
        });
        kids[services].querySelector("[data-service-chips]").style.display = "none";
        mark(card);
      } else if (name === "week") {
        const card = document.querySelector("main section.dv-featured");
        if (!card) return "no week card";
        const actions = card.querySelector(":scope > div > div:nth-child(2)");
        if (!actions?.querySelector("button")) return "week card buttons not found";
        actions.style.display = "none";
        mark(card);
      } else {
        // The card of the video whose frame reads best as a thumbnail (THUMB_AT), not simply the first one.
        const card = document.querySelector(`main img[src^="${thumb}"]`)?.closest("li.dv-card");
        if (!card) return `no video card with ${thumb}`;
        mark(card);
      }
      const el = document.querySelector("[data-how-shot]");
      // The landing draws the lift; the shot keeps only the card's own edge, on a transparent page.
      el.style.boxShadow = "none";
      if (!el.classList.contains("dv-featured")) {
        el.style.outline = "1px solid rgba(20, 33, 31, 0.09)";
        el.style.outlineOffset = "-1px";
      }
      for (let a = el.parentElement; a; a = a.parentElement) a.style.background = "transparent";
      return null;
    }, { name, thumb: `/dentvideo/samples/${locale}/${THUMB_AT[locale][0]}` });
    if (problem) throw new Error(`${locale} ${name}: ${problem}`);
    if (name === "card") {
      const f = frame(locale);
      const swapped = await page.evaluate(({ src, data }) => {
        const img = document.querySelector(`[data-how-shot] img[src^="${src}"]`);
        if (img) img.src = data;
        return !!img;
      }, f);
      if (!swapped) throw new Error(`${locale} card: the thumbnail is not ${f.src}`);
    }
    // Thumbnails and fonts in, layout settled.
    await page.waitForFunction(() => [...document.querySelectorAll("[data-how-shot] img")].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 60_000 });
    await page.waitForTimeout(400);
    const el = page.locator("[data-how-shot]");
    const text = (await el.innerText()).replace(/\s+/g, " ").slice(0, 90);
    const png = await el.screenshot({ omitBackground: true, animations: "disabled" });
    // WebP from the browser's own encoder (keeps the transparent corners), so the script needs nothing but Playwright.
    const { data, width, height } = await page.evaluate(
      async ([b64, q]) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext("2d").drawImage(img, 0, 0);
        return { data: c.toDataURL("image/webp", q).split(",")[1], width: c.width, height: c.height };
      },
      [png.toString("base64"), QUALITY],
    );
    const out = path.join(root, `web/public/dentvideo/landing/${locale}/how-${name}.webp`);
    fs.writeFileSync(out, Buffer.from(data, "base64"));
    sizes[locale] = { ...sizes[locale], [name]: [width, height] };
    console.log(`${locale} ${name} ${width}x${height} ${fs.statSync(out).size} B | ${text}`);
    await ctx.close();
  }
}
await browser.close();
writeSizes();

function readSizes() {
  if (!fs.existsSync(sizesFile)) return {};
  const m = fs.readFileSync(sizesFile, "utf8").match(/= (\{[\s\S]*\});/);
  return m ? JSON.parse(m[1]) : {};
}

function writeSizes() {
  const ordered = Object.fromEntries(LOCALES.filter((l) => sizes[l]).map((l) => [l, { setup: sizes[l].setup, week: sizes[l].week, card: sizes[l].card }]));
  const body = JSON.stringify(ordered, null, 2).replace(/\[\n\s+(\d+),\n\s+(\d+)\n\s+\]/g, "[$1, $2]");
  fs.writeFileSync(
    sizesFile,
    `// Generated by scripts/dentvideo-landing-shots.mjs: the pixel size of each "How it works" shot
// (public/dentvideo/landing/<locale>/how-<shot>.webp, captured at device scale 2). how-shots.test.ts checks the files.
import type { Locale } from "../dentvideo-locales";

export type HowShot = "setup" | "week" | "card";
export const HOW_SHOT_SIZES: Record<Locale, Record<HowShot, readonly [number, number]>> = ${body};
`,
  );
}
