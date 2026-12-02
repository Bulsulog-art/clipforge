import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Practice: a run of the week that stops after the first-language videos are stored and before
 * their second-language versions (worker restart, a stalled job, every version failing) leaves
 * those versions owed. The next run of the week finds want === 0 and used to return at once, so
 * the versions were never made (security round 2026-12-02). Now it makes exactly the missing
 * ones: never a version twice, never one the reviewers turned down, nothing for a complete week
 * or a Starter clinic, and only within the spend guard.
 *
 * The database is a small stateful fake: rows inserted by one run are read by the next.
 * Everything external is a fake; no paid call is made.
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
// The logo decode, real unless a test interrupts it (as the machine would: an OOM kill).
const readyLogoOverride = vi.hoisted(() => ({ fail: null as Error | null, calls: 0 }));
vi.mock("../dental/logo.js", async (orig) => {
  const real = await orig<typeof import("../dental/logo.js")>();
  return {
    ...real,
    readyLogo: async (...a: Parameters<typeof real.readyLogo>) => {
      readyLogoOverride.calls++;
      if (readyLogoOverride.fail) throw readyLogoOverride.fail;
      return { ok: true, file: `${a[1]}/logo.png`, analysis: { treatment: "plain" } } as never;
    },
  };
});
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
let logoPath: string | null = null;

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
      data: { id: CLINIC, owner_id: OWNER, profile: { name: "Sample Dental Practice", country: "US", language: "en", services: ["cleanings", "whitening"], ...profileExtra }, logo_path: logoPath },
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
        download: async () => ({ data: new Blob([Buffer.from("89504e470d0a1a0a", "hex")]), error: null }),
      }),
    },
  };
}
vi.mock("@supabase/supabase-js", () => ({ createClient: () => fakeDb() }));

process.env.DENTVID_SUPABASE_URL = "http://liman.test";
process.env.DENTVID_SERVICE_ROLE_KEY = "x";

const { configureSpend, runDentvidWeek, _setStoreRetryMs, _setPreflight, owedVersions } = await import("./jobs.js");
const { MemoryGuardStore, SpendGuard, guardConfig } = await import("./spend-guard.js");
const { configureOps } = await import("./ops.js");
const { MemoryOpsStore, _resetLocalOnce } = await import("./ops-alert.js");
const { weekOf } = await import("./schedule.js");
const { dentvidDb } = await import("./jobs.js");

const SPEND_BASE = { LLM_PROVIDER: "openai", DENTVID_ELEVEN_USD_PER_1K_CHARS: "0.03" };
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "jobs-practice-resume-"));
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
const run = (jobId = "w") => runDentvidWeek({ clinicId: CLINIC, count: 5, week }, { jobId, attemptsMade: 0, attempts: 4 });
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

