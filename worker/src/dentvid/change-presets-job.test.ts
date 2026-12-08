import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryLiman } from "./memory-liman.js";

/**
 * The one-tap choices on a change request (dental/change-presets.ts, 0041),
 * through the real change job (jobs.ts runDentvidChange):
 *  - "Other voice" / "Different photos" alone: no model is asked; the stored
 *    script is re-voiced in the clinic's other narrator and rendered with
 *    library photos the video did not show; one change of the week's three;
 *  - "Shorter" / "Calmer tone": go into the one rewrite, like the note;
 *  - a choice that cannot apply is refused before anything is spent;
 *  - a database without the presets column (0041 not applied) still runs a
 *    note-only change.
 * Stubbed: the writer (week.ts produceVideo), the narration, the render, the
 * database. No network, no paid call.
 */

vi.mock("openai", () => ({ default: class {} }));
const produceVideo = vi.fn();
vi.mock("../dental/week.js", () => ({ produceVideo, produceWeek: vi.fn() }));
vi.mock("../dental/recording.js", () => ({ clipsFromRecording: vi.fn() }));
const prepareNarration = vi.fn();
vi.mock("../dental/narration-audio.js", () => ({ prepareNarration }));
const renderPlan = vi.fn();
vi.mock("../remotion/render-plan.js", () => ({ renderPlan }));
vi.mock("../dental/questions.js", () => ({ patientSearches: vi.fn(async () => []) }));
vi.mock("./notify.js", () => ({ notifyReady: vi.fn(async () => true), sendReadyAtCivilHour: vi.fn() }));
vi.mock("./change-notice.js", () => ({ sendChangeNotice: vi.fn(async () => ({ sent: true, retry: false, reason: "sent" })) }));
vi.mock("fluent-ffmpeg", () => {
  const chain: Record<string, unknown> = {};
  for (const m of ["seekInput", "frames", "size"]) chain[m] = () => chain;
  chain.on = (ev: string, cb: (e?: Error) => void) => {
    if (ev === "error") setTimeout(() => cb(new Error("no ffmpeg")), 0);
    return chain;
  };
  chain.save = () => chain;
  return { default: Object.assign(() => chain, { ffprobe: (_f: string, cb: (e: Error) => void) => cb(new Error("no ffprobe")) }) };
});

const A = { clinic: "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d", owner: "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e" };
const PROFILE = { name: "Sample Dental Practice", country: "US", language: "en", services: ["Hygienist cleaning"], narratorVoice: "female" };
const TOPIC = { title: "Brushing too hard", pillar: "myth", question: "Is scrubbing hard better?", hook: "Scrubbing hard with your toothbrush?", service: "Hygienist cleaning" };
const PHOTOS = ["/dentvideo/backgrounds/clinic-01.jpg", "/dentvideo/backgrounds/hygiene-13.jpg", "/dentvideo/backgrounds/clinic-13.jpg"];
const PLAN = {
  title: "Brushing too hard",
  aspect: "9:16",
  theme: "editorial",
  music: "none",
  scenes: [
    { kind: "hook", text: "Scrubbing hard with your toothbrush?", seconds: 4 },
    { kind: "statement", text: "Gentle circles clean better than scrubbing.", seconds: 4 },
    { kind: "statement", text: "Soft bristles are kinder to your gums.", seconds: 4 },
    { kind: "cta", text: "Ask us which brush suits your gums.", seconds: 4 },
  ],
  voiceover: { text: "Pressing hard feels thorough. Gentle circles with soft bristles clean well and are kinder to your gums.", voice: "nova" },
  backgrounds: PHOTOS,
};
const COPY = { caption: "Gentle circles, soft bristles.", hashtags: ["#dentist"] };

