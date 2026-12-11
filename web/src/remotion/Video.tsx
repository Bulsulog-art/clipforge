// GENERATED from worker/src/remotion/Video.tsx by scripts/sync-remotion.mjs — do not edit here.
// Edit the worker file and re-run the script; web/src/remotion/sync.test.ts checks they match.
import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { isNotOpeningBackground, isRetiredBackground, isStockRoomBackground, scenePlanSchema, sceneFrames, sceneOffsets } from "./scene-plan";
import type { ScenePlan } from "./scene-plan";
import { brandTheme, localizeTheme, safeFrame, theme as resolveTheme } from "./theme";
import { isRtl } from "./script";
import { sceneClock, sceneWindows, windowOpacity, type SceneWindow } from "./animation";
import { SceneView } from "./scenes/index";
import { Watermark } from "./Watermark";
import { Disclaimer, disclaimerFrom } from "./Disclaimer";
import { LogoMark } from "./LogoMark";
import { VIDEO_CORNER_LOGO, logoStyleSchema, type LogoStyle } from "./logo-style";
import type { Theme } from "./theme";
import { BackgroundLayer, PhotoBackdrop } from "./background-layer";
import { photoTheme } from "./photo-overlay";
import { ClinicalVideo } from "./clinical/ClinicalVideo";

/**
 * Props the renderer is handed. The plan travels as data alongside the two
 * things that are resolved at render time and deliberately kept out of it:
 * where each footage scene's file actually lives, and where the narration
 * audio was written.
 */
export const videoPropsSchema = z.object({
  plan: scenePlanSchema,
  /** Resolved footage path per scene index. Missing entries degrade gracefully. */
  footage: z.record(z.string(), z.string()).default({}),
  /** Narration track, already rendered to a file by the TTS step. */
  voiceoverSrc: z.string().optional(),
  musicSrc: z.string().optional(),
  /** Free renders carry the mark; subscribers do not. */
  watermark: z.boolean().default(false),
  /** A client's logo, staged like the audio; shown small in the top corner. */
  logoSrc: z.string().optional(),
  /** How to draw the logo, from analysing it (dental/logo.ts). Absent: a light chip. */
  logoStyle: logoStyleSchema.optional(),
  /**
   * The plan's background photos as the renderer staged them (render-plan.ts),
   * parallel to plan.backgrounds. Absent: plan.backgrounds are used as-is,
   * which is what the browser preview does (they are web paths).
   */
  backgroundSrcs: z.array(z.string()).max(8).optional(),
  /**
   * How much larger to draw the no-logo clinic-name chip. Renders never set it
   * (1). The browser preview does: it shows the frame about 280 px wide, where
   * the chip's 30 px type came out near 8 px and a clinic could not read its
   * own name (first-customer audit, 2026-12-05).
   */
  clinicNameScale: z.number().min(1).max(2).optional(),
  /**
   * The narration's word timings ({w, s, e} in seconds), when known: the clinical
   * look starts each scene's keyword highlight on the word's spoken start. Absent:
   * a fixed delay (never a failure).
   */
  wordTimings: z.array(z.object({ w: z.string(), s: z.number(), e: z.number() })).max(2000).optional(),
  /**
   * Draw code diagrams a dentist has not signed off yet (clinical/topic.ts DIAGRAMS).
   * Only sample-review renders set it; a clinic's week never does.
   */
  allowUnsignedDiagrams: z.boolean().optional(),
  /** The clinical look's story-style progress bar (optional, to be A/B judged). */
  progressBar: z.boolean().optional(),
});

export type VideoProps = z.infer<typeof videoPropsSchema>;

/**
 * The photos the composition draws: the files the renderer staged, else the
 * plan's library paths, and never a photo retired after the background audit
 * (KM-85), so a plan stored before it renders without the office chair.
 * A photo that must not open a video (isNotOpeningBackground: frame 0, the
 * poster) moves behind the first one that may; alone, it is not drawn. A
 * stock treatment room (isStockRoomBackground) never ends the list, which
 * sits behind the sign-off with the clinic's logo and name: it trades places
 * with the nearest photo before it that is not a stock room, never with the
 * opener (frame 0 and the poster stay); with none, the trailing stock rooms
 * are not drawn, unless only stock rooms are left. The suggestion engine
 * applies the same rule (dentvid/backgrounds/suggest.ts closing), and the
 * browser preview draws with this same function.
 */
