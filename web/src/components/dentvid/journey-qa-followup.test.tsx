import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { LOCALES } from "@/content/dentvideo-locales";
import { COUNTRY_TEXT } from "@/content/dentvideo-country";
import { COUNTRIES, CountryField, clinicCountryFromGeo, newClinicCountry, type ClinicDraft } from "./clinic-form";
import { META_CONSENT_COPY } from "./meta-consent-prompt";
import { signInAgainHref } from "@/lib/dentvid/app-next";
import { RULE_COUNTRIES } from "@/lib/dentvid/rule-countries";
import { fieldError } from "@/lib/dentvid/form-validation";
import { validationText } from "@/content/dentvideo-validation";

(globalThis as { React?: typeof React }).React = React;
const src = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

// Journey QA follow-up (before the paid Meta campaign, US first): defects #289 left open.

/* --------------------------------------------- the clinic's country */

describe("clinic country: the list", () => {
  it("offers Ireland, New Zealand, Belgium and Luxembourg, next to what it had", () => {
    for (const c of ["IE", "NZ", "BE", "LU", "US", "GB", "CA", "AU", "DE", "TR"]) expect(COUNTRIES, c).toContain(c);
    expect(new Set(COUNTRIES).size).toBe(COUNTRIES.length);
  });

  it("every country with its own rules in the reviewer can be picked", () => {
    for (const c of RULE_COUNTRIES) expect(COUNTRIES, c).toContain(c);
  });

  it("the worker writes their English variety (Irish / NZ spelling) and has no conflicting market language for them", () => {
    const locale = readFileSync(new URL("../../../../worker/src/dental/locale.ts", import.meta.url), "utf8");
    expect(locale).toMatch(/\["GB", "UK", "IE"\]\.includes\(c\)/);
    expect(locale).toMatch(/\["AU", "NZ"\]\.includes\(c\)/);
    // No MARKET_LANGUAGES entry: the clinic's own language is kept (fr / de in Belgium and Luxembourg, en in IE / NZ).
    expect(locale).not.toMatch(/^\s+(IE|NZ|BE|LU): \[/m);
  });
});

describe("clinic country: never a silent United States", () => {
  it("success: the visitor's country when the list offers it", () => {
    expect(newClinicCountry("IE", "en")).toBe("IE");
    expect(newClinicCountry("nz", "en")).toBe("NZ");
    expect(newClinicCountry("BE", "fr")).toBe("BE");
    expect(newClinicCountry("US", "en")).toBe("US");
    expect(clinicCountryFromGeo("LU")).toBe("LU");
  });

  it("failure: a country the list does not offer starts empty, in every language (no other country's rules and currency)", () => {
    for (const l of LOCALES) {
      expect(newClinicCountry("IN", l), l).toBe("");
      expect(newClinicCountry("ZA", l), l).toBe("");
    }
  });

  it("unknown location: the page language's country, except English, which starts empty", () => {
    expect(newClinicCountry(null, "en")).toBe("");
    expect(newClinicCountry("XX", "en")).toBe("");
    expect(newClinicCountry(null, "tr")).toBe("TR");
    expect(newClinicCountry(undefined, "de")).toBe("DE");
    expect(src("./clinic-form.tsx")).toMatch(/const DEFAULT_COUNTRY: Record<Locale, string> = \{ en: "",/);
  });

  it("an empty country is refused before saving: required field, and save() throws without calling the server", () => {
    const s = src("./clinic-form.tsx");
    expect(s).toMatch(/<select required data-field="country"/);
    expect(s).toMatch(/if \(!p\.country\) throw new Error\(COUNTRY_TEXT\[locale\]\.choose\);/);
    // The form's own check covers a <select> now, in the page's language.
    expect(src("./validating-form.tsx")).toMatch(/el instanceof HTMLSelectElement\)\) continue;/);
    expect(fieldError({ value: "", required: true, type: "select" }, validationText("de"))).toBe(validationText("de").required);
    expect(fieldError({ value: "IE", required: true, type: "select" }, validationText("de"))).toBeNull();
  });
});

