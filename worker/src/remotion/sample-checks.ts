/**
 * Checks on a rendered video file, for the mistakes a script check cannot see
 * (docs/KNOWN_MISTAKES.md KM-193, KM-194). Used by the sample review
 * (scripts/check-dentvideo-sample.mts) and by sample-checks.test.ts, which runs
 * KM-193 over every published sample file.
 *
 * - darkStretches (KM-193): a stretch of the video that is clearly darker than
 *   the video itself for more than a second. Seen on the English samples
 *   (review 2026-12-09): a footage scene rendered without its clip showed its
 *   caption over a dimmed, near-empty background (aligners 5.2-8.8 s, whitening
 *   6.8-9.9 s, brushing 6.8-11.2 s). The renderer turns such a scene into a
 *   statement card since F17 (render-plan.ts withoutEmptyFootage); this check
 *   catches the result in the file, whatever caused it.
 * - sceneDrift (KM-194): a card or caption that comes up well after (or well
 *   before) the narration says it. Seen on en/caring-for-clear-aligners: from
 *   7 s every card was 1.8-2.6 s behind the voice. Needs the narration's word
 *   timings (a local Whisper transcript; no API).
 *
 * Pure except measureFrameLuma, which runs ffmpeg on a local file.
 */
import { execFile } from "node:child_process";

// ------------------------------------------------------------------ KM-193

export type DarkStretch = { from: number; to: number; seconds: number; meanRatio: number };

export const DARK = {
  /** Frames per second the luma trace is sampled at. */
  fps: 5,
  /** A frame is dark below this share of the video's median frame brightness. */
  ratio: 0.85,
  /** …or below this absolute mean luma (0-255): near black, whatever the video. */
  floor: 32,
  /** A dark run longer than this is a finding (crossfades and photo changes dip for 0.2-0.6 s). */
  maxSeconds: 1.0,
  /**
   * A frame where at least this share of pixels is near white (>= 235) shows a
   * text card, so it is not the dimmed caption-only scene, however dark its
   * photo. Measured 2026-12-10: dimmed scenes on the live samples peak at 0.8%,
   * the v3 brushing sample's darker photo behind its white card is 1.2-19%.
   */
  card: 0.05,
} as const;

/** Mean luma (0-255) and near-white pixel share (0-1) of each sampled frame, at DARK.fps, from a downscaled grey decode. */
export function measureFrames(file: string, fps: number = DARK.fps): Promise<{ luma: number[]; white: number[] }> {
  const w = 54;
  const h = 96;
  return new Promise((resolve, reject) => {
    execFile(
      "ffmpeg",
      ["-v", "error", "-nostdin", "-i", file, "-vf", `fps=${fps},scale=${w}:${h}`, "-f", "rawvideo", "-pix_fmt", "gray", "-"],
      { encoding: "buffer", maxBuffer: 256 * 1024 * 1024 },
      (err, stdout) => {
        if (err) return reject(err);
        const px = w * h;
        const luma: number[] = [];
        const white: number[] = [];
        for (let o = 0; o + px <= stdout.length; o += px) {
          let sum = 0;
          let bright = 0;
          for (let i = o; i < o + px; i++) {
            sum += stdout[i];
            if (stdout[i] >= 235) bright++;
          }
          luma.push(sum / px);
          white.push(bright / px);
        }
        resolve({ luma, white });
      },
    );
  });
}

/** Mean luma (0-255) of each sampled frame, at DARK.fps. */
export async function measureFrameLuma(file: string, fps: number = DARK.fps): Promise<number[]> {
  return (await measureFrames(file, fps)).luma;
}

function median(xs: readonly number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return NaN;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Runs of frames darker than the video's own median by DARK.ratio (or under
 * DARK.floor) lasting more than DARK.maxSeconds. Relative to the video, not
 * absolute: a calm, darker clinic photo throughout is a look, not a mistake.
 * An empty or unmeasurable trace is reported as one finding (fail closed).
 * With `white` (near-white share per frame, measureFrames), a frame showing a
 * text card (share >= DARK.card) never counts as dark.
 */
