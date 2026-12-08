import { describe, expect, it, vi } from "vitest";
import * as React from "react";
import { createElement } from "react";
(globalThis as { React?: typeof React }).React = React;
import { renderToStaticMarkup } from "react-dom/server";
import { LOCALES } from "@/content/dentvideo";
import { PRESET_TEXT, CHANGE_PRESETS } from "@/content/dentvideo-change-presets";
import { REQUESTS_TEXT } from "@/content/dentvideo-requests";

/**
 * The one-tap choices in the change form: four chips next to the note, in
 * every app language; a chip this video cannot take is off with its reason
 * said in words; the form can be sent with a choice alone.
 */

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
const { ChangeRequest, canSendChange, presetOff } = await import("./clinic-requests");
const { ChangePresets, PhotosKept } = await import("./change-presets");

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;");
// The chips are a lazy chunk of the form (next/dynamic), so they are rendered here on their own.
const open = (locale: (typeof LOCALES)[number], presets?: { voice: boolean; photos: boolean }, chosen: ("shorter" | "calmer" | "voice" | "photos")[] = []) =>
  renderToStaticMarkup(createElement(ChangePresets, { locale, id: "f", chosen, available: presets, busy: false, onToggle: () => {}, noteLabel: REQUESTS_TEXT[locale].change.label }));
const form = () => renderToStaticMarkup(createElement(ChangeRequest, { locale: "en", itemId: "x", onQueued: () => {}, startOpen: true, presets: { voice: true, photos: true } }));

describe("the four chips, in every language", () => {
  it.each(LOCALES)("%s", (locale) => {
    const p = PRESET_TEXT[locale];
    const h = open(locale, { voice: true, photos: true });
    expect(h).toContain(esc(p.legend));
    for (const preset of CHANGE_PRESETS) {
      expect(h).toContain(`data-preset="${preset}"`);
      expect(h).toContain(esc(p.chips[preset]));
    }
    // Toggles a screen reader announces as on or off; none chosen at first.
    expect(h.match(/aria-pressed="false"/g)?.length).toBe(4);
    // The note keeps its own label until a chip is chosen.
    expect(h).toContain(esc(REQUESTS_TEXT[locale].change.label));
    // Nothing is turned off, so no reason is shown.
    expect(h).not.toContain(esc(p.off.voice));
    expect(h).not.toContain(esc(p.off.photos));
  });

  it.each(LOCALES)("%s: once a chip is on, the note is labelled optional", (locale) => {
    const h = open(locale, { voice: true, photos: true }, ["calmer"]);
    expect(h).toContain(esc(PRESET_TEXT[locale].noteOptional));
    expect(h).toContain('aria-pressed="true"');
    expect(h).toContain('for="f-note"');
  });
});

describe("a chip that cannot apply", () => {
  it.each(LOCALES)("%s: is off, with the plain reason under the chips", (locale) => {
    const p = PRESET_TEXT[locale];
    const h = open(locale, { voice: false, photos: false });
    for (const preset of ["voice", "photos"] as const) {
      const chip = h.match(new RegExp(`<button[^>]*data-preset="${preset}"[^>]*>`))![0];
      expect(chip).toContain('disabled=""');
    }
    for (const preset of ["shorter", "calmer"] as const) {
      expect(h.match(new RegExp(`<button[^>]*data-preset="${preset}"[^>]*>`))![0]).not.toContain('disabled=""');
    }
    expect(h).toContain(esc(p.off.voice));
    expect(h).toContain(esc(p.off.photos));
  });

  it("only the one that is off says why", () => {
    const h = open("en", { voice: true, photos: false });
    expect(h).not.toContain(esc(PRESET_TEXT.en.off.voice));
    expect(h).toContain(esc(PRESET_TEXT.en.off.photos));
  });

  it("without availability (an old payload) every chip is offered and the server decides", () => {
    const h = open("en");
    for (const preset of CHANGE_PRESETS) expect(h.match(new RegExp(`<button[^>]*data-preset="${preset}"[^>]*>`))![0]).not.toContain('disabled=""');
    expect(presetOff("voice", undefined)).toBe(false);
    expect(presetOff("shorter", { voice: false, photos: false })).toBe(false);
  });
});

describe("the note", () => {
  it("shows its own label while the chips' chunk loads (the Suspense fallback)", () => {
    const h = form();
    expect(h).toContain(`>${esc(REQUESTS_TEXT.en.change.label)}</label>`);
  });

  it.each(LOCALES)("%s: says the photos stay unless Different photos is tapped", (locale) => {
    const h = renderToStaticMarkup(createElement(PhotosKept, { locale }));
    expect(h).toContain(esc(PRESET_TEXT[locale].photosKept));
    expect(PRESET_TEXT[locale].photosKept).toContain(PRESET_TEXT[locale].chips.photos);
  });
});

describe("when the form can be sent", () => {
  it("a note of 3–300 characters, or a choice with the note left empty", () => {
    expect(canSendChange("", [])).toBe(false);
    expect(canSendChange("ab", [])).toBe(false);
    expect(canSendChange("Say it gently", [])).toBe(true);
    expect(canSendChange("", ["shorter"])).toBe(true);
    expect(canSendChange("   ", ["voice"])).toBe(true);
    // A started note is finished first, never sent cut short.
    expect(canSendChange("ab", ["calmer"])).toBe(false);
    expect(canSendChange("x".repeat(301), ["calmer"])).toBe(false);
  });

  it("the empty open form starts with Send off", () => {
    const h = form();
    expect(h.match(/<button type="submit"[^>]*>/)![0]).toContain('disabled=""');
  });
});