describe("clinic country: the field says what it decides", () => {
  const draft = (country: string) => ({ p: { country }, set: () => () => {} }) as unknown as ClinicDraft;
  const field = (country: string, l: (typeof LOCALES)[number]) => renderToStaticMarkup(<CountryField draft={draft(country)} locale={l} label="Country" />);

  it.each(LOCALES)("%s: empty → the choose option and the prompt (rules, currency, where to write)", (l) => {
    const h = field("", l);
    const t = COUNTRY_TEXT[l];
    expect(h).toMatch(new RegExp(`<option value="" disabled=""( selected="")?>${t.choose.replace(/'/g, "&#x27;")}</option>`));
    expect(h).toContain(t.prompt.replace(/'/g, "&#x27;"));
    expect(t.prompt).toContain("hello@dentvideo.com");
    expect(h).toMatch(/<select required=""/);
  });

  it("chosen: the country's own rules, or the general ones, and the currency it pays in", () => {
    const us = field("US", "en");
    expect(us).toContain("Scripts are checked against the health-advertising rules of this country (United States).");
    expect(us).toContain("You pay in USD.");
    const ie = field("IE", "en");
    expect(ie).toContain("general health-advertising rules; there is no specific set for this country (Ireland).");
    expect(ie).toContain("You pay in EUR.");
    expect(field("NZ", "en")).toContain("You pay in USD.");
    expect(field("TR", "tr")).toContain("Ödeme para birimi: TL.");
    expect(field("DE", "de")).toContain("Gesundheitswerbung in diesem Land geprüft (Deutschland)");
    // Sweep 2026-12-02: "{country}" sat where German and Spanish need an article ("in Schweiz", "de Reino Unido"):
    // the name now stands alone in brackets, so every country reads right.
    expect(field("CH", "de")).toContain("(Schweiz)");
    expect(field("CH", "de")).not.toMatch(/in Schweiz|für Schweiz/);
    expect(field("GB", "es")).toContain("(Reino Unido)");
    expect(field("NL", "en")).toContain("(Netherlands)");
    expect(field("PL", "pl")).toContain("Płacą Państwo w USD.");
  });

  it("a saved country the list does not offer stays selected, never swapped for another", () => {
    const h = field("IN", "en");
    expect(h).toMatch(/<option value="IN"[^>]*>India<\/option>/);
    expect(h).not.toContain(COUNTRY_TEXT.en.choose);
  });

  it.each(LOCALES)("%s: every line is written, with its placeholders", (l) => {
    const t = COUNTRY_TEXT[l];
    for (const v of Object.values(t)) expect(v.trim(), l).not.toBe("");
    expect(t.rules).toContain("{country}");
    expect(t.generalRules).toContain("{country}");
    expect(t.currency).toContain("{currency}");
  });
});

/* --------------------------------------------- Meta consent bar */

describe("Meta consent: a compact bar whose first layer is still informed consent", () => {
  // Where the full bar would cover the page's main button on a short screen, this line is kept for screen
  // readers and the bar shows the title, Details and the buttons (mobile pass 2026-12-03, nextConsentLayout).
  it.each(LOCALES)("%s: the first layer's line names Meta, cookies, the hashed email and withdrawal", (l) => {
    const c = META_CONSENT_COPY[l];
    expect(c.short, l).toMatch(/Meta/);
    expect(c.short, l).toMatch(/cookie|Cookie|çerez|ارتباط/);
    expect(c.short, l).toMatch(/hash|ハッシュ|مُجزّأة|haché|gehasht|zahashowan/i);
    expect(c.short, l).toMatch(/withdraw|widerruf|retirar|Retrait|geri al|取り消せ|سحب|wycofać/i);
    expect(c.details.trim(), l).not.toBe("");
    // Short enough for a bar: the full notice stays behind "Details".
    expect(c.title.length + c.short.length, l).toBeLessThan(240);
  });

  it("Turkish: the first layer already says the email goes abroad (KVKK md. 9)", () => {
    expect(META_CONSENT_COPY.tr.short).toMatch(/yurt dışı/);
  });

  describe("rendered", () => {
    afterEach(() => vi.unstubAllGlobals());
    async function bar(lang: string) {
      vi.stubGlobal("document", { documentElement: { lang } });
      vi.stubGlobal("window", { location: { pathname: `/dentvideo/${lang}` } });
      const { MetaConsentPrompt } = await import("./meta-consent-prompt");
      return renderToStaticMarkup(<MetaConsentPrompt onAnswer={() => {}} />);
    }

    it.each(["en", "tr", "de", "ar", "ja"])("%s: equal Accept / Decline, a Details toggle (closed), a privacy link, pinned to the bottom", async (l) => {
      const h = await bar(l);
      const c = META_CONSENT_COPY[l];
      const cls = [...h.matchAll(/<button type="button" class="([^"]+)"[^>]*data-meta-consent-(accept|decline)/g)].map((m) => m[1]);
      expect(cls).toHaveLength(2);
      expect(cls[0]).toBe(cls[1]);
      expect(h).toContain(`>${c.accept}</button>`);
      expect(h).toContain(`>${c.decline}</button>`);
      expect(h).toContain('aria-expanded="false"');
      expect(h).not.toContain('id="dv-meta-consent-details"');
      expect(h).toMatch(/href="\/dentvideo(\/[a-z]{2})?\/privacy#s3"/);
      expect(h).toContain("fixed inset-x-0 bottom-0");
      expect(h).toContain(`dir="${l === "ar" ? "rtl" : "ltr"}"`);
      // Touch targets: Accept and Decline are at least 44 px tall (sweep 2026-12-02: they were 40).
      expect(cls[0]).toContain("min-h-11");
    });
  });
});

/* --------------------------------------------- sign in again */

// Sweep 2026-12-02: at 390 px the "Please sign in again." box and its Sign in link appeared under the
// Group card, ~800 px below the Practice button that was tapped: nothing seemed to happen.
describe("a checkout error is brought into view", () => {
  afterEach(() => vi.unstubAllGlobals());
  const el = (top: number, bottom: number) => {
    const scrollIntoView = vi.fn();
    return { getBoundingClientRect: () => ({ top, bottom }), scrollIntoView } as unknown as HTMLElement & { scrollIntoView: ReturnType<typeof vi.fn> };
  };
  const win = (reduce: boolean) => vi.stubGlobal("window", { innerHeight: 844, matchMedia: () => ({ matches: reduce }) });

  it("below the fold: scrolled to, smoothly, or at once under reduced motion", async () => {
    const { scrollErrorIntoView } = await import("./plan-panel");
    win(false);
    const a = el(817, 960);
    scrollErrorIntoView(a);
    expect(a.scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "nearest" });
    win(true);
    const b = el(900, 1000);
    scrollErrorIntoView(b);
    expect(b.scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "nearest" });
  });

  it("already in view: the page does not move", async () => {
    const { scrollErrorIntoView } = await import("./plan-panel");
    win(false);
    const a = el(300, 420);
    scrollErrorIntoView(a);
    expect(a.scrollIntoView).not.toHaveBeenCalled();
    scrollErrorIntoView(null);
  });

  it("the plan panel wires it to the error box that carries the Sign in link", () => {
    const panel = src("./plan-panel.tsx");
    expect(panel).toMatch(/if \(error\) scrollErrorIntoView\(errorBox\.current\)/);
    expect(panel).toMatch(/<div ref=\{errorBox\} data-checkout-error[\s\S]*data-sign-in-again/);
  });
});

describe("sign in again: named targets only", () => {
  it("each target is a path on this site, never a URL taken from anywhere", () => {
    expect(signInAgainHref("plan")).toBe("/dentvideo/start?mode=signin&step=plan");
    expect(signInAgainHref("settings")).toBe("/dentvideo/start?mode=signin&next=settings#billing-title");
    expect(signInAgainHref("app")).toBe("/dentvideo/start?mode=signin");
    for (const w of ["plan", "settings", "app"] as const) expect(signInAgainHref(w)).toMatch(/^\/dentvideo\/start\?/);
  });
});
