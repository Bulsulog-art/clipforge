// GENERATED from worker/src/remotion/clinical/photos.ts by scripts/sync-remotion.mjs — do not edit here.
// Edit the worker file and re-run the script; web/src/remotion/sync.test.ts checks they match.
/**
 * The photos the clinical house look may draw, and how each is framed.
 *
 * The Pexels photos that have a 2K file (1620x2880): the library's 14
 * (backgrounds.ts PHOTOS_2K, the same 9:16 window as the 1080 file) minus
 * cleaning-42 (instruments on black), and since 2026-12-10 the topic photos
 * that only this look draws (backgrounds.ts CLINICAL_PHOTOS_2K,
 * scripts/dentvideo-backgrounds/pexels.v4.json): aligners, whitening and shade
 * guides, implant models and X-rays, people brushing. The generated 1080 stills
 * (cups, plants, shells) are not used at all: they have no larger source and
 * read as generic stock.
 *
 * Each photo has a focal point and a subject box (fractions of the 2K file,
 * set by eye from the contact sheet, 2026-12-10) and its mean luma per
 * vertical quarter, so a layout can:
 *   - frame it two ways: `wide` (the whole 9:16 window) and `tight` (about
 *     1.15x in, around the subject): two shots per photo, never the same
 *     shot twice in one video;
 *   - put text where the subject is not (layout A card top or bottom);
 *   - apply neutral levels only where the shown area is dark (< 150/255).
 *
 * Every drawn size keeps within MAX_SOURCE_UPSCALE (1.1 device px per source
 * px at the 1440x2560 output), push included. Browser-safe, pure.
 */

export type Box = { x0: number; y0: number; x1: number; y1: number };
export type PhotoMeta = {
  id: string;
  /** Where the eye goes, as fractions of the file. */
  focal: { x: number; y: number };
  subject: Box;
  /** Mean luma (0-255) of each vertical quarter of the file, top to bottom. */
  quarters: [number, number, number, number];
  /** A stock photo of a real practice's treatment room: never behind the sign-off (KM-67, KM-97). */
  room?: boolean;
  /**
   * An identifiable person. Never behind the clinic's name and logo: the Pexels
   * licence forbids implying that a person on the image endorses a product, and a
   * stranger under the clinic's sign-off reads as its patient (KM-208).
   */
  person?: boolean;
  /** A photo with one clear subject that may open a video (no blank wall, KM-208). */
  hook?: boolean;
};

export const SOURCE = { width: 1620, height: 2880 } as const;
/** Device px per authored px in a DentVideo render (resolution.ts dentvidOutputScale: 1440/1080). */
export const OUTPUT_SCALE = 4 / 3;
/** The most a source may be enlarged (resolution.ts MAX_SOURCE_UPSCALE). */
export const MAX_UPSCALE = 1.1;
/** The slow push over a scene. */
export const PUSH = { from: 1.0, to: 1.06 } as const;
/** How much tighter the tight shot is than the wide one. */
export const TIGHT_ZOOM = 1.15;
/** Under this mean luma (0-255) the shown area gets neutral levels. */
export const LEVELS_BELOW = 150;

