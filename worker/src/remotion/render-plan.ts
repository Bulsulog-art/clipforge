import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { webpackOverride } from "./webpack-override.js";
import { LIMITS, dimensions, sceneOffsets, stockQueries, totalSeconds } from "./scene-plan.js";
import type { ScenePlan } from "./scene-plan.js";
import { footageChoice, noteFootage, resolveStockClips, withoutFootageFields, type ShownClip } from "./stock.js";
import { stageBackgrounds } from "./backgrounds.js";
import { clinicalBackgrounds } from "./clinical/layout.js";
import { CTA_LOGO, LOGO_MAX_UPSCALE, VIDEO_CORNER_LOGO, logoBox, type LogoStyle } from "./logo-style.js";
import { ENCODE, fullFrameUpscale, imageSize, logoPixelsForScale, outputSize, type SourceSize } from "./resolution.js";
import { renderTuning, type RenderTuning } from "./capacity.js";
import { enforceLoudness, type LoudnessGuardResult } from "./loudness-guard.js";
import { noteSources } from "./sources.js";
import { isInside, mediaRoots } from "../lib/media-input.js";
import { assertRenderFonts } from "./render-fonts.js";

/**
 * Renders a scene plan to an mp4.
 *
 * The bundle is built once per process and reused. Bundling is webpack, which
 * costs seconds; doing it per job would add that to every render for no
 * benefit, since the compositions only change when we deploy.
 */

const COMPOSITION_ID = "ClipForgeVideo";

/**
 * The public directory handed to the bundler.
 *
 * Deliberately empty. The bundler *copies* whatever is here into the bundle
 * output at build time — it does not serve this path — so anything staged here
 * after the first bundle is invisible to the renderer. Naming it explicitly
 * still matters: without it the bundler would adopt whatever `public` folder
 * happens to sit near the entry point.
 *
 * Footage is staged in `stagingDir()` below, inside the bundle itself.
 */
export const PUBLIC_ROOT =
  process.env.REMOTION_PUBLIC_DIR ?? path.resolve(process.cwd(), ".remotion-public");

/**
 * Where footage is staged so the renderer can actually fetch it.
 *
 * OffthreadVideo only downloads over http(s): an absolute path 404s against
 * the bundle's own server and `file://` is refused. Remotion's mechanism is
 * staticFile(), which resolves to `/public/<name>` on the bundle's static
 * server — and that server reads from the bundle directory on disk, at request
 * time.
 *
 * The bundle is built once and reused, so staging into the *source* public
 * directory only works for the first render in a process; every later one 404s
 * because its files were written after the copy. Staging into the bundle's own
 * public folder works for all of them. Each render gets a subdirectory, deleted
 * when it finishes, and webpack still only runs once.
 *
 * Only a second render in the same process reveals the difference. The first
 * one passes either way, which is exactly why this is written down.
 */
export function stagingDir(serveUrl: string, renderId: string): string {
  return path.join(serveUrl, "public", renderId);
}

let bundlePromise: Promise<string> | undefined;

/** Serve URL for the compositions, built once and shared. */
export function getBundle(entryPoint?: string): Promise<string> {
  if (!bundlePromise) {
    const entry = entryPoint ?? path.resolve(process.cwd(), "src/remotion/index.ts");
    bundlePromise = fs
      .mkdir(PUBLIC_ROOT, { recursive: true })
      .then(() => bundle({ entryPoint: entry, webpackOverride, publicDir: PUBLIC_ROOT }))
      .catch((e) => {
        // A failed bundle must not be cached, or every later render in this
        // process inherits the same rejected promise.
        bundlePromise = undefined;
        throw e;
      });
  }
  return bundlePromise;
}

/** Only for tests and for a deploy that wants a cold bundle. */
export function resetBundle(): void {
  bundlePromise = undefined;
}

