import { z } from "zod";
import { CHANGE_PRESETS, type ChangePreset, type PresetAvailability } from "@/content/dentvideo-change-presets";
import { chosenPhotoIds } from "./backgrounds";
import { otherBackgrounds, shownPhotos } from "./backgrounds/suggest";

/**
 * The one-tap choices on a change request, server side (content/dentvideo-change-presets.ts
 * has the list and the words; the worker does the work: worker/src/dental/change-presets.ts).
 */

/** The request body's choices: known ones only, at most the whole list. Absent means none. */
export const presetsSchema = z.array(z.enum(CHANGE_PRESETS)).max(CHANGE_PRESETS.length).optional();

/** Each choice once, in the list's order, whatever order the app sent them in. */
export function orderedPresets(chosen: readonly ChangePreset[] | undefined): ChangePreset[] {
  return CHANGE_PRESETS.filter((p) => chosen?.includes(p));
}

type StoredVideo = {
  id?: string;
  kind?: string;
  plan?: unknown;
  topic?: { title?: string; question?: string; hook?: string; service?: string } | null;
};

/**
 * Which choices can apply to one stored video. "Other voice" needs a narration
 * to re-voice; "Different photos" needs at least one library photo that fits
 * and that the video does not show yet, picked by the same function and the same
 * earlier photos (plan.shownPhotos) the worker uses (backgrounds/suggest.ts otherBackgrounds). "Shorter" and "Calmer tone"
 * always apply. Never throws: an unreadable plan turns both off.
 */
export function presetAvailability(r: StoredVideo): PresetAvailability {
  if (r.kind !== "generated" || !r.plan || typeof r.plan !== "object") return { voice: false, photos: false };
  const plan = r.plan as { voiceover?: { text?: unknown }; scenes?: unknown; backgrounds?: unknown; title?: string };
  const voice = typeof plan.voiceover?.text === "string" && plan.voiceover.text.trim().length > 0;
  let photos = false;
  try {
    const t = r.topic ?? {};
    const scenes = Array.isArray(plan.scenes) ? (plan.scenes as { seconds?: unknown }[]) : [];
    const seconds = scenes.reduce((sum, s) => sum + (typeof s?.seconds === "number" ? s.seconds : 0), 0) || 30;
    const input = { plan: plan as { title?: string; scenes?: unknown[]; voiceover?: { text?: string } }, topic: `${t.title ?? ""} . ${t.question ?? ""} . ${t.hook ?? ""}`, service: t.service };
    photos = otherBackgrounds(input, chosenPhotoIds(plan), seconds, r.id, undefined, shownPhotos(plan)).length > 0;
  } catch {
    photos = false;
  }
  return { voice, photos };
}
