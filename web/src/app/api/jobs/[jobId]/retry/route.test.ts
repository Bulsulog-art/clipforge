import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * POST /api/jobs/:jobId/retry ("Try again").
 *
 * The bug (found in the review of security round 2026-12-03; it predates the round): the route set
 * the row back to "queued" and called queue.add with the same jobId. BullMQ keeps a failed job for
 * 7 days (worker removeOnFail) and an add whose id it still holds is silently ignored, so nothing
 * ran: the person watched a queued job until the stuck-job reaper timed it out. It is the recovery
 * path the refusal messages send people to. The fake queue below behaves like BullMQ here: add()
 * with an id it holds is a no-op, remove() of a job a worker holds (active) throws.
 */

const ME = "11111111-1111-4111-8111-111111111111";
const VICTIM = "22222222-2222-4222-8222-222222222222";

type Row = Record<string, unknown>;
let job: Row | null;
const updates: Row[] = [];
const deletedClipsFor: unknown[] = [];

class FakeQueue {
  jobs = new Map<string, { state: "failed" | "waiting" | "active"; data: unknown }>();
  /** Adds BullMQ accepted (a new job that will run). */
  accepted: { name: string; data: Record<string, unknown>; opts: Record<string, unknown> }[] = [];
  failAdd = false;
  async add(name: string, data: Record<string, unknown>, opts: { jobId: string } & Record<string, unknown>) {
    if (this.failAdd) throw new Error("redis down");
    if (this.jobs.has(opts.jobId)) return { id: opts.jobId }; // BullMQ: same id held → ignored
    this.jobs.set(opts.jobId, { state: "waiting", data });
    this.accepted.push({ name, data, opts });
    return { id: opts.jobId };
  }
  async getJob(id: string) {
    const held = this.jobs.get(id);
    if (!held) return undefined;
    return {
      id,
      remove: async () => {
        if (held.state === "active") throw new Error(`Job ${id} could not be removed because it is locked by another worker`);
        this.jobs.delete(id);
      },
    };
  }
}
const video = new FakeQueue();
const generate = new FakeQueue();
let limitedNext = false;

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: ME } } }) } }),
  createServiceClient: () => ({
    from: (table: string) => ({
      select: () => ({ eq: () => ({ single: async () => (job ? { data: job, error: null } : { data: null, error: { message: "none" } }) }) }),
      delete: () => ({ eq: async (_k: string, v: unknown) => (deletedClipsFor.push([table, v]), { error: null }) }),
      update: (v: Row) => ({ eq: async () => (updates.push(v), { error: null }) }),
    }),
  }),
}));
vi.mock("@/lib/queue", () => ({ videoQueue: video, generateQueue: generate }));
vi.mock("@/lib/rate-limit-server", () => ({
  rateLimited: async (_checks: unknown, message: () => string) =>
    limitedNext ? Response.json({ error: message() }, { status: 429 }) : null,
}));

const { POST } = await import("./route");
const retry = (id = "job-1") => POST(new Request(`https://clipforge.example/api/jobs/${id}/retry`, { method: "POST" }), { params: Promise.resolve({ jobId: id }) });

const failedUpload: Row = {
  id: "job-1",
  user_id: ME,
  status: "failed",
  source_type: "upload",
  source_url: null,
  storage_path: `${ME}/0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d.mp4`,
  niche: "business",
  language: "en",
  clip_prompt: null,
  aspect_ratio: null,
  source_asset_paths: null,
  scene_plan: null,
};

beforeEach(() => {
  job = { ...failedUpload };
  updates.length = 0;
  deletedClipsFor.length = 0;
  for (const q of [video, generate]) {
    q.jobs.clear();
    q.accepted.length = 0;
    q.failAdd = false;
  }
  limitedNext = false;
});

describe("POST /api/jobs/:jobId/retry", () => {
  it("runs the job again while BullMQ still keeps the failed one (it removes it first)", async () => {
    video.jobs.set("job-1", { state: "failed", data: {} }); // kept 7 days after the failure
    const res = await retry();
    expect(res.status).toBe(200);
    expect(video.accepted).toHaveLength(1);
    expect(video.accepted[0].opts.jobId).toBe("job-1");
    expect(video.jobs.get("job-1")?.state).toBe("waiting");
    expect(updates[0]).toMatchObject({ status: "queued" });
  });

  it("a generate job is re-added to the generate queue the same way", async () => {
    job = { ...failedUpload, source_type: "generate", storage_path: null, clip_prompt: "3 signs your morning routine is broken", aspect_ratio: "9:16" };
    generate.jobs.set("job-1", { state: "failed", data: {} });
    expect((await retry()).status).toBe(200);
    expect(generate.accepted).toHaveLength(1);
    expect(video.accepted).toHaveLength(0);
  });

  it("a job a worker still holds (active) is not queued twice, and its row is left alone", async () => {
    video.jobs.set("job-1", { state: "active", data: {} });
    const res = await retry();
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/still being processed/);
    expect(video.accepted).toHaveLength(0);
    expect(updates).toEqual([]);
    expect(deletedClipsFor).toEqual([]);
  });

  it("a queue that cannot take the job leaves the row failed with a message, not stuck in 'queued'", async () => {
    video.failAdd = true;
    const res = await retry();
    expect(res.status).toBe(503);
    expect(updates.at(-1)).toMatchObject({ status: "failed" });
  });

  it("security: retries that run are braked per user (a refunded job's retry is not charged)", async () => {
    limitedNext = true;
    const res = await retry();
    expect(res.status).toBe(429);
    expect(video.accepted).toHaveLength(0);
    expect(updates).toEqual([]);
  });

  it("another account's job is 403 and a job that has not failed is 409; neither queues anything", async () => {
    job = { ...failedUpload, user_id: VICTIM };
    expect((await retry()).status).toBe(403);
    job = { ...failedUpload, status: "ready" };
    expect((await retry()).status).toBe(409);
    expect(video.accepted).toHaveLength(0);
  });

  it.each([
    "http://www.tiktok.com\\@169.254.169.254/latest/meta-data/",
    "https://www.tiktok.com\\@127.0.0.1:8765/x.mp4",
    "https://vm.tiktok.com\\@supabase-kong:8000/storage/v1/object/public/x/y.mp4",
  ])("security: C2 a crafted row with a backslash-@ link (%j) is refused with link advice, nothing queued or reset", async (source_url) => {
    job = { ...failedUpload, source_type: "tiktok_url", storage_path: null, source_url };
    const res = await retry();
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toMatch(/link/i);
    expect(body.error).not.toMatch(/upload/i);
    expect(video.accepted).toHaveLength(0);
    expect(updates).toEqual([]);
  });

  it("a link stored padded is queued trimmed, in the form the worker accepts", async () => {
    job = { ...failedUpload, source_type: "tiktok_url", storage_path: null, source_url: " https://www.tiktok.com/@a/video/1\n" };
    expect((await retry()).status).toBe(200);
    expect(video.accepted[0].data).toMatchObject({ sourceUrl: "https://www.tiktok.com/@a/video/1" });
  });

  it("security: a stored generate prompt over POST /api/generate's 500 characters is refused, not sent to the planner", async () => {
    job = { ...failedUpload, source_type: "generate", storage_path: null, clip_prompt: "p".repeat(500_000), aspect_ratio: "9:16" };
    const res = await retry();
    expect(res.status).toBe(409);
    expect(generate.accepted).toHaveLength(0);
  });
});
