import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type OpenAI from "openai";
import type { ScenePlan } from "../remotion/scene-plan.js";
import { BLOCKED_CLIPS, resolveStockClip, showableClip, type PexelsVideo } from "../remotion/stock.js";
import { produceWeek } from "./week.js";
import { DEFAULT_ELEVEN_MODEL, elevenRequest, resolveEleven } from "./elevenlabs.js";
import { resolveVoice } from "./voice.js";
import { layoutUnits } from "../remotion/script.js";
import type { ClinicProfile } from "./profile.js";
import type { Topic } from "./strategist.js";

/**
 * The first renders on the ElevenLabs stack (render review 2026-12-01,
 * docs/KNOWN_MISTAKES.md KM-67, KM-68): five demo-clinic videos, TR/EN/DE/AR/JA.
 */

// ---------------------------------------------------------------- KM-67

/** The first ten results Pexels gave for "tooth model close up" (portrait) on 2026-12-01, the planner's query in all five videos. */
const TOOTH_MODEL_RESULTS: [number, string][] = [
  [7803283, "close-up-of-a-person-holding-a-dental-cast-7803283"],
  [7803273, "person-holding-a-dental-cast-7803273"],
  [7803279, "a-person-holding-a-dental-mold-7803279"],
  [7803310, "a-dental-stop-motion-video-7803310"],
  [6631462, "a-video-of-a-man-reading-a-book-while-waiting-6631462"],
  [6528846, "a-dentist-putting-dental-braces-on-a-patient-6528846"],
  [38665536, "close-up-of-woman-eating-creamy-dessert-38665536"],
  [6528790, "orthodontist-hand-grabbing-artificial-denture-6528790"],
  [6630541, "a-video-of-a-dentist-explaining-what-is-on-the-monitor-to-his-patient-6630541"],
  [6763400, "dentist-working-with-patient-6763400"],
];

const pexels = (id: number, slug?: string): PexelsVideo => ({
  id,
  width: 1080,
  height: 1920,
  duration: 12,
  ...(slug ? { url: `https://www.pexels.com/video/${slug}/` } : {}),
  video_files: [{ link: `https://x/${id}.mp4`, width: 1080, height: 1920, file_type: "video/mp4", quality: "hd" }],
});

describe("KM-67: stock clips with people, clinic scenes or food in shot are never shown", () => {
  it("every one of the ten results for the planner's query is refused (people, a dentist, dessert, or the forceps clip)", () => {
    for (const [id, slug] of TOOTH_MODEL_RESULTS) expect(showableClip(pexels(id, slug)), slug).toBe(false);
  });

  it("the forceps-and-pulled-teeth clip is refused by id, whatever its slug says", () => {
    expect(BLOCKED_CLIPS.has(7803310)).toBe(true);
    expect(showableClip(pexels(7803310))).toBe(false);
  });

  it("the shop jar with a price label (Arabic re-render) is refused by id", () => {
    expect(showableClip(pexels(7250661, "wooden-toothbrushes-and-toothpaste-powder-7250661"))).toBe(false);
  });

  it("object shots pass: a toothbrush, floss, an aligner case, a tooth model", () => {
    for (const slug of [
      "close-up-video-of-a-toothbrush-4887512",
      "dental-floss-on-a-white-surface-6528910",
      "clear-aligner-case-on-a-table-7789123",
      "a-tooth-model-on-a-blue-background-6627584",
      "toothpaste-on-a-toothbrush-3998347",
    ])
      expect(showableClip(pexels(1, slug)), slug).toBe(true);
  });

  it("a result without a page url is judged by its id alone (stored results, older tests)", () => {
    expect(showableClip(pexels(42))).toBe(true);
  });

  describe("through the real lookup", () => {
    let workDir: string;
    beforeEach(async () => {
      workDir = await fs.mkdtemp(path.join(os.tmpdir(), "km67-"));
    });
    afterEach(async () => {
      await fs.rm(workDir, { recursive: true, force: true });
    });

    const stub = (videos: PexelsVideo[], downloaded: string[]) =>
      (async (url: string) => {
        if (String(url).includes("api.pexels.com")) return new Response(JSON.stringify({ videos }), { status: 200 });
        downloaded.push(String(url));
        return new Response(new Uint8Array(16), { status: 200 });
      }) as unknown as typeof fetch;

    it("downloads the showable clip even when Pexels ranks people first", async () => {
      const downloaded: string[] = [];
      const videos = [...TOOTH_MODEL_RESULTS.map(([id, slug]) => pexels(id, slug)), pexels(555, "a-tooth-model-on-a-blue-background-555")];
      const clip = await resolveStockClip("tooth model close up", 4, { apiKey: "k", workDir, aspect: "9:16", targetWidth: 1080, fetchImpl: stub(videos, downloaded) });
      expect(clip?.id).toBe(555);
      expect(downloaded).toEqual(["https://x/555.mp4"]);
    });

    it("no showable clip: nothing downloaded, the scene falls back to the clinic's photo, and it says why", async () => {
      const downloaded: string[] = [];
      const warnings: string[] = [];
      const clip = await resolveStockClip("tooth model close up", 4, {
        apiKey: "k",
        workDir,
        aspect: "9:16",
        targetWidth: 1080,
        fetchImpl: stub(TOOTH_MODEL_RESULTS.map(([id, slug]) => pexels(id, slug)), downloaded),
        onWarn: (m) => warnings.push(m),
      });
      expect(clip).toBeUndefined();
      expect(downloaded).toEqual([]);
      expect(warnings.join(" ")).toMatch(/none of its 10 clips can be shown/);
    });
  });
});

