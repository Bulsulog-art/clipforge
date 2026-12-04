import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * POST /api/clips/:clipId/remix (security round 2026-12-03, C1).
 *
 * The route checked that the CLIP is the caller's, then read the clip's job with the service role
 * by `clip.job_id` alone. A clip row is writable by its user through PostgREST (policy "clip self
 * update" covers every column, job_id included; the foreign key passes for any existing job because
 * it ignores row-level security), so an attacker pointed one of their own clips at a victim's job id
 * (it is in every rendered clip and thumbnail path: <uid>/<jobId>/clip-0.mp4, and the thumbnails
 * bucket is public) and remixed it: the worker downloaded the victim's private source video with the
 * service role and cut new clips of it into the attacker's account.
 */

const ME = "11111111-1111-4111-8111-111111111111";
const VICTIM = "22222222-2222-4222-8222-222222222222";

type Row = Record<string, unknown>;
let tables: Record<string, Row[]>;
const inserted: { table: string; row: Row }[] = [];
const queued: unknown[][] = [];

/** A service-role client over in-memory tables: every .eq() filters, like PostgREST (no RLS: it is the service role). */
function table(name: string) {
  const filters: [string, unknown][] = [];
  const rows = () => (tables[name] ?? []).filter((r) => filters.every(([k, v]) => r[k] === v));
  const q = {
    select: () => q,
    eq: (k: string, v: unknown) => (filters.push([k, v]), q),
    maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
    single: async () => ({ data: rows()[0] ?? null, error: rows()[0] ? null : { message: "no rows" } }),
    insert: (row: Row) => {
      inserted.push({ table: name, row });
      return { select: () => ({ single: async () => ({ data: { id: "new-job" }, error: null }) }) };
    },
    update: () => ({ eq: async () => ({ error: null }) }),
  };
  return q;
}

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: ME } } }) } }),
  createServiceClient: () => ({ from: (name: string) => table(name) }),
}));
vi.mock("@/lib/queue", () => ({ videoQueue: { add: async (...a: unknown[]) => void queued.push(a) } }));

const { POST } = await import("./route");
const remix = (clipId: string) => POST(new Request(`https://clipforge.example/api/clips/${clipId}/remix`, { method: "POST" }), { params: Promise.resolve({ clipId }) });

const myJob = { id: "job-mine", user_id: ME, source_type: "upload", source_url: null, storage_path: `${ME}/0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d.mp4`, niche: "business", language: "en", bg_music_enabled: true, bg_music_mood: null };
const victimJob = { id: "job-victim", user_id: VICTIM, source_type: "upload", source_url: null, storage_path: `${VICTIM}/7d1e2f3a-4b5c-4d6e-8f7a-9b0c1d2e3f4a.mp4`, niche: "business", language: "en", bg_music_enabled: true, bg_music_mood: null };

beforeEach(() => {
  tables = {
    video_jobs: [myJob, victimJob],
    clips: [{ id: "clip-mine", user_id: ME, job_id: "job-mine" }],
  };
  inserted.length = 0;
  queued.length = 0;
});

