// GENERATED from worker/src/remotion/clinical/ClinicalVideo.tsx by scripts/sync-remotion.mjs — do not edit here.
// Edit the worker file and re-run the script; web/src/remotion/sync.test.ts checks they match.
import React, { useMemo } from "react";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { Scene, ScenePlan } from "../scene-plan";
import { isRetiredBackground } from "../scene-plan";
import { isRtl } from "../script";
import { disclaimerFrom } from "../theme";
import type { LogoStyle } from "../logo-style";
import { LOGO_MAX_UPSCALE } from "../logo-style";
import { INK, INK_MUTED, PANEL, PAPER, roles as rolesOf, tintedPanel, type Roles } from "./roles";
import { frameIn, levelsGain, metaOf, shownLuma } from "./photos";
import {
  BODY_FONT,
  MOTION,
  SAFE,
  T,
  blockHeight,
  compareMarks,
  fitLines,
  pickSide,
  SHEET,
  sheetPlace,
  inkBox,
  lineIn,
  boxIn,
  mainLine,
  outsideSafe,
  planClinical,
  textOut,
  type ClinicalScene,
  type Fitted,
  type Highlight,
  type Rect,
  type TimedWord,
} from "./layout";
import { measureText, measureTracked } from "./measure";
import { Diagram } from "./diagrams";
import { bare } from "./topic";

/**
 * The clinical house look (theme "clinical"): bright photos with no wash, text
 * only on opaque white cards and panels, one brand colour split into four roles,
 * code-drawn diagrams, hard cuts. The spec and its reasons: docs/QUALITY.md,
 * "Video quality v2". Every number lives in layout.ts, where the tests hold it.
 *
 * Problems the layout could not avoid (a line that does not fit at the 80 %
 * floor, a text box outside the safe area) are printed as "DV-QA ..." browser
 * warnings; render-plan.ts collects them into the render's warnings.
 */

export type ClinicalProps = {
  plan: ScenePlan;
  footage: Record<string, string>;
  voiceoverSrc?: string;
  musicSrc?: string;
  logoSrc?: string;
  logoStyle?: LogoStyle;
  backgroundSrcs?: string[];
  wordTimings?: TimedWord[];
  allowUnsignedDiagrams?: boolean;
  progressBar?: boolean;
  watermark?: boolean;
  asStatic: (src: string) => string;
};

const PILL = { x: SAFE.x0, h: 84, tile: 64, pad: 10 } as const;
const PROGRESS = { h: 6, gap: 8 } as const;
/** Room kept free at the foot of the safe area while a market's notice is up. */
const NOTICE_ROOM = 300;

const reported = new Set<string>();
function qa(msg: string): void {
  if (reported.has(msg)) return;
  reported.add(msg);
  // eslint-disable-next-line no-console
  console.warn(`DV-QA ${msg}`);
}

function resolveSrc(src: string, asStatic: (s: string) => string): string {
  return /^(https?:|\/|data:|blob:)/.test(src) ? src : asStatic(src);
}

export const ClinicalVideo: React.FC<ClinicalProps> = (props) => {
  const { plan, footage, voiceoverSrc, musicSrc, logoSrc, logoStyle, backgroundSrcs, wordTimings, allowUnsignedDiagrams, progressBar, asStatic } = props;
  const { durationInFrames, fps } = useVideoConfig();
  const r = rolesOf(plan.brandColor);
  const rtl = isRtl(plan.language);
  const photos = useMemo(
    () => (backgroundSrcs?.length ? backgroundSrcs : plan.backgrounds ?? []).filter((s) => !isRetiredBackground(s) && metaOf(s)),
    [backgroundSrcs, plan.backgrounds],
  );
  const cp = useMemo(
    () => planClinical(plan, { photos, words: wordTimings, allowUnsignedDiagrams, footage }),
    [plan, photos, wordTimings, allowUnsignedDiagrams, footage],
  );
  for (const n of cp.notes) qa(n);
  const noticeFrom = plan.disclaimer ? disclaimerFrom(cp.scenes[cp.scenes.length - 1].from, durationInFrames, fps) : Infinity;
  const endIndex = cp.scenes.findIndex((s) => s.layout === "end");
  const hasPill = !!(logoSrc || plan.clinic);
  const pillTop = SAFE.y0 + (progressBar ? PROGRESS.h + PROGRESS.gap * 2 : 0);
  const topY = hasPill ? pillTop + PILL.h + 40 : SAFE.y0;
  const logo = logoSrc ? resolveSrc(logoSrc, asStatic) : undefined;

  return (
    <AbsoluteFill lang={plan.language} dir={rtl ? "rtl" : "ltr"} style={{ backgroundColor: PAPER }}>
      {cp.scenes.map((cs) => {
        const scene = plan.scenes[cs.index];
        const yMax = cs.from + cs.frames > noticeFrom ? SAFE.y1 - NOTICE_ROOM : SAFE.y1;
        return (
          <Sequence key={cs.index} from={cs.from} durationInFrames={cs.frames} layout="none">
            <SceneView
              cs={cs}
              scene={scene}
              r={r}
              highlight={cp.highlight}
              last={cs.index === cp.scenes.length - 1}
              topY={topY}
              yMax={yMax}
              rtl={rtl}
              language={plan.language}
              clinic={plan.clinic}
              logo={logo}
              logoStyle={logoStyle}
              footageSrc={footage[String(cs.index)] ? resolveSrc(footage[String(cs.index)], asStatic) : undefined}
              asStatic={asStatic}
              allowUnsignedDiagrams={!!allowUnsignedDiagrams}
            />
          </Sequence>
        );
      })}
      {voiceoverSrc ? <Audio src={resolveSrc(voiceoverSrc, asStatic)} /> : null}
      {musicSrc ? <Audio src={resolveSrc(musicSrc, asStatic)} volume={voiceoverSrc ? 0.12 : 0.35} /> : null}
      {progressBar ? <Progress cp={cp} r={r} /> : null}
      {hasPill ? <LogoPill top={pillTop} name={plan.clinic} logo={logo} logoStyle={logoStyle} r={r} hideFrom={endIndex >= 0 ? cp.scenes[endIndex].from : undefined} /> : null}
      {plan.disclaimer ? <Notice text={plan.disclaimer} from={noticeFrom} /> : null}
    </AbsoluteFill>
  );
};

