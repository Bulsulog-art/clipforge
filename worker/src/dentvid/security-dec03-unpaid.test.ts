import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Security round 2026-12-03, "checked and found safe": an account that has not paid cannot make
 * DentVideo pay for anything, however its job reached the queue (a route bug, a plan that lapsed
 * after the job was queued, a replayed or hand-made job). The web routes refuse unpaid clinics
 * first; this is the backstop. For every job kind that spends (week: Claude + ElevenLabs + renders,
 * recording: transcription + Claude + renders, restyle: ElevenLabs + a render), a clinic on trial,
 * cancelled, paused, or with no row at all gets no budget reserved, no model or voice call and no
 * render. (The change job has its own test: change.test.ts "a clinic without an active plan".)
 */

const produceWeek = vi.fn(async () => []);
vi.mock("../dental/week.js", () => ({ produceWeek }));
const clipsFromRecording = vi.fn(async () => []);
vi.mock("../dental/recording.js", () => ({ clipsFromRecording }));
const prepareVoiceover = vi.fn();
vi.mock("../remotion/voiceover.js", () => ({ prepareVoiceover }));
const renderPlan = vi.fn();
vi.mock("../remotion/render-plan.js", () => ({ renderPlan }));
vi.mock("./notify.js", () => ({ notifyReady: vi.fn(async () => true) }));

const CLINIC = "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d";
const OWNER = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
/** The clinic row as Liman returns it; null = no such clinic. */
let clinicRow: Record<string, unknown> | null = null;

function fakeDb() {
  const from = (table: string) => {
    const q: Record<string, unknown> = {};
    q.select = () => q;
    q.eq = () => q;
    q.in = () => ({ then: (res: (v: unknown) => void) => res({ count: 0, error: null }) });
    q.limit = async () => ({ data: [] });
    q.maybeSingle = async () => ({ data: table === "dentvid_clinics" ? clinicRow : null, error: null });
    q.single = async () =>
      table === "dentvid_items"
        ? { data: { id: "item-1", clinic_id: CLINIC, owner_id: OWNER, kind: "generated", plan: { scenes: [] }, video_path: null, thumb_path: null }, error: null }
        : { data: { id: CLINIC, owner_id: OWNER, profile: {}, logo_path: null }, error: null };
    q.update = () => ({ eq: () => ({ then: (ok: () => void) => Promise.resolve().then(ok) }) });
    return q;
  };
  return { from, storage: { from: () => ({}) } };
}
vi.mock("@supabase/supabase-js", () => ({ createClient: () => fakeDb() }));

process.env.DENTVID_SUPABASE_URL = "http://liman.test";
process.env.DENTVID_SERVICE_ROLE_KEY = "x";

const { configureSpend, runDentvidWeek, runDentvidRecording, runDentvidRestyle, _setPreflight } = await import("./jobs.js");
const { MemoryGuardStore, SpendGuard, guardConfig } = await import("./spend-guard.js");

/** Every reservation the guard was asked for (none may happen for an unpaid clinic). */
const reserved: unknown[][] = [];

beforeEach(() => {
  vi.clearAllMocks();
  reserved.length = 0;
  _setPreflight(async () => ({ ok: true }));
  const guard = new SpendGuard(new MemoryGuardStore(), () => guardConfig({}));
  const real = guard.reserve.bind(guard);
  guard.reserve = (...a: Parameters<typeof guard.reserve>) => {
    reserved.push(a);
    return real(...a);
  };
  configureSpend({ guard, alert: vi.fn(async () => true) });
});

const nothingSpent = () => {
  expect(reserved).toEqual([]);
  expect(produceWeek).not.toHaveBeenCalled();
  expect(clipsFromRecording).not.toHaveBeenCalled();
  expect(prepareVoiceover).not.toHaveBeenCalled();
  expect(renderPlan).not.toHaveBeenCalled();
};

describe.each([
  ["on trial (signed up, never paid)", { plan: "trial", plan_tier: "practice" }],
  ["cancelled", { plan: "cancelled", plan_tier: "practice" }],
  ["paused (payment on hold)", { plan: "paused", plan_tier: "practice" }],
  ["active but paused by the owner", { plan: "active", plan_tier: "practice", admin_paused_at: "2026-12-01T00:00:00Z" }],
  ["with no clinic row", null],
])("checked safe: a clinic %s makes DentVideo pay for nothing", (_name, row) => {
  beforeEach(() => {
    clinicRow = row ? { id: CLINIC, owner_id: OWNER, review_demo: false, ...row } : null;
  });

  it("a week job: no budget, no model call, no render", async () => {
    expect(await runDentvidWeek({ clinicId: CLINIC, count: 7 }, { jobId: "w" })).toEqual({ ready: 0, flagged: 0, rejected: 0 });
    nothingSpent();
  });

  it("a recording job: not transcribed, nothing rendered", async () => {
    expect(await runDentvidRecording({ clinicId: CLINIC, sourcePath: `${OWNER}/recordings/1764000000000.mp4` }, { jobId: "r" })).toEqual({ clips: 0 });
    nothingSpent();
  });

  it("a restyle job: no narration, no render", async () => {
    expect(await runDentvidRestyle({ itemId: "item-1" })).toEqual({ ok: false });
    nothingSpent();
  });
});
