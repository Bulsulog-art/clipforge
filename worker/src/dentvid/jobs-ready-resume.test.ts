import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The "your videos are ready" email after an interrupted run (follow-up of the first Practice
 * week, 2026-12-02). makeWeek stores the week, makes the second-language versions, then sends the
 * email. A run that stopped in between (worker restart, a stalled job) left the week stored and
 * the dentist never told: the next run found the week delivered (want 0) and returned. Now the
 * week's email is marked owed just before the videos are stored, and the run that finds nothing
 * to make sends it, exactly once (jobs.ts resumeReadyEmail).
 *
 * Same stateful fake database as jobs-practice-resume.test.ts; every provider is a fake and the
 * email sender (notify.ts sendReadyAtCivilHour) is a mock: nothing is sent or paid for.
 */

const fakes = vi.hoisted(() => ({ paidCalls: 0 }));
vi.mock("openai", () => ({
  default: class {
    chat = { completions: { create: async () => (fakes.paidCalls++, { choices: [] }) } };
  },
}));
const produceWeek = vi.fn();
vi.mock("../dental/week.js", () => ({ produceWeek }));
const produceTranslation = vi.fn();
vi.mock("../dental/translate.js", () => ({
  produceTranslation,
  secondProfile: (p: Record<string, unknown>, language: string) => {
    const { narratorVoiceId: _i, closingLine: _c, secondLanguage: _s, ...rest } = p;
    return { ...rest, language, narratorVoice: p.narratorVoice ?? "female" };
  },
}));
vi.mock("../dental/recording.js", () => ({ clipsFromRecording: vi.fn() }));
vi.mock("../remotion/voiceover.js", () => ({ prepareVoiceover: vi.fn() }));
const renderPlan = vi.fn();
vi.mock("../remotion/render-plan.js", () => ({ renderPlan }));
const prepareNarration = vi.fn();
vi.mock("../dental/narration-audio.js", () => ({ prepareNarration }));
vi.mock("../dental/questions.js", () => ({ patientSearches: vi.fn(async () => []) }));
const sendReadyAtCivilHour = vi.fn(async () => ({ sent: true, at: new Date(), held: false }));
vi.mock("./notify.js", () => ({ notifyReady: vi.fn(async () => true), sendReadyAtCivilHour }));
vi.mock("fluent-ffmpeg", () => {
  const chain = () => {
    const c: Record<string, unknown> = {};
    const on: Record<string, (e?: Error) => void> = {};
    for (const m of ["seekInput", "frames", "size"]) c[m] = () => c;
    c.on = (ev: string, cb: (e?: Error) => void) => ((on[ev] = cb), c);
    c.save = () => (setTimeout(() => on.error?.(new Error("no ffmpeg")), 0), c);
    return c;
  };
  return { default: Object.assign(() => chain(), { ffprobe: (_f: string, cb: (e: Error) => void) => cb(new Error("no ffprobe")) }) };
});

const CLINIC = "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d";
const OTHER_CLINIC = "7d1e2f3a-4b5c-4d6e-8f9a-0b1c2d3e4f5a";
const OWNER = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
type Row = Record<string, unknown>;
/** dentvid_items, as the database holds them across runs. */
let items: Row[] = [];
let tier: string | null = "practice";
let profileExtra: Record<string, unknown> = {};
let itemsReadFails = false;

/** A PostgREST-shaped query over `items`: eq / in filters, select with count, insert. */
function fakeDb() {
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let head = false;
    const rows = () => (table === "dentvid_items" ? items.filter((r) => filters.every((f) => f(r))) : []);
    const result = () => {
      if (table === "dentvid_items" && itemsReadFails) return { data: null, count: null, error: { message: "service unavailable" } };
      return head ? { count: rows().length, error: null } : { data: rows(), error: null };
    };
    const q: Record<string, unknown> = {};
    q.select = (_cols?: string, opts?: { head?: boolean }) => ((head = !!opts?.head), q);
    q.eq = (col: string, v: unknown) => (filters.push((r) => r[col] === v), q);
    q.in = (col: string, vs: unknown[]) => (filters.push((r) => vs.includes(r[col])), q);
    q.order = () => q;
    q.limit = () => q;
    q.then = (res: (v: unknown) => void, rej?: (e: unknown) => void) => Promise.resolve(result()).then(res, rej);
    q.maybeSingle = async () => ({ data: table === "dentvid_clinics" ? { id: CLINIC, plan: "active", plan_tier: tier, profile: { name: "Sample Dental Practice", country: "US" } } : null, error: null });
    q.single = async () => ({
      data: { id: CLINIC, owner_id: OWNER, profile: { name: "Sample Dental Practice", country: "US", language: "en", services: ["cleanings", "whitening"], ...profileExtra }, logo_path: null },
      error: null,
    });
    q.insert = async (rs: Row[]) => {
      for (const r of rs) items.push({ ...r, id: r.id ?? `row-${items.length + 1}` });
      return { error: null };
    };
    q.update = () => ({ eq: async () => ({ error: null }) });
    return q;
  };
  return {
    from,
    storage: {
      from: () => ({
        upload: async () => ({ error: null }),
        remove: async () => ({ error: null }),
      }),
    },
  };
}
vi.mock("@supabase/supabase-js", () => ({ createClient: () => fakeDb() }));

