"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ImagePlus, Play, Square } from "lucide-react";
import { useRouter } from "next/navigation";
import { LANGUAGES, type ClinicProfile, type NarratorVoice } from "@/lib/dentvid/profile";
import type { Locale } from "@/content/dentvideo";
import { appText, fmt, type AppText } from "@/content/dentvideo-app";
import { accentFor, analyseLogoFile, type LogoColors } from "@/lib/dentvid/logo-colors";
import { prepareLogo, type PreparedLogo } from "@/lib/dentvid/logo-prepare";
import type { LogoQuality } from "@/remotion/logo-normalise";
import { LOGO_TEXT, logoNotes, logoProblemText } from "@/content/dentvideo-logo";
import { LogoStatus } from "./logo-status";
import { LogoPreview } from "./logo-preview";
import { HelpLink } from "./help-link";
import { FieldError, ValidatingForm, useClearFieldError } from "./validating-form";
import type { PreviewProfile } from "./live-preview";
import { ServicesHint } from "./services-hint";
import { SERVICE_HINTS, exampleServices, hasService, joinServices, splitServices, suggestedServices, toggleService } from "@/lib/dentvid/service-hints";
import { fetchOrSay, uploadLogo } from "@/lib/dentvid/upload-client";
import { readAttribution } from "@/lib/dentvid/attribution";
import { fetchDvGeo } from "@/lib/dentvid/geo-client";
import { COUNTRY_TEXT } from "@/content/dentvideo-country";
import { ruleCountry } from "@/lib/dentvid/rule-countries";
import { dvPriceContext } from "@/lib/dentvid/price-region";
import { CLOSING_LINE_MAX } from "@/lib/dentvid/closing-line";
import { closingLineMessage, closingLineNote } from "@/lib/dentvid/closing-line-message";
import { catalogVoice, voiceSampleText, voiceSampleUrl } from "@/lib/dentvid/voices";
import { voiceText } from "@/content/dentvideo-voice";
import { logoChipBackground } from "@/lib/dentvid/logo-chip";

/**
 * The countries a clinic can pick. Ireland and New Zealand (English, with the
 * worker's own spelling rule: locale.ts variantRule), Belgium and Luxembourg
 * (French or German videos) were missing, so their clinics had to pick another
 * country and got its rules and currency. A country with no rules of its own
 * in the reviewer gets the general ones (lib/dentvid/rule-countries), and the
 * line under the field says so.
 */
export const COUNTRIES = ["US", "GB", "IE", "CA", "AU", "NZ", "DE", "AT", "CH", "ES", "MX", "FR", "BE", "LU", "IT", "PT", "BR", "TR", "NL", "PL", "JP", "SG", "AE", "SA", "QA", "KW", "BH", "OM"];

/**
 * Until the visitor's country is known, a new clinic starts in its page
 * language's country, except English: an English page is read from the US,
 * the UK, Ireland, India… and "United States" was a silent guess that gave a
 * clinic elsewhere US rules and USD. It starts empty and must be picked.
 */
const DEFAULT_COUNTRY: Record<Locale, string> = { en: "", de: "DE", es: "ES", tr: "TR", fr: "FR", ja: "JP", ar: "AE", pl: "PL" };

/**
 * A new clinic's country once the visitor's (GET /api/dentvideo/geo) is in:
 * that country when the form offers it; empty (the clinic must pick) when the
 * visitor is somewhere the form does not offer, never another country's
 * rules and currency in its place; the language's default when the location
 * is unknown.
 */
export function newClinicCountry(geo: string | null | undefined, locale: Locale): string {
  const known = (geo ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(known) || known === "XX" || known === "T1") return DEFAULT_COUNTRY[locale] ?? "";
  return clinicCountryFromGeo(known) ?? "";
}

/**
 * A new clinic's country from where the visitor is (GET /api/dentvideo/geo),
 * when it is one the form offers. The page's language alone guessed it before:
 * every English visitor started as "United States", so a clinic in the UK,
 * Ireland or Australia that did not notice the field had its scripts checked
 * against US advertising rules and was charged in USD instead of the currency
 * the landing had shown it.
 */
export function clinicCountryFromGeo(geo: string | null | undefined): string | null {
  const c = (geo ?? "").trim().toUpperCase();
  return COUNTRIES.includes(c) ? c : null;
}

/** Brand colors to try when the logo gives none (or there is no logo yet). */
const PRESET_COLOURS = ["#0f5c5c", "#1f4e79", "#2e7d6b", "#b6774f", "#8a3b4a", "#24303a"];

