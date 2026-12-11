// GENERATED from worker/src/remotion/scene-plan.ts by scripts/sync-remotion.mjs — do not edit here.
// Edit the worker file and re-run the script; web/src/remotion/sync.test.ts checks they match.
import { z } from "zod";

/**
 * The contract between the language model and the renderer.
 *
 * A prompt ("make me a video about morning routines") is turned into a scene
 * plan by GPT, and the scene plan is the ONLY thing the renderer sees. That
 * separation is the whole design:
 *
 *   • The model never emits layout, colours, timing curves or React. It emits
 *     content and intent. Everything that decides whether the video looks good
 *     lives in our compositions, where we can improve it for every user at
 *     once instead of hoping the model phrased it well today.
 *   • A plan is data, so it can be validated, repaired, cached, replayed,
 *     shown to the user for editing, and diffed when something looks wrong.
 *   • Render cost is bounded before a single frame is drawn, because the plan
 *     carries its own duration.
 *
 * The scene kinds below are not arbitrary: they are the formats that actually
 * travel on short-form feeds. A model given a free-form canvas produces
 * mush; given seven strong shapes it produces something watchable.
 */

export const FPS = 30;

/** Hard limits. A plan outside these is rejected, not clamped silently. */
export const LIMITS = {
  /** Under ~1.2s nothing is readable; over 10s a single card is dead air. */
  sceneSeconds: { min: 1.2, max: 10 },
  /** Short-form dies after a minute and a half, and so does our render budget. */
  totalSeconds: { min: 4, max: 90 },
  scenes: { min: 1, max: 20 },
  /** Beyond this a line stops fitting on a phone at a readable size. */
  hookChars: 90,
  bodyChars: 220,
  listItems: { min: 2, max: 6 },
} as const;

const seconds = z
  .number()
  .min(LIMITS.sceneSeconds.min)
  .max(LIMITS.sceneSeconds.max);

/**
 * Where a footage scene gets its pixels. `stock` is a search query we resolve
 * against a stock provider; `user` is a clip the person already uploaded.
 * The model may only ask for one of these two — it cannot point at arbitrary
 * URLs, which keeps us out of other people's copyright.
 */
export const footageSourceSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("stock"),
    /** Two to four plain words. "sunrise over city", not a sentence. */
    query: z.string().min(2).max(60),
  }),
  z.object({
    type: z.literal("user"),
    /** Index into the clips the user attached to this job. */
    assetIndex: z.number().int().min(0).max(50),
  }),
]);

export type FootageSource = z.infer<typeof footageSourceSchema>;

export const sceneSchema = z.discriminatedUnion("kind", [
  /** The first three seconds. Everything else is wasted if this fails. */
  z.object({
    kind: z.literal("hook"),
    text: z.string().min(3).max(LIMITS.hookChars),
    sub: z.string().max(LIMITS.bodyChars).optional(),
    seconds,
  }),
  /** One idea, large type, nothing else competing for attention. */
  z.object({
    kind: z.literal("statement"),
    text: z.string().min(3).max(LIMITS.bodyChars),
    /** Words to lift out of the line — drawn in the accent colour. */
    emphasis: z.array(z.string().min(1).max(40)).max(4).optional(),
    seconds,
  }),
  /** The listicle. Items land one at a time. */
  z.object({
    kind: z.literal("list"),
    heading: z.string().min(2).max(70),
    items: z
      .array(z.string().min(1).max(90))
      .min(LIMITS.listItems.min)
      .max(LIMITS.listItems.max),
    seconds,
  }),
  /** A number, counted up. The single most reliable retention device. */
  z.object({
    kind: z.literal("stat"),
    value: z.string().min(1).max(16),
    label: z.string().min(2).max(80),
    context: z.string().max(LIMITS.bodyChars).optional(),
    seconds,
  }),
  z.object({
    kind: z.literal("quote"),
    text: z.string().min(3).max(LIMITS.bodyChars),
    attribution: z.string().max(60).optional(),
    seconds,
  }),
  /** Side by side. Reads instantly, which is why it travels. */
  z.object({
    kind: z.literal("compare"),
    left: z.object({ label: z.string().max(24), text: z.string().min(1).max(120) }),
    right: z.object({ label: z.string().max(24), text: z.string().min(1).max(120) }),
    seconds,
  }),
  /** Real footage, with an optional caption burned over it. */
  z.object({
    kind: z.literal("footage"),
    source: footageSourceSchema,
    caption: z.string().max(LIMITS.bodyChars).optional(),
    seconds,
  }),
  z.object({
    kind: z.literal("cta"),
    text: z.string().min(2).max(90),
    handle: z.string().max(40).optional(),
    /**
     * The button label on the clinical end card. Only from the reviewed,
     * compliance-checked script, in the clinic's language; absent: no button
     * (a Turkish video must not push booking, RG 33075).
     */
    button: z.string().min(2).max(40).optional(),
    /** The contact row on the clinical end card, built by code from fields the clinic filled in (booking URL, phone, handle). Never invented. */
    contact: z.array(z.string().min(3).max(60)).max(3).optional(),
    seconds,
  }),
]);