// MARK: - Scenes

type SceneArgs = {
  cs: ClinicalScene;
  scene: Scene;
  r: Roles;
  highlight: Highlight;
  last: boolean;
  topY: number;
  yMax: number;
  rtl: boolean;
  language?: string;
  clinic?: string;
  logo?: string;
  logoStyle?: LogoStyle;
  footageSrc?: string;
  asStatic: (s: string) => string;
  allowUnsignedDiagrams: boolean;
};

const SceneView: React.FC<SceneArgs> = (a) => {
  switch (a.cs.layout) {
    case "card":
      return <CardScene {...a} />;
    case "split":
      return <SplitScene {...a} />;
    case "diagram":
      return <DiagramScene {...a} />;
    case "end":
      return <EndScene {...a} />;
    case "footage":
      return <FootageScene {...a} />;
  }
};

/** The photo in a window, framed by photos.ts (cover, focal point, push within 1.1x of source pixels, neutral levels). */
const Photo: React.FC<{ src: string; crop: "wide" | "tight"; x?: number; y?: number; w: number; h: number; progress: number; asStatic: (s: string) => string }> = ({
  src,
  crop,
  x = 0,
  y = 0,
  w,
  h,
  progress,
  asStatic,
}) => {
  const meta = metaOf(src)!;
  const f = frameIn(w, h, meta, crop, progress);
  const gain = levelsGain(shownLuma(meta, f, h));
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, overflow: "hidden" }}>
      <Img
        src={resolveSrc(src, asStatic)}
        style={{ position: "absolute", left: f.left, top: f.top, width: f.width, height: f.height, maxWidth: "none", filter: gain > 1 ? `brightness(${gain})` : undefined }}
      />
    </div>
  );
};

/** The text block's exit: fades and lifts before a hard cut (never two text sets at once). */
function useOut(frames: number, last: boolean): { opacity: number; y: number } {
  const frame = useCurrentFrame();
  return textOut(frame, frames, last);
}

/** Lines of text, placed absolutely, each rising in on its own; the keyword highlighted. */
const Lines: React.FC<{
  fit: Fitted;
  role: { weight: number; lh: number; font: string };
  x: number;
  y: number;
  width: number;
  color: string;
  from: number;
  /** No entrance: frame 0 of the video shows the whole hook. */
  still?: boolean;
  align?: "start" | "center";
  keyword?: string;
  highlightAt?: number;
  highlight?: Highlight;
  r: Roles;
  firstLine?: number;
  tracking?: number;
  upper?: boolean;
}> = ({ fit, role, x, y, width, color, from, still, align = "start", keyword, highlightAt, highlight, r, firstLine = 0, tracking, upper }) => {
  const frame = useCurrentFrame();
  const lh = fit.size * role.lh;
  let marked = false;
  return (
    <>
      {fit.lines.map((line, i) => {
        const a = still ? { opacity: 1, y: 0 } : lineIn(frame, firstLine + i, from);
        const words = line.split(" ");
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x,
              top: y + i * lh + a.y,
              width,
              opacity: a.opacity,
              fontFamily: role.font,
              fontWeight: role.weight,
              fontSize: fit.size,
              lineHeight: `${lh}px`,
              letterSpacing: tracking ? `${tracking}em` : undefined,
              textTransform: upper ? "uppercase" : undefined,
              color,
              textAlign: align,
              whiteSpace: "pre",
            }}
          >
            {keyword && !marked && words.some((w) => bare(w) === keyword)
              ? words.map((w, k) => {
                  const hit = !marked && bare(w) === keyword;
                  if (hit) marked = true;
                  return (
                    <React.Fragment key={k}>
                      {k ? " " : ""}
                      {hit ? <Marked word={w} at={highlightAt ?? 0} style={highlight ?? "underline"} r={r} /> : w}
                    </React.Fragment>
                  );
                })
              : line}
          </div>
        );
      })}
    </>
  );
};

/** The keyword: brandInk, with a brandTint underline (or tint box) wiping in over 10 frames from its spoken start. */
const Marked: React.FC<{ word: string; at: number; style: Highlight; r: Roles }> = ({ word, at, style, r }) => {
  const frame = useCurrentFrame();
  const p = Math.min(1, Math.max(0, (frame - at) / MOTION.wipe));
  const e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
  return (
    <span style={{ position: "relative", display: "inline-block", color: e > 0 ? r.brandInk : undefined }}>
      <span
        aria-hidden
        style={{
          position: "absolute",
          zIndex: -1,
          left: "-0.06em",
          right: "-0.06em",
          ...(style === "underline" ? { bottom: "0.02em", height: "0.34em" } : { top: "0.02em", bottom: "-0.02em" }),
          borderRadius: style === "underline" ? 6 : 12,
          background: r.brandTint,
          transform: `scaleX(${e})`,
          transformOrigin: "left center",
        }}
      />
      <span style={{ position: "relative" }}>{word}</span>
    </span>
  );
};

