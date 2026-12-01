import path from "node:path";
import { logger } from "../logger.js";
import { HOOK_OVERLAY_ID, HOOK_OVERLAY_SECONDS, type HookOverlayProps } from "../remotion/HookOverlay.js";

/**
 * The Remotion-drawn hook card for a ClipForge clip (remotion/HookOverlay.tsx):
 * 3.4 seconds, 1080x1920, transparent, as ProRes 4444 so ffmpeg can lay it
 * over the cut in render.ts.
 *
 * Off unless CLIPFORGE_REMOTION_HOOK=true. Any failure (no Chromium, a bundle
 * error, a timeout) returns null and the clip keeps the ASS hook it always
 * had: an overlay must never cost a clip.
 *
 * Cost, measured on 4 cores at concurrency 1 (closest to the 2-core box,
 * which reserves one core): see docs/CLIP_QUALITY.md.
 */

export function remotionHookEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.CLIPFORGE_REMOTION_HOOK === "true";
}

/** "#RRGGBB" from an accent hex with or without '#'; the ClipForge pink otherwise. */
export function accentColor(hex?: string): string {
  const h = (hex ?? "").replace(/^#/, "");
  return /^[0-9A-Fa-f]{6}$/.test(h) ? `#${h.toUpperCase()}` : "#FF3366";
}

export type HookOverlayArgs = {
  text: string;
  emphasis?: string[];
  accentHex?: string;
  /** Talking head with a tracked face: keep the card at the very top. */
  top: boolean;
  width: number;
  height: number;
  workDir: string;
  index: number;
  /** Injected in tests. */
  render?: (props: HookOverlayProps, out: string) => Promise<void>;
  timeoutMs?: number;
};

export function hookOverlayProps(a: Pick<HookOverlayArgs, "text" | "emphasis" | "accentHex" | "top" | "width" | "height">): HookOverlayProps | null {
  const text = a.text.trim().replace(/\s+/g, " ");
  if (text.length < 1 || text.length > 120) return null;
  return {
    text,
    emphasis: (a.emphasis ?? []).slice(0, 4),
    accent: accentColor(a.accentHex),
    placement: a.top ? "top" : "upper",
    width: a.width,
    height: a.height,
  };
}

export async function renderHookOverlay(a: HookOverlayArgs): Promise<string | null> {
  const props = hookOverlayProps(a);
  if (!props) return null;
  const out = path.join(a.workDir, `clip-${a.index}-hook.mov`);
  const render = a.render ?? renderWithRemotion;
  const timeoutMs = a.timeoutMs ?? 90_000;
  const t0 = Date.now();
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      render(props, out),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`hook overlay timed out after ${timeoutMs} ms`)), timeoutMs);
      }),
    ]);
    logger.info({ clip: a.index, ms: Date.now() - t0 }, "remotion hook overlay rendered");
    return out;
  } catch (e) {
    logger.warn({ clip: a.index, err: (e as Error).message }, "remotion hook overlay failed — keeping the ASS hook");
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** The real render: the shared bundle (remotion/render-plan.ts getBundle), one Chromium tab. */
async function renderWithRemotion(props: HookOverlayProps, out: string): Promise<void> {
  const [{ renderMedia, selectComposition }, { getBundle }] = await Promise.all([
    import("@remotion/renderer"),
    import("../remotion/render-plan.js"),
  ]);
  const serveUrl = await getBundle();
  const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE || null;
  const composition = await selectComposition({ serveUrl, id: HOOK_OVERLAY_ID, inputProps: props, browserExecutable });
  await renderMedia({
    composition,
    serveUrl,
    codec: "prores",
    proResProfile: "4444",
    imageFormat: "png",
    pixelFormat: "yuva444p10le",
    outputLocation: out,
    inputProps: props,
    // One tab: the clip's ffmpeg render and the other jobs need the second core.
    concurrency: Number(process.env.CLIPFORGE_HOOK_CONCURRENCY) > 0 ? Number(process.env.CLIPFORGE_HOOK_CONCURRENCY) : 1,
    browserExecutable,
    muted: true,
  });
}

export { HOOK_OVERLAY_SECONDS };
