import type { ChangePreset, PresetAvailability } from "@/content/dentvideo-change-presets-list";

/** A choice this video cannot take: "Other voice" without narration, "Different photos" with nothing else in the library. Absent availability: offered, the server decides. */
export function presetOff(preset: ChangePreset, available: PresetAvailability | undefined): boolean {
  return (preset === "voice" || preset === "photos") && available?.[preset] === false;
}
