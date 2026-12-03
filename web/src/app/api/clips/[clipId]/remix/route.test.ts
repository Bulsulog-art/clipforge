import { beforeEach, describe, expect, it, vi } from "vitest";

// CF-SEC-3: clips.job_id is writable by the clip's owner, so the remix route
// must only follow it to the caller's OWN job.

const state = {
  user: { id: "a" } as { id: string } | null,
  clip: { id: "c1", user_id: "a", job_id: "job-a" } as Record<string, unknown> | null,
  jobs: {} as Record<string, Record<string, unknown>>,
  balance: 2,
  inserts: [] as Record<string, unknown>[],
  queued: [] as unknown[],
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: state.user } }) } }),
  createServiceClient: () => ({
    from: (table: string) => {
      const filters: Record<string, unknown> = {};
      const q: Record<string, unknown> = {
        select: () => q,
        eq: (k: string, v: unknown) => ((filters[k] = v), q),
        maybeSingle: async () => {
          if (table === "clips") return { data: state.clip };
          if (table === "profiles") return { data: { credits_balance: state.balance } };
          const job = state.jobs[filters.id as string];
          if (!job) return { data: null };
          if ("user_id" in filters && job.user_id !== filters.user_id) return { data: null };
          return { data: job };
        },
        insert: (row: Record<string, unknown>) => {
          state.inserts.push(row);
          return { select: () => ({ single: async () => ({ data: { id: "new-job" }, error: null }) }) };
        },
        update: () => q,
      };
      return q;
    },
  }),
}));
vi.mock("@/lib/queue", () => ({ videoQueue: { add: async (...a: unknown[]) => void state.queued.push(a) } }));

const { POST } = await import("./route");
const call = () =>
  POST(new Request("https://clipforge.bulsulabs.com/api/clips/c1/remix", { method: "POST" }), {
    params: Promise.resolve({ clipId: "c1" }),
  });

const job = (user_id: string) => ({
  user_id,
  source_type: "upload",
  source_url: null,
  storage_path: `${user_id}/src.mp4`,
  niche: "business",
  language: "en",
  bg_music_enabled: null,
  bg_music_mood: null,
  transcript: { language: "en", text: "hi", words: [{ word: "hi", start: 0, end: 1 }], windowSec: 60 },
});

describe("POST /api/clips/:clipId/remix", () => {
  beforeEach(() => {
    state.user = { id: "a" };
    state.clip = { id: "c1", user_id: "a", job_id: "job-a" };
    state.jobs = { "job-a": job("a"), "job-b": job("b") };
    state.balance = 2;
    state.inserts.length = 0;
    state.queued.length = 0;
  });

  it("remixes the caller's own source and carries its transcript", async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(state.inserts[0].storage_path).toBe("a/src.mp4");
    expect(state.inserts[0].transcript).toEqual(job("a").transcript);
    expect(state.queued).toHaveLength(1);
  });

  it("a clip whose job_id was rewritten to another user's job gets 404, no insert, nothing queued", async () => {
    state.clip = { id: "c1", user_id: "a", job_id: "job-b" };
    const res = await call();
    expect(res.status).toBe(404);
    expect(state.inserts).toHaveLength(0);
    expect(state.queued).toHaveLength(0);
  });

  it("someone with no credits is told before a job is created", async () => {
    state.balance = 0;
    const res = await call();
    expect(res.status).toBe(402);
    expect(state.inserts).toHaveLength(0);
  });

  it("another user's clip is refused", async () => {
    state.clip = { id: "c1", user_id: "b", job_id: "job-b" };
    expect((await call()).status).toBe(403);
  });
});