export const PHOTO_META: readonly PhotoMeta[] = [
  { id: "cleaning-40", focal: { x: 0.6, y: 0.7 }, subject: { x0: 0.05, y0: 0.42, x1: 1, y1: 1 }, quarters: [113, 93, 184, 222] },
  { id: "cleaning-41", focal: { x: 0.45, y: 0.72 }, subject: { x0: 0.25, y0: 0.5, x1: 0.65, y1: 1 }, quarters: [213, 215, 209, 200] },
  { id: "clinic-40", focal: { x: 0.5, y: 0.55 }, subject: { x0: 0.2, y0: 0.3, x1: 0.85, y1: 1 }, quarters: [233, 206, 146, 125], room: true },
  { id: "clinic-41", focal: { x: 0.45, y: 0.72 }, subject: { x0: 0.25, y0: 0.6, x1: 0.65, y1: 0.95 }, quarters: [219, 236, 187, 117], room: true },
  { id: "clinic-42", focal: { x: 0.45, y: 0.6 }, subject: { x0: 0, y0: 0.25, x1: 0.8, y1: 1 }, quarters: [232, 202, 129, 117], room: true },
  { id: "clinic-43", focal: { x: 0.5, y: 0.6 }, subject: { x0: 0.05, y0: 0.35, x1: 0.95, y1: 0.95 }, quarters: [229, 207, 124, 97], room: true },
  { id: "clinic-44", focal: { x: 0.65, y: 0.68 }, subject: { x0: 0, y0: 0.45, x1: 1, y1: 0.95 }, quarters: [224, 215, 196, 182] },
  { id: "clinic-46", focal: { x: 0.35, y: 0.7 }, subject: { x0: 0, y0: 0.3, x1: 0.75, y1: 1 }, quarters: [185, 174, 128, 185] },
  { id: "hygiene-42", focal: { x: 0.5, y: 0.68 }, subject: { x0: 0.22, y0: 0.5, x1: 0.75, y1: 0.9 }, quarters: [211, 206, 198, 198] },
  { id: "hygiene-43", focal: { x: 0.6, y: 0.4 }, subject: { x0: 0.25, y0: 0, x1: 1, y1: 1 }, quarters: [189, 181, 183, 178] },
  { id: "hygiene-44", focal: { x: 0.65, y: 0.72 }, subject: { x0: 0.4, y0: 0.6, x1: 1, y1: 0.85 }, quarters: [201, 199, 197, 193] },
  { id: "hygiene-45", focal: { x: 0.55, y: 0.7 }, subject: { x0: 0.3, y0: 0.6, x1: 1, y1: 0.8 }, quarters: [206, 205, 181, 211] },
  { id: "hygiene-46", focal: { x: 0.5, y: 0.55 }, subject: { x0: 0.2, y0: 0.25, x1: 0.8, y1: 0.85 }, quarters: [210, 200, 186, 181] },
  // Topic photos (pexels.v4.json), framed by eye from the 2K files on 2026-12-10.
  { id: "hygiene-47", focal: { x: 0.55, y: 0.33 }, subject: { x0: 0, y0: 0.05, x1: 1, y1: 0.72 }, quarters: [166, 171, 145, 213], person: true },
  { id: "hygiene-48", focal: { x: 0.5, y: 0.3 }, subject: { x0: 0, y0: 0, x1: 1, y1: 0.55 }, quarters: [139, 115, 179, 192], person: true, hook: true },
  { id: "hygiene-49", focal: { x: 0.52, y: 0.32 }, subject: { x0: 0.15, y0: 0.2, x1: 0.9, y1: 0.75 }, quarters: [186, 155, 136, 154], person: true },
  { id: "aligners-40", focal: { x: 0.4, y: 0.44 }, subject: { x0: 0, y0: 0.36, x1: 0.85, y1: 0.54 }, quarters: [98, 93, 111, 92], person: true },
  { id: "aligners-41", focal: { x: 0.5, y: 0.32 }, subject: { x0: 0.15, y0: 0.14, x1: 0.95, y1: 0.6 }, quarters: [218, 172, 106, 98], person: true, hook: true },
  { id: "aligners-42", focal: { x: 0.45, y: 0.55 }, subject: { x0: 0, y0: 0.3, x1: 0.95, y1: 0.85 }, quarters: [117, 106, 149, 48] },
  { id: "whitening-40", focal: { x: 0.5, y: 0.46 }, subject: { x0: 0, y0: 0.3, x1: 1, y1: 0.62 }, quarters: [149, 134, 140, 132], person: true, hook: true },
  { id: "whitening-41", focal: { x: 0.4, y: 0.42 }, subject: { x0: 0, y0: 0.05, x1: 1, y1: 0.9 }, quarters: [159, 168, 137, 102], person: true, hook: true },
  { id: "whitening-42", focal: { x: 0.5, y: 0.6 }, subject: { x0: 0, y0: 0.5, x1: 1, y1: 0.72 }, quarters: [221, 223, 198, 184] },
  { id: "whitening-43", focal: { x: 0.45, y: 0.42 }, subject: { x0: 0.1, y0: 0.22, x1: 1, y1: 0.75 }, quarters: [109, 150, 124, 162], person: true },
  { id: "implants-40", focal: { x: 0.5, y: 0.48 }, subject: { x0: 0.15, y0: 0.32, x1: 0.9, y1: 0.66 }, quarters: [203, 197, 176, 190], hook: true },
  { id: "implants-41", focal: { x: 0.5, y: 0.48 }, subject: { x0: 0, y0: 0.3, x1: 1, y1: 0.7 }, quarters: [206, 191, 162, 182] },
  { id: "implants-42", focal: { x: 0.55, y: 0.38 }, subject: { x0: 0.2, y0: 0.15, x1: 1, y1: 0.75 }, quarters: [214, 118, 125, 100], person: true },
  { id: "implants-43", focal: { x: 0.5, y: 0.4 }, subject: { x0: 0, y0: 0.13, x1: 1, y1: 0.8 }, quarters: [181, 164, 175, 120], person: true },
];

