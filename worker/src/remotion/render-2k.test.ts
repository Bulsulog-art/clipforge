import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PexelsVideo } from "./stock.js";
import { png } from "./png-fixture.js";

/**
 * renderPlan at 2K (KM-195): what it asks Remotion for, which clips, photos
 * and logos it lets into the video, and what it reports for the QA step.
 * Remotion's bundler and renderer and the font check are stubs; the stock
 * lookup and the photo staging are the real ones against a stubbed Pexels
 * and the repository's own photo files. No network, no browser.
 */

const REPO = path.resolve(__dirname, "../../..");
const BUNDLE = await fs.mkdtemp(path.join(os.tmpdir(), "render-2k-bundle-"));
vi.mock("@remotion/bundler", () => ({ bundle: vi.fn(async () => BUNDLE) }));
const renderMedia = vi.fn(async (o: { outputLocation: string }) => {
  await fs.writeFile(o.outputLocation, "");
});
vi.mock("@remotion/renderer", () => ({
  selectComposition: vi.fn(async () => ({ width: 1080, height: 1920, fps: 30, durationInFrames: 480, id: "ClipForgeVideo" })),
  renderMedia,
}));
vi.mock("./render-fonts.js", () => ({ assertRenderFonts: vi.fn(async () => {}) }));

const publicDirBefore = process.env.REMOTION_PUBLIC_DIR;
const dirBefore = process.env.DENTVID_BACKGROUNDS_DIR;
process.env.REMOTION_PUBLIC_DIR = path.join(BUNDLE, "public-root");
// The photos come from the repository's own folder (1080 files and the 2k/ set), never the network.
process.env.DENTVID_BACKGROUNDS_DIR = path.join(REPO, "web/public/dentvideo/backgrounds");
const { renderPlan } = await import("./render-plan.js");
const { takeSources } = await import("./sources.js");
const { parseScenePlan } = await import("./scene-plan.js");
const { OUTPUT_SCALE, ENCODE } = await import("./resolution.js");
if (publicDirBefore === undefined) delete process.env.REMOTION_PUBLIC_DIR;
else process.env.REMOTION_PUBLIC_DIR = publicDirBefore;

const file = (id: number, width: number, height: number) => ({ link: `https://x/${id}-${width}.mp4`, width, height, file_type: "video/mp4", quality: "hd" });
const clip = (id: number, files: ReturnType<typeof file>[]): PexelsVideo => ({
  id,
  width: 2160,
  height: 3840,
  duration: 30,
  url: `https://www.pexels.com/video/toothbrush-close-up-${id}/`,
  video_files: files,
});

const downloads: string[] = [];
const pexels = (videos: PexelsVideo[], bytes: Record<string, number> = {}) =>
  (async (url: string) => {
    if (String(url).includes("api.pexels.com")) return new Response(JSON.stringify({ videos }), { status: 200 });
    if (String(url).startsWith("https://x/")) {
      downloads.push(String(url));
      const size = bytes[String(url)];
      return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: size ? { "content-length": String(size) } : {} });
    }
    throw new Error(`no network in tests: ${url}`);
  }) as unknown as typeof fetch;

const plan = (backgrounds?: string[]) =>
  parseScenePlan({
    title: "Brushing too hard",
    aspect: "9:16",
    theme: "editorial",
    music: "none",
    ...(backgrounds ? { backgrounds } : {}),
    scenes: [
      { kind: "hook", text: "Scrubbing hard with your toothbrush?", seconds: 4 },
      { kind: "footage", source: { type: "stock", query: "toothbrush close up" }, caption: "Small circles", seconds: 4 },
      { kind: "statement", text: "Gentle circles clean better than scrubbing.", seconds: 4 },
      { kind: "cta", text: "Your dentist can say which brush suits your gums.", seconds: 4 },
    ],
  });

let workDir: string;
beforeEach(async () => {
  renderMedia.mockClear();
  downloads.length = 0;
  workDir = await fs.mkdtemp(path.join(os.tmpdir(), "render-2k-"));
});
afterAll(async () => {
  await fs.rm(BUNDLE, { recursive: true, force: true });
  if (dirBefore === undefined) delete process.env.DENTVID_BACKGROUNDS_DIR;
  else process.env.DENTVID_BACKGROUNDS_DIR = dirBefore;
});

type MediaArgs = { scale?: number; crf?: number; imageFormat?: string; pixelFormat?: string; inputProps: { footage: Record<string, string>; backgroundSrcs?: string[]; logoStyle?: { pixels?: { width: number } } } };
const mediaArgs = () => renderMedia.mock.calls[0][0] as unknown as MediaArgs;

const render2k = (p: object, extra: Record<string, unknown> = {}, videos: PexelsVideo[] = [clip(1, [file(1, 1080, 1920), file(1, 1440, 2560), file(1, 2160, 3840)])], bytes?: Record<string, number>) => {
  const warnings: string[] = [];
  return renderPlan({
    plan: p as ReturnType<typeof plan>,
    workDir,
    outputPath: path.join(workDir, "video.mp4"),
    pexelsApiKey: "k",
    fetchImpl: pexels(videos, bytes),
    outputScale: OUTPUT_SCALE,
    onWarn: (m) => warnings.push(m),
    ...extra,
  }).then((res) => ({ res, warnings }));
};