// ---------------------------------------------------------------- KM-68

const TOPIC: Topic = { title: "Sticky sweets", pillar: "education", question: "Are sticky sweets worse for kids' teeth?", hook: "Caramel stuck in a back tooth at bedtime…", service: "Pediatric dentistry" };

function plannerPlan(handle: string): ScenePlan {
  return {
    title: TOPIC.title,
    aspect: "9:16",
    theme: "editorial",
    music: "none",
    scenes: [
      { kind: "hook", text: TOPIC.hook, seconds: 3 },
      { kind: "statement", text: "Sticky sweets cling to the grooves of back teeth for longer.", seconds: 4 },
      { kind: "list", heading: "After a sticky treat", items: ["Sip some water", "Brush with fluoride toothpaste"], seconds: 5 },
      { kind: "cta", text: "Water after the treat, a brush before bed.", handle, seconds: 3 },
    ],
    voiceover: {
      text: "Picture your child heading to bed with caramel still wedged in a back tooth. Sticky sweets cling longer, and the grooves of back teeth hide them well. After a treat, have them sip water and brush with fluoride toothpaste. It takes very little time, and it means the sugar is not sitting in those grooves through the night. Ask us if you'd like tips for those molars.",
      voice: "nova",
    },
  } as ScenePlan;
}

function client(handle: string): OpenAI {
  return {
    chat: {
      completions: {
        create: async (req: { messages: { role: string; content: string }[] }) => {
          const system = req.messages[0].content;
          let body: unknown = { verdict: "pass", issues: [] };
          if (system.startsWith("You write scene plans")) body = plannerPlan(handle);
          else if (system.startsWith("You write the Instagram")) body = { caption: "Sticky sweets stay on back teeth longer, so a sip of water and a brush help.", hashtags: ["kidsteeth", "austin", "dentist"] };
          return { choices: [{ message: { content: JSON.stringify(body) } }] };
        },
      },
    },
  } as unknown as OpenAI;
}

const CLINIC: ClinicProfile = {
  name: "Demo Dental Studio",
  city: "Austin",
  country: "US",
  language: "en",
  services: ["Pediatric dentistry", "Cleanings"],
  tone: "warm",
  address: "formal",
};

const ctaOf = (week: Awaited<ReturnType<typeof produceWeek>>) => {
  const ready = week.find((p) => p.status === "ready");
  if (!ready || ready.status !== "ready") throw new Error(`not ready: ${JSON.stringify((week[0] as { reasons?: unknown }).reasons)}`);
  return ready.plan.scenes.find((s) => s.kind === "cta") as { handle?: string };
};

