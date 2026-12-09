import { CLAUDE, isClaudeModel, type ClaudeEffort } from "../../lib/claude-chat.js";
import { isBannedModel } from "../../lib/model-policy.js";
import { llmProvider } from "../../lib/text-llm.js";

/**
 * Settings of the post-render inspector (docs/VIDEO_INSPECTOR.md).
 *
 *   DENTVID_INSPECT                shadow (default) | on | off
 *                                    shadow  every render is inspected, the findings and the spend
 *                                            are logged and the owner gets a digest; nothing is
 *                                            held, repaired or re-voiced: deliveries are unchanged
 *                                    on      the gate: repair, or hold with an owner alert
 *                                            ("enforce" is accepted as the same)
 *                                    off     nothing is inspected
 *   DENTVID_SCRIBE_USD_PER_HOUR    what an hour of ElevenLabs Speech-to-Text is counted at (default 0.40)
 *   DENTVID_INSPECT_MODEL          a Claude model id (default claude-sonnet-5-5, the reviewers' model)
 *   DENTVID_INSPECT_EFFORT         low | medium | high (default) | xhigh | max
 *   DENTVID_INSPECT_ROUNDS         repair rounds per video, 0..2 (default 2; 2 is the hard ceiling)
 *   DENTVID_INSPECT_USD_CAP        hard spend cap per video, USD (default 0.90)
 *   DENTVID_INSPECT_FRAMES         most frames shown to the model (default 24)
 *   DENTVID_INSPECT_FRAME_PX       long side of a frame, px (default 960)
 *   DENTVID_INSPECT_TRANSCRIPT     required (default) | optional: without a transcript of the
 *                                  final audio the narration is unchecked, and unchecked is not clean
 *
 * The inspector is Claude-only (owner decision 2026-12-09). When text is
 * switched away from Anthropic (LLM_PROVIDER=openai) it does not call
 * Anthropic and cannot run: every video is then held, never passed unchecked.
 */
export type InspectMode = "on" | "shadow" | "off";
export type InspectConfig = {
  mode: InspectMode;
  /** False when Anthropic must not be called (LLM_PROVIDER=openai). */
  anthropicAllowed: boolean;
  model: string;
  effort: ClaudeEffort;
  maxRounds: number;
  /** Paid re-voices per video (ElevenLabs). */
  maxRevoices: number;
  usdCap: number;
  maxFrames: number;
  frameEverySec: number;
  framePx: number;
  transcriptRequired: boolean;
  /** What an hour of paid transcription (ElevenLabs Scribe) is counted at, USD. */
  scribeUsdPerHour: number;
};

type Env = Record<string, string | undefined>;

export const INSPECT_DEFAULT_MODEL = CLAUDE.sonnet;
export const MAX_REPAIR_ROUNDS = 2;
export const MAX_REVOICES = 1;
export const DEFAULT_USD_CAP = 0.9;
const EFFORTS: readonly string[] = ["low", "medium", "high", "xhigh", "max"];

function num(v: string | undefined, fallback: number, min: number, max: number): number {
  const n = Number(v);
  return v !== undefined && v.trim() !== "" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/** The model the inspector may use: a Claude id that is not ruled out, else the default. */
export function inspectModel(asked: string | undefined, warn?: (msg: string) => void): string {
  const m = asked?.trim();
  if (!m) return INSPECT_DEFAULT_MODEL;
  if (!isClaudeModel(m) || isBannedModel(m)) {
    warn?.(`DENTVID_INSPECT_MODEL="${m}" is not a model the inspector may use; using ${INSPECT_DEFAULT_MODEL}`);
    return INSPECT_DEFAULT_MODEL;
  }
  return m;
}

/**
 * Holding videos is an explicit opt-in: unset (or anything unknown) is shadow,
 * so a deploy without the variable can never change what a clinic receives.
 */
export function inspectMode(env: Env = process.env): InspectMode {
  const v = env.DENTVID_INSPECT?.trim().toLowerCase();
  return v === "off" ? "off" : v === "on" || v === "enforce" ? "on" : "shadow";
}

/**
 * ElevenLabs Speech-to-Text, per hour of audio. The API pricing page lists
 * Scribe v2 at $0.20 an hour (https://elevenlabs.io/pricing/api, read
 * 2026-12-09) and does not list scribe_v1, the model steps/transcribe.ts asks
 * for by default; counted at twice the listed price so the cap errs high.
 * A 30-second video is $0.0033 at this rate.
 */
export const DEFAULT_SCRIBE_USD_PER_HOUR = 0.4;

/**
 * What the spend guard reserves per inspected video (spend-guard.ts): nothing
 * when the inspector is off or cannot call Anthropic, one inspection with its
 * transcript in shadow mode, and the whole per-video cap when it is on,
 * because the cap is the worst case the repair loop can reach (three
 * inspections, two rewrites each with a new narration).
 */
export function inspectorReservePerVideoUsd(env: Env = process.env): number {
  const cfg = inspectConfig(env);
  if (cfg.mode === "off" || !cfg.anthropicAllowed) return 0;
  return cfg.mode === "on" ? cfg.usdCap : SHADOW_RESERVE_USD;
}
/** One inspection (about $0.08) and its transcript, rounded up. */
export const SHADOW_RESERVE_USD = 0.1;

export function inspectConfig(env: Env = process.env, warn?: (msg: string) => void): InspectConfig {
  const mode = inspectMode(env);
  const effortIn = env.DENTVID_INSPECT_EFFORT?.trim().toLowerCase();
  return {
    mode,
    anthropicAllowed: llmProvider(env) === "anthropic",
    model: inspectModel(env.DENTVID_INSPECT_MODEL, warn),
    effort: effortIn && EFFORTS.includes(effortIn) ? (effortIn as ClaudeEffort) : "high",
    maxRounds: Math.round(num(env.DENTVID_INSPECT_ROUNDS, MAX_REPAIR_ROUNDS, 0, MAX_REPAIR_ROUNDS)),
    maxRevoices: MAX_REVOICES,
    usdCap: num(env.DENTVID_INSPECT_USD_CAP, DEFAULT_USD_CAP, 0, 5),
    maxFrames: Math.round(num(env.DENTVID_INSPECT_FRAMES, 24, 4, 40)),
    frameEverySec: 1.5,
    framePx: Math.round(num(env.DENTVID_INSPECT_FRAME_PX, 960, 480, 1568)),
    transcriptRequired: env.DENTVID_INSPECT_TRANSCRIPT?.trim().toLowerCase() !== "optional",
    scribeUsdPerHour: num(env.DENTVID_SCRIBE_USD_PER_HOUR, DEFAULT_SCRIBE_USD_PER_HOUR, 0, 10),
  };
}
