/**
 * The one-tap choices next to a change request's note, in the order they are
 * shown and stored (worker dental/change-presets.ts keeps the same list; its
 * test reads this line). The words are in dentvideo-change-presets.ts.
 */
export const CHANGE_PRESETS = ["shorter", "calmer", "voice", "photos"] as const;
export type ChangePreset = (typeof CHANGE_PRESETS)[number];

/** Which choices can apply to one video: a video without narration has no other voice, and the library may have no other photo that fits. */
export type PresetAvailability = { voice: boolean; photos: boolean };
