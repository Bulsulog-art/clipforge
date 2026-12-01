import { describe, expect, it } from "vitest";
import { MIN_CLIP_SEC, tooShortError } from "./source-limits.js";

describe("tooShortError", () => {
  it("refuses sources shorter than the shortest clip the scorer can cut", () => {
    expect(tooShortError(2)).toMatch(/2 seconds long/);
    expect(tooShortError(11)).toMatch(/at least 30 seconds/);
    expect(tooShortError(MIN_CLIP_SEC - 0.5)).not.toBeNull();
  });
  it("lets a source of 25 s or more through", () => {
    expect(tooShortError(MIN_CLIP_SEC)).toBeNull();
    expect(tooShortError(300)).toBeNull();
  });
  it("does not block when the duration is unknown", () => {
    expect(tooShortError(0)).toBeNull();
    expect(tooShortError(Number.NaN)).toBeNull();
  });
});
