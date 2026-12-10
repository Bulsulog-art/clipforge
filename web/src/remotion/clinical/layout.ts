// GENERATED from worker/src/remotion/clinical/layout.ts by scripts/sync-remotion.mjs — do not edit here.
// Edit the worker file and re-run the script; web/src/remotion/sync.test.ts checks they match.
import type { Scene, ScenePlan } from "../scene-plan";
import { FPS } from "../scene-plan";
import { layoutUnits } from "../script";
import { endCardSafe, frameIn, metaOf, photoId, shotPool, TOPIC_END, TOPIC_PHOTOS, type PhotoMeta, type Shot, type Topic } from "./photos";
import { archZones, bare, detectTopic, diagramAllowed, diagramFor, eyebrowFor, keywordIndex, sceneText, caps, type ArchZone, type DiagramId } from "./topic";

/**
 * The clinical house look's layout plan: pure numbers, decided once per video
 * from the scene plan, so tests can hold every rule of the spec without
 * rendering a frame (docs/QUALITY.md, "Video quality v2").
 *
 * Authored at 1080x1920 (rendered at 4/3: 1440x2560).
 */

/** Text and logo stay inside this box (theme.ts SAFE_ZONES at 1080x1920). */
export const SAFE = { x0: 81, x1: 956, y0: 253, y1: 1494 } as const;
export const SAFE_WIDTH = SAFE.x1 - SAFE.x0;

export const DISPLAY_FONT = '"Inter Display", "Inter", "Helvetica Neue", Arial, sans-serif';
export const BODY_FONT = '"Inter", "Helvetica Neue", Helvetica, Arial, sans-serif';

/** Type roles, px at 1080 wide. Nothing is set below MIN_TEXT. */
export const T = {
  hook: { size: 104, weight: 800, lh: 1.06, maxLines: 4, font: DISPLAY_FONT },
  statement: { size: 92, weight: 800, lh: 1.08, maxLines: 4, font: DISPLAY_FONT },
  item: { size: 76, weight: 800, lh: 1.08, maxLines: 2, font: DISPLAY_FONT },
  eyebrow: { size: 44, weight: 700, lh: 1.2, maxLines: 1, font: BODY_FONT, tracking: 0.08 },
  chip: { size: 92, digit: 52 },
  cta: { size: 58, weight: 600, lh: 1.25, maxLines: 4, font: BODY_FONT },
  button: { size: 54, weight: 800, lh: 1.1, maxLines: 1, font: DISPLAY_FONT },
  contact: { size: 46, weight: 600, lh: 1.2, maxLines: 1, font: BODY_FONT },
  pill: { size: 38, weight: 700, lh: 1.2, maxLines: 1, font: BODY_FONT },
  name: { size: 78, weight: 800, lh: 1.06, maxLines: 2, font: DISPLAY_FONT },
  caption: { size: 60, weight: 600, lh: 1.2, maxLines: 2, font: BODY_FONT },
} as const;
export const MIN_TEXT = 38;
/** fitText never goes below this share of a role's size; past it the line is shortened at review. */
export const FIT_FLOOR = 0.8;

/** Glyph overhang past the line box, in em, for Inter (ascent 0.969 + descent 0.242 = 1.211 em of ink box). */
export function overhang(lh: number): number {
  return Math.max(0, (1.211 - lh) / 2);
}

// MARK: - Measured line breaks

export type Measure = (text: string, size: number, weight: number, font: string) => number;

