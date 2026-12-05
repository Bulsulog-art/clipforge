import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dentvideo/app/settings",
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import fs from "node:fs";
import path from "node:path";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LOCALES, type Locale } from "@/content/dentvideo";
import { VOICE_TEXT, voiceText } from "@/content/dentvideo-voice";
import { VOICE_CATALOG, VOICE_CATALOG_ES_AMERICAS, VOICE_SAMPLE_TEXT } from "@/lib/dentvid/voices";
import { NarratorVoiceField, voiceFields, type ClinicDraft } from "./clinic-form";

(globalThis as { React?: typeof React }).React = React;

const decode = (h: string) => h.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
/** The field reads only p and update from the draft. */
const draft = (language: string, narratorVoice: "female" | "male" = "female", country = "") => ({ p: { language, narratorVoice, country }, update: () => {} }) as unknown as ClinicDraft;
const render = (locale: Locale, language: string, narrator: "female" | "male" = "female", heading?: { title: string; lead: string }, country = "") =>
  decode(renderToStaticMarkup(<NarratorVoiceField draft={draft(language, narrator, country)} locale={locale} heading={heading} />));

const VOICE_KEYS = Object.keys(VOICE_TEXT.en) as (keyof (typeof VOICE_TEXT)["en"])[];

describe("voice cards: i18n", () => {
  it("every key is written in all 8 languages, none empty and none left in English", () => {
    for (const l of LOCALES) {
      for (const k of VOICE_KEYS) {
        const v = VOICE_TEXT[l][k];
        expect(v, `${l}.${k}`).toMatch(/\S/);
        if (l !== "en") expect(v, `${l}.${k} is English`).not.toBe(VOICE_TEXT.en[k]);
      }
    }
  });
});

describe("voice cards: settings", () => {
  for (const locale of LOCALES) {
    it(`${locale}: two radio cards in the clinic's language, a play button each for the videos' language sample, the transcript`, () => {
      const t = voiceText(locale);
      const h = render(locale, locale, "male");
      expect(h.match(/type="radio"/g)).toHaveLength(2);
      expect(h).toContain(t.femaleCard);
      expect(h).toContain(t.maleCard);
      // Male is the chosen card; female is not.
      const input = (v: string) => h.match(new RegExp(`<input[^>]*value="${v}"[^>]*>`))![0];
      expect(input("male")).toContain('checked=""');
      expect(input("female")).not.toContain("checked");
      expect(h).toContain(t.chosen);
      // Two play buttons, named for screen readers, not pressed until played.
      expect(h.match(/<button type="button"/g)).toHaveLength(2);
      expect(h).toContain(`aria-label="${t.listen}: ${t.femaleCard}"`);
      expect(h).toContain(`aria-label="${t.listen}: ${t.maleCard}"`);
      expect(h.match(/aria-pressed="false"/g)).toHaveLength(2);
      // The transcript of the sample, marked with its language.
      expect(h).toContain(`lang="${locale}"`);
      expect(h).toContain(VOICE_SAMPLE_TEXT[locale]!);
      expect(h).toContain(t.draftsNote);
      // Nothing audio-related is loaded with the page: no <audio>, no sample URL in the markup.
      expect(h).not.toMatch(/<audio|\.mp3/);
    });
  }

  it("the sample is the videos' language, not the interface's (a Turkish screen, German videos)", () => {
    const h = render("tr", "de");
    expect(h).toContain(VOICE_SAMPLE_TEXT.de!);
    expect(h).toContain('lang="de"');
    expect(h).toContain(voiceText("tr").femaleCard);
  });

  it("Spanish videos of a clinic in the Americas or in Spain: two playable cards and the sample's transcript (the sample itself: voices.test.ts)", () => {
    for (const country of ["US", "MX", "ES"]) {
      const h = render("es", "es", "female", undefined, country);
      expect(h.match(/<button type="button"/g), country).toHaveLength(2);
      expect(h).toContain(VOICE_SAMPLE_TEXT.es!);
      expect(h).toContain('lang="es"');
      expect(h).not.toMatch(/<audio|\.mp3/);
    }
  });

  it("Italian and Portuguese videos: the cards, no play button, a note that there is no sample yet", () => {
    for (const lang of ["it", "pt"]) {
      const h = render("en", lang);
      expect(h.match(/type="radio"/g)).toHaveLength(2);
      expect(h).not.toContain("<button");
      expect(h).toContain(voiceText("en").noSample);
    }
  });

  it("the sign-up step shows its own heading and lead instead of the settings legend", () => {
    const t = voiceText("en");
    const h = render("en", "en", "female", { title: t.heading, lead: t.lead });
    expect(h).toContain(`<legend class="text-base font-semibold text-dv-ink">${t.heading}</legend>`);
    expect(h).toContain(t.lead);
    // A new clinic has no videos yet: no note about existing ones.
    expect(h).not.toContain(t.draftsNote);
    expect(h).toContain('id="dv-narrator-help"');
  });

  it("RTL: the Arabic cards render with the Arabic sample", () => {
    const h = render("ar", "ar");
    expect(h).toContain(voiceText("ar").maleCard);
    expect(h).toContain(VOICE_SAMPLE_TEXT.ar!);
  });

  it("the play icon is not mirrored in RTL (media controls keep their direction)", () => {
    expect(render("ar", "ar")).not.toContain("rtl:-scale-x-100");
  });
});

