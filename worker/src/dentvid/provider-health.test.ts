import { describe, expect, it, vi } from "vitest";
import { MemoryOpsStore } from "./ops-alert.js";
import Anthropic from "@anthropic-ai/sdk";
import { PROVIDER_DOWN_KEY, clearProviderDown, dailyProviderCheck, noteProviderRefused, preflight, probeAnthropic, probeElevenLabs, providerOfError, weekProviders } from "./provider-health.js";

// No network: every provider answer is a fake fetch. Only free endpoints are ever asked for.
const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
const ENV = { ANTHROPIC_API_KEY: "ak-test", ELEVENLABS_API_KEY: "el-test" };
const ok = (u: string) => (u.includes("elevenlabs") ? new Response(JSON.stringify({ character_count: 10, character_limit: 100_000 }), { status: 200 }) : new Response("{}", { status: 200 }));

describe("provider pre-flight (free endpoints only, no OpenAI)", () => {
  it("never asks OpenAI: a week checks Anthropic and ElevenLabs only", async () => {
    const f = vi.fn(async (u: string) => ok(u));
    expect(await preflight(null, ENV, f as never)).toEqual({ ok: true });
    const hosts = f.mock.calls.map((c) => new URL(c[0]).host);
    expect(hosts).toEqual(["api.anthropic.com", "api.elevenlabs.io"]);
    for (const [, init] of f.mock.calls as unknown as [string, RequestInit][]) expect(init.method).toBe("GET");
  });

  it("a refusal seen on a real call is remembered and blocks the next week before it spends", async () => {
    const store = new MemoryOpsStore();
    const err = new Error('elevenlabs tts failed (401): {"detail":{"status":"quota_exceeded","message":"This request exceeds your quota"}}');
    expect(providerOfError(err, ENV)).toBe("ElevenLabs");
    await noteProviderRefused(store, "ElevenLabs", err);
    const f = vi.fn(async (u: string) => ok(u));
    const r = await preflight(store, ENV, f as never);
    expect(r).toMatchObject({ ok: false, provider: "ElevenLabs", reason: expect.stringMatching(/recent call/) });
    await clearProviderDown(store, "ElevenLabs");
    expect(await preflight(store, ENV, f as never)).toEqual({ ok: true });
  });

  it("a passing error (rate limit, timeout) is not remembered", async () => {
    const store = new MemoryOpsStore();
    await noteProviderRefused(store, "ElevenLabs", Object.assign(new Error("elevenlabs tts failed (429): too_many_concurrent_requests"), { status: 429 }));
    expect(await store.get(PROVIDER_DOWN_KEY("ElevenLabs"))).toBeNull();
  });

  it("ElevenLabs: a missing key, a bad key or used-up characters is a refusal that stops the week (no fallback voice)", async () => {
    expect((await probeElevenLabs({}, answer(200, {}) as never)).state).toBe("refused");
    const on = { ELEVENLABS_API_KEY: "k" };
    const used = answer(200, { character_count: 100_000, character_limit: 100_000 });
    expect((await probeElevenLabs(on, used as never)).state).toBe("refused");
    expect((used.mock.calls[0] as unknown as [string])[0]).toBe("https://api.elevenlabs.io/v1/user/subscription");
    expect((await probeElevenLabs(on, answer(401, {}) as never)).state).toBe("refused");
    expect((await probeElevenLabs(on, answer(200, { character_count: 10, character_limit: 100_000 }) as never)).state).toBe("ok");
    expect((await probeElevenLabs(on, answer(503, {}) as never)).state).toBe("unknown");
    const quota = (async (u: string) => (u.includes("elevenlabs") ? new Response(JSON.stringify({ character_count: 5, character_limit: 5 }), { status: 200 }) : new Response("{}", { status: 200 }))) as never;
    expect(await preflight(null, ENV, quota)).toMatchObject({ ok: false, provider: "ElevenLabs" });
    const found = await dailyProviderCheck(null, ENV, quota);
    expect(found).toEqual([{ provider: "ElevenLabs", reason: expect.stringMatching(/quota used up/), fallback: false }]);
  });
});

