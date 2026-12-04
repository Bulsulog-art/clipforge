import { describe, it, expect, vi, beforeEach } from "vitest";
import { DEFAULT_AGENT_MODEL, DEFAULT_REVIEW_MODEL, JUDGE_MODEL, ignoredModelOverrides, resolveEfforts, resolveJudge, resolveModels } from "./llm.js";
import { params } from "../lib/model-params.js";
import { resolveVoice, speakingTempo, voiceFor, voiceInstructions } from "./voice.js";

vi.mock("../steps/tts.js", () => ({ synthesizeSpeech: vi.fn() }));
vi.mock("fluent-ffmpeg", () => ({
  default: { ffprobe: (_f: string, cb: (e: null, d: { format: { duration: number } }) => void) => cb(null, { format: { duration: 12 } }) },
}));
const { synthesizeSpeech } = await import("../steps/tts.js");
const { prepareVoiceover } = await import("../remotion/voiceover.js");

describe("resolveModels", () => {
  it("keeps the Claude defaults when nothing is set (no Anthropic key needed to choose Claude)", () => {
    expect(resolveModels({})).toEqual({ agent: DEFAULT_AGENT_MODEL, review: DEFAULT_REVIEW_MODEL });
    expect(resolveModels({})).toEqual({ agent: "claude-sonnet-5-5", review: "claude-sonnet-5-5" });
  });

  it("takes env overrides, trimmed, and ignores blanks", () => {
    expect(resolveModels({ DENTVID_AGENT_MODEL: " claude-haiku-5-5 ", DENTVID_REVIEW_MODEL: "" })).toEqual({
      agent: "claude-haiku-5-5",
      review: DEFAULT_REVIEW_MODEL,
    });
    expect(resolveModels({ LLM_PROVIDER: "openai", DENTVID_REVIEW_MODEL: "gpt-5.4" }).review).toBe("gpt-5.4");
  });

  it("keeps the eval judge fixed, whatever the candidates are (the suite runs on the mocked OpenAI-shaped client)", () => {
    expect(JUDGE_MODEL).toBe("gpt-4o");
  });

  it("runs on Claude when an Anthropic key is set: Sonnet writes and reviews, Opus judges", () => {
    const env = { ANTHROPIC_API_KEY: "k" };
    expect(resolveModels(env)).toEqual({ agent: "claude-sonnet-5-5", review: "claude-sonnet-5-5" });
    expect(resolveJudge(env)).toBe("claude-opus-5-5");
    expect(resolveJudge({ ...env, DENTVID_AGENT_MODEL: "claude-haiku-5-5" })).toBe("claude-opus-5-5");
  });

  it("keeps the env overrides on Claude, and LLM_PROVIDER=openai rolls back to the OpenAI defaults", () => {
    expect(resolveModels({ ANTHROPIC_API_KEY: "k", DENTVID_AGENT_MODEL: "claude-haiku-5-5" })).toEqual({ agent: "claude-haiku-5-5", review: "claude-sonnet-5-5" });
    expect(resolveJudge({ ANTHROPIC_API_KEY: "k", DENTVID_JUDGE_MODEL: "claude-sonnet-5-5" })).toBe("claude-sonnet-5-5");
    expect(resolveModels({ ANTHROPIC_API_KEY: "k", LLM_PROVIDER: "openai" })).toEqual({ agent: "gpt-5.4-mini", review: "gpt-5.4" });
    expect(resolveJudge({ ANTHROPIC_API_KEY: "k", LLM_PROVIDER: "openai" })).toBe("gpt-4o");
  });
});