describe("KM-68: the sign-off shows only the profile's handle", () => {
  it("no handle in the profile: the planner's (the clinic's name again) is dropped", async () => {
    const week = await produceWeek({ client: client("Demo Dental Studio") }, CLINIC, { count: 1, topics: [TOPIC] });
    expect(ctaOf(week).handle).toBeUndefined();
  }, 30_000);

  it("no handle in the profile: an invented @handle is dropped too", async () => {
    const week = await produceWeek({ client: client("@demodentalstudio") }, CLINIC, { count: 1, topics: [TOPIC] });
    expect(ctaOf(week).handle).toBeUndefined();
  }, 30_000);

  it("a handle in the profile replaces whatever the planner wrote", async () => {
    const week = await produceWeek({ client: client("Demo Dental Studio") }, { ...CLINIC, handle: "demodental.atx" }, { count: 1, topics: [TOPIC] });
    expect(ctaOf(week).handle).toBe("@demodental.atx");
  }, 30_000);
});

// ---------------------------------------------------------------- KM-69

describe("KM-69: Japanese is narrated on eleven_v3, the other languages stay on v2", () => {
  it("ja resolves to eleven_v3 with language_code ja, and the request carries a stability v3 accepts", () => {
    const cfg = resolveVoice("ja", {}).eleven;
    expect(cfg).toMatchObject({ voiceId: "EGPLqH9Wz2tNLu58EJVR", model: "eleven_v3", languageCode: "ja" });
    const body = JSON.parse(elevenRequest("冷たい水がスッとしみます。", cfg, "k").init.body as string);
    expect(body.model_id).toBe("eleven_v3");
    expect(body.language_code).toBe("ja");
    expect([0, 0.5, 1]).toContain(body.voice_settings.stability);
    expect(body.voice_settings.stability).toBe(0.5);
  });

  it("every other language keeps eleven_multilingual_v2 and the house stability 0.6", () => {
    for (const lang of ["en", "tr", "de", "es", "fr", "it", "pt", "pl", "ar"]) {
      const cfg = resolveEleven(lang, "female", {});
      expect(cfg.model, lang).toBe(DEFAULT_ELEVEN_MODEL);
      expect(JSON.parse(elevenRequest("x", cfg, "k").init.body as string).voice_settings.stability, lang).toBe(0.6);
    }
  });

  it("DENTVID_ELEVEN_MODEL_JA takes Japanese back without a deploy, and wins over the global setting", () => {
    expect(resolveEleven("ja", "female", { DENTVID_ELEVEN_MODEL_JA: "eleven_multilingual_v2" }).model).toBe("eleven_multilingual_v2");
    expect(resolveEleven("ja", "female", { DENTVID_ELEVEN_MODEL: "eleven_flash_v2_5", DENTVID_ELEVEN_MODEL_JA: "eleven_v3" }).model).toBe("eleven_v3");
    expect(resolveEleven("de", "female", { DENTVID_ELEVEN_MODEL_JA: "eleven_v3" }).model).toBe(DEFAULT_ELEVEN_MODEL);
  });
});

// ---------------------------------------------------------------- KM-70

describe("KM-70: a kanji suffix stays with the katakana word before it", () => {
  it("the JA hook \"クリーニング後、なぜかしみます。\" never breaks after クリーニング", () => {
    expect(layoutUnits("クリーニング後、なぜかしみます。").units[0]).toBe("クリーニング後、");
  });

  it("other katakana treatments and an ー ending glue the same way; kanji compounds are unchanged", () => {
    expect(layoutUnits("ホワイトニング後の食事").units[0]).toMatch(/^ホワイトニング後/);
    expect(layoutUnits("マウスピース用のケース").units[0]).toMatch(/^マウスピース用/);
    expect(layoutUnits("抜歯後の注意").units[0]).toBe("抜歯後の");
  });
});