function keywordOf(scene: Scene, cs: ClinicalScene): string | undefined {
  const line = mainLine(scene);
  if (!line || cs.keyword === undefined) return undefined;
  return bare(line.split(/\s+/).filter(Boolean)[cs.keyword] ?? "");
}

function checkSafe(cs: ClinicalScene, rects: Rect[], fits: Fitted[]): void {
  for (const o of outsideSafe(rects)) qa(`scene ${cs.index} ${cs.layout}: ${o.what} outside the safe area (${Math.round(o.x0)},${Math.round(o.y0)})-(${Math.round(o.x1)},${Math.round(o.y1)})`);
  fits.forEach((f) => {
    if (f.overflow) qa(`scene ${cs.index} ${cs.layout}: "${f.lines.join(" ")}" does not fit at the 80 % floor; shorten it at review`);
  });
}

/** The scene's main text role and string. */
function mainRole(scene: Scene) {
  return scene.kind === "hook" ? T.hook : T.statement;
}

// A. Card over photo (hook, statement, and anything that falls back to it).
const CardScene: React.FC<SceneArgs> = ({ cs, scene, r, highlight, last, topY, yMax, asStatic, language }) => {
  const frame = useCurrentFrame();
  const out = useOut(cs.frames, last);
  const still = cs.index === 0;
  const W = 875;
  const BAR = 16;
  const PAD = 52;
  const tx = SAFE.x0 + BAR + PAD;
  const tw = W - BAR - PAD * 2;
  const eyebrow = cs.eyebrow ? fitLines(cs.eyebrow, T.eyebrow, tw, (t, s, w, f) => measureTracked(t, s, w, f, T.eyebrow.tracking)) : undefined;
  const text = mainLine(scene) ?? (scene.kind === "list" ? scene.items.join(" · ") : scene.kind === "compare" ? `${scene.left.text} · ${scene.right.text}` : "");
  const items = scene.kind === "list" ? scene.items : scene.kind === "compare" ? [scene.left.text, scene.right.text] : undefined;
  if (!items && !text.trim()) {
    // A footage scene whose clip did not resolve and that has no caption: the photo
    // alone, never an empty card with only an eyebrow on it.
    return (
      <AbsoluteFill>
        {cs.shot ? <Photo src={cs.shot.src} crop={cs.shot.crop} w={1080} h={1920} progress={frame / cs.frames} asStatic={asStatic} /> : <AbsoluteFill style={{ background: PANEL }} />}
      </AbsoluteFill>
    );
  }
  const main = items ? undefined : fitLines(text, mainRole(scene), tw, measureText);
  const eyebrowH = eyebrow ? T.eyebrow.size * T.eyebrow.lh + 22 : 0;
  const rows = items ? itemRows(items, tw, scene.kind === "compare") : undefined;
  const bodyH = main ? blockHeight(main.lines.length, main.size, mainRole(scene).lh) : rows!.height;
  const h = PAD + eyebrowH + bodyH + PAD;
  const bottomTop = Math.min(SAFE.y1, yMax) - h;
  // The card goes where it hides less of the photo's subject (KM-208).
  const side = cs.shot ? pickSide(metaOf(cs.shot.src)!, cs.shot.crop, { y0: topY, y1: topY + h }, { y0: bottomTop, y1: bottomTop + h }) : cs.cardAt ?? "bottom";
  const top = side === "top" ? topY : bottomTop;
  // The card arrives with its first line, never as an empty white box (KM-206).
  const enter = still ? { opacity: 1, y: 0 } : boxIn(frame);
  const rects: Rect[] = [];
  if (eyebrow) rects.push(inkBox(tx, top + PAD, eyebrow.widths, eyebrow.size, T.eyebrow.lh, "eyebrow"));
  if (main) rects.push(inkBox(tx, top + PAD + eyebrowH, main.widths, main.size, mainRole(scene).lh, "headline"));
  checkSafe(cs, rects, [eyebrow, main].filter(Boolean) as Fitted[]);
  return (
    <AbsoluteFill>
      {cs.shot ? <Photo src={cs.shot.src} crop={cs.shot.crop} w={1080} h={1920} progress={frame / cs.frames} asStatic={asStatic} /> : <AbsoluteFill style={{ background: PANEL }} />}
      <div style={{ position: "absolute", inset: 0, opacity: out.opacity, transform: `translateY(${out.y}px)` }}>
        <div
          style={{
            position: "absolute",
            left: SAFE.x0,
            top: top + enter.y,
            opacity: enter.opacity,
            width: W,
            height: h,
            background: PAPER,
            borderRadius: 40,
            boxShadow: "0 18px 50px rgba(14,26,26,0.18), 0 2px 6px rgba(14,26,26,0.08)",
            overflow: "hidden",
          }}
        >
          <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: BAR, background: r.brand }} />
        </div>
        {eyebrow ? <Lines fit={eyebrow} role={T.eyebrow} x={tx} y={top + PAD} width={tw} color={r.brandInk} from={0} still={still} r={r} tracking={T.eyebrow.tracking} /> : null}
        {main ? (
          <Lines
            fit={main}
            role={mainRole(scene)}
            x={tx}
            y={top + PAD + eyebrowH}
            width={tw}
            color={INK}
            from={0}
            firstLine={eyebrow ? 1 : 0}
            still={still}
            keyword={keywordOf(scene, cs)}
            highlightAt={cs.highlightAt}
            highlight={highlight}
            r={r}
          />
        ) : null}
        {rows ? <Rows rows={rows} x={tx} y={top + PAD + eyebrowH} r={r} at={cs.itemsAt ?? []} compare={scene.kind === "compare" ? scene : undefined} language={language} /> : null}
      </div>
    </AbsoluteFill>
  );
};

