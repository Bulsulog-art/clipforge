import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type OpenAI from "openai";
import { BACKGROUND_LIBRARY } from "../dentvid/backgrounds/library.js";
import { backgroundId, backgroundSrc, otherBackgrounds, photoHistory, shownPhotos, SHOWN_PHOTOS_MAX } from "../dentvid/backgrounds/suggest.js";
import type { ScenePlan } from "../remotion/scene-plan.js";
import { CHANGE_PRESETS, PRESET_BRIEF, PRESET_NARRATION, narratorOfLabel, otherNarrator, parsePresets, rewriteAsked } from "./change-presets.js";
import { changeAsks, changeBrief, produceVideo, scriptBrief } from "./week.js";
import type { ClinicProfile } from "./profile.js";
import type { Topic } from "./strategist.js";

/**
 * The one-tap choices on a change request (change-presets.ts): shorter and
 * calmer are fixed instructions in the one rewrite, under the same rules and
 * reviews as the note; voice and photos are picked by code. No choice adds a
 * model call to what a change with a note already costs.
 */

const US: ClinicProfile = {
  name: "Live Oak Family Dentistry",
  city: "Austin",
  country: "US",
  language: "en",
  services: ["Check-ups", "Hygienist cleaning"],
  tone: "warm",
  address: "informal",
} as ClinicProfile;

const TOPIC: Topic = { title: "Brushing too hard", pillar: "myth", question: "Can I brush too hard?", hook: "Scrubbing hard with your toothbrush?", service: "Check-ups" };

function plan(): ScenePlan {
  return {
    title: TOPIC.title,
    aspect: "9:16",
    theme: "editorial",
    music: "none",
    scenes: [
      { kind: "hook", text: TOPIC.hook, seconds: 3 },
      { kind: "statement", text: "Gentle circles with a soft toothbrush usually clean better than scrubbing.", seconds: 4 },
      { kind: "list", heading: "At the sink", items: ["Soft bristles", "Small circles", "Angle at the gumline"], seconds: 5 },
      { kind: "cta", text: "Ask us about a softer brush at your next cleaning.", seconds: 3 },
    ],
    voiceover: {
      text: "Pressing hard with your toothbrush feels thorough, but it usually is not. Gentle circles with soft bristles clean the surface and are kinder to your gums. Tilt the brush toward the gumline, keep the circles small, and let the bristles do the work. When the bristles splay outwards after a short while, that is a sign you are pressing harder than you need to.",
      voice: "nova",
    },
  } as ScenePlan;
}

/** Answers each agent by its system prompt and counts the calls per agent; `verdict` is what the reviewers say. */
function fakeClient(verdict: "pass" | "fail" = "pass") {
  const calls: Record<string, number> = {};
  const prompts: string[] = [];
  const client = {
    chat: {
      completions: {
        create: async (req: { messages: { role: string; content: string }[] }) => {
          const system = req.messages[0].content;
          const user = req.messages[1]?.content ?? "";
          const agent = system.slice(0, 40);
          calls[agent] = (calls[agent] ?? 0) + 1;
          prompts.push(user);
          let body: unknown;
          if (system.startsWith("You write scene plans")) body = plan();
          else if (system.startsWith("You review") || system.startsWith("You are a careful general dentist"))
            body = verdict === "pass" ? { verdict: "pass", issues: [] } : { verdict: "block", issues: [{ quote: "Gentle circles", problem: "promises a result", fix: "remove the promise" }] };
          else if (system.startsWith("You write the Instagram")) body = { caption: "Soft bristles and small circles clean well without wearing the gums.", hashtags: ["dentist", "austin", "brushing"] };
          return { choices: [{ message: { content: JSON.stringify(body) } }] };
        },
      },
    },
  } as unknown as OpenAI;
  const total = () => Object.values(calls).reduce((a, b) => a + b, 0);
  return { client, calls, prompts, total };
}

const PHOTOS = ["clinic-01", "hygiene-13", "clinic-13"].map(backgroundSrc);