export function shownPhotos(plan: Pick<ScenePlan, "backgrounds">, backgroundSrcs?: string[]): string[] {
  const photos = (backgroundSrcs?.length ? backgroundSrcs : plan.backgrounds ?? []).filter((src) => !isRetiredBackground(src));
  const first = photos.findIndex((src) => !isNotOpeningBackground(src));
  if (first < 0) return [];
  const out = first === 0 ? photos : [photos[first], ...photos.filter((_, i) => i !== first)];
  const last = out.length - 1;
  if (!isStockRoomBackground(out[last])) return out;
  for (let i = last - 1; i >= 1; i--) {
    if (!isStockRoomBackground(out[i])) return [...out.slice(0, i), out[last], ...out.slice(i + 1, last), out[i]];
  }
  let end = last;
  while (end >= 0 && isStockRoomBackground(out[end])) end--;
  return end < 0 ? out : out.slice(0, end + 1);
}

/**
 * The whole video.
 *
 * Each scene is its own Sequence, so a scene component only ever sees frames
 * counted from its own start — no scene has to know where it sits in the
 * timeline, which is what keeps them independently testable and reorderable.
 *
 * Scenes cross-fade rather than hard-cut. A hard cut between two full-bleed
 * type frames reads as a glitch; eight frames of overlap reads as an edit.
 */
export const ClipForgeVideo: React.FC<VideoProps> = (props) =>
  props.plan.theme === "clinical" ? <ClinicalVideo {...props} asStatic={asStatic} /> : <ThemedVideo {...props} />;

const ThemedVideo: React.FC<VideoProps> = ({
  plan,
  footage,
  voiceoverSrc,
  musicSrc,
  watermark,
  logoSrc,
  logoStyle,
  backgroundSrcs,
  clinicNameScale,
}) => {
  // The language's fonts and script rules (Japanese, Arabic), then the clinic's colours.
  const t = localizeTheme(brandTheme(resolveTheme(plan.theme), plan.brandColor, plan.brandAccent), plan.language);
  const rtl = isRtl(plan.language);
  const photos = shownPhotos(plan, backgroundSrcs);
  // Over photos, muted and accent text are lifted just enough to stay readable (photo-overlay.ts).
  const sceneTheme = photos.length ? photoTheme(t) : t;
  const offsets = sceneOffsets(plan);
  const windows = sceneWindows(offsets, plan.scenes.map(sceneFrames));
  const logo = logoSrc ? { src: asStatic(logoSrc), style: logoStyle } : undefined;
  // The sign-off shows the logo large; the corner mark steps aside for it.
  const ctaIndex = logo || plan.clinic ? plan.scenes.findIndex((s) => s.kind === "cta") : -1;
  const { fps, durationInFrames } = useVideoConfig();

  return (
    // lang picks the right glyph shapes (Japanese, not Chinese, kanji); dir
    // lays Arabic out right to left — text, list rows, the compare columns.
    <AbsoluteFill lang={plan.language} dir={rtl ? "rtl" : "ltr"} style={{ backgroundColor: t.background[0] }}>
      {photos.length ? <BackgroundLayer srcs={photos} theme={t} /> : null}
      <PhotoBackdrop.Provider value={photos.length > 0}>
      {plan.scenes.map((scene, i) => {
        const win = windows[i];
        const durationInFrames = win.durationInFrames;
        return (
          <Sequence
            key={i}
            from={win.from}
            durationInFrames={durationInFrames}
            // Scenes overlap by the fade length so the outgoing frame is still
            // on screen while the next one comes up.
            layout="none"
          >
            <FadingScene
              index={i}
              scene={scene}
              theme={sceneTheme}
              durationInFrames={durationInFrames}
              window={win}
              footageSrc={footage[String(i)]}
              logo={logo}
              clinic={plan.clinic}
              notice={!!plan.disclaimer}
            />
          </Sequence>
        );
      })}
      </PhotoBackdrop.Provider>

      {voiceoverSrc ? <Audio src={asStatic(voiceoverSrc)} /> : null}
      {/* Music sits well under narration; it is texture, not content. */}
      {musicSrc ? <Audio src={asStatic(musicSrc)} volume={voiceoverSrc ? 0.12 : 0.35} /> : null}

      {plan.disclaimer ? <Disclaimer text={plan.disclaimer} theme={t} from={disclaimerFrom(windows[windows.length - 1].from, durationInFrames, fps)} /> : null}
      {watermark ? <Watermark theme={t} /> : null}
      {logo ? (
        <ClinicLogo
          src={logo.src}
          style={logo.style}
          theme={t}
          hideFrom={ctaIndex >= 0 ? offsets[ctaIndex] : undefined}
          rtl={rtl}
        />
      ) : plan.clinic ? (
        <ClinicName name={plan.clinic} theme={t} hideFrom={ctaIndex >= 0 ? offsets[ctaIndex] : undefined} rtl={rtl} grow={clinicNameScale} />
      ) : null}
    </AbsoluteFill>
  );
};

