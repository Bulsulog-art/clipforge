import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { LogoUnsafeError, decodeRgba, firstImage, imageHeader, readyLogo } from "./logo.js";

/**
 * Review round 3: files crafted so their headers lie, or with bombs inside,
 * built from bytes here (small; nothing committed). Each must be refused
 * before a decoder allocates what it hides, or be cut down to what its
 * header promised.
 */
const hasFfmpeg = (() => {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

let dir: string;
beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "logo-crafted-"));
});
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

/** A real small image from ffmpeg. */
function real(ext: "jpg" | "png", w = 32, h = 16): Buffer {
  const f = path.join(dir, `real.${ext}`);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `color=c=0x1A7F8C:s=${w}x${h}`, "-frames:v", "1", f]);
  const b = fs.readFileSync(f);
  fs.rmSync(f);
  return b;
}

// JPEG pieces (the reviewer's mkjpeg.py, in TS).
const seg = (m: number, p: Buffer) => Buffer.concat([Buffer.from([0xff, m, (p.length + 2) >> 8, (p.length + 2) & 255]), p]);
const dqt = () => seg(0xdb, Buffer.concat([Buffer.from([0]), Buffer.alloc(64, 1)]));
const sof = (m: number, w: number, h: number) => seg(m, Buffer.from([8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0]));
const sos = () => seg(0xda, Buffer.from([3, 1, 0, 2, 0, 3, 0, 0, 63, 0]));
const jpeg = (...parts: Buffer[]) => Buffer.concat([Buffer.from([0xff, 0xd8]), ...parts, Buffer.alloc(64), Buffer.from([0xff, 0xd9])]);

// PNG pieces.
function pngChunk(type: string, data: Buffer): Buffer {
  const c = Buffer.alloc(12 + data.length);
  c.writeUInt32BE(data.length, 0);
  c.write(type, 4, "latin1");
  data.copy(c, 8);
  c.writeUInt32BE(zlib.crc32(c.subarray(4, 8 + data.length)), 8 + data.length);
  return c;
}
/** A real PNG with a chunk inserted after IHDR. */
const pngWith = (type: string, data: Buffer) => {
  const p = real("png");
  return Buffer.concat([p.subarray(0, 33), pngChunk(type, data), p.subarray(33)]);
};

// WebP pieces.
const webpChunk = (type: string, p: Buffer) => {
  const h = Buffer.alloc(8);
  h.write(type, 0, "latin1");
  h.writeUInt32LE(p.length, 4);
  return Buffer.concat([h, p, p.length & 1 ? Buffer.alloc(1) : Buffer.alloc(0)]);
};
const riff = (body: Buffer) => {
  const h = Buffer.alloc(12);
  h.write("RIFF", 0, "latin1");
  h.writeUInt32LE(body.length + 4, 4);
  h.write("WEBP", 8, "latin1");
  return Buffer.concat([h, body]);
};
const vp8x = (w: number, h: number, flags = 0) => {
  const p = Buffer.alloc(10);
  p[0] = flags;
  p.writeUIntLE(w - 1, 4, 3);
  p.writeUIntLE(h - 1, 7, 3);
  return webpChunk("VP8X", p);
};
const vp8l = (w: number, h: number) => {
  const p = Buffer.alloc(5);
  p[0] = 0x2f;
  p.writeUInt32LE(((w - 1) | ((h - 1) << 14)) >>> 0, 1);
  return webpChunk("VP8L", p);
};

async function ready(bytes: Buffer) {
  const work = fs.mkdtempSync(path.join(dir, "w-"));
  const r = await readyLogo(new Uint8Array(bytes), work);
  const left = fs.readdirSync(work);
  return { r, left };
}

