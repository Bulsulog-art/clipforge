/**
 * KM-171 (review of PR #341, 2026-12-07): one table of speaking rates, set
 * from measured ElevenLabs audio, read by the length gate, the narrator's
 * brief, the post-check and the rubric.
 *
 * The measurements: V1 eval 2026-12-06, 22 takes, production voice settings,
 * mastered. Words a minute while speaking: tr 128-140, en 153-160, de
 * 144-155. The table carries the midpoints.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EXAMPLES } from "./examples.js";
import { GOLDEN_LANGUAGES, loadGolden } from "./golden.js";
import { SPEECH_ESTIMATE_TOLERANCE, SPEECH_RATE_MEASURED, SPEECH_RATES, speechRate, speechSeconds, speechUnits } from "./locale.js";
import {
  comfortableRange,
  JA_CHARS,
  lengthExcess,
  lengthFix,
  lengthOffBand,
  lengthProblem,
  NARRATION_CHARS,
  NARRATION_SECONDS,
  NARRATION_SECONDS_HARD,
  narrationChars,
  narrationRange,
  narrationTarget,
  pacingProblems,
  pacingStats,
} from "./pacing.js";
import { BRUSHING, BRUSHING_NARRATION, BRUSHING_PLAN, fakeClaude, US_CLINIC, type Sent } from "./pipeline-fake.js";
import { hookBudget, spokenRate, spokenSeconds } from "./style.js";
import { CHECK_SEND_BACKS, fitNarration, narrationLengthProblems, narrationProblems, REVIEW_ROUNDS } from "./week.js";
import type { ScenePlan } from "../remotion/scene-plan.js";

const here = path.dirname(new URL(import.meta.url).pathname);
const published = JSON.parse(fs.readFileSync(path.join(here, "fixtures", "published-samples.json"), "utf8")) as { id: string; status: string; language: string; narration: string }[];
const sample = (id: string) => published.find((p) => p.id === id)!.narration;
const words = (n: number, w = "kelime") => `${Array.from({ length: n }, () => w).join(" ")}.`;
const LANGUAGES = ["tr", "en", "de", "es", "fr", "it", "pt", "pl", "ar", "ja"];

/** Measured words a minute while speaking: [language, slowest, fastest]. */
const MEASURED: [string, number, number][] = [
  ["tr", 128, 140],
  ["en", 153, 160],
  ["de", 144, 155],
];
/** The production narration takes, whole file: [language, words, seconds female, seconds male]. */
const TAKES: [string, number, number, number][] = [
  ["tr", 70, 30.3, 33.1],
  ["en", 60, 24.0, 22.9],
  ["de", 58, 23.1, 24.6],
];

