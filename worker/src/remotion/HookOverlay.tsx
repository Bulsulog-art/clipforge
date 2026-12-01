import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { easeOut, enterProgress, overshoot, stagger } from "./animation.js";
import { fitText, safeFrame, TYPE } from "./theme.js";

/**
 * The on-screen hook of a ClipForge clip, drawn over the speaker's video.
 *
 * Rendered on its own, with a transparent background, for the first
 * HOOK_OVERLAY_SECONDS of a clip only; ffmpeg lays it over the cut
 * (steps/hook-overlay.ts). The full clip never goes through Chromium: on the
 * 2-core production box a 45-second 1080x1920 clip through Remotion would take
 * minutes, the 3.4-second overlay takes seconds (measured, docs/CLIP_QUALITY.md).
 *
 * The look: a dark card with the accent rule on its leading edge, the words
 * arriving one by one with a mild settle, the emphasised word in the accent
 * colour, the whole card leaving with a short fade before the captions take
 * over. Same motion vocabulary as the generated videos (animation.ts).
 */

export const HOOK_OVERLAY_SECONDS = 3.4;

/**
 * The overlay is a band across the frame, not the whole frame: Chromium's
 * PNG screenshots are most of the render time, and the card never needs more
 * than the top part. 1080x720 instead of 1080x1920 is 2.7x fewer pixels.
 */
export function hookBand(width: number, height: number, placement: "top" | "upper"): { width: number; height: number; y: number } {
  const band = Math.round((width * 2) / 3 / 2) * 2;
  const safe = safeFrame(width, height);
  const pad = Math.round(24 * (width / 1080));
  const top = placement === "top" ? safe.top : height * 0.3;
  const y = Math.max(0, Math.min(height - band, Math.round(top - pad)));
  return { width, height: Math.min(band, height), y };
}
export const HOOK_OVERLAY_ID = "ClipForgeHookOverlay";

export const hookOverlayPropsSchema = z.object({
  text: z.string().min(1).max(120),
  /** Words drawn in the accent colour (compared case-insensitively, punctuation ignored). */
  emphasis: z.array(z.string()).max(4).default([]),
  /** Accent colour, "#RRGGBB". */
  accent: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#FF3366"),
  /** Top of the frame (talking heads, never over the face) or the upper third. */
  placement: z.enum(["top", "upper"]).default("top"),
  width: z.number().int().positive().default(1080),
  height: z.number().int().positive().default(1920),
});
export type HookOverlayProps = z.infer<typeof hookOverlayPropsSchema>;

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

export const HookOverlay: React.FC<HookOverlayProps> = ({ text, emphasis, accent, width, height }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const safe = safeFrame(width, height);
  const scale = width / 1080;
  const pad = Math.round(24 * scale);
  const size = Math.round(fitText(TYPE.heading + 6, text, 28) * scale);
  const words = text.trim().split(/\s+/);
  const marks = new Set(emphasis.map(norm).filter(Boolean));

  const card = overshoot(enterProgress(frame, 0, 12));
  const fadeFrames = Math.round(0.3 * fps);
  const out = Math.min(1, Math.max(0, (durationInFrames - frame) / fadeFrames));
  const rule = easeOut(enterProgress(frame, 2, 10));

  return (
    <AbsoluteFill style={{ backgroundColor: "transparent" }}>
      <div
        style={{
          position: "absolute",
          left: safe.start,
          right: safe.end,
          top: pad,
          display: "flex",
          justifyContent: "center",
          opacity: out,
          transform: `translateY(${(1 - card) * 40 * scale}px) scale(${0.94 + 0.06 * card})`,
        }}
      >
        <div
          style={{
            position: "relative",
            background: "rgba(10, 10, 14, 0.82)",
            borderRadius: 28 * scale,
            padding: `${26 * scale}px ${36 * scale}px ${30 * scale}px ${48 * scale}px`,
            boxShadow: `0 ${12 * scale}px ${40 * scale}px rgba(0,0,0,0.35)`,
            maxWidth: "100%",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 18 * scale,
              bottom: 18 * scale,
              width: 10 * scale,
              borderRadius: 5 * scale,
              background: accent,
              transform: `scaleY(${rule})`,
              transformOrigin: "top",
            }}
          />
          <div
            style={{
              fontFamily: "Inter, 'Noto Sans CJK JP', 'Noto Sans Arabic', sans-serif",
              fontWeight: 900,
              fontSize: size,
              lineHeight: 1.08,
              letterSpacing: "-0.02em",
              color: "#FFFFFF",
              textAlign: "left",
            }}
          >
            {words.map((w, i) => {
              const p = enterProgress(frame, stagger(i, 3, 4), 8);
              const hit = marks.has(norm(w));
              return (
                <span
                  key={i}
                  style={{
                    display: "inline-block",
                    marginRight: i < words.length - 1 ? "0.24em" : 0,
                    opacity: easeOut(p),
                    transform: `translateY(${(1 - overshoot(p)) * 0.35 * size}px)`,
                    color: hit ? accent : "#FFFFFF",
                  }}
                >
                  {w}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