describe("an OpenAI id left in DENTVID_*_MODEL while text runs on Claude", () => {
  it("is ignored: the writers stay on Sonnet, the reviewers on Sonnet at high effort, the judge on Opus", () => {
    const env = { ANTHROPIC_API_KEY: "k", DENTVID_AGENT_MODEL: "gpt-5.4-mini", DENTVID_REVIEW_MODEL: "gpt-5.4", DENTVID_JUDGE_MODEL: "gpt-4o" };
    const m = resolveModels(env);
    expect(m).toEqual({ agent: "claude-sonnet-5-5", review: "claude-sonnet-5-5" });
    expect(resolveJudge(env)).toBe("claude-opus-5-5");
    // The reviewers' effort reaches Claude (before: gpt-5.4 gave "none", which the adapter turned into low).
    expect(params(m.review, 0.1, "high")).toEqual({ reasoning_effort: "high" });
    expect(ignoredModelOverrides(env)).toEqual(["DENTVID_AGENT_MODEL=gpt-5.4-mini", "DENTVID_REVIEW_MODEL=gpt-5.4", "DENTVID_JUDGE_MODEL=gpt-4o"]);
  });

  it("the old documented rollback (gpt-4o-mini / gpt-4o) is ignored on Claude, and honoured with LLM_PROVIDER=openai", () => {
    const old = { DENTVID_AGENT_MODEL: "gpt-4o-mini", DENTVID_REVIEW_MODEL: "gpt-4o" };
    expect(resolveModels({ ANTHROPIC_API_KEY: "k", ...old })).toEqual({ agent: "claude-sonnet-5-5", review: "claude-sonnet-5-5" });
    expect(resolveModels({ ANTHROPIC_API_KEY: "k", LLM_PROVIDER: "openai", ...old })).toEqual({ agent: "gpt-4o-mini", review: "gpt-4o" });
    expect(ignoredModelOverrides({ ANTHROPIC_API_KEY: "k", LLM_PROVIDER: "openai", ...old })).toEqual([]);
    expect(ignoredModelOverrides({ ANTHROPIC_API_KEY: "k" })).toEqual([]);
  });
});

describe("resolveEfforts", () => {
  it("writers at medium and reviewers at high unless the env says otherwise", () => {
    expect(resolveEfforts({})).toEqual({ agent: "medium", review: "high" });
    expect(resolveEfforts({ DENTVID_AGENT_EFFORT: " LOW ", DENTVID_REVIEW_EFFORT: "medium" })).toEqual({ agent: "low", review: "medium" });
    // Anything else (a typo, an OpenAI-only level) keeps the default.
    expect(resolveEfforts({ DENTVID_AGENT_EFFORT: "none", DENTVID_REVIEW_EFFORT: "max" })).toEqual({ agent: "medium", review: "high" });
  });
});

describe("model params", () => {
  it("sends temperature to the gpt-4 family", () => {
    expect(params("gpt-4o-mini", 0.7)).toEqual({ temperature: 0.7 });
    expect(params("gpt-4.1", 0.1)).toEqual({ temperature: 0.1 });
  });

  it("never sends a temperature to reasoning models that reject it", () => {
    expect(params("gpt-5.5", 0.7)).toEqual({ reasoning_effort: "none" });
    expect(params("gpt-5-mini", 0.7)).toEqual({ reasoning_effort: "minimal" });
    expect(params("gpt-6.1-sol", 0.7)).toEqual({ reasoning_effort: "low" });
  });

  it("sends Claude an effort and never a temperature", () => {
    expect(params("claude-sonnet-5-5", 0.7)).toEqual({ reasoning_effort: "medium" });
    expect(params("claude-sonnet-5-5", 0, "high")).toEqual({ reasoning_effort: "high" });
    expect(params("claude-haiku-5-5", 0.4)).toEqual({ reasoning_effort: "medium" });
  });

  it("leaves the OpenAI params alone when an effort is passed", () => {
    expect(params("gpt-5.4", 0.5, "high")).toEqual({ reasoning_effort: "none", temperature: 0.5 });
    expect(params("gpt-4o-mini", 0.4, "high")).toEqual({ temperature: 0.4 });
  });

  it("gpt-5.4 takes temperature with reasoning off", () => {
    expect(params("gpt-5.4-mini", 0.7)).toEqual({ reasoning_effort: "none", temperature: 0.7 });
  });
});

