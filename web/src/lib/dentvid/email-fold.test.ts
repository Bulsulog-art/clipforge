import { createRequire } from "node:module";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LOCALES } from "@/content/dentvideo";
import { SAMPLE_KINDS, sampleEmailFor, type SampleKind } from "./email-samples";

/**
 * The main button on a phone's first screen, measured in pixels (docs/KNOWN_MISTAKES.md E-01).
 *
 * email-layout.ts: a phone shows about 520 px of an email under the mail app's own header. Every
 * sample email (email-samples.ts) is laid out by Chromium at 375 px wide, like an iPhone's mail
 * app, and the main button's bottom edge must be at or above 520 px. A character count could not
 * see this: the code box, a list's bullets and a wrapped headline add height but hardly any
 * characters (the code email's button ended at 589 px with 232 characters above it).
 *
 * Needs Playwright with Chromium: the web app's own, or the one installed next to this Node
 * (`npm i -g playwright`). Without it the check is skipped and says so; the release flow runs it
 * where Playwright is installed.
 */

export const FIRST_SCREEN_PX = 520;
const WIDTH = 375;
/** Emails with nothing to do, on purpose (email.ts delayEmail): no button. */
const NO_ACTION: SampleKind[] = ["week-late", "first-week-late"];
const PUBLIC = path.resolve(__dirname, "../../../public");

type Chromium = { launch: () => Promise<Browser> };
type Browser = { newContext: (o: object) => Promise<Context>; close: () => Promise<void> };
type Context = { newPage: () => Promise<Page>; close: () => Promise<void> };
type Page = {
  route: (re: RegExp, fn: (r: Route) => Promise<void>) => Promise<void>;
  setContent: (html: string, o: object) => Promise<void>;
  evaluate: <T>(fn: () => T) => Promise<T>;
  close: () => Promise<void>;
};
type Route = { request: () => { url: () => string }; fulfill: (o: object) => Promise<void> };

function loadChromium(): Chromium | null {
  const roots = [path.resolve(__dirname, "../../../"), path.join(path.dirname(process.execPath), "../lib/node_modules/playwright/")];
  for (const root of roots) {
    try {
      return createRequire(path.join(root, "x.js"))("playwright").chromium as Chromium;
    } catch {
      /* next */
    }
  }
  return null;
}

/** The main button's box (CSS px from the top of the email) at 375 px, or null when the email has none. */
export async function buttonBox(ctx: Context, html: string): Promise<{ top: number; bottom: number } | null> {
  const page = await ctx.newPage();
  // Hosted images come from web/public; nothing leaves the machine. Images carry width and height, so a missing one keeps its box.
  await page.route(/^https?:\/\//, async (r) => {
    const u = new URL(r.request().url());
    const local = path.join(PUBLIC, u.pathname);
    if (u.hostname.endsWith("dentvideo.com") && local.startsWith(PUBLIC) && existsSync(local) && statSync(local).isFile()) return r.fulfill({ path: local });
    return r.fulfill({ status: 404, body: "" });
  });
  await page.setContent(html, { waitUntil: "load" });
  const box = await page.evaluate(() => {
    const a = document.querySelector(".dv-btnc a");
    if (!a) return null;
    const r = a.getBoundingClientRect();
    return { top: Math.round(r.top + window.scrollY), bottom: Math.round(r.bottom + window.scrollY) };
  });
  await page.close();
  return box;
}

const chromium = loadChromium();