const dbOpts: { missingColumns: Record<string, string[]> } = { missingColumns: {} };
const liman = memoryLiman({}, dbOpts);
vi.mock("@supabase/supabase-js", () => ({ createClient: () => liman }));
process.env.DENTVID_SUPABASE_URL = "http://liman.test";
process.env.DENTVID_SERVICE_ROLE_KEY = "x";

const { configureSpend, runDentvidChange, runDentvidRestyle } = await import("./jobs.js");
const { MemoryGuardStore, SpendGuard, guardConfig } = await import("./spend-guard.js");
const { configureOps } = await import("./ops.js");
const { MemoryOpsStore, _resetLocalOnce } = await import("./ops-alert.js");
const { ELEVEN_VOICES } = await import("../dental/elevenlabs.js");

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "change-presets-"));
let guardStore: InstanceType<typeof MemoryGuardStore>;

function seed(plan: unknown = PLAN) {
  liman.tables.clear();
  liman.files.clear();
  dbOpts.missingColumns = {};
  liman.tables.set("dentvid_clinics", [{ id: A.clinic, owner_id: A.owner, plan: "active", plan_tier: "starter", profile: PROFILE, logo_path: null }]);
  liman.tables.set("dentvid_items", [
    { id: "item-a", clinic_id: A.clinic, owner_id: A.owner, kind: "generated", status: "ready", approval: "approved", posted_at: "2026-11-10T10:00:00Z", topic: TOPIC, plan, copy: COPY, checks: { ok: true }, findings: [], video_path: `${A.owner}/old.mp4`, thumb_path: `${A.owner}/old.jpg` },
  ]);
  liman.files.set(`${A.owner}/old.mp4`, { size: 1, created_at: "" });
  liman.files.set(`${A.owner}/old.jpg`, { size: 1, created_at: "" });
  liman.tables.set("dentvid_change_requests", []);
}

const request = (id: string, presets: string[], note = "") => liman.rows("dentvid_change_requests").push({ id, clinic_id: A.clinic, owner_id: A.owner, item_id: "item-a", note, presets, status: "queued" });
const req = (id: string) => liman.rows("dentvid_change_requests").find((r) => r.id === id)!;
const item = () => liman.rows("dentvid_items").find((r) => r.id === "item-a")! as Record<string, unknown> & { plan: { backgrounds?: unknown; voiceover?: unknown; scenes?: unknown } };

