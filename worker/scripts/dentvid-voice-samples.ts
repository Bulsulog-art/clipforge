/**
 * The 16 voice samples a clinic hears before it picks its narrator
 * (web/public/dentvideo/voices/<lang>-<female|male>.mp3). Made ONCE, by hand,
 * with the owner's approval of the spend; the app never generates speech
 * when a page loads.
 *
 *   cd worker && ELEVENLABS_API_KEY=… npx tsx scripts/dentvid-voice-samples.ts [--dry-run] [--transcribe]
 *
 * - The sentences are the web's own (web/src/lib/dentvid/voices.ts
 *   VOICE_SAMPLE_TEXT), so the transcript under each play button is what is
 *   spoken.
 * - Each sample is made exactly as a video's narration is
 *   (src/dental/elevenlabs.ts resolveEleven + elevenRequest: the language's
 *   voice and model, eleven_v3 for Japanese, the house voice settings), with
 *   no env override, and the voice must be the web catalog's.
 * - Refuses to start when the characters to send would pass CHAR_CAP.
 * - Each take is mastered exactly as a video's narration is
 *   (src/dental/audio-master.ts masterNarration: -14 LUFS, long pauses
 *   trimmed), so every sample plays at the same level as the videos, then
 *   encoded to a 128 kbps mp3 (ffmpeg, local, free).
 * - A file already there is not made again (nothing is paid twice);
 *   --remaster masters the files already there again, with no call.
 * - --transcribe: each file is sent to ElevenLabs Speech-to-Text and the
 *   words are compared with the sentence (the listen check this environment
 *   cannot do). Exit 1 on any mismatch.
 * The key is never printed.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import os from "node:os";
import { ELEVEN_BASE, elevenRequest, resolveEleven, ttsChars } from "../src/dental/elevenlabs.js";
import { masterNarration } from "../src/dental/audio-master.js";
import * as webVoices from "../../web/src/lib/dentvid/voices.js";

// The web package is CommonJS to tsx: its exports may arrive under `default`.
type WebVoices = typeof import("../../web/src/lib/dentvid/voices.js");
const { SAMPLE_LANGUAGES, VOICE_SAMPLE_TEXT, catalogVoice } = ((webVoices as unknown as { default?: WebVoices }).default ?? webVoices) as WebVoices;

const CHAR_CAP = 2500;
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, "../../web/public/dentvideo/voices");
const dry = process.argv.includes("--dry-run");
const remaster = process.argv.includes("--remaster");

/** Master one take in place (local ffmpeg, no call). */
async function master(file: string): Promise<void> {
  const wav = path.join(os.tmpdir(), `${path.basename(file, ".mp3")}-${Date.now()}.wav`);
  await masterNarration(file, wav);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-c:a", "libmp3lame", "-b:a", "128k", file]);
  fs.rmSync(wav, { force: true });
}
const transcribe = process.argv.includes("--transcribe");
const key = process.env.ELEVENLABS_API_KEY?.trim();

const jobs = SAMPLE_LANGUAGES.flatMap((lang) =>
  (["female", "male"] as const).map((gender) => {
    const text = VOICE_SAMPLE_TEXT[lang]!;
    const cfg = resolveEleven(lang, gender, {});
    const want = catalogVoice(lang, gender)?.id;
    if (cfg.voiceId !== want) throw new Error(`${lang}/${gender}: worker voice ${cfg.voiceId} is not the web catalog's ${want}`);
    return { lang, gender, text, cfg, file: path.join(OUT, `${lang}-${gender}.mp3`) };
  }),
);

const todo = jobs.filter((j) => !fs.existsSync(j.file));
const chars = todo.reduce((n, j) => n + ttsChars(j.text), 0);
console.log(`${todo.length} of ${jobs.length} samples to make, ${chars} characters (cap ${CHAR_CAP})`);
if (chars > CHAR_CAP) {
  console.error("over the character cap: nothing sent");
  process.exit(1);
}
if (dry) process.exit(0);
if (remaster) {
  for (const j of jobs.filter((x) => fs.existsSync(x.file))) {
    await master(j.file);
    console.log(`${j.lang}/${j.gender}: mastered`);
  }
  process.exit(0);
}
if (!key) {
  console.error("ELEVENLABS_API_KEY is not set");
  process.exit(1);
}
fs.mkdirSync(OUT, { recursive: true });

for (const j of todo) {
  const req = elevenRequest(j.text, j.cfg, key);
  const res = await fetch(req.url, req.init);
  if (!res.ok) {
    console.error(`${j.lang}/${j.gender}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    process.exit(1);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length) throw new Error(`${j.lang}/${j.gender}: empty audio`);
  fs.writeFileSync(j.file, buf);
  await master(j.file);
  console.log(`${j.lang}/${j.gender}: ${j.cfg.voiceId} ${j.cfg.model} ${buf.length} bytes`);
}

/** Words only: no punctuation, case or spacing (Japanese has no spaces, so its characters are compared). */
const norm = (s: string) =>
  s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[ً-ْ]/g, "") // Arabic short-vowel marks: Scribe may leave them out
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

if (transcribe) {
  let bad = 0;
  for (const j of jobs) {
    const form = new FormData();
    form.append("model_id", "scribe_v1");
    form.append("language_code", j.lang);
    form.append("file", new Blob([fs.readFileSync(j.file)], { type: "audio/mpeg" }), path.basename(j.file));
    const res = await fetch(`${ELEVEN_BASE}/speech-to-text`, { method: "POST", headers: { "xi-api-key": key }, body: form });
    if (!res.ok) {
      console.error(`${j.lang}/${j.gender}: stt ${res.status} ${(await res.text()).slice(0, 200)}`);
      process.exit(1);
    }
    const heard = String(((await res.json()) as { text?: string }).text ?? "");
    const same = norm(heard).replace(/ /g, j.lang === "ja" ? "" : " ") === norm(j.text).replace(/ /g, j.lang === "ja" ? "" : " ");
    if (!same) bad++;
    console.log(`${same ? "MATCH   " : "MISMATCH"} ${j.lang}/${j.gender}: ${heard}`);
  }
  if (bad) process.exit(1);
}