export type RenderPlanArgs = {
  plan: ScenePlan;
  /** Directory for downloaded footage and the output file. */
  workDir: string;
  outputPath: string;
  /** Local paths to the clips the user attached, in the order they uploaded them. */
  userAssets?: string[];
  voiceoverSrc?: string;
  musicSrc?: string;
  watermark?: boolean;
  /** Local path of a client logo (a file the job wrote into its work dir), drawn in the top corner. */
  logoSrc?: string;
  /** How the logo is drawn (chip, size by aspect), from dental/logo.ts. */
  logoStyle?: LogoStyle;
  pexelsApiKey?: string;
  /** How many frames to render at once. Tuned by the caller to the box. */
  concurrency?: number;
  /** Encoder / decoder flags; default renderTuning() for this box (capacity.ts). */
  tuning?: RenderTuning;
  /**
   * Render natively above the authored 1080-wide size (resolution.ts): every
   * authored px becomes `outputScale` device px (4/3: 1440x2560), frames
   * leave Chrome as PNG and are encoded at ENCODE.crf, and no clip, photo or
   * logo is drawn larger than its pixels allow (KM-195). DentVideo passes
   * dentvidOutputScale(); absent (ClipForge), the render is exactly as before.
   */
  outputScale?: number;
  /** With outputScale: other encode settings than ENCODE (the bench compares them; jobs never pass it). */
  encode?: Partial<typeof ENCODE>;
  onProgress?: (fraction: number) => void;
  onWarn?: (message: string) => void;
  /** Clinical look: the narration's word timings, for the keyword highlight (Video.tsx wordTimings). */
  wordTimings?: { w: string; s: number; e: number }[];
  /** Clinical look: draw diagrams no dentist has signed off yet. Sample review renders only; jobs never pass it. */
  allowUnsignedDiagrams?: boolean;
  /** Clinical look: the story-style progress bar. */
  progressBar?: boolean;
  entryPoint?: string;
  /** Injected in tests: the stock search and download. */
  fetchImpl?: typeof fetch;
  /**
   * Extra directories local assets may be staged from. The OS temp dir (job
   * work dirs) and `workDir` are always allowed; anything else — a URL, a
   * path outside them, a symlink pointing out — is never staged.
   */
  assetRoots?: string[];
};

export type RenderPlanResult = {
  outputPath: string;
  durationSec: number;
  width: number;
  height: number;
  /** Scenes that asked for footage and did not get any. */
  missingFootage: number;
  /** The Pexels ids the video shows, in scene order (also noted, with their queries, for takeFootage: stock.ts). */
  footageIds: number[];
  /** The finished file's loudness (and whether its audio was corrected); absent for a render without sound. */
  loudness?: LoudnessGuardResult;
  /** A render with outputScale: every clip, photo and logo it drew, with how much each was enlarged (steps/qa.ts judges them). */
  sources?: SourceSize[];
};

/**
 * Copies one local asset (voiceover, music, logo, a user's clip) into the
 * render's staging folder and returns the name the composition loads, or
 * undefined (with a warning) when it may not or cannot be staged.
 *
 * Only plain local files inside `roots` are staged: never a URL (the
 * headless browser would fetch it from inside our network), never a path
 * elsewhere on the box. The renderer's static server only serves what is in
 * the staging folder, so this is the single gate for what a video can embed.
 */
export async function stageLocalAsset(
  src: string | undefined,
  opts: { assetDir: string; renderId: string; roots: string[]; onWarn?: (m: string) => void; what?: string },
): Promise<string | undefined> {
  if (!src) return undefined;
  const what = opts.what ?? "asset";
  if (/^[a-z][a-z0-9+.-]*:/i.test(src) || !path.isAbsolute(src)) {
    opts.onWarn?.(`${what} is not a local file; not staged`);
    return undefined;
  }
  if (!isInside(src, opts.roots)) {
    opts.onWarn?.(`${what} is outside the job's directories; not staged`);
    return undefined;
  }
  const dest = path.join(opts.assetDir, path.basename(src));
  try {
    const st = await fs.lstat(src);
    if (!st.isFile()) throw new Error("not a regular file");
    await fs.copyFile(src, dest);
    return toRenderableSrc(dest, opts.renderId);
  } catch (e) {
    opts.onWarn?.(`could not stage ${what} ${path.basename(src)}: ${(e as Error).message}`);
    return undefined;
  }
}

