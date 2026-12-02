import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { readLogoDecision, withLogoDecision, type LogoDecisionMarker } from "./logo-marker.js";

/** A tEXt chunk with any body and a correct CRC (or a given length field), bypassing the writer's own checks. */
function chunk(text: string, opts: { len?: number; crc?: boolean } = {}): Buffer {
  const data = Buffer.from(text, "latin1");
  const c = Buffer.alloc(12 + data.length);
  c.writeUInt32BE(opts.len ?? data.length, 0);
  c.write("tEXt", 4, "latin1");
  data.copy(c, 8);
  c.writeUInt32BE(opts.crc === false ? 0 : zlib.crc32(c.subarray(4, 8 + data.length)), 8 + data.length);
  return c;
}
/** The PNG with a chunk inserted after IHDR, or after the first IDAT. */
function insert(p: Uint8Array, c: Buffer, afterIdat = false): Uint8Array {
  const b = Buffer.from(p);
  let at = 33;
  if (afterIdat) {
    let i = 8;
    while (i + 8 <= b.length) {
      const len = b.readUInt32BE(i);
      const type = b.toString("latin1", i + 4, i + 8);
      i += 12 + len;
      if (type === "IDAT") break;
    }
    at = i;
  }
  return new Uint8Array(Buffer.concat([b.subarray(0, at), c, b.subarray(at)]));
}
const text = (o: unknown) => `dentvideo-logo\0${JSON.stringify(o)}`;

/** A real 2×2 PNG from ffmpeg. */
function png(): Uint8Array {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "marker-"));
  const f = path.join(dir, "a.png");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red:s=2x2", "-frames:v", "1", f]);
  const b = new Uint8Array(fs.readFileSync(f));
  fs.rmSync(dir, { recursive: true });
  return b;
}

const D: LogoDecisionMarker = { v: 1, mode: "cleaned", treatment: "dark", plate: "#C62828" };

describe("logo marker: a cleaned PNG says how it is drawn (review N1)", () => {
  it("round-trips the decision, and a second write replaces the first", () => {
    const marked = withLogoDecision(png(), D);
    expect(readLogoDecision(marked)).toEqual(D);
    const again = withLogoDecision(marked, { v: 1, mode: "original", treatment: "light" });
    expect(readLogoDecision(again)).toEqual({ v: 1, mode: "original", treatment: "light" });
    expect(again.length).toBeLessThan(marked.length + 20);
  });

  it("the marked file is still a valid PNG (ffmpeg decodes it)", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "marker-"));
    const f = path.join(dir, "m.png");
    fs.writeFileSync(f, withLogoDecision(png(), D));
    expect(() => execFileSync("ffmpeg", ["-v", "error", "-i", f, "-f", "null", "-"])).not.toThrow();
    fs.rmSync(dir, { recursive: true });
  });

  it("ignores what it cannot read: no PNG, a broken checksum, an unknown value (an integrity check, not authentication)", () => {
    expect(readLogoDecision(png())).toBeNull();
    expect(withLogoDecision(new Uint8Array([0xff, 0xd8, 0xff]), D)).toEqual(new Uint8Array([0xff, 0xd8, 0xff]));
    const marked = withLogoDecision(png(), D);
    const broken = marked.slice();
    broken[60] ^= 0xff; // inside the tEXt chunk
    expect(readLogoDecision(broken)).toBeNull();
    expect(readLogoDecision(withLogoDecision(png(), { ...D, treatment: "neon" as never }))).toBeNull();
    expect(readLogoDecision(withLogoDecision(png(), { ...D, plate: "red" }))).toBeNull();
  });
});

describe("readLogoDecision: a present marker with a correct checksum is still validated (review M1)", () => {
  const ok = { v: 1, mode: "cleaned", treatment: "dark", plate: "#C62828" };
  it("reads a well-formed chunk, and returns only the known keys", () => {
    expect(readLogoDecision(insert(png(), chunk(text(ok))))).toEqual(ok);
    expect(readLogoDecision(insert(png(), chunk(text({ ...ok, admin: true, __proto__: { x: 1 } }))))).toEqual(ok);
  });
  it("refuses v:2, an unknown treatment, a non-hex plate, a non-object", () => {
    expect(readLogoDecision(insert(png(), chunk(text({ ...ok, v: 2 }))))).toBeNull();
    expect(readLogoDecision(insert(png(), chunk(text({ ...ok, treatment: "neon" }))))).toBeNull();
    expect(readLogoDecision(insert(png(), chunk(text({ ...ok, plate: "#C6282" }))))).toBeNull();
    expect(readLogoDecision(insert(png(), chunk(text({ ...ok, plate: "red" }))))).toBeNull();
    expect(readLogoDecision(insert(png(), chunk(text([ok]))))).toBeNull();
  });
  it("refuses a chunk over 4096 bytes, one after the image data, a truncated one, a length of 0xFFFFFFFF", () => {
    expect(readLogoDecision(insert(png(), chunk(text({ ...ok, pad: "x".repeat(5000) }))))).toBeNull();
    expect(readLogoDecision(insert(png(), chunk(text(ok)), true))).toBeNull();
    const whole = insert(png(), chunk(text(ok)));
    expect(readLogoDecision(whole.subarray(0, 33 + 20))).toBeNull();
    expect(readLogoDecision(insert(png(), chunk(text(ok), { len: 0xffffffff })))).toBeNull();
    expect(readLogoDecision(insert(png(), chunk(text(ok), { crc: false })))).toBeNull();
  });
});
