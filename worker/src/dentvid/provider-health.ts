import { narrationsPerWeekFor } from "./entitlements.js";
import { cleanError, type OpsStore } from "./ops-alert.js";
import { providerRefused } from "./retry.js";
import { CHARS_PER_VIDEO_ESTIMATE, ELEVEN_BASE } from "../dental/elevenlabs.js";
import { llmProvider } from "../lib/text-llm.js";
import { isAnthropicError } from "../lib/claude-chat.js";

/**
 * Are the AI providers able to work right now? Checked before a week spends
 * anything (jobs.ts makeWeek) and once a day (index.ts, with the digest),
 * using only free endpoints: no tokens, no audio.
 *
 *   Anthropic   GET /v1/models: free. The text provider (scripts, reviews;
 *               lib/text-llm.ts). Catches a revoked or wrong key. Running out
 *               of credit does not show there, so a refusal seen on a real
 *               call ("credit balance is too low") is remembered in Redis for
 *               a few hours (`noteProviderRefused`) and the next weeks stop
 *               before spending until a week succeeds again
 *               (`clearProviderDown`).
 *   ElevenLabs  GET /v1/user/subscription: free. Narration (the only voice
 *               since 2026-12-01, no fallback) and the transcription
 *               fallback. Catches a bad key and a used-up character quota;
 *               a refusal on a real call is remembered the same way.
 *
 * OpenAI is no longer probed (owner decision 2026-12-01: no OpenAI spend).
 * "OpenAI" stays a Provider name only for text with LLM_PROVIDER=openai,
 * which production does not use.
 *
 * A network error or a provider 5xx is "unknown", never a refusal: a free
 * probe that cannot answer must not hold up a clinic's week.
 */

export type Provider = "Anthropic" | "OpenAI" | "ElevenLabs";
export type ProbeResult = { state: "ok" } | { state: "refused"; reason: string } | { state: "unknown"; reason: string };

type Env = Record<string, string | undefined>;
type Fetch = typeof fetch;

export const PROVIDER_DOWN_KEY = (p: Provider) => `dv:ops:provider-down:${p.toLowerCase()}`;
/** How long a refusal seen on a real call is kept at most (a successful week or a passing free check clears it sooner). */
export const PROVIDER_DOWN_TTL_SEC = 6 * 3600;
/**
 * A remembered refusal older than this is checked again with the free endpoint (R2): when the key
 * works again it is cleared, so a topped-up account or a fixed key does not hold every week for
 * the rest of the 6 hours. Younger, it is trusted without a call.
 */
export const PROVIDER_RECHECK_MS = 15 * 60_000;

/** The stored refusal: when it was seen and why. A value from before this format reads as old (re-checked). */
function readRefusal(raw: string): { at: number; reason: string } {
  try {
    const v = JSON.parse(raw) as { at?: unknown; reason?: unknown };
    if (v && typeof v.reason === "string") return { at: typeof v.at === "string" ? Date.parse(v.at) || 0 : 0, reason: v.reason };
  } catch {
    // the old plain-text format
  }
  return { at: 0, reason: raw };
}
const PROBE_TIMEOUT_MS = 10_000;

/** A real call was refused for a reason on our side (out of credit, bad key): remember it. Never throws. */
export async function noteProviderRefused(store: OpsStore | null, provider: Provider, err: unknown): Promise<void> {
  if (!store || !providerRefused(err)) return;
  await store.set(PROVIDER_DOWN_KEY(provider), JSON.stringify({ at: new Date().toISOString(), reason: cleanError(err) }), PROVIDER_DOWN_TTL_SEC).catch(() => {});
}

/** A week was made: the provider works again. Never throws. */
export async function clearProviderDown(store: OpsStore | null, provider: Provider): Promise<void> {
  if (!store) return;
  await store.del(PROVIDER_DOWN_KEY(provider)).catch(() => {});
}

