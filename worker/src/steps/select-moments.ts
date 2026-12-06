import { z } from "zod";
import type OpenAI from "openai";
import { logger } from "../logger.js";
import { cacheHint, CLAUDE } from "../lib/claude-chat.js";
import { clipforgeModel, llmProvider, textClient } from "../lib/text-llm.js";
import { modelParams } from "../lib/model-params.js";
import { capHashtags } from "../lib/hashtags.js";
import { resolveNicheTemplate } from "../niche-templates.js";
import { buildWinningHint } from "../jobs/winning-hint.js";
import { buildSentenceSegments, expandToMinimum, tightenToSpeech, type Moment, type Segment } from "./score.js";
import type { Transcript } from "./transcribe.js";
import {
  applyPenalties,
  dedupeOverlaps,
  heuristicMoments,
  penaltiesFor,
  skipLeadingFiller,
  titleFrom,
  trimToMaximum,
  wordsIn,
} from "./moment-rules.js";
import { actualUsd, estimateUsd, meterClipSpend, reserveClipSpend, type ClipSpendDecision } from "./clip-spend.js";
import type { GuardStore } from "../dentvid/spend-guard.js";

/**
 * ClipForge's moment selection: which spans of a long video become clips,
 * and the on-screen hook title, caption and emphasised words of each.
 *
 * Claude reads the transcript as numbered sentences and returns candidate
 * spans BY SENTENCE INDEX (never timestamps: an index cannot point past the
 * end of the audio or into the middle of a word), each graded on an explicit
 * rubric: does the first line hook within two seconds, does the clip make
 * sense alone, does it pay off, does it end cleanly. The score that ranks
 * clips is computed here from that rubric plus deterministic deductions
 * (moment-rules.ts), not taken from the model's own "virality" number.
 *
 * Then the same rules as the heuristic: filler at the start is skipped, a
 * span is grown or trimmed to the length limits on sentence edges, silence
 * is tightened, overlapping clips are de-duplicated.
 *
 * Deterministic fallback: when the provider call is refused by the spend
 * guard, fails, or returns nothing usable, heuristicMoments() picks the clips
 * without any model, so the job never dies at this step.
 *
 * DentVideo's recordings keep using steps/score.ts scoreMoments.
 */

const Rubric = z.object({
  hook: z.number().min(0).max(10),
  standalone: z.number().min(0).max(10),
  payoff: z.number().min(0).max(10),
  ending: z.number().min(0).max(10),
});
const Candidate = z.object({
  first: z.number().int().nonnegative(),
  last: z.number().int().nonnegative(),
  rubric: Rubric,
  title: z.string().min(2).max(120),
  caption: z.string().min(2).max(400),
  hashtags: z.array(z.string()).max(8).default([]),
  emphasis: z.array(z.string()).max(6).default([]),
  why: z.string().max(400).optional(),
});
const Reply = z.object({ clips: z.array(z.unknown()) });
export type Candidate = z.infer<typeof Candidate>;
export type RubricScores = z.infer<typeof Rubric>;

export type SelectedMoment = Moment & {
  source: "claude" | "heuristic";
  rubric?: RubricScores;
};

/** Weights of the rubric in the final 0–10 score. The opening carries the most: it decides whether anyone sees the rest. */
export const RUBRIC_WEIGHTS = { hook: 0.35, standalone: 0.25, payoff: 0.2, ending: 0.2 } as const;

export function rubricScore(r: RubricScores): number {
  return r.hook * RUBRIC_WEIGHTS.hook + r.standalone * RUBRIC_WEIGHTS.standalone + r.payoff * RUBRIC_WEIGHTS.payoff + r.ending * RUBRIC_WEIGHTS.ending;
}

type Env = Record<string, string | undefined>;

/** The model for selection: Sonnet on Claude (quality decides what users pay for), the ClipForge default on OpenAI. */
export function selectModel(env: Env = process.env): string {
  if (llmProvider(env) !== "anthropic") return clipforgeModel(env);
  const asked = env.CLIPFORGE_SELECT_MODEL?.trim();
  return asked && /^claude-/.test(asked) ? asked : CLAUDE.sonnet;
}