describe("POST /api/clips/:clipId/remix", () => {
  it("remixes the caller's own clip from its own source", async () => {
    const res = await remix("clip-mine");
    expect(res.status).toBe(200);
    expect(queued).toHaveLength(1);
    expect(queued[0][1]).toMatchObject({ userId: ME, sourceType: "upload", storagePath: myJob.storage_path });
  });

  it("security: C1 a clip whose job_id was rewritten to another account's job queues nothing (the victim's source never reaches the worker)", async () => {
    // PATCH /rest/v1/clips?id=eq.clip-mine {"job_id":"job-victim"} — allowed by "clip self update".
    tables.clips = [{ id: "clip-mine", user_id: ME, job_id: "job-victim" }];
    const res = await remix("clip-mine");
    expect(res.status).toBe(410);
    expect(queued).toEqual([]);
    expect(inserted).toEqual([]);
  });

  it("security: C1 a clip pointed at another account's LINK job queues nothing (the user_id filter, not the source check, refuses it)", async () => {
    // The victim's job has a perfectly valid TikTok link, so only `.eq("user_id", <caller>)` stops it.
    tables.video_jobs = [myJob, { ...victimJob, id: "job-victim-link", source_type: "tiktok_url", source_url: "https://www.tiktok.com/@v/video/2", storage_path: null }];
    tables.clips = [{ id: "clip-mine", user_id: ME, job_id: "job-victim-link" }];
    const res = await remix("clip-mine");
    expect(res.status).toBe(410);
    expect(queued).toEqual([]);
    expect(inserted).toEqual([]);
  });

  it("security: C1/C2 the caller's own job row with a source it could not have been created with queues nothing", async () => {
    // A row inserted straight through PostgREST (policy "job self insert"), then a clip pointed at it.
    for (const bad of [
      { source_type: "upload", storage_path: victimJob.storage_path },
      { source_type: "upload", storage_path: `${ME}/../${VICTIM}/7d1e2f3a-4b5c-4d6e-8f7a-9b0c1d2e3f4a.mp4` },
      { source_type: "upload", storage_path: `${ME}/%2e%2e/${VICTIM}/x.mp4` },
      { source_type: "tiktok_url", source_url: "http://127.0.0.1:8000/internal.mp4", storage_path: null },
      { source_type: "tiktok_url", source_url: "--exec=touch /tmp/pwned", storage_path: null },
      { source_type: "url", source_url: "https://evil.example/video.mp4", storage_path: null },
      // backslash-@: WHATWG sees www.tiktok.com, yt-dlp (Python) connects to the address after "@"
      { source_type: "tiktok_url", source_url: "http://www.tiktok.com\\@169.254.169.254/latest/meta-data/", storage_path: null },
      { source_type: "tiktok_url", source_url: "https://www.tiktok.com\\@127.0.0.1:8765/x.mp4", storage_path: null },
      { source_type: "tiktok_url", source_url: "https://vm.tiktok.com\\@supabase-kong:8000/storage/v1/object/public/x/y.mp4", storage_path: null },
    ]) {
      tables.video_jobs = [{ ...myJob, ...bad }];
      queued.length = 0;
      inserted.length = 0;
      const res = await remix("clip-mine");
      expect(res.status, JSON.stringify(bad)).toBe(409);
      expect((await res.json()).error, JSON.stringify(bad)).toMatch(/can't be used/);
      expect(queued, JSON.stringify(bad)).toEqual([]);
      expect(inserted, JSON.stringify(bad)).toEqual([]);
    }
  });

  it("a refused link is told about the link, not asked to upload a file again", async () => {
    tables.video_jobs = [{ ...myJob, source_type: "tiktok_url", source_url: "http://www.tiktok.com\\@169.254.169.254/", storage_path: null }];
    const body = await (await remix("clip-mine")).json();
    expect(body.error).toMatch(/link/i);
    expect(body.error).not.toMatch(/upload/i);
  });

  it("a clip made from a description answers 409 with words the iPhone app shows, not 410 'Source job missing'", async () => {
    tables.video_jobs = [{ ...myJob, source_type: "generate", storage_path: null, source_url: null }];
    const res = await remix("clip-mine");
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/made from a description/);
    expect(queued).toEqual([]);
  });

  it("still remixes a TikTok job of the caller's", async () => {
    tables.video_jobs = [{ ...myJob, source_type: "tiktok_url", storage_path: null, source_url: "https://www.tiktok.com/@a/video/1" }];
    expect((await remix("clip-mine")).status).toBe(200);
    expect(queued[0][1]).toMatchObject({ sourceUrl: "https://www.tiktok.com/@a/video/1" });
  });

  it("a link stored padded (before this round) is queued and stored trimmed, the form the worker accepts", async () => {
    tables.video_jobs = [{ ...myJob, source_type: "tiktok_url", storage_path: null, source_url: " https://vm.tiktok.com/ZMabc123/\n" }];
    expect((await remix("clip-mine")).status).toBe(200);
    expect(queued[0][1]).toMatchObject({ sourceUrl: "https://vm.tiktok.com/ZMabc123/" });
    expect(inserted[0].row).toMatchObject({ source_url: "https://vm.tiktok.com/ZMabc123/", storage_path: null });
  });

  it("security: the niche and language of the row are held to POST /api/jobs's limits (they reach the scoring prompt)", async () => {
    tables.video_jobs = [{ ...myJob, niche: "x".repeat(5000), language: "y".repeat(500) }];
    expect((await remix("clip-mine")).status).toBe(200);
    expect(queued[0][1]).toMatchObject({ niche: "motivation", language: "en" });
    expect(inserted[0].row).toMatchObject({ niche: "motivation", language: "en" });
  });

  it("another account's clip is still 403", async () => {
    tables.clips = [{ id: "clip-victim", user_id: VICTIM, job_id: "job-victim" }];
    expect((await remix("clip-victim")).status).toBe(403);
    expect(queued).toEqual([]);
  });
});