process.env.DENTVID_SUPABASE_URL = "http://liman.test";
process.env.DENTVID_SERVICE_ROLE_KEY = "x";

const { configureSpend, runDentvidWeek, _setStoreRetryMs, _setPreflight, READY_OWED_KEY, READY_RESUME_KEY, resumeReadyEmail } = await import("./jobs.js");
const { MemoryGuardStore, SpendGuard, guardConfig } = await import("./spend-guard.js");
const { configureOps } = await import("./ops.js");
const { MemoryOpsStore, _resetLocalOnce } = await import("./ops-alert.js");
const { weekOf } = await import("./schedule.js");
const { dentvidDb } = await import("./jobs.js");

const SPEND_BASE = { LLM_PROVIDER: "openai", DENTVID_ELEVEN_USD_PER_1K_CHARS: "0.03" };
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "jobs-ready-resume-"));
const QA_OK = { ok: true, issues: [] as string[], stats: { durationSec: 30, width: 1080, height: 1920, hasAudio: true, meanVolumeDb: -18, longestSilenceSec: 0.6, blackSec: 0 } };
const PLAN = (t: string) => ({ title: t, aspect: "9:16", theme: "editorial", scenes: [{ kind: "hook", text: t, seconds: 3 }], voiceover: { text: `About ${t}.`, voice: "nova" }, footageIds: [11] });
const ready = (t: string) => {
  const videoPath = path.join(DIR, `${t}.mp4`);
  fs.writeFileSync(videoPath, "");
  return { status: "ready", approval: "pending", topic: { title: t, service: "cleanings", question: "q", hook: "h" }, plan: PLAN(t), copy: { caption: `A caption about ${t}.`, hashtags: ["#teeth", "#dentist", "#smile"] }, checks: {}, videoPath, qa: QA_OK };
};
const titles = (n: number) => Array.from({ length: n }, (_, i) => `topic-${i + 1}`);
const translatedOk = async (deps: { render: (p: unknown, t: unknown) => Promise<string> }, _profile: unknown, language: string, src: { topic: { title: string }; plan: Record<string, unknown> }) => {
  const plan = { ...src.plan, title: `${src.topic.title} (${language})`, language };
  const videoPath = await deps.render(plan, src.topic);
  return { status: "ready", approval: "pending", topic: src.topic, plan, copy: { caption: `Translated caption of ${src.topic.title}.`, hashtags: ["#dientes", "#dentista", "#sonrisa"] }, checks: {}, videoPath, qa: QA_OK };
};

