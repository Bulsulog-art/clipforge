/**
 * KM-193 (a dark, near-empty stretch) and KM-194 (cards drifting off the
 * narration), docs/KNOWN_MISTAKES.md. Pinned with what was measured on the
 * English samples on 2026-12-09: the published files (the mistakes) and the
 * local re-renders from the same narration (the fix). Fixtures in
 * fixtures/en-samples-2026-12-09: the re-renders' plans, the narrations' word
 * timings (local Whisper, small.en, no API) and both files' luma at 5 fps.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import {
  DARK,
  darkStretches,
  driftProblems,
  measureFrameLuma,
  measureFrames,
  sceneDrift,
  sceneStarts,
  sceneText,
  type TimedWord,
} from "./sample-checks.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.join(here, "fixtures/en-samples-2026-12-09");
const read = <T>(f: string) => JSON.parse(fs.readFileSync(path.join(FIX, f), "utf8")) as T;
const LUMA = read<Record<string, { published: number[]; rerender: number[] }>>("luma-5fps.json");
const WORDS = read<Record<string, TimedWord[]>>("narration-words.json");
const SLUGS = ["caring-for-clear-aligners", "whitening-myths-debunked", "proper-brushing-technique"] as const;
/** The plan each published EN file was rendered from: the live preview plan of the same render (docs/PREVIEW_RERENDER.md, eighth pass). */
const PUBLISHED_PLAN: Record<(typeof SLUGS)[number], string> = {
  "caring-for-clear-aligners": "aligners-keeping-clear-aligners-fresh",
  "whitening-myths-debunked": "whitening-does-whitening-thin-your-enamel",
  "proper-brushing-technique": "cleaning-brushing-the-spots-most-people-miss",
};
const previewPlan = (slug: (typeof SLUGS)[number]) =>
  JSON.parse(fs.readFileSync(path.join(here, "../../../web/public/dentvideo/preview/en", `${PUBLISHED_PLAN[slug]}.json`), "utf8")) as {
    scenes: (Record<string, unknown> & { seconds: number })[];
  };
const drift = (plan: { scenes: (Record<string, unknown> & { seconds: number })[] }, words: TimedWord[]) => {
  const starts = sceneStarts(plan.scenes);
  return sceneDrift(
    plan.scenes.map((s, i) => ({ index: i, start: starts[i], text: sceneText(s) })),
    words,
  );
};

describe("KM-193: a dark, near-empty stretch longer than a second", () => {
  it("finds the dimmed caption-only scene in each published EN sample, where the review saw it", () => {
    expect(darkStretches(LUMA["caring-for-clear-aligners"].published)).toEqual([{ from: 5.2, to: 8.8, seconds: 3.6, meanRatio: 0.7 }]);
    expect(darkStretches(LUMA["whitening-myths-debunked"].published).map((d) => [d.from, d.to])).toEqual([[8, 9.8]]);
    expect(darkStretches(LUMA["proper-brushing-technique"].published).map((d) => [d.from, d.to])).toEqual([[6.8, 9.6]]);
  });

  it.each(SLUGS)("the re-render of %s has none (crossfades and photo changes dip for under a second)", (slug) => {
    expect(darkStretches(LUMA[slug].rerender)).toEqual([]);
  });

  it("is relative to the video: a darker photo throughout is a look, not a finding", () => {
    expect(darkStretches(new Array(100).fill(60))).toEqual([]);
    expect(darkStretches(LUMA["caring-for-clear-aligners"].published.map((x) => x * 0.6))).toHaveLength(1);
  });

  it("near black is always a finding, and exactly one second is not", () => {
    const flat = new Array(50).fill(110);
    expect(darkStretches([...flat, ...new Array(6).fill(10), ...flat])).toEqual([{ from: 10, to: 11.2, seconds: 1.2, meanRatio: 0.09 }]);
    expect(darkStretches([...flat, ...new Array(5).fill(10), ...flat])).toEqual([]);
  });

  it("a darker photo behind a white text card is not the dimmed scene (v3 brushing sample, 2026-12-10)", () => {
    // 20-23 s of en/proper-brushing-technique v3: luma 154 against a median of 182 (ratio 0.85),
    // but a white card covers 12-19% of the frame. The dimmed caption-only scene has at most 0.8%.
    const luma = [...new Array(50).fill(182), ...new Array(15).fill(154), ...new Array(50).fill(182)];
    const card = [...new Array(50).fill(0.2), ...new Array(15).fill(0.15), ...new Array(50).fill(0.2)];
    const dimmed = [...new Array(50).fill(0.2), ...new Array(15).fill(0.008), ...new Array(50).fill(0.2)];
    expect(darkStretches(luma, DARK.fps, {}, card)).toEqual([]);
    expect(darkStretches(luma, DARK.fps, {}, dimmed)).toHaveLength(1);
    // Without the white trace the old luma-only rule still applies.
    expect(darkStretches(luma)).toHaveLength(1);
  });

  it("fails closed: an empty or broken measurement is a finding", () => {
    expect(darkStretches([])).toHaveLength(1);
    expect(darkStretches([100, NaN, 100])).toHaveLength(1);
  });
});

