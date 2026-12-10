/**
 * Check a rendered sample (or any rendered video) for the mistakes a script
 * check cannot see (docs/KNOWN_MISTAKES.md):
 *
 *   KM-193  a dark, near-empty stretch longer than a second   (always)
 *   KM-194  cards more than 0.5 s off the narration            (with --plan and --words)
 *   KM-198  average frame brightness under 140 (clinical look)  (with --light)
 *   KM-199  sample under 1.5 Mbps, poster under 1080 px wide    (always; poster with --poster)
 *
 *   cd worker && npx tsx ../scripts/check-dentvideo-sample.mts <video.mp4> [--plan render-plan.json --words words.json] [--poster poster.jpg] [--light]
 *
 * --words: the narration's word timings, as a JSON array of {w, s, e} (seconds), from a
 *   local Whisper run with word timestamps (e.g. faster-whisper `small.en`,
 *   `word_timestamps=True`). No API call: nothing here costs money.
 * --plan: the plan the video was rendered from (its scenes' `seconds` give the cuts).
 *
 * Prints every finding and exits 1 when there is one, 0 when the video is clean.
 */
import fs from "node:fs";
import { averageLuma, darkStretches, driftProblems, LIGHT, measureFrames, probeFile, sampleFileProblems, sceneDrift, sceneStarts, sceneText, type TimedWord } from "../worker/src/remotion/sample-checks.ts";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const planFile = flag("plan");
const wordsFile = flag("words");
const posterFile = flag("poster");
const light = args.includes("--light");
if (light) args.splice(args.indexOf("--light"), 1);
const [video] = args;
if (!video || Boolean(planFile) !== Boolean(wordsFile)) {
  console.error("usage: check-dentvideo-sample.mts <video.mp4> [--plan render-plan.json --words words.json]");
  process.exit(2);
}

let findings = 0;
const frames = await measureFrames(video);
const luma = frames.luma;
const dark = darkStretches(luma, undefined, {}, frames.white);
for (const d of dark) {
  findings++;
  console.log(`KM-193 dark stretch ${d.from}-${d.to} s (${d.seconds} s at ${Math.round(d.meanRatio * 100)} % of the video's median brightness)`);
}
if (!dark.length) console.log("KM-193 ok: no dark stretch over 1 s");

if (light) {
  const avg = averageLuma(luma);
  if (avg.dark) {
    findings++;
    console.log(`KM-198 average frame brightness ${avg.mean}, under ${LIGHT.minMean}`);
  } else console.log(`KM-198 ok: average frame brightness ${avg.mean}`);
}

const file = await probeFile(video);
const poster = posterFile ? await probeFile(posterFile) : undefined;
const enc = sampleFileProblems({ bitsPerSecond: file.bitsPerSecond, posterWidth: poster?.width });
for (const e of enc) {
  findings++;
  console.log(`KM-199 ${e}`);
}
if (!enc.length) console.log(`KM-199 ok: ${file.bitsPerSecond ? (file.bitsPerSecond / 1e6).toFixed(2) + " Mbps" : "bit rate unknown"}${poster ? `, poster ${poster.width} px` : ""}`);

if (planFile && wordsFile) {
  const plan = JSON.parse(fs.readFileSync(planFile, "utf8")) as { scenes: (Record<string, unknown> & { seconds: number })[] };
  const words = JSON.parse(fs.readFileSync(wordsFile, "utf8")) as TimedWord[];
  const starts = sceneStarts(plan.scenes);
  const drifts = sceneDrift(
    plan.scenes.map((s, i) => ({ index: i, start: starts[i], text: sceneText(s) })),
    words,
  );
  for (const d of drifts) console.log(`  scene ${d.index} at ${d.sceneStart.toFixed(2)} s, voice ${d.voiceStart.toFixed(2)} s (${d.drift >= 0 ? "+" : ""}${d.drift} s): ${d.text}`);
  const bad = driftProblems(drifts);
  for (const d of bad) {
    findings++;
    console.log(`KM-194 scene ${d.index} is ${Math.abs(d.drift)} s ${d.drift > 0 ? "behind" : "ahead of"} the voice: ${d.text}`);
  }
  if (!bad.length) console.log(`KM-194 ok: ${drifts.length} scenes on the narration`);
}
process.exit(findings ? 1 : 0);
