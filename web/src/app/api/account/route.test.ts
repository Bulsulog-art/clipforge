import { beforeEach, describe, expect, it, vi } from "vitest";

// CF-SEC-4: deleting an account removes the person's raw uploads too, and a
// bucket that cannot be listed never stops the deletion.

const state = {
  listed: [] as string[],
  removed: {} as Record<string, string[]>,
  failBucket: "" as string,
  deleted: false,
};

const tree: Record<string, Array<{ name: string; id: string | null }>> = {
  "clipforge-videos-raw:u1": [
    { name: "x.mp4", id: "1" },
    { name: "generate-assets", id: null },
  ],
  "clipforge-videos-raw:u1/generate-assets": [{ name: "y.mp4", id: "2" }],
  "clipforge-videos-rendered:u1": [{ name: "job", id: null }],
  "clipforge-videos-rendered:u1/job": [{ name: "clip-0.mp4", id: "3" }],
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "u1", app_metadata: {} } }, error: null }) } }),
  createServiceClient: () => ({
    from: () => ({ select: () => ({ eq: async () => ({ data: [] }) }) }),
    storage: {
      from: (bucket: string) => ({
        list: async (prefix: string) => {
          state.listed.push(`${bucket}:${prefix}`);
          if (bucket === state.failBucket) return { data: null, error: { message: "Bucket not found" } };
          return { data: tree[`${bucket}:${prefix}`] ?? [] };
        },
        remove: async (paths: string[]) => {
          state.removed[bucket] = paths;
          return { error: null };
        },
      }),
    },
    auth: { admin: { deleteUser: async () => ((state.deleted = true), { error: null }) } },
  }),
}));
vi.mock("@/lib/clipforge-membership", () => ({ isClipforgeOnly: () => true, leaveClipforgePatch: () => null }));

const { DELETE } = await import("./route");

describe("DELETE /api/account", () => {
  beforeEach(() => {
    state.listed.length = 0;
    state.removed = {};
    state.failBucket = "";
    state.deleted = false;
    delete process.env.ELEVENLABS_API_KEY;
  });

  it("removes the raw uploads, including the generate-assets subfolder", async () => {
    const res = await DELETE();
    expect(res.status).toBe(200);
    expect(state.listed).toContain("clipforge-videos-raw:u1");
    expect(state.removed["clipforge-videos-raw"]).toEqual(
      expect.arrayContaining(["u1/x.mp4", "u1/generate-assets/y.mp4"]),
    );
    expect(state.removed["clipforge-videos-rendered"]).toEqual(expect.arrayContaining(["u1/job/clip-0.mp4"]));
    expect(state.deleted).toBe(true);
  });

  it("a bucket that cannot be listed does not stop the deletion", async () => {
    state.failBucket = "clipforge-faces";
    const res = await DELETE();
    expect(res.status).toBe(200);
    expect(state.deleted).toBe(true);
    expect(state.removed["clipforge-videos-raw"]).toBeDefined();
  });
});
