import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// No real audio work and no paid call: ffmpeg is mocked, ElevenLabs gets a fake fetch.
vi.mock("fluent-ffmpeg", () => {
  const chain = () => {
    const c: Record<string, unknown> = {};
    const self = () => c;
    for (const m of ["audioFilters", "audioCodec", "audioBitrate"]) c[m] = self;
    const handlers: Record<string, () => void> = {};
    c.on = (ev: string, fn: () => void) => ((handlers[ev] = fn), c);
    c.save = () => handlers.error?.(); // mastering "fails" → the input file is used
    return c;
  };
  const ffmpeg = Object.assign(chain, { ffprobe: (_f: string, cb: (e: null, d: unknown) => void) => cb(null, { format: { duration: 21.5 } }) });
  return { default: ffmpeg };
});

const { prepareVoiceover } = await import("../remotion/voiceover.js");
const el = await import("./elevenlabs.js");
const voiceMod = await import("./voice.js");
const { resolveVoice, narratorOf, openaiVoiceFor } = voiceMod;
const { clipforgeVoiceId } = await import("../steps/tts.js");
const { guardConfig, MemoryGuardStore, SpendGuard, COST_DEFAULTS } = await import("../dentvid/spend-guard.js");

const SARAH = "Nhs7eitvQWFTQBsf0yiT";
const MAX = "Gfpl8Yo74Is0W6cPUWWT";
const ELISE = "EST9Ui6982FZPSi7gCHi";
const ON = { ELEVENLABS_API_KEY: "test-key" };

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "eleven-"));
afterAll(() => fs.rmSync(DIR, { recursive: true, force: true }));

const audioRes = (bytes = 64) => new Response(new Uint8Array(bytes).fill(7), { status: 200, headers: { "content-type": "audio/mpeg" } });
const plan = (text = "Bleeding gums when you brush? That is usually your gums asking for a little more care.") =>
  ({ title: "t", aspect: "9:16", theme: "midnight", scenes: [{ kind: "hook", text: "Hi", seconds: 5 }], voiceover: { text, voice: "nova" } }) as never;

describe("provider selection", () => {
  it("is always ElevenLabs: resolveVoice gives every language and narrator its ElevenLabs settings", () => {
    expect(resolveVoice("en", {})).toEqual({ eleven: { voiceId: SARAH, model: "eleven_multilingual_v2", normalize: true } });
    // An old DENTVID_TTS_PROVIDER=openai left in Coolify changes nothing.
    expect(resolveVoice("en", { DENTVID_TTS_PROVIDER: "openai" }, "US", "male").eleven).toEqual({ voiceId: MAX, model: "eleven_multilingual_v2", normalize: true });
    expect(resolveVoice("de", ON).eleven.voiceId).toBe("rKiu7lQ4c5P3az3745s3");
  });

  it("maps ClipForge's plan voice labels and personas to a female or male ElevenLabs voice", () => {
    for (const v of ["nova", "shimmer", "Maya", "iris"]) expect(clipforgeVoiceId(v)).toBe(SARAH);
    for (const v of ["onyx", "echo", "alloy", "fable", "alex", "theo"]) expect(clipforgeVoiceId(v)).toBe(MAX);
    expect(clipforgeVoiceId("unknown")).toBe(SARAH);
    expect(clipforgeVoiceId(undefined)).toBe(SARAH);
  });
});

