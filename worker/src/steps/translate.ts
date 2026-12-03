import fs from "node:fs/promises";
import path from "node:path";
import { createReadStream } from "node:fs";
import ffmpeg from "fluent-ffmpeg";
import { clipforgeModel, textClient } from "../lib/text-llm.js";
import { modelParams } from "../lib/model-params.js";
import { supabase } from "../supabase.js";
import { logger } from "../logger.js";
import { buildKaraokeASS } from "./captions.js";
import type { Word } from "./transcribe.js";
import { UnrecoverableError } from "bullmq";


const LANGUAGE_LABEL: Record<string, string> = {
  en: "English", tr: "Türkçe", es: "Spanish", fr: "French", de: "German",
  pt: "Portuguese", ar: "Arabic", ru: "Russian", ja: "Japanese", ko: "Korean",
  it: "Italian", nl: "Dutch", pl: "Polish", id: "Indonesian", hi: "Hindi",
};

/** True only for the languages POST /api/clips/[clipId]/translate offers (own keys, not "constructor"). */
export function isTranslationLanguage(x: unknown): x is string {
  return typeof x === "string" && Object.hasOwn(LANGUAGE_LABEL, x);
}

// Bounds on what a translation sends to the paid model (security round 2026-12-03, re-review). A
// real clip is 25-70 s (pipeline.ts minSec/maxSec): about 200 words at a fast speaker's pace, so
// these leave room for any real one and stop a crafted row (until 0034, a user can insert their own
// video_jobs row with any transcript and niche and point a clip's job_id at it) at a few thousand
// tokens instead of ~170k.
export const TRANSLATE_MAX_WORDS = 600;
export const TRANSLATE_MAX_CHARS = 20_000;
export const TRANSLATE_WORD_MAX_CHARS = 64;
export const TRANSLATE_NICHE_MAX_CHARS = 40;
/** Backstop in translatePhrases on the user message actually sent (JSON of niche and phrases). */
export const TRANSLATE_PROMPT_MAX_CHARS = 32_000;

/** A translation refused on its input; not retried (the input does not change), message showable. */
export class TranslationInputError extends UnrecoverableError {
  readonly userMessage: string;
  constructor(userMessage: string) {
    super(userMessage);
    this.name = "TranslationInputError";
    this.userMessage = userMessage;
  }
}

/**
 * The niche, language and words a translation may use, from rows the user could write: the niche
 * cut like POST /api/jobs (40 characters, else "default"), the language one of LANGUAGE_LABEL's,
 * only well-formed words inside the clip window, each at most TRANSLATE_WORD_MAX_CHARS, and no more
 * than TRANSLATE_MAX_WORDS / TRANSLATE_MAX_CHARS in all. Throws TranslationInputError otherwise.
 */
export function translationInput(a: {
  words: unknown;
  clipStartSec: number;
  clipEndSec: number;
  niche: unknown;
  targetLanguage: unknown;
}): { words: Word[]; niche: string; targetLanguage: string } {
  if (!isTranslationLanguage(a.targetLanguage)) {
    throw new TranslationInputError("This language is not available for translation.");
  }
  const n = typeof a.niche === "string" ? a.niche.trim().slice(0, TRANSLATE_NICHE_MAX_CHARS) : "";
  const niche = n.length >= 2 ? n : "default";
  const list = Array.isArray(a.words) ? (a.words as unknown[]) : [];
  const words: Word[] = [];
  let chars = 0;
  for (const w of list) {
    if (!w || typeof w !== "object") continue;
    const { word, start, end } = w as { word?: unknown; start?: unknown; end?: unknown };
    if (typeof word !== "string" || typeof start !== "number" || typeof end !== "number") continue;
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    // The same window chunkPhrases keeps.
    if (start < a.clipStartSec - 0.05 || end > a.clipEndSec + 0.05) continue;
    const text = word.slice(0, TRANSLATE_WORD_MAX_CHARS);
    chars += text.length + 1;
    words.push({ ...(w as Word), word: text, start, end });
    if (words.length > TRANSLATE_MAX_WORDS || chars > TRANSLATE_MAX_CHARS) {
      throw new TranslationInputError("This clip has too much speech to translate.");
    }
  }
  return { words, niche, targetLanguage: a.targetLanguage };
}

type Args = {
  userId: string;
  derivativeId: string;
  sourceClipPath: string;
  sourceTranscriptWords: Word[];   // original word timestamps from the clip's parent video job
  clipStartSec: number;
  clipEndSec: number;
  niche: string;
  targetLanguage: string;
  voiceClone: boolean;             // future: ElevenLabs lip sync (premium)
  workDir: string;
};

/**
 * Translate the captions of a clip to another language and re-burn them.
 *
 * MVP path (no voice clone): keep original audio, replace burned subtitles in
 * the target language. Costs about $0.001 in tokens on the small model
 * (claude-haiku-5-5, or gpt-4o-mini with LLM_PROVIDER=openai).
 *
 * Voice clone path (later): pipe ElevenLabs voice clone with translated text
 * into the new audio track + Sync Labs lip sync. ~$0.40/min.
 */
