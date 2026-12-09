import { describe, expect, it } from "vitest";
import { audioFindings, compareNarration, diffWords, words, type AudioMeasurements, type Heard } from "./audio.js";
import { isBlocking } from "./schema.js";

const SCRIPT =
  "Bleeding gums are not normal. They are often the first sign of gum disease. Brush gently twice a day and clean between your teeth. If the bleeding lasts more than a week, book a visit at Northside Dental for a periodontal check.";
const W = SCRIPT.replace(/[.,]/g, "").split(/\s+/);

const heardOf = (list: string[], language = "en"): Heard => ({ language, text: list.join(" "), words: list.map((word, i) => ({ word, start: 0.4 + i * 0.4, end: 0.7 + i * 0.4 })) });

/** A sound file that is fine: 0.3 s lead-in, one short breath pause, 0.8 s tail, on target loudness, normal rate. */
const good = (over: Partial<AudioMeasurements> = {}): AudioMeasurements => ({
  durationSec: 17.5,
  loudness: { I: -14.2, TP: -1.4 },
  silences: [
    { start: 0, end: 0.3 },
    { start: 8, end: 8.5 },
    { start: 16.7, end: 17.5 },
  ],
  heard: heardOf(W),
  ...over,
});
const ctx = { script: SCRIPT, language: "en", keyTerms: ["Northside Dental", "periodontal"], transcriptRequired: true };
const run = (over: Partial<AudioMeasurements> = {}, c: Partial<typeof ctx> = {}) => audioFindings(good(over), { ...ctx, ...c });
const blocking = (over: Partial<AudioMeasurements> = {}, c: Partial<typeof ctx> = {}) => run(over, c).filter(isBlocking);