type RowSet = { fits: Fitted[]; heights: number[]; height: number; compare: boolean; width: number };
const CHIP = T.chip.size;
const ROW_GAP = 24;
/** Opacity of a list or compare row before its word is spoken (KM-212). */
export const GHOST = 0.3;

/** List rows (number chip + item) or compare rows (label line + text), measured. */
function itemRows(items: string[], width: number, compare: boolean): RowSet {
  const textW = compare ? width : width - CHIP - 28;
  const fits = items.map((it) => fitLines(it, T.item, textW, measureText));
  const heights = fits.map((f) => {
    const text = blockHeight(f.lines.length, f.size, T.item.lh);
    return compare ? T.eyebrow.size * T.eyebrow.lh + 10 + text : Math.max(CHIP, text);
  });
  return { fits, heights, height: heights.reduce((a, b) => a + b, 0) + ROW_GAP * Math.max(0, items.length - 1) * (compare ? 1.4 : 1), compare, width };
}

const Rows: React.FC<{ rows: RowSet; x: number; y: number; r: Roles; at: number[]; compare?: Extract<Scene, { kind: "compare" }>; language?: string }> = ({ rows, x, y, r, at, compare, language }) => {
  const frame = useCurrentFrame();
  let cy = y;
  return (
    <>
      {rows.fits.map((f, i) => {
        const top = cy;
        cy += rows.heights[i] + ROW_GAP * (rows.compare ? 1.4 : 1);
        const t = at[i] ?? 8 + i * 10;
        // Rows still to come wait as a faint preview, entering with the first row, and
        // brighten on their word: the sheet never shows a blank reserved space (KM-212).
        const own = lineIn(frame, 0, t);
        const ghost = lineIn(frame, 0, at[0] ?? 8);
        const a = i === 0 ? own : { opacity: Math.max(GHOST * ghost.opacity, own.opacity), y: ghost.y };
        const textH = blockHeight(f.lines.length, f.size, T.item.lh);
        if (compare) {
          const side = i === 0 ? compare.left : compare.right;
          // KM-205: a cross and a check only when the labels themselves say avoid / better (either order).
          const marks = compareMarks(compare.left, compare.right);
          const judged = !!marks;
          const good = marks?.[i] === "good";
          const label = side.label.toLocaleUpperCase((language ?? "en").slice(0, 2));
          return (
            <div key={i} style={{ position: "absolute", left: x, top: top + a.y, width: rows.width, opacity: a.opacity }}>
              <div style={{ display: "flex", alignItems: "center", gap: 14, height: T.eyebrow.size * T.eyebrow.lh }}>
                {judged ? <Mark good={good} r={r} /> : null}
                <span style={{ fontFamily: BODY_FONT, fontWeight: 700, fontSize: T.eyebrow.size, letterSpacing: `${T.eyebrow.tracking}em`, color: !judged || good ? r.brandInk : INK_MUTED }}>{label}</span>
              </div>
              <div style={{ marginTop: 10, position: "relative", height: textH }}>
                <Lines fit={f} role={T.item} x={0} y={0} width={rows.width} color={INK} from={-99} still r={r} />
              </div>
            </div>
          );
        }
        return (
          <div key={i} style={{ position: "absolute", left: x, top: top + a.y, width: rows.width, height: rows.heights[i], opacity: a.opacity }}>
            <div
              style={{
                position: "absolute",
                left: 0,
                top: (rows.heights[i] - CHIP) / 2,
                width: CHIP,
                height: CHIP,
                borderRadius: CHIP / 2,
                // A graphic on white: the brand darkened to 4.5:1, white digit (KM-210).
                background: r.brandInk,
                color: PAPER,
                fontFamily: BODY_FONT,
                fontWeight: 800,
                fontSize: T.chip.digit,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {i + 1}
            </div>
            <Lines fit={f} role={T.item} x={CHIP + 28} y={(rows.heights[i] - textH) / 2} width={rows.width - CHIP - 28} color={INK} from={-99} still r={r} />
          </div>
        );
      })}
    </>
  );
};

/**
 * A compare side's mark: a check on brandInk (the brand darkened to 4.5:1 on white,
 * KM-210) for the better side, a cross on grey for the other. Drawn, not typed.
 */
export const Mark: React.FC<{ good: boolean; r: Roles }> = ({ good, r }) => (
  <svg width={52} height={52} viewBox="0 0 52 52">
    <circle cx={26} cy={26} r={26} fill={good ? r.brandInk : "#E2E8E6"} />
    {good ? (
      <path d="M15 27 L23 35 L38 18" fill="none" stroke={PAPER} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
    ) : (
      <path d="M18 18 L34 34 M34 18 L18 34" fill="none" stroke={INK_MUTED} strokeWidth={6} strokeLinecap="round" />
    )}
  </svg>
);

// B. Sheet ("split" in the plan): the photo full frame, and a wide white sheet sized to
// its content, at the foot of the safe area or at its top, wherever it hides less of the
// subject. Until 2026-12-10 this was a photo window over a panel that ran to the bottom
// of the frame, and the lower ~45 % of most frames was empty panel (KM-211).
const SplitScene: React.FC<SceneArgs> = ({ cs, scene, r, highlight, last, topY, yMax, asStatic, language }) => {
  const frame = useCurrentFrame();
  const out = useOut(cs.frames, last);
  const W = SAFE.x1 - SAFE.x0;
  const PAD = SHEET.pad;
  const eyebrow = cs.eyebrow ? fitLines(cs.eyebrow, T.eyebrow, W, (t, s, w, f) => measureTracked(t, s, w, f, T.eyebrow.tracking)) : undefined;
  const eyebrowH = eyebrow ? T.eyebrow.size * T.eyebrow.lh + 26 : 0;
  const items = scene.kind === "list" ? scene.items : scene.kind === "compare" ? [scene.left.text, scene.right.text] : undefined;
  const rows = items ? itemRows(items, W, scene.kind === "compare") : undefined;
  const main = items ? undefined : fitLines(mainLine(scene) ?? "", T.statement, W, measureText);
  const bodyH = main ? blockHeight(main.lines.length, main.size, T.statement.lh) : rows!.height;
  const contentH = eyebrowH + bodyH;
  const { h: sheetH, bottom: bottomTop, top: topTop } = sheetPlace(contentH, { topY, yMax });
  const side = cs.shot ? pickSide(metaOf(cs.shot.src)!, cs.shot.crop, { y0: topTop, y1: topTop + sheetH }, { y0: bottomTop, y1: bottomTop + sheetH }) : "bottom";
  const sheetTop = side === "top" ? topTop : bottomTop;
  const enter = boxIn(frame);
  const contentTop = sheetTop + SHEET.rule + PAD;
  const rects: Rect[] = [];
  if (eyebrow) rects.push(inkBox(SAFE.x0, contentTop, eyebrow.widths, eyebrow.size, T.eyebrow.lh, "eyebrow"));
  if (main) rects.push(inkBox(SAFE.x0, contentTop + eyebrowH, main.widths, main.size, T.statement.lh, "headline"));
  if (rows) rects.push({ x0: SAFE.x0, y0: contentTop + eyebrowH, x1: SAFE.x1, y1: contentTop + eyebrowH + rows.height, what: "rows" });
  checkSafe(cs, rects, [eyebrow, main, ...(rows?.fits ?? [])].filter(Boolean) as Fitted[]);
  return (
    <AbsoluteFill style={{ background: PANEL }}>
      {cs.shot ? <Photo src={cs.shot.src} crop={cs.shot.crop} w={1080} h={1920} progress={frame / cs.frames} asStatic={asStatic} /> : null}
      <div style={{ position: "absolute", inset: 0, opacity: out.opacity, transform: `translateY(${out.y}px)` }}>
        <div
          style={{
            position: "absolute",
            left: SHEET.x,
            top: sheetTop + enter.y,
            opacity: enter.opacity,
            width: SHEET.w,
            height: sheetH,
            background: PAPER,
            borderRadius: SHEET.radius,
            boxShadow: "0 18px 50px rgba(14,26,26,0.2), 0 2px 6px rgba(14,26,26,0.08)",
            overflow: "hidden",
          }}
        >
          <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: SHEET.rule, background: r.brand }} />
        </div>
        {eyebrow ? <Lines fit={eyebrow} role={T.eyebrow} x={SAFE.x0} y={contentTop} width={W} color={r.brandInk} from={0} r={r} tracking={T.eyebrow.tracking} /> : null}
        {main ? (
          <Lines fit={main} role={T.statement} x={SAFE.x0} y={contentTop + eyebrowH} width={W} color={INK} from={0} firstLine={1} keyword={keywordOf(scene, cs)} highlightAt={cs.highlightAt} highlight={highlight} r={r} />
        ) : null}
        {rows ? <Rows rows={rows} x={SAFE.x0} y={contentTop + eyebrowH} r={r} at={cs.itemsAt ?? []} compare={scene.kind === "compare" ? scene : undefined} language={language} /> : null}
      </div>
    </AbsoluteFill>
  );
};

