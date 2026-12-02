import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Review H2: an oversized logo is refused from its own header, in JS, before
 * ffprobe or ffmpeg is started (ffprobe fully decodes a PNG or WebP to report
 * its size: a 600 kB PNG claiming 7000 × 7000 at 16 bits cost 421 MB, a 10 kB
 * WebP claiming 16000 × 16000 cost 1 GB). Any spawn here fails the test.
 */
const spawned: string[] = [];
vi.mock("node:child_process", async (orig) => {
  const real = await orig<typeof import("node:child_process")>();
  const execFile = ((cmd: string, ...rest: unknown[]) => {
    spawned.push(cmd);
    const cb = rest.find((r) => typeof r === "function") as ((e: Error) => void) | undefined;
    cb?.(new Error(`${cmd} must not run for an oversized logo`));
  }) as unknown as typeof real.execFile;
  return { ...real, execFile };
});

const { decodePlan, decodeRgba, imageHeader, readyLogo, LogoTooLargeError } = await import("./logo.js");

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** A PNG that is only a header: IHDR says w × h at `depth` bits. */
function pngHeader(w: number, h: number, depth = 8): Uint8Array {
  const b = Buffer.alloc(8 + 25 + 32);
  Buffer.from(PNG_SIG).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "latin1");
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  b[24] = depth;
  b[25] = 6;
  return new Uint8Array(b);
}
/** A WebP whose VP8X canvas is w × h around a VP8L frame header saying fw × fh (both w × h by default). */
function webpHeader(w: number, h: number, fw = w, fh = h): Uint8Array {
  const vp8x = Buffer.alloc(18);
  vp8x.write("VP8X", 0, "latin1");
  vp8x.writeUInt32LE(10, 4);
  vp8x.writeUIntLE(w - 1, 12, 3);
  vp8x.writeUIntLE(h - 1, 15, 3);
  const vp8l = Buffer.alloc(14);
  vp8l.write("VP8L", 0, "latin1");
  vp8l.writeUInt32LE(5, 4);
  vp8l[8] = 0x2f;
  const bits = (fw - 1) | ((fh - 1) << 14);
  vp8l.writeUInt32LE(bits >>> 0, 9);
  const body = Buffer.concat([Buffer.from("WEBP", "latin1"), vp8x, vp8l]);
  const riff = Buffer.alloc(8);
  riff.write("RIFF", 0, "latin1");
  riff.writeUInt32LE(body.length, 4);
  return new Uint8Array(Buffer.concat([riff, body]));
}
/** A JPEG that is only SOI, APP0 and a SOF marker (0xC0 baseline, 0xC2 progressive). */
function jpegHeader(w: number, h: number, sof: number): Uint8Array {
  const app0 = [0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0];
  const sofSeg = [0xff, sof, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  return new Uint8Array([0xff, 0xd8, ...app0, ...sofSeg, 0xff, 0xd9]);
}

describe("oversized logos are refused from the header, before any decoder runs (review H1, H2)", () => {
  const cases: [string, Uint8Array][] = [
    ["a 16000 × 16000 WebP", webpHeader(16000, 16000)],
    ["a 7000 × 7000 16-bit PNG", pngHeader(7000, 7000, 16)],
    ["a 16000 × 16000 progressive JPEG", jpegHeader(16000, 16000, 0xc2)],
    ["a 200-megapixel baseline JPEG", jpegHeader(20000, 10000, 0xc0)],
  ];
  for (const [name, bytes] of cases) {
    it(`${name}: too-large, nothing spawned`, async () => {
      spawned.length = 0;
      expect(() => decodePlan(bytes)).toThrow(LogoTooLargeError);
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "limits-"));
      const file = path.join(dir, "x.bin");
      fs.writeFileSync(file, bytes);
      await expect(decodeRgba(file)).rejects.toBeInstanceOf(LogoTooLargeError);
      fs.rmSync(file);
      const r = await readyLogo(bytes, dir);
      expect(r).toMatchObject({ ok: false, reason: "too-large" });
      expect(fs.readdirSync(dir)).toEqual([]);
      expect(spawned).toEqual([]);
      fs.rmSync(dir, { recursive: true });
    });
  }

  it("reads the sizes right, and lets a baseline JPEG over the limit (16 MP) through at a fraction of its size", () => {
    expect(imageHeader(pngHeader(7000, 7000, 16))).toMatchObject({ format: "png", width: 7000, height: 7000 });
    expect(imageHeader(webpHeader(16000, 9000))).toMatchObject({ format: "webp", width: 16000, height: 9000 });
    expect(imageHeader(jpegHeader(9000, 5000, 0xc2))).toMatchObject({ format: "jpeg", width: 9000, height: 5000, baseline: false });
    expect(decodePlan(jpegHeader(9000, 5000, 0xc0))).toMatchObject({ lowres: 1, decoded: { width: 4500, height: 2500 } });
    expect(decodePlan(jpegHeader(4000, 3000, 0xc2))).toMatchObject({ lowres: 0 });
  });
});