describe("the list", () => {
  it("is the web's list, in the same order", () => {
    const web = fs.readFileSync(path.join(__dirname, "../../../web/src/content/dentvideo-change-presets-list.ts"), "utf8");
    expect(web).toContain(`export const CHANGE_PRESETS = [${CHANGE_PRESETS.map((p) => `"${p}"`).join(", ")}] as const;`);
  });

  it("stored values are read defensively: known ones, once, in order", () => {
    expect(parsePresets(["photos", "shorter", "photos", "louder", 7])).toEqual(["shorter", "photos"]);
    expect(parsePresets(null)).toEqual([]);
    expect(parsePresets("shorter")).toEqual([]);
  });

  it("only a note, shorter or calmer asks for new words", () => {
    expect(rewriteAsked({ note: "", presets: ["voice", "photos"] })).toBe(false);
    expect(rewriteAsked({ note: "", presets: ["calmer"] })).toBe(true);
    expect(rewriteAsked({ note: "Say it gently" })).toBe(true);
    expect(rewriteAsked(undefined)).toBe(false);
  });

  it("other voice flips the narrator the video was voiced by", () => {
    expect(narratorOfLabel("nova")).toBe("female");
    expect(narratorOfLabel("shimmer")).toBe("female");
    expect(narratorOfLabel("echo")).toBe("male");
    expect(narratorOfLabel("alloy")).toBeUndefined();
    expect(otherNarrator("female")).toBe("male");
    expect(otherNarrator("male")).toBe("female");
  });
});