/**
 * Turns a local path into something the renderer can actually fetch.
 *
 * OffthreadVideo downloads its source, and it only speaks http(s) — a bare
 * `/var/folders/...` resolves against the bundle's own dev server and 404s,
 * and `file://` is refused outright. Remotion's answer is staticFile(): the
 * work directory is handed to the renderer as its public folder, and the
 * composition is given a plain filename to look up inside it.
 *
 * Nothing but an end-to-end render surfaces this. Both earlier attempts
 * passed every unit test and produced a video with the footage scenes blank.
 */
function toRenderableSrc(localPath: string, renderId: string): string {
  if (/^https?:/.test(localPath)) return localPath;
  return `${renderId}/${path.basename(localPath)}`;
}

type FootageOptions = {
  /** A 2K render's output frame: only clips with a rendition that covers it (stock.ts sharpFiles). */
  frame?: { width: number; height: number };
  workDir: string;
  userAssets: string[];
  /** Names the staging subdirectory, which is also the staticFile() prefix. */
  renderId?: string;
  pexelsApiKey?: string;
  fetchImpl?: typeof fetch;
  onWarn?: (message: string) => void;
};

/**
 * Resolves what each footage scene should actually play.
 *
 * Keyed by scene index rather than by query, because two scenes can ask for
 * the same shot and the composition addresses scenes positionally. Scenes with
 * no resolvable source are simply absent from the map, which the composition
 * treats as "draw the theme background instead".
 */
export async function resolveFootage(plan: ScenePlan, opts: FootageOptions): Promise<Record<string, string>> {
  return (await resolveFootageClips(plan, opts)).footage;
}

/**
 * resolveFootage, plus the Pexels ids the scenes got (in scene order, each
 * once) and the query each one answered. Which clip a query gets follows the
 * plan's footage fields (stock.ts FootageFields): the clinic's rotation for
 * the week, and the clips a stored video already showed. A plan without them
 * gets the best-scored clip, as before.
 */
export async function resolveFootageClips(
  plan: ScenePlan,
  opts: FootageOptions,
): Promise<{ footage: Record<string, string>; clipIds: number[]; shown: ShownClip[]; sizes: Record<string, { id: number; width: number; height: number }> }> {
  const { width } = dimensions(plan);
  const { rotation, keep } = footageChoice(plan);
  const renderId = opts.renderId ?? path.basename(opts.workDir);

  // Every distinct stock query, with the longest scene that uses it so the
  // chosen clip is long enough for its worst case.
  const wanted = stockQueries(plan).map((query) => {
    const seconds = Math.max(
      ...plan.scenes
        .filter((s) => s.kind === "footage" && s.source.type === "stock" && s.source.query === query)
        .map((s) => s.seconds),
    );
    return { query, seconds };
  });

  const stock = wanted.length
    ? await resolveStockClips(wanted, {
        apiKey: opts.pexelsApiKey,
        workDir: opts.workDir,
        aspect: plan.aspect,
        targetWidth: width,
        fetchImpl: opts.fetchImpl,
        onWarn: opts.onWarn,
        ...(rotation ? { rotation } : {}),
        ...(keep ? { keep } : {}),
        ...(opts.frame ? { frame: opts.frame } : {}),
      })
    : new Map();

  const footage: Record<string, string> = {};
  const clipIds: number[] = [];
  const shown: ShownClip[] = [];
  const sizes: Record<string, { id: number; width: number; height: number }> = {};
  plan.scenes.forEach((scene, index) => {
    if (scene.kind !== "footage") return;
    if (scene.source.type === "stock") {
      const clip = stock.get(scene.source.query);
      if (clip) {
        footage[String(index)] = toRenderableSrc(clip.path, renderId);
        sizes[String(index)] = { id: clip.id, width: clip.width, height: clip.height };
        if (!clipIds.includes(clip.id)) clipIds.push(clip.id);
        if (!shown.some((c) => c.query === clip.query)) shown.push({ query: clip.query, id: clip.id });
      }
      return;
    }
    const asset = opts.userAssets[scene.source.assetIndex];
    if (asset) {
      footage[String(index)] = toRenderableSrc(asset, renderId);
    } else {
      // The plan validator already rejects out-of-range indexes, so reaching
      // here means the file itself went missing between validation and render.
      opts.onWarn?.(`user asset ${scene.source.assetIndex} missing at render time`);
    }
  });

  return { footage, clipIds, shown, sizes };
}

