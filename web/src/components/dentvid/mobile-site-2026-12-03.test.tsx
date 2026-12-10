import { afterEach, describe, expect, it, vi } from "vitest";

// next/font only works inside Next's compiler: any font is a class name here.
vi.mock("next/font/google", () => {
  const font = () => ({ className: "font", variable: "font", style: {} });
  return { IBM_Plex_Sans_Arabic: font, Noto_Sans_JP: font, Instrument_Serif: font, Plus_Jakarta_Sans: font };
});
const nav = vi.hoisted(() => ({ path: "/dentvideo" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.path,
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

// The funnel events (trackDv) are counted here, never sent.
const trackDv = vi.hoisted(() => vi.fn());
vi.mock("@/lib/dentvid/events-client", () => ({ trackDv, deviceKind: () => "mobile" }));

import * as React from "react";
import { createElement } from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { LANDING, LANDING_PATH, LOCALES, type Locale } from "@/content/dentvideo";
import { HEADER_TEXT } from "@/content/dentvideo-header-cta";
import { ENTITY, SAME_AS } from "@/content/guides/entity";
import { chromeText } from "@/lib/dentvid/chrome-text";
import { typeset, typesetAll } from "@/lib/dentvid/typeset";
import { DV_CLIENT_EVENTS, parseClientEvent } from "@/lib/dentvid/events";
import { landingSamples } from "@/content/dentvideo-samples";
import { DentVideoLanding } from "./landing";
import { DvFooter } from "./chrome";
import { CONSENT_LAYOUTS, consentBarClass, nextConsentLayout } from "./consent-layout";
import { AD_CONSENT_COPY } from "./ad-consent-prompt";
import { META_CONSENT_COPY } from "./meta-consent-prompt";
import { revealBy, revealPreview } from "./teaser";
import { SamplesLink } from "./track";

// Under vitest the components compile with the classic JSX runtime (tsconfig keeps "preserve" for Next).
(globalThis as { React?: typeof React }).React = React;
const DIR = path.resolve(__dirname);
const read = (rel: string) => readFileSync(path.resolve(DIR, rel), "utf8");
const NBSP = " ";

/** Every string inside a content object. */
function strings(v: unknown, out: string[] = []): string[] {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => strings(x, out));
  return out;
}

/** Every <a …>…</a> in the markup, with its attributes and text. */
function anchors(html: string): { attrs: string; text: string }[] {
  return [...html.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({ attrs: m[1], text: m[2].replace(/<[^>]+>/g, "") }));
}

const footer = (l: Locale) => {
  nav.path = LANDING_PATH[l];
  return renderToStaticMarkup(createElement(DvFooter, { guideLocales: {}, text: chromeText(), instagram: SAME_AS.find((u) => u.includes("instagram.com")) }));
};

/**
 * The 2026-12-03 phone pass of the public site (landing in 8 languages, pricing, about, guides, 404;
 * 320–430 px, Instagram's in-app browser, iPad mini): each defect pinned where a test can see it.
 * The browser-only ones (the consent bar over the hero button, prefetch traffic) are in
 * web/scripts/dentvideo-mobile-check.mjs.
 */
describe("mobile site pass 2026-12-03", () => {
  it.each(LOCALES)("%s: every text field on the landing is 16px, so iOS Safari does not zoom the page in on focus", (l) => {
    const page = renderToStaticMarkup(createElement(DentVideoLanding, { locale: l }));
    const fields = [...page.matchAll(/<input ([^>]*)>/g)].map((m) => m[1]).filter((a) => !/type="(file|color|hidden)"/.test(a));
    expect(fields.length).toBeGreaterThan(0);
    // The teaser's clinic name sat in its label's text-sm: 14px.
    for (const f of fields) expect(f, f).toMatch(/class="[^"]*\btext-base\b/);
    // Only for touch: with a mouse the field keeps its label's 14px semibold (desktop unchanged).
    for (const f of fields) expect(f, f).not.toMatch(/class="[^"]*(?<!:)\btext-sm\b/);
  });

  it("the footer links DentVideo's Instagram (the structured data's sameAs) in every language: new tab, noopener, a 44px tap, a name", () => {
    const ig = SAME_AS.find((u) => u.includes("instagram.com"));
    expect(ig).toBe("https://www.instagram.com/dentvideo/");
    const names = new Set<string>();
    for (const l of LOCALES) {
      const a = anchors(footer(l)).filter((x) => x.attrs.includes("data-footer-instagram"));
      expect(a, l).toHaveLength(1);
      const attrs = a[0].attrs;
      expect(attrs).toContain(`href="${ig}"`);
      expect(attrs).toContain('target="_blank"');
      expect(attrs).toMatch(/rel="[^"]*\bnoopener\b/);
      expect(attrs).toContain(`aria-label="${HEADER_TEXT[l].instagram.replace(/'/g, "&#x27;")}"`);
      expect(attrs).toMatch(/\bh-11\b/);
      expect(attrs).toMatch(/\bw-11\b/);
      // An icon, not words: nothing visible to translate.
      expect(a[0].text.trim()).toBe("");
      // Arabic writes the name as the Meta consent prompt does (إنستغرام).
      expect(HEADER_TEXT[l].instagram).toMatch(/Instagram|إنستغرام/);
      expect(HEADER_TEXT[l].instagram).toContain("DentVideo");
      names.add(HEADER_TEXT[l].instagram);
    }
    expect(names.size).toBe(LOCALES.length);
    // One social profile and no other: those profiles do not exist yet (content/guides/entity.ts).
    for (const l of LOCALES) expect(footer(l)).not.toMatch(/facebook\.com|tiktok\.com|linkedin\.com|youtube\.com|x\.com\/|twitter\.com/);
  });

  it("the footer takes the Instagram address from SAME_AS, not a copy of it", () => {
    expect(read("chrome.tsx")).not.toContain("instagram.com");
    expect(read("../../app/dentvideo/layout.tsx")).toMatch(/SAME_AS\.find\(/);
    expect(read("../../app/dentvideo/layout.tsx")).toContain("instagram={INSTAGRAM}");
  });

  it("Polish: no one-letter word ends a line (bound to the next word), anywhere in the landing copy or the hero definition", () => {
    // "Państwa gabinetu, w / każdy poniedziałek." was the hero headline at 360 px.
    expect(LANDING.pl.hero.h1).toContain(`co${NBSP}poniedziałek`);
    for (const s of strings(LANDING.pl)) expect(s, s).not.toMatch(/(^|[\s(„"«])[aiouwzAIOUWZ] /);
    const page = renderToStaticMarkup(createElement(DentVideoLanding, { locale: "pl" }));
    const at = page.indexOf("data-definition");
    const def = page.slice(at, page.indexOf("</p>", at));
    expect(def.length).toBeGreaterThan(100);
    expect(def).not.toMatch(/[\s>][aiouwz] /);
    expect(ENTITY.pl.definition.replace(/ /g, NBSP)).toBe(typeset("pl", ENTITY.pl.definition).replace(/ /g, NBSP));
  });

  it("French: ? ! : ; never start a line (a no-break space before them), anywhere in the landing copy", () => {
    // "Dois-je filmer quelque chose / ?" in the FAQ at 320 and 375 px.
    for (const s of strings(LANDING.fr)) expect(s, s).not.toMatch(/ [?!:;»]|« /);
    expect(LANDING.fr.faq.some((f) => f.q.endsWith(`${NBSP}?`))).toBe(true);
  });

  it("a size never splits across lines in any language (\"1080 ×\" / \"1920\" in Japanese at 360 px)", () => {
    for (const l of LOCALES) for (const s of strings(LANDING[l])) expect(s, `${l}: ${s}`).not.toMatch(/\d [×x] \d/);
  });

  it("typeset: only spaces change, it is idempotent, and other languages keep their spaces", () => {
    const pl = "Gotowe, z lektorem i napisami, z logo i w kolorach gabinetu.";
    expect(typeset("pl", pl)).toBe(`Gotowe, z${NBSP}lektorem i${NBSP}napisami, z${NBSP}logo i${NBSP}w${NBSP}kolorach gabinetu.`);
    expect(typeset("pl", typeset("pl", pl))).toBe(typeset("pl", pl));
    expect(typeset("pl", pl).replace(/ /g, " ")).toBe(pl);
    expect(typeset("fr", "Dois-je filmer quelque chose ? Oui : « non »")).toBe(`Dois-je filmer quelque chose${NBSP}? Oui${NBSP}: «${NBSP}non${NBSP}»`);
    // English and German one-letter words ("a", "I") and colons are left alone.
    expect(typeset("en", "Is it a fit? Yes: I approve.")).toBe("Is it a fit? Yes: I approve.");
    expect(typeset("de", "MP4 in 1080 × 1920")).toBe(`MP4 in 1080${NBSP}×${NBSP}1920`);
    // Deep: arrays and objects, nothing else touched.
    const fn = () => 1;
    const out = typesetAll("pl", { a: ["i w domu"], b: { c: "z nami" }, n: 3, fn });
    expect(out).toEqual({ a: [`i${NBSP}w${NBSP}domu`], b: { c: `z${NBSP}nami` }, n: 3, fn });
  });

  it("phones: the hero runs a tighter rhythm above its button, so Meta's consent bar does not cover it in Instagram's browser", () => {
    const src = read("landing.tsx");
    const hero = src.slice(src.indexOf("function Hero("), src.indexOf("function Samples("));
    // Was pt-8 / mt-4 / mt-5 + 17px lead / mt-8 on phones; sm and up unchanged. Since the redesign of 2026-12-10 there is
    // no eyebrow above the H1 (its 1.5rem and more go to a little more air at the top) and the action is the name field.
    expect(hero).toMatch(/px-4 pb-14 pt-6 [^"]*sm:pt-14/);
    expect(hero).toMatch(/className="dv-display dv-h1 text-balance text-dv-ink"/);
    expect(hero).not.toContain("<Eyebrow");
    expect(hero).toMatch(/className="dv-hero-lead mt-4 max-w-\[36rem\] text-base [^"]*sm:mt-5 sm:text-lg"/);
    expect(hero).toMatch(/<HeroNameForm [^>]*className="mt-6 max-w-\[34rem\] sm:mt-8"/);
  });

  it("phones: the pricing heading reads from one edge; centred from sm up (its long lead moved to the About page, 2026-12-10)", () => {
    const src = read("landing.tsx");
    expect(src).toContain('<H2 id="pricing-heading" className="mx-auto max-w-3xl sm:text-center">');
  });

  it("short headings, FAQ questions and buttons wrap evenly instead of leaving one word on a line", () => {
    const src = read("landing.tsx");
    const faq = src.slice(src.indexOf("function Faq("), src.indexOf("function Final("));
    expect(faq).toMatch(/<summary className="[^"]*\btext-balance\b/);
    // Value and Fit moved to the About page with the home redesign (2026-12-10): landing-details.tsx.
    const details = read("landing-details.tsx");
    const value = details.slice(details.indexOf("function Value("), details.indexOf("function Control("));
    expect(value).toMatch(/<h3 className="[^"]*\btext-balance\b/);
    const how = src.slice(src.indexOf("function How("), src.indexOf("function Pricing("));
    expect(how).toMatch(/<h3 className="[^"]*\btext-balance\b/);
    // "Who it is for / not for": the long Polish and French headings left "szukają" / "cherchez" alone (360-412 px).
    const fit = details.slice(details.indexOf("function Fit("), details.indexOf("function TwoPrices("));
    expect(fit.match(/<h3 className="text-balance /g)).toHaveLength(2);
    const pricing = src.slice(src.indexOf("function Pricing("), src.indexOf("function GroupRow("));
    expect(pricing).toMatch(/dv-btn w-full text-balance/);
    expect(read("teaser.tsx")).toMatch(/dv-btn dv-btn-primary w-full text-balance/);
  });

  it("FAQ questions on the about, examples, guide, solution and checker pages wrap evenly too (\"TikTok?\", \"Rechtsberatung?\" alone on a line)", () => {
    for (const file of ["about.tsx", "examples-page.tsx", "solution-page.tsx", "checker-page.tsx", "../../app/dentvideo/guides/[slug]/page.tsx"]) {
      const summaries = read(file).match(/<summary className="[^"]*"/g) ?? [];
      expect(summaries.length, file).toBeGreaterThan(0);
      for (const c of summaries) expect(c, file).toMatch(/\btext-balance\b/);
    }
  });

  it("links to other pages do not prefetch on sight: the landing, the footer and the phone menu (31 pages, 683 KB on one scroll before)", () => {
    // Every next/link on the landing and in the detail it moved to the About page (2026-12-10). TrackedLink and
    // TryLink, the sign-up path, are their own components.
    const links = ["landing.tsx", "landing-details.tsx"].flatMap((f) => [...read(f).matchAll(/<Link\b[^>]*>/g)].map((m) => m[0]));
    expect(links.length).toBeGreaterThanOrEqual(7);
    for (const l of links) expect(l, l).toContain("prefetch={false}");
    const chrome = read("chrome.tsx");
    const footer = chrome.slice(chrome.indexOf("export function DvFooter("), chrome.indexOf("export function RememberLocale("));
    const menu = chrome.slice(chrome.indexOf("function MobileMenu("), chrome.indexOf("export type CommercialNav"));
    for (const part of [footer, menu]) {
      const ls = [...part.matchAll(/<Link\b[\s\S]*?>/g)].map((m) => m[0]);
      expect(ls.length).toBeGreaterThan(0);
      for (const l of ls) expect(l, l).toContain("prefetch={false}");
    }
  });

  it("the samples row's posters load near the row, not with the first screen", () => {
    const src = read("sample-video.tsx");
    expect(src).toContain("poster={near ? poster : undefined}");
    expect(src).toMatch(/IntersectionObserver/);
    expect(src).toContain('closest("section")');
  });

  it("the Google Ads consent buttons are a full 44px tap, as the Meta prompt's (one shared class)", () => {
    expect(read("consent-layout.ts")).toMatch(/export const CONSENT_BUTTON =\s*"inline-flex min-h-11 /);
    expect(read("ad-consent-prompt.tsx")).toMatch(/const btn = CONSENT_BUTTON;/);
    expect(read("meta-consent-prompt.tsx")).toMatch(/const btn = CONSENT_BUTTON;/);
  });
});

/**
 * Follow-up from the funnel review (2026-12-03), for visitors from a Meta ad on a phone: Meta's consent bar
 * covered the hero's button in Instagram's browser (37 of 51 px at 393 × 672, all of it at 375 × 560); after
 * a name was typed the preview stayed below the screen (its top at 668 of 672); and the consent answers,
 * the preview's failures and the sample videos were counted nowhere. The browser check is
 * web/scripts/dentvideo-mobile-check.mjs (both screen sizes, every language, the events sent).
 */
describe("Meta ad visitors on a phone: consent bar, preview, funnel events", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    trackDv.mockReset();
  });
  const box = (top: number, bottom: number) => ({ top, bottom });

  it("a consent prompt settles on the first layout that leaves the main button clear: full at the foot, the full notice at the top, then compact at the top", () => {
    expect(CONSENT_LAYOUTS).toEqual(["full", "top", "compact"]);
    // Before the fix, Instagram on an iPhone 15 (393 × 672): the hero button 507–558 under a 151 px bar.
    // The full notice moves to the top (0–151) rather than losing its cookie and hashed-email lines.
    expect(nextConsentLayout("full", box(507, 558), box(521, 672), 672)).toBe("top");
    expect(nextConsentLayout("top", box(507, 558), box(0, 151), 672)).toBeNull();
    // 375 × 560 (an iPhone SE in Instagram): the full notice at the top (0–151) clears the button too.
    expect(nextConsentLayout("full", box(489, 540), box(374, 560), 560)).toBe("top");
    expect(nextConsentLayout("top", box(489, 540), box(0, 151), 560)).toBeNull();
    // Only where even the top notice reaches the button does it shrink to the compact bar; that is the last resort.
    expect(nextConsentLayout("top", box(100, 151), box(0, 160), 400)).toBe("compact");
    expect(nextConsentLayout("compact", box(100, 151), box(0, 115), 400)).toBeNull();
    // Nothing to clear: no main button on screen, or it sits above the bar.
    expect(nextConsentLayout("full", null, box(521, 672), 672)).toBeNull();
    expect(nextConsentLayout("full", box(-300, -249), box(521, 672), 672)).toBeNull();
    expect(nextConsentLayout("full", box(700, 751), box(521, 672), 672)).toBeNull();
    expect(nextConsentLayout("full", box(400, 451), box(521, 672), 672)).toBeNull();
    expect(nextConsentLayout("full", box(470, 521), box(521, 672), 672)).toBeNull();
    expect(nextConsentLayout("compact", box(60, 111), box(0, 115), 560)).toBeNull();
  });

  it("Meta's bar keeps the same notice in every layout: the short line stays for screen readers, the full text behind Details, equal buttons", () => {
    const src = read("meta-consent-prompt.tsx");
    expect(src).toMatch(/aria-describedby="dv-meta-consent-short"/);
    expect(src).toMatch(/id="dv-meta-consent-short" className=\{layout === "compact" \? "sr-only" : undefined\}/);
    expect(src).toMatch(/\{open && \(\s*<p id="dv-meta-consent-details"[^>]*>\s*\{c\.text\}/);
    // One class string for both answers, whatever the layout.
    expect(src.match(/className=\{btn\}/g)).toHaveLength(2);
    expect(src).toMatch(/className=\{consentBarClass\(layout\)\}/);
    expect(src).toMatch(/data-meta-consent=\{layout\}/);
    expect(src).toMatch(/const \{ layout, settled \} = useConsentLayout\(ref\);/);
    // Settled before the first paint (no prompt seen jumping), one step per pass.
    const hook = read("consent-layout.ts");
    expect(hook).toMatch(/useLayoutEffect\(\(\) => \{\s*if \(settled \|\| !ref\.current\) return;\s*const next = nextConsentLayout\(layout, buttonOnScreen\(\), ref\.current\.getBoundingClientRect\(\), window\.innerHeight\);/);
  });

  it("the Google Ads card follows the same rule (it covered the hero button in every language in Safari on an iPhone, 393 × 659)", () => {
    const src = read("ad-consent-prompt.tsx");
    expect(src).toMatch(/const \{ layout \} = useConsentLayout\(ref\);/);
    expect(src).toMatch(/data-ad-consent=\{layout\}/);
    expect(src).toMatch(/aria-describedby="dv-ad-consent-text"/);
    // The text: shown in full, else one tap away behind Details, and read out by screen readers either way.
    expect(src).toMatch(/id="dv-ad-consent-text" className=\{layout !== "compact" \|\| open \? undefined : "sr-only"\}/);
    expect(src).toMatch(/\{layout === "compact" && \(\s*<>\s*<span className="whitespace-nowrap">\s*<button type="button" aria-expanded=\{open\} aria-controls="dv-ad-consent-text"/);
    // The same bar as Meta's (the floating card was ~40 px taller), the same buttons.
    expect(src).toMatch(/className=\{consentBarClass\(layout\)\}/);
    expect(src.match(/className=\{btn\}/g)).toHaveLength(2);
    for (const l of LOCALES) {
      const c = AD_CONSENT_COPY[l];
      expect(c.details.trim(), l).not.toBe("");
      expect(c.details, l).not.toBe(c.privacy);
      // The same word as Meta's bar in that language.
      expect(c.details, l).toBe(META_CONSENT_COPY[l].details);
    }
  });

  it("the separator dot stays with Details: no line starts with \"·\" (Arabic, 375 px, both bars)", () => {
    // A button is an atomic inline: the line may break right after it, even before a no-break space.
    // Only a nowrap wrapper keeps "Details ·" together; the break falls after the dot.
    for (const file of ["meta-consent-prompt.tsx", "ad-consent-prompt.tsx"]) {
      const src = read(file);
      expect(src, file).toMatch(/<span className="whitespace-nowrap">\s*<button type="button"[^\n]*data-(meta|ad)-consent-details>\s*\{c\.details\}\s*<\/button>\s*<span aria-hidden="true">&nbsp;·<\/span>\s*<\/span>\{" "\}/);
      expect(src, file).not.toMatch(/<span aria-hidden="true"> · <\/span>/);
    }
  });

  it("Details and Privacy are 44px taps (dv-hit) and their tap area stops short of Accept / Decline", () => {
    for (const file of ["meta-consent-prompt.tsx", "ad-consent-prompt.tsx"]) {
      const src = read(file);
      expect(src, file).toMatch(/const link = "dv-hit text-dv-teal underline underline-offset-2";/);
      // A 44px area around a ~18px line reaches 13px down: the buttons start 14px (mt-3.5) below.
      expect(src, file).toMatch(/<div className="mt-3\.5 flex gap-2">/);
    }
  });

  it("the bar's frame: flush with the screen's foot, or its top (padded for the notch); a card in a corner from sm up", () => {
    const bottom = consentBarClass("full");
    expect(bottom.startsWith("fixed inset-x-0 bottom-0 ")).toBe(true);
    expect(consentBarClass("compact")).toBe(consentBarClass("top"));
    expect(bottom).toContain("pb-[max(0.75rem,env(safe-area-inset-bottom))]");
    const top = consentBarClass("top");
    expect(top.startsWith("fixed inset-x-0 top-0 ")).toBe(true);
    expect(top).toContain("pt-[max(0.75rem,env(safe-area-inset-top))]");
    expect(top).not.toContain("bottom-0");
    // At the top the lower edge fades out (no hard edge through the first line under it), on phones only.
    expect(top).toMatch(/after:absolute after:inset-x-0 after:top-full after:h-4 after:bg-gradient-to-b after:from-white after:to-white\/0 .*sm:after:hidden/);
    for (const c of [bottom, top]) expect(c).toMatch(/ sm:inset-x-auto sm:end-4 sm:max-w-md sm:rounded-2xl /);
  });

  it("the bar counts itself, ours not Meta's: shown (with its layout, once settled) and the answer", () => {
    const src = read("meta-consent-prompt.tsx");
    expect(src).toMatch(/trackDv\("meta_consent_shown", \{ locale, props: \{ layout \}, once: "meta-consent-shown" \}\)/);
    expect(src).toMatch(/trackDv\("meta_consent_answered", \{ locale, props: \{ answer: yes \? "accepted" : "declined", layout \}, once: "meta-consent-answered" \}\)/);
    // The answer is stored and counted before the pixel may load (onAnswer), and nothing from Meta is involved.
    const answer = src.slice(src.indexOf("const answer = (yes: boolean)"));
    expect(answer.indexOf("writeMetaConsent")).toBeLessThan(answer.indexOf("onAnswer(yes)"));
    expect(answer.indexOf("meta_consent_answered")).toBeLessThan(answer.indexOf("onAnswer(yes)"));
  });

  it("the new events are browser events with allow-listed props only", () => {
    const ev = (name: string, props: Record<string, unknown>) => parseClientEvent(JSON.stringify({ name, locale: "en", props }))?.props;
    for (const n of ["meta_consent_shown", "meta_consent_answered", "preview_failed", "sample_played", "samples_clicked"] as const) expect(DV_CLIENT_EVENTS, n).toContain(n);
    expect(ev("meta_consent_shown", { layout: "top" })).toEqual({ layout: "top" });
    expect(ev("meta_consent_shown", { layout: "compact" })).toEqual({ layout: "compact" });
    expect(ev("meta_consent_shown", { layout: "sideways" })).toEqual({});
    expect(ev("meta_consent_answered", { answer: "accepted", layout: "compact" })).toEqual({ answer: "accepted", layout: "compact" });
    expect(ev("meta_consent_answered", { answer: "declined", layout: "full" })).toEqual({ answer: "declined", layout: "full" });
    expect(ev("meta_consent_answered", { answer: "maybe", email: "a@b.co" })).toEqual({});
    expect(ev("preview_failed", { where: "landing", stage: "logo" })).toEqual({ where: "landing", stage: "logo" });
    expect(ev("preview_failed", { where: "wizard", stage: "render" })).toEqual({ where: "wizard", stage: "render" });
    expect(ev("preview_failed", { where: "landing", stage: "TypeError: x", message: "stack" })).toEqual({ where: "landing" });
    expect(ev("sample_played", { where: "landing", video: "proper-brushing-technique" })).toEqual({ where: "landing", video: "proper-brushing-technique" });
    expect(ev("sample_played", { where: "landing", video: "dr.jones@clinic.com" })).toEqual({ where: "landing" });
    expect(ev("samples_clicked", { where: "hero" })).toEqual({ where: "hero" });
    // The header's and the last section's "see it with your logo" were counted without their place before.
    expect(ev("try_clicked", { where: "header" })).toEqual({ where: "header" });
    expect(ev("try_clicked", { where: "final" })).toEqual({ where: "final" });
  });

  it.each(LOCALES)("%s: every landing sample's slug survives the event's slug rule", (l) => {
    for (const { slug } of landingSamples(l)) {
      expect(parseClientEvent(JSON.stringify({ name: "sample_played", props: { where: "landing", video: slug } }))?.props.video, slug).toBe(slug);
    }
  });

  it("a sample counts its first play (once per video and tab); the hero's sample link counts its tap", () => {
    expect(read("sample-video.tsx")).toMatch(/onPlay=\{\(\) => \{[\s\S]*?trackDv\("sample_played", \{ locale, props: \{ where: "landing", video: slug \}, once: `sample:\$\{locale\}:\$\{slug\}` \}\)/);
    expect(read("landing.tsx")).toMatch(/<SampleVideo [^>]*locale=\{locale\} slug=\{slug\} \/>/);
    const landing = read("landing.tsx");
    const hero = landing.slice(landing.indexOf("function Hero("), landing.indexOf("function Samples("));
    // Since the home redesign (2026-12-10) the hero has one action (the clinic's name) and no samples link: the samples
    // are the very next section. The link component stays counted wherever it is used.
    expect(hero).not.toContain("<SamplesLink");
    expect(hero).not.toContain('<a href="#samples"');
    // A plain anchor (works before the page's JavaScript runs); the tap is counted, the jump is the browser's.
    const link = SamplesLink({ locale: "de", className: "x", children: "Beispiele" }) as React.ReactElement<{ href: string; onClick: () => void }>;
    expect(link.type).toBe("a");
    expect(link.props.href).toBe("#samples");
    link.props.onClick();
    expect(trackDv).toHaveBeenCalledWith("samples_clicked", { locale: "de", props: { where: "hero" } });
  });

  it("a preview that cannot be shown is counted: plan or fonts not loaded, the player's error, an unreadable logo", () => {
    const player = read("live-preview-player.tsx");
    expect(player).toMatch(/if \(failed && track\) trackDv\("preview_failed", \{ locale: profile\.language, props: \{ where: track, stage: "load" \}/);
    expect(player).toMatch(/errorFallback=\{\(\) => \([\s\S]{0,200}<RenderFailed track=\{track\} locale=\{profile\.language\} \/>/);
    expect(player).toMatch(/function RenderFailed[\s\S]*?stage: "render"/);
    const teaser = read("teaser.tsx");
    expect(teaser).toMatch(/props: \{ where: "landing", stage: "logo" \}/);
    expect(teaser).toMatch(/if \(r\.problem === "unreadable"\) failed\(\);/);
    // The reader's chunk failing (a dropped connection) used to leave "Reading…" on screen for good.
    expect(teaser).toMatch(/\} catch \{\s*failed\(\);\s*if \(latest\.current === file\) \{\s*latest\.current = logo;\s*setSt\(\{\}\);/);
    expect(read("logo-status.tsx")).toMatch(/problem: r\.problem, notes: \[\]/);
  });

  it("after a name is typed, the preview's top is brought up, the field kept in view; nothing moves when it is already seen", () => {
    // 393 × 672 after the hero button: the name field's label at 280, the preview at 586, a 151 px consent bar.
    expect(revealBy(box(586, 1062), box(280, 352), 64, 521)).toBe(208);
    // Without a field to keep (the colour row), all of the phone's top 220 px.
    expect(revealBy(box(586, 1062), null, 64, 521)).toBe(586 + 220 + 12 - 521);
    // Already on screen, above the screen, or the field already at the header: stay.
    expect(revealBy(box(200, 676), box(100, 172), 64, 672)).toBe(0);
    expect(revealBy(box(-900, -424), box(-200, -128), 64, 672)).toBe(0);
    expect(revealBy(box(700, 1176), box(60, 132), 64, 672)).toBe(0);
  });

  describe("revealPreview, in the page", () => {
    const el = (r: { top: number; bottom: number }, position = "static") => ({ getBoundingClientRect: () => ({ ...r, height: r.bottom - r.top }), position }) as unknown as HTMLElement;
    function page({ phone = true, reduce = false, bars = [] as HTMLElement[] } = {}) {
      const scrollBy = vi.fn();
      vi.stubGlobal("window", {
        innerHeight: 672,
        visualViewport: { offsetTop: 0 },
        matchMedia: (q: string) => ({ matches: q.includes("max-width") ? phone : reduce }),
        scrollBy,
      });
      vi.stubGlobal("document", { querySelectorAll: () => bars });
      vi.stubGlobal("getComputedStyle", (e: { position: string }) => ({ position: e.position }));
      return scrollBy;
    }

    it("phones: under the sticky header and above Meta's bar, smoothly, or at once under reduced motion", () => {
      const header = el(box(0, 64), "sticky");
      const bar = el(box(521, 672), "fixed");
      let scrollBy = page({ bars: [header, bar] });
      revealPreview(el(box(586, 1062)), el(box(280, 352)));
      expect(scrollBy).toHaveBeenCalledWith({ top: 208, behavior: "smooth" });
      scrollBy = page({ reduce: true, bars: [header, bar] });
      revealPreview(el(box(586, 1062)), el(box(280, 352)));
      expect(scrollBy).toHaveBeenCalledWith({ top: 208, behavior: "auto" });
      // The bar at the top (the shortest screens): the field stays below it, not below the header.
      scrollBy = page({ bars: [header, el(box(0, 115), "fixed")] });
      revealPreview(el(box(586, 1062)), el(box(250, 322)));
      expect(scrollBy).toHaveBeenCalledWith({ top: 250 - 115 - 8, behavior: "smooth" });
    });

    it("tablets and desktops (the preview beside or above the fields), and a preview in view: the page does not move", () => {
      let scrollBy = page({ phone: false, bars: [el(box(0, 64), "sticky")] });
      revealPreview(el(box(586, 1062)), el(box(280, 352)));
      expect(scrollBy).not.toHaveBeenCalled();
      scrollBy = page({ bars: [el(box(0, 64), "sticky")] });
      revealPreview(el(box(150, 626)), el(box(80, 152)));
      expect(scrollBy).not.toHaveBeenCalled();
      revealPreview(null, null);
      expect(scrollBy).not.toHaveBeenCalled();
    });
  });

  it("the teaser reveals the preview once after the first keystroke and once after a logo is drawn", () => {
    const src = read("teaser.tsx");
    expect(src).toMatch(/if \(revealed\.current\.name\) return;\s*revealed\.current\.name = true;[\s\S]{0,160}revealPreview\(previewBox\.current, field\)/);
    expect(src).toMatch(/if \(!st\.prepared \|\| revealed\.current\.logo\) return;\s*revealed\.current\.logo = true;\s*revealPreview\(previewBox\.current, logoField\.current\);/);
    // The player still loads only near the screen, after the page is idle and the visitor has moved.
    expect(src).toMatch(/const showPreview = useNearViewport\(previewBox\);/);
  });
});