describe("voice map", () => {
  it("uses Sarah and Max for English, a native voice per narrator in each other site language; Elise is not a default", () => {
    expect(el.elevenVoiceId("en", "female", {})).toBe(SARAH);
    expect(el.elevenVoiceId("en", "male", {})).toBe(MAX);
    const native: Record<string, [string, string]> = {
      tr: ["ZgndNiUCwSn9oAFrs6rJ", "Q2IX97JeHBY3vNGzgM5s"],
      de: ["rKiu7lQ4c5P3az3745s3", "TUKJhQmz3RPYBNAgC5A1"],
      es: ["SDVJaMLoJa7wc3s2sn7d", "ZCh4e9eZSUf41K4cmCEL"],
      fr: ["QbsdzCokdlo98elkq4Pc", "TGAegA0zNRi8I6nUdq3i"],
      ja: ["EGPLqH9Wz2tNLu58EJVR", "tBfOvWrqvlfBiyUGpSAS"],
      ar: ["EUojVLG1QfxaqqH4ce6s", "ZCXYdzd5Evtsll2EdoCi"],
      pl: ["F9eb9uZYeJuHuO7Uvs1R", "4JO8nSrlCNlFYx6PlAhC"],
    };
    for (const [lang, [f, m]] of Object.entries(native)) {
      expect(el.elevenVoiceId(lang, "female", {})).toBe(f);
      expect(el.elevenVoiceId(lang, "male", {})).toBe(m);
      expect(f).not.toBe(m);
    }
    // Profile languages without a site: English voices until a native one is picked.
    for (const lang of ["it", "pt"]) {
      expect(el.elevenVoiceId(lang, "female", {})).toBe(SARAH);
      expect(el.elevenVoiceId(lang, "male", {})).toBe(MAX);
    }
    // Every id is well formed, and no voice is shared across languages or narrators.
    const ids = Object.values(el.ELEVEN_VOICES).flatMap((v) => Object.values(v));
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9]{20}$/);
    const nonEnglish = Object.entries(el.ELEVEN_VOICES).filter(([l]) => !["en", "it", "pt"].includes(l)).flatMap(([, v]) => Object.values(v));
    expect(new Set(nonEnglish).size).toBe(nonEnglish.length);
    expect(ids).not.toContain(ELISE);
    expect(el.elevenVoiceId("xx", "male", {})).toBe(MAX);
    expect(el.elevenVoiceId(undefined, undefined, {})).toBe(SARAH);
  });

  it("takes DENTVID_ELEVEN_VOICE_<LANG>_<F|M> overrides, ignoring malformed ones", () => {
    const env = { DENTVID_ELEVEN_VOICE_DE_F: "GermanVoice12345", DENTVID_ELEVEN_VOICE_TR_M: "../../bad id" };
    expect(el.elevenVoiceId("de", "female", env)).toBe("GermanVoice12345");
    expect(el.elevenVoiceId("de", "male", env)).toBe("TUKJhQmz3RPYBNAgC5A1");
    expect(el.elevenVoiceId("tr", "male", env)).toBe("Q2IX97JeHBY3vNGzgM5s");
  });

  it("Spanish in the Americas speaks Latin American Spanish, Spain keeps the Castilian voices (KM-87)", () => {
    const LYDIA = "SDVJaMLoJa7wc3s2sn7d";
    const EMILIO = "ZCh4e9eZSUf41K4cmCEL";
    // The first Practice week: a US clinic, Spanish as the second language, narrated in Castilian.
    for (const c of ["US", "us", "MX", "CO", "AR", "PR", "CA"]) {
      expect(el.elevenVoiceId("es", "female", {}, undefined, c)).toBe(el.ELEVEN_VOICES_ES_AMERICAS.female);
      expect(el.elevenVoiceId("es", "male", {}, undefined, c)).toBe(el.ELEVEN_VOICES_ES_AMERICAS.male);
    }
    expect(el.elevenVoiceId("es", "female", {}, undefined, "ES")).toBe(LYDIA);
    expect(el.elevenVoiceId("es", "male", {}, undefined, "ES")).toBe(EMILIO);
    expect(el.elevenVoiceId("es", "female", {})).toBe(LYDIA);
    // Only Spanish: an English US clinic keeps Sarah.
    expect(el.elevenVoiceId("en", "female", {}, undefined, "US")).toBe(SARAH);
    expect(el.americasSpanish("es", "DE")).toBe(false);
    // A Castilian id stored by a clinic in the Americas (the cards played Lydia before they knew the
    // country) is not offered to it any more: the Latin American voice of the same narrator speaks.
    expect(el.elevenVoiceId("es", "female", {}, LYDIA, "MX")).toBe(el.ELEVEN_VOICES_ES_AMERICAS.female);
    expect(el.elevenVoiceId("es", "male", {}, EMILIO, "US")).toBe(el.ELEVEN_VOICES_ES_AMERICAS.male);
    // Its own Latin American pick, and a Spain clinic's Castilian one, are kept.
    expect(el.elevenVoiceId("es", "male", {}, el.ELEVEN_VOICES_ES_AMERICAS.male, "MX")).toBe(el.ELEVEN_VOICES_ES_AMERICAS.male);
    expect(el.elevenVoiceId("es", "male", {}, EMILIO, "ES")).toBe(EMILIO);
    // A Latin American id on a clinic in Spain (moved country): Spain's voice of that narrator.
    expect(el.elevenVoiceId("es", "female", {}, el.ELEVEN_VOICES_ES_AMERICAS.female, "ES")).toBe(LYDIA);
    // The owner's overrides: the regional one first, then the language's.
    expect(el.elevenVoiceId("es", "female", { DENTVID_ELEVEN_VOICE_ES_AMERICAS_F: "LatamVoice123456", DENTVID_ELEVEN_VOICE_ES_F: "SpainVoice123456" }, undefined, "US")).toBe("LatamVoice123456");
    expect(el.elevenVoiceId("es", "female", { DENTVID_ELEVEN_VOICE_ES_AMERICAS_F: "LatamVoice123456" }, undefined, "ES")).toBe(LYDIA);
    expect(el.elevenVoiceId("es", "female", { DENTVID_ELEVEN_VOICE_ES_F: "SpainVoice123456" }, undefined, "US")).toBe("SpainVoice123456");
    // The Latin American voices are their own, never one of the map's.
    const mapped = Object.values(el.ELEVEN_VOICES).flatMap((v) => Object.values(v));
    for (const id of Object.values(el.ELEVEN_VOICES_ES_AMERICAS)) expect(mapped).not.toContain(id);
  });

  it("maps the clinic's narrator choice; unset is female", () => {
    expect(narratorOf({})).toBe("female");
    expect(narratorOf({ narratorVoice: "male" })).toBe("male");
    expect(openaiVoiceFor("en", "female")).toBe("nova");
    expect(openaiVoiceFor("en", "male")).toBe("onyx");
    expect(openaiVoiceFor("ar", "male")).toBe("echo");
  });
});