describe("a Practice week's run that stopped before the second-language versions", () => {
  it("the week's videos are stored marked as owed a version in the clinic's second language", async () => {
    await run();
    expect(generated()).toHaveLength(7);
    for (const g of generated()) expect((g.topic as { secondLanguage?: string }).secondLanguage).toBe("es");
    // Versions are not themselves owed anything.
    for (const t of translations()) expect((t.topic as { secondLanguage?: string }).secondLanguage).toBeUndefined();
  });

  it("interrupted after the videos were stored (no version made): the retry makes the seven versions and no video", async () => {
    // What a worker restart leaves: seven stored, marked videos and no version.
    items = [1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n));
    const before = spent();
    const r = await run("retry");
    expect(produceWeek).not.toHaveBeenCalled();
    expect(produceTranslation).toHaveBeenCalledTimes(7);
    expect(translations()).toHaveLength(7);
    expect(new Set(translations().map(versionOf))).toEqual(new Set(generated().map((g) => g.id)));
    expect(generated()).toHaveLength(7);
    expect(r).toEqual({ ready: 0, flagged: 0, rejected: 0, already: 7, translated: 7 });
    // The Practice extras were budgeted (0.50), not a whole week.
    expect(spent() - before).toBe(50);
    // Every version narrated in the second language.
    expect(prepareNarration.mock.calls.every((c) => c[2] === "es")).toBe(true);
  });

  it("owed versions whose logo decode the machine interrupts: left owed (never made without the logo), made with it by the next run (review round 6, L4)", async () => {
    items = [1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n));
    logoPath = `${OWNER}/logo-1731081600000.png`;
    readyLogoOverride.fail = new Error("logo decode interrupted: ffmpeg killed by SIGKILL");
    readyLogoOverride.calls = 0;
    try {
      const r = await run("retry");
      expect(readyLogoOverride.calls).toBe(1);
      expect(r).toMatchObject({ already: 7, translated: 0 });
      expect(produceTranslation).not.toHaveBeenCalled();
      expect(translations()).toHaveLength(0);
      readyLogoOverride.fail = null;
      const again = await run("retry-2");
      expect(again).toMatchObject({ already: 7, translated: 7 });
      expect(renderPlan.mock.calls.every(([o]) => typeof (o as { logoSrc?: string }).logoSrc === "string")).toBe(true);
    } finally {
      logoPath = null;
      readyLogoOverride.fail = null;
    }
  });

  it("interrupted part-way (three versions stored): the retry makes only the four missing ones, never a duplicate", async () => {
    const videos = [1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n));
    items = [...videos, ...videos.slice(0, 3).map((v) => storedVersion(v))];
    const r = await run("retry");
    expect(produceTranslation).toHaveBeenCalledTimes(4);
    const made = produceTranslation.mock.calls.map((c) => (c[3] as { topic: { title: string } }).topic.title).sort();
    expect(made).toEqual(["stored-4", "stored-5", "stored-6", "stored-7"]);
    expect(translations()).toHaveLength(7);
    // Exactly one version per video.
    expect(new Set(translations().map(versionOf)).size).toBe(7);
    expect(r).toMatchObject({ already: 7, translated: 4 });
  });

  it("a real run whose versions all failed (API down) is completed by the next run of the week, which makes only those", async () => {
    produceTranslation.mockRejectedValueOnce(new Error("529 overloaded")).mockRejectedValueOnce(new Error("529 overloaded"));
    const first = await run();
    expect(first).toMatchObject({ ready: 7, translated: 5 });
    produceTranslation.mockClear();
    produceWeek.mockClear();
    const second = await run("retry");
    expect(produceWeek).not.toHaveBeenCalled();
    expect(produceTranslation).toHaveBeenCalledTimes(2);
    expect(second).toMatchObject({ already: 7, translated: 2 });
    expect(translations()).toHaveLength(7);
    expect(new Set(translations().map(versionOf)).size).toBe(7);
  });

  it("a complete week: the retry makes nothing, reserves nothing and calls no provider", async () => {
    await run();
    expect(translations()).toHaveLength(7);
    vi.clearAllMocks();
    const before = spent();
    const reserve = vi.spyOn(SpendGuard.prototype, "reserve");
    const r = await run("retry");
    expect(r).toEqual({ ready: 0, flagged: 0, rejected: 0, already: 7 });
    expect(produceWeek).not.toHaveBeenCalled();
    expect(produceTranslation).not.toHaveBeenCalled();
    expect(prepareNarration).not.toHaveBeenCalled();
    expect(reserve).not.toHaveBeenCalled();
    expect(spent()).toBe(before);
    expect(translations()).toHaveLength(7);
    reserve.mockRestore();
  });

  it("a version the reviewers turned down is not paid for again by a later run", async () => {
    produceTranslation.mockImplementation(async (deps: never, p: unknown, l: string, src: { topic: { title: string } }) =>
      src.topic.title === "topic-3" ? { status: "rejected", topic: src.topic, stage: "script", reasons: ["mentions a guarantee"] } : translatedOk(deps, p, l, src as never),
    );
    expect(await run()).toMatchObject({ ready: 7, translated: 6 });
    produceTranslation.mockClear();
    const r = await run("retry");
    expect(produceTranslation).not.toHaveBeenCalled();
    expect(r).toEqual({ ready: 0, flagged: 0, rejected: 0, already: 7 });
  });

  it("the spend guard refuses the owed versions: nothing is made, the owner hears, the videos stand", async () => {
    items = [1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n));
    const alert = vi.fn(async () => true);
    configureSpend({ guard: new SpendGuard(store, () => ({ ...guardConfig(SPEND_BASE), clinicDailyUsd: 0.4 })), alert });
    const r = await run("retry");
    expect(produceTranslation).not.toHaveBeenCalled();
    expect(r).toMatchObject({ already: 7, translated: 0 });
    expect(alert).toHaveBeenCalled();
    expect(generated()).toHaveLength(7);
  });

  it("the provider refuses at the pre-flight: nothing is reserved or made; a later run still can", async () => {
    items = [1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n));
    _setPreflight(async () => ({ ok: false, provider: "Anthropic", reason: "credit balance is too low" }) as never);
    const reserve = vi.spyOn(SpendGuard.prototype, "reserve");
    expect(await run("retry")).toMatchObject({ already: 7, translated: 0 });
    expect(reserve).not.toHaveBeenCalled();
    expect(produceTranslation).not.toHaveBeenCalled();
    reserve.mockRestore();
    _setPreflight(async () => ({ ok: true }));
    expect(await run("retry-2")).toMatchObject({ already: 7, translated: 7 });
  });

  it("the second language changed mid-week, or was removed: no version in a language the clinic no longer picks", async () => {
    items = [1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n, "es"));
    profileExtra = { secondLanguage: "de" };
    expect(await run("retry")).toMatchObject({ already: 7 });
    expect(produceTranslation).not.toHaveBeenCalled();
    profileExtra = {};
    expect(await run("retry-2")).toMatchObject({ already: 7 });
    expect(produceTranslation).not.toHaveBeenCalled();
  });

  it("a week stored before this change (videos not marked) is left as it was", async () => {
    items = [1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n, null));
    expect(await run("retry")).toEqual({ ready: 0, flagged: 0, rejected: 0, already: 7 });
    expect(produceTranslation).not.toHaveBeenCalled();
  });

  it("the items cannot be read: no version is made, the run does not fail", async () => {
    items = [1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n));
    // usableInWeek reads the count first: let that through, then fail every later read.
    const r = await (async () => {
      const db = dentvidDb() as unknown as { from: (t: string) => Record<string, unknown> };
      const orig = db.from;
      let reads = 0;
      db.from = (t: string) => {
        const q = orig(t);
        if (t === "dentvid_items" && ++reads > 1) itemsReadFails = true;
        return q;
      };
      try {
        return await run("retry");
      } finally {
        db.from = orig;
      }
    })();
    expect(r).toMatchObject({ already: 7, translated: 0 });
    expect(produceTranslation).not.toHaveBeenCalled();
  });
});