// C. Diagram: a white sheet holding the eyebrow, the line and the code-drawn diagram (and a
// list's rows), over the scene's photo like every other scene, placed where it hides less
// of the subject. With no photo staged, the same block centred on a brand-tinted panel.
const DiagramScene: React.FC<SceneArgs> = ({ cs, scene, r, highlight, last, topY, yMax, language, asStatic }) => {
  const frame = useCurrentFrame();
  const out = useOut(cs.frames, last);
  const W = SAFE.x1 - SAFE.x0;
  const eyebrow = cs.eyebrow ? fitLines(cs.eyebrow, T.eyebrow, W, (t, s, w, f) => measureTracked(t, s, w, f, T.eyebrow.tracking)) : undefined;
  const eyebrowH = eyebrow ? T.eyebrow.size * T.eyebrow.lh + 24 : 0;
  const items = scene.kind === "list" ? scene.items : scene.kind === "compare" ? [scene.left.text, scene.right.text] : undefined;
  const rows = items ? itemRows(items, W, scene.kind === "compare") : undefined;
  const main = items ? undefined : fitLines(mainLine(scene) ?? "", { ...T.statement, maxLines: 3 }, W, measureText);
  const mainH = main ? blockHeight(main.lines.length, main.size, T.statement.lh) + 28 : 0;
  const rowsH = rows ? rows.height + 28 : 0;
  const ratio = cs.diagram === "brush45" ? 470 / 800 : cs.diagram === "floss" ? 480 / 800 : 440 / 800;
  const PAD = SHEET.pad;
  const photo = !!cs.shot;
  // On a photo the diagram is smaller, so the photo keeps the top of the frame.
  const dwMax = photo ? 700 : SHEET.w - 2 * PAD;
  const room = yMax - topY - eyebrowH - mainH - rowsH - (photo ? 2 * PAD + SHEET.rule : 0);
  const dw = Math.max(420, Math.min(dwMax, room / ratio));
  const dh = dw * ratio;
  const blockH = eyebrowH + mainH + dh + (rows ? 28 + rows.height : 0);
  const { h: sheetH, bottom: bottomTop, top: topTop } = sheetPlace(blockH, { topY, yMax });
  const side = photo ? pickSide(metaOf(cs.shot!.src)!, cs.shot!.crop, { y0: topTop, y1: topTop + sheetH }, { y0: bottomTop, y1: bottomTop + sheetH }) : "bottom";
  const sheetTop = side === "top" ? topTop : bottomTop;
  const y0 = photo ? sheetTop + SHEET.rule + PAD : topY + Math.max(0, (yMax - topY - blockH) / 2);
  const diagramTop = y0 + eyebrowH + mainH;
  const rowsTop = diagramTop + dh + 28;
  const at = cs.itemsAt ?? [cs.highlightAt ?? 14];
  const enter = boxIn(frame);
  const rects: Rect[] = [];
  if (eyebrow) rects.push(inkBox(SAFE.x0, y0, eyebrow.widths, eyebrow.size, T.eyebrow.lh, "eyebrow"));
  if (main) rects.push(inkBox(SAFE.x0, y0 + eyebrowH, main.widths, main.size, T.statement.lh, "headline"));
  if (rows) rects.push({ x0: SAFE.x0, y0: rowsTop, x1: SAFE.x1, y1: rowsTop + rows.height, what: "rows" });
  checkSafe(cs, rects, [eyebrow, main, ...(rows?.fits ?? [])].filter(Boolean) as Fitted[]);
  return (
    <AbsoluteFill style={{ background: tintedPanel(r) }}>
      {photo ? <Photo src={cs.shot!.src} crop={cs.shot!.crop} w={1080} h={1920} progress={frame / cs.frames} asStatic={asStatic} /> : null}
      <div style={{ position: "absolute", inset: 0, opacity: out.opacity, transform: `translateY(${out.y}px)` }}>
        {photo ? (
          <div
            style={{
              position: "absolute",
              left: SHEET.x,
              top: sheetTop + enter.y,
              opacity: enter.opacity,
              width: SHEET.w,
              height: sheetH,
              background: PAPER,
              borderRadius: SHEET.radius,
              boxShadow: "0 18px 50px rgba(14,26,26,0.2), 0 2px 6px rgba(14,26,26,0.08)",
              overflow: "hidden",
            }}
          >
            <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: SHEET.rule, background: r.brand }} />
          </div>
        ) : null}
        {eyebrow ? <Lines fit={eyebrow} role={T.eyebrow} x={SAFE.x0} y={y0} width={W} color={r.brandInk} from={0} r={r} tracking={T.eyebrow.tracking} /> : null}
        {main ? (
          <Lines fit={main} role={T.statement} x={SAFE.x0} y={y0 + eyebrowH} width={W} color={INK} from={0} firstLine={1} keyword={keywordOf(scene, cs)} highlightAt={cs.highlightAt} highlight={highlight} r={r} />
        ) : null}
        <div
          style={{
            position: "absolute",
            left: 540 - dw / 2,
            top: diagramTop,
            width: dw,
            height: dh,
            background: photo ? undefined : PAPER,
            borderRadius: 32,
            opacity: lineIn(frame, 1, 0).opacity,
          }}
        >
          <Diagram id={cs.diagram!} roles={r} frame={frame} zones={cs.zones} at={at} width={dw} />
        </div>
        {rows ? <Rows rows={rows} x={SAFE.x0} y={rowsTop} r={r} at={cs.itemsAt ?? []} compare={scene.kind === "compare" ? scene : undefined} language={language} /> : null}
      </div>
    </AbsoluteFill>
  );
};