let ops: InstanceType<typeof MemoryOpsStore>;
let mails: { subject: string; text: string }[];
let store: InstanceType<typeof MemoryGuardStore>;
const week = weekOf();
const run = (jobId = "w", batch = false) => runDentvidWeek({ clinicId: CLINIC, count: 5, week, batch }, { jobId, attemptsMade: 0, attempts: 4 });
const generated = () => items.filter((r) => r.kind === "generated" && r.clinic_id === CLINIC);
const translations = () => items.filter((r) => r.kind === "translation" && r.clinic_id === CLINIC);
const versionOf = (r: Row) => (r.topic as { translationOf?: string }).translationOf;
const spent = () => store.values.get(`dv:spend:usd:clinic:${CLINIC}:${new Date().toISOString().slice(0, 10)}`) ?? 0;
/** A stored, usable week video, as an earlier run left it (marked as owed a version in `second`). */
const storedVideo = (n: number, second: string | null = "es", clinicId = CLINIC): Row => ({
  id: `${clinicId.slice(0, 4)}-video-${n}`,
  clinic_id: clinicId,
  owner_id: OWNER,
  kind: "generated",
  status: "ready",
  week_of: week,
  title: `stored-${n}`,
  video_path: `${OWNER}/stored-${n}.mp4`,
  topic: { title: `stored-${n}`, service: "cleanings", question: "q", hook: "h", ...(second ? { secondLanguage: second } : {}) },
  plan: PLAN(`stored-${n}`),
  copy: { caption: `A caption about stored-${n}.`, hashtags: ["#teeth"] },
});
const storedVersion = (of: Row, language = "es"): Row => ({
  id: `${of.id}-${language}`,
  clinic_id: of.clinic_id,
  owner_id: OWNER,
  kind: "translation",
  status: "ready",
  week_of: week,
  title: `${of.title} (${language})`,
  video_path: `${OWNER}/${of.id}-${language}.mp4`,
  topic: { ...(of.topic as object), translationOf: of.id, language },
});

beforeEach(() => {
  _setPreflight(async () => ({ ok: true }));
  vi.clearAllMocks();
  fakes.paidCalls = 0;
  items = [];
  tier = "practice";
  profileExtra = { secondLanguage: "es" };
  itemsReadFails = false;
  _setStoreRetryMs(0);
  _resetLocalOnce();
  ops = new MemoryOpsStore();
  mails = [];
  configureOps({ store: ops, send: async (m) => (mails.push(m), true), env: {} });
  store = new MemoryGuardStore();
  configureSpend({ guard: new SpendGuard(store, () => guardConfig(SPEND_BASE)), alert: vi.fn(async () => true) });
  produceWeek.mockImplementation(async (_d: unknown, _p: unknown, o: { count: number }) => titles(o.count).map(ready));
  produceTranslation.mockImplementation(translatedOk);
  prepareNarration.mockImplementation(async (plan: unknown, dir: string, language: string) => {
    const voiceoverPath = path.join(dir, `voice-${language}.mp3`);
    fs.writeFileSync(voiceoverPath, "");
    return { plan, voiceoverPath };
  });
  renderPlan.mockImplementation(async (o: { outputPath: string }) => (fs.writeFileSync(o.outputPath, ""), { outputPath: o.outputPath }));
});


const owedKey = () => READY_OWED_KEY(CLINIC, week);
const owe = (batch = false) => ops.set(owedKey(), JSON.stringify({ batch }), 60);
const owed = () => ops.kv.has(owedKey());
type Sent = { clinicId: string; week: string; batch: boolean; tz: string; counts: { ready: number; flagged: number } };
const mailed = () => (sendReadyAtCivilHour.mock.calls as unknown as [Sent][]).map((c) => c[0]);
/** Wait until `cond` holds (the interrupted run is still going in the background). */
async function until(cond: () => boolean, ms = 5000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("timed out");
    await new Promise((r) => setTimeout(r, 5));
  }
}