describe("resolveVoice", () => {
  it("is ElevenLabs for every language; the old OpenAI model settings are ignored", () => {
    expect(resolveVoice("tr", {})).toEqual({ eleven: { voiceId: "ZgndNiUCwSn9oAFrs6rJ", model: "eleven_multilingual_v2", normalize: true } });
    expect(resolveVoice("de", { DENTVID_TTS_MODEL: "gpt-4o-mini-tts", DENTVID_TTS_MODEL_DE: "tts-1-hd" })).toEqual(resolveVoice("de", {}));
  });

  it("has a brief for every panel language", () => {
    for (const l of ["tr", "de", "es", "en", "fr", "it", "pt", "ja", "ar", "pl"]) expect(voiceInstructions(l)).not.toMatch(/undefined/);
    expect(voiceInstructions("ja")).toMatch(/Japanese/);
    expect(voiceInstructions("ar")).toMatch(/Modern Standard Arabic/);
  });
});

describe("prepareVoiceover retry", () => {
  const plan = {
    title: "t",
    aspect: "9:16",
    theme: "sunrise",
    music: "none",
    scenes: [{ kind: "statement", text: "Hi", seconds: 4 }],
    voiceover: { text: "Hello there, this is your dentist.", voice: "nova" },
  } as never;
  const tts = vi.mocked(synthesizeSpeech);
  beforeEach(() => tts.mockReset());

  it("speaks with the given ElevenLabs settings", async () => {
    tts.mockResolvedValue({ audioPath: "/x/voiceover.mp3", bytes: 1 });
    const eleven = { voiceId: "Nhs7eitvQWFTQBsf0yiT", model: "eleven_multilingual_v2" };
    const r = await prepareVoiceover(plan, "/x", { eleven });
    expect(tts).toHaveBeenCalledTimes(1);
    expect(tts.mock.calls[0][0]).toMatchObject({ eleven, voiceId: "nova" });
    expect(r.voiceModel).toBe("elevenlabs:eleven_multilingual_v2");
    expect(r.ttsProvider).toBe("elevenlabs");
    expect(r.voiceSeconds).toBe(12);
  });

  it("retries once, then fails with a clear error", async () => {
    tts.mockRejectedValueOnce(new Error("elevenlabs tts failed (429)")).mockResolvedValueOnce({ audioPath: "/x/voiceover.mp3", bytes: 1 });
    const onRetry = vi.fn();
    const r = await prepareVoiceover(plan, "/x", { onRetry });
    expect(tts).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenCalledOnce();
    expect(r.voiceoverPath).toBeTruthy();
  });

  it("fails with a clear error after the second failed try", async () => {
    tts.mockRejectedValueOnce(new Error("down")).mockRejectedValueOnce(new Error("down"));
    await expect(prepareVoiceover(plan, "/x")).rejects.toThrow("narration failed on ElevenLabs after 2 tries: down");
    expect(tts).toHaveBeenCalledTimes(2);
  });
});

describe("voice per language", () => {
  it("swaps the voices that read Arabic badly, and leaves the rest", () => {
    expect(voiceFor("ar", "onyx")).toBe("echo");
    expect(voiceFor("ar", "nova")).toBe("shimmer");
    expect(voiceFor("ja", "nova")).toBe("nova");
    expect(voiceFor("pl", "onyx")).toBe("onyx");
  });
});

describe("speakingTempo", () => {
  it("slows the measured-fast languages on an old tts-1-hd narration only; ElevenLabs keeps its pace", () => {
    expect(speakingTempo("en", "tts-1-hd")).toBe(0.93);
    expect(speakingTempo("es", "tts-1-hd")).toBe(0.92);
    expect(speakingTempo("DE", "tts-1-hd")).toBe(0.96);
    expect(speakingTempo("tr", "tts-1-hd")).toBe(1);
    expect(speakingTempo(undefined, "tts-1-hd")).toBe(1);
    expect(speakingTempo("en", "elevenlabs:eleven_multilingual_v2")).toBe(1);
    expect(speakingTempo("en", undefined)).toBe(1);
  });
});