describe("a 2K render", () => {
  it("asks Remotion for 1440x2560 drawn natively (scale), lossless frames and crf 17, and says so", async () => {
    const { res } = await render2k(plan());
    const a = mediaArgs();
    expect(a.scale).toBeCloseTo(4 / 3);
    expect(a.crf).toBe(ENCODE.crf);
    expect(a.imageFormat).toBe("png");
    expect(a.pixelFormat).toBe("yuv420p");
    expect({ width: res.width, height: res.height }).toEqual({ width: 1440, height: 2560 });
  });

  it("plays the largest rendition up to UHD and reports it", async () => {
    const { res } = await render2k(plan());
    expect(downloads).toEqual(["https://x/1-2160.mp4"]);
    expect(res.missingFootage).toBe(0);
    expect(res.sources).toContainEqual({ kind: "footage", name: "pexels-1", width: 2160, height: 3840, upscale: 0.707 });
    expect(takeSources(res.outputPath)).toEqual(res.sources);
    expect(takeSources(res.outputPath)).toBeUndefined();
  });

  it("falls back to the 1440p rendition when the UHD file is too large to fetch", async () => {
    const { res, warnings } = await render2k(plan(), {}, undefined, { "https://x/1-2160.mp4": 400_000_000 });
    expect(downloads).toEqual(["https://x/1-2160.mp4", "https://x/1-1440.mp4"]);
    expect(res.sources).toContainEqual({ kind: "footage", name: "pexels-1", width: 1440, height: 2560, upscale: 1.06 });
    expect(warnings.join("\n")).toMatch(/trying a smaller file/);
  });

  it("never plays a clip that only comes at 1080: another clip that covers the frame plays instead", async () => {
    const small = clip(2, [file(2, 720, 1280), file(2, 1080, 1920)]);
    const big = clip(3, [file(3, 1440, 2560)]);
    const { res } = await render2k(plan(), {}, [small, big]);
    expect(downloads).toEqual(["https://x/3-1440.mp4"]);
    expect(res.footageIds).toEqual([3]);
  });

  it("with only 1080 clips, the scene goes without footage (its caption becomes a card), nothing stretched", async () => {
    const { res, warnings } = await render2k(plan(), {}, [clip(4, [file(4, 1080, 1920)])]);
    expect(downloads).toEqual([]);
    expect(res.missingFootage).toBe(1);
    expect(mediaArgs().inputProps.footage).toEqual({});
    expect(res.sources?.filter((s) => s.kind === "footage")).toEqual([]);
    expect(warnings.join("\n")).toMatch(/none of its 1 clips has a file of at least 1440x2560/);
  });

  it("stages a stock photo from its 2K file and leaves out a photo that has none, without fetching it", async () => {
    const { res, warnings } = await render2k(plan(["/dentvideo/backgrounds/clinic-01.jpg", "/dentvideo/backgrounds/clinic-44.jpg", "/dentvideo/backgrounds/hygiene-42.jpg"]));
    expect(mediaArgs().inputProps.backgroundSrcs?.map((s) => path.basename(s))).toEqual(["clinic-44.jpg", "hygiene-42.jpg"]);
    expect(res.sources?.filter((s) => s.kind === "photo")).toEqual([
      { kind: "photo", name: "clinic-44", width: 1620, height: 2880, upscale: 0.996 },
      { kind: "photo", name: "hygiene-42", width: 1620, height: 2880, upscale: 0.996 },
    ]);
    expect(warnings.join("\n")).toMatch(/clinic-01\.jpg skipped: no 2K file/);
  });

  it("draws a small logo smaller instead of stretching it, and reports it within 1.1x", async () => {
    const logo = path.join(workDir, "logo.png");
    await fs.writeFile(logo, png(300, 100));
    const { res } = await render2k(plan(), { logoSrc: logo, logoStyle: { treatment: "light", aspect: 3 } });
    const drawnPixels = mediaArgs().inputProps.logoStyle?.pixels?.width ?? 0;
    expect(drawnPixels).toBeGreaterThan(0);
    expect(drawnPixels).toBeLessThan(300);
    const reported = res.sources?.find((s) => s.kind === "logo");
    expect(reported).toMatchObject({ width: 300, height: 100 });
    expect(reported!.upscale).toBeLessThanOrEqual(1.1);
  });
});

describe("a render without outputScale (ClipForge) is unchanged", () => {
  it("1080x1920, crf 23, Remotion's own frame format, the smallest clip that covers 1080, nothing reported", async () => {
    const res = await renderPlan({
      plan: plan(["/dentvideo/backgrounds/clinic-01.jpg"]),
      workDir,
      outputPath: path.join(workDir, "video.mp4"),
      pexelsApiKey: "k",
      fetchImpl: pexels([clip(1, [file(1, 1080, 1920), file(1, 2160, 3840)])]),
    });
    const a = mediaArgs();
    expect(a.scale).toBeUndefined();
    expect(a.crf).toBe(23);
    expect(a.imageFormat).toBeUndefined();
    expect(downloads).toEqual(["https://x/1-1080.mp4"]);
    expect(a.inputProps.backgroundSrcs?.map((s) => path.basename(s))).toEqual(["clinic-01.jpg"]);
    expect({ width: res.width, height: res.height, sources: res.sources }).toEqual({ width: 1080, height: 1920, sources: undefined });
    expect(takeSources(res.outputPath)).toBeUndefined();
  });
});