describe("a run that stopped after storing the week, before its email", () => {
  it("success: the next run of the week sends the email once, for the whole week, at the clinic's hour", async () => {
    // The first run stores the week, then hangs in its second-language versions: a worker restart.
    produceTranslation.mockImplementation(() => new Promise(() => {}));
    void run("first", true);
    await until(() => generated().length === 7 && produceTranslation.mock.calls.length > 0);
    expect(sendReadyAtCivilHour).not.toHaveBeenCalled();
    expect(owed()).toBe(true);
    // The retry (BullMQ re-runs a stalled job) finds the week delivered.
    produceTranslation.mockImplementation(translatedOk);
    const r = await run("retry", true);
    expect(produceWeek).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ ready: 0, already: 7, translated: 7 });
    expect(mailed()).toHaveLength(1);
    expect(mailed()[0]).toMatchObject({ clinicId: CLINIC, week, batch: true, counts: { ready: 7, flagged: 0 } });
    expect(mailed()[0].tz).toMatch(/^America\//);
    expect(owed()).toBe(false);
  });

  it("success: a Starter week stopped the same way gets its email from the next run", async () => {
    tier = "starter";
    items = [1, 2, 3, 4, 5].map((n) => storedVideo(n, null));
    items[4] = { ...items[4], status: "flagged" };
    await owe();
    expect(await run("retry")).toEqual({ ready: 0, flagged: 0, rejected: 0, already: 5 });
    expect(mailed()).toEqual([expect.objectContaining({ batch: false, counts: { ready: 4, flagged: 1 } })]);
    expect(owed()).toBe(false);
  });

  it("success: a run that makes the rest of a week an earlier run stored and never announced counts the whole week", async () => {
    items = [1, 2, 3, 4].map((n) => storedVideo(n));
    await owe();
    const r = await run();
    expect(r).toMatchObject({ ready: 3 });
    expect(mailed()).toEqual([expect.objectContaining({ counts: { ready: 7, flagged: 0 } })]);
    expect(owed()).toBe(false);
  });

  it("the mark is set before the videos are stored (a run can stop right after the insert)", async () => {
    let markedAtInsert: boolean | undefined;
    const db = dentvidDb() as unknown as { from: (t: string) => Record<string, unknown> };
    const orig = db.from;
    db.from = (t: string) => {
      const q = orig(t);
      if (t === "dentvid_items") {
        const insert = q.insert as (rs: unknown[]) => Promise<unknown>;
        q.insert = async (rs: unknown[]) => ((markedAtInsert ??= owed()), insert(rs));
      }
      return q;
    };
    try {
      await run();
    } finally {
      db.from = orig;
    }
    expect(markedAtInsert).toBe(true);
    // The run finished and sent its email: nothing is owed any more.
    expect(mailed()).toHaveLength(1);
    expect(owed()).toBe(false);
  });
});

describe("never twice", () => {
  it("a complete week whose email went out: the next run sends none", async () => {
    await run();
    expect(mailed()).toHaveLength(1);
    expect(owed()).toBe(false);
    sendReadyAtCivilHour.mockClear();
    expect(await run("retry")).toMatchObject({ ready: 0, already: 7 });
    expect(sendReadyAtCivilHour).not.toHaveBeenCalled();
  });

  it("a batch week's email held for Monday morning counts as sent: no second one", async () => {
    sendReadyAtCivilHour.mockResolvedValueOnce({ sent: false, at: new Date(), held: true } as never);
    await run("first", true);
    expect(owed()).toBe(false);
    sendReadyAtCivilHour.mockClear();
    await run("retry", true);
    expect(sendReadyAtCivilHour).not.toHaveBeenCalled();
  });

  it("two runs after the interruption, one after the other: one email", async () => {
    items = [1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n));
    await owe();
    await run("retry-1");
    await run("retry-2");
    expect(mailed()).toHaveLength(1);
  });

  it("two runs at the same time: one email (the claim)", async () => {
    items = [1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n));
    await owe();
    const db = dentvidDb();
    const out = await Promise.all([resumeReadyEmail(db, CLINIC, week, false), resumeReadyEmail(db, CLINIC, week, false), resumeReadyEmail(db, CLINIC, week, false)]);
    expect(out.filter((o) => o === "sent")).toHaveLength(1);
    expect(mailed()).toHaveLength(1);
  });

  it("a week stored before this change (no mark) is never announced again", async () => {
    items = [1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n));
    await run("retry");
    expect(sendReadyAtCivilHour).not.toHaveBeenCalled();
  });

  it("another clinic's owed email is not this clinic's", async () => {
    items = [1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n));
    await ops.set(READY_OWED_KEY(OTHER_CLINIC, week), JSON.stringify({ batch: false }), 60);
    await run("retry");
    expect(sendReadyAtCivilHour).not.toHaveBeenCalled();
    expect(ops.kv.has(READY_OWED_KEY(OTHER_CLINIC, week))).toBe(true);
  });
});

