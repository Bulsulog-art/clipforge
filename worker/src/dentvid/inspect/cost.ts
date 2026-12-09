import { CLAUDE } from "../../lib/claude-chat.js";

/**
 * What the inspector costs, from the published Claude API prices (USD per
 * million tokens; source: the Claude API pricing page,
 * https://platform.claude.com/docs/en/about-claude/pricing, as cached in the
 * claude-api skill on 2026-11-03): Sonnet 5.5 $2 in / $10 out, cache reads
 * $0.10; Haiku 5.5 $0.10 / $0.50; Opus 5.5 $4 / $20. A cache write costs
 * 1.25x the input price (5-minute entry) or 2x (1-hour entry).
 * An image costs about width x height / 784 tokens (one per 28x28 patch).
 */
export type Price = { input: number; output: number; cacheRead: number; cacheWrite: number };
export const PRICES: Record<string, Price> = {
  [CLAUDE.sonnet]: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 4 },
  [CLAUDE.haiku]: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.2 },
  [CLAUDE.opus]: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 8 },
};
/** An unknown model is priced as the dearest one allowed, so the cap errs on the safe side. */
export const priceOf = (model: string): Price => PRICES[model] ?? PRICES[CLAUDE.opus];

export type Usage = { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null };

/** The price of one Messages API call from its usage block. */
export function callUsd(model: string, u: Usage): number {
  const p = priceOf(model);
  return (u.input_tokens * p.input + u.output_tokens * p.output + (u.cache_read_input_tokens ?? 0) * p.cacheRead + (u.cache_creation_input_tokens ?? 0) * p.cacheWrite) / 1e6;
}

export const imageTokens = (width: number, height: number) => Math.ceil((width * height) / 784);

/**
 * The estimate, per inspection of one 9:16 video: 24 frames at 540x960
 * (662 tokens each, 15.9k), the plan, transcript and measurements (about
 * 2.5k), the system prompt with the known-mistakes register (about 9k, read
 * from the cache after the week's first video), and about 4k output tokens
 * including thinking at high effort.
 */
export const EST = { frames: 24, frameTokens: imageTokens(540, 960), textTokens: 2500, systemTokens: 9000, outputTokens: 4000 } as const;

export function inspectionUsd(model: string = CLAUDE.sonnet, cachedSystem = true): number {
  const p = priceOf(model);
  const fresh = EST.frames * EST.frameTokens + EST.textTokens;
  return (fresh * p.input + EST.systemTokens * (cachedSystem ? p.cacheRead : p.cacheWrite) + EST.outputTokens * p.output) / 1e6;
}

/** A rewrite through the writer and reviewers (measured $0.136 a video, docs/AUTONOMOUS_PLAN.md) plus its new narration (450 chars at $0.30 per 1k). */
export const REWRITE_TEXT_USD = 0.14;
export const REVOICE_USD = 0.135;
export const REWRITE_USD = REWRITE_TEXT_USD + REVOICE_USD;

/** Before a call: what the next inspection is assumed to cost when checking the cap. */
export const NEXT_INSPECTION_USD = 0.1;

/** The transcript of a 40-second video on ElevenLabs Scribe at the counted rate (config.ts DEFAULT_SCRIBE_USD_PER_HOUR). */
export const TRANSCRIPT_USD = 0.005;

export type InspectEstimate = { perInspection: number; typicalVideo: number; worstVideo: number; typicalWeek: number; worstWeek: number };

/**
 * Per video and per clinic-week (5 videos). Typical: one inspection, clean.
 * Worst case the loop allows: three inspections, two rewrites (each with a
 * new narration) or one rewrite and one re-voice; the per-video cap
 * (DENTVID_INSPECT_USD_CAP) is the hard limit either way.
 */
export function inspectEstimate(model: string = CLAUDE.sonnet, videos = 5): InspectEstimate {
  const one = inspectionUsd(model) + TRANSCRIPT_USD;
  const typicalVideo = one;
  const worstVideo = 3 * one + 2 * REWRITE_USD;
  const first = inspectionUsd(model, false) - inspectionUsd(model);
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return { perInspection: r(one), typicalVideo: r(typicalVideo), worstVideo: r(worstVideo), typicalWeek: r(videos * typicalVideo + first), worstWeek: r(videos * worstVideo + first) };
}