/** Country names in the interface's language, from the browser's own data. */
function countryName(code: string, locale: Locale): string {
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * The narrator keys a save carries. Sent once they mean something (a card
 * tapped, male, or a choice already stored), so a first save without a choice
 * carries no key the pre-0022/0030 database refuses (and the stored choice of
 * a clinic is kept by the server when they are left out). With the narrator
 * goes the voice the clinic heard for the videos' language and its country
 * (voices.ts; Spanish in the Americas has its own voices, KM-87): a language
 * or country change picks the voice the cards now play.
 */
export function voiceFields(
  p: Pick<DraftFields, "language" | "narratorVoice"> & { country?: string },
  picked: boolean,
  initial?: Partial<Pick<ClinicProfile, "narratorVoice" | "narratorVoiceId">>,
): { narratorVoice?: NarratorVoice; narratorVoiceId?: string } {
  if (!picked && p.narratorVoice !== "male" && !initial?.narratorVoice && !initial?.narratorVoiceId) return {};
  const id = catalogVoice(p.language, p.narratorVoice, p.country)?.id;
  return { narratorVoice: p.narratorVoice, ...(id ? { narratorVoiceId: id } : {}) };
}

export type DraftFields = {
  name: string;
  city: string;
  country: string;
  language: ClinicProfile["language"];
  services: string;
  tone: ClinicProfile["tone"];
  address: ClinicProfile["address"];
  handle: string;
  bookingUrl: string;
  /** The clinic's own closing line under its captions; "" for none. */
  closingLine: string;
  /** Who narrates the videos; female unless the clinic picks male. */
  narratorVoice: NarratorVoice;
  brandColor: string;
};

/**
 * One clinic profile being edited: the fields, the logo (shown at once from
 * an object URL, uploaded only on save) and the colors read from it. Shared
 * by the settings form and every step of the onboarding wizard, so the live
 * preview always shows exactly what will be saved.
 */
export function useClinicDraft({
  locale,
  initial,
  logoUrl: savedLogoUrl,
  logoQuality: savedQuality,
  canKeepOriginal = false,
  demoToken,
}: {
  locale: Locale;
  initial?: Partial<ClinicProfile>;
  /** A signed URL of the clinic's saved logo, to preview it before any change. */
  logoUrl?: string | null;
  /** The saved logo's quality (dentvid_clinics.logo_quality, 0032), shown with a hint. */
  logoQuality?: LogoQuality | null;
  /** Migration 0032 is live, so the clinic's choice of its original file can be stored (logoChoiceReady). */
  canKeepOriginal?: boolean;
  /** Arrived from a personalized demo link: sent with the save (credit, and the demo's logo is copied server side). */
  demoToken?: string;
}) {
  const text = appText(locale);
  const [p, setP] = useState<DraftFields>({
    name: initial?.name ?? "",
    city: initial?.city ?? "",
    country: initial?.country ?? DEFAULT_COUNTRY[locale] ?? "",
    language: initial?.language ?? locale,
    services: joinServices(initial?.services ?? [], initial?.language ?? locale),
    tone: initial?.tone ?? "warm",
    address: initial?.address ?? "formal",
    handle: initial?.handle ?? "",
    bookingUrl: initial?.bookingUrl ?? "",
    closingLine: initial?.closingLine ?? "",
    narratorVoice: initial?.narratorVoice ?? "female",
    brandColor: initial?.brandColor ? `#${initial.brandColor.replace(/^#/, "").toLowerCase()}` : "#0f5c5c",
  });
  const [logo, setLogo] = useState<File | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(savedLogoUrl ?? null);
  const [colors, setColors] = useState<LogoColors | null>(null);
  const [dirty, setDirty] = useState(false);
  /** A chosen file that is not a usable picture (the previous logo stays). */
  const [logoError, setLogoError] = useState<string | null>(null);
  const invalidLogo = text.errors.invalidLogo;
  const latest = useRef<File | null>(null);
  const objectUrl = useRef<string | null>(null);
  useEffect(() => () => {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
  }, []);

  // A saved logo: read its colors too, so the swatches are there on return.
  useEffect(() => {
    if (!savedLogoUrl) return;
    let live = true;
    fetch(savedLogoUrl)
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => (b ? analyseLogoFile(b) : undefined))
      .then((found) => {
        if (live && found && !latest.current) setColors(found);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [savedLogoUrl]);

  // A new clinic: the country the visitor is in, unless they already picked one.
  const countryPicked = useRef(!!initial?.country);
  useEffect(() => {
    if (countryPicked.current) return;
    let live = true;
    void fetchDvGeo().then((g) => {
      if (!g || !live || countryPicked.current) return;
      const c = newClinicCountry(g.country, locale);
      setP((prev) => ({ ...prev, country: c }));
    });
    return () => {
      live = false;
    };
  }, []);

  /** The clinic tapped a voice card in this session (sent even when it kept the default female voice). */
  const voicePicked = useRef(false);
  const update = useCallback(<K extends keyof DraftFields>(k: K, v: DraftFields[K]) => {
    if (k === "country") countryPicked.current = true;
    if (k === "narratorVoice") voicePicked.current = true;
    setP((prev) => ({ ...prev, [k]: v }));
    setDirty(true);
  }, []);
  const set = (k: keyof DraftFields) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    update(k, e.target.value as never);

  /** The chosen file, prepared (logo-prepare.ts): scaled, a white background removed, saved as PNG. */
  const [prepared, setPrepared] = useState<PreparedLogo | null>(null);
  const [keepBackground, setKeepBackground] = useState(false);
  const [logoReading, setLogoReading] = useState(false);
  const [logoNotesList, setLogoNotes] = useState<string[]>([]);
  const logoText = LOGO_TEXT[locale];

  /** The brand colour as it is now, for a logo chosen later (read inside a stable callback). */
  const brandRef = useRef<string | undefined>(undefined);
  brandRef.current = /^#[0-9a-fA-F]{6}$/.test(p.brandColor) ? p.brandColor : undefined;
  /** The clinic's own file, beside the cleaned one (before/after, and kept in storage on save). */
  const [originalFile, setOriginalFile] = useState<File | null>(null);

  /** Shows one version of the logo and reads its colors; it is what will be uploaded. */
  const showLogo = useCallback(async (file: File, fallbackBrand?: string) => {
    latest.current = file;
    setLogo(file);
    setColors(null);
    setDirty(true);
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = URL.createObjectURL(file);
    setLogoUrl(objectUrl.current);
    const found = await analyseLogoFile(file);
    // A second file chosen while the first was being read wins.
    if (!found || latest.current !== file) return;
    setColors(found);
    // A box colour the cleaning removed is no longer in the file: the pipeline's suggestion stands in.
    const suggested = found.suggested ?? fallbackBrand?.toLowerCase();
    if (suggested) setP((prev) => ({ ...prev, brandColor: suggested }));
  }, []);

  /**
   * A new logo: prepared in the browser (any size or format a clinic has),
   * shown now, its colors suggested. Not a usable picture: say why in the
   * clinic's language and keep the logo there was (never upload it).
   */
  const chooseLogo = useCallback(async (file: File | null) => {
    setLogoError(null);
    setLogoNotes([]);
    if (!file) return;
    const pending = file;
    latest.current = pending;
    setLogoReading(true);
    // Measured against the dark chip the clinic's brand colour gives (the worker does the same).
    const result = await prepareLogo(file, { brandColor: brandRef.current });
    if (latest.current !== pending) return;
    setLogoReading(false);
    if (!result.ok) {
      latest.current = null;
      setLogoError(result.problem === "unreadable" ? invalidLogo : logoProblemText(logoText, result.problem));
      return;
    }
    const original = result.cleaned ? await result.original?.().catch(() => null) : null;
    if (latest.current !== pending) return;
    setPrepared(result);
    setOriginalFile(original ?? null);
    setKeepBackground(false);
    setLogoNotes(logoNotes(logoText, result));
    await showLogo(result.file, result.quality.brand);
  }, [invalidLogo, logoText, showLogo]);

  /** Back to the clinic's original file, or to the cleaned one again. */
  const toggleBackground = useCallback(async () => {
    const keep = !keepBackground;
    const file = keep ? originalFile : prepared?.file;
    if (!file) return;
    setKeepBackground(keep);
    void showLogo(file, prepared?.quality.brand);
  }, [prepared, originalFile, keepBackground, showLogo]);

  /** Upload a new logo (if any) and save the profile. Throws with a message for the clinic. */
  async function save(): Promise<void> {
    // Checked before any upload: the server refuses the same line with the same words.
    // No country, no save: the server would refuse it, and no country is assumed in its place.
    if (!p.country) throw new Error(COUNTRY_TEXT[locale].choose);
    const refused = p.closingLine.trim() ? closingLineMessage(p.closingLine, p.country, locale) : null;
    if (refused) throw new Error(refused);
    let newLogo: string | undefined;
    let newOriginal: string | undefined;
    let quality: LogoQuality | undefined;
    if (logo) {
      // A new, versioned name each time (no overwrite). The file goes through
      // the server, which checks the session, its real size and bytes, and the
      // quota (api/dentvideo/logo); it deletes the previous logo once saved.
      newLogo = await uploadLogo(logo, text.errors.invalidLogo).catch((e: Error) => {
        throw new Error(fmt(text.form.logoFailed, { message: e.message }));
      });
      // The cleaned logo is drawn; the clinic's own file is kept beside it, so it can go back to it.
      // Best effort: a refused original (quota) never stops the save.
      // Only once it can be stored (migration 0032): before that the server would delete it again.
      if (canKeepOriginal && prepared && logo === prepared.file && prepared.cleaned && originalFile) {
        newOriginal = await uploadLogo(originalFile, text.errors.invalidLogo).catch(() => undefined);
      }
      if (prepared) quality = logo === prepared.file ? prepared.quality : prepared.measureOriginal().quality;
    }
    const profile = {
      name: p.name,
      city: p.city || undefined,
      country: p.country,
      language: p.language,
      services: splitServices(p.services),
      tone: p.tone,
      address: p.address,
      handle: p.handle || undefined,
      bookingUrl: p.bookingUrl || undefined,
      closingLine: p.closingLine.trim() || undefined,
      ...voiceFields(p, voicePicked.current, initial),
      brandColor: p.brandColor,
    };
    const res = await fetchOrSay(text.errors.saveFailed, "/api/dentvideo/clinic", {
      method: "POST",
      headers: { "content-type": "application/json" },
      // The tab's first-touch source rides along, so the clinic's payment can be credited to it (/admin Sources).
      body: JSON.stringify({
        profile,
        ...(newLogo ? { logoPath: newLogo, ...(newOriginal ? { logoOriginalPath: newOriginal } : {}), ...(quality ? { logoQuality: quality } : {}) } : {}),
        attribution: readAttribution(),
        ...(demoToken ? { demoToken } : {}),
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error ?? text.errors.saveFailed);
    // Saved: the object URL stays on screen; the file is no longer pending.
    latest.current = null;
    setLogo(null);
    setDirty(false);
  }

  const preview: PreviewProfile = {
    name: p.name.trim(),
    language: p.language,
    services: splitServices(p.services).length ? splitServices(p.services) : exampleServices(p.language),
    brandColor: p.brandColor,
    logoUrl: logoUrl ?? undefined,
    // A just-chosen logo is already cleaned (or the clinic's own choice); a saved one carries its stored plate and choice.
    ...(logo && prepared
      ? { logoFixed: keepBackground ? prepared.measureOriginal().style : prepared.style, logoOriginal: keepBackground }
      : !logo && savedQuality?.treatment && (savedQuality.by === "web" || savedQuality.mode === "original")
        ? { logoFixed: { treatment: savedQuality.treatment, plate: savedQuality.plate }, logoOriginal: savedQuality.mode === "original" }
        : {}),
    handle: p.handle.replace(/^@/, "") || undefined,
    tone: p.tone,
  };

  const logoStatus = {
    text: logoText,
    reading: logoReading,
    notes: logoNotesList,
    cleaned: !!logo && !!prepared?.cleaned && !!originalFile,
    keepBackground,
    onToggleBackground: toggleBackground,
    // The chosen logo's score, or the saved one's (Settings, before any change).
    quality: logo && prepared ? (keepBackground ? prepared.measureOriginal().quality : prepared.quality) : !logo ? (savedQuality ?? null) : null,
    canRevert: canKeepOriginal,
    before: originalFile,
    after: prepared?.file ?? null,
    afterStyle: prepared?.style,
  };
  return { p, set, update, logo, logoUrl, logoError, colors, chooseLogo, save, dirty, preview, savedLogo: !!savedLogoUrl, logoStatus };
}

export type ClinicDraft = ReturnType<typeof useClinicDraft>;

const label = "block text-sm font-semibold text-dv-ink";

/**
 * Name, place, language, address, services, tone, handle, booking link.
 *
 * `moreLabel` (the sign-up wizard): only what the first preview and the
 * compliance rules need is shown — name, country, language, services — and
 * the rest (city, form of address, tone, handle, booking link; all optional
 * or with a default) folds under that label, so a new clinic reaches its
 * preview with four fields instead of nine. Settings shows everything.
 */
export function ClinicDetailsFields({ draft, locale, moreLabel }: { draft: ClinicDraft; locale: Locale; moreLabel?: string }) {
  const t = appText(locale).form;
  const { p, set } = draft;
  const clearError = useClearFieldError();
  const name = (
    <label className={`${label} sm:col-span-2`}>
      {t.clinicName}
      <input required data-field="name" value={p.name} onChange={set("name")} autoComplete="organization" className="dv-field" />
      <FieldError name="name" />
    </label>
  );
  const city = (
    <label className={label}>
      {t.city}
      <input value={p.city} onChange={set("city")} autoComplete="address-level2" className="dv-field" />
    </label>
  );
  const country = <CountryField draft={draft} locale={locale} label={t.country} />;
  // English has no formal/informal "you": the choice (labelled "Sie / du") only puzzled English clinics, and the
  // videos read the same either way. The stored value is kept, so switching the language back shows it again.
  const address = p.language === "en" ? null : (
    <label className={label}>
      {t.address}
      <select value={p.address} onChange={set("address")} className="dv-field">
        <option value="formal">{t.formal}</option>
        <option value="informal">{t.informal}</option>
      </select>
    </label>
  );
  // The usual treatments one tap away: typing a comma-separated list on a phone is where clinics stalled.
  const services = (
    <div className="sm:col-span-2">
      <label className={label}>
        {t.services}
        <textarea required data-field="services" rows={3} value={p.services} onChange={set("services")} placeholder={SERVICE_HINTS[p.language]} className="dv-field" />
        <FieldError name="services" />
        <span className="mt-1.5 block text-xs font-normal text-dv-muted">{t.servicesHelp}</span>
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label={t.servicesQuick} data-service-chips>
        <span className="text-xs font-medium text-dv-muted">{t.servicesQuick}</span>
        {suggestedServices(p.language).map((s) => {
          const on = hasService(p.services, s);
          return (
            <button
              key={s}
              type="button"
              aria-pressed={on}
              onClick={() => {
                draft.update("services", toggleService(p.services, s, p.language));
                // A tap fills the field without an input event: clear its "please fill this in".
                clearError("services");
              }}
              className={`dv-hit inline-flex min-h-9 items-center gap-1 rounded-full px-3 py-1.5 text-sm font-medium ring-1 transition ${
                on ? "bg-dv-teal text-white ring-dv-teal" : "bg-white text-dv-ink ring-dv-line hover:ring-dv-teal"
              }`}
            >
              <span aria-hidden="true">{on ? "✓" : "+"}</span>
              {s}
            </button>
          );
        })}
      </div>
      {/* Settings only: with one or two services the same subjects keep coming (services-hint.tsx). */}
      {!moreLabel && <ServicesHint services={p.services} />}
      <HelpLink locale={locale} id="services" className="mt-2" />
    </div>
  );
  const tone = (
    <label className={label}>
      {t.tone}
      <select value={p.tone} onChange={set("tone")} className="dv-field">
        <option value="warm">{t.tones.warm}</option>
        <option value="expert">{t.tones.expert}</option>
        <option value="calm">{t.tones.calm}</option>
        <option value="playful">{t.tones.playful}</option>
      </select>
    </label>
  );
  const booking = (
    <label className={`${label} sm:col-span-2`}>
      {t.booking}
      <input type="url" dir="ltr" data-field="bookingUrl" value={p.bookingUrl} onChange={set("bookingUrl")} placeholder="https://" className="dv-field" />
      <FieldError name="bookingUrl" />
    </label>
  );

  if (moreLabel) {
    return (
      <div className="grid gap-5 sm:grid-cols-2" data-fields="essential">
        {name}
        {country}
        <LanguageField draft={draft} t={t} />
        {services}
        <details className="group sm:col-span-2" data-fields="more">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-dv-teal [&::-webkit-details-marker]:hidden">
            <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-90 rtl:-scale-x-100">›</span>
            {moreLabel}
          </summary>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            {city}
            {address}
            {tone}
            <HandleField draft={draft} t={t} />
            {booking}
          </div>
        </details>
      </div>
    );
  }

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {name}
      {city}
      {country}
      <LanguageField draft={draft} t={t} />
      {address}
      {services}
      {tone}
      <HandleField draft={draft} t={t} />
      {booking}
      <ClosingLineField draft={draft} locale={locale} />
      <NarratorVoiceField draft={draft} locale={locale} />
    </div>
  );
}

/**
 * The clinic's own closing line under its captions (settings only: the
 * sign-up wizard keeps to what the first preview needs). Checked as the
 * clinic types, against the same market rules the worker applies, and the
 * reason is said calmly under the field; the save says it again if needed.
 */
export function ClosingLineField({ draft, locale }: { draft: ClinicDraft; locale: Locale }) {
  const t = appText(locale).form;
  const { p, set } = draft;
  const line = p.closingLine.trim();
  const note = line ? closingLineNote(line, p.country, locale) : null;
  const left = CLOSING_LINE_MAX - p.closingLine.length;
  return (
    <div className="sm:col-span-2">
    <label className={label}>
      {t.closingLine}
      <textarea
        data-field="closingLine"
        rows={2}
        maxLength={CLOSING_LINE_MAX}
        value={p.closingLine}
        onChange={set("closingLine")}
        aria-invalid={note ? true : undefined}
        aria-describedby="dv-closing-line-help"
        className="dv-field"
      />
      <span id="dv-closing-line-help" className="mt-1.5 flex items-start justify-between gap-3 text-xs font-normal">
        {note ? (
          <span role="status" className="text-[#8a1f1f]" data-testid="dv-closing-line-note">{note}</span>
        ) : (
          <span className="text-dv-muted">{t.closingLineHelp}</span>
        )}
        <span dir="ltr" aria-hidden="true" className={`shrink-0 tabular-nums ${left < 15 ? "text-dv-ink" : "text-dv-muted"}`}>{left}</span>
      </span>
    </label>
    <HelpLink locale={locale} id="closing-line" className="mt-1" />
    </div>
  );
}

/**
 * Who narrates the clinic's videos: two cards, "Female voice" and "Male
 * voice", each with a play button for a short sample of that voice in the
 * videos' language (static files, public/dentvideo/voices; nothing is
 * generated). Picking a card is a radio choice; playing does not pick.
 * Shown in settings and in the sign-up's preview step (`heading`). The
 * worker narrates with the same voice (voices.ts mirrors dental/elevenlabs.ts).
 */
export function NarratorVoiceField({ draft, locale, heading }: { draft: ClinicDraft; locale: Locale; heading?: { title: string; lead: string; /** Under the cards: what the preview plays (sign-up). */ note?: string } }) {
  const t = appText(locale).form;
  const v = voiceText(locale);
  const { p, update } = draft;
  const [playing, setPlaying] = useState<NarratorVoice | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const stop = useCallback(() => {
    audio.current?.pause();
    audio.current = null;
    setPlaying(null);
  }, []);
  // Stop on leaving the page, and when the videos' language or the country changes (another sample).
  useEffect(() => stop, [stop, p.language, p.country]);
  const toggle = (g: NarratorVoice) => {
    const was = playing;
    stop();
    const src = voiceSampleUrl(p.language, g, p.country);
    if (was === g || !src) return;
    // Made only on a tap: the sample is downloaded when the clinic asks for it.
    const a = new Audio(src);
    audio.current = a;
    a.onended = () => audio.current === a && setPlaying(null);
    a.onerror = () => audio.current === a && setPlaying(null);
    setPlaying(g);
    a.play().catch(() => audio.current === a && setPlaying(null));
  };
  const sample = voiceSampleText(p.language, p.country);
  const options: { value: NarratorVoice; label: string }[] = [
    { value: "female", label: v.femaleCard },
    { value: "male", label: v.maleCard },
  ];
  return (
    <fieldset className="sm:col-span-2" data-field="narratorVoice" aria-describedby="dv-narrator-help">
      {heading ? (
        <legend className="text-base font-semibold text-dv-ink">{heading.title}</legend>
      ) : (
        <legend className={label}>{t.narratorVoice}</legend>
      )}
      {heading && <p id="dv-narrator-help" className="mt-1 text-sm text-dv-muted">{heading.lead}</p>}
      {/* Side by side in settings' wide card; stacked in the sign-up's narrower form column. */}
      <div className={`mt-3 grid gap-3 ${heading ? "" : "sm:grid-cols-2"}`} data-voice-cards>
        {options.map((o) => {
          const on = p.narratorVoice === o.value;
          const isPlaying = playing === o.value;
          const hasSample = !!voiceSampleUrl(p.language, o.value, p.country);
          return (
            <div
              key={o.value}
              data-voice={o.value}
              className={`relative flex min-h-[4.5rem] items-center gap-3 rounded-2xl px-4 py-3 ring-1 transition focus-within:ring-2 focus-within:ring-dv-teal ${
                on ? "bg-dv-teal-50 ring-2 ring-dv-teal" : "bg-white ring-dv-line hover:ring-dv-teal"
              }`}
            >
              <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3 text-sm font-semibold text-dv-ink">
                <input
                  type="radio"
                  name="dv-narrator-voice"
                  value={o.value}
                  checked={on}
                  onChange={() => update("narratorVoice", o.value)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ring-1 transition ${on ? "bg-dv-teal text-white ring-dv-teal" : "bg-white ring-dv-edge"}`}
                >
                  {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                </span>
                <span className="min-w-0">
                  <span className="block">{o.label}</span>
                  {on && <span className="block text-xs font-medium text-dv-teal">{v.chosen}</span>}
                </span>
              </label>
              {hasSample && (
                <button
                  type="button"
                  onClick={() => toggle(o.value)}
                  aria-pressed={isPlaying}
                  aria-label={`${isPlaying ? v.stop : v.listen}: ${o.label}`}
                  className="dv-hit inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-sm font-semibold text-dv-teal ring-1 ring-dv-line transition hover:ring-dv-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dv-teal"
                >
                  {isPlaying ? <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" /> : <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />}
                  {isPlaying ? v.stop : v.listen}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {heading?.note && (
        <p className="mt-2 text-xs leading-relaxed text-dv-body" data-voice-preview-note>
          {heading.note}
        </p>
      )}
      {sample ? (
        // Arabic and Japanese have no italics: a slanted face only distorts them.
        <p className={`mt-2 text-xs leading-relaxed text-dv-muted ${p.language === "ar" || p.language === "ja" ? "" : "italic"}`} data-voice-sample-text>
          <span lang={p.language} dir="auto">“{sample}”</span>
        </p>
      ) : (
        <p className="mt-2 text-xs text-dv-muted">{v.noSample}</p>
      )}
      {/* Settings only: a new clinic has no videos yet. */}
      {!heading && <span id="dv-narrator-help" className="mt-1.5 block text-xs font-normal text-dv-muted">{v.draftsNote}</span>}
      {/* Announces play/stop for screen readers without moving focus. */}
      <span className="sr-only" role="status" aria-live="polite">
        {playing ? `${v.listen}: ${playing === "female" ? v.femaleCard : v.maleCard}` : ""}
      </span>
      {!heading && <HelpLink locale={locale} id="narrator-voice" className="mt-1" />}
    </fieldset>
  );
}

export function LanguageField({ draft, t }: { draft: ClinicDraft; t: AppText["form"] }) {
  return (
    <label className={label}>
      {t.language}
      <select value={draft.p.language} onChange={draft.set("language")} className="dv-field">
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>{l.label}</option>
        ))}
      </select>
      {/* Italian and Portuguese: videos in that language, the app and emails in English (no app translation yet). */}
      {(draft.p.language === "it" || draft.p.language === "pt") && <span data-testid="language-english-app" className="mt-1.5 block text-xs font-normal leading-relaxed text-dv-muted">{t.languageEnglishApp}</span>}
    </label>
  );
}

export function HandleField({ draft, t }: { draft: ClinicDraft; t: AppText["form"] }) {
  return (
    <label className={label}>
      {t.handle}
      <span dir="ltr" className="relative mt-0 block">
        <span aria-hidden="true" className="pointer-events-none absolute start-4 top-1/2 mt-[3px] -translate-y-1/2 text-dv-muted [@media(pointer:coarse)]:text-base">@</span>
        <input
          value={draft.p.handle.replace(/^@/, "")}
          onChange={(e) => draft.update("handle", e.target.value.replace(/^@/, "").replace(/\s/g, ""))}
          autoCapitalize="none"
          spellCheck={false}
          className="dv-field !ps-8"
        />
      </span>
    </label>
  );
}

/** Logo upload, brand color, the logo's own colors as one-tap swatches. */
export function BrandFields({ draft, locale, showLogoPreview = false }: { draft: ClinicDraft; locale: Locale; showLogoPreview?: boolean }) {
  const t = appText(locale).form;
  const { p, colors, logoUrl, logo } = draft;
  const swatches = colors && colors.swatches.length > 0 ? colors.swatches : PRESET_COLOURS;
  const fromLogo = !!colors && colors.swatches.length > 0;
  // A white or pale logo is invisible on the white tile: it gets the dark plate the videos put behind it.
  // One rule for every logo chip in the app (lib/dentvid/logo-chip.ts): the stored plate when it is a colour,
  // else the app's dark chip. Before the logo is prepared, the colours read from it say which it is.
  const decision = draft.preview.logoFixed ?? (colors ? { treatment: colors.treatment } : null);
  const onDark = !!logoUrl && decision?.treatment === "dark";
  return (
    <div className="grid gap-5">
      <div className={label}>
        <label htmlFor="dv-logo">{t.logo}</label>
        <span className="mt-2 flex items-center gap-4">
          <span
            className={`flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl ring-1 ring-dv-line ${onDark ? "" : "bg-white"}`}
            style={onDark ? { background: logoChipBackground(decision) } : undefined}
            data-logo-tile={onDark ? "dark" : "light"}
          >
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- an object URL or a short-lived signed URL
              <img src={logoUrl} alt="" className="max-h-12 max-w-12 object-contain" />
            ) : (
              <span aria-hidden="true" className="h-6 w-6 rounded-full" style={{ background: p.brandColor }} />
            )}
          </span>
          {/* A styled picker: the native control would speak the browser's language, not the clinic's. */}
          <label htmlFor="dv-logo" className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-[0.875rem] border border-dashed border-dv-edge bg-white px-4 py-3 transition focus-within:border-dv-teal focus-within:shadow-[0_0_0_4px_rgba(15,92,92,0.14)] hover:border-dv-teal">
            <ImagePlus className="h-5 w-5 shrink-0 text-dv-teal" aria-hidden="true" />
            <span className="min-w-0 truncate text-sm font-normal text-dv-body">{logo ? logo.name : "PNG · JPG · SVG"}</span>
            {/* Any format a clinic has is turned into a PNG first (logo-prepare.ts). HEIC is left out of
                the list on purpose: iPhones then hand over a JPEG. */}
            <input
              id="dv-logo"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg"
              onChange={(e) => {
                void draft.chooseLogo(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
              className="sr-only"
            />
          </label>
        </span>
        <span className="mt-3.5 block">
          <LogoStatus {...draft.logoStatus} error={draft.logoError} />
        </span>
        {draft.savedLogo && !logo && <span className="mt-1.5 block text-xs font-normal text-dv-muted">{t.logoSaved}</span>}
      </div>

      <div className={label}>
        <label htmlFor="dv-brand-color">{t.brandColor}</label>
        <span className="mt-2 flex flex-wrap items-center gap-3">
          <span className="relative inline-flex h-11 w-11 shrink-0 overflow-hidden rounded-full ring-1 ring-black/10 shadow-sm">
            <input
              id="dv-brand-color"
              type="color"
              value={p.brandColor}
              onChange={draft.set("brandColor")}
              className="absolute -inset-2 h-[calc(100%+1rem)] w-[calc(100%+1rem)] cursor-pointer border-0 p-0"
            />
          </span>
          <span dir="ltr" className="font-mono text-sm font-normal text-dv-body">{p.brandColor}</span>
          <span className="-ms-1.5 flex flex-wrap items-center" role="group" aria-label={fromLogo ? t.logoSwatches : t.brandColor}>
            {swatches.map((c) => {
              const on = p.brandColor.toLowerCase() === c.toLowerCase();
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => draft.update("brandColor", c.toLowerCase())}
                  title={c}
                  aria-label={c}
                  aria-pressed={on}
                  // A 44 px target around a 32 px swatch (dv-hit: the whole square, not only the circle a rounded box hit-tests as).
                  className="dv-hit group flex h-11 w-11 items-center justify-center rounded-full"
                >
                  <span
                    aria-hidden="true"
                    className={`h-8 w-8 rounded-full border border-black/10 shadow-sm transition group-hover:scale-110 ${on ? "ring-2 ring-dv-teal ring-offset-2 ring-offset-white" : ""}`}
                    style={{ background: c }}
                  />
                </button>
              );
            })}
          </span>
        </span>
        {colors && <span className="mt-1.5 block text-xs font-normal text-dv-muted">{colors.suggested ? t.logoSuggested : t.logoNoColour}</span>}
      </div>

      {showLogoPreview && logoUrl && colors && (
        <LogoPreview
          src={logoUrl}
          brandColor={p.brandColor}
          colors={colors}
          accent={accentFor(p.brandColor, colors)}
          label={t.logoPreview}
          name={p.name || "—"}
          handle={p.handle || undefined}
          decision={draft.preview.logoFixed}
        />
      )}
    </div>
  );
}

type Props = { locale: Locale; initial?: Partial<ClinicProfile>; logoPath?: string | null; logoUrl?: string | null; logoQuality?: LogoQuality | null; canKeepOriginal?: boolean; submitLabel?: string };

export const SAVED_NOTE_MS = 4000;

/** The save bar sticks to the foot of the screen: unsaved changes, saving, an error, or just saved. */
export function saveBarUp(s: { dirty: boolean; busy: boolean; error: boolean; justSaved: boolean }): boolean {
  return s.dirty || s.busy || s.error || s.justSaved;
}

/**
 * Clinic settings: every field on one page, saved together. Saving stays on
 * the page and says so; the save bar sticks to the bottom of a phone screen
 * while there are unsaved changes.
 */
export function ClinicForm({ locale, initial, logoUrl, logoQuality, canKeepOriginal, submitLabel }: Props) {
  const text = appText(locale);
  const t = text.form;
  const router = useRouter();
  const draft = useClinicDraft({ locale, initial, logoUrl, logoQuality, canKeepOriginal });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // Just saved: the bar stays up for a moment to say so (it used to leave, with "Saved" far below).
  const [justSaved, setJustSaved] = useState(false);
  useEffect(() => {
    if (!justSaved) return;
    const timer = setTimeout(() => setJustSaved(false), SAVED_NOTE_MS);
    return () => clearTimeout(timer);
  }, [justSaved]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await draft.save();
      setSaved(true);
      setJustSaved(true);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const section = "dv-card p-5 sm:p-7";
  const heading = "mb-5 text-lg font-semibold text-dv-ink";
  return (
    <ValidatingForm locale={locale} onSubmit={submit} className="grid gap-6" onChange={() => setSaved(false)}>
      <section aria-labelledby="clinic-details" className={section}>
        <h2 id="clinic-details" className={heading}>{text.settings.clinicHeading}</h2>
        <ClinicDetailsFields draft={draft} locale={locale} />
      </section>
      <section aria-labelledby="clinic-brand" className={section}>
        <h2 id="clinic-brand" className={heading}>{text.settings.brandHeading}</h2>
        <BrandFields draft={draft} locale={locale} showLogoPreview />
      </section>
      {/* With unsaved changes the save button stays in reach at the bottom of the screen (phones and desktops);
          otherwise it sits quietly under the form. */}
      <div data-dv-savebar={saveBarUp({ dirty: draft.dirty, busy, error: !!error, justSaved }) ? "" : undefined} className={saveBarUp({ dirty: draft.dirty, busy, error: !!error, justSaved }) ? "sticky bottom-3 z-10 rounded-2xl bg-white/95 p-3 shadow-[var(--dv-shadow-3)] backdrop-blur sm:bottom-5 sm:p-4" : ""}>
        {error && <p className="mb-3 rounded-xl bg-[#fbeaea] px-4 py-3 text-sm text-[#8a1f1f]" role="alert">{error}</p>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="submit" disabled={busy} className="dv-btn dv-btn-primary w-full px-8 py-3 sm:w-auto">
            {busy ? t.saving : submitLabel ?? t.save}
          </button>
          <p role="status" className="text-sm text-dv-teal">
            {saved && !draft.dirty ? text.settings.saved : ""}
          </p>
        </div>
      </div>
    </ValidatingForm>
  );
}

/**
 * The clinic's country: required, with no country assumed. Empty, it says
 * what the country decides and where to write when it is not listed; chosen,
 * which advertising rules the scripts are checked against and the currency.
 */
export function CountryField({ draft, locale, label: name }: { draft: ClinicDraft; locale: Locale; label: string }) {
  const { p, set } = draft;
  const c = COUNTRY_TEXT[locale];
  // A saved country the list does not offer (an older profile) stays as it is, never replaced silently.
  const codes = p.country && !COUNTRIES.includes(p.country) ? [p.country, ...COUNTRIES] : COUNTRIES;
  const noteId = `dv-country-note`;
  const currency = dvPriceContext(p.country).currency;
  return (
    <label className={label}>
      {name}
      <select required data-field="country" value={p.country} onChange={set("country")} aria-describedby={noteId} className={`dv-field ${p.country ? "" : "text-dv-muted"}`}>
        {!p.country && (
          <option value="" disabled>
            {c.choose}
          </option>
        )}
        {codes.map((code) => (
          <option key={code} value={code} suppressHydrationWarning>
            {countryName(code, locale)}
          </option>
        ))}
      </select>
      <FieldError name="country" />
      <span id={noteId} data-country-note className="mt-1.5 block text-xs font-normal leading-relaxed text-dv-muted">
        {p.country ? (
          <>
            {fmt(ruleCountry(p.country) ? c.rules : c.generalRules, { country: countryName(p.country, locale) })}
            {locale === "ja" ? "" : " "}
            {fmt(c.currency, { currency: currency === "TRY" ? "TL" : currency })}
          </>
        ) : (
          c.prompt
        )}
      </span>
    </label>
  );
}