export async function runTranslation(args: Args) {
  // Only a language from the list reaches the system prompt (translationInput checks it first).
  if (!isTranslationLanguage(args.targetLanguage)) {
    throw new TranslationInputError("This language is not available for translation.");
  }
  const labelTarget = LANGUAGE_LABEL[args.targetLanguage];

  // 1) Pull translated words (preserve timestamps) — ask GPT to translate word-by-word.
  // We keep word timing aligned by translating phrase-by-phrase, then map words proportionally.
  const phrases = chunkPhrases(args.sourceTranscriptWords, args.clipStartSec, args.clipEndSec);
  if (phrases.length === 0) throw new Error("Empty transcript for translation");

  const translated = await translatePhrases(phrases.map((p) => p.text), args.niche, labelTarget);

  // 2) Distribute translated words back into the same time windows
  const translatedWords: Word[] = [];
  for (let i = 0; i < phrases.length; i++) {
    const p = phrases[i];
    const targetText = translated[i] ?? p.text;
    const targetWords = targetText.split(/\s+/).filter(Boolean);
    if (targetWords.length === 0) continue;
    const sliceDur = (p.endSec - p.startSec) / targetWords.length;
    targetWords.forEach((w, j) => {
      translatedWords.push({
        word: w,
        start: p.startSec + j * sliceDur,
        end: p.startSec + (j + 1) * sliceDur,
      });
    });
  }

  // 3) Generate new ASS file in target language
  const captionFile = path.join(args.workDir, `tr-${args.derivativeId}.ass`);
  await fs.writeFile(
    captionFile,
    buildKaraokeASS(translatedWords, args.niche, args.clipStartSec, args.clipEndSec),
  );

  // 4) Download source clip
  const { data: src, error } = await supabase.storage
    .from("clipforge-videos-rendered")
    .download(args.sourceClipPath);
  if (error || !src) throw new Error(error?.message ?? "source clip not found");
  const srcLocal = path.join(args.workDir, `src-${args.derivativeId}.mp4`);
  await fs.writeFile(srcLocal, Buffer.from(await src.arrayBuffer()));

  // 5) Re-burn with new captions (replaces existing burned-in subs by overlaying on the rendered clip)
  // Since the source already has English captions burned in, we add a dark band at the bottom
  // to hide them, then overlay new translated captions on top.
  const out = path.join(args.workDir, `out-${args.derivativeId}.mp4`);
  await new Promise<void>((resolve, reject) => {
    ffmpeg(srcLocal)
      .videoFilters([
        // mask original subtitle area (~bottom 18%)
        `drawbox=x=0:y=ih*0.82:w=iw:h=ih*0.18:color=black:t=fill`,
        // burn translated ASS
        `ass=${escapePath(captionFile)}`,
      ])
      .outputOptions([
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "20",
        "-c:a", "copy",
        "-movflags", "+faststart",
      ])
      .on("end", () => resolve())
      .on("error", reject)
      .save(out);
  });

  // 6) Upload + cleanup
  const storagePath = `${args.userId}/derivatives/${args.derivativeId}.mp4`;
  const { error: upErr } = await supabase.storage
    .from("clipforge-videos-rendered")
    .upload(storagePath, createReadStream(out) as any, {
      contentType: "video/mp4",
      upsert: true,
      duplex: "half",
    } as any);
  if (upErr) throw upErr;

  await Promise.all([
    fs.unlink(out).catch(() => {}),
    fs.unlink(srcLocal).catch(() => {}),
    fs.unlink(captionFile).catch(() => {}),
  ]);

  logger.info({ derivativeId: args.derivativeId, lang: args.targetLanguage }, "translation rendered");
  return { storagePath };
}

function chunkPhrases(
  words: Word[],
  clipStart: number,
  clipEnd: number,
): { startSec: number; endSec: number; text: string }[] {
  const filtered = words.filter(
    (w) => w.start >= clipStart - 0.05 && w.end <= clipEnd + 0.05,
  );
  const out: { startSec: number; endSec: number; text: string }[] = [];
  const window = 2.5;
  let bucketStart = filtered[0]?.start ?? clipStart;
  let text = "";
  for (const w of filtered) {
    text += `${w.word} `;
    if (w.end - bucketStart >= window) {
      out.push({ startSec: bucketStart, endSec: w.end, text: text.trim() });
      bucketStart = w.end;
      text = "";
    }
  }
  if (text.trim()) {
    out.push({
      startSec: bucketStart,
      endSec: filtered.at(-1)?.end ?? bucketStart + window,
      text: text.trim(),
    });
  }
  return out;
}

function escapePath(p: string) {
  return p.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
}

/** The model call: one translated phrase per input phrase, in order. Throws when the count does not match. */
export async function translatePhrases(phrases: string[], niche: string, labelTarget: string): Promise<string[]> {
  // Hard size backstop before any model call, whatever the caller checked (TRANSLATE_PROMPT_MAX_CHARS).
  const userMessage = JSON.stringify({ niche, phrases });
  if (userMessage.length > TRANSLATE_PROMPT_MAX_CHARS || labelTarget.length > 40) {
    throw new TranslationInputError("This clip has too much speech to translate.");
  }
  const model = clipforgeModel();
  const completion = await textClient().chat.completions.create({
    model,
    response_format: { type: "json_object" },
    ...modelParams(model, 0.3),
    messages: [
      {
        role: "system",
        content: `You translate short video captions to ${labelTarget}.
Return JSON: { "phrases": ["…", "…"] } — one translated phrase per input.
Keep natural, conversational, niche-aware tone. Preserve emphasis.`,
      },
      {
        role: "user",
        content: userMessage,
      },
    ],
  });
  const raw = completion.choices[0].message.content ?? "{}";
  const parsed = JSON.parse(raw) as { phrases: string[] };
  if (!Array.isArray(parsed.phrases) || parsed.phrases.length !== phrases.length) {
    throw new Error("translation phrase count mismatch");
  }
  return parsed.phrases.map((p) => String(p));
}