export async function renderPlan(args: RenderPlanArgs): Promise<RenderPlanResult> {
  // Before anything is bundled or staged: a box without the theme's fonts
  // would not fail, it would draw the video in a fallback serif (render-fonts.ts).
  await assertRenderFonts(args.plan, { onWarn: args.onWarn });
  // Bundle first: the staging directory lives inside the bundle, because that
  // is the only place the renderer's static server reads from.
  const serveUrl = await getBundle(args.entryPoint);

  // Each render stages into its own subdirectory so two concurrent renders
  // never see each other's files.
  const renderId = randomUUID();
  const assetDir = stagingDir(serveUrl, renderId);
  await fs.mkdir(assetDir, { recursive: true });

  try {
    return await renderStaged({ ...args, renderId, assetDir, serveUrl });
  } finally {
    // Best effort: a leftover staging directory costs disk, not correctness.
    await fs.rm(assetDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function renderStaged(
  args: RenderPlanArgs & { renderId: string; assetDir: string; serveUrl: string },
): Promise<RenderPlanResult> {
  const {
    plan,
    outputPath,
    userAssets = [],
    voiceoverSrc,
    musicSrc,
    logoSrc,
    logoStyle,
    watermark = false,
    pexelsApiKey,
    concurrency,
    onProgress,
    onWarn,
    renderId,
    assetDir,
    serveUrl,
  } = args;

  // Only plain local files inside the job's directories are ever staged (stageLocalAsset).
  const roots = mediaRoots([args.workDir, ...(args.assetRoots ?? [])]);

  // A user's clip lives wherever it was downloaded; copy it in so every source
  // the composition asks for resolves from one directory. One that cannot be
  // staged keeps its index (empty), so its scene falls back to the brand look.
  const stagedUserAssets: string[] = [];
  for (const asset of userAssets) {
    const staged = await stageLocalAsset(asset, { assetDir, renderId, roots, onWarn, what: "user asset" });
    stagedUserAssets.push(staged ? path.join(assetDir, path.basename(asset)) : "");
  }

  // Audio has the same constraint as footage: the composition can only fetch
  // what is staged in its public folder. Both were passed as raw local paths
  // and silently never played.
  const stagedVoiceover = await stageLocalAsset(voiceoverSrc, { assetDir, renderId, roots, onWarn, what: "voiceover" });
  const stagedMusic = await stageLocalAsset(musicSrc, { assetDir, renderId, roots, onWarn, what: "music" });
  const stagedLogo = await stageLocalAsset(logoSrc, { assetDir, renderId, roots, onWarn, what: "logo" });

  // A 2K render (resolution.ts): the frame every picture is measured against, in device pixels.
  const outputScale = args.outputScale;
  const frame = outputScale ? outputSize(dimensions(plan), outputScale) : undefined;
  const sources: SourceSize[] = [];

  const { footage, clipIds, shown: shownClips, sizes: clipSizes } = await resolveFootageClips(plan, {
    workDir: assetDir,
    renderId,
    userAssets: stagedUserAssets,
    pexelsApiKey,
    fetchImpl: args.fetchImpl,
    onWarn,
    ...(frame ? { frame } : {}),
  });

  const footageScenes = plan.scenes.filter((s) => s.kind === "footage").length;
  const missingFootage = footageScenes - Object.keys(footage).length;
  if (missingFootage > 0) onWarn?.(`${missingFootage} footage scene(s) without a clip; captions shown as statement cards`);
  // A footage scene with no clip and no caption would be an empty frame.
  const filled = withoutEmptyFootage(plan, footage);

  // Library photos behind the text (plan.backgrounds), staged like everything
  // else. If none could be had, the plan goes out without them: a plain
  // theme background beats a render that waits on an image that 404s.
  // The clinical look draws only the 2K stock photos, chosen for the video's topic (clinical/layout.ts).
  const photoPaths = plan.theme === "clinical" ? clinicalBackgrounds(plan) : plan.backgrounds;
  const backgroundSrcs = await stageBackgrounds(photoPaths, {
    assetDir,
    renderId,
    onWarn,
    ...(frame ? { frame, onSource: (src: SourceSize) => sources.push(src) } : {}),
  });

  if (frame && outputScale) {
    // The clips the video plays (after empty scenes were folded), each once.
    for (const [index, size] of Object.entries(clipSizes)) {
      if (!Object.values(filled.footage).includes(footage[index]) || sources.some((x) => x.kind === "footage" && x.name === `pexels-${size.id}`)) continue;
      sources.push({ kind: "footage", name: `pexels-${size.id}`, width: size.width, height: size.height, upscale: +fullFrameUpscale("footage", size, frame).toFixed(3) });
    }
    // A clinic's own clip (a ClipForge path; a DentVideo week has none) is measured the same way when it can be.
    for (const asset of stagedUserAssets.filter(Boolean)) {
      const probed = await probeVideoSize(asset).catch(() => undefined);
      if (probed) sources.push({ kind: "footage", name: path.basename(asset), ...probed, upscale: +fullFrameUpscale("footage", probed, frame).toFixed(3) });
    }
  }
  const logo = frame && outputScale && stagedLogo ? await sharpLogo(path.join(assetDir, path.basename(logoSrc!)), logoStyle, outputScale) : undefined;
  if (logo) sources.push(logo.source);
  const drawnLogoStyle = logo?.style ?? logoStyle;

  // The footage fields only chose the clips; the composition draws nothing from them.
  const shown = withoutFootageFields(filled.plan);
  const inputProps = {
    plan: plan.theme === "clinical" ? { ...shown, backgrounds: backgroundSrcs.length ? (photoPaths as [string, ...string[]]) : undefined } : plan.backgrounds && !backgroundSrcs.length ? { ...shown, backgrounds: undefined } : shown,
    ...(backgroundSrcs.length ? { backgroundSrcs } : {}),
    footage: filled.footage,
    voiceoverSrc: stagedVoiceover,
    musicSrc: stagedMusic,
    watermark,
    logoSrc: stagedLogo,
    ...(stagedLogo && drawnLogoStyle ? { logoStyle: drawnLogoStyle } : {}),
    ...(args.wordTimings?.length ? { wordTimings: args.wordTimings } : {}),
    ...(args.allowUnsignedDiagrams ? { allowUnsignedDiagrams: true } : {}),
    ...(args.progressBar ? { progressBar: true } : {}),
  };
  // The clinical look reports what its layout could not avoid as "DV-QA ..." browser warnings.
  const qa = new Set<string>();
  const onBrowserLog = (log: { text: string }) => {
    const m = /DV-QA (.*)/.exec(log.text);
    if (m && !qa.has(m[1])) {
      qa.add(m[1]);
      onWarn?.(`layout: ${m[1]}`);
    }
  };

  // Use a specific browser binary when one is configured (a dev box with a
  // preinstalled chrome-headless-shell); otherwise Remotion's own download.
  // REMOTION_CHROME_MODE=chrome-for-testing lets that binary be a full Chrome.
  const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE || null;
  const chromeMode = process.env.REMOTION_CHROME_MODE === "chrome-for-testing" ? ("chrome-for-testing" as const) : undefined;
  // Sized to the box (capacity.ts): x264 preset, footage cache, decoder threads.
  const tuning = args.tuning ?? renderTuning();

  const composition = await selectComposition({
    serveUrl,
    id: COMPOSITION_ID,
    inputProps,
    browserExecutable,
    ...(chromeMode ? { chromeMode } : {}),
  });

  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    outputLocation: outputPath,
    inputProps,
    concurrency,
    // Short-form is watched on a phone over cellular; a visually lossless
    // encode at a sane bitrate beats a pristine file nobody waits for.
    // A 2K render (resolution.ts) is drawn at outputScale device pixels per
    // authored pixel, captured lossless and encoded at ENCODE.crf: Instagram
    // and TikTok recompress whatever they get, so they get a clean source.
    ...(outputScale
      ? encodeOptions(outputScale, { ...ENCODE, ...args.encode })
      : { crf: 23 }),
    x264Preset: tuning.x264Preset,
    offthreadVideoCacheSizeInBytes: tuning.offthreadVideoCacheSizeInBytes,
    offthreadVideoThreads: tuning.offthreadVideoThreads,
    browserExecutable,
    ...(chromeMode ? { chromeMode } : {}),
    onProgress: onProgress ? ({ progress }) => onProgress(progress) : undefined,
    onBrowserLog,
  });

  // The file that gets posted is the one measured: -14 LUFS / -1 dBTP whatever
  // path the audio took to get here (loudness-guard.ts). Best effort: a failed
  // check leaves the render as it came out.
  let loudness: LoudnessGuardResult | undefined;
  if (stagedVoiceover || stagedMusic) {
    loudness = await enforceLoudness(outputPath).catch((e: Error) => {
      onWarn?.(`loudness check failed: ${e.message}`);
      return undefined;
    });
    if (loudness?.corrected) {
      onWarn?.(
        `audio loudness corrected: ${loudness.before.I} LUFS / ${loudness.before.TP} dBTP -> ${loudness.after.I} LUFS / ${loudness.after.TP} dBTP`,
      );
    }
  }

  // For the week (week.ts takeFootage): its render callback returns only this file's path.
  noteFootage(outputPath, shownClips);
  if (outputScale) noteSources(outputPath, sources);

  const out = outputScale ? outputSize(composition, outputScale) : { width: composition.width, height: composition.height };
  return {
    outputPath,
    durationSec: totalSeconds(plan),
    width: out.width,
    height: out.height,
    missingFootage,
    footageIds: clipIds,
    ...(loudness ? { loudness } : {}),
    ...(outputScale ? { sources } : {}),
  };
}

/** The renderMedia options of a 2K render (JPEG capture only when a bench asks for it, at its quality). */
function encodeOptions(scale: number, e: typeof ENCODE & { jpegQuality?: number }) {
  return {
    scale,
    crf: e.crf,
    imageFormat: e.imageFormat,
    ...(e.imageFormat === "jpeg" ? { jpegQuality: e.jpegQuality ?? 95 } : {}),
    pixelFormat: e.pixelFormat,
    audioBitrate: e.audioBitrate,
  };
}

/**
 * The logo of a 2K render: its visible pixels (the style's, else the PNG's
 * own size inside its crop), the style the composition is given (its pixels
 * reduced so the existing cap, LOGO_MAX_UPSCALE in authored px, lands at
 * MAX_SOURCE_UPSCALE in device px: a small logo is drawn smaller and sharp
 * rather than enlarged), and what was drawn at its largest (the sign-off).
 */
async function sharpLogo(file: string, style: LogoStyle | undefined, scale: number): Promise<{ style?: LogoStyle; source: SourceSize } | undefined> {
  const png = imageSize(await fs.readFile(file).catch(() => Buffer.alloc(0)));
  const visible =
    style?.pixels ??
    (png ? { width: Math.max(1, Math.round(png.width * (style?.crop?.w ?? 1))), height: Math.max(1, Math.round(png.height * (style?.crop?.h ?? 1))) } : undefined);
  if (!visible) return undefined;
  if (!style) {
    // No style: LogoMark draws it within 80 % x 75 % of the sign-off box, object-fit contain, no cap.
    const fit = Math.min((CTA_LOGO.maxWidth * 0.8) / visible.width, (CTA_LOGO.maxHeight * 0.75) / visible.height);
    return { source: { kind: "logo", name: "logo", ...visible, upscale: +(fit * scale).toFixed(3) } };
  }
  const pixels = logoPixelsForScale(visible, scale, LOGO_MAX_UPSCALE);
  const sharp: LogoStyle = { ...style, pixels };
  const drawn = Math.max(logoBox(style.aspect, CTA_LOGO, pixels).width, logoBox(style.aspect, VIDEO_CORNER_LOGO, pixels).width);
  return { style: sharp, source: { kind: "logo", name: "logo", ...visible, upscale: +((drawn * scale) / visible.width).toFixed(3) } };
}

/** Width and height of a local video file's first video stream (ffprobe). */
async function probeVideoSize(file: string): Promise<{ width: number; height: number } | undefined> {
  const { execFile } = await import("node:child_process");
  const out = await new Promise<string>((resolve, reject) =>
    execFile("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", file], { timeout: 20_000 }, (e, stdout) => (e ? reject(e) : resolve(stdout))),
  );
  const m = /^(\d+)x(\d+)/.exec(out.trim());
  return m ? { width: Number(m[1]), height: Number(m[2]) } : undefined;
}