describe("voice cards: what a save sends", () => {
  it("nothing when the clinic never chose (a first save stays as before voice choice)", () => {
    expect(voiceFields({ language: "tr", narratorVoice: "female" }, false)).toEqual({});
  });
  it("a tapped card: the narrator and that language's voice, even for the default female", () => {
    expect(voiceFields({ language: "tr", narratorVoice: "female" }, true)).toEqual({ narratorVoice: "female", narratorVoiceId: VOICE_CATALOG.tr.female.id });
    expect(voiceFields({ language: "de", narratorVoice: "male" }, false)).toEqual({ narratorVoice: "male", narratorVoiceId: VOICE_CATALOG.de.male.id });
  });
  it("a Spanish clinic in the Americas saves the Latin American voice it heard; one in Spain the Castilian one (KM-87)", () => {
    expect(voiceFields({ language: "es", narratorVoice: "female", country: "US" }, true)).toEqual({ narratorVoice: "female", narratorVoiceId: VOICE_CATALOG_ES_AMERICAS.female.id });
    expect(voiceFields({ language: "es", narratorVoice: "male", country: "MX" }, true)).toEqual({ narratorVoice: "male", narratorVoiceId: VOICE_CATALOG_ES_AMERICAS.male.id });
    expect(voiceFields({ language: "es", narratorVoice: "male", country: "ES" }, true)).toEqual({ narratorVoice: "male", narratorVoiceId: VOICE_CATALOG.es.male.id });
    // A stored Castilian pick and a clinic in Mexico: the voice the cards now play.
    expect(voiceFields({ language: "es", narratorVoice: "female", country: "MX" }, false, { narratorVoice: "female", narratorVoiceId: VOICE_CATALOG.es.female.id })).toEqual({
      narratorVoice: "female",
      narratorVoiceId: VOICE_CATALOG_ES_AMERICAS.female.id,
    });
  });

  it("a stored choice and a new language: the new language's voice", () => {
    expect(voiceFields({ language: "pl", narratorVoice: "male" }, false, { narratorVoice: "male", narratorVoiceId: VOICE_CATALOG.de.male.id })).toEqual({
      narratorVoice: "male",
      narratorVoiceId: VOICE_CATALOG.pl.male.id,
    });
  });
});

describe("voice cards: where they are", () => {
  const src = (f: string) => fs.readFileSync(path.join(__dirname, f), "utf8");
  it("in settings (all clinic details) and in the sign-up's preview step", () => {
    expect(src("clinic-form.tsx")).toMatch(/<NarratorVoiceField draft=\{draft\} locale=\{locale\} \/>/);
    expect(src("onboarding.tsx")).toMatch(/<NarratorVoiceField draft=\{draft\} locale=\{locale\} heading=\{\{ title: voiceText\(locale\)\.heading, lead: voiceText\(locale\)\.lead, note: voiceNote \}\} \/>/);
  });

  it("the sign-up says what the preview plays: one sample voice, the weekly videos use the one chosen (every language)", async () => {
    const { VOICE_PREVIEW_NOTE } = await import("@/content/dentvideo-voice-note");
    const { LOCALES } = await import("@/content/dentvideo-locales");
    for (const l of LOCALES) expect(VOICE_PREVIEW_NOTE[l].length, l).toBeGreaterThan(40);
    // Under the cards in the sign-up only; settings has no preview beside it.
    expect(src("clinic-form.tsx")).toMatch(/\{heading\?\.note && \([\s\S]{0,120}data-voice-preview-note/);
    expect(src("../../app/dentvideo/start/page.tsx")).toContain("voiceNote={voicePreviewNote(locale)}");
  });
});
