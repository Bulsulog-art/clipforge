import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryLiman } from "./memory-liman.js";

/**
 * A replacement for a declined video (replacement.ts): ONE new video on a
 * different topic, through the week's own writer and reviewers (produceWeek),
 * inside the spend guard, only for a paying clinic, never twice for one
 * declined video, never for a replacement, and never more than two a week.
 */

vi.mock("openai", () => ({ default: class {} }));
const produceWeek = vi.fn();
vi.mock("../dental/week.js", () => ({ produceVideo: vi.fn(), produceWeek }));
vi.mock("../dental/recording.js", () => ({ clipsFromRecording: vi.fn() }));
const prepareNarration = vi.fn();
vi.mock("../dental/narration-audio.js", () => ({ prepareNarration }));
const renderPlan = vi.fn();
vi.mock("../remotion/render-plan.js", () => ({ renderPlan }));
vi.mock("../dental/questions.js", () => ({ patientSearches: vi.fn(async () => []) }));
vi.mock("./notify.js", () => ({ notifyReady: vi.fn(async () => true), sendReadyAtCivilHour: vi.fn() }));
vi.mock("./change-notice.js", () => ({ sendChangeNotice: vi.fn() }));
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
const B = { clinic: "9a9a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d", owner: "2d2d4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e" };
const PROFILE = { name: "Sample Dental Practice", country: "US", language: "en", services: ["Whitening", "Implants"] };
const TOPIC = { title: "Whitening and sensitivity", pillar: "myth", question: "Does whitening hurt?", hook: "That twinge after whitening?", service: "Whitening" };
const NEW_TOPIC = { title: "How long a filling lasts", pillar: "education", question: "How long does a filling last?", hook: "A filling is not forever.", service: "Fillings" };

const liman = memoryLiman();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => liman }));
process.env.DENTVID_SUPABASE_URL = "http://liman.test";
process.env.DENTVID_SERVICE_ROLE_KEY = "x";

const { configureSpend, _setStoreRetryMs, _setPreflight, runDentvidWeek } = await import("./jobs.js");
const { runDentvidReplacement } = await import("./replacement.js");
const { MemoryGuardStore, SpendGuard, guardConfig } = await import("./spend-guard.js");
const { configureOps } = await import("./ops.js");
const { MemoryOpsStore, _resetLocalOnce } = await import("./ops-alert.js");
const { weekOf } = await import("./schedule.js");

const WEEK = weekOf(new Date());
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "replacement-"));
let mails: { subject: string; text: string }[];
let spendAlerts: string[];
let guardStore: InstanceType<typeof MemoryGuardStore>;

const video = (id: string, who: typeof A, extra: Record<string, unknown> = {}) => ({
  id,
  clinic_id: who.clinic,
  owner_id: who.owner,
  kind: "generated",
  status: "ready",
  approval: "rejected",
  title: TOPIC.title,
  topic: TOPIC,
  plan: { scenes: [] },
  video_path: `${who.owner}/${id}.mp4`,
  thumb_path: null,
  week_of: WEEK,
  ...extra,
});

function seed() {
  liman.tables.clear();
  liman.files.clear();
  liman.tables.set("dentvid_clinics", [
    { id: A.clinic, owner_id: A.owner, plan: "active", plan_tier: "starter", profile: PROFILE, logo_path: null },
    { id: B.clinic, owner_id: B.owner, plan: "active", plan_tier: "starter", profile: PROFILE, logo_path: null },
  ]);
  liman.tables.set("dentvid_items", [video("a1", A), video("a2", A), video("a3", A), video("b1", B)]);
  liman.tables.set("dentvid_replacements", []);
  liman.tables.set("dentvid_skip_weeks", []);
}

const ask = (sourceId: string, who: typeof A, slot = 1, extra: Record<string, unknown> = {}) =>
  liman.rows("dentvid_replacements").push({ source_item_id: sourceId, clinic_id: who.clinic, owner_id: who.owner, week_of: WEEK, slot, status: "queued", replacement_item_id: null, ...extra });
const req = (sourceId: string) => liman.rows("dentvid_replacements").find((r) => r.source_item_id === sourceId)!;
const items = (clinic: string) => liman.rows("dentvid_items").filter((r) => r.clinic_id === clinic);
const spent = () => [...guardStore.values.entries()].filter(([, v]) => v !== 0);