/** Exported for the job layer: where each scene begins, for progress reporting. */
export { sceneOffsets };

/**
 * A footage scene whose clip could not be had (no PEXELS_API_KEY, no result,
 * a failed download) is drawn as a statement card with its caption. One with no
 * caption either would ship an empty frame — never acceptable — so its time
 * goes to the scene before it (or after it, for the first scene), keeping
 * the total length the narration was timed to. Footage indices are remapped.
 */
export function withoutEmptyFootage(plan: ScenePlan, footage: Record<string, string>): { plan: ScenePlan; footage: Record<string, string> } {
  const folded = foldEmptyFootage(plan, footage);
  // F17 (2026-12-03): a captioned footage scene whose clip could not be had
  // drew its caption over a dimmed, empty brand background, which reads as
  // filler. It becomes the statement card it effectively is.
  const clipless = (s: ScenePlan["scenes"][number], i: number) => s.kind === "footage" && !folded.footage[String(i)] && !!s.caption?.trim();
  if (!folded.plan.scenes.some(clipless)) return folded;
  const scenes = folded.plan.scenes.map((s, i) =>
    clipless(s, i) && s.kind === "footage" ? { kind: "statement" as const, text: s.caption!.trim(), seconds: s.seconds } : s,
  );
  return { plan: { ...folded.plan, scenes } as ScenePlan, footage: folded.footage };
}