describe("request shape", () => {
  it("posts the text with model, voice settings and the xi-api-key header", () => {
    const r = el.elevenRequest("Hallo", { voiceId: SARAH, model: "eleven_multilingual_v2", languageCode: "de" }, "k");
    expect(r.url).toBe(`https://api.elevenlabs.io/v1/text-to-speech/${SARAH}?output_format=mp3_44100_128`);
    expect(r.init.method).toBe("POST");
    expect(r.init.headers["xi-api-key"]).toBe("k");
    const body = JSON.parse(r.init.body);
    expect(body).toEqual({
      text: "Hallo",
      model_id: "eleven_multilingual_v2",
      voice_settings: { stability: 0.6, similarity_boost: 0.8, style: 0, use_speaker_boost: true },
    });
  });

  it("sends language_code only to models that support it", () => {
    expect(resolveVoice("tr", { ...ON, DENTVID_ELEVEN_MODEL: "eleven_flash_v2_5" }).eleven).toMatchObject({ languageCode: "tr" });
    const body = JSON.parse(el.elevenRequest("Merhaba", { voiceId: SARAH, model: "eleven_flash_v2_5", languageCode: "tr" }, "k").init.body);
    expect(body.language_code).toBe("tr");
    expect(resolveVoice("tr", ON).eleven?.languageCode).toBeUndefined();
  });
});

describe("synthesizeEleven", () => {
  const cfg = { voiceId: SARAH, model: "eleven_multilingual_v2" };

  it("writes the mp3 and counts characters", async () => {
    const f = vi.fn(async () => audioRes(100));
    const r = await el.synthesizeEleven({ text: "Merhaba dişler", workDir: DIR, label: "a", cfg, env: ON, fetchImpl: f as never });
    expect(f).toHaveBeenCalledTimes(1);
    expect(fs.statSync(r.audioPath).size).toBe(100);
    expect(r.chars).toBe(14);
  });

  it("refuses without a key and never calls the network", async () => {
    const f = vi.fn();
    await expect(el.synthesizeEleven({ text: "x", workDir: DIR, cfg, env: { DENTVID_TTS_PROVIDER: "elevenlabs" }, fetchImpl: f as never })).rejects.toThrow(/ELEVENLABS_API_KEY/);
    expect(f).not.toHaveBeenCalled();
  });

  it("throws on non-2xx, empty audio and timeout", async () => {
    await expect(el.synthesizeEleven({ text: "x", workDir: DIR, cfg, env: ON, fetchImpl: (async () => new Response("quota", { status: 401 })) as never })).rejects.toThrow(/401/);
    await expect(el.synthesizeEleven({ text: "x", workDir: DIR, cfg, env: ON, fetchImpl: (async () => audioRes(0)) as never })).rejects.toThrow(/no audio/);
    const hang = (_u: string, init: RequestInit) =>
      new Promise<Response>((_, rej) => init.signal!.addEventListener("abort", () => rej(new Error("aborted"))));
    await expect(el.synthesizeEleven({ text: "x", workDir: DIR, cfg, env: ON, fetchImpl: hang as never, timeoutMs: 20 })).rejects.toThrow(/timed out/);
  });
});