export type Scene = z.infer<typeof sceneSchema>;
export type SceneKind = Scene["kind"];

export const THEMES = ["midnight", "sunrise", "mono", "candy", "editorial", "clinical"] as const;
/**
 * The themes ClipForge offers. "clinical" is DentVideo's house look: it draws
 * from the dental photo library and dental diagrams, so a ClipForge video on
 * any other subject must never be planned or requested in it.
 */
export const CLIPFORGE_THEMES = THEMES.filter((t) => t !== "clinical");
export type ThemeId = (typeof THEMES)[number];

export const ASPECTS = { "9:16": [1080, 1920], "1:1": [1080, 1080], "16:9": [1920, 1080] } as const;
export type AspectId = keyof typeof ASPECTS;

/** A library photo's path, as the web app serves it and the worker resolves it. */
export const BACKGROUND_PATH = /^\/dentvideo\/backgrounds\/[a-z]+-\d{2}\.jpg$/;
/** Photos per video: more than four in a minute is a slideshow, not a backdrop. */
export const MAX_BACKGROUNDS = 4;

/**
 * Library photos withdrawn after the 2026-12-02 audit (docs/KNOWN_MISTAKES.md
 * KM-85): AI-wrong equipment (clinic-07, an office chair under a camera lens),
 * pseudo-text, generic furniture, spa pebbles; three round-3 stock photos
 * after a second review (hygiene-40, hygiene-41, clinic-45). The suggestion engine no
 * longer offers them (dentvid/backgrounds/suggest.ts RETIRED_BACKGROUNDS, kept
 * equal to this list by a test), and the composition never draws one, so a
 * plan stored before the audit renders without it: in the worker, in a
 * restyle and in the browser preview alike.
 */
export const RETIRED_BACKGROUND_IDS: ReadonlySet<string> = new Set([
  "calm-03", "cleaning-02", "cleaning-09", "cleaning-12", "clinic-04", "clinic-06", "clinic-07", "clinic-14",
  "clinic-17", "clinic-45", "hygiene-04", "hygiene-05", "hygiene-08", "hygiene-40", "hygiene-41", "implants-02",
  "implants-03", "implants-04", "implants-06", "implants-14", "implants-16", "implants-18", "kids-02", "kids-18",
  "rootcanal-12", "rootcanal-16", "whitening-02", "whitening-04", "whitening-05", "whitening-14",
]);

/** True for a retired library photo, as a web path ("/dentvideo/backgrounds/clinic-07.jpg") or a staged name ("r1/clinic-07.jpg"). */
export function isRetiredBackground(src: string): boolean {
  const m = /(?:^|\/)([a-z]+-\d{2})\.jpg$/.exec(src);
  return !!m && RETIRED_BACKGROUND_IDS.has(m[1]);
}

/**
 * Library photos that never open a video: never on frame 0, never on the
 * poster or thumbnail (both are taken inside the first photo's slot).
 * cleaning-42 is a low-key stock photo, instruments on black (independent
 * review, 2026-12-02). The suggestion engine never puts it first
 * (dentvid/backgrounds/suggest.ts NEVER_OPENS, kept equal to this list by a
 * test); this also covers a clinic's own order and a stored plan.
 */
export const NOT_OPENING_BACKGROUND_IDS: ReadonlySet<string> = new Set(["cleaning-42"]);

/** True for a photo that must not open a video, as a web path or a staged name. */
export function isNotOpeningBackground(src: string): boolean {
  const m = /(?:^|\/)([a-z]+-\d{2})\.jpg$/.exec(src);
  return !!m && NOT_OPENING_BACKGROUND_IDS.has(m[1]);
}

/**
 * Stock photos of a real practice's treatment room: never the last photo, which sits behind the
 * sign-off with the clinic's logo and name and would present someone else's practice as the clinic's
 * own (KM-67, KM-97). The suggestion engine never ends a video on one (dentvid/backgrounds/suggest.ts
 * STOCK_ROOMS, kept equal to this list by a test); this also covers a clinic's own order and a stored plan.
 */
export const STOCK_ROOM_BACKGROUND_IDS: ReadonlySet<string> = new Set(["clinic-40", "clinic-41", "clinic-42", "clinic-43"]);

/** True for a stock treatment-room photo, as a web path or a staged name. */
export function isStockRoomBackground(src: string): boolean {
  const m = /(?:^|\/)([a-z]+-\d{2})\.jpg$/.exec(src);
  return !!m && STOCK_ROOM_BACKGROUND_IDS.has(m[1]);
}