describe("KM-194: cards and captions off the narration by more than half a second", () => {
  it("finds the aligner sample's cards 1.8-2.6 s behind the voice from 7 s on (the review)", () => {
    const d = drift(previewPlan("caring-for-clear-aligners"), WORDS["caring-for-clear-aligners"]);
    const late = driftProblems(d);
    expect(late.map((x) => x.index)).toEqual([3, 4, 5, 6]);
    for (const x of late) {
      expect(x.drift).toBeGreaterThan(1.7);
      expect(x.drift).toBeLessThan(2.7);
      expect(x.sceneStart).toBeGreaterThanOrEqual(7);
    }
  });

  it("finds the published whitening cards up to 2 s ahead of the voice, and brushing's compare and list behind it", () => {
    expect(driftProblems(drift(previewPlan("whitening-myths-debunked"), WORDS["whitening-myths-debunked"])).map((x) => [x.index, Math.sign(x.drift)])).toEqual([
      [2, -1],
      [3, -1],
      [4, -1],
    ]);
    expect(driftProblems(drift(previewPlan("proper-brushing-technique"), WORDS["proper-brushing-technique"])).map((x) => [x.index, Math.sign(x.drift)])).toEqual([
      [3, 1],
      [4, 1],
    ]);
  });

  it.each(SLUGS)("the re-render of %s is on the voice: every cut within -0.5 to 0 s of its line", (slug) => {
    const d = drift(read(`${slug}.render-plan.json`), WORDS[slug]);
    expect(d).toHaveLength(6); // every scene after the hook was found in the narration
    expect(driftProblems(d)).toEqual([]);
    for (const x of d) {
      expect(x.drift, x.text).toBeLessThanOrEqual(0);
      expect(x.drift, x.text).toBeGreaterThanOrEqual(-0.5);
    }
  });

  it("tells shared words apart by order (the list's \"dentist's advice\", the sign-off's \"dentist\")", () => {
    const d = drift(read("whitening-myths-debunked.render-plan.json"), WORDS["whitening-myths-debunked"]);
    expect(d.find((x) => x.index === 5)!.voiceStart).toBe(18.36); // "Afterward, skip dark drinks…"
    expect(d.find((x) => x.index === 6)!.voiceStart).toBe(22); // "to find the right plan for your teeth"
  });

  it("the re-voiced whitening (new hook, ElevenLabs, 2026-12-09) is retimed to its own voice and has no dark stretch", () => {
    const key = "whitening-myths-debunked.revoiced";
    expect(WORDS[key].slice(0, 6).map((w) => w.w).join(" ")).toBe("Worried whitening might wear down enamel.");
    const d = drift(read(`${key}.render-plan.json`), WORDS[key]);
    expect(d).toHaveLength(6);
    expect(driftProblems(d)).toEqual([]);
    for (const x of d) {
      expect(x.drift, x.text).toBeLessThanOrEqual(0);
      expect(x.drift, x.text).toBeGreaterThanOrEqual(-0.5);
    }
    // The old plan's cuts on the new voice would not do: the narration is paced differently.
    expect(driftProblems(drift(read("whitening-myths-debunked.render-plan.json"), WORDS[key])).length).toBeGreaterThan(0);
    expect(darkStretches((LUMA as Record<string, { rerender: number[] }>)[key].rerender)).toEqual([]);
  });

  it("a card nobody says is left out, not guessed", () => {
    const words: TimedWord[] = [
      { w: "Hello", s: 0, e: 0.4 },
      { w: "there.", s: 0.4, e: 0.8 },
      { w: "Rinse", s: 1.2, e: 1.5 },
      { w: "daily.", s: 1.5, e: 1.9 },
    ];
    const d = sceneDrift(
      [
        { index: 0, start: 0, text: "Hello there" },
        { index: 1, start: 1, text: "Rinse daily" },
        { index: 2, start: 2, text: "Something unrelated entirely" },
      ],
      words,
    );
    expect(d.map((x) => x.index)).toEqual([1]);
    expect(sceneDrift([], words)).toEqual([]);
  });
});

const hasFfmpeg = (() => {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();
const samplesDir = path.resolve(here, "../../../web/public/dentvideo/samples");
const sampleFiles = fs.existsSync(samplesDir)
  ? fs.readdirSync(samplesDir).flatMap((lang) =>
      fs.statSync(path.join(samplesDir, lang)).isDirectory()
        ? fs.readdirSync(path.join(samplesDir, lang)).filter((f) => f.endsWith(".mp4")).map((f) => `${lang}/${f}`)
        : [],
    )
  : [];

/**
 * KM-193 on dentvideo.com: the published samples that still have the dimmed
 * caption-only scene (each landing's hero loop skips it: dentvideo-samples.ts
 * `hero.skip`). A row marked live in the register; the list changes only with
 * it. A re-render that removes the stretch must take its file out of this list.
 */
const LIVE_DARK = [
  "ar/nazif-allitha.mp4",
  "ar/tafrish-qawi.mp4",
  "de/aligner-verfaerbung.mp4",
  "es/limpieza-dental.mp4",
  "fr/gencives-qui-saignent.mp4",
  "ja/mouthpiece-shokuji.mp4",
  "ja/tsumetai-mono-de-shimiru.mp4",
  "pl/bol-po-lodach.mp4",
  "pl/wybielanie-przed-slubem.mp4",
  "tr/dis-tasi-temizligi.mp4",
];

describe.skipIf(!hasFfmpeg || sampleFiles.length === 0)("published samples (KM-193)", () => {
  const found = new Map<string, number>();
  beforeAll(async () => {
    const queue = [...sampleFiles];
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        for (let f = queue.shift(); f; f = queue.shift()) {
          const m = await measureFrames(path.join(samplesDir, f), DARK.fps);
          found.set(f, darkStretches(m.luma, DARK.fps, {}, m.white).length);
        }
      }),
    );
  }, 300_000);

  it("only the live files the register lists have a dark stretch", () => {
    expect(sampleFiles.length).toBeGreaterThanOrEqual(24);
    expect(sampleFiles.filter((f) => found.get(f)).sort()).toEqual(LIVE_DARK);
  });
});