export function buildSelectionPrompt(input: {
  segments: readonly Segment[];
  niche: string;
  maxClips: number;
  minSec: number;
  maxSec: number;
  userPrompt?: string;
  winningHooks?: string[];
  language?: string;
}): { system: string; user: string; candidates: number } {
  const candidates = Math.min(input.maxClips + 4, Math.max(input.maxClips, Math.floor(input.segments.length / 3)));
  const brief = (input.userPrompt ?? "").trim();
  const winning = buildWinningHint(input.winningHooks ?? []);
  const tone = resolveNicheTemplate(input.niche).hookTone;
  const system = `You are the editor who picks the short-form clips (TikTok, Reels, Shorts) out of a long ${input.niche === "default" ? "" : `${input.niche} `}video. A viewer decides in the first two seconds whether to keep watching, and leaves at the end if it trails off.

The transcript is given as numbered sentences: [index] start–end (duration) text.

Pick up to ${candidates} candidate clips. A clip is a run of CONSECUTIVE sentences, given as "first" and "last" sentence index (inclusive). Its length is end of "last" minus start of "first" and must be ${input.minSec}–${input.maxSec} seconds.

Grade every candidate 0–10 on each of these, strictly (5 is ordinary, 8+ is rare):
- hook: the FIRST sentence, heard cold, makes a stranger stay. Strong: a sharp question, a bold or contrarian claim, a surprising number, the start of a story with stakes. Weak: greetings, filler ("so", "um", "yeah"), setup with no tension, a line that refers back ("as I said", "that's why", "he", "this one").
- standalone: someone who saw nothing else understands it. No unexplained "he/she/they/this/that", no missing setup.
- payoff: it delivers what the opening promised (the answer, the result, the punchline, the lesson) inside the clip.
- ending: the last sentence lands. Ends on the payoff or a complete thought, not on a new topic, a question that is answered later, or a half-finished list.
Choose "first" so the clip opens on its strongest line, even if that skips the speaker's warm-up. Choose "last" so it ends right after the payoff.

For each candidate also write:
- "title": the on-screen hook shown for the first 3 seconds, at most 7 words, in the transcript's language. It must make the viewer curious about what the clip delivers. Do not repeat the first spoken sentence word for word and do not give the answer away. No emojis, no hashtags, no ALL CAPS. Tone for this niche: ${tone}. Only claims the clip itself makes.
- "caption": the post caption, at most 200 characters, in the transcript's language.
- "hashtags": 3–5, lowercase, no '#', no spaces.
- "emphasis": 1–3 single words that are SPOKEN in the clip and carry its punch (a number, the key noun or verb), to highlight in the captions.
- "why": one short sentence on why this clip works.

Candidates must not overlap each other by more than a sentence or two. Order them best first.${
    brief
      ? `\n\nThe user asked for specific clips: "${brief}". Return only candidates that genuinely match it; fewer is better than unrelated ones.`
      : ""
  }${winning ? `\n\n${winning}` : ""}

Reply with JSON only: {"clips":[{"first":0,"last":0,"rubric":{"hook":0,"standalone":0,"payoff":0,"ending":0},"title":"","caption":"","hashtags":[],"emphasis":[],"why":""}]}`;
  const user = `TRANSCRIPT${input.language ? ` (language: ${input.language})` : ""}:\n${input.segments
    .map((s, i) => `[${i}] ${s.start.toFixed(1)}–${s.end.toFixed(1)} (${(s.end - s.start).toFixed(1)}s) ${s.text}`)
    .join("\n")}`;
  return { system, user, candidates };
}

