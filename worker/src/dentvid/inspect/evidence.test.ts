import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { cfgOf, NARRATION, plan } from "./fixtures.js";
import { deterministicFindings, finalTranscript, frameTimes, gatherEvidence, parseLuma, sceneAt, screenText } from "./evidence.js";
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

describe("gathering the evidence from a real file (ffmpeg; the transcription is a double, no network)", () => {
  it("extracts the frames, measures the sound and compares the transcript; a good file has no blocking finding", async () => {
    const e = await gatherEvidence({ plan: plan(), videoPath: video, voiceSeconds: 15, pauses: [] }, { language: "en", clinicName: "Northside Dental" }, cfgOf(), path.join(dir, "w1"), { transcribe: async () => heard });
    expect(e.durationSec).toBeCloseTo(16, 0);
    expect(e.frames.length).toBeGreaterThanOrEqual(10);
    for (const f of e.frames) expect((await fs.stat(f.file)).size).toBeGreaterThan(100);
    expect(e.facts.transcript).toBe("test");
    // The test tone is not mastered speech: only the loudness finding may remain.
    expect(e.checks.filter(isBlocking).filter((f) => !/Loudness|True peak/.test(f.problem))).toEqual([]);
  }, 60_000);

  const scribeReply = (text: string) => ({ language_code: "eng", text, words: text.split(/\s+/).map((w, i) => ({ text: w, start: 0.4 + i * 0.35, end: 0.7 + i * 0.35, type: "word" })) });
  const scribe = (reply: unknown, status = 200) => {
    const calls: { url: string; key?: string }[] = [];
    const impl = (async (url: string, init?: { headers?: Record<string, string> }) => {
      calls.push({ url: String(url), key: init?.headers?.["xi-api-key"] });
      return new Response(typeof reply === "string" ? reply : JSON.stringify(reply), { status });
    }) as unknown as typeof fetch;
    return { impl, calls };
  };

  it("ElevenLabs Speech-to-Text is the engine when no local service is configured, and its cost is counted", async () => {
    const s = scribe(scribeReply(NARRATION));
    const e = await gatherEvidence({ plan: plan(), videoPath: video }, { language: "en" }, cfgOf(), path.join(dir, "s1"), { env: { ELEVENLABS_API_KEY: "test-key" }, fetchImpl: s.impl });
    expect(s.calls).toHaveLength(1);
    expect(s.calls[0]).toEqual({ url: "https://api.elevenlabs.io/v1/speech-to-text", key: "test-key" });
    expect(e.facts.transcript).toBe("scribe");
    expect(e.heard?.words.length).toBeGreaterThan(30);
    // 16 seconds at $0.40 an hour.
    expect(e.transcriptUsd).toBeCloseTo((16 / 3600) * 0.4, 3);
    expect(e.transcriptUsd).toBeGreaterThan(0);
    expect(e.checks.filter((f) => isBlocking(f) && /transcript|script/.test(f.problem))).toEqual([]);
    const pricier = await gatherEvidence({ plan: plan(), videoPath: video }, { language: "en" }, cfgOf({ DENTVID_SCRIBE_USD_PER_HOUR: "3.6" }), path.join(dir, "s1b"), { env: { ELEVENLABS_API_KEY: "test-key" }, fetchImpl: s.impl });
    expect(pricier.transcriptUsd).toBeCloseTo(0.016, 3);
  }, 60_000);

  it("the local whisper service is used only where WHISPER_LOCAL_URL is set, and costs nothing", async () => {
    const s = scribe(scribeReply(NARRATION));
    const local: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => (local.push(String(url)), new Response(JSON.stringify({ language: "en", text: NARRATION, words: [] }), { status: 200 })));
    try {
      const e = await gatherEvidence({ plan: plan(), videoPath: video }, { language: "en" }, cfgOf(), path.join(dir, "s2"), { env: { WHISPER_LOCAL_URL: "http://whisper:8080", ELEVENLABS_API_KEY: "test-key" }, fetchImpl: s.impl });
      expect(local).toEqual(["http://whisper:8080/v1/audio/transcriptions"]);
      expect(s.calls).toHaveLength(0);
      expect(e.facts.transcript).toBe("local");
      expect(e.transcriptUsd).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 60_000);

  it("a local service that fails hands over to ElevenLabs Speech-to-Text", async () => {
    const s = scribe(scribeReply(NARRATION));
    vi.stubGlobal("fetch", async () => new Response("model still loading", { status: 503 }));
    try {
      const t = await finalTranscript(video, "en", { WHISPER_LOCAL_URL: "http://whisper:8080", ELEVENLABS_API_KEY: "test-key" }, s.impl);
      expect(t).toMatchObject({ engine: "scribe", paid: true });
      expect(s.calls).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each([
    ["Scribe answers 500", { ELEVENLABS_API_KEY: "test-key" }, "upstream error", 500, /speech-to-text failed \(500\)/],
    ["Scribe refuses the key (quota, 401)", { ELEVENLABS_API_KEY: "test-key" }, '{"detail":"quota_exceeded"}', 401, /speech-to-text failed \(401\)/],
    ["there is no ElevenLabs key", {}, scribeReply(NARRATION), 200, /ELEVENLABS_API_KEY is not set/],
    ["the transcript comes back empty", { ELEVENLABS_API_KEY: "test-key" }, { language_code: "eng", text: "", words: [] }, 200, /came back empty/],
  ])("fail closed when %s: no transcript, which holds the video", async (_n, env, reply, status, why) => {
    const s = scribe(reply, status as number);
    const e = await gatherEvidence({ plan: plan(), videoPath: video }, { language: "en" }, cfgOf(), path.join(dir, `s3-${status}-${Object.keys(env).length}-${String(why).length}`), { env, fetchImpl: s.impl });
    expect(e.heard).toBeNull();
    expect(e.facts.transcript).toBe("none");
    const f = e.checks.find((x) => /could not be compared/.test(x.problem));
    expect(f).toMatchObject({ severity: "blocker", fix: { action: "none" } });
    expect(f?.problem).toMatch(why as RegExp);
  }, 60_000);

  it("DENTVID_INSPECT_TRANSCRIPT=optional turns a missing transcript into a note", async () => {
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