describe("KM-171: one table of speaking rates", () => {
  it("the measured languages carry the midpoint of the measured range", () => {
    expect([...SPEECH_RATE_MEASURED].sort()).toEqual(["de", "en", "tr"]);
    for (const [l, slow, fast] of MEASURED) {
      expect(speechRate(l).perSecond, l).toBe(Math.round(((slow + fast) / 2 / 60) * 100) / 100);
      // The slowest and the fastest measured voice are inside the tolerance of the estimate.
      for (const wpm of [slow, fast]) expect(Math.abs(wpm / 60 / speechRate(l).perSecond - 1), `${l} ${wpm}`).toBeLessThan(SPEECH_ESTIMATE_TOLERANCE);
    }
    expect([speechRate("tr").perSecond, speechRate("en").perSecond, speechRate("de").perSecond]).toEqual([2.23, 2.61, 2.49]);
    // So is every production take, measured over the whole file.
    for (const [l, n, female, male] of TAKES)
      for (const seconds of [female, male]) expect(Math.abs(n / speechRate(l).perSecond - seconds) / seconds, `${l} ${seconds}`).toBeLessThan(SPEECH_ESTIMATE_TOLERANCE);
  });

  it("an unmeasured language keeps the value the gate had", () => {
    const kept: Record<string, number> = { es: 2.3, fr: 2.3, it: 2.3, pt: 2.3, pl: 2.0, ar: 2.0, ja: 5.5, zh: 4.2 };
    for (const [l, rate] of Object.entries(kept)) {
      expect(SPEECH_RATE_MEASURED.has(l), l).toBe(false);
      expect(speechRate(l).perSecond, l).toBe(rate);
    }
    // Every language of the table is either measured or listed here: a new one has to say which.
    expect(Object.keys(SPEECH_RATES).sort()).toEqual([...SPEECH_RATE_MEASURED, ...Object.keys(kept)].sort());
    expect(speechRate("nl")).toEqual({ unit: "words", perSecond: 2.3 });
    expect(speechRate(undefined).perSecond).toBe(2.3);
  });

  it("the gate, the post-check and the rubric read the same number", () => {
    const text = "Dişlerinizi günde iki kez, yumuşak bir fırçayla ve hafif hareketlerle fırçalayın.";
    for (const l of [...LANGUAGES, "zh", "nl", undefined]) {
      expect(spokenRate(l), String(l)).toBe(speechRate(l).perSecond);
      expect(spokenSeconds(text, l), String(l)).toBe(speechSeconds(text, l));
      expect(pacingStats(text, l).seconds, String(l)).toBe(speechSeconds(text, l));
      expect(hookBudget(l), String(l)).toBe(Math.round(speechRate(l).perSecond * 3.5));
    }
    // style.ts no longer has a table of its own.
    const style = fs.readFileSync(path.join(here, "style.ts"), "utf8");
    expect(style).not.toMatch(/SPOKEN_RATE\b/);
    expect(style).not.toMatch(/\b(tr|de|en|es|fr|ja): \d\.\d/);
    // Nor does pacing.ts: the only rate it knows is the one it imports.
    expect(fs.readFileSync(path.join(here, "pacing.ts"), "utf8")).not.toMatch(/perSecond: \d/);
  });

  it("the Japanese character band is the seconds band at the Japanese rate (it said 110 against a floor of 121)", () => {
    expect(JA_CHARS).toEqual([121, 220]);
    expect(narrationRange("ja")).toEqual({ min: JA_CHARS[0], max: JA_CHARS[1], unit: "characters", chars: 220 });
    const ja = (n: number) => "歯".repeat(n);
    // 115 characters: 20.9 s. Both findings or neither, never one without the other.
    expect(pacingProblems(ja(115), "ja").map((p) => p.code).filter((c) => c === "length" || c === "seconds")).toEqual(["length", "seconds"]);
    expect(pacingProblems(ja(121), "ja").map((p) => p.code).filter((c) => c === "length" || c === "seconds")).toEqual([]);
    expect(pacingProblems(ja(220), "ja").map((p) => p.code).filter((c) => c === "length" || c === "seconds")).toEqual([]);
    expect(lengthProblem(ja(221), "ja")?.code).toBe("over");
  });
});

