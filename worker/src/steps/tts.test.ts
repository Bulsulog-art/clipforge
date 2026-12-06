import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { synthesizeSpeech } from "./tts.js";
import { clinicVoice } from "../dental/voice.js";

/**
 * ClipForge's narration request is pinned: the DentVideo speech layer
 * (apply_text_normalization "on", the per-week seed) is opt-in and must not
 * change what ClipForge sends to ElevenLabs. Mocked HTTP, a dummy key.
 */
const dirs: string[] = [];
afterEach(async () => {
  for (const d of dirs.splice(0)) await rm(d, { recursive: true, force: true });
});

async function bodyOf(args: Partial<Parameters<typeof synthesizeSpeech>[0]>) {
  const workDir = await mkdtemp(join(tmpdir(), "tts-pin-"));
  dirs.push(workDir);
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init.body)) });
    return new Response(new Uint8Array(4096).fill(7), { status: 200, headers: { "content-type": "audio/mpeg" } });
  }) as unknown as typeof fetch;
  await synthesizeSpeech({ text: "3 tips for your first video.", voiceId: "nova", workDir, env: { ELEVENLABS_API_KEY: "test" }, fetchImpl, ...args });
  expect(sent).toHaveLength(1);
  return sent[0];
}

describe("ClipForge narration request (pinned)", () => {
  it("a plan voice label: the exact body, no normalisation, no seed", async () => {
    const r = await bodyOf({});
    expect(r.url).toContain("/v1/text-to-speech/Nhs7eitvQWFTQBsf0yiT");
    expect(r.body).toEqual({
      text: "3 tips for your first video.",
      model_id: "eleven_multilingual_v2",
      voice_settings: { stability: 0.6, similarity_boost: 0.8, style: 0, use_speaker_boost: true },
    });
  });

  it("a user's cloned voice: the same body, no normalisation, no seed", async () => {
    const r = await bodyOf({ elevenLabsVoiceId: "cloned123" });
    expect(r.url).toContain("/v1/text-to-speech/cloned123");
    expect(r.body).not.toHaveProperty("apply_text_normalization");
    expect(r.body).not.toHaveProperty("seed");
  });

  it("DentVideo passes its own settings and gets normalisation and the week's seed", async () => {
    const eleven = clinicVoice({ language: "en", narratorVoice: "female" }, {}, undefined, "c1|2026-12-07").eleven;
    const r = await bodyOf({ eleven });
    expect(r.body.apply_text_normalization).toBe("on");
    expect(typeof r.body.seed).toBe("number");
  });
});