describe("the narration checks", () => {
  it("a narration that says the script, on target, has no finding", () => {
    expect(run()).toEqual([]);
  });

  it("a video without narration text is not judged by them", () => {
    expect(audioFindings(good({ heard: null, loudness: undefined }), { ...ctx, script: "  " })).toEqual([]);
  });

  it("missing words: a sentence that was not spoken", () => {
    const f = blocking({ heard: heardOf(W.filter((_, i) => i < 14 || i > 22)) });
    expect(f[0]).toMatchObject({ category: "audio", severity: "blocker", fix: { action: "revoice" } });
    expect(f[0].problem).toMatch(/missing: "brush"/);
  });

  it("extra words: the voice said something the script does not", () => {
    const f = blocking({ heard: heardOf([...W.slice(0, 10), "thanks", "for", "watching", "everyone", ...W.slice(10)]) });
    expect(f[0].problem).toMatch(/extra: "thanks", "for", "watching", "everyone"/);
    expect(f[0].fix.action).toBe("revoice");
  });

  it("garbled words: several words heard as something else", () => {
    const g = [...W];
    g[1] = "guns";
    g[12] = "dizzy";
    g[20] = "seeds";
    g[26] = "reading";
    const f = blocking({ heard: heardOf(g) });
    expect(f[0].problem).toMatch(/garbled: "gums" heard as "guns"/);
    expect(f[0].atSec).toBeCloseTo(0.8, 1);
  });

  it("one word the transcriber got wrong is a note, not a hold", () => {
    const g = [...W];
    g[15] = "gentle";
    const f = run({ heard: heardOf(g) });
    expect(f.filter(isBlocking)).toEqual([]);
  });

  it("wrong language or an accent switch", () => {
    const f = blocking({ heard: heardOf(W, "de") });
    expect(f.some((x) => /wrong language or an accent switch/.test(x.problem) && x.fix.action === "revoice")).toBe(true);
  });

  it("the clinic's name mispronounced", () => {
    const g = W.map((w) => (w === "Northside" ? "Norse" : w));
    const f = blocking({ heard: heardOf(g) });
    expect(f.some((x) => /Not heard as written: "northside"/.test(x.problem))).toBe(true);
  });

  it("a treatment term mispronounced", () => {
    const g = W.map((w) => (w === "periodontal" ? "paradental" : w));
    const f = blocking({ heard: heardOf(g) });
    expect(f.some((x) => /"periodontal"/.test(x.problem) && x.fix.action === "revoice")).toBe(true);
  });

  it("clipped start: the first word is not in the transcript", () => {
    const f = blocking({ heard: heardOf(W.slice(1)) });
    expect(f.some((x) => /clipped start/.test(x.problem))).toBe(true);
  });

  it("clipped end: the last word is not in the transcript", () => {
    const f = blocking({ heard: heardOf(W.slice(0, -1)) });
    expect(f.some((x) => /clipped end/.test(x.problem))).toBe(true);
  });

  it("clipped start and end: sound from the first sample to the last", () => {
    const f = blocking({ silences: [{ start: 8, end: 8.5 }] });
    expect(f.map((x) => x.problem).join(" | ")).toMatch(/first word is clipped.*last word is clipped/);
  });

  it("a long silence inside the narration", () => {
    const f = blocking({ silences: [{ start: 0, end: 0.3 }, { start: 8, end: 10.4 }, { start: 16.7, end: 17.5 }] });
    expect(f.some((x) => /2\.4 s of silence inside the narration/.test(x.problem) && x.atSec === 8)).toBe(true);
  });

  it("a long silence before the narration, and after it", () => {
    expect(blocking({ silences: [{ start: 0, end: 2.2 }, { start: 16.7, end: 17.5 }] }).some((x) => /2\.2 s of silence before/.test(x.problem))).toBe(true);
    const tail = blocking({ durationSec: 24, silences: [{ start: 0, end: 0.3 }, { start: 17, end: 24 }] });
    expect(tail.some((x) => /7\.0 s of silence after/.test(x.problem) && x.fix.action === "retime")).toBe(true);
  });

  it("a click: a sliver of sound inside a pause", () => {
    const f = blocking({ silences: [{ start: 0, end: 0.3 }, { start: 8, end: 8.2 }, { start: 8.22, end: 8.5 }, { start: 16.7, end: 17.5 }] });
    expect(f.some((x) => /1 click in the narration/.test(x.problem))).toBe(true);
  });

  it("distortion: the true peak clips", () => {
    const f = blocking({ loudness: { I: -14, TP: 0.3 } });
    expect(f.some((x) => /True peak 0\.3 dBTP/.test(x.problem) && x.fix.action === "revoice")).toBe(true);
  });

  it.each([-15.4, -12.6])("loudness outside -14 LUFS ±1 (%s)", (I) => {
    const f = blocking({ loudness: { I, TP: -1.5 } });
    expect(f.some((x) => /outside -14 ±1/.test(x.problem) && x.fix.action === "rerender")).toBe(true);
  });

  it.each([-14.9, -13.1])("loudness inside the band passes (%s)", (I) => {
    expect(run({ loudness: { I, TP: -1.5 } })).toEqual([]);
  });

  it("loudness that could not be measured is a finding too", () => {
    expect(blocking({ loudness: undefined }).some((x) => /could not be measured/.test(x.problem))).toBe(true);
  });

  it("speech rate: rushed and dragging", () => {
    const fast = blocking({ durationSec: 8, silences: [{ start: 0, end: 0.3 }, { start: 7.5, end: 8 }] });
    expect(fast.some((x) => /Speech rate .* rushed/.test(x.problem))).toBe(true);
    const slow = blocking({ durationSec: 40, silences: [{ start: 0, end: 0.3 }, { start: 39.2, end: 40 }] });
    expect(slow.some((x) => /Speech rate .* dragging/.test(x.problem))).toBe(true);
  });

  it("no transcript: held when it is required, a note when it is not", () => {
    const f = run({ heard: null, heardError: "service down" });
    expect(f[0]).toMatchObject({ severity: "blocker", fix: { action: "none" } });
    expect(f[0].problem).toMatch(/service down/);
    expect(run({ heard: null }, { transcriptRequired: false }).filter(isBlocking)).toEqual([]);
  });
});

describe("word comparison", () => {
  it("is tolerant of case, punctuation and accents the transcriber drops, and strict about other words", () => {
    expect(diffWords(words("Diş eti kanaması normal değildir.", "tr"), words("diş eti kanaması normal değildir", "tr").map((word) => ({ word }))).rate).toBe(0);
    expect(diffWords(["implant"], [{ word: "important" }]).garbled).toHaveLength(1);
  });

  it("numbers are compared as the voice reads them and as written", () => {
    const heard = (t: string): Heard => ({ language: "en", text: t, words: [] });
    expect(compareNarration("Brush 2 times a day.", heard("Brush two times a day"), "en").rate).toBe(0);
    expect(compareNarration("Brush 2 times a day.", heard("brush 2 times a day"), "en").rate).toBe(0);
  });
});
