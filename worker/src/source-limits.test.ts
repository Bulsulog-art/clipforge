import { describe, expect, it } from "vitest";
import {
  MAX_CLIP_SEC,
  MIN_CLIP_SEC,
  MIN_SOURCE_SEC,
  isWholeVideoSource,
  processWindowSec,
  tooShortError,
  wholeVideoMoment,
} from "./source-limits.js";

describe("tooShortError", () => {
  it("refuses only sources too short to caption", () => {
    expect(tooShortError(2)).toMatch(/2 seconds long/);
    expect(tooShortError(2)).toMatch(/at least 5 seconds/);
    expect(tooShortError(MIN_SOURCE_SEC - 0.5)).not.toBeNull();
  });
  it("lets a short source through now that it becomes one whole-video clip", () => {
    expect(tooShortError(MIN_SOURCE_SEC)).toBeNull();
    expect(tooShortError(11)).toBeNull();
    expect(tooShortError(300)).toBeNull();
  });
  it("does not block when the duration is unknown", () => {
    expect(tooShortError(0)).toBeNull();
    expect(tooShortError(Number.NaN)).toBeNull();
  });
});

describe("isWholeVideoSource", () => {
  it("is true between the refusal floor and the scorer's 25 s minimum", () => {
    expect(isWholeVideoSource(3)).toBe(false);
    expect(isWholeVideoSource(5)).toBe(true);
    expect(isWholeVideoSource(MIN_CLIP_SEC - 0.1)).toBe(true);
    expect(isWholeVideoSource(MIN_CLIP_SEC)).toBe(false);
    expect(isWholeVideoSource(Number.NaN)).toBe(false);
  });
});

describe("wholeVideoMoment", () => {
  it("covers the whole video with captions from the transcript", () => {
    const m = wholeVideoMoment(11.4, { text: "  Three things nobody tells you about   starting a podcast in your first year " }, "business");
    expect(m).toMatchObject({ start: 0, end: 11.4, wholeVideo: true, hashtags: ["#business"] });
    expect(m.hook).toBe("Three things nobody tells you about starting a");
    expect(m.caption).toContain("first year");
  });
  it("never runs past the longest clip and works without speech", () => {
    const m = wholeVideoMoment(200, { text: "" });
    expect(m.end).toBe(MAX_CLIP_SEC);
    expect(m.hook.length).toBeGreaterThanOrEqual(4);
    expect(m.caption.length).toBeGreaterThanOrEqual(4);
    expect(m.hashtags).toEqual([]);
  });
  it("keeps long captions inside the stored limits", () => {
    const m = wholeVideoMoment(20, { text: "word ".repeat(200) });
    expect(m.caption.length).toBeLessThanOrEqual(220);
    expect(m.hook.length).toBeLessThanOrEqual(120);
  });
});

describe("processWindowSec", () => {
  it("clips the first 5 minutes of a longer source for a free account", () => {
    expect(processWindowSec(600, 300, true)).toBe(300);
  });
  it("still refuses a paid source over the 90 minute cap", () => {
    expect(processWindowSec(6000, 5400, false)).toBeNull();
  });
  it("leaves a source within the cap whole", () => {
    expect(processWindowSec(120, 300, true)).toBe(120);
    expect(processWindowSec(4000, 5400, false)).toBe(4000);
  });
});