// D. End card: the topic's object photo full frame (never a room or a person, KM-67, KM-208),
// and a white card sized to its content at the foot of the safe area: logo disc on its top
// edge, clinic name, brand rule, the reviewed CTA line, and a button or contact row only
// when the script or the clinic provides one. (Until 2026-12-10 a panel ran from the card
// to the bottom of the frame, mostly empty: KM-211.)
const EndScene: React.FC<SceneArgs> = ({ cs, scene, r, yMax, clinic, logo, logoStyle, asStatic }) => {
  const frame = useCurrentFrame();
  const cta = scene.kind === "cta" ? scene : undefined;
  const W = SAFE.x1 - SAFE.x0;
  const DISC = 196;
  const RING = 10;
  const PAD = SHEET.pad;
  const name = clinic ? fitLines(clinic, T.name, W, measureText) : undefined;
  const line = cta ? fitLines(cta.text, T.cta, W, measureText) : undefined;
  const button = cta?.button ? fitLines(cta.button, T.button, W - 120, measureText) : undefined;
  const contact = cta?.contact?.length ? fitLines(cta.contact.join("  ·  "), T.contact, W, measureText) : undefined;
  const nameH = name ? blockHeight(name.lines.length, name.size, T.name.lh) : 0;
  const lineH = line ? blockHeight(line.lines.length, line.size, T.cta.lh) : 0;
  const discH = logo ? DISC / 2 + 30 : PAD;
  const contentH = discH + nameH + (name ? 26 + 8 + 30 : 0) + lineH + (button ? 36 + T.button.size * 1.1 + 56 : 0) + (contact ? 28 + T.contact.size * T.contact.lh : 0);
  const cardH = contentH + PAD;
  // At the foot of the safe area, or at its top when that hides less of the photo's subject.
  const bottomTop = Math.min(SAFE.y1, yMax) + PAD - 16 - cardH;
  const topTop = SAFE.y0 + DISC / 2 + 24;
  const side = cs.shot ? pickSide(metaOf(cs.shot.src)!, cs.shot.crop, { y0: topTop - DISC / 2, y1: topTop + cardH }, { y0: bottomTop - DISC / 2, y1: bottomTop + cardH }) : "bottom";
  const cardTop = side === "top" ? topTop : bottomTop;
  let y = cardTop + discH;
  const nameY = y;
  y += nameH;
  const ruleY = y + 26;
  if (name) y += 26 + 8 + 30;
  const lineY = y;
  y += lineH;
  const buttonY = y + 36;
  if (button) y += 36 + T.button.size * 1.1 + 56;
  const contactY = y + 28;
  const centre = (widths: number[]) => SAFE.x0 + (W - Math.max(0, ...widths)) / 2;
  const rects: Rect[] = [];
  if (name) rects.push(inkBox(centre(name.widths), nameY, name.widths, name.size, T.name.lh, "clinic name"));
  if (line) rects.push(inkBox(centre(line.widths), lineY, line.widths, line.size, T.cta.lh, "cta"));
  if (contact) rects.push(inkBox(centre(contact.widths), contactY, contact.widths, contact.size, T.contact.lh, "contact"));
  checkSafe(cs, rects, [name, line, button, contact].filter(Boolean) as Fitted[]);
  const a = (k: number) => lineIn(frame, k, 2);
  return (
    <AbsoluteFill style={{ background: PANEL }}>
      {cs.shot ? <Photo src={cs.shot.src} crop={cs.shot.crop} w={1080} h={1920} progress={frame / cs.frames} asStatic={asStatic} /> : null}
      <div
        style={{
          position: "absolute",
          left: SHEET.x,
          top: cardTop + boxIn(frame, 2).y,
          opacity: boxIn(frame, 2).opacity,
          width: SHEET.w,
          height: cardH,
          background: PAPER,
          borderRadius: SHEET.radius,
          boxShadow: "0 18px 50px rgba(14,26,26,0.2), 0 2px 6px rgba(14,26,26,0.08)",
        }}
      />
      {logo ? (
        <div
          style={{
            position: "absolute",
            left: 540 - DISC / 2,
            top: cardTop - DISC / 2,
            width: DISC,
            height: DISC,
            borderRadius: DISC / 2,
            background: PAPER,
            boxShadow: "0 10px 30px rgba(14,26,26,0.18)",
            padding: RING,
            opacity: boxIn(frame, 2).opacity,
            transform: `translateY(${boxIn(frame, 2).y}px)`,
          }}
        >
          <LogoTile src={logo} style={logoStyle} size={DISC - RING * 2} round r={r} />
        </div>
      ) : null}
      {name ? <Lines fit={name} role={T.name} x={SAFE.x0} y={nameY} width={W} color={INK} from={2} firstLine={0} align="center" r={r} /> : null}
      {name ? <div style={{ position: "absolute", left: 540 - 60, top: ruleY, width: 120, height: 8, borderRadius: 4, background: r.brand, opacity: a(1).opacity }} /> : null}
      {line ? <Lines fit={line} role={T.cta} x={SAFE.x0} y={lineY} width={W} color={INK_MUTED} from={2} firstLine={1} align="center" r={r} /> : null}
      {button ? (
        <div
          style={{
            position: "absolute",
            left: 540 - (button.widths[0] + 112) / 2,
            top: buttonY,
            width: button.widths[0] + 112,
            height: T.button.size * 1.1 + 56,
            borderRadius: 999,
            background: r.brand,
            color: r.onBrand,
            fontFamily: T.button.font,
            fontWeight: T.button.weight,
            fontSize: button.size,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: a(5).opacity,
          }}
        >
          {button.lines[0]}
        </div>
      ) : null}
      {contact ? <Lines fit={contact} role={T.contact} x={SAFE.x0} y={contactY} width={W} color={r.brandInk} from={2} firstLine={6} align="center" r={r} /> : null}
    </AbsoluteFill>
  );
};

