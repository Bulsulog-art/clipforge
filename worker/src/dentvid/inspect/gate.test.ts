import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { VideoPackage } from "../../dental/week.js";
import type { ScenePlan } from "../../remotion/scene-plan.js";
import { MemoryOpsStore, type OwnerAlert } from "../ops-alert.js";
import { REVOICE_USD, REWRITE_USD } from "./cost.js";
import { cfgOf, evidence, fakeApi, finding, plan, readyPackage, reportJson } from "./fixtures.js";
import { HELD_PREFIX, VideoGate, VideoHeldError, isHeldError, type CheckArgs } from "./gate.js";
import type { Voice } from "./loop.js";
import type { Finding } from "./schema.js";
import { inspectSpendSince, recordInspectSpend } from "./spend.js";

let dir: string;
beforeAll(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "gate-test-"));
});
afterAll(() => fs.rm(dir, { recursive: true, force: true }));

const audio = (action: Finding["fix"]["action"], problem: string): Finding => finding(action, problem, { category: "audio", severity: "blocker" });

/** A gate over a scripted model: each inspection takes the next reply. Evidence is faked (three frames), the model call is the real code path. */
function setup(replies: Parameters<typeof fakeApi>[0], env: Record<string, string | undefined> = {}, checksByRender: Finding[][] = []) {
  const { api, calls } = fakeApi(replies);
  const alerts: OwnerAlert[] = [];
  const store = new MemoryOpsStore();
  let made = 0;
  let inspected = 0;
  const gate = new VideoGate({
    cfg: cfgOf(env),
    api: () => {
      made++;
      return api;
    },
    clinic: { id: "clinic-1", name: "Northside Dental" },
    week: "2026-12-14",
    ctx: { clinicName: "Northside Dental", language: "en" },
    evidence: (subject) => evidence(dir, subject, checksByRender[inspected++] ?? []),
    record: (usd, info) => recordInspectSpend(store, { usd, clinic: "clinic-1", ...info }),
    alert: async (_k, a) => void alerts.push(a),
  });
  const renders: ScenePlan[] = [];
  const revoices: ScenePlan[] = [];
  const args = (over: Partial<CheckArgs> = {}): CheckArgs => ({
    topic: { title: "Bleeding gums", service: "periodontal care" },
    plan: plan(),
    voice: { voiceoverPath: path.join(dir, "voice.mp3"), voiceSeconds: 16, pauses: [] },
    rendered: { videoPath: path.join(dir, "video.mp4"), loudness: { I: -14, TP: -1.5 }, shownClips: [] },
    workDir: dir,
    render: async (p: ScenePlan, _v: Voice) => {
      renders.push(p);
      return { videoPath: path.join(dir, `video-fix${renders.length}.mp4`), loudness: { I: -14, TP: -1.5 } };
    },
    revoice: async (p) => {
      revoices.push(p);
      return { voice: { voiceoverPath: path.join(dir, `voice-rv${revoices.length}.mp3`), voiceSeconds: 16, pauses: [] }, plan: p, usd: 0.12 };
    },
    otherPhotos: () => ["library/gums-2.jpg", "library/gums-3.jpg"],
    ...over,
  });
  return { gate, calls, alerts, store, renders, revoices, args, apisMade: () => made };
}
const passThrough = async (): Promise<VideoPackage> => {
  throw new Error("no rewrite expected");
};

describe("clean video", () => {
  it("is delivered: one inspection, no repair, no alert, and the spend is metered", async () => {
    const t = setup([reportJson(3)]);
    const a = t.args();
    const out = await t.gate.check(a);
    expect(out.status).toBe("clean");
    expect(out.rendered.videoPath).toBe(a.rendered.videoPath);
    const pkg = readyPackage(out.rendered.videoPath);
    expect(await t.gate.settle([pkg], passThrough)).toEqual([pkg]);
    expect(t.calls).toHaveLength(1);
    expect(t.renders).toHaveLength(0);
    expect(t.alerts).toHaveLength(0);
    const spent = await inspectSpendSince(t.store, Date.now() - 60_000);
    expect(spent).toMatchObject({ inspections: 1, revoices: 0 });
    expect(spent.usd).toBeCloseTo(0.09, 4);
  });
});

