import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { BACKGROUND_PATH, isRetiredBackground } from "./scene-plan.js";
import { coversFrame, fullFrameUpscale, imageSize, type SourceSize } from "./resolution.js";

/**
 * Where the renderer gets a plan's background photos.
 *
 * The pixels have ONE home: web/public/dentvideo/backgrounds (the browser
 * preview loads them from there, and dentvideo.com serves them). The worker's
 * Docker build context is worker/ only, so instead of a second ~3–20 MB copy
 * in the worker image (two copies drift), the renderer:
 *
 *   1. reads the file locally when it can — DENTVID_BACKGROUNDS_DIR, or the
 *      monorepo's web/public folder next to the worker (dev, CI, local renders);
 *   2. otherwise downloads it once from DENTVID_BACKGROUNDS_BASE_URL
 *      (default https://dentvideo.com, which serves /dentvideo/*.jpg as-is) into
 *      a disk cache shared by every render in the process' lifetime.
 *
 * Each photo is then copied into the render's staging folder, like footage and
 * audio, because the renderer only fetches what its own static server holds.
 * A photo that cannot be had is skipped with a warning — never a failed video.
 */

const CACHE_DIR = path.join(os.tmpdir(), "dentvid-backgrounds");

/**
 * The library photos that have a 2K file (web/public/dentvideo/backgrounds/2k,
 * 1620x2880, scripts/dentvideo-backgrounds/build-2k.py): the real stock photos,
 * whose originals are 2400x3600. The generated stills were made at 1080x1920
 * and have no larger source, so a 2K render does not draw them (KM-195).
 * A test keeps this list equal to the folder's manifest.
 */
export const PHOTOS_2K: ReadonlySet<string> = new Set([
  "cleaning-40", "cleaning-41", "cleaning-42", "clinic-40", "clinic-41", "clinic-42", "clinic-43", "clinic-44",
  "clinic-46", "hygiene-42", "hygiene-43", "hygiene-44", "hygiene-45", "hygiene-46",
]);

/**
 * Topic photos that only the clinical look draws (2026-12-10,
 * scripts/dentvideo-backgrounds/pexels.v4.json): they have a 2K file and no
 * 1080 one, and are not in the planner's library. clinical/photos.ts picks them
 * by topic. The 2K manifest holds PHOTOS_2K and these.
 */
export const CLINICAL_PHOTOS_2K: ReadonlySet<string> = new Set([
  "aligners-40", "aligners-41", "aligners-42", "hygiene-47", "hygiene-48", "hygiene-49",
  "implants-40", "implants-41", "implants-42", "implants-43", "whitening-40", "whitening-41", "whitening-42", "whitening-43",
]);

/** Every photo with a 2K file. */
export function has2k(id: string): boolean {
  return PHOTOS_2K.has(id) || CLINICAL_PHOTOS_2K.has(id);
}

/** The 2K file of a library photo, as the web app serves it. */
export function backgroundPath2k(webPath: string): string {
  return webPath.replace(/\/([a-z]+-\d{2}\.jpg)$/, "/2k/$1");
}

function localDirs(): string[] {
  return [
    process.env.DENTVID_BACKGROUNDS_DIR,
    path.resolve(process.cwd(), "../web/public/dentvideo/backgrounds"),
    path.resolve(process.cwd(), "web/public/dentvideo/backgrounds"),
  ].filter((d): d is string => Boolean(d));
}

async function exists(p: string): Promise<boolean> {
  return fs.stat(p).then((s) => s.isFile() && s.size > 0, () => false);
}

/** A local file holding the photo at `webPath`, downloading it if needed. */
export async function backgroundFile(
  webPath: string,
  opts: { fetchImpl?: typeof fetch; baseUrl?: string; dirs?: string[]; cacheDir?: string; variant?: "2k" } = {},
): Promise<string> {
  if (!BACKGROUND_PATH.test(webPath)) throw new Error(`not a library background: ${webPath}`);
  const name = path.basename(webPath);
  const sub = opts.variant === "2k" ? "2k" : "";
  for (const dir of opts.dirs ?? localDirs()) {
    const p = path.join(dir, sub, name);
    if (await exists(p)) return p;
  }
  const cacheDir = path.join(opts.cacheDir ?? CACHE_DIR, sub);
  const cached = path.join(cacheDir, name);
  if (await exists(cached)) return cached;
  const base = (opts.baseUrl ?? process.env.DENTVID_BACKGROUNDS_BASE_URL ?? "https://dentvideo.com").replace(/\/$/, "");
  const res = await (opts.fetchImpl ?? fetch)(`${base}${sub ? backgroundPath2k(webPath) : webPath}`);
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || !type.startsWith("image/")) throw new Error(`download ${webPath}: ${res.status} ${type}`);
  await fs.mkdir(cacheDir, { recursive: true });
  const tmp = `${cached}.${process.pid}.part`;
  await fs.writeFile(tmp, Buffer.from(await res.arrayBuffer()));
  await fs.rename(tmp, cached);
  return cached;
}

/**
 * Stages a plan's backgrounds into `assetDir` and returns the names the
 * composition should load (`<renderId>/<file>`), in order, skipping any that
 * could not be had.
 */
export async function stageBackgrounds(
  webPaths: string[] | undefined,
  opts: {
    assetDir: string;
    renderId: string;
    onWarn?: (m: string) => void;
    fetchImpl?: typeof fetch;
    baseUrl?: string;
    dirs?: string[];
    cacheDir?: string;
    /**
     * A 2K render's output frame (device pixels). Given, each photo is staged
     * from its 2K file, measured, and left out unless it covers the frame at
     * the top of its zoom within MAX_SOURCE_UPSCALE (KM-195): a photo with no
     * 2K file is never fetched, and never drawn stretched. Each photo staged is
     * reported to onSource.
     */
    frame?: { width: number; height: number };
    onSource?: (s: SourceSize) => void;
  },
): Promise<string[]> {
  const staged: string[] = [];
  for (const webPath of webPaths ?? []) {
    // Retired after the audit (KM-85): skipped like a photo that cannot be had, never fetched.
    if (isRetiredBackground(webPath)) {
      opts.onWarn?.(`background ${webPath} skipped: retired from the library`);
      continue;
    }
    const id = path.basename(webPath, ".jpg");
    if (opts.frame && !has2k(id)) {
      opts.onWarn?.(`background ${webPath} skipped: no 2K file (made at 1080x1920); not drawn stretched`);
      continue;
    }
    try {
      const file = await backgroundFile(webPath, { ...opts, ...(opts.frame ? { variant: "2k" as const } : {}) });
      const name = path.basename(file);
      if (opts.frame) {
        const size = imageSize(await fs.readFile(file));
        if (!size || !coversFrame("photo", size, opts.frame)) {
          opts.onWarn?.(`background ${webPath} skipped: ${size ? `${size.width}x${size.height}` : "unreadable size"} is too small for ${opts.frame.width}x${opts.frame.height}`);
          continue;
        }
        opts.onSource?.({ kind: "photo", name: id, ...size, upscale: +fullFrameUpscale("photo", size, opts.frame).toFixed(3) });
      }
      await fs.copyFile(file, path.join(opts.assetDir, name));
      staged.push(`${opts.renderId}/${name}`);
    } catch (e) {
      opts.onWarn?.(`background ${webPath} skipped: ${(e as Error).message}`);
    }
  }
  return staged;
}