// Footage: the clip full frame, the caption on an opaque white pill just above the safe line.
const FootageScene: React.FC<SceneArgs> = ({ cs, scene, last, footageSrc, yMax, r }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const out = useOut(cs.frames, last);
  const caption = scene.kind === "footage" ? scene.caption : undefined;
  const W = SAFE.x1 - SAFE.x0;
  const PADX = 40;
  const PADY = 26;
  const fit = caption ? fitLines(caption, T.caption, W - PADX * 2, measureText) : undefined;
  const h = fit ? blockHeight(fit.lines.length, fit.size, T.caption.lh) + PADY * 2 : 0;
  const top = yMax - h;
  if (fit) checkSafe(cs, [inkBox(SAFE.x0 + PADX, top + PADY, fit.widths, fit.size, T.caption.lh, "caption")], [fit]);
  const zoom = 1 + 0.06 * (frame / cs.frames);
  return (
    <AbsoluteFill style={{ background: INK }}>
      {footageSrc ? (
        <AbsoluteFill style={{ overflow: "hidden" }}>
          <OffthreadVideo src={footageSrc} muted style={{ width, height, objectFit: "cover", transform: `scale(${zoom})` }} />
        </AbsoluteFill>
      ) : null}
      {fit ? (
        <div style={{ position: "absolute", inset: 0, opacity: out.opacity, transform: `translateY(${out.y}px)` }}>
          <div style={{ position: "absolute", left: SAFE.x0, top, width: W, height: h, background: PAPER, borderRadius: 36, boxShadow: "0 10px 30px rgba(0,0,0,0.25)" }} />
          <Lines fit={fit} role={T.caption} x={SAFE.x0 + PADX} y={top + PADY} width={W - PADX * 2} color={INK} from={0} r={r} align="center" />
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

// MARK: - Chrome

/** The clinic's logo in a tile: white behind a dark mark, the brand behind a white one, its own background as it came. */
const LogoTile: React.FC<{ src: string; style?: LogoStyle; size: number; round?: boolean; r: Roles }> = ({ src, style, size, round, r }) => {
  const bg = style?.plate ?? (style?.treatment === "dark" ? r.brand : PAPER);
  const inner = style?.treatment === "none" ? size : size * (round ? 0.78 : 0.82);
  const crop = style?.crop;
  // Never enlarged past LOGO_MAX_UPSCALE of its own pixels (a favicon stays small and sharp).
  const longest = style?.pixels ? Math.max(style.pixels.width, style.pixels.height) * LOGO_MAX_UPSCALE : Infinity;
  const box = Math.min(inner, longest);
  const aspect = style?.aspect ?? 1;
  const w = aspect >= 1 ? box : box * aspect;
  const h = aspect >= 1 ? box / aspect : box;
  return (
    <div style={{ width: size, height: size, borderRadius: round ? size / 2 : size * 0.28, background: bg, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ position: "relative", width: w, height: h, overflow: "hidden" }}>
        <Img
          src={src}
          style={
            crop
              ? { position: "absolute", width: w / crop.w, height: h / crop.h, left: -(crop.x / crop.w) * w, top: -(crop.y / crop.h) * h, maxWidth: "none" }
              : { display: "block", width: w, height: h, objectFit: "contain" }
          }
        />
      </div>
    </div>
  );
};

/** An opaque white pill at the top of the safe area: logo tile and clinic name, on every scene but the end card. */
const LogoPill: React.FC<{ top: number; name?: string; logo?: string; logoStyle?: LogoStyle; r: Roles; hideFrom?: number }> = ({ top, name, logo, logoStyle, r, hideFrom }) => {
  const frame = useCurrentFrame();
  if (hideFrom !== undefined && frame >= hideFrom) return null;
  const maxName = SAFE.x1 - SAFE.x0 - (logo ? PILL.tile + PILL.pad + 16 : 28) - 28;
  const fit = name ? fitLines(name, T.pill, maxName, measureText) : undefined;
  const nameW = fit ? Math.min(maxName, fit.widths[0]) : 0;
  const width = (logo ? PILL.pad + PILL.tile : 0) + (fit ? (logo ? 16 : 28) + nameW + 28 : PILL.pad);
  return (
    <div
      style={{
        position: "absolute",
        left: PILL.x,
        top,
        width,
        height: PILL.h,
        borderRadius: PILL.h / 2,
        background: PAPER,
        boxShadow: "0 6px 20px rgba(14,26,26,0.16)",
        display: "flex",
        alignItems: "center",
        paddingLeft: logo ? PILL.pad : 28,
        gap: 16,
      }}
    >
      {logo ? <LogoTile src={logo} style={logoStyle} size={PILL.tile} round r={r} /> : null}
      {fit ? (
        <span style={{ fontFamily: T.pill.font, fontWeight: T.pill.weight, fontSize: T.pill.size, color: INK, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: maxName }}>
          {name}
        </span>
      ) : null}
    </div>
  );
};

/** A thin story-style progress bar, one segment per scene, in the brand colour. */
const Progress: React.FC<{ cp: ReturnType<typeof planClinical>; r: Roles }> = ({ cp, r }) => {
  const frame = useCurrentFrame();
  const n = cp.scenes.length;
  const W = SAFE.x1 - SAFE.x0;
  const seg = (W - PROGRESS.gap * (n - 1)) / n;
  return (
    <>
      {cp.scenes.map((s, i) => {
        const p = Math.min(1, Math.max(0, (frame - s.from) / s.frames));
        return (
          <div key={i} style={{ position: "absolute", left: SAFE.x0 + i * (seg + PROGRESS.gap), top: SAFE.y0, width: seg, height: PROGRESS.h, borderRadius: 3, background: "rgba(255,255,255,0.75)", boxShadow: "0 0 0 1px rgba(14,26,26,0.12)", overflow: "hidden" }}>
            <div style={{ width: `${p * 100}%`, height: "100%", background: r.brand }} />
          </div>
        );
      })}
    </>
  );
};

/** A market's required notice (TR: RG 33075 md. 7/1-k), word for word, on an opaque white band at 38 px. */
const Notice: React.FC<{ text: string; from: number }> = ({ text, from }) => {
  const frame = useCurrentFrame();
  if (frame < from) return null;
  const opacity = interpolate(frame, [from, from + 8], [0, 1], { extrapolateRight: "clamp" });
  return (
    <div
      style={{
        position: "absolute",
        left: SAFE.x0,
        width: SAFE.x1 - SAFE.x0,
        bottom: 1920 - SAFE.y1,
        opacity,
        background: PAPER,
        border: "2px solid rgba(14,26,26,0.12)",
        borderRadius: 24,
        padding: "16px 24px",
        fontFamily: BODY_FONT,
        fontWeight: 500,
        fontSize: 38,
        lineHeight: 1.3,
        color: INK_MUTED,
        textAlign: "center",
        boxShadow: "0 8px 24px rgba(14,26,26,0.12)",
      }}
    >
      {text}
    </div>
  );
};