describe("fixable video", () => {
  it("a wrong photo: other photos, rendered again, inspected again, delivered with the new photos on its plan", async () => {
    const t = setup([reportJson(3, [finding("repick_photo", "The photo shows braces, the video is about gums")]), reportJson(3)]);
    const out = await t.gate.check(t.args());
    expect(out).toMatchObject({ status: "clean", repairs: ["other photos"] });
    expect(t.renders).toHaveLength(1);
    expect(t.renders[0].backgrounds).toEqual(["library/gums-2.jpg", "library/gums-3.jpg"]);
    expect(out.rendered.videoPath).toMatch(/video-fix1\.mp4$/);
    const [pkg] = await t.gate.settle([readyPackage(out.rendered.videoPath)], passThrough);
    expect(pkg.status).toBe("ready");
    expect(pkg.status === "ready" && pkg.plan.backgrounds).toEqual(["library/gums-2.jpg", "library/gums-3.jpg"]);
    expect(t.alerts).toHaveLength(0);
    expect(out.budget).toMatchObject({ rounds: 1, inspections: 2 });
  });

  it("a wrong stock clip: the clips shown are avoided and none is kept", async () => {
    const stock = plan({ scenes: [{ kind: "hook", text: "Bleeding gums are not normal", seconds: 3 }, { kind: "footage", source: { type: "stock", query: "dentist gums", clipId: 111 }, caption: "Often the first sign", seconds: 5 } as never, { kind: "cta", text: "Book a check.", seconds: 4 }] });
    const t = setup([reportJson(3, [finding("repick_clip", "The clip shows a child, the text is about adults")]), reportJson(3)]);
    const out = await t.gate.check(t.args({ plan: stock, rendered: { videoPath: path.join(dir, "video.mp4"), shownClips: [111] } }));
    expect(out).toMatchObject({ status: "clean", repairs: ["other stock clips"] });
    expect((t.renders[0] as ScenePlan & { footageAvoid?: number[] }).footageAvoid).toEqual([111]);
    expect(JSON.stringify(t.renders[0].scenes)).not.toContain("clipId");
  });

  it("a narration that does not say the script: made again once (paid, counted), then clean", async () => {
    const t = setup([reportJson(3), reportJson(3)], {}, [[audio("revoice", "The narration does not say the approved script")], []]);
    const out = await t.gate.check(t.args());
    expect(out).toMatchObject({ status: "clean", repairs: ["narration made again"] });
    expect(t.revoices).toHaveLength(1);
    expect(out.voice.voiceoverPath).toMatch(/voice-rv1/);
    expect(out.budget.revoices).toBe(1);
    expect(out.budget.usd).toBeCloseTo(0.09 + 0.12 + 0.09, 4);
  });

  it("loudness outside the band: rendered again once", async () => {
    const t = setup([reportJson(3), reportJson(3)], {}, [[audio("rerender", "Loudness -16.2 LUFS, outside -14 ±1.")], []]);
    const out = await t.gate.check(t.args());
    expect(out).toMatchObject({ status: "clean", repairs: ["rendered again"] });
  });

  it("a text finding: the writer and reviewers again with the inspector's note, then the new render is inspected and delivered", async () => {
    const t = setup([reportJson(3, [finding("rewrite", 'The card says "gum desease"', { category: "text", fix: { action: "rewrite", instruction: 'Spell "disease" correctly on card 2.' } })]), reportJson(3)]);
    const first = await t.gate.check(t.args());
    expect(first.status).toBe("needs_rewrite");
    const notes: string[] = [];
    const [pkg] = await t.gate.settle([readyPackage(first.rendered.videoPath)], async (p, note) => {
      notes.push(note);
      const again = await t.gate.check(t.args({ rendered: { videoPath: path.join(dir, "video-rewritten.mp4") } }));
      return { ...p, videoPath: again.rendered.videoPath };
    });
    expect(notes).toEqual(['Spell "disease" correctly on card 2.']);
    expect(pkg).toMatchObject({ status: "ready", videoPath: path.join(dir, "video-rewritten.mp4") });
    expect(t.gate.budgetOf("Bleeding gums")).toMatchObject({ rounds: 1, inspections: 2 });
    expect(t.gate.budgetOf("Bleeding gums").usd).toBeCloseTo(0.09 + REWRITE_USD + 0.09, 4);
    expect(t.alerts).toHaveLength(0);
  });
});

