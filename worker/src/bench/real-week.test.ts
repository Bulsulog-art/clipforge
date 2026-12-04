import { describe, expect, it, vi } from "vitest";
import path from "node:path";

/**
 * The real-week bench (real-week.ts) spends money when run; its tests make
 * no network call. They pin the argument parsing, both caps, and that the
 * week.json status is the one the clinic's library would show (F44 of the
 * 2026-12-03 review: a flagged video was listed as "ready").
 */
// Some modules the bench imports open a database client when loaded; none is used here.
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({}) }));
const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(() => {
  throw new Error("no network in the bench tests");
});
const { parseArgs, claudeRoom, planTtsChars, ttsBudget, TtsCapError, weekEntry, REAL_WEEK_CLINIC } = await import("./real-week.js");
import type { VideoPackage } from "../dental/week.js";

describe("real-week arguments", () => {
  it("defaults: $1.50 Claude, 5,000 narration characters, five videos, the test week", () => {
    const a = parseArgs(["node", "real-week.ts", "--out", "/tmp/rw"]);
    expect(a).toMatchObject({ out: "/tmp/rw", maxUsd: 1.5, ttsChars: 5000, count: 5, weekOf: "2026-12-07", label: "run" });
    expect(a.ledger).toBe(path.resolve("/tmp/ledger.json"));
    expect(a.profileFile).toBeUndefined();
    expect(a.logo).toBeUndefined();
  });

  it("reads every flag", () => {
    const a = parseArgs(["node", "real-week.ts", "--out", "o", "--profile", "c.json", "--logo", "l.png", "--ledger", "L.json", "--max-usd", "0.8", "--tts-chars", "2500", "--count", "3", "--week-of", "2027-01-04", "--today", "2027-01-01T10:00:00Z", "--label", "after"]);
    expect(a).toMatchObject({ profileFile: "c.json", logo: "l.png", maxUsd: 0.8, ttsChars: 2500, count: 3, weekOf: "2027-01-04", label: "after" });
    expect(a.ledger).toBe(path.resolve("L.json"));
    expect(a.today.toISOString()).toBe("2027-01-01T10:00:00.000Z");
  });

  it("refuses a cap that is not a positive number, and a bad date", () => {
    for (const bad of [["--max-usd", "0"], ["--max-usd", "abc"], ["--tts-chars", "-1"], ["--count", "0"], ["--week-of", "next monday"], ["--today", "soon"]]) {
      expect(() => parseArgs(["node", "real-week.ts", ...bad]), bad.join(" ")).toThrow();
    }
  });

  it("the default clinic is the fictional US test practice", () => {
    expect(REAL_WEEK_CLINIC.profile).toMatchObject({ name: "Maple Grove Dental", country: "US", language: "en", address: "informal" });
  });
});

describe("real-week caps", () => {
  it("Claude: no run once the ledger is within five cents of the cap", () => {
    expect(claudeRoom(0.4, 1.5)).toBeCloseTo(1.1);
    expect(() => claudeRoom(1.46, 1.5)).toThrow(/not starting/);
    expect(() => claudeRoom(2, 1.5)).toThrow(/not starting/);
  });

  it("narration: checked before every video, from the script's own text", () => {
    const plan = (text: string) => ({ scenes: [{ kind: "hook", text: "h", seconds: 3 }], voiceover: { text, voice: "onyx" } }) as never;
    expect(planTtsChars(plan("Cold water hits a tooth."))).toBe(24);
    const tts = ttsBudget(50);
    tts.check(planTtsChars(plan("x".repeat(30))), "one");
    tts.add(30);
    expect(() => tts.check(planTtsChars(plan("y".repeat(21))), "two")).toThrow(TtsCapError);
    tts.check(20, "three"); // exactly at the cap is allowed
    expect(tts.used).toBe(30);
  });
});

describe("week.json lists the clinic's status (F44)", () => {
  const topic = { title: "Why a crown often follows a root canal", pillar: "procedure", question: "q?", hook: "h", service: "Crowns" };

  it("a ready package whose QA found an issue is listed as flagged, with the finding", () => {
    const pkg = {
      status: "ready",
      topic,
      plan: { title: "t", aspect: "9:16", theme: "sunrise", music: "none", scenes: [] },
      copy: { caption: "c", hashtags: [] },
      checks: {},
      videoPath: "/tmp/v.mp4",
      qa: { ok: false, issues: ["last 5.2 s silent"], stats: { hasAudio: true, meanVolumeDb: -18 } },
    } as unknown as VideoPackage;
    const entry = weekEntry(pkg, "v3.mp4");
    expect(entry.status).toBe("flagged");
    expect((entry.findings as unknown[]).length).toBeGreaterThan(0);
    expect(entry.file).toBe("v3.mp4");
  });

  it("a clean ready package is ready; a rejected one keeps its stage and reasons", () => {
    const ready = { status: "ready", topic, plan: { scenes: [] }, copy: { caption: "c", hashtags: [] }, checks: {}, videoPath: "/tmp/v.mp4", qa: { ok: true, issues: [], stats: { hasAudio: true, meanVolumeDb: -18 } } } as unknown as VideoPackage;
    expect(weekEntry(ready, "v1.mp4")).toMatchObject({ status: "ready", findings: [] });
    const rejected = { status: "rejected", topic, stage: "accuracy", reasons: ["hollow tooth"] } as unknown as VideoPackage;
    expect(weekEntry(rejected)).toMatchObject({ status: "rejected", stage: "accuracy", reasons: ["hollow tooth"] });
  });

  it("made no network call", () => {
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
