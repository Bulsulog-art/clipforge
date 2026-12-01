import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it, expect, vi } from "vitest";
import { fromScribe, restorePunctuation, transcribeEleven, ELEVEN_STT_URL } from "./transcribe.js";

const w = (words: string[]) => words.map((word, i) => ({ word, start: i, end: i + 0.5 }));

describe("restorePunctuation", () => {
  it("gives timed words their punctuation and case from the full text (German, as seen live)", () => {
    const out = restorePunctuation(
      w(["Zuerst", "solange", "die", "Betäubung", "wirkt", "essen", "Sie", "bitte", "nichts"]),
      "Zuerst: Solange die Betäubung wirkt, essen Sie bitte nichts.",
    );
    expect(out.map((x) => x.word).join(" ")).toBe("Zuerst: Solange die Betäubung wirkt, essen Sie bitte nichts.");
    expect(out[4].start).toBe(4); // timings untouched
  });

  it("skips over tokens the words do not have, and leaves unmatched words alone", () => {
    const out = restorePunctuation(w(["Hallo", "Welt", "xyz"]), "Hallo, — liebe Welt!");
    expect(out.map((x) => x.word)).toEqual(["Hallo,", "Welt!", "xyz"]);
  });

  it("handles Turkish letters", () => {
    const out = restorePunctuation(w(["diş", "hekiminize", "danışın"]), "Diş hekiminize danışın.");
    expect(out.map((x) => x.word).join(" ")).toBe("Diş hekiminize danışın.");
  });
});

describe("ElevenLabs Speech-to-Text fallback (no OpenAI)", () => {
  const audio = async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "stt-"));
    const f = path.join(dir, "a.m4a");
    await fs.writeFile(f, Buffer.from([1, 2, 3]));
    return f;
  };

  it("keeps spoken words only and the caller's ISO 639-1 language when Scribe answers ISO 639-3", () => {
    const t = fromScribe(
      {
        language_code: "tur",
        text: "Diş hekiminize danışın.",
        words: [
          { text: "Diş", start: 0, end: 0.3, type: "word" },
          { text: " ", start: 0.3, end: 0.35, type: "spacing" },
          { text: "hekiminize", start: 0.35, end: 0.9, type: "word" },
          { text: "(laughter)", start: 0.9, end: 1, type: "audio_event" },
          { text: "danışın", start: 1, end: 1.5, type: "word" },
        ],
      },
      "tr",
    );
    expect(t.language).toBe("tr");
    expect(t.words.map((w) => w.word)).toEqual(["Diş", "hekiminize", "danışın."]);
  });

  it("posts the file to Scribe with the key and word timestamps", async () => {
    const f = vi.fn(async (_u: string, _i?: RequestInit) => new Response(JSON.stringify({ language_code: "en", text: "Hi there.", words: [{ text: "Hi", start: 0, end: 0.2, type: "word" }, { text: "there.", start: 0.3, end: 0.6, type: "word" }] }), { status: 200 }));
    const t = await transcribeEleven(await audio(), "en", { ELEVENLABS_API_KEY: "k" }, f as unknown as typeof fetch);
    expect(t).toEqual({ language: "en", text: "Hi there.", words: [{ word: "Hi", start: 0, end: 0.2 }, { word: "there.", start: 0.3, end: 0.6 }] });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe(ELEVEN_STT_URL);
    expect((init!.headers as Record<string, string>)["xi-api-key"]).toBe("k");
    const body = init!.body as FormData;
    expect(body.get("model_id")).toBe("scribe_v1");
    expect(body.get("language_code")).toBe("en");
    expect(body.get("timestamps_granularity")).toBe("word");
  });

  it("fails clearly without a key, and on a non-2xx answer, without calling anything else", async () => {
    const f = vi.fn(async () => new Response("quota_exceeded", { status: 401 }));
    await expect(transcribeEleven(await audio(), "en", {}, f as unknown as typeof fetch)).rejects.toThrow(/ELEVENLABS_API_KEY is not set/);
    expect(f).not.toHaveBeenCalled();
    await expect(transcribeEleven(await audio(), "en", { ELEVENLABS_API_KEY: "k" }, f as unknown as typeof fetch)).rejects.toThrow(/elevenlabs speech-to-text failed \(401\): quota_exceeded/);
  });
});
