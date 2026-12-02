import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { boundedBrandingLogo } from "./branding-logo.js";
import { _assumeLogoCapProven, decodeRgba } from "../dental/logo.js";
import { OVERLAY_LOGO_MAX_PIXELS, logoDecodeArgs } from "../lib/media-input.js";

// The cap self-check is assumed proven here (logo-cap-check.test.ts covers it; logo-crafted.test.ts runs it for real).
_assumeLogoCapProven();

/**
 * Review round 4, M1: a ClipForge user's 5000 × 5000 branding PNG made every
 * clip fail under the overlay's pixel limit. It is now bounded and
 * re-encoded first, and the overlay's own decode of it succeeds.
 */
describe("ClipForge branding logo", () => {
  it("a 5000 × 5000 PNG comes back as a bounded PNG the overlay can decode", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "branding-"));
    const big = path.join(dir, "big.png");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=navy:s=5000x5000", "-frames:v", "1", big]);
    const overlayDecode = (f: string) =>
      execFileSync("ffmpeg", ["-v", "error", ...logoDecodeArgs(OVERLAY_LOGO_MAX_PIXELS), "-i", f, "-frames:v", "1", "-f", "null", "-"], { stdio: "pipe" });
    // The raw upload is over the overlay's limit (what made every clip fail)…
    expect(() => overlayDecode(big)).toThrow();
    const r = await boundedBrandingLogo(new Uint8Array(fs.readFileSync(big)), dir);
    expect("file" in r).toBe(true);
    if (!("file" in r)) return;
    // …the bounded one is not.
    expect(() => overlayDecode(r.file)).not.toThrow();
    const out = await decodeRgba(r.file, 100_000);
    expect(Math.max(out.width, out.height)).toBeLessThanOrEqual(1024);
    fs.rmSync(dir, { recursive: true, force: true });
  }, 60_000);

  it("not an image: refused, so the clips are made without it", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "branding-"));
    expect(await boundedBrandingLogo(new TextEncoder().encode("<html>"), dir)).toEqual({ refused: "not-an-image" });
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
