import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readLogoDecision, withLogoDecision, type LogoDecisionMarker } from "./logo-marker.js";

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

  it("refuses what it cannot trust: no PNG, a broken checksum, an unknown value", () => {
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