async function getJson(fetchImpl: Fetch, url: string, headers: Record<string, string>): Promise<{ status: number; body: unknown } | { error: string }> {
  try {
    const res = await fetchImpl(url, { method: "GET", headers, signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
    const body = await res.json().catch(() => null);
    return { status: res.status, body };
  } catch (e) {
    return { error: (e as Error).message || "network error" };
  }
}

const errCode = (body: unknown): string => {
  const e = (body as { error?: { code?: unknown; type?: unknown; message?: unknown } | null } | null)?.error;
  return [e?.code, e?.type, e?.message].filter((x) => typeof x === "string").join(" ");
};

/** Anthropic, free: list models with the worker's key. */
export async function probeAnthropic(env: Env = process.env, fetchImpl: Fetch = fetch): Promise<ProbeResult> {
  const key = env.ANTHROPIC_API_KEY?.trim();
  if (!key) return { state: "refused", reason: "ANTHROPIC_API_KEY is not set" };
  const r = await getJson(fetchImpl, "https://api.anthropic.com/v1/models", { "x-api-key": key, "anthropic-version": "2023-06-01" });
  if ("error" in r) return { state: "unknown", reason: r.error };
  if (r.status >= 200 && r.status < 300) return { state: "ok" };
  const code = errCode(r.body);
  if (r.status === 401 || r.status === 403) return { state: "refused", reason: `HTTP ${r.status}${code ? ` ${code}` : ""} (API key or account)` };
  if (/billing_error|credit balance/i.test(code)) return { state: "refused", reason: `HTTP ${r.status} ${code}` };
  return { state: "unknown", reason: `HTTP ${r.status}${code ? ` ${code}` : ""}` };
}

/**
 * Words only Anthropic's refusals use: its out-of-credit message, its key
 * header, its error types, and the Claude adapter's stop errors.
 */
const ANTHROPIC_REFUSAL = /credit balance is too low|x-api-key|authentication_error|billing_error|claude (declined the request|reply cut off|returned no text|context window)/i;

/** ElevenLabs' own words: its error prefixes (dental/elevenlabs.ts, steps/transcribe.ts, remotion/voiceover.ts) and its quota status. */
const ELEVEN_ERROR = /elevenlabs|quota_exceeded/i;

/**
 * Which provider a failed call came from. An error from the Anthropic SDK or
 * the Claude adapter, or one tagged `provider`, is that provider's.
 * Mid-week the per-video errors reach jobs.ts only as text and come back as a
 * plain Error ("zero usable videos, the AI provider refused (...)"), so the
 * message is read too: Anthropic's own refusal words mean Anthropic,
 * ElevenLabs' mean ElevenLabs. Anything else is the text provider's.
 */
export function providerOfError(e: unknown, env: Env = process.env): Provider {
  if (isAnthropicError(e)) return "Anthropic";
  const tagged = (e as { provider?: unknown } | null)?.provider;
  if (tagged === "Anthropic" || tagged === "OpenAI" || tagged === "ElevenLabs") return tagged;
  const msg = `${(e as Error | null)?.message ?? ""}`;
  if (llmProvider(env) === "anthropic" && ANTHROPIC_REFUSAL.test(msg)) return "Anthropic";
  if (ELEVEN_ERROR.test(msg)) return "ElevenLabs";
  return llmProvider(env) === "anthropic" ? "Anthropic" : "OpenAI";
}

/** The providers a week needs before it may spend: the text provider and ElevenLabs for the voice. */
export function weekProviders(env: Env = process.env): Provider[] {
  return [llmProvider(env) === "anthropic" ? "Anthropic" : "OpenAI", "ElevenLabs"];
}

/** ElevenLabs, free: the key works and characters are left on the plan. */
export async function probeElevenLabs(env: Env = process.env, fetchImpl: Fetch = fetch): Promise<ProbeResult> {
  const key = env.ELEVENLABS_API_KEY?.trim();
  if (!key) return { state: "refused", reason: "ELEVENLABS_API_KEY is not set" };
  const r = await getJson(fetchImpl, `${ELEVEN_BASE}/user/subscription`, { "xi-api-key": key });
  if ("error" in r) return { state: "unknown", reason: r.error };
  if (r.status === 401 || r.status === 403) return { state: "refused", reason: `HTTP ${r.status} (API key)` };
  if (r.status < 200 || r.status >= 300) return { state: "unknown", reason: `HTTP ${r.status}` };
  const b = (r.body ?? {}) as { character_count?: unknown; character_limit?: unknown };
  const used = Number(b.character_count);
  const limit = Number(b.character_limit);
  if (Number.isFinite(used) && Number.isFinite(limit) && limit > 0 && used >= limit) return { state: "refused", reason: `character quota used up (${used} of ${limit})` };
  return { state: "ok" };
}

/** The ElevenLabs plan's characters this period (GET /v1/user/subscription, free). */
export type ElevenQuota = { used: number; limit: number; resetsAt: Date | null };

/** The plan's character count and limit, or null when the key is missing or the answer unusable. */
export async function elevenQuota(env: Env = process.env, fetchImpl: Fetch = fetch): Promise<ElevenQuota | null> {
  const key = env.ELEVENLABS_API_KEY?.trim();
  if (!key) return null;
  const r = await getJson(fetchImpl, `${ELEVEN_BASE}/user/subscription`, { "xi-api-key": key });
  if ("error" in r || r.status < 200 || r.status >= 300) return null;
  const b = (r.body ?? {}) as { character_count?: unknown; character_limit?: unknown; next_character_count_reset_unix?: unknown };
  const used = Number(b.character_count);
  const limit = Number(b.character_limit);
  if (!Number.isFinite(used) || !Number.isFinite(limit) || limit <= 0) return null;
  const reset = Number(b.next_character_count_reset_unix);
  return { used, limit, resetsAt: Number.isFinite(reset) && reset > 0 ? new Date(reset * 1000) : null };
}

const WEEK_MS = 7 * 86_400_000;
/** Mondays in a month, on average (52 / 12). */
export const WEEKS_PER_MONTH = 52 / 12;

export type TtsShortfall = {
  /** Characters left on the plan now. */
  left: number;
  /** Characters the paying clinics' weeks need until the plan resets. */
  need: number;
  /** Weekly batches before the reset (at least the next one). */
  weeks: number;
  /** Characters one weekly batch needs (every paying clinic's five narrations). */
  perBatch: number;
  /** Starter clinics (5 narrations a week) the plan's full monthly limit carries (every week of a month). */
  clinicsPerMonth: number;
  /** Practice clinics (14 narrations a week: 7 videos, each also in a second language) the limit carries. */
  practiceClinicsPerMonth: number;
  /** Narrations one weekly batch needs (every paying clinic's, by plan). */
  narrationsPerWeek: number;
  /** The characters left do not cover even the next weekly batch: weeks will fail. */
  urgent: boolean;
};

/**
 * Will the ElevenLabs characters last? Narration has no fallback provider
 * (docs/TTS.md): when the plan's characters run out, every week video fails
 * until the reset, and the free check (probeElevenLabs) only says so once
 * the quota is already used up. This looks ahead: the paying clinics' weekly
 * batches until the plan resets, at `charsPerVideo` per narration
 * (DENTVID_TTS_CHARS_PER_VIDEO, the spend guard's estimate). Null when the
 * characters left cover them, or when there is nothing to judge.
 *
 * It counts one credit of the plan per character, on purpose: ElevenLabs
 * billed 0.44 a character in the paid eval of 2026-12-06 (elevenlabs.ts
 * ELEVEN_CREDITS_PER_CHAR, KM-149), so this warns earlier than it must. An
 * early warning costs an email; a late one costs failed week videos.
 */
export function ttsShortfall(
  q: ElevenQuota,
  payingClinics: number,
  now: Date,
  charsPerVideo: number,
  videosPerWeek: number,
  /**
   * Narrations the paying clinics' weekly batch needs, by plan (Starter 5, Practice 14:
   * entitlements.ts narrationsPerWeekFor). Unset: every clinic at `videosPerWeek`, as before.
   */
  narrationsPerWeek?: number,
): TtsShortfall | null {
  if (!(payingClinics > 0) || !(charsPerVideo > 0) || !(videosPerWeek > 0)) return null;
  const narrations = narrationsPerWeek !== undefined && narrationsPerWeek > 0 ? narrationsPerWeek : payingClinics * videosPerWeek;
  const left = Math.max(0, q.limit - q.used);
  const untilReset = q.resetsAt ? q.resetsAt.getTime() - now.getTime() : 0;
  const weeks = Math.max(1, Math.ceil(untilReset / WEEK_MS));
  const perBatch = narrations * charsPerVideo;
  const need = perBatch * weeks;
  const clinicsPerMonth = Math.floor(q.limit / (videosPerWeek * charsPerVideo * WEEKS_PER_MONTH));
  const practiceClinicsPerMonth = Math.floor(q.limit / (narrationsPerWeekFor("practice") * charsPerVideo * WEEKS_PER_MONTH));
  // The plan's monthly limit must carry the whole weekly batch, every week of a month.
  const carried = Math.floor(q.limit / (charsPerVideo * WEEKS_PER_MONTH));
  if (left >= need && carried >= narrations) return null;
  return { left, need, weeks, perBatch, clinicsPerMonth, practiceClinicsPerMonth, narrationsPerWeek: narrations, urgent: left < perBatch };
}

export type Preflight = { ok: true } | { ok: false; provider: Provider; reason: string };

/**
 * Before a week spends anything: are the text provider (scripts, reviews)
 * and ElevenLabs (narration) able to work? For each, a refusal remembered
 * from a real call, else the free key check.
 */
export async function preflight(store: OpsStore | null, env: Env = process.env, fetchImpl: Fetch = fetch, now: () => Date = () => new Date()): Promise<Preflight> {
  for (const provider of weekProviders(env)) {
    const one = await checkProvider(provider, store, env, fetchImpl, now);
    if (!one.ok) return one;
  }
  return { ok: true };
}

/**
 * One provider: a refusal remembered from a real call in the last PROVIDER_RECHECK_MS, else its
 * free key check. An older remembered refusal is checked again: "ok" clears it, a refusal or no
 * answer keeps it (the OpenAI test seam has no free check, so its memory stays until it expires).
 */
async function checkProvider(provider: Provider, store: OpsStore | null, env: Env, fetchImpl: Fetch, now: () => Date = () => new Date()): Promise<Preflight> {
  const raw = store ? await store.get(PROVIDER_DOWN_KEY(provider)).catch(() => null) : null;
  const remembered = raw ? readRefusal(raw) : null;
  const hasProbe = provider === "Anthropic" || provider === "ElevenLabs";
  if (remembered && (!hasProbe || now().getTime() - remembered.at < PROVIDER_RECHECK_MS)) return { ok: false, provider, reason: `refused on a recent call: ${remembered.reason}` };
  const probe: ProbeResult =
    provider === "Anthropic" ? await probeAnthropic(env, fetchImpl) : provider === "ElevenLabs" ? await probeElevenLabs(env, fetchImpl) : { state: "ok" };
  if (probe.state === "refused") return { ok: false, provider, reason: probe.reason };
  if (remembered) {
    if (probe.state === "unknown") return { ok: false, provider, reason: `refused on a recent call: ${remembered.reason} (the free check could not answer: ${probe.reason})` };
    // The free check passes again: the refusal is over (a real call that is refused again writes it back).
    await clearProviderDown(store, provider);
  }
  return { ok: true };
}

/** The daily check: every provider in use, free endpoints only. The refusals, for the owner. */
export async function dailyProviderCheck(store: OpsStore | null, env: Env = process.env, fetchImpl: Fetch = fetch): Promise<{ provider: Provider; reason: string; fallback: boolean }[]> {
  const out: { provider: Provider; reason: string; fallback: boolean }[] = [];
  for (const provider of weekProviders(env)) {
    const one = await checkProvider(provider, store, env, fetchImpl);
    if (!one.ok) out.push({ provider, reason: one.reason, fallback: false });
  }
  return out;
}

/**
 * The daily look-ahead (worker index.ts, with the digest): the plan's
 * characters against the paying clinics' weeks until it resets. The alert's
 * fields when short, null when fine or when either number is unknown (a
 * failed count or check is not a shortage; probeElevenLabs still reports a
 * quota already used up).
 */
export async function dailyTtsQuotaCheck(deps: {
  payingClinics: () => Promise<number>;
  videosPerWeek: number;
  /** The weekly batch's narrations by plan (jobs.ts countWeeklyNarrations). Unset or failing: clinics × videosPerWeek. */
  narrationsPerWeek?: () => Promise<number>;
  env?: Env;
  fetchImpl?: Fetch;
  now?: Date;
}) {
  const env = deps.env ?? process.env;
  const q = await elevenQuota(env, deps.fetchImpl ?? fetch);
  if (!q) return null;
  const payingClinics = await deps.payingClinics();
  const perVideo = Number(env.DENTVID_TTS_CHARS_PER_VIDEO);
  const charsPerVideo = Number.isFinite(perVideo) && perVideo > 0 ? perVideo : CHARS_PER_VIDEO_ESTIMATE;
  const narrations = deps.narrationsPerWeek ? await deps.narrationsPerWeek().catch(() => undefined) : undefined;
  const s = ttsShortfall(q, payingClinics, deps.now ?? new Date(), charsPerVideo, deps.videosPerWeek, narrations);
  if (!s) return null;
  return { ...s, limit: q.limit, payingClinics, resetsAt: q.resetsAt ? q.resetsAt.toISOString().slice(0, 10) : null };
}
