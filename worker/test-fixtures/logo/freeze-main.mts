/**
 * Freezes main's logo results (review round 4, KM-100): the expectations logo-main-invariant.test.ts
 * holds this branch to for every logo without camera evidence. Run against a checkout of main, never
 * this branch:
 *
 *   git archive 9abc383 worker/src | tar -x -C /tmp/main && ln -s "$PWD/worker/node_modules" /tmp/main/worker/
 *   cd worker && npx tsx test-fixtures/logo/freeze-main.mts /tmp/main/worker > test-fixtures/logo/main-9abc383.json
 *
 * Inputs: this branch's generated fixtures (logo-fixtures.ts, pixels only) and the files in this folder.
 * For each file: the decoded result's hash (exact, for the same ffmpeg) and a 64 px area-averaged copy
 * (thumb.ts, compared within a tolerance under any ffmpeg).
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const tree = path.resolve(process.argv[2]);
const here = path.dirname(fileURLToPath(import.meta.url));
const N = await import(path.join(tree, "src/remotion/logo-normalise.ts"));
const L = await import(path.join(tree, "src/dental/logo.ts"));
const F = await import(path.join(here, "../../src/dental/logo-fixtures.ts"));
const { thumb } = await import(path.join(here, "../../src/dental/logo-thumb.ts"));
L._assumeLogoCapProven();

const sha = (img: { width: number; height: number; data: ArrayLike<number> }) =>
  createHash("sha256").update(`${img.width}x${img.height}:`).update(Buffer.from(img.data as Uint8ClampedArray)).digest("hex");
const strip = (q: Record<string, unknown> | undefined) => (q ? { ...q, v: undefined } : undefined);

const pixels: Record<string, unknown> = {};
const fixtures: [string, () => unknown][] = [
  ...F.LOGO_FIXTURE_NAMES.map((n: string) => [`logo:${n}`, F.LOGO_FIXTURES[n]] as [string, () => unknown]),
  ...F.PRINT_FIXTURE_NAMES.map((n: string) => [`print:${n}`, F.PRINT_FIXTURES[n]] as [string, () => unknown]),
];
for (const [name, make] of fixtures) {
  const img = make();
  for (const mode of ["cleaned", "original"] as const) {
    const r = N.normaliseLogo(img, mode === "original" ? { keepOriginal: true } : {});
    pixels[`${name}|${mode}`] = { image: sha(r.image), style: r.style, quality: strip(r.quality) };
  }
}

const files: Record<string, unknown> = {};
const work = fs.mkdtempSync(path.join(os.tmpdir(), "freeze-"));
for (const f of fs.readdirSync(here).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort()) {
  const r = await L.readyLogo(new Uint8Array(fs.readFileSync(path.join(here, f))), work);
  const img = r.ok ? await L.decodeRgba(r.file, 4096) : undefined;
  files[f] = r.ok
    ? { image: sha(img), thumb: thumb(img), style: r.style, quality: strip(r.quality), brand: r.analysis.brandColor ?? null, accent: r.analysis.accentColor ?? null }
    : { refused: r.reason };
}
fs.rmSync(work, { recursive: true, force: true });
const ffmpeg = execFileSync("ffmpeg", ["-version"]).toString().split("\n")[0];
process.stdout.write(JSON.stringify({ main: "9abc383", ffmpeg, pixels, files }, null, 1) + "\n");