/** Turn validated candidates into clips: rules applied, scored, de-duplicated. Pure; exported for tests and the eval. */
export function candidatesToMoments(
  raw: readonly unknown[],
  ctx: { segments: readonly Segment[]; transcript: Transcript; minSec: number; maxSec: number; maxClips: number },
): SelectedMoment[] {
  const { segments, transcript, minSec, maxSec } = ctx;
  const words = transcript.words;
  const out: SelectedMoment[] = [];
  for (const r of raw) {
    const parsed = Candidate.safeParse(r);
    if (!parsed.success) continue;
    const c = parsed.data;
    if (c.first >= segments.length || c.last >= segments.length || c.last < c.first) continue;
    let m: { start: number; end: number } = { start: segments[c.first].start, end: segments[c.last].end };
    m = expandToMinimum(m, segments as Segment[], minSec, maxSec);
    m = trimToMaximum(m, segments, minSec, maxSec);
    m = skipLeadingFiller(m, words, minSec);
    m = tightenToSpeech(m, words, minSec);
    const dur = m.end - m.start;
    if (dur < minSec - 0.01 || dur > maxSec + 0.01) continue;
    const spoken = wordsIn(words, m.start, m.end).map((w) => w.word.toLowerCase().replace(/[^\p{L}\p{N}%]/gu, ""));
    const emphasis = c.emphasis
      .map((e) => e.trim())
      .filter((e) => e && !/\s/.test(e) && spoken.includes(e.toLowerCase().replace(/[^\p{L}\p{N}%]/gu, "")))
      .slice(0, 3);
    const title = cleanTitle(c.title) ?? titleFrom(segments[c.first].text);
    out.push({
      start: m.start,
      end: m.end,
      score: applyPenalties(rubricScore(c.rubric), penaltiesFor(words, m.start, m.end)),
      hook: title.slice(0, 120),
      caption: c.caption.trim().slice(0, 200),
      hashtags: capHashtags(c.hashtags.map((h) => h.replace(/^#/, "").replace(/\s+/g, "").toLowerCase()).filter(Boolean), 5),
      keywords: emphasis,
      source: "claude",
      rubric: c.rubric,
    });
  }
  return dedupeOverlaps(out).slice(0, ctx.maxClips);
}

/**
 * A model title made safe for the screen: no emojis or hashtags, not shouting. Null if nothing is left.
 * The prompt asks for 7 words; up to 10 are kept whole, because a hook cut mid-thought with "…" reads
 * worse than a slightly long one. Longer: cut at the last clause break within 10 words, if any, else null
 * (the caller then builds a title from the opening sentence).
 */
export function cleanTitle(t: string): string | null {
  let s = t
    .replace(/[\p{Extended_Pictographic}️]/gu, "")
    .replace(/#\S+/g, "")
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const words = s.split(" ").filter(Boolean);
  if (words.length > 10) {
    const head = words.slice(0, 10);
    let cut = -1;
    head.forEach((w, i) => {
      if (i >= 2 && /[,;:.!?–—]$/.test(w)) cut = i;
    });
    if (cut < 0) return null;
    s = head.slice(0, cut + 1).join(" ").replace(/[,;:–—]+$/, "");
  }
  if (s.length >= 8 && s === s.toUpperCase() && /\p{Lu}/u.test(s)) s = s.charAt(0) + s.slice(1).toLowerCase();
  return s.length >= 2 ? s : null;
}

export type SelectInput = {
  transcript: Transcript;
  niche: string;
  maxClips: number;
  minSec: number;
  maxSec: number;
  userId: string;
  userPrompt?: string;
  winningHooks?: string[];
  /** Injected in tests. */
  client?: OpenAI;
  env?: Env;
  store?: GuardStore | null;
};

export type SelectResult = {
  moments: SelectedMoment[];
  source: "claude" | "heuristic";
  /** Why the heuristic was used, when it was. */
  fallbackReason?: string;
  model?: string;
  estimateUsd?: number;
  spentUsd?: number;
};

export async function selectMoments(input: SelectInput): Promise<SelectResult> {
  const env = input.env ?? process.env;
  const segments = buildSentenceSegments(input.transcript, input.maxSec);
  const heuristic = (reason: string, extra: Partial<SelectResult> = {}): SelectResult => {
    const moments = heuristicMoments({
      segments,
      words: input.transcript.words,
      niche: input.niche,
      maxClips: input.maxClips,
      minSec: input.minSec,
      maxSec: input.maxSec,
    }).map((m) => ({ ...m, source: "heuristic" as const }));
    logger.info({ reason, clips: moments.length }, "clipforge selection: deterministic fallback");
    return { moments, source: "heuristic", fallbackReason: reason, ...extra };
  };
  if (segments.length === 0) return heuristic("empty transcript");

  const prompt = buildSelectionPrompt({ ...input, segments, language: input.transcript.language });
  const chars = prompt.system.length + prompt.user.length;

  // The preferred model if it fits under the per-job cap, Haiku if only that fits (Claude only).
  let model = selectModel(env);
  let est = estimateUsd(model, chars, prompt.candidates);
  let decision: ClipSpendDecision = await reserveClipSpend(input.userId, est, { env, store: input.store });
  if (!decision.ok && decision.reason === "job_cap" && llmProvider(env) === "anthropic" && model !== CLAUDE.haiku) {
    model = CLAUDE.haiku;
    est = estimateUsd(model, chars, prompt.candidates);
    decision = await reserveClipSpend(input.userId, est, { env, store: input.store });
  }
  if (!decision.ok) return heuristic(`spend guard: ${decision.reason}`, { model, estimateUsd: est });

  const client = input.client ?? textClient({ env });
  let spent = 0;
  try {
    const completion = await client.chat.completions.create({
      model,
      response_format: { type: "json_object" },
      // This job's own prompt (niche, lengths, the user's brief), sent once: no cache write.
      ...cacheHint(model, { system: false }),
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
      ...modelParams(model, 0.3, "medium"),
    });
    spent = actualUsd(model, completion.usage);
    await meterClipSpend(spent, { store: input.store });
    const reply = Reply.parse(JSON.parse(completion.choices[0]?.message?.content ?? "{}"));
    const moments = candidatesToMoments(reply.clips, { segments, transcript: input.transcript, minSec: input.minSec, maxSec: input.maxSec, maxClips: input.maxClips });
    logger.info({ model, estimateUsd: est, spentUsd: Math.round(spent * 10000) / 10000, candidates: reply.clips.length, clips: moments.length }, "clipforge selection");
    if (moments.length === 0) {
      // A brief that matches nothing is an honest empty answer; anything else is a failed reply.
      if ((input.userPrompt ?? "").trim() && reply.clips.length === 0) return { moments: [], source: "claude", model, estimateUsd: est, spentUsd: spent };
      return heuristic("no usable candidates", { model, estimateUsd: est, spentUsd: spent });
    }
    return { moments, source: "claude", model, estimateUsd: est, spentUsd: spent };
  } catch (e) {
    logger.warn({ model, err: (e as Error).message }, "clipforge selection failed");
    return heuristic(`provider error: ${(e as Error).message.slice(0, 200)}`, { model, estimateUsd: est, spentUsd: spent });
  }
}