/** A generous estimate for tests and for a measure-less environment: 0.58 em per Latin glyph at ExtraBold. */
export const estimateMeasure: Measure = (text, size, weight) => {
  let w = 0;
  for (const ch of text) w += /[　-鿿＀-￯]/.test(ch) ? 1 : ch === " " ? 0.28 : /[iljtf.,:;'!|]/.test(ch) ? 0.32 : /[mwMW]/.test(ch) ? 0.86 : 0.58;
  return w * size * (weight >= 700 ? 1 : 0.94);
};

export type Fitted = { size: number; lines: string[]; widths: number[]; overflow: boolean };

/**
 * Breaks `text` into at most `maxLines` lines no wider than `width`, measured,
 * balanced (the narrowest width that keeps the same number of lines), shrinking
 * the size in 2 px steps down to FIT_FLOOR of `size`. `overflow` is true when
 * even the floor does not fit: the composition reports it (DV-QA) and the line
 * goes back to review.
 */
export function fitLines(
  text: string,
  role: { size: number; weight: number; maxLines: number; font: string },
  width: number,
  measure: Measure = estimateMeasure,
): Fitted {
  const { units, spaced } = layoutUnits(text);
  const join = spaced ? " " : "";
  const floor = Math.max(MIN_TEXT, Math.ceil(role.size * FIT_FLOOR));
  let last: Fitted | undefined;
  for (let size = role.size; size >= floor; size -= 2) {
    const m = (s: string) => measure(s, size, role.weight, role.font);
    const greedy = breakGreedy(units, join, width, m);
    const lines = balance(units, join, greedy.length, width, m);
    const widths = lines.map(m);
    const fits = lines.length <= role.maxLines && widths.every((w) => w <= width + 0.5);
    last = { size, lines, widths, overflow: !fits };
    if (fits) return last;
  }
  return last!;
}

function breakGreedy(units: string[], join: string, width: number, m: (s: string) => number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const u of units) {
    const next = cur ? cur + join + u : u;
    if (cur && m(next) > width) {
      lines.push(cur);
      cur = u;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** The narrowest limit that still breaks into `n` lines: even lines instead of a full one and a stray word. */
function balance(units: string[], join: string, n: number, width: number, m: (s: string) => number): string[] {
  if (n <= 1) return breakGreedy(units, join, width, m);
  let lo = width * 0.4;
  let hi = width;
  let best = breakGreedy(units, join, width, m);
  for (let k = 0; k < 14; k++) {
    const mid = (lo + hi) / 2;
    const lines = breakGreedy(units, join, mid, m);
    if (lines.length <= n && lines.every((l) => m(l) <= mid || l.indexOf(join) < 0)) {
      best = lines;
      hi = mid;
    } else lo = mid;
  }
  return best;
}

/** Height of a block of lines, line boxes only. */
export function blockHeight(lines: number, size: number, lh: number): number {
  return lines * size * lh;
}

export type Rect = { x0: number; y0: number; x1: number; y1: number; what: string };

/** The ink box of a block (descenders and accents included). */
export function inkBox(x: number, y: number, widths: number[], size: number, lh: number, what: string): Rect {
  const o = overhang(lh) * size;
  return { x0: x, y0: y - o, x1: x + Math.max(0, ...widths), y1: y + blockHeight(widths.length, size, lh) + o, what };
}

/** Text boxes that leave the safe area (spec section 2: descenders included). */
export function outsideSafe(rects: Rect[]): Rect[] {
  return rects.filter((r) => r.x0 < SAFE.x0 - 0.5 || r.x1 > SAFE.x1 + 0.5 || r.y0 < SAFE.y0 - 0.5 || r.y1 > SAFE.y1 + 0.5);
}

// MARK: - Motion (30 fps)

export const MOTION = {
  /** Each line rises this far as it fades in, over `lineIn` frames, `stagger` frames apart. */
  rise: 24,
  lineIn: 9,
  stagger: 4,
  /** A card or sheet is solid within this many frames: a slow fade read as the photo
   *  showing through a ghost box for a third of a second after every cut (KM-213). */
  boxIn: 4,
  /** Outgoing text fades and lifts this far over the last `out` frames before a cut. */
  lift: 16,
  out: 6,
  /** Frames the last line holds, landed, before the text leaves. */
  hold: 12,
  /** A diagram badge pops in over this many frames. */
  badge: 8,
  /** The keyword underline wipes in over this many frames. */
  wipe: 10,
  /** Without word timings the highlight starts this long after its line landed. */
  fallbackDelay: 12,
} as const;

/** Opacity and offset of line `i` of a block whose first line starts at `from`. */
/** Opacity and lift of a card or sheet box entering at `from` (KM-213). */
export function boxIn(frame: number, from = 0): { opacity: number; y: number } {
  const t = Math.min(1, Math.max(0, (frame - from) / MOTION.boxIn));
  const e = 1 - (1 - t) ** 3;
  return { opacity: e, y: (1 - e) * MOTION.rise };
}

export function lineIn(frame: number, i: number, from: number): { opacity: number; y: number } {
  const t = Math.min(1, Math.max(0, (frame - from - i * MOTION.stagger) / MOTION.lineIn));
  const e = 1 - (1 - t) ** 3;
  return { opacity: e, y: (1 - e) * MOTION.rise };
}

/**
 * Text opacity and lift for the scene's own exit. The text holds, fully there,
 * up to the hard cut and leaves with its scene: never two text sets at once,
 * and never a frame of photo and empty card before a cut. (Until 2026-12-10 it
 * faded out over the last 6 frames, which left blank or half-faded frames
 * before every cut: KM-209.) `frame`, `duration` and `last` stay in the
 * signature so a later exit move has one place to go.
 */
export function textOut(_frame: number, _duration: number, _last: boolean): { opacity: number; y: number } {
  return { opacity: 1, y: 0 };
}

// MARK: - The plan

export type Layout = "card" | "split" | "diagram" | "end" | "footage";
export type Highlight = "underline" | "tint";

export type ClinicalScene = {
  index: number;
  kind: Scene["kind"];
  layout: Layout;
  /** Photo (staged src) and how it is framed; absent for footage (and when no photo could be staged). */
  shot?: { src: string; crop: Shot["crop"] };
  /** Card over photo: the card sits at the bottom of the text zone, or at its top when the subject is low. */
  cardAt?: "top" | "bottom";
  diagram?: DiagramId;
  zones?: (ArchZone | undefined)[];
  eyebrow?: string;
  /** Index of the highlighted word in the scene's main line. */
  keyword?: number;
  /** Frame (scene-relative) the highlight starts, and where that came from. */
  highlightAt?: number;
  highlightFrom?: "voice" | "fallback";
  /** Frame (scene-relative) each list item / compare side arrives. */
  itemsAt?: number[];
  from: number;
  frames: number;
};

export type ClinicalPlan = {
  topic: Topic;
  highlight: Highlight;
  scenes: ClinicalScene[];
  /** Problems the plan could not avoid (reported as DV-QA, never silent). */
  notes: string[];
};

export type TimedWord = { w: string; s: number; e: number };

/** A stable 32-bit hash (FNV-1a) for seeded choices. */
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The main line a scene highlights a word in. */
export function mainLine(s: Scene): string | undefined {
  switch (s.kind) {
    case "hook":
    case "statement":
    case "quote":
      return s.text;
    case "footage":
      return s.caption;
    case "stat":
      return s.label;
    default:
      return undefined;
  }
}

const MAX_DIAGRAM_SCENES = 2;

/** Where a card's text sits on a full photo, in authored px: the bottom of the safe area, or its top. */
export const CARD_ZONES = { bottom: { y0: 1000, y1: SAFE.y1 }, top: { y0: SAFE.y0 + 124, y1: SAFE.y0 + 124 + 494 } } as const;

/** Share (0..1) of a zone's height that the photo's subject covers, as the shot frames it. */
export function subjectOverlap(meta: Pick<PhotoMeta, "focal" | "subject">, crop: Shot["crop"], zone: { y0: number; y1: number }): number {
  const f = frameIn(1080, 1920, meta, crop, 0.5);
  const y0 = f.top + meta.subject.y0 * f.height;
  const y1 = f.top + meta.subject.y1 * f.height;
  return Math.max(0, Math.min(y1, zone.y1) - Math.max(y0, zone.y0)) / (zone.y1 - zone.y0);
}

/** The card goes where it covers less of the subject; the bottom when it is a tie (KM-208). */
export function cardSide(meta: Pick<PhotoMeta, "focal" | "subject">, crop: Shot["crop"]): "top" | "bottom" {
  return pickSide(meta, crop, CARD_ZONES.top, CARD_ZONES.bottom);
}

/** The wide white sheet of the sheet, diagram and end layouts (authored px). */
export const SHEET = { x: 28, w: 1024, pad: 56, radius: 44, rule: 10 } as const;

/**
 * KM-211. Where a sheet holding `contentH` px of text may sit: its two candidate tops
 * (foot of the safe area, or just under the logo pill) and its height. The sheet is
 * exactly its content plus padding, so no panel ever runs empty to the frame's bottom;
 * the content's last line keeps its descenders inside the safe area.
 */
export function sheetPlace(contentH: number, opts: { topY: number; yMax: number; rule?: number }): { h: number; top: number; bottom: number } {
  const rule = opts.rule ?? SHEET.rule;
  const h = rule + SHEET.pad + contentH + SHEET.pad;
  return { h, bottom: Math.min(SAFE.y1, opts.yMax) - 14 + SHEET.pad - h, top: opts.topY - rule - SHEET.pad + 24 };
}

/** Of two places a text block could take on a full photo, the one that hides less of its subject (bottom on a tie). */
export function pickSide(meta: Pick<PhotoMeta, "focal" | "subject">, crop: Shot["crop"], top: { y0: number; y1: number }, bottom: { y0: number; y1: number }): "top" | "bottom" {
  const hidden = (z: { y0: number; y1: number }) => subjectOverlap(meta, crop, z) * (z.y1 - z.y0);
  return hidden(top) + 40 < hidden(bottom) ? "top" : "bottom";
}

/**
 * Photos (library paths, at most 4) a clinical video should stage: the plan's
 * allowed ones first, then the topic's pool; the last one is an end-card photo
 * (never a stock treatment room).
 */
export function clinicalBackgrounds(plan: Pick<ScenePlan, "title" | "scenes" | "backgrounds">, seed = 0): string[] {
  const topic = detectTopic(plan);
  const ids: string[] = [];
  // The topic's own photos first (aligners for an aligner video, KM-208), then the plan's.
  for (const s of shotPool(plan.backgrounds ?? [], topic, true)) if (!ids.includes(s.photo)) ids.push(s.photo);
  const endPick = [TOPIC_END[topic], ...TOPIC_PHOTOS.end].find((id): id is string => !!id && endCardSafe(id))!;
  const body = ids.filter((id) => id !== endPick && (!TOPIC_PHOTOS.end.includes(id) || TOPIC_PHOTOS[topic].includes(id)));
  // A topic photo that closes the video may also appear in its body: a topic
  // photo twice beats a photo about something else (KM-208).
  const topical = body.filter((id) => TOPIC_PHOTOS[topic].includes(id));
  if (topic !== "general" && topical.length < 3 && TOPIC_PHOTOS[topic].includes(endPick)) body.splice(topical.length, 0, endPick);
  // The hook photo stays first; the seed only rotates the photos after it.
  const rot = body.length > 2 ? seed % 2 : 0;
  const rest = body.slice(1);
  const picked = [body[0], ...rest.slice(rot), ...rest.slice(0, rot)].filter(Boolean).slice(0, 3);
  return [...picked, ...(picked.includes(endPick) ? [] : [endPick])].map((id) => `/dentvideo/backgrounds/${id}.jpg`);
}

export function planClinical(
  plan: Pick<ScenePlan, "title" | "scenes" | "language" | "clinic">,
  opts: { photos: string[]; seed?: number; words?: TimedWord[]; allowUnsignedDiagrams?: boolean; footage?: Record<string, string> },
): ClinicalPlan {
  const seed = opts.seed ?? hash(`${plan.title}|${plan.clinic ?? ""}`);
  const topic = detectTopic(plan as ScenePlan);
  const highlight: Highlight = seed % 2 ? "tint" : "underline";
  const notes: string[] = [];

  // Shots: every allowed photo staged, wide and tight; the end card gets an end photo.
  const staged = opts.photos.filter((src) => metaOf(src));
  const endSrc = [...staged].reverse().find((src) => endCardSafe(photoId(src)!));
  // The end photo stays out of the body, unless the body would have fewer than three photos.
  const bodySrcs = staged.filter((src) => src !== endSrc || staged.length < 4);
  const shots = bodySrcs.flatMap((src, i) => {
    const pair = [
      { src, crop: "wide" as const },
      { src, crop: "tight" as const },
    ];
    return (seed >>> (i + 1)) % 2 ? pair.reverse() : pair;
  });
  // Interleave so consecutive photo scenes show different photos.
  const order: { src: string; crop: Shot["crop"] }[] = [];
  const half = bodySrcs.length;
  for (let k = 0; k < 2; k++) for (let i = 0; i < half; i++) order.push(shots[i * 2 + k]);
  const used = new Set<string>();
  let lastSrc: string | undefined;
  let hookSrc: string | undefined;
  const takeShot = (want: Shot["crop"], hook = false, onlyFresh = false) => {
    const fresh = order.filter((s) => !used.has(`${s.src}|${s.crop}`));
    if (onlyFresh && !fresh.length) return undefined;
    // The first frame needs one clear subject: a hook photo when one is staged (KM-208).
    const hookPick = hook ? fresh.find((s) => metaOf(s.src)?.hook && s.crop === want) ?? fresh.find((s) => metaOf(s.src)?.hook) : undefined;
    // Every photo once before any comes back in its other crop: the hook photo
    // reappearing two scenes later reads as a short library (2026-12-10 review).
    const shownSrcs = new Set([...used].map((k) => k.split("|")[0]));
    const unseen = fresh.filter((s) => !shownSrcs.has(s.src));
    const pick =
      hookPick ??
      unseen.find((s) => s.crop === want) ??
      unseen[0] ??
      // A photo's second crop: never the hook photo's while another is left.
      fresh.find((s) => s.crop === want && s.src !== lastSrc && s.src !== hookSrc) ??
      fresh.find((s) => s.src !== lastSrc && s.src !== hookSrc) ??
      fresh.find((s) => s.crop === want && s.src !== lastSrc) ??
      fresh.find((s) => s.src !== lastSrc) ??
      fresh[0] ??
      order[used.size % Math.max(1, order.length)];
    if (!pick) return undefined;
    if (!fresh.length) notes.push("shot repeated: more photo scenes than distinct shots");
    used.add(`${pick.src}|${pick.crop}`);
    if (hook) hookSrc = pick.src;
    lastSrc = pick.src;
    return pick;
  };

  let offset = 0;
  let prev: Layout | undefined;
  let diagrams = 0;
  const out: ClinicalScene[] = plan.scenes.map((scene, index) => {
    const frames = Math.round(scene.seconds * FPS);
    const from = offset;
    offset += frames;
    const wanted = diagramFor(scene, topic);
    const canDiagram = !!wanted && diagramAllowed(wanted, !!opts.allowUnsignedDiagrams) && diagrams < MAX_DIAGRAM_SCENES && prev !== "diagram";
    let layout: Layout;
    if (scene.kind === "cta") layout = "end";
    else if (scene.kind === "footage" && opts.footage?.[String(index)]) layout = "footage";
    else if (scene.kind === "hook") layout = "card";
    else if (canDiagram) layout = "diagram";
    else if (scene.kind === "list" || scene.kind === "compare") layout = prev === "split" ? "card" : "split";
    else {
      const options: Layout[] = (["card", "split"] as Layout[]).filter((l) => l !== prev);
      layout = options[(seed >>> (index % 16)) % options.length];
    }
    if (layout === prev && layout !== "footage") notes.push(`scene ${index}: same layout as the scene before`);
    if (layout === "diagram") diagrams++;
    prev = layout;

    const cs: ClinicalScene = { index, kind: scene.kind, layout, from, frames };
    if (layout === "card" || layout === "split") {
      const s = takeShot(layout === "split" ? "tight" : "wide", index === 0);
      if (s) {
        cs.shot = s;
        if (layout === "card") cs.cardAt = cardSide(metaOf(s.src)!, s.crop);
      }
    }
    // A diagram sits on a white sheet over a photo, like the other scenes (KM-211).
    // With no shot left, a diagram goes on the tinted panel rather than repeat a shot.
    if (layout === "diagram") {
      // Only when the photo scenes still to come keep a fresh shot each.
      const photoScenesLeft = plan.scenes.filter((x, j) => j > index && x.kind !== "cta" && !(x.kind === "footage" && opts.footage?.[String(j)])).length;
      const freshLeft = order.filter((o) => !used.has(`${o.src}|${o.crop}`)).length;
      const s = freshLeft > photoScenesLeft ? takeShot("tight", false, true) : undefined;
      if (s) cs.shot = s;
    }
    if (layout === "end" && endSrc) {
      const pref: Shot["crop"] = (seed >>> 3) % 2 ? "tight" : "wide";
      const other: Shot["crop"] = pref === "tight" ? "wide" : "tight";
      // The crop the body has not shown, when the end photo was in the body too.
      cs.shot = { src: endSrc, crop: used.has(`${endSrc}|${pref}`) && !used.has(`${endSrc}|${other}`) ? other : pref };
    }
    if (layout === "diagram") {
      cs.diagram = wanted;
      if (wanted === "arch" && scene.kind === "list") cs.zones = archZones(scene.items);
    }
    // Eyebrow: a list's own heading, else the topic word.
    if (scene.kind === "list") cs.eyebrow = caps(scene.heading, plan.language);
    else if (layout !== "end" && layout !== "footage") cs.eyebrow = eyebrowFor(topic, plan.language);

    const line = mainLine(scene);
    const window = opts.words?.filter((w) => w.s >= from / FPS - 0.4 && w.s < (from + frames) / FPS) ?? [];
    if (line) {
      const k = keywordIndex(line, scene.kind === "statement" ? scene.emphasis : undefined, window.map((w) => w.w));
      if (k !== undefined) {
        cs.keyword = k;
        const word = bare(line.split(/\s+/).filter(Boolean)[k]);
        const hit = window.find((w) => sameWord(bare(w.w), word));
        const lines = line.split(/\s+/).length;
        const landed = (index === 0 ? 0 : MOTION.lineIn + Math.min(3, lines) * MOTION.stagger) + (cs.eyebrow ? MOTION.stagger : 0);
        if (hit) {
          cs.highlightAt = Math.max(index === 0 ? 0 : landed, Math.round(hit.s * FPS) - from);
          cs.highlightFrom = "voice";
        } else {
          cs.highlightAt = landed + MOTION.fallbackDelay;
          cs.highlightFrom = "fallback";
        }
        // Never so late that it is still wiping when the text leaves.
        cs.highlightAt = Math.min(cs.highlightAt, Math.max(0, frames - MOTION.out - MOTION.wipe - 2));
      }
    }
    if (scene.kind === "list" || scene.kind === "compare") {
      const parts = scene.kind === "list" ? scene.items : [scene.left.text, scene.right.text];
      cs.itemsAt = itemTimes(parts, from, frames, window);
    }
    return cs;
  });

  return { topic, highlight, scenes: out, notes };
}

function sameWord(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const n = Math.min(a.length, b.length);
  return n >= 5 && a.slice(0, 5) === b.slice(0, 5);
}

/**
 * When each list item (or compare side) arrives: on the first word the
 * narration says of it when timings are known, else evenly. Never so late that
 * the last one cannot land and hold MOTION.hold frames before the text leaves.
 */
/** The latest frame the first list item / compare side may arrive. */
export const FIRST_ITEM_MAX = 4;

export function itemTimes(parts: string[], from: number, frames: number, words: TimedWord[]): number[] {
  const first = 8;
  const latest = Math.max(first, frames - MOTION.out - MOTION.hold - MOTION.lineIn);
  const per = parts.length > 1 ? Math.min(14, (latest - first) / (parts.length - 1)) : 0;
  const even = parts.map((_, i) => Math.round(first + i * per));
  let cursor = 0;
  const voiced = parts.map((p) => {
    const head = bare(p.split(/\s+/)[0] ?? "");
    for (let j = cursor; j < words.length; j++) {
      if (sameWord(bare(words[j].w), head)) {
        cursor = j + 1;
        return Math.round(words[j].s * FPS) - from;
      }
    }
    return undefined;
  });
  const out: number[] = [];
  parts.forEach((_, i) => {
    const v = voiced[i];
    const t = v !== undefined && v >= 0 ? v : even[i];
    // The first item never waits long: a card or heading alone on screen reads as
    // unfinished, and scenes are cut on the voice, so it is spoken about now.
    const capped = i === 0 ? Math.min(t, FIRST_ITEM_MAX) : t;
    out.push(Math.min(latest, Math.max(i ? out[i - 1] + 3 : 0, capped)));
  });
  return out;
}

/** True when a photo is drawn only from a scene's first frame to its last: photos change only on cuts. */
export function photoChangesOnlyOnCuts(cp: ClinicalPlan, frameSrc: (frame: number) => string | undefined): boolean {
  const total = cp.scenes.reduce((n, s) => n + s.frames, 0);
  const cuts = new Set(cp.scenes.map((s) => s.from));
  let prev = frameSrc(0);
  for (let f = 1; f < total; f++) {
    const cur = frameSrc(f);
    if (cur !== prev && !cuts.has(f)) return false;
    prev = cur;
  }
  return true;
}

/**
 * KM-205. A compare card only gets a cross on the left and a check on the right when its labels
 * say so: the left label names something to avoid and the right one the better choice. The planner
 * also writes "Common / Not typical", "Brush / Skip", "Before / After" and "Placement / Then": a
 * cross and a check by position put a check next to "Enamel thinning" and a cross next to "Soft
 * brush, cool water" (render review 2026-12-10). Anything not recognised is drawn neutral.
 */
const AVOID_LABEL =
  /^(too\b|avoid|don'?t\b|do not\b|skip\b|wrong|myth|never\b|instead of\b|not\b|yanlış|kaçının|yapmayın|efsane|zu\b|vermeiden|nicht\b|falsch|mythos|evita|evitar|no\b|mito|incorrect|à éviter|évite|mythe|faux|trop\b|unikaj|źle|nie\b)/iu;
const BETTER_LABEL =
  /^(better|do\b|try\b|use\b|instead\b|fact\b|right\b|doğru|daha iyi|bunun yerine|gerçek|kullanın|besser|richtig|stattdessen|fakt|mejor|correcto|en su lugar|mieux|plutôt|vrai|lepiej|zamiast|prawda)/iu;

export type CompareMark = "good" | "bad";

/**
 * The marks of a compare card, side by side: a check on the side whose label says
 * do / better / use, a cross on the side whose label says avoid / skip, in either
 * order ("Use / Skip" is as clear as "Too hard / Better"). Both undefined when the
 * labels do not say so: the card is drawn neutral.
 */
export function compareMarks(left: { label: string }, right: { label: string }): [CompareMark, CompareMark] | undefined {
  if (compareJudged(left, right)) return ["bad", "good"];
  if (compareJudged(right, left)) return ["good", "bad"];
  return undefined;
}

export function compareJudged(left: { label: string }, right: { label: string }): boolean {
  const l = left.label.trim();
  const r = right.label.trim();
  return AVOID_LABEL.test(l) && !AVOID_LABEL.test(r) && BETTER_LABEL.test(r);
}

export { sceneText };
