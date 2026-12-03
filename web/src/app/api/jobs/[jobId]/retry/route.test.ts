import { beforeEach, describe, expect, it, vi } from "vitest";

// POST /api/jobs/:jobId/retry. BullMQ keeps a failed job for 7 days and
// silently ignores add() with an existing jobId, so the old entry must be
// removed first, and every way that can fail must leave the row "failed".

const order: string[] = [];
const state = {
  user: { id: "u1" } as { id: string } | null,
  job: null as Record<string, unknown> | null,
  balance: 3 as number | null,
  oldJob: null as null | { state: string; removeThrows?: boolean },
  addThrows: false,
  updates: [] as Record<string, unknown>[],
  added: [] as unknown[][],
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: state.user } }) } }),
  createServiceClient: () => ({
    from: (table: string) => {
      let cols = "";
      const q: Record<string, unknown> = {
        select: (c?: string) => ((cols = c ?? ""), q),
        eq: () => q,
        single: async () => ({ data: state.job, error: state.job ? null : { message: "none" } }),
        maybeSingle: async () => ({
          data: cols.includes("credits_balance") && state.balance !== null ? { credits_balance: state.balance } : null,
        }),
        delete: () => {
          order.push(`delete:${table}`);
          return { eq: async () => ({ error: null }) };
        },
        update: (v: Record<string, unknown>) => {
          order.push(`update:${table}`);
          state.updates.push(v);
          return { eq: async () => ({ error: null }) };
        },
      };
      return q;
    },
  }),
}));

const makeQueue = () => ({
  getJob: async () =>
    state.oldJob && {
      getState: async () => state.oldJob!.state,
      remove: async () => {
        if (state.oldJob!.removeThrows) throw new Error("locked");
        order.push("remove");
      },
    },
  add: async (...a: unknown[]) => {
    if (state.addThrows) throw new Error("redis down");
    order.push("add");
    state.added.push(a);
    return { id: a[2] && (a[2] as { jobId: string }).jobId };
  },
});
vi.mock("@/lib/queue", () => ({ videoQueue: makeQueue(), generateQueue: makeQueue() }));

const { POST } = await import("./route");

const call = () =>
  POST(new Request("https://clipforge.bulsulabs.com/api/jobs/job-1/retry", { method: "POST" }), {
    params: Promise.resolve({ jobId: "job-1" }),
  });

const failedUpload = {
  id: "job-1",
  user_id: "u1",
  status: "failed",
  source_type: "upload",
  source_url: null,
  storage_path: "u1/0b6c7a52-1f0e-4c1a-9d3e-111111111111.mp4",
  niche: "business",
  language: "en",
  clip_prompt: null,
  aspect_ratio: null,
  source_asset_paths: null,
  scene_plan: null,
};

describe("POST /api/jobs/:jobId/retry", () => {
  beforeEach(() => {
    order.length = 0;
    state.user = { id: "u1" };
    state.job = { ...failedUpload };
    state.balance = 3;
    state.oldJob = null;
    state.addThrows = false;
    state.updates.length = 0;
    state.added.length = 0;
  });

  it("removes the failed BullMQ job before the reset and re-adds it under the same id", async () => {
    state.oldJob = { state: "failed" };
    const res = await call();
    expect(res.status).toBe(200);
    expect(order).toEqual(["remove", "delete:clips", "update:video_jobs", "add"]);
    expect((state.added[0][2] as { jobId: string }).jobId).toBe("job-1");
  });

  it("restarts the reaper clock: the reset sets created_at", async () => {
    await call();
    const reset = state.updates[0];
    expect(reset.status).toBe("queued");
    expect(typeof reset.created_at).toBe("string");
    expect(Date.now() - Date.parse(reset.created_at as string)).toBeLessThan(5000);
  });

  it("queues when no old BullMQ job exists", async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(order).toContain("add");
  });

  it("answers 409 and touches nothing while the previous run is still active", async () => {
    state.oldJob = { state: "active" };
    const res = await call();
    expect(res.status).toBe(409);
    expect(order).toEqual([]);
  });

  it("answers 409 and leaves the row failed when the old job cannot be removed", async () => {
    state.oldJob = { state: "failed", removeThrows: true };
    const res = await call();
    expect(res.status).toBe(409);
    expect(order).toEqual([]);
  });

  it("puts the row back to failed when the queue refuses the add", async () => {
    state.addThrows = true;
    const res = await call();
    expect(res.status).toBe(503);
    expect(state.updates.at(-1)?.status).toBe("failed");
  });

  it("tells someone with no credits before anything is reset", async () => {
    state.balance = 0;
    const res = await call();
    expect(res.status).toBe(402);
    expect((await res.json()).code).toBe("no_credits");
    expect(order).toEqual([]);
  });

  it("refuses a forged row whose storage path leaves the owner's folder", async () => {
    state.job = { ...failedUpload, storage_path: "u1/x/%2e%2e/%2e%2e/clipforge-videos-rendered/victim/job/clip-0.mp4" };
    const res = await call();
    expect(res.status).toBe(409);
    expect(order).toEqual([]);
  });

  it("refuses another user's job", async () => {
    state.job = { ...failedUpload, user_id: "someone-else" };
    const res = await call();
    expect(res.status).toBe(403);
    expect(order).toEqual([]);
  });

  it("401s without a user", async () => {
    state.user = null;
    expect((await call()).status).toBe(401);
  });
});