describe("KM-171: the hard gate fires only outside what the estimate can tell", () => {
  it("the band the writer is asked for, and the seconds the gate rejects at", () => {
    expect(NARRATION_SECONDS).toEqual([22, 40]);
    expect(NARRATION_SECONDS_HARD).toEqual([19.8, 44]);
    expect(narrationRange("tr")).toMatchObject({ min: 50, max: 68 });
    expect(narrationRange("en")).toMatchObject({ min: 58, max: 85 });
    expect(narrationRange("de")).toMatchObject({ min: 55, max: 76 });
    expect(narrationRange("fr")).toMatchObject({ min: 51, max: 81 });
  });

  it("the published tr/beyazlatma-hassasiyet (46 words, 22.4 s as measured) is not rejected", () => {
    const n = sample("tr/beyazlatma-hassasiyet");
    expect(speechUnits(n, "tr")).toBe(46);
    expect(pacingStats(n, "tr").seconds).toBe(20.6);
    expect(lengthProblem(n, "tr")).toBeUndefined();
    expect(narrationLengthProblems({ ...BRUSHING_PLAN, voiceover: { text: n, voice: "nova" } } as unknown as ScenePlan, "tr")).toEqual([]);
    // Still said: it is a warning in the log, and the narrator is asked once for a fuller sentence.
    expect(pacingProblems(n, "tr").map((p) => p.code)).toContain("seconds");
    expect(lengthFix(n, "tr")).toMatch(/too short: 46 words, \d+ characters, about 20\.6 s spoken/);
  });

  it("no published sample and no reference of any language is rejected", () => {
    for (const p of published.filter((x) => x.status === "published")) expect(lengthProblem(p.narration, p.language), p.id).toBeUndefined();
    for (const l of GOLDEN_LANGUAGES) for (const t of loadGolden(l).topics) expect(lengthProblem(t.reference.narration, l), t.id).toBeUndefined();
    for (const e of EXAMPLES) expect(lengthProblem(e.narration, e.language), e.id).toBeUndefined();
  });

  it("the references are inside the band itself: the standard is not a warning", () => {
    const off = (n: string, l: string) => pacingProblems(n, l).map((p) => p.code).filter((c) => c === "length" || c === "seconds");
    for (const l of GOLDEN_LANGUAGES) for (const t of loadGolden(l).topics) expect(off(t.reference.narration, l), t.id).toEqual([]);
    for (const e of EXAMPLES) expect(off(e.narration, e.language), e.id).toEqual([]);
    for (const l of GOLDEN_LANGUAGES) for (const t of loadGolden(l).topics) expect(lengthFix(t.reference.narration, l), t.id).toBeUndefined();
  });

  it("what is clearly outside is still rejected, in words at the measured rate", () => {
    // Turkish: 19.8 s at 2.23 words a second is 44.2 words.
    expect(lengthProblem(words(44), "tr")).toMatchObject({ code: "under", units: 44 });
    expect(lengthProblem(words(45), "tr")).toBeUndefined();
    // English: 51.7 words. German: 49.3.
    expect(lengthProblem(words(51, "word"), "en")?.code).toBe("under");
    expect(lengthProblem(words(52, "word"), "en")).toBeUndefined();
    expect(lengthProblem(words(49, "Wort"), "de")?.code).toBe("under");
    expect(lengthProblem(words(50, "Wort"), "de")).toBeUndefined();
    // The character ceiling has no tolerance: it is counted, not estimated.
    const at = (chars: number) => `${"a".repeat(6)} `.repeat(70).trim().slice(0, chars - 1) + ".";
    expect(pacingStats(at(480), "tr").chars).toBe(480);
    expect(lengthProblem(at(480), "tr")).toBeUndefined();
    expect(lengthProblem(`${at(480)}a`, "tr")).toMatchObject({ code: "over", chars: 481 });
    expect(sample("discarded/tr-cleaning-pass3").split(/\s+/).length).toBe(42);
    expect(lengthProblem(sample("discarded/tr-cleaning-pass3"), "tr")?.code).toBe("under");
  });

  it("between the band and the hard floor: one repair is asked, nothing is rejected, and the repair is kept only when closer", async () => {
    const short = words(46);
    expect(lengthOffBand(short, "tr")).toMatchObject({ code: "under", units: 46 });
    expect(lengthProblem(short, "tr")).toBeUndefined();
    expect(lengthExcess(short, "tr")).toBe(4);
    const asked: string[] = [];
    expect(await fitNarration(short, async (fix) => (asked.push(fix), words(56)), "tr")).toBe(words(56));
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/too short: 46 words.*it needs 50 to 68 words and at most 480 characters\. Rewrite it to 55-61 words/);
    // A repair that comes back shorter is dropped; the narration still ships.
    expect(await fitNarration(short, async () => words(45), "tr")).toBe(short);
    expect(await fitNarration(short, async () => Promise.reject(new Error("api down")), "tr")).toBe(short);
  });

  it("the full-narration check and the gate share one floor in every language", () => {
    const plan = (text: string) => ({ ...BRUSHING_PLAN, scenes: Array.from({ length: 7 }, () => ({ kind: "statement", text: "x", seconds: 10 })), voiceover: { text, voice: "nova" } }) as unknown as ScenePlan;
    for (const l of LANGUAGES.filter((x) => x !== "ja")) {
      for (let n = narrationRange(l).min - 12; n <= narrationRange(l).max; n++) {
        const gate = lengthProblem(words(n, "ab"), l);
        // Whatever the gate lets through, the full-narration check lets through too.
        if (!gate) expect(narrationProblems(plan(words(n, "ab")), l), `${l} ${n}`).toEqual([]);
      }
    }
  });
});

