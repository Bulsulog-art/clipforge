import { afterAll, beforeAll, describe, expect, it } from "vitest";
import zlib from "node:zlib";
import { prepareLogo } from "./logo-prepare";
import { readLogoDecision } from "@/remotion/logo-marker";

/**
 * Review M1: prepareLogo writes its plate decision into what it uploads, the
 * cleaned logo and the original, so the worker draws exactly what the clinic
 * saw. The browser's canvas is stood in for by a small fake (node has none):
 * it holds pixels, and its PNG export is a bare but valid PNG of that size.
 */
const W = 120;
const H = 60;
/** A navy wordmark on a white box: the source "photo" every drawImage of the bitmap paints. */
const SOURCE = (() => {
  const d = new Uint8ClampedArray(W * H * 4).fill(255);
  for (let y = 15; y < 45; y++) for (let x = 20; x < 100; x++) d.set([16, 42, 92, 255], (y * W + x) * 4);
  return d;
})();

function png(w: number, h: number): Uint8Array {
  const ihdr = Buffer.alloc(25);
  ihdr.writeUInt32BE(13, 0);
  ihdr.write("IHDR", 4, "latin1");
  ihdr.writeUInt32BE(w, 8);
  ihdr.writeUInt32BE(h, 12);
  ihdr[16] = 8;
  ihdr[17] = 6;
  ihdr.writeUInt32BE(zlib.crc32(ihdr.subarray(4, 21)), 21);
  const iend = Buffer.from([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
  return new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ihdr, iend]));
}

class FakeImageData {
  constructor(
    public data: Uint8ClampedArray,
    public width: number,
    public height: number,
  ) {}
}
type FakeCanvas = { width: number; height: number; px: Uint8ClampedArray; getContext: () => unknown; toBlob: (cb: (b: Blob) => void) => void };
function fakeCanvas(): FakeCanvas {
  const c: FakeCanvas = {
    width: 0,
    height: 0,
    px: new Uint8ClampedArray(0),
    getContext: () => ({
      imageSmoothingQuality: "high",
      drawImage: (src: { px?: Uint8ClampedArray; width: number; height: number }, _x: number, _y: number, w = src.width, h = src.height) => {
        const from = src.px ?? SOURCE;
        c.px = new Uint8ClampedArray(w * h * 4);
        // Nearest neighbour: enough for a stand-in.
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const sx = Math.floor((x * src.width) / w);
            const sy = Math.floor((y * src.height) / h);
            c.px.set(from.subarray((sy * src.width + sx) * 4, (sy * src.width + sx) * 4 + 4), (y * w + x) * 4);
          }
      },
      getImageData: (_x: number, _y: number, w: number, h: number) => new FakeImageData(c.px.length === w * h * 4 ? new Uint8ClampedArray(c.px) : new Uint8ClampedArray(w * h * 4), w, h),
      putImageData: (img: FakeImageData) => {
        c.px = new Uint8ClampedArray(img.data);
      },
    }),
    toBlob: (cb) => cb(new Blob([new Uint8Array(png(c.width, c.height))], { type: "image/png" })),
  };
  return c;
}

const saved: Record<string, unknown> = {};
beforeAll(() => {
  for (const k of ["document", "createImageBitmap", "ImageData"]) saved[k] = (globalThis as Record<string, unknown>)[k];
  Object.assign(globalThis, {
    document: { createElement: () => fakeCanvas() },
    createImageBitmap: async () => ({ width: W, height: H, close() {} }),
    ImageData: FakeImageData,
  });
});
afterAll(() => Object.assign(globalThis, saved));

describe("prepareLogo marks what it uploads (review M1)", () => {
  it("the cleaned logo carries mode cleaned and its plate decision; the original carries mode original", async () => {
    const file = new File([new Uint8Array(png(W, H))], "logo.png", { type: "image/png" });
    const r = await prepareLogo(file);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.cleaned).toBe(true);
    const main = readLogoDecision(new Uint8Array(await r.file.arrayBuffer()));
    expect(main).toEqual({ v: 1, mode: "cleaned", treatment: r.style.treatment, ...(r.style.plate ? { plate: r.style.plate } : {}) });
    const original = await r.original!();
    expect(original).not.toBeNull();
    const orig = readLogoDecision(new Uint8Array(await original!.arrayBuffer()));
    expect(orig).toMatchObject({ v: 1, mode: "original", treatment: r.measureOriginal().style.treatment });
    // The marker stays inside the upload limit's room.
    expect(r.file.size).toBeLessThan(5 * 1024 * 1024);
  });
});
