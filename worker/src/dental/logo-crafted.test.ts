import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import {
  LOGO_FFMPEG_VM_KB,
  LogoDecodeInterruptedError,
  LogoOverMemoryError,
  LogoTooLargeError,
  LogoUnsafeError,
  _assumeLogoCapProven,
  _resetLogoCapCheck,
  checkLogoCap,
  classifyLogoFfmpegError,
  decodePlan,
  decodeRgba,
  firstImage,
  imageHeader,
  logoFfmpegCapKb,
  readyLogo,
  runLogoFfmpeg,
} from "./logo.js";

// The cap self-check is assumed proven here (logo-cap-check.test.ts covers it; logo-crafted.test.ts runs it for real).
_assumeLogoCapProven();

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

  it("a palette PNG with its pixels before its palette (ffmpeg draws it blank): refused, so the owner hears of it", async () => {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(64, 0);
    ihdr.writeUInt32BE(64, 4);
    ihdr[8] = 8;
    ihdr[9] = 3;
    const rows = Buffer.concat(Array.from({ length: 64 }, (_, y) => Buffer.concat([Buffer.from([0]), Buffer.alloc(64, y % 4)])));
    const plte = pngChunk("PLTE", Buffer.from([255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255]));
    const idat = pngChunk("IDAT", zlib.deflateSync(rows));
    const png = (...c: Buffer[]) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), pngChunk("IHDR", ihdr), ...c, pngChunk("IEND", Buffer.alloc(0))]);
    expect(() => imageHeader(new Uint8Array(png(idat, plte)))).toThrow(/before its palette/);
    expect((await ready(png(idat, plte))).r).toMatchObject({ ok: false, reason: "undecodable" });
    expect((await ready(png(plte, idat))).r.ok).toBe(true);
  });

  it("a file the decoder itself refuses: the detail, and the owner's email, say the decoder's error, not the command line (review round 5, L2)", async () => {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(32, 0);
    ihdr.writeUInt32BE(16, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    const broken = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), pngChunk("IHDR", ihdr), pngChunk("IDAT", Buffer.concat([Buffer.from([0x78, 0x9c]), Buffer.from(Array.from({ length: 81 }, (_, k) => 7 + 3 * k))])), pngChunk("IEND", Buffer.alloc(0))]);
    const { r } = await ready(broken);
    expect(r).toMatchObject({ ok: false, reason: "undecodable" });
    const detail = (r as { detail: string }).detail;
    expect(detail).toMatch(/inflate returned error|Decode error/);
    expect(detail).not.toMatch(/Command failed|ulimit|-max_alloc/);
    const { logoUnusableAlert } = await import("../dentvid/logo-fetch.js");
    const said = (d: string) => logoUnusableAlert({ clinic: { id: "c1" }, key: "o/logo-1.png", detail: d, job: "week" }).facts!.find((f) => f[0] === "Decoder said")![1];
    expect(said(detail)).toMatch(/inflate returned error|Decode error/);
    // A long one (an old command-line message, or many lines): the end is kept, cleaned, at most 240 characters.
    const long = `Command failed: sh -c ulimit -v 1200000 && exec ffmpeg ${"-x y ".repeat(80)} token sk_live_abcdefghijklmnop\n[png @ 0x1] inflate returned error -3`;
    expect(said(long)).toMatch(/inflate returned error -3$/);
    expect(said(long).length).toBeLessThanOrEqual(240);
    expect(said(`${"a ".repeat(200)}sk_live_abcdefghijklmnop then the error`)).not.toMatch(/abcdefghijklmnop/);
  });

  it("a large UNcompressed iTXt (Adobe's XMP) is never inflated, so it is fine; a compressed one that large is not (optional, round 5)", async () => {
    const xmp = Buffer.from(`<x:xmpmeta xmlns:x="adobe:ns:meta/">${"<rdf:li>layer</rdf:li>".repeat(5000)}</x:xmpmeta>`, "latin1");
    expect(xmp.length).toBeGreaterThan(64 * 1024);
    const plain = pngWith("iTXt", Buffer.concat([Buffer.from("XML:com.adobe.xmp\0\0\0\0\0", "latin1"), xmp]));
    expect(() => imageHeader(new Uint8Array(plain))).not.toThrow();
    expect((await ready(plain)).r.ok).toBe(true);
    const packed = pngWith("iTXt", Buffer.concat([Buffer.from("XML:com.adobe.xmp\0\x01\0\0\0", "latin1"), Buffer.alloc(70 * 1024, 7)]));
    expect(() => imageHeader(new Uint8Array(packed))).toThrow(/iTXt/);
  });

  it("a small, honest text chunk is fine", async () => {
    const b = pngWith("zTXt", Buffer.concat([Buffer.from("Comment\0\0", "latin1"), zlib.deflateSync(Buffer.from("made by the clinic's designer"))]));
    expect((await ready(b)).r.ok).toBe(true);
  });
});