describe("KM-171: the length a writer is asked for leaves room under the ceiling", () => {
  it("a Turkish plan of 29 s or more no longer asks for 65 words under a ceiling of 68", () => {
    expect(comfortableRange("tr")).toEqual([55, 61]);
    for (const seconds of [29, 33, 35.5, 45, 60]) expect(narrationTarget(seconds, "tr"), String(seconds)).toBe(61);
    // 61 words is about 427 characters: a tenth under 480, where 65 words was 455.
    expect(narrationTarget(24, "tr")).toBe(55);
    expect(narrationTarget(26, "tr")).toBe(58);
  });

  it.each(LANGUAGES)("%s: a target answered a tenth long or short is still inside the range", (l) => {
    const r = narrationRange(l);
    const [lo, hi] = comfortableRange(l);
    expect(lo).toBeLessThanOrEqual(hi);
    expect(Math.floor((lo * 9) / 10)).toBeGreaterThanOrEqual(r.min - 1);
    expect(Math.ceil((hi * 11) / 10)).toBeLessThanOrEqual(r.max);
    for (const seconds of [8, 22, 28, 35, 60]) {
      const t = narrationTarget(seconds, l);
      expect(t, `${l} ${seconds}`).toBeGreaterThanOrEqual(lo);
      expect(t, `${l} ${seconds}`).toBeLessThanOrEqual(hi);
    }
  });

  it("the repair instruction names the same room", () => {
    const long = words(75);
    expect(lengthFix(long, "tr")).toMatch(/too long: 75 words.*Rewrite it to 55-61 words/);
    expect(lengthFix(words(100, "word"), "en")).toMatch(/the limit is 58 to 85 words and at most 480 characters\. Rewrite it to 64-77 words/);
  });
});

describe("KM-171: Arabic vowel marks are not length", () => {
  const bare = "نظفوا أسنانكم بلطف بحركات دائرية صغيرة ودعوا الشعيرات تقوم بالعمل.";
  const vocalised = "نَظِّفُوا أَسْنَانَكُمْ بِلُطْفٍ بِحَرَكَاتٍ دَائِرِيَّةٍ صَغِيرَةٍ وَدَعُوا الشُّعَيْرَاتِ تَقُومُ بِالْعَمَلِ.";

  it("a vocalised narration counts the same characters as the bare one", () => {
    expect([...vocalised].length).toBeGreaterThan([...bare].length + 30);
    expect(narrationChars(vocalised, "ar")).toBe(narrationChars(bare, "ar"));
    expect(narrationChars(bare, "ar")).toBe([...bare].length);
    expect(pacingStats(vocalised, "ar").chars).toBe(pacingStats(bare, "ar").chars);
  });

  it("the same narration is not over the ceiling because it is vocalised", () => {
    const n = (s: string) => `${s} `.repeat(6).trim();
    expect(narrationChars(n(bare), "ar")).toBeLessThanOrEqual(NARRATION_CHARS[1]);
    expect([...n(vocalised)].length).toBeGreaterThan(NARRATION_CHARS[1]);
    expect(lengthProblem(n(bare), "ar")).toBeUndefined();
    expect(lengthProblem(n(vocalised), "ar")).toBeUndefined();
    // Too many words is still too long, with or without the marks.
    expect(lengthProblem(`${bare} `.repeat(9).trim(), "ar")?.code).toBe("over");
    expect(lengthProblem(`${vocalised} `.repeat(9).trim(), "ar")?.code).toBe("over");
  });

  it("other languages count every letter once, composed or not", () => {
    const tr = "Dişlerinizi yumuşak bir fırçayla, hafifçe fırçalayın.";
    expect(narrationChars(tr.normalize("NFD"), "tr")).toBe([...tr.normalize("NFC")].length);
    expect(narrationChars(`  ${tr}  `, "tr")).toBe([...tr].length);
    // A mark that is a letter's own in another language stays counted there.
    expect(narrationChars("é", "fr")).toBe(1);
    expect(narrationChars("पानी", "hi")).toBe(4);
  });
});