function foldEmptyFootage(plan: ScenePlan, footage: Record<string, string>): { plan: ScenePlan; footage: Record<string, string> } {
  const empty = (i: number) => {
    const s = plan.scenes[i];
    return s.kind === "footage" && !footage[String(i)] && !s.caption?.trim();
  };
  if (!plan.scenes.some((_, i) => empty(i)) || plan.scenes.every((_, i) => empty(i))) return { plan, footage };
  const scenes = plan.scenes.map((s) => ({ ...s }));
  const keep = scenes.map((_, i) => !empty(i));
  const max = LIMITS.sceneSeconds.max;
  scenes.forEach((s, i) => {
    if (keep[i]) return;
    // Its time goes to the neighbours, each only up to the per-scene limit.
    const prev = scenes.slice(0, i).map((_, j) => j).reverse().find((j) => keep[j]);
    const next = scenes.map((_, j) => j).find((j) => j > i && keep[j]);
    const targets = [prev, next].filter((j): j is number => j !== undefined);
    const room = targets.reduce((r, j) => r + Math.max(0, max - scenes[j].seconds), 0);
    if (room + 1e-6 < s.seconds) {
      keep[i] = true; // nowhere to put it: keep the scene (brand background) rather than break the plan
      return;
    }
    let left = s.seconds;
    for (const j of targets) {
      const add = Math.min(left, max - scenes[j].seconds);
      scenes[j].seconds = Math.round((scenes[j].seconds + add) * 100) / 100;
      left -= add;
    }
  });
  const remapped: Record<string, string> = {};
  let n = 0;
  scenes.forEach((_, i) => {
    if (!keep[i]) return;
    if (footage[String(i)]) remapped[String(n)] = footage[String(i)];
    n++;
  });
  return { plan: { ...plan, scenes: scenes.filter((_, i) => keep[i]) } as ScenePlan, footage: remapped };
}

