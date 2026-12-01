import { logger } from "../logger.js";
import type { Counter, GuardStore } from "../dentvid/spend-guard.js";

/**
 * Spend guard for ClipForge's text calls (moment selection), in the style of
 * dentvid/spend-guard.ts: every call is estimated BEFORE it is made, the
 * estimate must fit under a per-job cap, and it is reserved in the same Redis
 * store against a global daily cap and a per-user daily cap. All-or-nothing,
 * fail-closed: no store, a store error or any cap over means no paid call.
 *
 * A refusal never fails the job: selection falls back to the deterministic
 * heuristic (steps/moment-rules.ts heuristicMoments), so the user still gets
 * clips and only the selection quality drops.
 *
 *   CLIPFORGE_SELECT_JOB_USD     per job, default 0.25
 *   CLIPFORGE_LLM_DAILY_USD      all users, per UTC day, default 25
 *   CLIPFORGE_USER_DAILY_USD     one user, per UTC day, default 1.50
 *   CLIPFORGE_PAUSE_LLM=1        kill switch: heuristic only
 */

/** USD per million tokens, input / output. Unknown models get the dearest current rate. */
export const PRICES: Record<string, { in: number; out: number }> = {
  "claude-opus-5-5": { in: 4, out: 20 },
  "claude-sonnet-5-5": { in: 2, out: 10 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5 },
  "gpt-4o-mini": { in: 0.15, out: 0.6 },
  "gpt-4o": { in: 2.5, out: 10 },
};
const UNKNOWN_PRICE = { in: 5, out: 25 };
export const priceOf = (model: string) => PRICES[model] ?? UNKNOWN_PRICE;

/** A conservative token count: ~3.2 characters per token (text with timestamps and digits runs dense). */
export const tokensFor = (chars: number) => Math.ceil(chars / 3.2);

/**
 * Expected output: the JSON for the candidates (about 170 tokens each) plus
 * thinking at medium effort, which on a transcript-length prompt was budgeted
 * at 4000 tokens. Doubled for the estimate, like the DentVideo defaults
 * ("about twice what was measured"), and never above the adapter's max_tokens.
 */
export function expectedOutputTokens(candidates: number): number {
  return Math.min(16_000, 2 * (candidates * 170 + 4000));
}

export function estimateUsd(model: string, promptChars: number, candidates: number): number {
  const p = priceOf(model);
  const usd = (tokensFor(promptChars) * p.in + expectedOutputTokens(candidates) * p.out) / 1e6;
  return Math.round(usd * 10000) / 10000;
}

/** Real cost from the reply's usage (chat-completions shape, as lib/claude-chat.ts returns it). */
export function actualUsd(model: string, usage?: { prompt_tokens?: number; completion_tokens?: number } | null): number {
  const p = priceOf(model);
  return ((usage?.prompt_tokens ?? 0) * p.in + (usage?.completion_tokens ?? 0) * p.out) / 1e6;
}

type Env = Record<string, string | undefined>;
const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && v !== undefined && v !== "" ? n : d;
};

export type ClipSpendConfig = { paused: boolean; jobUsd: number; dailyUsd: number; userDailyUsd: number };

export function clipSpendConfig(env: Env = process.env): ClipSpendConfig {
  return {
    paused: env.CLIPFORGE_PAUSE_LLM === "1" || env.CLIPFORGE_PAUSE_LLM === "true",
    jobUsd: num(env.CLIPFORGE_SELECT_JOB_USD, 0.25),
    dailyUsd: num(env.CLIPFORGE_LLM_DAILY_USD, 25),
    userDailyUsd: num(env.CLIPFORGE_USER_DAILY_USD, 1.5),
  };
}

const cents = (usd: number) => Math.max(1, Math.ceil(usd * 100));
const DAY = 86400;

export function clipCounters(userId: string, usd: number, cfg: ClipSpendConfig, now = new Date()): Counter[] {
  const day = now.toISOString().slice(0, 10);
  const c = cents(usd);
  return [
    { key: `cf:spend:usd:day:${day}`, by: c, cap: Math.round(cfg.dailyUsd * 100), ttlSec: 3 * DAY, reason: "global_daily_usd" },
    { key: `cf:spend:usd:user:${userId}:${day}`, by: c, cap: Math.round(cfg.userDailyUsd * 100), ttlSec: 2 * DAY, reason: "clinic_daily_usd" },
  ];
}

export type ClipSpendDecision = { ok: true; usd: number } | { ok: false; reason: "paused" | "job_cap" | "store_unavailable" | "global_daily_usd" | "user_daily_usd"; usd: number };

let store: GuardStore | null = null;

/** Wired once at start (index.ts) with the worker's Redis store. Tests pass their own. */
export function configureClipSpend(s: GuardStore | null): void {
  store = s;
}

/** Reserve `usd` for one call. Fail-closed. */
export async function reserveClipSpend(
  userId: string,
  usd: number,
  opts: { env?: Env; store?: GuardStore | null; now?: Date } = {},
): Promise<ClipSpendDecision> {
  const cfg = clipSpendConfig(opts.env);
  if (cfg.paused) return { ok: false, reason: "paused", usd };
  if (usd > cfg.jobUsd) return { ok: false, reason: "job_cap", usd };
  const s = opts.store === undefined ? store : opts.store;
  if (!s) return { ok: false, reason: "store_unavailable", usd };
  try {
    const over = await s.reserve(clipCounters(userId, usd, cfg, opts.now));
    if (over === -1) return { ok: true, usd };
    return { ok: false, reason: over === 0 ? "global_daily_usd" : "user_daily_usd", usd };
  } catch (e) {
    logger.warn({ err: (e as Error).message }, "clipforge spend store unavailable — no paid call");
    return { ok: false, reason: "store_unavailable", usd };
  }
}

/** Metering of what was actually spent (never a cap). Best effort. */
export async function meterClipSpend(usd: number, opts: { store?: GuardStore | null; now?: Date } = {}): Promise<void> {
  const s = opts.store === undefined ? store : opts.store;
  if (!s?.add) return;
  const day = (opts.now ?? new Date()).toISOString().slice(0, 10);
  await s.add(`cf:spend:actual:millicents:${day}`, Math.round(usd * 100_000), 40 * DAY).catch(() => {});
}