/**
 * A clinic with no logo still signs every frame: its name, small, where the
 * logo would sit (under the platform header), on a quiet chip. Steps aside
 * for the sign-off, which shows the name large.
 */
const ClinicName: React.FC<{ name: string; theme: Theme; hideFrom?: number; rtl?: boolean; grow?: number }> = ({ name, theme, hideFrom, rtl, grow = 1 }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const safe = safeFrame(width, height);
  const side = Math.round(width * 0.06);
  // `grow` is 1 in every render; only the small browser preview enlarges the chip.
  const scale = (width / 1080) * grow;
  const opacity =
    hideFrom === undefined
      ? 1
      : interpolate(frame, [hideFrom - 4, hideFrom + 6], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (opacity <= 0) return null;
  return (
    <div
      style={{
        position: "absolute",
        top: safe.top,
        ...(rtl ? { left: side } : { right: side }),
        maxWidth: width * Math.min(0.86, 0.6 * grow),
        opacity,
        fontFamily: theme.bodyFont,
        fontSize: 30 * scale,
        fontWeight: 600,
        color: theme.onAccent,
        background: theme.accent,
        padding: `${10 * scale}px ${22 * scale}px`,
        borderRadius: 999,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
      }}
    >
      {name}
    </div>
  );
};

/** Wraps a scene in its own fade so the component itself never thinks about it. */
const FadingScene: React.FC<{
  index: number;
  scene: ScenePlan["scenes"][number];
  theme: ReturnType<typeof resolveTheme>;
  durationInFrames: number;
  window: SceneWindow;
  footageSrc?: string;
  logo?: { src: string; style?: LogoStyle };
  clinic?: string;
  notice?: boolean;
}> = ({ index, scene, theme, durationInFrames, window, footageSrc, logo, clinic, notice }) => {
  const frame = useCurrentFrame();
  // The opening scene is already in motion at frame 0 (animation.ts OPENING_HEAD_START).
  const clock = sceneClock(index, frame);
  return (
    <AbsoluteFill style={{ opacity: windowOpacity(frame, window) }}>
      <SceneView
        scene={scene}
        theme={theme}
        frame={clock}
        durationInFrames={durationInFrames}
        footageSrc={footageSrc}
        logo={logo}
        clinic={clinic}
        notice={notice}
      />
    </AbsoluteFill>
  );
};

/**
 * The clinic's logo, top right, on the chip its analysis asked for: a light
 * chip for a dark mark (logos are drawn for white letterheads, and a dark
 * logo straight on a dark brand background vanishes), a deep brand chip for
 * a white mark, none for a logo that brings its own background.
 * Set below the top ~13%: Reels and TikTok draw their own header and camera
 * and search icons there. Steps aside as the sign-off, which shows the logo
 * large, comes in.
 */
const ClinicLogo: React.FC<{ src: string; style?: LogoStyle; theme: Theme; hideFrom?: number; rtl?: boolean }> = ({
  src,
  style,
  theme,
  hideFrom,
  rtl,
}) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const safe = safeFrame(width, height);
  const side = Math.round(width * 0.06);
  const opacity =
    hideFrom === undefined
      ? 1
      : interpolate(frame, [hideFrom - 4, hideFrom + 6], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (opacity <= 0) return null;
  return (
    // Mirrored in a right-to-left video: the mark sits at the reading start's opposite corner, top left.
    // Its top edge on the safe line under the platform header (theme.ts SAFE_ZONES).
    <div style={{ position: "absolute", top: safe.top, ...(rtl ? { left: side } : { right: side }), opacity }}>
      <LogoMark src={src} style={style} theme={theme} size={VIDEO_CORNER_LOGO} />
    </div>
  );
};

/**
 * Staged files are named relative to the public folder; URLs pass through —
 * including blob: and data: URLs, which is what the browser preview hands it
 * for a logo the visitor has only just picked (web/src/components/dentvid/live-preview.tsx).
 */
export function asStatic(src: string): string {
  return /^(https?|blob|data):/.test(src) ? src : staticFile(src);
}