export const scenePlanSchema = z.object({
  /** Shown in the library. Not drawn on screen. */
  title: z.string().min(1).max(80),
  aspect: z.enum(["9:16", "1:1", "16:9"]),
  theme: z.enum(THEMES),
  scenes: z.array(sceneSchema).min(LIMITS.scenes.min).max(LIMITS.scenes.max),
  /** Narration. Omitted means the video carries itself on type and music. */
  voiceover: z
    .object({
      text: z.string().min(1).max(1200),
      voice: z.enum(["alloy", "echo", "fable", "onyx", "nova", "shimmer"]).default("nova"),
    })
    .optional(),
  music: z.enum(["none", "calm", "uplifting", "tense", "playful"]).default("none"),
  /** A client's brand colour; repaints the theme in that hue (see brandTheme). */
  brandColor: z.string().regex(/^#?[0-9a-fA-F]{6}$/).optional(),
  /** A second colour from the client's logo; becomes the accent when it can (see brandTheme). */
  brandAccent: z.string().regex(/^#?[0-9a-fA-F]{6}$/).optional(),
  /**
   * Photos from our curated library (web/public/dentvideo/backgrounds) that
   * rotate behind the text scenes (background-layer.tsx). Library paths only,
   * never arbitrary URLs — the same rule as footage: a plan cannot point at
   * pixels we hold no licence to. Absent: the plain theme background, exactly
   * as before.
   */
  backgrounds: z.array(z.string().regex(BACKGROUND_PATH)).min(1).max(MAX_BACKGROUNDS).optional(),
  /**
   * The language the on-screen text is in (BCP-47, "ja", "ar-AE"). Decides
   * fonts, line breaking and direction (script.ts): Japanese wraps between
   * phrases, not spaces; Arabic is laid out right to left. Absent: as before.
   */
  language: z.string().min(2).max(16).optional(),
  /**
   * A warning a market requires on screen, word for word (Türkiye: RG 33075
   * md. 7/1-k; dental/mandatory-notice.ts). Set by code, never by a model;
   * drawn small near the end (Disclaimer.tsx). Absent: nothing drawn.
   */
  disclaimer: z.string().min(1).max(240).optional(),
  /**
   * The clinic's name, set by code from its profile (never by a model).
   * Drawn on the sign-off under the logo, and small in the top corner for the
   * whole video when the clinic has no logo, so every frame reads as theirs.
   * Absent: as before.
   */
  clinic: z.string().trim().min(1).max(80).optional(),
});

export type ScenePlan = z.infer<typeof scenePlanSchema>;

// MARK: - Derived values

export function sceneFrames(scene: Scene): number {
  return Math.round(scene.seconds * FPS);
}

export function totalFrames(plan: ScenePlan): number {
  return plan.scenes.reduce((sum, s) => sum + sceneFrames(s), 0);
}

export function totalSeconds(plan: ScenePlan): number {
  return totalFrames(plan) / FPS;
}

/** Frame at which each scene starts, parallel to `plan.scenes`. */
export function sceneOffsets(plan: ScenePlan): number[] {
  const offsets: number[] = [];
  let acc = 0;
  for (const scene of plan.scenes) {
    offsets.push(acc);
    acc += sceneFrames(scene);
  }
  return offsets;
}

export function dimensions(plan: ScenePlan): { width: number; height: number } {
  const [width, height] = ASPECTS[plan.aspect];
  return { width, height };
}

/** Stock queries the plan needs resolved before it can render. */
export function stockQueries(plan: ScenePlan): string[] {
  const queries = plan.scenes.flatMap((s) =>
    s.kind === "footage" && s.source.type === "stock" ? [s.source.query] : [],
  );
  return [...new Set(queries)];
}

/** Highest user asset index the plan refers to, or -1 if it uses none. */
export function maxUserAssetIndex(plan: ScenePlan): number {
  return plan.scenes.reduce(
    (max, s) =>
      s.kind === "footage" && s.source.type === "user"
        ? Math.max(max, s.source.assetIndex)
        : max,
    -1,
  );
}

// MARK: - Validation

export class ScenePlanError extends Error {
  readonly userMessage: string;
  constructor(message: string, userMessage: string) {
    super(message);
    this.name = "ScenePlanError";
    this.userMessage = userMessage;
  }
}

/**
 * Parses and sanity-checks a plan. Schema validation alone is not enough:
 * a plan can be individually valid scene by scene and still be a 4-minute
 * video, or reference a clip the user never uploaded.
 *
 * @param userAssetCount how many clips the user attached to this job
 */
export function parseScenePlan(input: unknown, userAssetCount = 0): ScenePlan {
  const parsed = scenePlanSchema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new ScenePlanError(
      `scene plan invalid at ${first.path.join(".") || "root"}: ${first.message}`,
      "We couldn't turn that into a video. Try describing it in a sentence or two.",
    );
  }

  const plan = parsed.data;
  const total = totalSeconds(plan);
  if (total < LIMITS.totalSeconds.min || total > LIMITS.totalSeconds.max) {
    throw new ScenePlanError(
      `scene plan runs ${total.toFixed(1)}s, outside ${LIMITS.totalSeconds.min}-${LIMITS.totalSeconds.max}s`,
      "That came out too long to post. Ask for something shorter and we'll try again.",
    );
  }

  const needed = maxUserAssetIndex(plan);
  if (needed >= userAssetCount) {
    throw new ScenePlanError(
      `plan references user asset ${needed} but only ${userAssetCount} were provided`,
      "The plan asked for a clip that wasn't uploaded. Try again with your clips attached.",
    );
  }

  return plan;
}
