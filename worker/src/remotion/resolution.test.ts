import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { photoFrame } from "./background-layer.js";
import { kenBurns } from "./animation.js";
import { CTA_LOGO, LOGO_MAX_UPSCALE, VIDEO_CORNER_LOGO, logoBox } from "./logo-style.js";
import {
  ENCODE,
  MAX_SOURCE_UPSCALE,
  MIN_OUTPUT,
  MOTION_ZOOM,
  OUTPUT_SCALE,
  coverScale,
  coversFrame,
  dentvidFrame,
  dentvidOutputScale,
  fullFrameUpscale,
  imageSize,
  logoPixelsForScale,
  outputSize,
  sharpnessIssues,
} from "./resolution.js";
import { png } from "./png-fixture.js";

/**
 * The 2K rule (KM-195): a DentVideo video is at least 1440x2560, rendered
 * natively, and no picture in it is drawn larger than its own pixels allow.
 */

const REPO = path.resolve(__dirname, "../../..");
const FRAME = { width: 1440, height: 2560 };

describe("the output frame", () => {
  it("a 1080x1920 composition renders at 1440x2560, the 2K floor", () => {
    expect(outputSize({ width: 1080, height: 1920 }, OUTPUT_SCALE)).toEqual(MIN_OUTPUT["9:16"]);
    expect(dentvidFrame({ aspect: "9:16" }, {})).toEqual({ width: 1440, height: 2560 });
  });

  it("DENTVID_OUTPUT_SCALE can ask for more, never for less", () => {
    expect(dentvidOutputScale({})).toBe(OUTPUT_SCALE);
    expect(dentvidOutputScale({ DENTVID_OUTPUT_SCALE: "2" })).toBe(2);
    expect(dentvidOutputScale({ DENTVID_OUTPUT_SCALE: "1.5" })).toBe(1.5);
    expect(dentvidOutputScale({ DENTVID_OUTPUT_SCALE: "1" })).toBe(OUTPUT_SCALE);
    expect(dentvidOutputScale({ DENTVID_OUTPUT_SCALE: "0" })).toBe(OUTPUT_SCALE);
    expect(dentvidOutputScale({ DENTVID_OUTPUT_SCALE: "lots" })).toBe(OUTPUT_SCALE);
    expect(dentvidOutputScale({ DENTVID_OUTPUT_SCALE: "9" })).toBe(2);
    expect(dentvidFrame({ aspect: "9:16" }, { DENTVID_OUTPUT_SCALE: "2" })).toEqual({ width: 2160, height: 3840 });
  });

  it("encodes for the platforms: H.264 4:2:0 from lossless frames, at a quality that keeps fine type", () => {
    expect(ENCODE.pixelFormat).toBe("yuv420p");
    expect(ENCODE.imageFormat).toBe("png");
    expect(ENCODE.crf).toBeGreaterThanOrEqual(16);
    expect(ENCODE.crf).toBeLessThanOrEqual(18);
  });
});

describe("motion zoom is measured from the composition, not assumed", () => {
  it("photos: the largest zoom photoFrame ever applies is MOTION_ZOOM.photo", () => {
    let max = 0;
    for (const n of [1, 2, 3, 4]) for (let i = 0; i < n; i++) for (let f = 0; f <= 900; f += 3) max = Math.max(max, photoFrame(i, n, f, 900).scale);
    expect(max).toBeLessThanOrEqual(MOTION_ZOOM.photo + 1e-9);
    expect(max).toBeGreaterThan(MOTION_ZOOM.photo - 0.005);
  });

  it("footage: the largest Ken Burns zoom is MOTION_ZOOM.footage", () => {
    let max = 0;
    for (let f = 0; f <= 120; f++) max = Math.max(max, kenBurns(f, 120));
    expect(max).toBeLessThanOrEqual(MOTION_ZOOM.footage + 1e-9);
    expect(max).toBeGreaterThan(MOTION_ZOOM.footage - 0.005);
  });
});

describe("which pictures may fill a 2K frame", () => {
  it("cover scale: the larger of the two ratios", () => {
    expect(coverScale({ width: 1440, height: 2560 }, FRAME)).toBe(1);
    expect(coverScale({ width: 1080, height: 1920 }, FRAME)).toBeCloseTo(4 / 3);
    // A landscape clip cropped into a portrait frame is enlarged by its height.
    expect(coverScale({ width: 3840, height: 2160 }, FRAME)).toBeCloseTo(2560 / 2160);
    expect(coverScale({ width: 0, height: 10 }, FRAME)).toBe(Infinity);
  });

  it("footage: a 1440p or UHD portrait rendition passes, the old 1080 one does not", () => {
    expect(coversFrame("footage", { width: 1440, height: 2560 }, FRAME)).toBe(true);
    expect(coversFrame("footage", { width: 2160, height: 3840 }, FRAME)).toBe(true);
    expect(coversFrame("footage", { width: 1080, height: 1920 }, FRAME)).toBe(false);
    expect(coversFrame("footage", { width: 3840, height: 2160 }, FRAME)).toBe(false);
    expect(fullFrameUpscale("footage", { width: 1080, height: 1920 }, FRAME)).toBeCloseTo((4 / 3) * 1.06);
  });

  it("photos: the 2K library file (1620x2880) passes at the top of its zoom; a 1080 or exact-frame photo does not", () => {
    expect(coversFrame("photo", { width: 1620, height: 2880 }, FRAME)).toBe(true);
    expect(fullFrameUpscale("photo", { width: 1620, height: 2880 }, FRAME)).toBeLessThanOrEqual(1);
    expect(coversFrame("photo", { width: 1440, height: 2560 }, FRAME)).toBe(false);
    expect(coversFrame("photo", { width: 1080, height: 1920 }, FRAME)).toBe(false);
  });
});