/** produceWeek as the real one calls it: one topic rendered through the job's render(), or all turned down. */
function makes(outcome: "ready" | "checks" | "technical") {
  produceWeek.mockImplementationOnce(async (deps: { render: (plan: unknown, topic: unknown) => Promise<string> }) => {
    if (outcome === "checks") return [{ status: "rejected", topic: NEW_TOPIC, stage: "script", reasons: ["promises a result"] }];
    if (outcome === "technical") return [{ status: "rejected", topic: NEW_TOPIC, stage: "script", reasons: [], error: "render crashed" }];
    const videoPath = await deps.render({ scenes: [], voiceover: { text: "A filling does not last forever.", voice: "nova" } }, NEW_TOPIC);
    return [{ status: "ready", approval: "pending", topic: NEW_TOPIC, plan: { scenes: [{ kind: "hook", text: "New" }] }, copy: { caption: "New caption", hashtags: [] }, checks: {}, videoPath }];
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  seed();
  _resetLocalOnce();
  _setStoreRetryMs(1);
  _setPreflight(async () => ({ ok: true }));
  mails = [];
  spendAlerts = [];
  configureOps({ store: new MemoryOpsStore(), send: async (m) => (mails.push(m), true), env: {} });
  guardStore = new MemoryGuardStore();
  configureSpend({ guard: new SpendGuard(guardStore, () => guardConfig({})), alert: async (subject) => (spendAlerts.push(subject), true) });
  prepareNarration.mockImplementation(async (plan: unknown) => ({ plan, voiceoverPath: "/tmp/v.wav", voiceSeconds: 6, pauses: [] }));
  renderPlan.mockImplementation(async () => {
    const out = path.join(DIR, `${Math.random()}.mp4`);
    fs.writeFileSync(out, "");
    return { outputPath: out };
  });
});

describe("a declined video gets one replacement on a different topic", () => {
  it("makes one video through the week's own path, in the same week, awaiting approval, and counts the spend", async () => {
    ask("a1", A);
    makes("ready");
    const r = await runDentvidReplacement({ sourceItemId: "a1" });
    expect(r.status).toBe("done");
    // The week's writer and reviewers, for ONE video, told what to stay away from.
    expect(produceWeek).toHaveBeenCalledTimes(1);
    const [, profile, opts] = produceWeek.mock.calls[0];
    expect(profile).toMatchObject({ name: "Sample Dental Practice" });
    expect(opts).toMatchObject({ count: 1, weekOf: WEEK, clinicId: A.clinic });
    expect(opts.avoidTitles).toContain(TOPIC.title);
    const made = items(A.clinic).find((i) => i.id === r.itemId)!;
    // approval is left to the database default (pending): the dentist approves it like any other video.
    expect(made.approval ?? "pending").toBe("pending");
    expect(made).toMatchObject({ kind: "generated", status: "ready", week_of: WEEK, title: NEW_TOPIC.title, owner_id: A.owner });
    expect((made.topic as { replacementOf?: string }).replacementOf).toBe("a1");
    expect(String(made.video_path).startsWith(`${A.owner}/`)).toBe(true);
    expect(req("a1")).toMatchObject({ status: "done", reason: null, replacement_item_id: r.itemId });
    // The declined video is untouched, and so is the other clinic.
    expect(items(A.clinic).find((i) => i.id === "a1")).toMatchObject({ approval: "rejected", video_path: `${A.owner}/a1.mp4` });
    expect(items(B.clinic)).toHaveLength(1);
    // Counted where every other operation is counted: the day and month totals, the clinic's day, and the weekly cap.
    const keys = spent().map(([k]) => k);
    expect(keys.some((k) => k.startsWith("dv:spend:usd:day:"))).toBe(true);
    expect(keys.some((k) => k.startsWith(`dv:spend:usd:clinic:${A.clinic}:`))).toBe(true);
    expect(guardStore.values.get(`dv:spend:ops:replacement:${A.clinic}:${WEEK}`)).toBe(1);
    expect(mails).toEqual([]);
  });

  it("a duplicate delivery of the job makes nothing more", async () => {
    ask("a1", A);
    makes("ready");
    await runDentvidReplacement({ sourceItemId: "a1" });
    expect(await runDentvidReplacement({ sourceItemId: "a1" })).toMatchObject({ status: "skipped" });
    expect(produceWeek).toHaveBeenCalledTimes(1);
    expect(items(A.clinic)).toHaveLength(4);
  });

  it("the cap: a third replacement in one clinic-week is refused by the guard before anything is spent", async () => {
    ask("a1", A, 1);
    ask("a2", A, 2);
    makes("ready");
    makes("ready");
    expect((await runDentvidReplacement({ sourceItemId: "a1" })).status).toBe("done");
    expect((await runDentvidReplacement({ sourceItemId: "a2" })).status).toBe("done");
    const before = JSON.stringify(spent());
    // A third request should not exist (the table has two slots); if one ever did, the guard still says no.
    ask("a3", A, 3);
    expect(await runDentvidReplacement({ sourceItemId: "a3" })).toEqual({ status: "failed", reason: "busy" });
    expect(produceWeek).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(spent())).toBe(before);
    expect(req("a3")).toMatchObject({ status: "failed", reason: "busy" });
    expect(spendAlerts.length).toBe(1);
    expect(items(A.clinic)).toHaveLength(5);
  });

  it("a replacement that is declined in turn is never replaced (no loop)", async () => {
    ask("a1", A);
    makes("ready");
    const first = await runDentvidReplacement({ sourceItemId: "a1" });
    // The dentist declines the replacement; suppose a request for it were queued anyway.
    const made = items(A.clinic).find((i) => i.id === first.itemId)!;
    made.approval = "rejected";
    ask(first.itemId!, A, 2);
    expect(await runDentvidReplacement({ sourceItemId: first.itemId! })).toEqual({ status: "refused", reason: "not_possible" });
    expect(produceWeek).toHaveBeenCalledTimes(1);
    expect(guardStore.values.get(`dv:spend:ops:replacement:${A.clinic}:${WEEK}`)).toBe(1);
    // Also when only the mark on the video says so (the request row was never linked).
    liman.tables.set("dentvid_replacements", []);
    ask(first.itemId!, A, 1);
    expect(await runDentvidReplacement({ sourceItemId: first.itemId! })).toEqual({ status: "refused", reason: "not_possible" });
    expect(produceWeek).toHaveBeenCalledTimes(1);
  });

  it("the provider fails: the request is marked failed, nothing is stored, the owner is told, nothing is retried", async () => {
    ask("a1", A);
    makes("technical");
    expect(await runDentvidReplacement({ sourceItemId: "a1" })).toEqual({ status: "failed", reason: "technical" });
    expect(items(A.clinic)).toHaveLength(3);
    expect(req("a1")).toMatchObject({ status: "failed", reason: "technical", replacement_item_id: null });
    expect(mails).toHaveLength(1);
    // A second delivery finds a finished request.
    expect(await runDentvidReplacement({ sourceItemId: "a1" })).toMatchObject({ status: "skipped" });
    expect(produceWeek).toHaveBeenCalledTimes(1);
  });

  it("a thrown provider error (model or voice down mid-run) ends the same way", async () => {
    ask("a1", A);
    produceWeek.mockRejectedValueOnce(new Error("529 overloaded"));
    expect(await runDentvidReplacement({ sourceItemId: "a1" })).toEqual({ status: "failed", reason: "technical" });
    expect(items(A.clinic)).toHaveLength(3);
    expect(liman.files.size).toBe(0);
  });

  it("no topic passes the reviews: nothing is stored and the week keeps what it has", async () => {
    ask("a1", A);
    makes("checks");
    expect(await runDentvidReplacement({ sourceItemId: "a1" })).toEqual({ status: "refused", reason: "checks" });
    expect(items(A.clinic)).toHaveLength(3);
    expect(mails).toEqual([]);
  });

  it("taken back before the job ran: nothing is made, nothing is reserved", async () => {
    ask("a1", A);
    items(A.clinic).find((i) => i.id === "a1")!.approval = "pending";
    expect(await runDentvidReplacement({ sourceItemId: "a1" })).toEqual({ status: "refused", reason: "undone" });
    expect(await runDentvidReplacement({ sourceItemId: "gone" })).toMatchObject({ status: "skipped" });
    expect(produceWeek).not.toHaveBeenCalled();
    expect(spent()).toEqual([]);
  });

  it.each([
    ["cancelled", { plan: "cancelled" }],
    ["past due", { plan: "past_due" }],
    ["paused by the owner", { plan: "active", admin_paused_at: "2026-12-01T00:00:00Z" }],
  ])("a clinic that is %s gets no replacement and costs nothing", async (_name, patch) => {
    Object.assign(liman.rows("dentvid_clinics").find((c) => c.id === A.clinic)!, patch);
    ask("a1", A);
    expect(await runDentvidReplacement({ sourceItemId: "a1" })).toEqual({ status: "refused", reason: "no_plan" });
    expect(produceWeek).not.toHaveBeenCalled();
    expect(spent()).toEqual([]);
  });

  it("a skipped week gets no replacement", async () => {
    liman.rows("dentvid_skip_weeks").push({ clinic_id: A.clinic, owner_id: A.owner, week_of: WEEK });
    ask("a1", A);
    expect(await runDentvidReplacement({ sourceItemId: "a1" })).toEqual({ status: "refused", reason: "skipped" });
    expect(produceWeek).not.toHaveBeenCalled();
    expect(spent()).toEqual([]);
  });

  it("clinic A's request can never be for clinic B's video, and an old week is not topped up", async () => {
    ask("b1", A);
    expect(await runDentvidReplacement({ sourceItemId: "b1" })).toEqual({ status: "refused", reason: "not_possible" });
    liman.rows("dentvid_items").push(video("old", A, { week_of: "2026-01-05" }));
    ask("old", A, 2, { week_of: "2026-01-05" });
    expect(await runDentvidReplacement({ sourceItemId: "old" })).toEqual({ status: "refused", reason: "not_possible" });
    expect(produceWeek).not.toHaveBeenCalled();
    expect(items(B.clinic)).toHaveLength(1);
    expect(spent()).toEqual([]);
  });

  it("a provider known to be down before the start: nothing is reserved or made, the owner is told", async () => {
    _setPreflight(async () => ({ ok: false, provider: "elevenlabs", reason: "quota exceeded" }) as never);
    ask("a1", A);
    expect(await runDentvidReplacement({ sourceItemId: "a1" })).toEqual({ status: "failed", reason: "busy" });
    expect(produceWeek).not.toHaveBeenCalled();
    expect(spent()).toEqual([]);
    expect(mails).toHaveLength(1);
  });

  it("the spend guard refuses (a daily cap): failed as busy, nothing made", async () => {
    configureSpend({ guard: new SpendGuard(guardStore, () => ({ ...guardConfig({}), clinicDailyUsd: 0.1 })), alert: async (s) => (spendAlerts.push(s), true) });
    ask("a1", A);
    expect(await runDentvidReplacement({ sourceItemId: "a1" })).toEqual({ status: "failed", reason: "busy" });
    expect(produceWeek).not.toHaveBeenCalled();
    expect(spent()).toEqual([]);
  });
});

describe("a skipped week (0047) is not made", () => {
  it("the week job returns before the budget: no script, no narration, no reservation", async () => {
    liman.tables.set("dentvid_items", []);
    liman.rows("dentvid_skip_weeks").push({ clinic_id: A.clinic, owner_id: A.owner, week_of: WEEK });
    expect(await runDentvidWeek({ clinicId: A.clinic, count: 5, week: WEEK })).toMatchObject({ ready: 0, flagged: 0, rejected: 0 });
    expect(produceWeek).not.toHaveBeenCalled();
    expect(prepareNarration).not.toHaveBeenCalled();
    expect(spent()).toEqual([]);
    expect(liman.rows("dentvid_items")).toHaveLength(0);
  });

  it("another clinic's skip does not stop this clinic's week", async () => {
    liman.tables.set("dentvid_items", []);
    liman.rows("dentvid_skip_weeks").push({ clinic_id: B.clinic, owner_id: B.owner, week_of: WEEK });
    produceWeek.mockResolvedValue([]);
    await runDentvidWeek({ clinicId: A.clinic, count: 5, week: WEEK }).catch(() => undefined);
    expect(produceWeek).toHaveBeenCalled();
  });
});