describe("prepareVoiceover with ElevenLabs", () => {
  const eleven = { voiceId: SARAH, model: "eleven_multilingual_v2" };

  it("narrates with ElevenLabs in one call when it answers", async () => {
    const dir = fs.mkdtempSync(path.join(DIR, "ok-"));
    const f = vi.fn(async () => audioRes());
    const retry = vi.fn();
    const v = await prepareVoiceover(plan(), dir, { eleven, elevenEnv: ON, elevenFetch: f as never, onRetry: retry });
    expect(v.ttsProvider).toBe("elevenlabs");
    expect(v.voiceModel).toBe("elevenlabs:eleven_multilingual_v2");
    expect(v.ttsChars).toBeGreaterThan(50);
    expect(v.voiceSeconds).toBe(21.5);
    expect(f).toHaveBeenCalledTimes(1);
    expect(retry).not.toHaveBeenCalled();
  });

  it("tries once more after a failed answer, and uses the second take", async () => {
    const dir = fs.mkdtempSync(path.join(DIR, "retry-"));
    const f = vi.fn().mockResolvedValueOnce(new Response("server error", { status: 500 })).mockResolvedValueOnce(audioRes());
    const retry = vi.fn();
    const v = await prepareVoiceover(plan(), dir, { eleven, elevenEnv: ON, elevenFetch: f as never, onRetry: retry });
    expect(f).toHaveBeenCalledTimes(2);
    expect(retry).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringMatching(/500/) }), 1);
    expect(v.ttsProvider).toBe("elevenlabs");
    expect(v.voiceoverPath).toBeTruthy();
  });

  it("fails the video clearly after two failed tries: no other provider, no silent video", async () => {
    const dir = fs.mkdtempSync(path.join(DIR, "err-"));
    const f = vi.fn(async () => new Response("server error", { status: 500 }));
    await expect(prepareVoiceover(plan(), dir, { eleven, elevenEnv: ON, elevenFetch: f as never })).rejects.toThrow(
      /narration failed on ElevenLabs after 2 tries: elevenlabs tts failed \(500\)/,
    );
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("makes one call only when told to (the week run retries in its own loop)", async () => {
    const dir = fs.mkdtempSync(path.join(DIR, "once-"));
    const f = vi.fn(async () => new Response("quota", { status: 401 }));
    await expect(prepareVoiceover(plan(), dir, { eleven, tries: 1, elevenEnv: ON, elevenFetch: f as never })).rejects.toThrow(/after 1 try:/);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("fails without a key and sends nothing", async () => {
    const dir = fs.mkdtempSync(path.join(DIR, "nokey-"));
    const f = vi.fn();
    await expect(prepareVoiceover(plan(), dir, { eleven, elevenEnv: {}, elevenFetch: f as never })).rejects.toThrow(/ELEVENLABS_API_KEY/);
    expect(f).not.toHaveBeenCalled();
  });

  it("ClipForge (no DentVideo settings) is voiced on ElevenLabs from the plan's voice label", async () => {
    const dir = fs.mkdtempSync(path.join(DIR, "cf-"));
    const f = vi.fn(async (_u: string, _i?: RequestInit) => audioRes());
    const p = { ...(plan() as object), voiceover: { text: "Hello there", voice: "onyx" } } as never;
    const v = await prepareVoiceover(p, dir, { elevenEnv: ON, elevenFetch: f as never });
    expect(f.mock.calls[0][0]).toContain(`/text-to-speech/${MAX}?`);
    expect(v.voiceModel).toBe("elevenlabs:eleven_multilingual_v2");
  });
});

describe("metering", () => {
  it("counts code points, so Japanese and Arabic are counted as written", () => {
    expect(el.ttsChars("歯ぐき")).toBe(3);
    expect(el.ttsChars("abc 😀")).toBe(5);
  });

  it("estimates cost by characters, with the ElevenLabs rate overridable", () => {
    // 400 characters are billed 176 credits (0.44 a character, KM-149), not 400.
    expect(el.ttsCostUsd(400, {})).toBeCloseTo(0.0528, 6);
    expect(el.ttsCostUsd(400, { DENTVID_ELEVEN_USD_PER_1K_CHARS: "0.2" })).toBeCloseTo(0.0352, 6);
  });

  it("raises the spend guard's estimates (and the clinic's daily cap) by the ElevenLabs narration cost", () => {
    // The video inspector's own reserve is pinned in spend-guard-claude.test.ts; here only ElevenLabs.
    const on = guardConfig({ ...ON, DENTVID_INSPECT: "off" });
    const per = el.elevenSurchargePerVideoUsd(ON);
    expect(per).toBeCloseTo(0.1215, 4);
    expect(on.costUsd.week).toBeCloseTo(COST_DEFAULTS.week + 5 * per, 2);
    expect(on.costUsd.restyle).toBeCloseTo(COST_DEFAULTS.restyle + per, 2);
    expect(on.costUsd.recording).toBe(COST_DEFAULTS.recording);
    expect(on.clinicDailyUsd).toBeGreaterThan(5);
    // A cheaper plan lowers the surcharge.
    expect(el.elevenSurchargePerVideoUsd({ DENTVID_ELEVEN_USD_PER_1K_CHARS: "0.2" })).toBeCloseTo(0.0765, 4);
    // An explicit estimate is the whole estimate.
    expect(guardConfig({ ...ON, DENTVID_COST_WEEK_USD: "0.9" }).costUsd.week).toBe(0.9);
  });

  it("records characters per provider in the counter store", async () => {
    const store = new MemoryGuardStore();
    const guard = new SpendGuard(store, () => guardConfig(ON));
    const now = new Date("2026-11-16T09:00:00Z");
    const r = await guard.recordTts("elevenlabs", 400, "c1", now);
    await guard.recordTts("elevenlabs", 380, "c1", now);
    expect(r.usd).toBeCloseTo(0.0528, 6);
    expect(store.values.get("dv:tts:chars:elevenlabs:month:2026-11")).toBe(780);
    expect(store.values.get("dv:tts:chars:elevenlabs:clinic:c1:2026-11-16")).toBe(780);
    store.down = true;
    await expect(guard.recordTts("elevenlabs", 10, "c1", now)).resolves.toMatchObject({ chars: 10 });
  });
});

describe("profile.narratorVoice", () => {
  it("keeps female/male and drops anything else", async () => {
    const { clinicProfileSchema } = await import("./profile.js");
    const base = { name: "A", country: "de", language: "de", services: ["PZR"] };
    expect(clinicProfileSchema.parse({ ...base, narratorVoice: "male" }).narratorVoice).toBe("male");
    expect(clinicProfileSchema.parse({ ...base, narratorVoice: "robot" }).narratorVoice).toBeUndefined();
    expect(clinicProfileSchema.parse(base).narratorVoice).toBeUndefined();
  });
});

describe("the clinic's own voice (profile.narratorVoiceId)", () => {
  const BURCU = "ZgndNiUCwSn9oAFrs6rJ";
  const CAVIT = "Q2IX97JeHBY3vNGzgM5s";
  const HELMUT = "TUKJhQmz3RPYBNAgC5A1";
  const { clinicVoice, narratorChoice } = voiceMod;

  it("allows exactly the language's two voices, nothing else", () => {
    expect(el.allowedClinicVoice("tr", BURCU)).toBe("female");
    expect(el.allowedClinicVoice("tr", CAVIT)).toBe("male");
    expect(el.allowedClinicVoice("tr", HELMUT)).toBeNull(); // German voice on a Turkish clinic
    expect(el.allowedClinicVoice("en", ELISE)).toBeNull(); // heard, never a choice
    expect(el.allowedClinicVoice("tr", "../../etc/passwd")).toBeNull();
    expect(el.allowedClinicVoice("xx", BURCU)).toBeNull();
    expect(el.allowedClinicVoice("tr", undefined)).toBeNull();
    // Every map entry is allowed for its own language: 8 site languages × 2 (+ it/pt on Sarah/Max).
    for (const [lang, v] of Object.entries(el.ELEVEN_VOICES)) {
      expect(el.allowedClinicVoice(lang, v.female)).toBe("female");
      expect(el.allowedClinicVoice(lang, v.male)).toBe("male");
    }
  });

  it("Spanish: a clinic in the Americas may pick only the Latin American pair, Spain only the Castilian one (KM-87)", () => {
    const { female: NINOSKA, male: ENRIQUE } = el.ELEVEN_VOICES_ES_AMERICAS;
    const LYDIA = el.ELEVEN_VOICES.es.female;
    for (const c of ["US", "MX", "co", " AR "]) {
      expect(el.allowedClinicVoice("es", NINOSKA, c)).toBe("female");
      expect(el.allowedClinicVoice("es", ENRIQUE, c)).toBe("male");
      expect(el.allowedClinicVoice("es", LYDIA, c)).toBeNull();
    }
    expect(el.allowedClinicVoice("es", LYDIA, "ES")).toBe("female");
    expect(el.allowedClinicVoice("es", NINOSKA, "ES")).toBeNull();
    expect(el.allowedClinicVoice("es", NINOSKA)).toBeNull();
    expect(el.allowedClinicVoice("en", NINOSKA, "US")).toBeNull();
    // The narrator a US clinic's pick decides, and where a stored Castilian id goes.
    expect(narratorChoice({ language: "es", country: "US", narratorVoiceId: ENRIQUE })).toEqual({ gender: "male", voiceId: ENRIQUE });
    const warn = vi.fn();
    const cfg = clinicVoice({ language: "es", country: "MX", narratorVoice: "female", narratorVoiceId: LYDIA }, {}, warn);
    expect(cfg.eleven.voiceId).toBe(NINOSKA);
    expect(warn).toHaveBeenCalledWith({ language: "es", rejected: LYDIA, used: NINOSKA, gender: "female" });
    // An English US clinic is untouched by any of it.
    expect(clinicVoice({ language: "en", country: "US", narratorVoiceId: el.ELEVEN_VOICES.en.male }, {}).eleven.voiceId).toBe(el.ELEVEN_VOICES.en.male);
  });

  it("unset: exactly as before voice choice (female, the language default)", () => {
    const warn = vi.fn();
    expect(clinicVoice({ language: "tr" }, {}, warn).eleven.voiceId).toBe(BURCU);
    expect(clinicVoice({ language: "tr", narratorVoice: "male" }, {}, warn).eleven.voiceId).toBe(CAVIT);
    expect(clinicVoice({ language: "ja" }, {}, warn).eleven).toEqual(resolveVoice("ja", {}).eleven);
    expect(warn).not.toHaveBeenCalled();
  });

  it("uses the chosen voice, and its narrator wins", () => {
    const warn = vi.fn();
    expect(clinicVoice({ language: "tr", narratorVoice: "male", narratorVoiceId: CAVIT }, {}, warn).eleven.voiceId).toBe(CAVIT);
    expect(narratorChoice({ language: "tr", narratorVoiceId: CAVIT })).toEqual({ gender: "male", voiceId: CAVIT });
    expect(narratorOf({ language: "tr", narratorVoiceId: CAVIT })).toBe("male");
    expect(warn).not.toHaveBeenCalled();
  });

  it("a voice not allowed for the language falls back to the language default and is reported, never thrown", () => {
    const warn = vi.fn();
    const cfg = clinicVoice({ language: "tr", narratorVoice: "male", narratorVoiceId: HELMUT }, {}, warn);
    expect(cfg.eleven.voiceId).toBe(CAVIT);
    expect(warn).toHaveBeenCalledWith({ language: "tr", rejected: HELMUT, used: CAVIT, gender: "male" });
    // A removed voice (no longer in the map) with no narrator: the female default.
    const gone = clinicVoice({ language: "de", narratorVoiceId: "RemovedVoice0000" }, {}, warn);
    expect(gone.eleven.voiceId).toBe("rKiu7lQ4c5P3az3745s3");
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("the owner's env override still wins over a clinic's pick (swap a voice for everyone without a deploy)", () => {
    const env = { DENTVID_ELEVEN_VOICE_TR_M: "OwnerSwap1234567" };
    expect(clinicVoice({ language: "tr", narratorVoiceId: CAVIT }, env).eleven.voiceId).toBe("OwnerSwap1234567");
  });

  it("profile keeps a well-formed id and drops a malformed one", async () => {
    const { clinicProfileSchema } = await import("./profile.js");
    const base = { name: "A", country: "tr", language: "tr", services: ["İmplant"] };
    expect(clinicProfileSchema.parse({ ...base, narratorVoiceId: CAVIT }).narratorVoiceId).toBe(CAVIT);
    expect(clinicProfileSchema.parse({ ...base, narratorVoiceId: "<script>" }).narratorVoiceId).toBeUndefined();
    expect(clinicProfileSchema.parse({ ...base, narratorVoiceId: 42 }).narratorVoiceId).toBeUndefined();
  });
});