describe("when the email fails", () => {
  it("not sent and not queued (web app down, no mail queue): the mark stays and the next run sends it", async () => {
    items = [1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n));
    await owe();
    sendReadyAtCivilHour.mockResolvedValueOnce({ sent: false, at: new Date(), held: false, retry: true } as never);
    await run("retry-1");
    expect(owed()).toBe(true);
    // The claim was given back, so the next run is not blocked.
    expect(ops.kv.has(READY_RESUME_KEY(CLINIC, week))).toBe(false);
    await run("retry-2");
    expect(mailed()).toHaveLength(2);
    expect(owed()).toBe(false);
    await run("retry-3");
    expect(mailed()).toHaveLength(2);
  });

  it("the normal run's email fails and is not queued: the next run of the week sends it", async () => {
    sendReadyAtCivilHour.mockResolvedValueOnce({ sent: false, at: new Date(), held: false, retry: true } as never);
    await run();
    expect(owed()).toBe(true);
    await run("retry");
    expect(mailed()).toHaveLength(2);
    expect(mailed()[1].counts).toEqual({ ready: 7, flagged: 0 });
    expect(owed()).toBe(false);
  });

  it("handed to the mail queue to retry: settled, no second email from the next run", async () => {
    items = [1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n));
    await owe();
    sendReadyAtCivilHour.mockResolvedValueOnce({ sent: false, at: new Date(), held: false, retryQueued: true } as never);
    await run("retry-1");
    expect(owed()).toBe(false);
    await run("retry-2");
    expect(mailed()).toHaveLength(1);
  });

  it("refused for good (no address, a test account): settled, never tried again", async () => {
    items = [1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n));
    await owe();
    sendReadyAtCivilHour.mockResolvedValueOnce({ sent: false, at: new Date(), held: false, retry: false } as never);
    await run("retry-1");
    expect(owed()).toBe(false);
    await run("retry-2");
    expect(mailed()).toHaveLength(1);
  });

  it("the week cannot be counted (database down): no email, nothing lost, the next run sends it", async () => {
    items = [1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n));
    await owe();
    itemsReadFails = true;
    expect(await resumeReadyEmail(dentvidDb(), CLINIC, week, false)).toBe("kept");
    expect(sendReadyAtCivilHour).not.toHaveBeenCalled();
    expect(owed()).toBe(true);
    expect(ops.kv.has(READY_RESUME_KEY(CLINIC, week))).toBe(false);
    itemsReadFails = false;
    expect(await resumeReadyEmail(dentvidDb(), CLINIC, week, false)).toBe("sent");
    expect(mailed()).toHaveLength(1);
  });

  it("the store is down: the run is not failed by it and sends nothing it cannot account for", async () => {
    items = [1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n));
    await owe();
    ops.down = true;
    await expect(run("retry")).resolves.toMatchObject({ already: 7 });
    expect(sendReadyAtCivilHour).not.toHaveBeenCalled();
    ops.down = false;
    // And a full run with the store down still sends its own email, as before.
    items = [];
    ops.down = true;
    await expect(run("fresh")).resolves.toMatchObject({ ready: 7 });
    expect(mailed()).toHaveLength(1);
    ops.down = false;
  });

  it("review #4: a retry of the same job resends under the held email's own id, so BullMQ ignores it; another run uses its own", async () => {
    // Before: the resume queued `ready:<c>:<w>:r:resume`, a second id next to the held email the
    // stalled attempt had already queued under `ready:<c>:<w>`: the dentist was emailed twice.
    const { readyMailJobId } = await vi.importActual<typeof import("./notify.js")>("./notify.js");
    items = [1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n));
    await owe();
    expect(await resumeReadyEmail(dentvidDb(), CLINIC, week, false)).toBe("sent");
    const arg = (sendReadyAtCivilHour.mock.calls.at(-1) as unknown as [{ clinicId: string; week: string; run?: string }])[0];
    expect(readyMailJobId(arg.clinicId, arg.week, arg.run)).toBe(readyMailJobId(CLINIC, week));
    await owe();
    await ops.del(READY_RESUME_KEY(CLINIC, week));
    expect(await resumeReadyEmail(dentvidDb(), CLINIC, week, false, "late")).toBe("sent");
    const late = (sendReadyAtCivilHour.mock.calls.at(-1) as unknown as [{ clinicId: string; week: string; run?: string }])[0];
    expect(readyMailJobId(late.clinicId, late.week, late.run)).toBe(`${readyMailJobId(CLINIC, week)}:late`);
  });

  it("nothing usable in the week any more (all removed): the mark goes, no email", async () => {
    items = [1, 2, 3, 4, 5].map((n) => ({ ...storedVideo(n), status: "rejected" }));
    await owe();
    expect(await resumeReadyEmail(dentvidDb(), CLINIC, week, false)).toBe("nothing ready");
    expect(sendReadyAtCivilHour).not.toHaveBeenCalled();
    expect(owed()).toBe(false);
  });
});
