"use client";

import { Check } from "lucide-react";
import { CHANGE_PRESETS, presetText, type ChangePreset, type PresetAvailability } from "@/content/dentvideo-change-presets";
import { presetOff } from "@/lib/dentvid/preset-off";

/**
 * The four one-tap choices of the change form, with the note's label under
 * them. A chunk of its own (React.lazy in clinic-requests.tsx, fetched once the
 * page settles), so their words in eight languages stay out of the app's first
 * bundle; until it arrives the form shows the note's own label.
 */
export function ChangePresets({
  locale,
  id,
  chosen,
  available,
  busy,
  onToggle,
  noteLabel,
}: {
  locale: string;
  /** The form's useId(): the note is `${id}-note`. */
  id: string;
  chosen: readonly ChangePreset[];
  available?: PresetAvailability;
  busy: boolean;
  onToggle: (preset: ChangePreset) => void;
  /** The note's label when no choice is made ("Your note"). */
  noteLabel: string;
}) {
  const p = presetText(locale);
  const offReasons = (["voice", "photos"] as const).filter((x) => presetOff(x, available));
  return (
    <>
      <fieldset className="mt-3" aria-describedby={`${id}-presets-hint${offReasons.length ? ` ${id}-presets-off` : ""}`}>
        <legend className="text-sm font-medium text-dv-ink">{p.legend}</legend>
        <p id={`${id}-presets-hint`} className="text-xs text-dv-muted">
          {p.hint}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {CHANGE_PRESETS.map((preset) => {
            const off = presetOff(preset, available);
            const on = chosen.includes(preset) && !off;
            return (
              <button
                key={preset}
                type="button"
                aria-pressed={on}
                disabled={off || busy}
                data-preset={preset}
                onClick={() => onToggle(preset)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-medium ring-1 ring-inset transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  on ? "bg-dv-teal text-white ring-dv-teal" : "bg-white text-dv-ink ring-dv-line hover:bg-dv-sand"
                }`}
              >
                {on && <Check className="h-4 w-4" aria-hidden="true" />}
                {p.chips[preset]}
              </button>
            );
          })}
        </div>
        {offReasons.length > 0 && (
          <ul id={`${id}-presets-off`} className="mt-2 space-y-1 text-xs text-dv-muted">
            {offReasons.map((x) => (
              <li key={x}>{p.off[x]}</li>
            ))}
          </ul>
        )}
      </fieldset>
      <label htmlFor={`${id}-note`} className="mt-3 block text-sm font-medium text-dv-ink">
        {chosen.length ? p.noteOptional : noteLabel}
      </label>
    </>
  );
}

/** Under the note while "Different photos" is not chosen: a change keeps the video's photos. */
export function PhotosKept({ locale }: { locale: string }) {
  return <p className="mt-1 text-xs text-dv-muted">{presetText(locale).photosKept}</p>;
}
