// The PNG fixtures of Core's LogoPlateTests, written by the web's and worker's own marker writer
// (worker/src/remotion/logo-marker.ts withLogoDecision), so the app is tested against the bytes the
// web really writes. Run again only if the marker's format changes:
//   node --experimental-strip-types ios/DentVideo/scripts/logo-marker-fixtures.mjs
// (Node 22.6 or later; nothing else is needed: the marker module has no runtime imports.)
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../..");
const out = path.join(here, "../Core/Tests/DentVideoCoreTests/Fixtures");
const { withLogoDecision, readLogoDecision } = await import(pathToFileURL(path.join(repo, "worker/src/remotion/logo-marker.ts")).href);

function chunk(type, data) {
  const c = Buffer.alloc(12 + data.length);
  c.writeUInt32BE(data.length, 0);
  c.write(type, 4, "latin1");
  data.copy(c, 8);
  c.writeUInt32BE(zlib.crc32(c.subarray(4, 8 + data.length)), 8 + data.length);
  return c;
}

/** A w×h PNG of one RGBA colour. */
function png(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const row = w * 4 + 1;
  const raw = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) Buffer.from(rgba).copy(raw, y * row + 1 + x * 4);
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

const base = new Uint8Array(png(4, 4, [255, 255, 255, 255]));
const sets = {
  // A cleaned logo whose box colour became its plate (written lower case: the reader upper-cases it).
  "logo-marked-plate": { v: 1, mode: "cleaned", treatment: "dark", plate: "#c62828" },
  // The clinic's original file, on its own background.
  "logo-marked-none": { v: 1, mode: "original", treatment: "none" },
};
for (const [name, d] of Object.entries(sets)) {
  const marked = withLogoDecision(base, d);
  console.log(name, JSON.stringify(readLogoDecision(marked)));
  fs.writeFileSync(path.join(out, `${name}.png`), marked);
}
fs.writeFileSync(path.join(out, "logo-unmarked.png"), base);
