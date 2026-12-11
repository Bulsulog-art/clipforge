import { describe, expect, it, vi } from "vitest";

vi.mock("next/font/google", () => {
  const font = () => ({ className: "font", variable: "font", style: {} });
  return { IBM_Plex_Sans_Arabic: font, Noto_Sans_JP: font, Instrument_Serif: font, Plus_Jakarta_Sans: font };
});
vi.mock("next/navigation", () => ({
  usePathname: () => "/dentvideo",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/dentvid/events-client", () => ({ trackDv: () => {}, deviceKind: () => "mobile" }));

import * as React from "react";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { LANDING, LOCALES, type Locale } from "@/content/dentvideo";
import { VERIFY_COPY } from "@/content/dentvideo-auth";
import { landingSamples, sampleSrc } from "@/content/dentvideo-samples";
import { AD_HERO_SAMPLES, adContentOfVisit, adHeroSlug } from "@/lib/dentvid/hero-ad-sample";
import { DV_EVENT_PROPS, sanitizeProps } from "@/lib/dentvid/events";
import { heroSeek } from "@/lib/dentvid/hero-loop";
import { DentVideoLanding } from "./landing";
import { Onboarding } from "./onboarding";
import { nameStartsPreview } from "./teaser";

(globalThis as { React?: typeof React }).React = React;
const DIR = path.resolve(__dirname);
const read = (rel: string) => readFileSync(path.resolve(DIR, rel), "utf8");
const decode = (h: string) => h.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const html = (el: React.ReactElement) => decode(renderToStaticMarkup(el));

/**
 * Funnel QA 2026-12-09: a dentist from a Meta ad, on a phone first. Three changes a test can see:
 * the phone leads with the clinic's name (the logo is optional), the hero video follows the ad that
 * was clicked, and the email code is asked for right after sign-up (it can wait until the plan step).
 */

describe("phones lead with the clinic's name; the logo is optional", () => {
  const landing = Object.fromEntries(LOCALES.map((l) => [l, html(<DentVideoLanding locale={l} />)])) as Record<Locale, string>;

  it.each(LOCALES)("%s: the preview's heading, text and logo label have a phone version beside the wide one", (l) => {
    const c = LANDING[l];
    const h = landing[l];
    for (const [phone, wide] of [
      [c.teaser.headingPhone, c.teaser.heading],
      [c.teaser.textPhone, c.teaser.text],
      [c.teaser.logoPhone, c.teaser.logo],
      // The closing section's text (final.text / final.textPhone) left the home page in the redesign of 2026-12-10:
      // heading, the one button and the price line only.
    ]) {
      expect(phone.trim().length, phone).toBeGreaterThan(3);
      expect(phone).not.toBe(wide);
      // Exactly one of the two is shown at any width: the phone one below md, the other from md.
      expect(h, phone).toMatch(new RegExp(`<(span|p) class="[^"]*\\bmd:hidden\\b[^"]*"[^>]*>${escape(phone)}</`));
      expect(h, wide).toMatch(new RegExp(`<(span|p) class="[^"]*\\bmax-md:hidden\\b[^"]*"[^>]*>${escape(wide)}</`));
    }
    // 2026-12-10: one label for the step into the preview on every width (hero, closing section, header): the name-led one.
    expect(c.final.cta).toBe(c.hero.cta);
    expect(h).toContain(`${c.hero.cta}<svg`);
  });

  it("the phone's words name the clinic's name, not the logo, as the way in (and never call the logo required)", () => {
    const nameWord: Record<Locale, RegExp> = { en: /name/i, de: /name/i, es: /nombre/i, tr: /ad/i, fr: /nom/i, ja: /医院名/, ar: /اسم/, pl: /nazw/i };
    const logoWord = /logo|ロゴ|شعار/i;
    for (const l of LOCALES) {
      const c = LANDING[l];
      expect(c.hero.cta, l).toMatch(nameWord[l]);
      expect(c.hero.cta, l).not.toMatch(logoWord);
      expect(c.teaser.headingPhone, l).toMatch(nameWord[l]);
      expect(c.teaser.headingPhone, l).not.toMatch(logoWord);
      // The logo is still offered, as optional.
      expect(c.teaser.textPhone, l).toMatch(logoWord);
      expect(c.teaser.logoPhone, l).toMatch(/\(|（/);
    }
  });

  it("on a phone the name field comes before the logo field, and both before the preview and the button", () => {
    const src = read("teaser.tsx");
    expect(src).toContain("max-md:[grid-template-areas:'head'_'form'_'phone'_'lead'_'cta']");
    const name = src.indexOf("placeholder={copy.namePlaceholder}");
    const logo = src.indexOf('type="file"');
    expect(name).toBeGreaterThan(0);
    expect(logo).toBeGreaterThan(name);
  });

  it("a typed name starts the preview for Meta too: Lead goes when the name has three letters, as it does for a logo", () => {
    expect(nameStartsPreview("")).toBe(false);
    expect(nameStartsPreview("Dr")).toBe(false);
    expect(nameStartsPreview(" D. r ")).toBe(false);
    expect(nameStartsPreview("Dr.A")).toBe(true);
    expect(nameStartsPreview("Riverside Family Dental")).toBe(true);
    expect(nameStartsPreview("歯科医")).toBe(true);
    expect(nameStartsPreview("عيادة")).toBe(true);
    const src = read("teaser.tsx");
    // In the name field's change handler, and still in showLogo.
    const onChange = src.slice(src.indexOf("<input value={name}"), src.indexOf("placeholder={copy.namePlaceholder}"));
    expect(onChange).toMatch(/if \(nameStartsPreview\(e\.target\.value\)\) metaPreviewEvent\("lead"\);/);
    const showLogo = src.slice(src.indexOf("async function showLogo"), src.indexOf("async function chooseLogo"));
    expect(showLogo).toContain('metaPreviewEvent("lead")');
    // Once per tab and only with consent: meta-client's own guard, unchanged.
    const client = readFileSync(path.resolve(DIR, "../../lib/dentvid/meta-client.ts"), "utf8");
    expect(client).toMatch(/sessionStorage\.getItem\("dv-meta-lead"\)\) return;/);
  });
});

describe("the hero video follows the ad", () => {
  it("each ad's utm_content finds its sample on the English landing; the docs' three tags are covered", () => {
    expect(adHeroSlug("en", "a-sample-whitening")).toBe("whitening-myths-debunked");
    expect(adHeroSlug("en", "b-time-brushing")).toBe("proper-brushing-technique");
    expect(adHeroSlug("en", "c-checked-aligners")).toBe("caring-for-clear-aligners");
    expect(adHeroSlug("en", "B-Time-Brushing ")).toBe("proper-brushing-technique");
    const launch = readFileSync(path.resolve(DIR, "../../../../docs/META_LAUNCH.md"), "utf8");
    const tags = [...new Set([...launch.matchAll(/utm_content=([a-z0-9-]+)/g)].map((m) => m[1]))];
    expect(tags.length).toBeGreaterThanOrEqual(3);
    for (const t of tags) expect(adHeroSlug("en", t), t).not.toBeNull();
  });

  it("no tag, an unknown tag, a hostile one or a language without ads: the page stays as served", () => {
    for (const t of [null, undefined, "", "x", "brushing-extra", "../../etc", "<script>", "constructor", "a-sample-__proto__", "toString"]) expect(adHeroSlug("en", t), String(t)).toBeNull();
    for (const l of LOCALES.filter((x) => x !== "en")) expect(adHeroSlug(l, "b-time-brushing"), l).toBeNull();
  });

  it("only a sample of that landing's own week, whose files exist, can be asked for; each has a loop that starts on its hook", () => {
    for (const [l, byTopic] of Object.entries(AD_HERO_SAMPLES) as [Locale, Record<string, string>][]) {
      const week = landingSamples(l);
      for (const slug of Object.values(byTopic)) {
        const v = week.find((s) => s.slug === slug);
        expect(v, `${l}/${slug}`).toBeDefined();
        for (const ext of ["mp4", "jpg"] as const) expect(existsSync(path.resolve(DIR, "../../../public" + sampleSrc(l, slug, ext))), `${slug}.${ext}`).toBe(true);
        expect(v!.hero, slug).toBeDefined();
        expect(heroSeek(0, v!.seconds, v!.hero!)).toBe(v!.hero!.start);
        for (const [from, to] of v!.hero!.skip) {
          expect(to).toBeGreaterThan(from);
          expect(to).toBeLessThan(v!.seconds);
        }
      }
    }
  });

  it("the tag is read from the address, else from what the tab came in with", () => {
    expect(adContentOfVisit("?utm_content=b-time-brushing&fbclid=x", null)).toBe("b-time-brushing");
    expect(adContentOfVisit("", JSON.stringify({ utm_source: "meta", utm_content: "c-checked-aligners" }))).toBe("c-checked-aligners");
    expect(adContentOfVisit("?utm_content=a-sample-whitening", JSON.stringify({ utm_content: "c-checked-aligners" }))).toBe("a-sample-whitening");
    expect(adContentOfVisit("", "not json")).toBeNull();
    expect(adContentOfVisit("", JSON.stringify({ utm_content: 7 }))).toBeNull();
    expect(adContentOfVisit("", null)).toBeNull();
  });

  it("the served page still shows the week's first sample (search engines and visitors without a tag), and the swap happens before paint", () => {
    const en = html(<DentVideoLanding locale="en" />);
    const first = landingSamples("en")[0];
    expect(en).toContain(`poster="${sampleSrc("en", first.slug, "jpg")}"`);
    const phone = read("phone.tsx");
    const ad = phone.slice(phone.indexOf("export function AdHeroVideo"), phone.indexOf("export function PreviewPlaceholder"));
    expect(ad).toContain("useLayoutEffect(");
    // Remounted for the new file, so its own play-on-load and loop start again.
    expect(ad).toContain("<HeroVideo key={pick.slug}");
    expect(read("landing.tsx")).toContain("<AdHeroVideo locale={locale} first={heroPick(locale, hero)}");
  });
});

describe("the email code is asked for right after sign-up, and can wait", () => {
  const plans = [{ tier: "starter" as const, interval: "month" as const, prices: { USD: 49, EUR: 49, TRY: 1490 } }];
  const draw = (l: Locale, step: "clinic" | "preview" | "plan", verified: boolean | null) =>
    html(<Onboarding locale={l} step={step} plans={plans as never} initial={{ language: l }} autoSendCode={false} {...(verified === null ? {} : { account: { email: "dr@clinic.example", verified } })} />);

  it.each(LOCALES)("%s: the clinic step of an unconfirmed account opens with the code card, worded as \"now or later\", with a way to put it off", (l) => {
    const v = VERIFY_COPY[l];
    const h = draw(l, "clinic", false);
    expect(h).toContain('data-early-verify="card"');
    expect(h).toContain('data-verify-card="signup"');
    expect(h).toContain("dr@clinic.example");
    expect(h).toContain(`data-verify-later="true"`);
    expect(h).toMatch(new RegExp(`data-verify-later="true"[^>]*>${escape(v.later)}<`));
    // The early wording, not the plan step's "enter it to choose your plan".
    const [before, after] = v.leadEarly.split("{email}");
    expect(before.length + after.length).toBeGreaterThan(20);
    expect(v.leadEarly).toContain("{email}");
    expect(v.leadEarly).not.toBe(v.lead);
    expect(v.doneEarly.length).toBeGreaterThan(3);
    // The card comes before the clinic form, so it is seen without scrolling.
    expect(h.indexOf('data-early-verify="card"')).toBeLessThan(h.indexOf('data-field="name"'));
  });

  it("a confirmed account, or a page without an account, never sees the early card; the preview step does not either", () => {
    expect(draw("en", "clinic", true)).not.toContain("data-early-verify");
    expect(draw("en", "clinic", null)).not.toContain("data-early-verify");
    expect(draw("en", "preview", false)).not.toContain("data-verify-card");
  });

  it("the gate stays: the plan step still asks an unconfirmed account for the code, without a \"later\"", () => {
    const h = draw("en", "plan", false);
    expect(h).toContain('data-verify-card="plan"');
    expect(h).not.toContain("data-verify-later");
    expect(h).toContain(VERIFY_COPY.en.codeLabel);
    expect(draw("en", "plan", true)).not.toContain("data-verify-card");
    // And the server refuses checkout for an unconfirmed address whatever the screen showed.
    const route = readFileSync(path.resolve(DIR, "../../app/api/dentvideo/checkout/route.ts"), "utf8");
    expect(route).toMatch(/if \(!isEmailVerified\(user\)\) \{\s*return NextResponse\.json\(\{ error: [^}]*code: "email_unverified"/);
  });

  it("\"Later\" is remembered for the tab, and a code entered early is carried to the plan step", () => {
    const src = read("onboarding.tsx");
    expect(src).toContain('sessionStorage.setItem(VERIFY_LATER_KEY, "1")');
    expect(src).toContain("account={account ? { ...account, verified: emailVerified } : undefined}");
    expect(src).toContain("onVerified={() => setEmailVerified(true)}");
  });

  it("code_verified says which screen the code was entered on, and nothing else new", () => {
    // "fast": the one-screen start's code card (2026-12-11).
    expect(DV_EVENT_PROPS.code_verified.where).toEqual({ kind: "enum", values: ["signup", "plan", "app", "fast"] });
    expect(sanitizeProps("code_verified", { where: "signup", utm_source: "meta" })).toMatchObject({ where: "signup", utm_source: "meta" });
    expect(sanitizeProps("code_verified", { where: "elsewhere" })).not.toHaveProperty("where");
    expect(sanitizeProps("code_verified", { where: "plan", email: "dr@clinic.example" })).not.toHaveProperty("email");
  });
});

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
