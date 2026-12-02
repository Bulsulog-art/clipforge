/**
 * Before/after stills of the logo pipeline: every synthetic fixture
 * (dental/logo-fixtures.ts) drawn the way the worker drew it before
 * (the file as uploaded, styled by the old analysis) and the way it does now
 * (normalised: remotion/logo-normalise.ts), in a real frame of a week video —
 * the corner mark over a background photo, and the sign-off.
 *
 *   cd worker && npx tsx src/bench/logo-stills.ts --out DIR [--only tiny,photo] [--brand "#0E7490"]
 *
 * Writes DIR/<fixture>.png (top: full frames before | after for the corner and
 * the sign-off; bottom: the logo areas at full size) and DIR/scores.json.
 * Remotion renderStill, the same bundle a week job uses. No paid API, no network.
 */
import fs from "node:fs/promises";
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { getBundle, stagingDir } from "../remotion/render-plan.js";
import { parseScenePlan, sceneFrames, sceneOffsets } from "../remotion/scene-plan.js";
import { stageBackgrounds } from "../remotion/backgrounds.js";
import { LOGO_FIXTURES, LOGO_FIXTURE_NAMES, type LogoFixtureName } from "../dental/logo-fixtures.js";
import { analyseLogo, encodePng, logoStyleOf, normaliseLogoFile } from "../dental/logo.js";

const ROOT = path.resolve(process.cwd(), "..");
const arg = (argv: string[], name: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};

async function main() {
  const argv = process.argv.slice(2);
  const out = path.resolve(arg(argv, "out") ?? "logo-stills");
  const only = arg(argv, "only")?.split(",") as LogoFixtureName[] | undefined;
  const brand = arg(argv, "brand") ?? "#0E7490";
  await fs.mkdir(out, { recursive: true });
  const work = await fs.mkdtemp(path.join(os.tmpdir(), "logo-stills-"));

  const serveUrl = await getBundle(path.resolve("src/remotion/index.ts"));
  const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE || null;
  const browser = await openBrowser("chrome", { browserExecutable });
  const renderId = "logostills";
  const assetDir = stagingDir(serveUrl, renderId);
  await fs.mkdir(assetDir, { recursive: true });

  // A reviewed sample plan, dressed as a paying clinic's: a brand colour and two library photos.
  const dir = path.join(ROOT, "web/public/dentvideo/preview/en");
  const raw = readFileSync(path.join(dir, "cleaning-brushing-the-spots-most-people-miss.json"), "utf8").replaceAll("{handle}", "@sampledental").replaceAll("{name}", "Sample Dental Practice");
  const parsed = parseScenePlan({ ...JSON.parse(raw), language: "en", brandColor: brand, backgrounds: ["/dentvideo/backgrounds/cleaning-05.jpg", "/dentvideo/backgrounds/clinic-01.jpg"] });
  // Text scenes only: the frames are about the logo, not stand-in footage.
  const plan = { ...parsed, scenes: parsed.scenes.filter((s) => s.kind !== "footage") } as typeof parsed;
  const backgroundSrcs = await stageBackgrounds(plan.backgrounds, { assetDir, renderId });
  const offsets = sceneOffsets(plan);
  const cta = plan.scenes.findIndex((s) => s.kind === "cta");
  const cornerFrame = offsets[Math.min(1, plan.scenes.length - 1)] + 50;
  const signOffFrame = offsets[cta] + Math.min(sceneFrames(plan.scenes[cta]) - 5, 75);

  const scores: Record<string, unknown> = {};
  const sheets: string[] = [];
  for (const name of LOGO_FIXTURE_NAMES.filter((n) => !only || only.includes(n))) {
    const fx = path.join(work, name);
    await fs.mkdir(fx, { recursive: true });
    const src = path.join(fx, "upload.png");
    await encodePng(LOGO_FIXTURES[name](), src, fx);
    // Before: the file as uploaded, drawn with the old analysis's style.
    const beforeStyle = logoStyleOf(await analyseLogo(src));
    // After: the pipeline.
    const t = performance.now();
    const n = await normaliseLogoFile(src, fx, { brandColor: brand });
    const ms = Math.round(performance.now() - t);
    scores[name] = { ms, ...n.result.quality, style: n.result.style };
    await fs.copyFile(src, path.join(assetDir, `${name}-before.png`));
    await fs.copyFile(n.file, path.join(assetDir, `${name}-after.png`));
    await fs.copyFile(src, path.join(out, `${name}-upload.png`));
    await fs.copyFile(n.file, path.join(out, `${name}-normalised.png`));

    const frames: string[] = [];
    const crops: string[] = [];
    for (const [label, file, style] of [
      ["before", `${name}-before.png`, beforeStyle],
      ["after", `${name}-after.png`, n.result.style],
    ] as const) {
      const inputProps = { plan, footage: {}, watermark: false, logoSrc: `${renderId}/${file}`, logoStyle: style, backgroundSrcs };
      const composition = await selectComposition({ serveUrl, id: "ClipForgeVideo", inputProps, puppeteerInstance: browser });
      for (const [where, frame] of [["corner", cornerFrame], ["sign-off", signOffFrame]] as const) {
        const still = path.join(fx, `${label}-${where}.png`);
        await renderStill({ composition, serveUrl, output: still, inputProps, frame, puppeteerInstance: browser, imageFormat: "png" });
        // The logo's area at full size: the top corner, or the middle of the sign-off.
        const crop = path.join(fx, `${label}-${where}-crop.png`);
        execFileSync("convert", [still, "-crop", where === "corner" ? "560x300+520+120" : "1080x700+0+760", "+repage", "-resize", "540x", crop]);
        const small = path.join(fx, `${label}-${where}-small.png`);
        execFileSync("convert", [still, "-resize", "270x480", "-gravity", "South", "-background", "#222", "-splice", "0x30", "-fill", "white", "-pointsize", "20", "-annotate", "+0+4", `${label} · ${where}`, small]);
        frames.push(small);
        crops.push(crop);
      }
    }
    const top = path.join(fx, "top.png");
    // Order: before corner, after corner, before sign-off, after sign-off.
    execFileSync("montage", [frames[0], frames[2], frames[1], frames[3], "-tile", "4x1", "-geometry", "+4+4", "-background", "#111", top]);
    const bottom = path.join(fx, "bottom.png");
    execFileSync("montage", [crops[0], crops[2], crops[1], crops[3], "-tile", "2x2", "-geometry", "+4+4", "-background", "#111", bottom]);
    const q = n.result.quality;
    const sheet = path.join(out, `${name}.png`);
    execFileSync("convert", [top, bottom, "-append", "-gravity", "North", "-background", "#111", "-splice", "0x40", "-fill", "white", "-pointsize", "24", "-annotate", "+0+8",
      `${name}: ${q.score}/100 ${q.grade} [${q.reasons.join(", ")}] fixes: ${q.fixes.join(", ")}`, sheet]);
    sheets.push(sheet);
    console.log(`${name}: ${q.score} ${q.grade} (${ms} ms) → ${sheet}`);
  }
  await fs.writeFile(path.join(out, "scores.json"), JSON.stringify(scores, null, 2));
  await browser.close({ silent: true });
  await fs.rm(work, { recursive: true, force: true });
  await fs.rm(assetDir, { recursive: true, force: true }).catch(() => undefined);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
