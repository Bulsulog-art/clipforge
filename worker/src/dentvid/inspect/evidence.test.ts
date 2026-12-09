import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cfgOf, NARRATION, plan } from "./fixtures.js";
import { deterministicFindings, frameTimes, gatherEvidence, localTranscript, parseLuma, sceneAt, screenText } from "./evidence.js";
import { isBlocking } from "./schema.js";

const run = promisify(execFile);
let dir: string;
let video: string;
let dark: string;

/** A 16 s portrait file: a light picture, a tone from 0.3 s to 15.2 s (so it has a lead-in and a tail). Made by ffmpeg, free. */
async function makeVideo(out: string, color: string) {
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `color=c=${color}:s=270x480:r=10:d=16`, "-f", "lavfi", "-i", "sine=frequency=220:duration=14.9", "-af", "adelay=300:all=1,apad=whole_dur=16,volume=0.5", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-t", "16", out]);
}

beforeAll(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "evidence-test-"));
  video = path.join(dir, "light.mp4");
  dark = path.join(dir, "dark.mp4");
  await makeVideo(video, "0xF4EFE6");
  await makeVideo(dark, "black");
}, 60_000);
afterAll(() => fs.rm(dir, { recursive: true, force: true }));

const heard = { language: "en", text: NARRATION, words: [] };

describe("frames", () => {
  it("one per card once its text has settled, one every 1.5 s, and the last frame; never more than the cap", () => {
    const t = frameTimes(plan(), 16, 1.5, 24);
    expect(t.filter((x) => x.why === "scene")).toHaveLength(4);
    expect(t.at(-1)?.why).toBe("end");
    expect(t.length).toBeLessThanOrEqual(24);
    expect(t.every((x, i) => i === 0 || x.atSec > t[i - 1].atSec)).toBe(true);
    const capped = frameTimes(plan(), 16, 1.5, 6);
    expect(capped).toHaveLength(6);
    expect(capped.filter((x) => x.why === "scene")).toHaveLength(4);
  });

  it("knows which scene a moment belongs to", () => {
    expect([0, 2.9, 3.1, 7.5, 15.9].map((t) => sceneAt(plan(), t))).toEqual([0, 0, 1, 2, 3]);
  });

  it("reads the on-screen text off the plan", () => {
    expect(screenText(plan()).screen.join(" ")).toContain("Brush gently twice a day");
  });
});

describe("gathering the evidence from a real file (ffmpeg only, no network)", () => {
  it("extracts the frames, measures the sound and compares the transcript; a good file has no blocking finding", async () => {
    const e = await gatherEvidence({ plan: plan(), videoPath: video, voiceSeconds: 15, pauses: [] }, { language: "en", clinicName: "Northside Dental" }, cfgOf(), path.join(dir, "w1"), { transcribe: async () => heard });
    expect(e.durationSec).toBeCloseTo(16, 0);
    expect(e.frames.length).toBeGreaterThanOrEqual(10);
    for (const f of e.frames) expect((await fs.stat(f.file)).size).toBeGreaterThan(100);
    expect(e.facts.transcript).toBe("local");
    // The test tone is not mastered speech: only the loudness finding may remain.
    expect(e.checks.filter(isBlocking).filter((f) => !/Loudness|True peak/.test(f.problem))).toEqual([]);
  }, 60_000);

  it("no local transcription service: the narration cannot be compared, which holds the video (never a paid fallback)", async () => {
    expect(await localTranscript(video, "en", {})).toBeNull();
    const e = await gatherEvidence({ plan: plan(), videoPath: video }, { language: "en" }, cfgOf(), path.join(dir, "w2"), { env: {} });
    expect(e.heard).toBeNull();
    expect(e.checks.some((f) => f.severity === "blocker" && /could not be compared/.test(f.problem) && f.fix.action === "none")).toBe(true);
    const optional = await gatherEvidence({ plan: plan(), videoPath: video }, { language: "en" }, cfgOf({ DENTVID_INSPECT_TRANSCRIPT: "optional" }), path.join(dir, "w3"), { env: {} });
    expect(optional.checks.some((f) => isBlocking(f) && /could not be compared/.test(f.problem))).toBe(false);
  }, 60_000);

  it("a transcript that says something else is a blocking audio finding", async () => {
    const e = await gatherEvidence({ plan: plan(), videoPath: video }, { language: "en" }, cfgOf(), path.join(dir, "w4"), { transcribe: async () => ({ language: "en", text: "Whitening always works and it never hurts, guaranteed, come today.", words: [] }) });
    expect(e.checks.some((f) => f.category === "audio" && f.severity === "blocker" && f.fix.action === "revoice")).toBe(true);
  }, 60_000);

  it("a dark picture is found", async () => {
    const e = await gatherEvidence({ plan: plan(), videoPath: dark }, { language: "en" }, cfgOf(), path.join(dir, "w5"), { transcribe: async () => heard });
    expect(e.checks.some((f) => isBlocking(f) && /dark|black/i.test(f.problem))).toBe(true);
  }, 60_000);
});

describe("deterministic checks", () => {
  it("a card cut in the middle of a sentence asks for a re-time", () => {
    const f = deterministicFindings({ plan: plan(), ctx: { language: "en" }, qa: undefined, luma: [{ atSec: 1, luma: 200 }], pauses: [{ start: 5, end: 5.3 }, { start: 15, end: 16 }], audio: { durationSec: 16, loudness: { I: -14, TP: -1.5 }, heard }, transcriptRequired: true });
    expect(f.some((x) => x.fix.action === "retime")).toBe(true);
  });

  it("parses the luma log", () => {
    expect(parseLuma("frame:0 pts:0 pts_time:0\nlavfi.signalstats.YAVG=12.5\nframe:1 pts:15 pts_time:1.5\nlavfi.signalstats.YAVG=180.25\n")).toEqual([
      { atSec: 0, luma: 12.5 },
      { atSec: 1.5, luma: 180.25 },
    ]);
  });
});