describe("KM-172: a draft the deterministic check sends back does not use up a reviewer round", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  const LONG = `${BRUSHING_NARRATION} ${"And remember that small circles with soft bristles are what cleans the tooth surface near the gum. ".repeat(3)}`.trim();
  const REVISE = { verdict: "revise", issues: [{ quote: "Pressing hard with your toothbrush feels thorough", problem: "reads as a promise", fix: "Pressing hard with your toothbrush can feel thorough" }] };
  const PASS = { verdict: "pass", issues: [] };

  async function run(script: Parameters<typeof fakeClaude>[1]) {
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.resetModules();
    const week = await import("./week.js");
    const adapter = await import("../lib/claude-chat.js");
    const fake = fakeClaude(adapter.requestText, script);
    const logs: { msg: string; extra?: Record<string, unknown> }[] = [];
    const pkg = await week.produceVideo({ client: adapter.claudeChatClient(fake.api), log: (msg, extra) => logs.push({ msg, extra }) }, US_CLINIC, BRUSHING, new Set(), { openers: [], closings: [] });
    const of = (agent: string) => fake.sent.filter((s: Sent) => s.agent === agent);
    return { pkg, logs, of };
  }

  it("the bounds", () => {
    expect([REVIEW_ROUNDS, CHECK_SEND_BACKS]).toEqual([3, 3]);
  });

  it("success: one draft sent back for its length, then two reviewer revisions, and the third round still happens", async () => {
    // What lost tr-scaling in the paid comparison: the check took the first of three attempts, the reviewer the other two.
    const { pkg, logs, of } = await run({ narrator: (_u, n) => ({ text: n < 2 ? LONG : BRUSHING_NARRATION }), compliance: [REVISE, REVISE, PASS] });
    expect(pkg.status).toBe("ready");
    expect(logs.filter((l) => l.msg === "script structure")).toHaveLength(1);
    expect(of("planner")).toHaveLength(4);
    // Three reviewer rounds on the script (the caption has its own review afterwards).
    expect(logs.filter((l) => l.msg === "script compliance").map((l) => l.extra?.verdict)).toEqual(["revise", "revise", "pass"]);
    expect(logs.filter((l) => l.msg === "script accuracy")).toHaveLength(1);
    expect(logs.find((l) => l.msg === "script calls")?.extra).toMatchObject({ drafts: 4, lengthRepairs: 1 });
  });

  it("failure: three reviewer rounds are still the limit, with or without a draft sent back first", async () => {
    const sentBackFirst = await run({ narrator: (_u, n) => ({ text: n < 2 ? LONG : BRUSHING_NARRATION }), compliance: [REVISE] });
    expect(sentBackFirst.pkg.status).toBe("rejected");
    expect(sentBackFirst.of("compliance")).toHaveLength(3);
    expect(sentBackFirst.of("planner")).toHaveLength(4);
    const straight = await run({ compliance: [REVISE] });
    expect(straight.pkg.status).toBe("rejected");
    expect(straight.of("compliance")).toHaveLength(3);
    expect(straight.of("planner")).toHaveLength(3);
    for (const r of [sentBackFirst, straight]) expect(r.of("accuracy")).toHaveLength(0);
  });

  it("failure: a third draft sent back by the check loses the topic, and no reviewer is paid", async () => {
    const { pkg, of, logs } = await run({ narrator: [{ text: LONG }] });
    expect(pkg.status).toBe("rejected");
    if (pkg.status !== "rejected") return;
    expect(pkg.reasons.join("\n")).toMatch(/the narration is too long/);
    expect(of("planner")).toHaveLength(3);
    expect(of("compliance")).toHaveLength(0);
    expect(logs.filter((l) => l.msg === "script structure")).toHaveLength(3);
  });

  it("never more than five drafts and three reviewer rounds a video", async () => {
    // Sent back, reviewed, sent back, reviewed, reviewed: the narrator alternates.
    const order = [LONG, LONG, BRUSHING_NARRATION, LONG, LONG, BRUSHING_NARRATION, BRUSHING_NARRATION];
    const { pkg, of } = await run({ narrator: (_u, n) => ({ text: order[Math.min(n, order.length - 1)] }), compliance: [REVISE] });
    expect(pkg.status).toBe("rejected");
    expect(of("planner")).toHaveLength(5);
    expect(of("compliance")).toHaveLength(3);
  });
});