const META = new Map(PHOTO_META.map((p) => [p.id, p]));
/** Never drawn by the clinical look (instruments on black). */
export const EXCLUDED = new Set(["cleaning-42"]);

export function photoId(src: string): string | undefined {
  return /(?:^|\/)([a-z]+-\d{2})\.jpg$/.exec(src)?.[1];
}

export function metaOf(src: string): PhotoMeta | undefined {
  const id = photoId(src);
  return id ? META.get(id) : undefined;
}

export type Topic = "brushing" | "cleaning" | "whitening" | "aligners" | "implant" | "general";

/**
 * Photos per topic, in preference order: the first is the hook photo. Each topic
 * has its own photos (2026-12-10 review: the same handpiece photo was in all four
 * samples, and no aligner or whitening photo in theirs). hygiene-45 (a brush with
 * toothpaste on it) is in no pool: it contradicted "skip toothpaste" (KM-207).
 */
export const TOPIC_PHOTOS: Record<Topic | "end", string[]> = {
  brushing: ["hygiene-48", "hygiene-47", "hygiene-49", "hygiene-43", "hygiene-46", "hygiene-42", "hygiene-44"],
  cleaning: ["cleaning-41", "cleaning-40", "clinic-44", "clinic-46"],
  whitening: ["whitening-40", "whitening-41", "whitening-43", "whitening-42"],
  aligners: ["aligners-41", "aligners-40", "aligners-42"],
  implant: ["implants-40", "implants-42", "implants-43", "implants-41"],
  general: ["cleaning-41", "clinic-44", "hygiene-46", "clinic-46"],
  // The spec suggests clinic-40..43 here; those are stock treatment rooms, and a
  // room behind the clinic's own name and logo presents another practice as theirs
  // (KM-67). The end card uses an object photo, never a room or a person (KM-208):
  // the topic's own first (TOPIC_END), then these.
  end: ["clinic-44", "cleaning-41", "hygiene-46", "clinic-46"],
};

/** The end-card photo of each topic: its subject, without a person or a room. */
export const TOPIC_END: Partial<Record<Topic, string>> = {
  brushing: "hygiene-43",
  whitening: "whitening-42",
  aligners: "aligners-42",
  implant: "implants-41",
};

/** May this photo sit behind the clinic's name and logo? Never a stock room or a person (KM-67, KM-208). */
export function endCardSafe(id: string): boolean {
  const m = META.get(id);
  return !!m && !m.room && !m.person;
}

