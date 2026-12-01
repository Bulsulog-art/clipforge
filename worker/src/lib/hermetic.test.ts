import { describe, expect, it } from "vitest";
import { llmProvider } from "./text-llm.js";

// vitest.setup.ts: run the suite with ANTHROPIC_API_KEY, ELEVENLABS_API_KEY or LLM_PROVIDER=anthropic in the shell and this still holds.
describe("the test suite never reaches a paid API", () => {
  it("has no Anthropic or ElevenLabs key from the shell, and text goes to the mocked OpenAI-shaped client", () => {
    expect(process.env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(process.env.ELEVENLABS_API_KEY).toBeUndefined();
    expect(process.env.LLM_PROVIDER).toBe("openai");
    expect(llmProvider()).toBe("openai");
  });

  it("outside the suite, text defaults to Claude with or without a key", () => {
    expect(llmProvider({})).toBe("anthropic");
    expect(llmProvider({ ANTHROPIC_API_KEY: "k" })).toBe("anthropic");
  });
});