describe("the QA verdict (sharpnessIssues)", () => {
  it("passes a 2K video whose pictures all cover the frame", () => {
    expect(
      sharpnessIssues(FRAME, {
        sources: [
          { kind: "photo", name: "clinic-44", width: 1620, height: 2880, upscale: 0.996 },
          { kind: "footage", name: "pexels-1", width: 2160, height: 3840, upscale: 0.707 },
          { kind: "logo", name: "logo", width: 1000, height: 300, upscale: 0.8 },
        ],
      }),
    ).toEqual([]);
    expect(sharpnessIssues({ width: 2160, height: 3840 })).toEqual([]);
  });

  it("fails a 1080x1920 video", () => {
    expect(sharpnessIssues({ width: 1080, height: 1920 })).toEqual(["resolution 1080x1920 is below 2K (1440x2560)"]);
    expect(sharpnessIssues({ width: 1440, height: 2400 })[0]).toMatch(/below 2K/);
  });

  it("fails a video that drew any picture more than 1.1x its size, naming it", () => {
    const issues = sharpnessIssues(FRAME, {
      sources: [
        { kind: "photo", name: "clinic-01", width: 1080, height: 1920, upscale: 1.493 },
        { kind: "logo", name: "logo", width: 64, height: 64, upscale: 2.67 },
        { kind: "footage", name: "pexels-9", width: 0, height: 0, upscale: Infinity },
        { kind: "photo", name: "edge", width: 1620, height: 2880, upscale: MAX_SOURCE_UPSCALE },
      ],
    });
    expect(issues).toEqual([
      "photo clinic-01 (1080x1920) drawn 1.49x its size (max 1.1x)",
      "logo logo (64x64) drawn 2.67x its size (max 1.1x)",
      "footage pexels-9 (0x0) drawn ?x its size (max 1.1x)",
    ]);
  });

  it("square and landscape renders have their own 2K floor", () => {
    expect(sharpnessIssues({ width: 1080, height: 1080 }, { aspect: "1:1" })).toHaveLength(1);
    expect(sharpnessIssues({ width: 2560, height: 1440 })).toEqual([]);
  });
});

describe("logos at 2K", () => {
  it("a small logo is drawn smaller, at most 1.1x its pixels in device pixels", () => {
    for (const visible of [{ width: 64, height: 64 }, { width: 400, height: 120 }, { width: 300, height: 300 }, { width: 900, height: 200 }]) {
      const pixels = logoPixelsForScale(visible, OUTPUT_SCALE, LOGO_MAX_UPSCALE);
      const aspect = visible.width / visible.height;
      for (const size of [CTA_LOGO, VIDEO_CORNER_LOGO]) {
        const drawn = logoBox(aspect, size, pixels).width * OUTPUT_SCALE;
        expect(drawn / visible.width).toBeLessThanOrEqual(MAX_SOURCE_UPSCALE + 0.01);
      }
    }
  });

  it("a large logo keeps its size: the frame sets its box, not its pixels", () => {
    const visible = { width: 1024, height: 300 };
    const aspect = visible.width / visible.height;
    expect(logoBox(aspect, CTA_LOGO, logoPixelsForScale(visible, OUTPUT_SCALE, LOGO_MAX_UPSCALE))).toEqual(logoBox(aspect, CTA_LOGO));
  });
});

describe("imageSize reads the header only", () => {
  it("PNG", () => {
    expect(imageSize(png(300, 100))).toEqual({ width: 300, height: 100 });
  });

  it("JPEG: the shipped library photo and its 2K file", () => {
    const dir = path.join(REPO, "web/public/dentvideo/backgrounds");
    expect(imageSize(fs.readFileSync(path.join(dir, "clinic-44.jpg")))).toEqual({ width: 1080, height: 1920 });
    expect(imageSize(fs.readFileSync(path.join(dir, "2k/clinic-44.jpg")))).toEqual({ width: 1620, height: 2880 });
  });

  it("anything else: undefined, never a guess", () => {
    expect(imageSize(Buffer.from("not an image"))).toBeUndefined();
    expect(imageSize(Buffer.from([0xff, 0xd8, 0xff, 0xd9, 0, 0, 0, 0, 0, 0, 0]))).toBeUndefined();
    expect(imageSize(new Uint8Array(0))).toBeUndefined();
  });
});