// Round 4: frame headers ffmpeg sees but a lenient walker skips (the reviewer's mkhid.py, in TS).
const dht = () => seg(0xc4, Buffer.concat([Buffer.from([0x00, 1]), Buffer.alloc(15), Buffer.from([0x00, 0x10, 1]), Buffer.alloc(15), Buffer.from([0x00])]));
const sof4 = (m: number, w: number, h: number) => seg(m, Buffer.from([8, h >> 8, h & 255, w >> 8, w & 255, 4, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0, 4, 0x11, 0]));
const hidden = () => sof4(0xc2, 16000, 8000);
const visible = () => sof(0xc0, 16000, 10000);
// The scan as the reviewer's file has it (1.9 MB of zeros: what ffmpeg needs to reach the allocation).
const body = () => Buffer.concat([dht(), sos(), Buffer.alloc(1_875_016), Buffer.from([0xff, 0xd9])]);
const SOI = Buffer.from([0xff, 0xd8]);
const hiddenInDqtTail = () => Buffer.concat([SOI, seg(0xdb, Buffer.concat([Buffer.from([0]), Buffer.alloc(64, 1), hidden()])), visible(), body()]);

describe.skipIf(!hasFfmpeg)("hidden frame headers and extreme shapes (review round 4, H1)", () => {
  it("a SOF hidden in the tail of a DQT (ffmpeg stops reading it and scans on): refused", () => {
    expect(() => imageHeader(new Uint8Array(hiddenInDqtTail()))).toThrow(/quantisation/);
  });

  it("an APP segment that runs past the end of the file (ffmpeg scans inside it): refused", () => {
    const b = Buffer.concat([SOI, dqt(), visible(), Buffer.from([0xff, 0xe1, 0xff, 0xff]), Buffer.from("Exif"), hidden(), dht(), sos(), Buffer.alloc(4096), Buffer.from([0xff, 0xd9])]);
    expect(() => imageHeader(new Uint8Array(b))).toThrow(/past the end/);
  });

  it("JPG0, DNL and JPG markers (whose content ffmpeg scans for markers): refused", () => {
    for (const m of [0xf0, 0xf7, 0xdc, 0xc8, 0xde]) {
      const b = Buffer.concat([SOI, dqt(), visible(), seg(m, Buffer.concat([Buffer.from([0]), hidden()])), body()]);
      expect(() => imageHeader(new Uint8Array(b)), m.toString(16)).toThrow(LogoUnsafeError);
    }
  });

  it("a DHT whose tables do not fill it exactly: refused", () => {
    const loose = seg(0xc4, Buffer.concat([Buffer.from([0x00, 1]), Buffer.alloc(15), Buffer.from([0x00]), hidden()]));
    const b = Buffer.concat([SOI, dqt(), visible(), loose, sos(), Buffer.alloc(64), Buffer.from([0xff, 0xd9])]);
    expect(() => imageHeader(new Uint8Array(b))).toThrow(/Huffman/);
  });

  // Measured with ffmpeg 6.1 -v debug: each of these has ffmpeg report the hidden 16000 x 8000 frame.
  const tail = (m: number, head: Buffer) => seg(m, Buffer.concat([head, hidden()]));
  const small = () => sof(0xc0, 64, 64);
  const scan = () => Buffer.concat([dht(), sos(), Buffer.alloc(64), Buffer.from([0xff, 0xd9])]);
  it("a scan header longer than its components need (ffmpeg drops it and scans its tail): refused", () => {
    const b = Buffer.concat([SOI, dqt(), small(), dht(), tail(0xda, Buffer.from([3, 1, 0, 2, 0, 3, 0, 0, 63, 0])), Buffer.alloc(64), Buffer.from([0xff, 0xd9])]);
    expect(() => imageHeader(new Uint8Array(b))).toThrow(/scan header/);
  });

  it("a frame header longer than its components need: refused", () => {
    const b = Buffer.concat([SOI, dqt(), tail(0xc0, sof(0xc0, 64, 64).subarray(4)), scan()]);
    expect(() => imageHeader(new Uint8Array(b))).toThrow(/frame header/);
  });

  it("a restart interval longer than 4 bytes: refused", () => {
    const b = Buffer.concat([SOI, dqt(), small(), tail(0xdd, Buffer.from([0, 0])), scan()]);
    expect(() => imageHeader(new Uint8Array(b))).toThrow(/restart/);
  });

  it("a Huffman table of class 2, or a quantisation table with id 4 (ffmpeg stops at either): refused", () => {
    const badClass = Buffer.concat([SOI, dqt(), small(), seg(0xc4, Buffer.concat([Buffer.from([0x20]), Buffer.alloc(16), hidden()])), scan()]);
    expect(() => imageHeader(new Uint8Array(badClass))).toThrow(/Huffman/);
    // 1 + 64 + the hidden header's 22 bytes: not a whole second table either way, so pad it to one.
    const badId = Buffer.concat([SOI, seg(0xdb, Buffer.concat([Buffer.from([0x04]), Buffer.alloc(64, 1), Buffer.from([0x00]), hidden(), Buffer.alloc(64 - hidden().length)])), small(), scan()]);
    expect(() => imageHeader(new Uint8Array(badId))).toThrow(/quantisation/);
  });

  it("DAC and the coding types ffmpeg does not read (it scans their content instead): refused", () => {
    for (const m of [0xcc, 0xc3, 0xc5, 0xc9, 0xcd, 0xcf]) {
      const b = Buffer.concat([SOI, dqt(), small(), tail(m, Buffer.from([0, 0])), scan()]);
      expect(() => imageHeader(new Uint8Array(b)), m.toString(16)).toThrow(/not accepted/);
    }
  });

  it("an APP segment whose last byte is FF, then a frame header without its FF (ffmpeg skips APPs one byte short): refused", () => {
    const b = Buffer.concat([SOI, dqt(), seg(0xe1, Buffer.concat([Buffer.from("Exif\0\0", "latin1"), Buffer.alloc(20), Buffer.from([0xff])])), hidden().subarray(1), small(), scan()]);
    expect(() => imageHeader(new Uint8Array(b))).toThrow(/half a marker/);
  });

  it("an APP segment ending in FF, then a padding byte below C0 (a stray byte to ffmpeg too): accepted and decoded (review round 5, L3)", async () => {
    const small = real("jpg");
    const app1 = seg(0xe1, Buffer.concat([Buffer.from("Exif\0\0II*\0\x08\0\0\0\0\0\0\0\0\0", "latin1"), Buffer.from([0xff])]));
    const b = Buffer.concat([small.subarray(0, 2), app1, Buffer.from([0x00]), small.subarray(2)]);
    expect(imageHeader(new Uint8Array(b))).toMatchObject({ width: 32, height: 16 });
    expect((await ready(b)).r.ok).toBe(true);
  });

  it("the reviewer's 1.9 MB APP1 layout, whose length does fit: ffmpeg skips the whole APP1 (measured), and so do we", () => {
    const b = Buffer.concat([SOI, dqt(), visible(), Buffer.from([0xff, 0xe1, 0xff, 0xff]), Buffer.from("Exif"), hidden(), body()]);
    expect(imageHeader(new Uint8Array(b))).toMatchObject({ width: 16000, height: 10000, baseline: true });
  });

  it("FF followed by a byte below C0 (FF 02) is not a marker: skipped, as ffmpeg does", async () => {
    const small = real("jpg");
    const at = 4 + small.readUInt16BE(4);
    const b = Buffer.concat([small.subarray(0, at), Buffer.from([0xff, 0x02, 0xff, 0x41]), small.subarray(at)]);
    expect(imageHeader(new Uint8Array(b))).toMatchObject({ width: 32, height: 16 });
    expect((await ready(b)).r.ok).toBe(true);
  });

  it("a baseline JPEG wider than 16384 px is read at a fraction of its size, within the side limit; a progressive one is refused (optional, round 5)", async () => {
    const f = path.join(dir, "wide.jpg");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x1A7F8C:s=20000x800", "-frames:v", "1", f]);
    const wide = fs.readFileSync(f);
    expect(decodePlan(new Uint8Array(wide))).toMatchObject({ lowres: 1, decoded: { width: 10000, height: 400 } });
    expect((await ready(wide)).r.ok).toBe(true);
    const sof = wide.indexOf(Buffer.from([0xff, 0xc0]));
    const progressive = Buffer.from(wide);
    progressive[sof + 1] = 0xc2;
    expect(() => decodePlan(new Uint8Array(progressive))).toThrow(LogoTooLargeError);
  });

  it("a 1,000,000 × 1 PNG (4 kB, but 850 MB to set up its scale): too large from its header, never decoded", async () => {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(1_000_000, 0);
    ihdr.writeUInt32BE(1, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    const b = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), pngChunk("IHDR", ihdr), pngChunk("IDAT", zlib.deflateSync(Buffer.alloc(4_000_001))), pngChunk("IEND", Buffer.alloc(0))]);
    expect(() => decodePlan(new Uint8Array(b))).toThrow(LogoTooLargeError);
    const { r, left } = await ready(b);
    expect(r).toMatchObject({ ok: false, reason: "too-large" });
    expect(left).toEqual([]);
  });
});

