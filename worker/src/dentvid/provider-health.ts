import { cleanError, type OpsStore } from "./ops-alert.js";
import { providerRefused } from "./retry.js";
import { ELEVEN_BASE } from "../dental/elevenlabs.js";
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
/** How long a refusal seen on a real call stops new weeks before they spend (a successful week clears it sooner). */
export const PROVIDER_DOWN_TTL_SEC = 6 * 3600;
const PROBE_TIMEOUT_MS = 10_000;

/** A real call was refused for a reason on our side (out of credit, bad key): remember it. Never throws. */
export async function noteProviderRefused(store: OpsStore | null, provider: Provider, err: unknown): Promise<void> {
  if (!store || !providerRefused(err)) return;
  await store.set(PROVIDER_DOWN_KEY(provider), cleanError(err), PROVIDER_DOWN_TTL_SEC).catch(() => {});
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

export type Preflight = { ok: true } | { ok: false; provider: Provider; reason: string };

/**
 * Before a week spends anything: are the text provider (scripts, reviews)
 * and ElevenLabs (narration) able to work? For each, a refusal remembered
 * from a real call, else the free key check.
 */
export async function preflight(store: OpsStore | null, env: Env = process.env, fetchImpl: Fetch = fetch): Promise<Preflight> {
  for (const provider of weekProviders(env)) {
    const one = await checkProvider(provider, store, env, fetchImpl);
    if (!one.ok) return one;
  }
  return { ok: true };
}

/** One provider: a refusal remembered from a real call, else its free key check (none for the OpenAI test seam). */
async function checkProvider(provider: Provider, store: OpsStore | null, env: Env, fetchImpl: Fetch): Promise<Preflight> {
  const remembered = store ? await store.get(PROVIDER_DOWN_KEY(provider)).catch(() => null) : null;
  if (remembered) return { ok: false, provider, reason: `refused on a recent call: ${remembered}` };
  const probe: ProbeResult =
    provider === "Anthropic" ? await probeAnthropic(env, fetchImpl) : provider === "ElevenLabs" ? await probeElevenLabs(env, fetchImpl) : { state: "ok" };
  if (probe.state === "refused") return { ok: false, provider, reason: probe.reason };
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
