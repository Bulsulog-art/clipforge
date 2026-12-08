"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import type { Locale } from "@/content/dentvideo";
import { PRACTICE_TEXT, secondLanguageName } from "@/content/dentvideo-practice";
import { PANEL_NOTES } from "@/content/dentvideo-panel-notes";
import { secondLanguageChoices } from "@/lib/dentvid/entitlements";

/** Save the clinic's second language (api/dentvideo/second-language). Throws on failure. */
export async function saveSecondLanguage(language: string | null): Promise<void> {
  const res = await fetch("/api/dentvideo/second-language", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ language }),
  });
  if (!res.ok) throw new Error(`second language: ${res.status}`);
}

/** A list entry starts with a capital ("Inglés", "Angielski"), as the other menus do. */
const capitalized = (locale: Locale, name: string) => name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);

/** The offered second languages for videos in `primary`, as <option>s named in the reader's language. */
export function SecondLanguageOptions({ locale, primary, none }: { locale: Locale; primary: string; none: string }) {
  return (
    <>
      <option value="">{none}</option>
      {secondLanguageChoices(primary).map((code) => (
        <option key={code} value={code}>
          {capitalized(locale, secondLanguageName(locale, code))}
        </option>
      ))}
    </>
  );
}

/**
 * Settings → Second language (Practice): every weekly video is also made in it
 * (lib/dentvid/entitlements.ts). Saved on its own, so the clinic form never overwrites it; with a
 * "Save" above it already, the button here names what it saves ("Save second language").
 */
export function SecondLanguageSettings({ locale, primary, initial }: { locale: Locale; primary: string; initial?: string | null }) {
  const t = PRACTICE_TEXT[locale];
  const [value, setValue] = useState(initial ?? "");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  async function save() {
    setState("saving");
    try {
      await saveSecondLanguage(value || null);
      setState("saved");
    } catch {
      setState("failed");
    }
  }
  return (
    <section aria-labelledby="dv-second-language" data-section="second-language">
      <h2 id="dv-second-language" className="text-xl font-semibold text-dv-ink">{t.title}</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-dv-muted">{t.lead}</p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="block text-sm font-medium text-dv-ink sm:w-72">
          {t.label}
          <select
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setState("idle");
            }}
            className="dv-field mt-1.5"
            data-field="secondLanguage"
          >
            <SecondLanguageOptions locale={locale} primary={primary} none={t.none} />
          </select>
        </label>
        <button type="button" onClick={save} disabled={state === "saving"} className="dv-btn dv-btn-secondary px-5 py-3 !text-dv-teal">
          {state === "saving" && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {state === "saving" ? t.saving : PANEL_NOTES[locale].saveSecondLanguage}
        </button>
      </div>
      <p role="status" className={`mt-2 text-sm ${state === "failed" ? "text-[#8a1f1f]" : "text-dv-muted"}`}>
        {state === "saved" ? t.saved : state === "failed" ? t.failed : ""}
      </p>
    </section>
  );
}
