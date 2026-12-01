import { describe, expect, it } from "vitest";
import {
  NARRATION_MAX_CHARS,
  applyNarrationChoice,
  clipJobCredits,
  generateCredits,
  longSourceCreditsMessage,
  trimNarration,
} from "./credit-pricing.js";
import type { ScenePlan } from "./remotion/scene-plan.js";

const plan = (voice?: string): ScenePlan =>
  ({
    title: "t",
    aspect: "9:16",
    theme: "midnight",
    music: "none",
    scenes: [{ kind: "hook", text: "Hello there", seconds: 3 }],
    ...(voice ? { voiceover: { text: voice, voice: "nova" } } : {}),
  }) as ScenePlan;

describe("clipJobCredits", () => {
  it("charges one credit per started 15 minutes", () => {
    expect(clipJobCredits(10)).toBe(1);
    expect(clipJobCredits(300)).toBe(1);
    expect(clipJobCredits(900)).toBe(1);
    expect(clipJobCredits(901)).toBe(2);
    expect(clipJobCredits(3600)).toBe(4);
    expect(clipJobCredits(5400)).toBe(6);
  });
  it("never charges less than one, even for an unknown duration", () => {
    expect(clipJobCredits(0)).toBe(1);
    expect(clipJobCredits(Number.NaN)).toBe(1);
    expect(clipJobCredits(-5)).toBe(1);
  });
});

describe("generateCredits", () => {
  it("is 1 without narration and 4 with it", () => {
    expect(generateCredits(false)).toBe(1);
    expect(generateCredits(true)).toBe(4);
  });
});

describe("trimNarration", () => {
  it("leaves short narration alone", () => {
    expect(trimNarration("Short and sweet.")).toBe("Short and sweet.");
  });
  it("ends on the last full sentence that fits", () => {
    const s = "This is one sentence that is fairly long. ".repeat(20);
    const out = trimNarration(s);
    expect([...out].length).toBeLessThanOrEqual(NARRATION_MAX_CHARS);
    expect(out.endsWith(".")).toBe(true);
    expect(out.length).toBeGreaterThan(NARRATION_MAX_CHARS * 0.4);
  });
  it("falls back to a word boundary when there is no sentence end", () => {
    const out = trimNarration("word ".repeat(200), 50);
    expect(out.length).toBeLessThanOrEqual(50);
    expect(out.endsWith("word")).toBe(true);
  });
  it("counts code points, as ElevenLabs bills", () => {
    const out = trimNarration("日本語".repeat(200), 30);
    expect([...out].length).toBeLessThanOrEqual(30);
  });
});

describe("applyNarrationChoice", () => {
  it("drops a voiceover nobody paid for", () => {
    const r = applyNarrationChoice(plan("The model added this."), false);
    expect(r.plan.voiceover).toBeUndefined();
  });
  it("keeps a short paid voiceover unchanged", () => {
    const p = plan("Paid and short.");
    expect(applyNarrationChoice(p, true)).toEqual({ plan: p, trimmed: false });
  });
  it("trims a paid voiceover to the cap", () => {
    const r = applyNarrationChoice(plan("A sentence that goes on. ".repeat(40)), true);
    expect(r.trimmed).toBe(true);
    expect([...r.plan.voiceover!.text].length).toBeLessThanOrEqual(NARRATION_MAX_CHARS);
  });
  it("leaves a plan without voiceover as it is", () => {
    const p = plan();
    expect(applyNarrationChoice(p, true).plan).toBe(p);
    expect(applyNarrationChoice(p, false).plan).toBe(p);
  });
});

describe("longSourceCreditsMessage", () => {
  it("says the length, the price rule and that the credit came back", () => {
    const m = longSourceCreditsMessage(45 * 60, 3);
    expect(m).toContain("45 minutes");
    expect(m).toContain("needs 3 credits");
    expect(m).toContain("1 per started 15 minutes");
    expect(m).toContain("returned");
  });
});