describe.skipIf(!hasFfmpeg)("the process-level bound, whatever the parser misses (review round 4)", () => {
  it("the hidden-header JPEG, decoded with no parser in front (as if it had slipped through), fails under the memory cap", async () => {
    const file = path.join(dir, "hidden.jpg");
    fs.writeFileSync(file, hiddenInDqtTail());
    const t = performance.now();
    await expect(
      runLogoFfmpeg(["-v", "error", "-noautorotate", "-lowres", "1", "-i", file, "-frames:v", "1", "-vf", "scale=1024:640:flags=area,format=rgba", "-f", "rawvideo", "-pix_fmt", "rgba", "pipe:1"], { buffer: true, maxBuffer: 1024 * 640 * 4 + 1024 }),
    ).rejects.toBeInstanceOf(LogoUnsafeError);
    expect(performance.now() - t).toBeLessThan(15_000);
  }, 30_000);

  it("the cap self-check, with this machine's real ffmpeg: the largest accepted logo decodes at the default cap, and nothing is left behind", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cap-home-"));
    const was = process.env.TMPDIR;
    process.env.TMPDIR = tmp;
    try {
      _resetLogoCapCheck();
      const r = await checkLogoCap();
      expect(r).toMatchObject({ outcome: "default", capKb: LOGO_FFMPEG_VM_KB });
      expect(r.ffmpeg).toMatch(/^ffmpeg version \S+/);
      expect(logoFfmpegCapKb()).toBe(LOGO_FFMPEG_VM_KB);
      expect(r.ms).toBeLessThan(30_000);
      expect(fs.readdirSync(tmp)).toEqual([]);
    } finally {
      if (was === undefined) delete process.env.TMPDIR;
      else process.env.TMPDIR = was;
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }, 60_000);

  it("a decode that runs past its time limit is killed and counts as unusable", async () => {
    // -re: read at its own speed, so this takes a minute unless it is killed.
    await expect(runLogoFfmpeg(["-v", "error", "-re", "-f", "lavfi", "-i", "testsrc=d=60:r=30", "-f", "null", "-"], { timeoutMs: 500 })).rejects.toThrow(/longer than/);
  }, 20_000);

  it("a kill from outside (the OOM killer) is transient, not the file's fault; our own limits are", () => {
    expect(classifyLogoFfmpegError({ signal: "SIGKILL", killed: false })).toBeInstanceOf(LogoDecodeInterruptedError);
    expect(classifyLogoFfmpegError({ signal: "SIGKILL", killed: true })).toBeInstanceOf(LogoUnsafeError);
    expect(classifyLogoFfmpegError({ code: 1, stderr: "Cannot allocate memory" })).toBeInstanceOf(LogoUnsafeError);
    // What a cap that is too small looks like before any allocation: a library or a thread it cannot map.
    expect(classifyLogoFfmpegError({ code: 127, stderr: "ffmpeg: error while loading shared libraries: libzimg.so.2: failed to map segment from shared object" })).toBeInstanceOf(LogoOverMemoryError);
    expect(classifyLogoFfmpegError({ code: 1, stderr: "Error opening output files: Resource temporarily unavailable" })).toBeInstanceOf(LogoOverMemoryError);
    const plain = new Error("Invalid data found when processing input");
    expect(classifyLogoFfmpegError(plain)).toBe(plain);
  });

  it("a local failure (the work folder gone) is rethrown, never reported as an unusable logo", async () => {
    await expect(readyLogo(new Uint8Array(real("png")), path.join(dir, "no-such-folder"))).rejects.toMatchObject({ code: "ENOENT" });
  });
});