describe("shorter and calmer in the brief", () => {
  it("are fixed instructions next to the note, and the rules still win", () => {
    const brief = scriptBrief(US, TOPIC, [], undefined, { note: "Mention soft bristles", presets: ["shorter", "calmer", "voice"] });
    expect(brief).toContain('"Mention soft bristles"');
    expect(brief).toContain(PRESET_BRIEF.shorter);
    expect(brief).toContain(PRESET_BRIEF.calmer);
    expect(brief).toContain("leave that part out and make the rest");
    expect(brief).toContain("Never mention prices");
  });

  it("without a note, the choices alone make the change", () => {
    const brief = changeBrief({ note: "", presets: ["calmer"] });
    expect(brief).toContain("asked for a change with the app's fixed choices below");
    expect(brief).toContain(PRESET_BRIEF.calmer);
    expect(brief).not.toContain(PRESET_BRIEF.shorter);
  });

  it("voice and photos alone add nothing to a brief (no rewrite is asked for)", () => {
    expect(changeBrief({ note: "", presets: ["voice", "photos"] })).toBe("");
  });

  it("a note without choices reads exactly as before", () => {
    expect(changeBrief({ note: "Shorter please" })).toBe(changeBrief({ note: "Shorter please", presets: [] }));
    expect(changeBrief({ note: "Shorter please" })).toMatch(/^The clinic's dentist watched the previous version of this video and asked for a change, in their own words/);
    expect(changeAsks({ note: "Shorter please" })).toEqual(['the clinic asked for this change (apply it within the rules): "Shorter please"']);
  });

  it("the narrator hears the choices too", () => {
    expect(changeAsks({ note: "", presets: ["shorter", "calmer", "photos"] })).toEqual([PRESET_NARRATION.shorter, PRESET_NARRATION.calmer]);
  });

  it("the instructions themselves ask for nothing the ad rules restrict", () => {
    for (const line of [...Object.values(PRESET_BRIEF), ...Object.values(PRESET_NARRATION)]) {
      expect(line).not.toMatch(/price|discount|offer|guarantee|painless|permanent|best|result/i);
    }
  });
});

describe("through produceVideo: same reviews, no extra model call", () => {
  it("shorter + calmer costs exactly what a change with a note costs", async () => {
    const note = fakeClient();
    await produceVideo({ client: note.client }, US, TOPIC, new Set(), undefined, { note: "Mention soft bristles" });
    const chips = fakeClient();
    const pkg = await produceVideo({ client: chips.client }, US, TOPIC, new Set(), undefined, { note: "", presets: ["shorter", "calmer"] });
    expect(pkg.status).toBe("ready");
    expect(chips.total()).toBe(note.total());
    expect(chips.calls).toEqual(note.calls);
    // The writer and the narrator were told.
    expect(chips.prompts.some((p) => p.includes(PRESET_BRIEF.shorter))).toBe(true);
    expect(chips.prompts.some((p) => p.includes("the clinic asked for a calmer tone"))).toBe(true);
  });

  it("a rewrite the reviewers turn down is rejected, as for a note", async () => {
    const { client } = fakeClient("fail");
    const pkg = await produceVideo({ client }, US, TOPIC, new Set(), undefined, { note: "", presets: ["calmer"] });
    expect(pkg.status).toBe("rejected");
  });

  it("different photos: none of the ones the video showed, the same ones each time", async () => {
    const base = { scenes: plan().scenes, voiceover: plan().voiceover, backgrounds: PHOTOS };
    const a = await produceVideo({ client: fakeClient().client }, US, TOPIC, new Set(), undefined, { note: "Mention soft bristles", presets: ["photos"], photoSeed: "item-1", base });
    const b = await produceVideo({ client: fakeClient().client }, US, TOPIC, new Set(), undefined, { note: "Mention soft bristles", presets: ["photos"], photoSeed: "item-1", base });
    if (a.status !== "ready" || b.status !== "ready") throw new Error("not made");
    expect(a.plan.backgrounds?.length).toBeGreaterThan(0);
    for (const p of a.plan.backgrounds ?? []) expect(PHOTOS).not.toContain(p);
    expect(b.plan.backgrounds).toEqual(a.plan.backgrounds);
  });

  it("without photos chosen, a change keeps the photos the video shows", async () => {
    const base = { scenes: plan().scenes, voiceover: plan().voiceover, backgrounds: PHOTOS };
    const pkg = await produceVideo({ client: fakeClient().client }, US, TOPIC, new Set(), undefined, { note: "Mention soft bristles", presets: ["calmer"], base });
    expect(pkg.status === "ready" && pkg.plan.backgrounds).toEqual(PHOTOS);
  });
});

describe("otherBackgrounds", () => {
  const input = { plan: plan(), topic: `${TOPIC.title} . ${TOPIC.question} . ${TOPIC.hook}`, service: TOPIC.service };
  const current = PHOTOS.map((p) => backgroundId(p)!);

  it("never returns a photo the video shows, and is deterministic", () => {
    const a = otherBackgrounds(input, current, 15, "seed-1");
    expect(a.length).toBeGreaterThanOrEqual(1);
    expect(a.some((id) => current.includes(id))).toBe(false);
    expect(otherBackgrounds(input, current, 15, "seed-1")).toEqual(a);
  });

  it("is empty when the library has nothing else", () => {
    const tiny = BACKGROUND_LIBRARY.filter((img) => current.includes(img.id));
    expect(otherBackgrounds(input, current, 15, "s", tiny)).toEqual([]);
  });

  it("also leaves out the photos the video showed before", () => {
    const first = otherBackgrounds(input, current, 15, "seed-1");
    const second = otherBackgrounds(input, first, 15, "seed-1", undefined, current);
    expect(second.length).toBeGreaterThan(0);
    expect(second.some((id) => current.includes(id) || first.includes(id))).toBe(false);
    // Without the history the fixed seed hands back photos of the original set (the ping-pong this prevents).
    expect(otherBackgrounds(input, first, 15, "seed-1").some((id) => current.includes(id))).toBe(true);
  });

  it("when everything that fits was shown, it starts over without only the current photos", () => {
    const first = otherBackgrounds(input, current, 15, "s");
    const lib = BACKGROUND_LIBRARY.filter((img) => current.includes(img.id) || first.includes(img.id));
    const again = otherBackgrounds(input, first, 15, "s", lib, current);
    expect(again.length).toBeGreaterThan(0);
    expect(again.some((id) => first.includes(id))).toBe(false);
    // The history then restarts from the photos just replaced.
    expect(photoHistory(current, first, again)).toEqual([...new Set(first)]);
  });
});

describe("photoHistory and shownPhotos", () => {
  it("adds the replaced photos once, keeps order, caps the length", () => {
    expect(photoHistory(["a", "b"], ["c", "a"], ["d"])).toEqual(["a", "b", "c"]);
    const many = Array.from({ length: SHOWN_PHOTOS_MAX + 5 }, (_, i) => `p${i}`);
    expect(photoHistory(many, ["x"], ["y"])).toHaveLength(SHOWN_PHOTOS_MAX);
  });

  it("reads only a list of short strings from a plan", () => {
    expect(shownPhotos({ shownPhotos: ["a", 3, "", "b"] })).toEqual(["a", "b"]);
    expect(shownPhotos({ shownPhotos: "a" })).toEqual([]);
    expect(shownPhotos(null)).toEqual([]);
  });
});