function makes() {
  produceVideo.mockImplementationOnce(async (deps: { render: (plan: unknown, topic: unknown) => Promise<string> }, _profile, topic) => {
    const videoPath = await deps.render({ scenes: [], voiceover: { text: "New narration.", voice: "nova" } }, topic);
    return { status: "ready", approval: "pending", topic, plan: { scenes: [{ kind: "hook", text: "New" }] }, copy: { caption: "New caption", hashtags: [] }, checks: {}, videoPath };
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  seed();
  _resetLocalOnce();
  configureOps({ store: new MemoryOpsStore(), send: async () => true, env: {} });
  guardStore = new MemoryGuardStore();
  configureSpend({ guard: new SpendGuard(guardStore, () => guardConfig({})), alert: async () => true });
  prepareNarration.mockImplementation(async (plan: unknown) => ({ plan, voiceoverPath: "/tmp/v.wav", voiceSeconds: 6, pauses: [{ start: 2.9, end: 3.3 }] }));
  renderPlan.mockImplementation(async () => {
    const out = path.join(DIR, `${Math.random()}.mp4`);
    fs.writeFileSync(out, "");
    return { outputPath: out };
  });
});

describe("voice and photos alone: no rewrite, no model", () => {
  it("other voice + different photos: the stored script re-voiced by the other narrator, with photos it did not show", async () => {
    request("p1", ["voice", "photos"]);
    expect(await runDentvidChange({ requestId: "p1" })).toEqual({ status: "done" });
    // No writer, no reviewer: nothing is asked of a model.
    expect(produceVideo).not.toHaveBeenCalled();
    const [voicedPlan, , language, cfg] = prepareNarration.mock.calls[0];
    expect(language).toBe("en");
    // Word for word the narration the dentist already saw, in the male voice.
    expect(voicedPlan.voiceover).toEqual({ text: PLAN.voiceover.text, voice: "onyx" });
    expect(cfg.eleven.voiceId).toBe(ELEVEN_VOICES.en.male);
    const rendered = renderPlan.mock.calls[0][0].plan.backgrounds as string[];
    expect(rendered.length).toBeGreaterThan(0);
    for (const p of rendered) expect(PHOTOS).not.toContain(p);
    const row = item();
    expect(row.plan.backgrounds).toEqual(rendered);
    // The narrator it now has, marked as picked for this video so it stays (withVideoNarrator).
    expect(row.plan.voiceover).toEqual({ text: PLAN.voiceover.text, voice: "onyx", picked: true });
    // The photos it showed before are kept, so a later "Different photos" never brings them back.
    expect((row.plan as { shownPhotos?: string[] }).shownPhotos).toEqual(["clinic-01", "hygiene-13", "clinic-13"]);
    // The scenes, caption and reviews stay as they were.
    expect(row.plan.scenes).toEqual(PLAN.scenes);
    expect(row.copy).toEqual(COPY);
    expect(row.approval).toBe("pending");
    expect(row.posted_at).toBeNull();
    expect(liman.files.has(`${A.owner}/old.mp4`)).toBe(false);
    expect(req("p1")).toMatchObject({ status: "done", reason: null });
    // The clinic's own setting is untouched: this video only.
    expect(liman.rows("dentvid_clinics")[0].profile).toEqual(PROFILE);
  });

  it("the same request gets the same photos (deterministic)", async () => {
    request("p1", ["photos"]);
    await runDentvidChange({ requestId: "p1" });
    const first = renderPlan.mock.calls[0][0].plan.backgrounds;
    seed();
    request("p2", ["photos"]);
    await runDentvidChange({ requestId: "p2" });
    expect(renderPlan.mock.calls[1][0].plan.backgrounds).toEqual(first);
    // Photos only: the narrator stays the one the video had.
    expect(prepareNarration.mock.calls[1][0].voiceover.voice).toBe("nova");
  });

  it("a male-voiced video switches to the female narrator", async () => {
    seed({ ...PLAN, voiceover: { ...PLAN.voiceover, voice: "onyx" } });
    request("p1", ["voice"]);
    await runDentvidChange({ requestId: "p1" });
    expect(prepareNarration.mock.calls[0][3].eleven.voiceId).toBe(ELEVEN_VOICES.en.female);
    expect(item().plan.backgrounds).toEqual(PHOTOS);
  });

  it("counts as one change: three a week, the fourth refused by the spend guard before any paid call", async () => {
    for (const id of ["c1", "c2", "c3"]) {
      request(id, ["voice"]);
      expect(await runDentvidChange({ requestId: id })).toEqual({ status: "done" });
    }
    request("c4", ["photos"]);
    expect(await runDentvidChange({ requestId: "c4" })).toEqual({ status: "failed", reason: "busy" });
    expect(prepareNarration).toHaveBeenCalledTimes(3);
  });

  it("a render that fails: request failed, old video and approval kept", async () => {
    renderPlan.mockRejectedValueOnce(new Error("render crashed"));
    request("p1", ["voice"]);
    expect(await runDentvidChange({ requestId: "p1" })).toEqual({ status: "failed", reason: "technical" });
    expect(item()).toMatchObject({ video_path: `${A.owner}/old.mp4`, approval: "approved" });
    expect(liman.files.has(`${A.owner}/old.mp4`)).toBe(true);
  });

  it("a narration that fails never leaves a silent video in its place", async () => {
    prepareNarration.mockRejectedValueOnce(new Error("tts down"));
    request("p1", ["voice"]);
    expect(await runDentvidChange({ requestId: "p1" })).toEqual({ status: "failed", reason: "technical" });
    expect(renderPlan).not.toHaveBeenCalled();
    expect(item().video_path).toBe(`${A.owner}/old.mp4`);
  });
});

describe("other voice stays with the video", () => {
  it("a later photos-only change, a later rewrite and a restyle all keep the narrator picked for it", async () => {
    request("v", ["voice"]);
    await runDentvidChange({ requestId: "v" });
    expect(item().plan.voiceover).toMatchObject({ voice: "onyx", picked: true });

    request("p", ["photos"]);
    await runDentvidChange({ requestId: "p" });
    expect(prepareNarration.mock.calls[1][3].eleven.voiceId).toBe(ELEVEN_VOICES.en.male);
    expect(item().plan.voiceover).toMatchObject({ voice: "onyx", picked: true });

    request("n", [], "Mention soft bristles");
    makes();
    await runDentvidChange({ requestId: "n" });
    expect(produceVideo.mock.calls[0][1].narratorVoice).toBe("male");
    expect(prepareNarration.mock.calls[2][3].eleven.voiceId).toBe(ELEVEN_VOICES.en.male);
  });

  it("a restyle keeps a picked narrator, and writes the voice it used back to the plan", async () => {
    seed({ ...PLAN, voiceover: { ...PLAN.voiceover, voice: "onyx", picked: true } });
    expect(await runDentvidRestyle({ itemId: "item-a" })).toEqual({ ok: true });
    expect(prepareNarration.mock.calls[0][3].eleven.voiceId).toBe(ELEVEN_VOICES.en.male);
    expect(item().plan.voiceover).toMatchObject({ voice: "onyx", picked: true });
  });

  it("a restyle after the clinic changed its narrator: the new voice, written to the plan, so Other voice then switches from it", async () => {
    liman.rows("dentvid_clinics")[0].profile = { ...PROFILE, narratorVoice: "male" };
    expect(await runDentvidRestyle({ itemId: "item-a" })).toEqual({ ok: true });
    expect(prepareNarration.mock.calls[0][3].eleven.voiceId).toBe(ELEVEN_VOICES.en.male);
    // Before, the plan kept saying "nova" and "Other voice" picked the male narrator again: no change heard.
    expect(item().plan.voiceover).toEqual({ text: PLAN.voiceover.text, voice: "onyx" });
    request("v", ["voice"]);
    await runDentvidChange({ requestId: "v" });
    expect(prepareNarration.mock.calls[1][3].eleven.voiceId).toBe(ELEVEN_VOICES.en.female);
    expect(item().plan.voiceover).toMatchObject({ voice: "nova", picked: true });
  });

  it("other voice twice is back on the clinic's narrator, and the mark goes", async () => {
    for (const id of ["v1", "v2"]) {
      request(id, ["voice"]);
      await runDentvidChange({ requestId: id });
    }
    expect(prepareNarration.mock.calls[1][3].eleven.voiceId).toBe(ELEVEN_VOICES.en.female);
    expect(item().plan.voiceover).toEqual({ text: PLAN.voiceover.text, voice: "nova" });
  });
});

describe("different photos never brings an earlier set back", () => {
  it("each tap shows photos none of the earlier ones were", async () => {
    const seen = new Set(PHOTOS);
    for (const id of ["p1", "p2", "p3"]) {
      request(id, ["photos"]);
      expect(await runDentvidChange({ requestId: id })).toEqual({ status: "done" });
      const shown = item().plan.backgrounds as string[];
      for (const p of shown) expect(seen.has(p), `${id}: ${p} came back`).toBe(false);
      for (const p of shown) seen.add(p);
    }
  });
});

describe("a choice that cannot apply is refused before anything is spent", () => {
  it("a stored plan the parser no longer takes: refused before the budget, nothing reserved", async () => {
    seed({ scenes: "broken", voiceover: PLAN.voiceover, backgrounds: PHOTOS });
    request("p1", ["voice"]);
    expect(await runDentvidChange({ requestId: "p1" })).toEqual({ status: "refused", reason: "not_possible" });
    expect(guardStore.values.size).toBe(0);
    expect(prepareNarration).not.toHaveBeenCalled();
  });


  it("other voice on a video without narration", async () => {
    const { voiceover: _none, ...silent } = PLAN;
    seed(silent);
    request("p1", ["voice"]);
    expect(await runDentvidChange({ requestId: "p1" })).toEqual({ status: "refused", reason: "not_possible" });
    expect(prepareNarration).not.toHaveBeenCalled();
    expect(guardStore.values.size).toBe(0);
  });

  it("unknown choices are ignored; with nothing left, nothing runs", async () => {
    request("p1", ["louder"]);
    expect(await runDentvidChange({ requestId: "p1" })).toEqual({ status: "refused", reason: "not_possible" });
    expect(produceVideo).not.toHaveBeenCalled();
    expect(guardStore.values.size).toBe(0);
  });
});

describe("shorter and calmer go into the one rewrite", () => {
  it("with a note: one produceVideo call carrying both choices; the clinic's narrator unchanged", async () => {
    request("p1", ["shorter", "calmer"], "Mention soft bristles");
    makes();
    expect(await runDentvidChange({ requestId: "p1" })).toEqual({ status: "done" });
    expect(produceVideo).toHaveBeenCalledTimes(1);
    const [, profile, , , , change] = produceVideo.mock.calls[0];
    expect(change).toMatchObject({ note: "Mention soft bristles", presets: ["shorter", "calmer"], photoSeed: "item-a" });
    // The video's photos travel with it, so a plain rewrite keeps them.
    expect(change.base.backgrounds).toEqual(PHOTOS);
    expect(profile.narratorVoice).toBe("female");
  });

  it("without a note, shorter alone still rewrites", async () => {
    request("p1", ["shorter"]);
    makes();
    await runDentvidChange({ requestId: "p1" });
    expect(produceVideo.mock.calls[0][5]).toMatchObject({ note: "", presets: ["shorter"] });
  });

  it("a note with other voice: the rewrite is narrated by the other narrator", async () => {
    request("p1", ["voice", "photos"], "Say soft bristles twice");
    makes();
    await runDentvidChange({ requestId: "p1" });
    const [, profile, , , , change] = produceVideo.mock.calls[0];
    expect(profile.narratorVoice).toBe("male");
    expect(change.presets).toEqual(["voice", "photos"]);
    expect(prepareNarration.mock.calls[0][3].eleven.voiceId).toBe(ELEVEN_VOICES.en.male);
  });
});

describe("before migration 0041", () => {
  it("a request with an empty note and no column to carry its choices: refused uncounted, nothing reserved", async () => {
    dbOpts.missingColumns = { dentvid_change_requests: ["presets"] };
    liman.rows("dentvid_change_requests").push({ id: "e", clinic_id: A.clinic, owner_id: A.owner, item_id: "item-a", note: "", status: "queued" });
    expect(await runDentvidChange({ requestId: "e" })).toEqual({ status: "refused", reason: "not_possible" });
    expect(produceVideo).not.toHaveBeenCalled();
    expect(guardStore.values.size).toBe(0);
  });


  it("a note-only change still runs when the presets column is missing", async () => {
    dbOpts.missingColumns = { dentvid_change_requests: ["presets"] };
    liman.rows("dentvid_change_requests").push({ id: "old", clinic_id: A.clinic, owner_id: A.owner, item_id: "item-a", note: "Make it shorter", status: "queued" });
    makes();
    expect(await runDentvidChange({ requestId: "old" })).toEqual({ status: "done" });
    expect(produceVideo.mock.calls[0][5]).toMatchObject({ note: "Make it shorter", presets: [] });
  });
});