export function darkStretches(
  luma: readonly number[],
  fps: number = DARK.fps,
  opts: Partial<typeof DARK> = {},
  white?: readonly number[],
): DarkStretch[] {
  const o = { ...DARK, ...opts };
  if (!luma.length || luma.some((x) => !Number.isFinite(x))) return [{ from: 0, to: 0, seconds: 0, meanRatio: NaN }];
  const med = median(luma);
  const dark = luma.map((x, i) => (x < Math.max(o.floor, med * o.ratio) || x < o.floor) && !(white && white[i] >= o.card));
  const out: DarkStretch[] = [];
  for (let i = 0; i < dark.length; ) {
    if (!dark[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < dark.length && dark[j]) j++;
    const seconds = (j - i) / fps;
    if (seconds > o.maxSeconds) {
      const run = luma.slice(i, j);
      out.push({
        from: round1(i / fps),
        to: round1(j / fps),
        seconds: round1(seconds),
        meanRatio: Math.round((run.reduce((a, b) => a + b, 0) / run.length / med) * 100) / 100,
      });
    }
    i = j;
  }
  return out;
}

// ------------------------------------------------------------------ KM-194

/** A narration word with its start and end in seconds (a Whisper transcript with word timestamps). */
export type TimedWord = { w: string; s: number; e: number };
export type SceneSpan = { index: number; start: number; text: string };
export type SceneDrift = { index: number; text: string; sceneStart: number; voiceStart: number; drift: number };

export const DRIFT = {
  /** A card may come up at most this long after the narration starts saying it. */
  maxLate: 0.5,
  /**
   * …and at most this long before. A cut sits in the pause before its line
   * (narration-audio.ts snapScenesToPauses), so it may lead by up to about
   * half a pause; more reads as the card running ahead of the voice.
   */
  maxEarly: 0.8,
  /** A gap this long between two words starts a new spoken phrase (a comma breath is shorter, ~0.3 s). */
  phraseGap: 0.35,
} as const;

const STOP = new Set(
  "the a an and or but so to of in on at for with your you it its is are be this that them they their our us we if as by not no do does done can will just more most some any how what when why who which then than".split(
    " ",
  ),
);

/** Comparable stem: lower case, letters only, the first five letters (brush/brushing, gum/gums, dentist/dentist's). */
function stem(word: string): string {
  const s = word
    .toLowerCase()
    .replace(/['’]s$/u, "")
    .replace(/[^\p{L}\p{N}]/gu, "");
  return s.length > 5 ? s.slice(0, 5) : s;
}

function contentStems(text: string): Set<string> {
  return new Set(
    text
      .split(/[\s,.;:!?¿¡"“”()/-]+/u)
      .map((x) => x.toLowerCase().replace(/[^\p{L}\p{N}'’]/gu, ""))
      .filter((x) => x.length > 2 && !STOP.has(x.replace(/['’]s$/u, "")))
      .map(stem),
  );
}

/**
 * Where the narration says each scene, and how far the scene's cut is from it.
 *
 * Each scene is given one contiguous span of narration words, in order, so
 * that the number of the scene's own content words found in its span is as
 * large as possible (a small dynamic programme: scenes share words, e.g. the
 * list "Follow your dentist's advice" and the sign-off "Ask your dentist…",
 * and only the order tells them apart). The scene's voice start is its first
 * matched word, moved back to the start of that spoken phrase (a pause or
 * the end of the sentence before it), but never past the previous scene's last own word. The hook
 * (index 0) is not judged: the video opens on it.
 */
export function sceneDrift(scenes: readonly SceneSpan[], words: readonly TimedWord[]): SceneDrift[] {
  const n = words.length;
  const k = scenes.length;
  if (!n || !k) return [];
  const ws = words.map((x) => stem(x.w));
  const sets = scenes.map((s) => contentStems(s.text));
  const ends = (t: number) => /[.,;:!?…]$/u.test(words[t].w);
  // Half a match for a span that starts where the voice starts a phrase (after punctuation or a pause):
  // never worth a matched word, but it settles a tie the way a listener hears it ("…short-term
  // sensitivity, and that usually fades": "sensitivity" stays with the compare, "fades" opens the next).
  const opens = (a: number) => a === 0 || ends(a - 1) || words[a].s - words[a - 1].e >= 0.3;
  const score = (i: number, a: number, b: number) => {
    const seen = new Set<string>();
    for (let t = a; t < b; t++) if (sets[i].has(ws[t])) seen.add(ws[t]);
    return seen.size + (b > a && opens(a) ? 0.5 : 0);
  };
  // The hook is the narration's first sentence (the video opens on it, and its on-screen wording often
  // differs from the spoken one); the other scenes share the rest.
  let hookEnd = words.findIndex((x) => /[.!?…]$/u.test(x.w)) + 1;
  if (hookEnd <= 0 || hookEnd >= n) hookEnd = 0;
  // best[i][b]: best total for scenes 0..i-1 covering words 0..b-1; cut[i][b]: where scene i-1 starts.
  const best = Array.from({ length: k + 1 }, () => new Array<number>(n + 1).fill(-Infinity));
  const cut = Array.from({ length: k + 1 }, () => new Array<number>(n + 1).fill(0));
  best[0][0] = 0;
  if (hookEnd) {
    best[1][hookEnd] = 0;
    cut[1][hookEnd] = 0;
  }
  for (let i = hookEnd ? 2 : 1; i <= k; i++) {
    for (let b = 0; b <= n; b++) {
      for (let a = 0; a <= b; a++) {
        if (best[i - 1][a] === -Infinity) continue;
        // Remaining ties keep the earliest start: a word both scenes could claim goes to the later one.
        const v = best[i - 1][a] + score(i - 1, a, b);
        if (v > best[i][b]) {
          best[i][b] = v;
          cut[i][b] = a;
        }
      }
    }
  }
  const spans: [number, number][] = new Array(k);
  for (let i = k, b = n; i >= 1; i--) {
    const a = cut[i][b];
    spans[i - 1] = [a, b];
    b = a;
  }
  // The last word of each span that is one of its scene's own words: a phrase is never walked back past it.
  const lastOwn = spans.map(([a, b], i) => {
    for (let t = b - 1; t >= a; t--) if (sets[i].has(ws[t])) return t;
    return a - 1;
  });
  const out: SceneDrift[] = [];
  for (let i = 1; i < k; i++) {
    const [a, b] = spans[i];
    let first = -1;
    for (let t = a; t < b; t++) {
      if (sets[i].has(ws[t])) {
        first = t;
        break;
      }
    }
    if (first < 0) continue; // nothing of it is spoken: KM-194 has nothing to compare
    const floor = Math.max(0, lastOwn[i - 1] + 1);
    let t = first;
    // A comma does not end the phrase ("If you want, ask us…" starts at "If"); a full stop or a pause does.
    while (t > floor && words[t].s - words[t - 1].e < DRIFT.phraseGap && !/[.!?…]$/u.test(words[t - 1].w)) t--;
    const voiceStart = words[t].s;
    const s = scenes[i];
    out.push({ index: s.index, text: s.text, sceneStart: s.start, voiceStart, drift: round2(s.start - voiceStart) });
  }
  return out;
}

/** The scenes whose cut is off the narration by more than DRIFT allows. */
export function driftProblems(drifts: readonly SceneDrift[], opts: Partial<typeof DRIFT> = {}): SceneDrift[] {
  const o = { ...DRIFT, ...opts };
  return drifts.filter((d) => d.drift > o.maxLate || d.drift < -o.maxEarly);
}

/** The text a scene shows, for matching it against the narration. */
export function sceneText(scene: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const key of ["text", "sub", "caption", "heading", "label", "value", "context"]) {
    const v = scene[key];
    if (typeof v === "string") parts.push(v);
  }
  if (Array.isArray(scene.items)) parts.push(...scene.items.filter((x): x is string => typeof x === "string"));
  for (const side of ["left", "right"]) {
    const v = scene[side] as { label?: string; text?: string } | undefined;
    if (v) parts.push(v.label ?? "", v.text ?? "");
  }
  return parts.join(" ");
}

/** Scene start times (seconds) from a plan's scene lengths, frame-rounded as the composition does. */
export function sceneStarts(scenes: readonly { seconds: number }[], fps = 30): number[] {
  let acc = 0;
  return scenes.map((s) => {
    const at = acc / fps;
    acc += Math.round(s.seconds * fps);
    return at;
  });
}

const round1 = (x: number) => Math.round(x * 10) / 10;
const round2 = (x: number) => Math.round(x * 100) / 100;

// ------------------------------------------------------------------ KM-198, KM-199

/**
 * KM-198: the clinical look is light (white and pale-grey panels, untinted
 * photos). A video whose average frame luma is under LIGHT.minMean has gone
 * back to dark, tinted frames, whatever caused it.
 * KM-199: a website sample or poster compressed below what the 2K render
 * holds: a sample under 1.5 Mbps (web encode: CRF 18-20, about 3-6 Mbps) or a
 * poster narrower than 1080 px reads soft on the page.
 */
export const LIGHT = { minMean: 140 } as const;
export const SAMPLE_FILE = { minBitsPerSecond: 1_500_000, minPosterWidth: 1080 } as const;

/** The average of the sampled frame lumas, and whether it is under LIGHT.minMean. */
export function averageLuma(luma: readonly number[], min: number = LIGHT.minMean): { mean: number; dark: boolean } {
  if (!luma.length) return { mean: 0, dark: true };
  const mean = luma.reduce((a, b) => a + b, 0) / luma.length;
  return { mean: Math.round(mean * 10) / 10, dark: mean < min };
}

/** What is wrong with a sample file's encode (empty when nothing). */
export function sampleFileProblems(f: { bitsPerSecond?: number; posterWidth?: number }): string[] {
  const out: string[] = [];
  if (f.bitsPerSecond !== undefined && f.bitsPerSecond < SAMPLE_FILE.minBitsPerSecond)
    out.push(`video at ${(f.bitsPerSecond / 1e6).toFixed(2)} Mbps, under ${SAMPLE_FILE.minBitsPerSecond / 1e6} Mbps`);
  if (f.posterWidth !== undefined && f.posterWidth < SAMPLE_FILE.minPosterWidth) out.push(`poster ${f.posterWidth} px wide, under ${SAMPLE_FILE.minPosterWidth}`);
  return out;
}

/** Overall bit rate (bits per second) and width of a local media file, by ffprobe. */
export function probeFile(file: string): Promise<{ bitsPerSecond?: number; width?: number }> {
  return new Promise((resolve, reject) => {
    execFile(
      "ffprobe",
      ["-v", "error", "-select_streams", "v:0", "-show_entries", "format=bit_rate:stream=width", "-of", "json", file],
      (err, stdout) => {
        if (err) return reject(err);
        const j = JSON.parse(stdout) as { format?: { bit_rate?: string }; streams?: { width?: number }[] };
        const br = Number(j.format?.bit_rate);
        resolve({ bitsPerSecond: Number.isFinite(br) && br > 0 ? br : undefined, width: j.streams?.[0]?.width });
      },
    );
  });
}