describe.skipIf(!hasFfmpeg)("crafted JPEGs (review H-A, L-a)", () => {
  it("two frame headers (16 × 16, then 16000 × 16000): refused, nothing written", async () => {
    const b = jpeg(dqt(), sof(0xc0, 16, 16), sof(0xc0, 16000, 16000), sos());
    expect(() => imageHeader(new Uint8Array(b))).toThrow(LogoUnsafeError);
    const { r, left } = await ready(b);
    expect(r).toMatchObject({ ok: false, reason: "undecodable" });
    expect(left).toEqual([]);
  });

  it("baseline then progressive frame headers: refused", async () => {
    const b = jpeg(dqt(), sof(0xc0, 64, 64), sof(0xc2, 16000, 10000), sos());
    expect(() => imageHeader(new Uint8Array(b))).toThrow(LogoUnsafeError);
    expect((await ready(b)).r).toMatchObject({ ok: false, reason: "undecodable" });
  });

  it("a second, huge image after the first one's end: cut off, the small one used", async () => {
    const small = real("jpg");
    const b = Buffer.concat([small, jpeg(dqt(), sof(0xc0, 16000, 16000), sos())]);
    expect(firstImage(new Uint8Array(b)).length).toBe(small.length);
    const { r } = await ready(b);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // The 32 × 16 image (drawn from a smooth 2× copy), nothing of the 16000 × 16000 one.
    const out = await decodeRgba(r.file, 100_000);
    expect(Math.max(out.width, out.height)).toBeLessThanOrEqual(64);
    expect(r.quality?.source).toEqual({ width: 32, height: 16 });
  });

  it("stray bytes between segments (which decoders skip) are tolerated, as libjpeg does", async () => {
    const small = real("jpg");
    // After the APP0/JFIF segment (2 + its length), three junk bytes.
    const at = 4 + small.readUInt16BE(4);
    const b = Buffer.concat([small.subarray(0, at), Buffer.from([0x12, 0x34, 0x56]), small.subarray(at)]);
    expect(imageHeader(new Uint8Array(b))).toMatchObject({ format: "jpeg", width: 32, height: 16 });
    const { r } = await ready(b);
    expect(r.ok).toBe(true);
  });
});

describe.skipIf(!hasFfmpeg)("crafted WebPs (review H-B)", () => {
  it("a 100 × 100 canvas around a 12000 × 12000 lossless frame: refused", async () => {
    const b = riff(Buffer.concat([vp8x(100, 100), vp8l(12000, 12000)]));
    expect(() => imageHeader(new Uint8Array(b))).toThrow(LogoUnsafeError);
    const { r, left } = await ready(b);
    expect(r).toMatchObject({ ok: false, reason: "undecodable" });
    expect(left).toEqual([]);
  });

  it("an animated WebP (ANIM / animation flag): refused", async () => {
    const anim = riff(Buffer.concat([vp8x(100, 100, 0x02), webpChunk("ANIM", Buffer.alloc(6)), vp8l(100, 100)]));
    expect(() => imageHeader(new Uint8Array(anim))).toThrow(/animated/);
    const anmfOnly = riff(Buffer.concat([vp8x(100, 100), webpChunk("ANMF", Buffer.alloc(16)), vp8l(100, 100)]));
    expect(() => imageHeader(new Uint8Array(anmfOnly))).toThrow(/animated/);
    expect((await ready(anim)).r).toMatchObject({ ok: false, reason: "undecodable" });
  });

  it("a canvas and frame that agree are read at that size", () => {
    expect(imageHeader(new Uint8Array(riff(Buffer.concat([vp8x(300, 200), vp8l(300, 200)]))))).toMatchObject({ format: "webp", width: 300, height: 200 });
  });
});

describe.skipIf(!hasFfmpeg)("PNG compressed-chunk bombs (review H-C)", () => {
  // 70 kB of deflate output (a zlib bomb is this small); the size alone refuses it, before ffmpeg inflates it.
  const bomb = Buffer.concat([zlib.deflateSync(Buffer.alloc(64 << 20), { level: 9 }), Buffer.alloc(8 << 10)]);
  for (const [type, data] of [
    ["zTXt", Buffer.concat([Buffer.from("Comment\0\0", "latin1"), bomb])],
    ["iTXt", Buffer.concat([Buffer.from("Comment\0\x01\0\0\0", "latin1"), bomb])],
    ["iCCP", Buffer.concat([Buffer.from("ICC\0\0", "latin1"), bomb])],
  ] as const) {
    it(`a ${type} bomb: refused before decoding`, async () => {
      const b = pngWith(type, data);
      expect(() => imageHeader(new Uint8Array(b))).toThrow(LogoUnsafeError);
      const { r, left } = await ready(b);
      expect(r).toMatchObject({ ok: false, reason: "undecodable" });
      expect(left).toEqual([]);
    });
  }

  it("a small, honest text chunk is fine", async () => {
    const b = pngWith("zTXt", Buffer.concat([Buffer.from("Comment\0\0", "latin1"), zlib.deflateSync(Buffer.from("made by the clinic's designer"))]));
    expect((await ready(b)).r.ok).toBe(true);
  });
});
