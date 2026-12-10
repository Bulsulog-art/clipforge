import { describe, expect, it } from "vitest";
import { averageLuma, LIGHT, SAMPLE_FILE, sampleFileProblems } from "./sample-checks.js";

describe("KM-198 average frame brightness", () => {
  it("passes a light video and fails a dark one", () => {
    expect(averageLuma([200, 190, 180]).dark).toBe(false);
    expect(averageLuma([120, 130, 150]).dark).toBe(true);
    expect(averageLuma([LIGHT.minMean]).dark).toBe(false);
    expect(averageLuma([LIGHT.minMean - 0.1]).dark).toBe(true);
  });
  it("an empty trace is never called light", () => {
    expect(averageLuma([]).dark).toBe(true);
  });
});

describe("KM-199 sample file encode", () => {
  it("passes a 2K web encode and its poster", () => {
    expect(sampleFileProblems({ bitsPerSecond: 3_800_000, posterWidth: 1440 })).toEqual([]);
  });
  it("fails a starved bit rate and a small poster", () => {
    expect(sampleFileProblems({ bitsPerSecond: SAMPLE_FILE.minBitsPerSecond - 1 })).toHaveLength(1);
    expect(sampleFileProblems({ posterWidth: 1079 })).toHaveLength(1);
    expect(sampleFileProblems({ bitsPerSecond: 900_000, posterWidth: 720 })).toHaveLength(2);
  });
  it("says nothing about what it was not given", () => {
    expect(sampleFileProblems({})).toEqual([]);
  });
});