describe("Anthropic, the text provider (lib/text-llm.ts)", () => {
  const BOTH = { ELEVENLABS_API_KEY: "el-test", ANTHROPIC_API_KEY: "ak-test" };
  const byHost = (anthropic: Response | Error, eleven: Response = new Response(JSON.stringify({ character_count: 1, character_limit: 10 }), { status: 200 })) =>
    vi.fn(async (u: string) => {
      if (u.includes("anthropic.com")) {
        if (anthropic instanceof Error) throw anthropic;
        return anthropic.clone();
      }
      return eleven.clone();
    });

  it("asks only GET /v1/models with the key header; 200 is fine", async () => {
    const f = answer(200, { data: [] });
    expect(await probeAnthropic(BOTH, f as never)).toEqual({ state: "ok" });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.anthropic.com/v1/models");
    expect(init.method).toBe("GET");
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe("ak-test");
  });

  it("a bad key, a refused account or a billing error is a refusal; a 5xx, 529 or no network is unknown", async () => {
    expect((await probeAnthropic(BOTH, answer(401, { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }) as never)).state).toBe("refused");
    expect((await probeAnthropic(BOTH, answer(403, { error: { type: "permission_error" } }) as never)).state).toBe("refused");
    expect((await probeAnthropic(BOTH, answer(402, { error: { type: "billing_error" } }) as never)).state).toBe("refused");
    expect((await probeAnthropic({}, answer(200, {}) as never)).state).toBe("refused");
    expect((await probeAnthropic(BOTH, answer(529, { error: { type: "overloaded_error" } }) as never)).state).toBe("unknown");
    expect((await probeAnthropic(BOTH, answer(500, {}) as never)).state).toBe("unknown");
    expect((await probeAnthropic(BOTH, vi.fn(async () => { throw new Error("fetch failed"); }) as never)).state).toBe("unknown");
  });

  it("a week needs Anthropic (text) and ElevenLabs (voice); OpenAI only for the test seam's text", () => {
    expect(weekProviders(BOTH)).toEqual(["Anthropic", "ElevenLabs"]);
    expect(weekProviders({})).toEqual(["Anthropic", "ElevenLabs"]);
    expect(weekProviders({ ...BOTH, LLM_PROVIDER: "openai" })).toEqual(["OpenAI", "ElevenLabs"]);
  });

  it("the pre-flight stops a week when the Anthropic key is refused, before any paid call", async () => {
    const f = byHost(new Response(JSON.stringify({ error: { type: "authentication_error" } }), { status: 401 }));
    expect(await preflight(null, BOTH, f as never)).toMatchObject({ ok: false, provider: "Anthropic" });
    expect(await preflight(null, { ...BOTH, LLM_PROVIDER: "openai" }, f as never)).toEqual({ ok: true });
    // Anthropic fine, ElevenLabs (the voice) refused: still stopped.
    const g = byHost(new Response("{}", { status: 200 }), new Response(JSON.stringify({ detail: { status: "invalid_api_key" } }), { status: 401 }));
    expect(await preflight(null, BOTH, g as never)).toMatchObject({ ok: false, provider: "ElevenLabs" });
  });

  it("an out-of-credit refusal on a real Claude call is remembered under Anthropic and blocks the next week", async () => {
    const store = new MemoryOpsStore();
    const err = new Anthropic.BadRequestError(400, { type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low to access the Anthropic API." } }, "Your credit balance is too low to access the Anthropic API.", new Headers());
    expect(providerOfError(err)).toBe("Anthropic");
    expect(providerOfError(new Error("narration failed on ElevenLabs after 2 tries: elevenlabs tts failed (429)"), BOTH)).toBe("ElevenLabs");
    await noteProviderRefused(store, providerOfError(err), err);
    expect(await store.get(PROVIDER_DOWN_KEY("Anthropic"))).not.toBeNull();
    const f = byHost(new Response("{}", { status: 200 }));
    expect(await preflight(store, BOTH, f as never)).toMatchObject({ ok: false, provider: "Anthropic", reason: expect.stringMatching(/recent call/) });
    expect(f).not.toHaveBeenCalled();
    const daily = await dailyProviderCheck(store, BOTH, f as never);
    expect(daily).toEqual([{ provider: "Anthropic", reason: expect.stringMatching(/recent call/), fallback: false }]);
    await clearProviderDown(store, "Anthropic");
    expect(await preflight(store, BOTH, f as never)).toEqual({ ok: true });
  });

  it("a refusal that reached jobs.ts only as text is Anthropic's by its words while text runs on Claude, OpenAI's after a rollback", () => {
    const claude = { LLM_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "k" };
    const rolledBack = { LLM_PROVIDER: "openai", ANTHROPIC_API_KEY: "k" };
    const midWeek = new Error('zero usable videos — the AI provider refused (3 technical failures; last: 400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API."}})');
    expect(providerOfError(midWeek, claude)).toBe("Anthropic");
    expect(providerOfError(new Error('401 {"type":"error","error":{"type":"authentication_error","message":"invalid x-api-key"}}'), claude)).toBe("Anthropic");
    expect(providerOfError(new Error("claude declined the request (claude-x)"), claude)).toBe("Anthropic");
    expect(providerOfError(Object.assign(new Error("whatever"), { provider: "Anthropic" }), {})).toBe("Anthropic");
    // ElevenLabs' refusals are ElevenLabs' (narration); anything unnamed is the text provider's.
    expect(providerOfError(new Error('elevenlabs tts failed (401): {"detail":{"status":"quota_exceeded"}}'), claude)).toBe("ElevenLabs");
    expect(providerOfError(new Error("Incorrect API key provided"), claude)).toBe("Anthropic");
    // After a rollback text is OpenAI's again: the words alone do not move it to Anthropic.
    expect(providerOfError(midWeek, rolledBack)).toBe("OpenAI");
  });

  it("an overloaded or rate-limited Claude call is not remembered", async () => {
    const store = new MemoryOpsStore();
    const err = new Anthropic.RateLimitError(429, { type: "error", error: { type: "rate_limit_error", message: "slow down" } }, "slow down", new Headers());
    await noteProviderRefused(store, "Anthropic", err);
    expect(await store.get(PROVIDER_DOWN_KEY("Anthropic"))).toBeNull();
  });
});