describe("only the missing versions, and only the clinic's own", () => {
  it("a run that makes the rest of the week also makes the versions an earlier run of the week left owed", async () => {
    // An earlier run stored four videos and stopped before their versions; this run makes the other three.
    items = [1, 2, 3, 4].map((n) => storedVideo(n));
    const r = await run();
    expect((produceWeek.mock.calls[0][2] as { count: number }).count).toBe(3);
    expect(generated()).toHaveLength(7);
    expect(translations()).toHaveLength(7);
    expect(new Set(translations().map(versionOf))).toEqual(new Set(generated().map((g) => g.id)));
    expect(r).toMatchObject({ ready: 3, translated: 7 });
  });

  it("another clinic's owed videos are never touched", async () => {
    items = [...[1, 2, 3, 4, 5, 6, 7].map((n) => storedVideo(n)), ...[1, 2, 3].map((n) => storedVideo(n, "es", OTHER_CLINIC))];
    await run("retry");
    expect(produceTranslation).toHaveBeenCalledTimes(7);
    for (const t of translations()) expect(String(versionOf(t))).toMatch(/^0b8a-/);
    expect(items.filter((r) => r.kind === "translation" && r.clinic_id === OTHER_CLINIC)).toHaveLength(0);
    for (const t of translations()) expect(t.owner_id).toBe(OWNER);
  });

  it("owedVersions: a version in another language does not count, a declined one is skipped", async () => {
    const [a, b, c] = [1, 2, 3].map((n) => storedVideo(n));
    items = [a, b, c, storedVersion(a, "es"), storedVersion(b, "de")];
    await ops.set(`dv:practice:declined:${CLINIC}:${week}:${c.id}`, "1", 60);
    const owed = await owedVersions(dentvidDb(), CLINIC, week, "es");
    expect(owed.map((r) => r.id)).toEqual([b.id]);
  });
});

describe("Starter is unaffected", () => {
  it("a complete Starter week (even with a second language set, even with marked rows): nothing, no read of versions, no budget", async () => {
    tier = "starter";
    items = [1, 2, 3, 4, 5].map((n) => storedVideo(n));
    const reserve = vi.spyOn(SpendGuard.prototype, "reserve");
    const r = await run("retry");
    expect(r).toEqual({ ready: 0, flagged: 0, rejected: 0, already: 5 });
    expect(produceTranslation).not.toHaveBeenCalled();
    expect(produceWeek).not.toHaveBeenCalled();
    expect(reserve).not.toHaveBeenCalled();
    reserve.mockRestore();
  });

  it("a Starter week's videos are not marked as owed a version", async () => {
    tier = "starter";
    await run();
    expect(generated()).toHaveLength(5);
    for (const g of generated()) expect((g.topic as { secondLanguage?: string }).secondLanguage).toBeUndefined();
    expect(translations()).toHaveLength(0);
  });
});