describe("unfixable video", () => {
  const expectHeld = (pkg: VideoPackage, re: RegExp) => {
    expect(pkg.status).toBe("rejected");
    if (pkg.status !== "rejected") return;
    expect(pkg.error).toMatch(re);
    expect(pkg.error?.startsWith(HELD_PREFIX)).toBe(true);
    expect(isHeldError(new Error(pkg.error))).toBe(true);
  };

  it("still not clean after two repair rounds: held, not delivered, the owner is alerted", async () => {
    const bad = reportJson(3, [finding("repick_photo", "The photo shows braces, the video is about gums")]);
    const t = setup([bad, bad, bad]);
    const out = await t.gate.check(t.args());
    expect(out.status).toBe("held");
    expect(out.reason).toMatch(/still not clean after 2 repair rounds/);
    expect(out.budget).toMatchObject({ rounds: 2, inspections: 3 });
    expect(t.calls).toHaveLength(3);
    const [pkg] = await t.gate.settle([readyPackage(out.rendered.videoPath)], passThrough);
    expectHeld(pkg, /still not clean after 2 repair rounds/);
    expect(t.alerts).toHaveLength(1);
    expect(t.alerts[0]).toMatchObject({ severity: "warning", clinic: { id: "clinic-1" } });
    expect(t.alerts[0].what.join(" ")).toMatch(/Bleeding gums.*was held/);
    expect(t.alerts[0].done.join(" ")).toMatch(/not in the clinic's library/);
  });

  it("a finding with no automatic fix: held at once, no repair paid for", async () => {
    const t = setup([reportJson(3, [finding("none", "The clinic's logo is cut off in every frame", { category: "logo", severity: "blocker" })])]);
    const out = await t.gate.check(t.args());
    expect(out.status).toBe("held");
    expect(t.renders).toHaveLength(0);
    expectHeld((await t.gate.settle([readyPackage(out.rendered.videoPath)], passThrough))[0], /no automatic fix/);
    expect(t.alerts).toHaveLength(1);
  });

  it("the narration is made again at most once: wrong a second time means held", async () => {
    const wrong = [audio("revoice", "The narration does not say the approved script")];
    const t = setup([reportJson(3)], {}, [wrong, wrong, wrong]);
    const out = await t.gate.check(t.args());
    expect(out.status).toBe("held");
    expect(out.reason).toMatch(/already made again once/);
    expect(t.revoices).toHaveLength(1);
    expect(out.budget.revoices).toBe(1);
  });

  it("a rewrite the reviewers turn down: held with both reasons", async () => {
    const t = setup([reportJson(3, [finding("rewrite", "A sentence on card 2 is not natural English", { category: "script" })])]);
    const first = await t.gate.check(t.args());
    const pkg0 = readyPackage(first.rendered.videoPath);
    const [pkg] = await t.gate.settle([pkg0], async () => ({ status: "rejected", topic: pkg0.topic, stage: "script", reasons: ["compliance: outcome promise"] }));
    expectHeld(pkg, /did not pass the reviewers \(compliance: outcome promise\)/);
    expect(t.alerts).toHaveLength(1);
  });

  it("a rewrite that still has a text finding after the second round: held", async () => {
    const bad = reportJson(3, [finding("rewrite", "Typo on card 2", { category: "text" })]);
    const t = setup([bad]);
    let n = 0;
    const first = await t.gate.check(t.args());
    const [pkg] = await t.gate.settle([readyPackage(first.rendered.videoPath)], async (p) => {
      const again = await t.gate.check(t.args({ rendered: { videoPath: path.join(dir, `video-rw${++n}.mp4`) } }));
      return { ...p, videoPath: again.rendered.videoPath };
    });
    expect(n).toBe(2);
    expectHeld(pkg, /still not clean after 2 repair rounds/);
  });

  it("a render nobody inspected is never delivered", async () => {
    const t = setup([reportJson(3)]);
    const [pkg] = await t.gate.settle([readyPackage(path.join(dir, "somewhere-else.mp4"))], passThrough);
    expectHeld(pkg, /never inspected/);
    expect(t.alerts).toHaveLength(1);
  });

  it("mustBeClean (changes, restyles, second languages): throws, so the old video stays, and alerts", async () => {
    const t = setup([reportJson(3, [finding("none", "The logo is cut off", { category: "logo" })])]);
    await expect(t.gate.mustBeClean(t.args(), "change request")).rejects.toBeInstanceOf(VideoHeldError);
    expect(t.alerts).toHaveLength(1);
    const ok = setup([reportJson(3)]);
    expect((await ok.gate.mustBeClean(ok.args(), "restyle")).status).toBe("clean");
  });
});

describe("spend cap", () => {
  it("reached before the next inspection: held, and no further call is made", async () => {
    const bad = reportJson(3, [finding("repick_photo", "Wrong photo")]);
    const t = setup([bad, bad, bad], { DENTVID_INSPECT_USD_CAP: "0.25" });
    const out = await t.gate.check(t.args());
    expect(out.status).toBe("held");
    expect(out.reason).toMatch(/spend cap reached/);
    expect(t.calls).toHaveLength(2);
    expect(out.budget.usd).toBeLessThanOrEqual(0.25);
    const [pkg] = await t.gate.settle([readyPackage(out.rendered.videoPath)], passThrough);
    expect(pkg.status).toBe("rejected");
    expect(t.alerts).toHaveLength(1);
  });

  it("the paid re-voice counts toward it: not made when it would not fit", async () => {
    const t = setup([reportJson(3)], { DENTVID_INSPECT_USD_CAP: String(0.09 + REVOICE_USD) }, [[audio("revoice", "The narration does not say the approved script")]]);
    const out = await t.gate.check(t.args());
    expect(out.status).toBe("held");
    expect(out.reason).toMatch(/spend cap reached before the narration could be made again/);
    expect(t.revoices).toHaveLength(0);
  });

  it("a rewrite is not started when it would not fit", async () => {
    const t = setup([reportJson(3, [finding("rewrite", "Typo", { category: "text" })])], { DENTVID_INSPECT_USD_CAP: "0.3" });
    const first = await t.gate.check(t.args());
    const [pkg] = await t.gate.settle([readyPackage(first.rendered.videoPath)], passThrough);
    expect(pkg.status === "rejected" && pkg.error).toMatch(/spend cap reached before its text could be rewritten/);
  });
});

describe("the inspector cannot run", () => {
  it("LLM_PROVIDER=openai: no Anthropic client is made, no call, held, alert", async () => {
    const t = setup([reportJson(3)], { LLM_PROVIDER: "openai" });
    const out = await t.gate.check(t.args());
    expect(out.status).toBe("held");
    expect(out.reason).toMatch(/not inspected.*Claude-only/);
    expect(t.apisMade()).toBe(0);
    expect(t.calls).toHaveLength(0);
    const [pkg] = await t.gate.settle([readyPackage(out.rendered.videoPath)], passThrough);
    expect(pkg.status).toBe("rejected");
    expect(t.alerts).toHaveLength(1);
  });

  it.each([
    ["Claude is down", new Error("503 service unavailable")],
    ["Claude refuses", { stop_reason: "refusal" }],
    ["the reply is malformed", "I think it is fine"],
  ])("%s: held and alerted, never delivered unchecked", async (_n, reply) => {
    const t = setup([reply as never]);
    const out = await t.gate.check(t.args());
    expect(out.status).toBe("held");
    expect(out.reason).toMatch(/^not inspected/);
    const [pkg] = await t.gate.settle([readyPackage(out.rendered.videoPath)], passThrough);
    expect(pkg.status).toBe("rejected");
    expect(t.alerts).toHaveLength(1);
  });

  it("the evidence cannot be gathered: held", async () => {
    const t = setup([reportJson(3)]);
    const gate = new VideoGate({ cfg: cfgOf(), api: () => fakeApi([reportJson(3)]).api, clinic: { id: "c" }, ctx: {}, evidence: async () => Promise.reject(new Error("ffmpeg: no such file")) });
    const out = await gate.check(t.args());
    expect(out).toMatchObject({ status: "held" });
    expect(out.reason).toMatch(/ffmpeg: no such file/);
  });
});

describe("switched off (DENTVID_INSPECT=off)", () => {
  it("passes everything through untouched and calls nothing", async () => {
    const t = setup([reportJson(3)], { DENTVID_INSPECT: "off" });
    expect((await t.gate.check(t.args())).status).toBe("clean");
    const pkgs = [readyPackage(path.join(dir, "x.mp4"))];
    expect(await t.gate.settle(pkgs, passThrough)).toBe(pkgs);
    expect(t.calls).toHaveLength(0);
  });
});

describe("shadow mode (DENTVID_INSPECT unset or shadow): report only", () => {
  const bad = (n = 3) => reportJson(n, [finding("repick_photo", "The photo shows braces, the video is about gums")]);

  it("never holds, repairs or re-voices: a video with findings is delivered exactly as rendered", async () => {
    const t = setup([bad()], { DENTVID_INSPECT: "shadow" }, [[audio("revoice", "The narration does not say the approved script")]]);
    const a = t.args();
    const out = await t.gate.check(a);
    expect(out).toMatchObject({ status: "clean", repairs: [], findings: [] });
    expect(out.rendered).toBe(a.rendered);
    expect(out.plan).toBe(a.plan);
    expect(out.voice).toBe(a.voice);
    expect(t.calls).toHaveLength(1);
    expect(t.renders).toHaveLength(0);
    expect(t.revoices).toHaveLength(0);
    const pkgs = [readyPackage(out.rendered.videoPath)];
    expect(await t.gate.settle(pkgs, passThrough)).toBe(pkgs);
  });

  it("is the default when the variable is unset", async () => {
    const t = setup([bad()], { DENTVID_INSPECT: undefined });
    const pkgs = [readyPackage((await t.gate.check(t.args())).rendered.videoPath)];
    expect(await t.gate.settle(pkgs, passThrough)).toBe(pkgs);
    expect(t.renders).toHaveLength(0);
    expect(t.calls).toHaveLength(1);
  });

  it("sends the owner one short digest per week round: counts, the flagged videos with their findings, the spend", async () => {
    const t = setup([reportJson(3), bad(), reportJson(3), new Error("529 overloaded"), reportJson(3)], { DENTVID_INSPECT: "shadow" });
    const pkgs: VideoPackage[] = [];
    for (let i = 1; i <= 5; i++) pkgs.push(readyPackage((await t.gate.check(t.args({ topic: { title: `Topic ${i}` }, rendered: { videoPath: path.join(dir, `shadow-${i}.mp4`) } }))).rendered.videoPath, plan(), `Topic ${i}`));
    expect(t.alerts).toHaveLength(0);
    const settled = await t.gate.settle(pkgs, passThrough);
    expect(settled.map((p) => p.status)).toEqual(Array(5).fill("ready"));
    expect(t.alerts).toHaveLength(1);
    const d = t.alerts[0];
    expect(d.titleEn).toMatch(/shadow mode.*deliveries unchanged/);
    expect(d.what[0]).toMatch(/5 videos inspected .*: 3 clean, 1 would have been repaired or held, 1 could not be inspected\. Spend: \$0\.36\./);
    expect(d.facts?.map((f) => f[0])).toEqual(["Topic 2", "Topic 4"]);
    expect(d.facts?.[0][1]).toMatch(/imagery\/major, fix repick_photo: The photo shows braces/);
    expect(d.facts?.[1][1]).toMatch(/not inspected: .*529 overloaded/);
    expect(d.done[0]).toMatch(/Nothing was held, repaired or re-voiced/);
    // Nothing new, nothing sent.
    await t.gate.settle(pkgs, passThrough);
    expect(t.alerts).toHaveLength(1);
  });

  it("an all-clean week still gets its digest, marked good, with nothing to do", async () => {
    const t = setup([reportJson(3)], { DENTVID_INSPECT: "shadow" });
    const out = await t.gate.check(t.args());
    await t.gate.settle([readyPackage(out.rendered.videoPath)], passThrough);
    expect(t.alerts[0]).toMatchObject({ severity: "good", todo: [] });
  });

  it("the spend is metered like any inspection", async () => {
    const t = setup([bad()], { DENTVID_INSPECT: "shadow" });
    await t.gate.check(t.args());
    expect(await inspectSpendSince(t.store, Date.now() - 60_000)).toMatchObject({ inspections: 1, revoices: 0, rewrites: 0 });
  });

  it("an inspector that cannot run costs no delivery: Claude down, Anthropic not allowed, evidence that throws", async () => {
    for (const t of [setup([new Error("503")], { DENTVID_INSPECT: "shadow" }), setup([reportJson(3)], { DENTVID_INSPECT: "shadow", LLM_PROVIDER: "openai" })]) {
      const a = t.args();
      const out = await t.gate.check(a);
      expect(out.status).toBe("clean");
      expect(out.rendered).toBe(a.rendered);
    }
    const t = setup([reportJson(3)]);
    const gate = new VideoGate({ cfg: cfgOf({ DENTVID_INSPECT: "shadow" }), api: () => fakeApi([reportJson(3)]).api, clinic: { id: "c" }, ctx: {}, evidence: async () => Promise.reject(new Error("ffmpeg: no such file")), alert: async () => Promise.reject(new Error("mail down")) });
    const a = t.args();
    expect((await gate.check(a)).rendered).toBe(a.rendered);
    const pkgs = [readyPackage(a.rendered.videoPath)];
    expect(await gate.settle(pkgs, passThrough)).toBe(pkgs);
  });

  it("mustBeClean (changes, restyles, second languages) never throws in shadow; the owner hears only about a video that would not have passed", async () => {
    const t = setup([bad()], { DENTVID_INSPECT: "shadow" });
    const a = t.args();
    const out = await t.gate.mustBeClean(a, "change request");
    expect(out.rendered).toBe(a.rendered);
    expect(t.alerts).toHaveLength(1);
    expect(t.alerts[0].what[0]).toMatch(/1 video inspected \(change request/);
    const ok = setup([reportJson(3)], { DENTVID_INSPECT: "shadow" });
    await ok.gate.mustBeClean(ok.args(), "restyle");
    expect(ok.alerts).toHaveLength(0);
  });

  it("the paid transcription is part of what an inspection costs", async () => {
    const { api } = fakeApi([reportJson(3)]);
    const gate = new VideoGate({ cfg: cfgOf(), api: () => api, clinic: { id: "c" }, ctx: {}, evidence: async (subject) => ({ ...(await evidence(dir, subject)), transcriptUsd: 0.004 }) });
    const t = setup([reportJson(3)]);
    const out = await gate.check(t.args());
    expect(out.budget.usd).toBeCloseTo(0.094, 4);
  });
});

describe("a week of five", () => {
  it("four clean and one held: four are delivered, the fifth is rejected with a reason, one alert", async () => {
    const t = setup([reportJson(3), reportJson(3), reportJson(3, [finding("none", "A frame shows a watermark", { severity: "blocker" })]), reportJson(3), reportJson(3)]);
    const pkgs: VideoPackage[] = [];
    for (let i = 1; i <= 5; i++) {
      const title = `Topic ${i}`;
      const out = await t.gate.check(t.args({ topic: { title }, rendered: { videoPath: path.join(dir, `week-${i}.mp4`) } }));
      pkgs.push(readyPackage(out.rendered.videoPath, plan(), title));
    }
    const settled = await t.gate.settle(pkgs, passThrough);
    expect(settled.map((p) => p.status)).toEqual(["ready", "ready", "rejected", "ready", "ready"]);
    expect(t.alerts).toHaveLength(1);
    expect(t.alerts[0].what[0]).toContain("Topic 3");
  });
});