describe.skipIf(!chromium)("the main button on a phone's first screen, in pixels (375 px)", () => {
  let browser: Browser;
  let ctx: Context;
  beforeAll(async () => {
    browser = await chromium!.launch();
    ctx = await browser.newContext({ viewport: { width: WIDTH, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  }, 60_000);
  afterAll(async () => {
    await ctx?.close();
    await browser?.close();
  });

  for (const lang of LOCALES) {
    it(`${lang}: every email's button ends within ${FIRST_SCREEN_PX} px`, async () => {
      const over: string[] = [];
      for (const kind of SAMPLE_KINDS) {
        const box = await buttonBox(ctx, sampleEmailFor(kind, lang).html);
        if (NO_ACTION.includes(kind)) {
          expect(box, `${lang} ${kind}`).toBeNull();
          continue;
        }
        expect(box, `${lang} ${kind}: no main button`).not.toBeNull();
        if (box!.bottom > FIRST_SCREEN_PX) over.push(`${kind} ${box!.bottom} px`);
      }
      expect(over, `${lang}: below the first screen`).toEqual([]);
    }, 120_000);
  }

  // The measurement itself: the same button pushed down by one more paragraph must fail.
  it("fails a button pushed below the first screen", async () => {
    const m = sampleEmailFor("code", "en");
    const box = await buttonBox(ctx, m.html);
    expect(box!.bottom).toBeLessThanOrEqual(FIRST_SCREEN_PX);
    const filler = `<p style="margin:0;height:${FIRST_SCREEN_PX}px">x</p>`;
    const pushed = m.html.replace(/(<[^>]*class="dv-btnc")/, `${filler}$1`);
    expect(pushed).not.toBe(m.html);
    const lower = await buttonBox(ctx, pushed);
    expect(lower!.bottom).toBeGreaterThan(FIRST_SCREEN_PX);
  }, 60_000);
});

/** Outlook for Windows' own style block (`<!--[if mso]><style>…`), as a plain style sheet. */
const msoCss = (html: string) => /<!--\[if mso\]><style>([\s\S]*?)<\/style>/.exec(html)?.[1] ?? "";

describe.skipIf(!chromium)("Outlook for Windows: a no-wrap word in a headline keeps the headline's font", () => {
  let browser: Browser;
  let page: Page;
  beforeAll(async () => {
    browser = await chromium!.launch();
    page = await (await browser.newContext({ viewport: { width: 600, height: 800 } })).newPage();
  }, 60_000);
  afterAll(async () => {
    await browser?.close();
  });

  /** Each headline span's font next to its headline's, with Outlook's sheet applied the way Outlook applies it. */
  async function headlineFonts(html: string, css: string): Promise<{ h1: string; span: string; text: string }[]> {
    const body = /<body[\s\S]*<\/body>/.exec(html)![0];
    await page.setContent(`<!doctype html><html><head><style>${css}</style></head>${body}</html>`, { waitUntil: "load" });
    return page.evaluate(() =>
      [...document.querySelectorAll("h1 span")].map((s) => ({ h1: getComputedStyle(s.closest("h1")!).fontFamily, span: getComputedStyle(s).fontFamily, text: s.textContent ?? "" })),
    );
  }

  it("every headline span in every email and language", async () => {
    let spans = 0;
    for (const lang of LOCALES) {
      for (const kind of SAMPLE_KINDS) {
        const html = sampleEmailFor(kind, lang).html;
        for (const f of await headlineFonts(html, msoCss(html))) {
          spans++;
          expect(f.span, `${lang} ${kind} "${f.text}"`).toBe(f.h1);
        }
      }
    }
    // "e-mail" in the French, German, Turkish and Polish code emails; dates in Japanese headlines.
    expect(spans).toBeGreaterThanOrEqual(7);
  }, 120_000);

  it("without the headline rule the span falls back to Arial (the check sees it)", async () => {
    for (const [kind, lang] of [["code", "fr"], ["plan-cancelled", "ja"]] as const) {
      const html = sampleEmailFor(kind, lang).html;
      const css = msoCss(html).replace(/h1 span\{[^}]*\}/, "");
      expect(css).not.toBe(msoCss(html));
      const [f] = await headlineFonts(html, css);
      expect(f.span, `${lang} ${kind}`).toMatch(/^Arial/);
      expect(f.span).not.toBe(f.h1);
    }
  }, 60_000);
});

it.runIf(!chromium)("the pixel check needs Playwright (skipped here)", () => {
  console.warn("email-fold.test.ts: Playwright not found; the 520 px first-screen check did not run.");
});
