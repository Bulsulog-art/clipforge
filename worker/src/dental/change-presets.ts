import type { NarratorGender } from "./elevenlabs.js";

/**
 * The one-tap choices next to a change request's note (web: the change form;
 * table dentvid_change_requests.presets, migration 0041):
 *
 *   shorter  a fixed instruction in the same rewrite the note goes into
 *   calmer   a fixed instruction in the same rewrite the note goes into
 *   voice    the clinic's other narrator (female ↔ male) for this video only:
 *            code picks it, no model is asked
 *   photos   other library photos (backgrounds/suggest.ts otherBackgrounds):
 *            code picks them, no model is asked
 *
 * Any mix, with or without a note, is ONE change: one row, one spend-guard
 * reservation, one rewrite at most. Only voice and photos without a note or a
 * text choice skip the rewrite altogether (dentvid/jobs.ts): the words the
 * dentist already approved of stay word for word and are re-voiced.
 *
 * The web keeps the same list (web/src/content/dentvideo-change-presets.ts);
 * change-presets.test.ts reads both.
 */
export const CHANGE_PRESETS = ["shorter", "calmer", "voice", "photos"] as const;
export type ChangePreset = (typeof CHANGE_PRESETS)[number];

/** The stored choices, known ones only, each once, in the list's order. Anything else (an old row, a typo) is ignored. */
export function parsePresets(raw: unknown): ChangePreset[] {
  if (!Array.isArray(raw)) return [];
  return CHANGE_PRESETS.filter((p) => raw.includes(p));
}

/** Choices that change the words: they go into the rewrite, like the note. */
export const TEXT_PRESETS: readonly ChangePreset[] = ["shorter", "calmer"];

/**
 * What the writer is told for each text choice. Fixed English instructions,
 * inside the same brief as the note and under the same rules: nothing here
 * can loosen a rule, and the result passes every review a new video does.
 */
export const PRESET_BRIEF: Record<"shorter" | "calmer", string> = {
  shorter:
    "Make the video shorter: about a quarter less narration and, where the story allows, one answer scene fewer (keep the hook, at least two answer scenes and the cta). Keep the takeaway and the most useful concrete detail; cut what repeats, announces or could be in any video.",
  calmer:
    "Make the tone calmer: gentle, unhurried sentences that reassure, no exclamation marks, no dramatic or alarming words, nothing urgent. The facts, the advice and any warning sign stay exactly as they are, only said more calmly.",
};

/** The same instructions for the narrator, which rewrites the spoken text from the screen. */
export const PRESET_NARRATION: Record<"shorter" | "calmer", string> = {
  shorter: "the clinic asked for a shorter video: say the same takeaway with about a quarter fewer words, and fit the shorter screen",
  calmer: "the clinic asked for a calmer tone: gentle, unhurried and reassuring, no exclamation marks, nothing urgent; the facts and any warning sign stay",
};

export function textPresets(presets: readonly ChangePreset[] | undefined): ("shorter" | "calmer")[] {
  return (presets ?? []).filter((p): p is "shorter" | "calmer" => TEXT_PRESETS.includes(p));
}

/**
 * Does the change ask for different words: a note, or "shorter" / "calmer"?
 * A change of voice or photos alone does not (dentvid/jobs.ts then re-voices
 * the stored script without a rewrite).
 */
export function rewriteAsked(change: { note: string; presets?: readonly ChangePreset[] } | undefined): boolean {
  return !!change && (!!change.note.trim() || textPresets(change.presets).length > 0);
}

/** The narrator a stored video was voiced by, from its plan's voice label (voice.ts OPENAI_NARRATOR, VOICE_SWAP). */
export function narratorOfLabel(label: unknown): NarratorGender | undefined {
  if (label === "nova" || label === "shimmer") return "female";
  if (label === "onyx" || label === "echo") return "male";
  return undefined;
}

/** The other narrator: what "Other voice" switches this one video to. */
export function otherNarrator(current: NarratorGender): NarratorGender {
  return current === "male" ? "female" : "male";
}