export type Shot = { photo: string; crop: "wide" | "tight" };

/**
 * The shots a video may use, in order: the plan's own photos that the clinical look
 * allows, then the topic's pool (or the topic's pool first, with `topicFirst`, for
 * any topic but "general"); each photo as a wide and a tight shot.
 */
export function shotPool(planPhotos: string[], topic: Topic, topicFirst = false): Shot[] {
  const ids: string[] = [];
  const pool = TOPIC_PHOTOS[topic].filter((id) => META.has(id) && !EXCLUDED.has(id));
  if (topicFirst && topic !== "general") ids.push(...pool);
  for (const src of planPhotos) {
    const id = photoId(src);
    if (id && META.has(id) && !EXCLUDED.has(id) && !ids.includes(id)) ids.push(id);
  }
  for (const id of pool) if (!ids.includes(id)) ids.push(id);
  return ids.flatMap((photo) => [
    { photo, crop: "wide" as const },
    { photo, crop: "tight" as const },
  ]);
}

// MARK: - Framing

export type Frame = { width: number; height: number; left: number; top: number; zoom: number };

/**
 * Where the image goes inside a window of `w` x `h` authored px: covered,
 * zoomed by `crop` and the push, centred on the focal point, never leaving a
 * gap. `progress` 0..1 runs the push over the scene.
 */
export function frameIn(w: number, h: number, meta: Pick<PhotoMeta, "focal">, crop: Shot["crop"], progress = 0): Frame {
  const cover = Math.max(w / SOURCE.width, h / SOURCE.height);
  const base = crop === "tight" ? TIGHT_ZOOM : 1;
  const push = PUSH.from + (PUSH.to - PUSH.from) * Math.min(1, Math.max(0, progress));
  const zoom = Math.min(base * push, maxZoom(w, h));
  const width = SOURCE.width * cover * zoom;
  const height = SOURCE.height * cover * zoom;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  return {
    width,
    height,
    left: clamp(w / 2 - meta.focal.x * width, w - width, 0),
    top: clamp(h / 2 - meta.focal.y * height, h - height, 0),
    zoom,
  };
}

/** The largest zoom (over cover) that keeps the source within MAX_UPSCALE device px per source px. */
export function maxZoom(w: number, h: number): number {
  const cover = Math.max(w / SOURCE.width, h / SOURCE.height);
  return MAX_UPSCALE / (cover * OUTPUT_SCALE);
}

/** Device px per source px of a frame (the KM-195 measure). */
export function upscaleOf(f: Frame): number {
  return (f.width / SOURCE.width) * OUTPUT_SCALE;
}

/** Mean luma of the file's rows that a frame shows in its window. */
export function shownLuma(meta: Pick<PhotoMeta, "quarters">, f: Frame, h: number): number {
  const y0 = -f.top / f.height;
  const y1 = (h - f.top) / f.height;
  let sum = 0;
  let weight = 0;
  meta.quarters.forEach((q, i) => {
    const a = Math.max(y0, i / 4);
    const b = Math.min(y1, (i + 1) / 4);
    if (b > a) {
      sum += q * (b - a);
      weight += b - a;
    }
  });
  return weight ? sum / weight : 255;
}

/**
 * Neutral levels: a plain brightness gain (no hue shift, no wash, no blur) for
 * a shown area that averages under LEVELS_BELOW, at most 1.35. 1 otherwise.
 */
export function levelsGain(luma: number): number {
  if (luma >= LEVELS_BELOW) return 1;
  return Math.min(1.35, Math.round((LEVELS_BELOW / Math.max(1, luma)) * 100) / 100);
}

/** True when the subject sits mostly in the lower part of the frame (text goes on top then). */
export function subjectLow(meta: Pick<PhotoMeta, "subject">): boolean {
  return (meta.subject.y0 + meta.subject.y1) / 2 > 0.6;
}
