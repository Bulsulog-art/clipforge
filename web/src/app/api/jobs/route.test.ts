import { beforeEach, describe, expect, it, vi } from "vitest";

// A YouTube link used to be queued and fail on our servers minutes later (YouTube
// blocks data-centre downloads). It is now refused before quota, insert or queue.

const inserts: unknown[] = [];
const queued: unknown[] = [];

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) } }),
  createServiceClient: () => ({
    from: (table: string) => {
      const q = {
        select: () => q,
        eq: () => q,
        single: async () => ({ data: table === "v_user_quota" ? { videos_used: 0, videos_limit: 3 } : null }),
        maybeSingle: async () => ({ data: { tier: "free" } }),
        insert: (row: unknown) => {
          inserts.push(row);
          return { select: () => ({ single: async () => ({ data: { id: "job1" }, error: null }) }) };
        },
      };
      return q;
    },
  }),
}));
vi.mock("@/lib/queue", () => ({ videoQueue: { add: async (...a: unknown[]) => void queued.push(a) } }));

const { POST } = await import("./route");
const { normaliseSourceUrl: workerNormaliseSourceUrl } = await import("../../../../../worker/src/lib/clipforge-ownership");

function req(sourceUrl: string, sourceType = "youtube") {
  return new Request("https://clipforge.bulsulabs.com/api/jobs", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sourceType, sourceUrl, niche: "business" }),
  });
}

describe("POST /api/jobs", () => {
  beforeEach(() => {
    inserts.length = 0;
    queued.length = 0;
  });

  it("refuses a YouTube link up front with a message that points at upload", async () => {
    for (const url of ["https://www.youtube.com/watch?v=abc", "https://youtu.be/abc", "https://m.youtube.com/shorts/abc"]) {
      const res = await POST(req(url));
      expect(res.status).toBe(422);
      const body = await res.json();
      expect(body.code).toBe("youtube_blocked");
      expect(body.error).toMatch(/upload the file/i);
    }
    expect(inserts).toHaveLength(0);
    expect(queued).toHaveLength(0);
  });

  it("still queues a TikTok link", async () => {
    const res = await POST(req("https://www.tiktok.com/@a/video/123", "tiktok_url"));
    expect(res.status).toBeLessThan(300);
    expect(inserts).toHaveLength(1);
  });

  /**
   * Security round 2026-12-03, C2 (as reviewed). This route checked the host with the WHATWG parser
   * and the worker handed the same raw string to yt-dlp, whose Python parser reads a backslash
   * differently: these links passed here and yt-dlp connected to the address after "@" (the cloud
   * metadata service, a loopback port, an internal container). Any free account could send them.
   */
  it.each([
    "http://www.tiktok.com\\@169.254.169.254/latest/meta-data/",
    "https://www.tiktok.com\\@127.0.0.1:8765/x.mp4",
    "https://vm.tiktok.com\\@supabase-kong:8000/storage/v1/object/public/x/y.mp4",
    "https://user:pass@www.tiktok.com/@a/video/1",
    "https://www.tiktok.com:8443/@a/video/1",
    "https://www.tiktok.com/@a/video/1 --exec id",
  ])("security: C2 refuses %j before quota, insert or queue", async (url) => {
    const res = await POST(req(url, "tiktok_url"));
    expect(res.status).toBe(400);
    expect(inserts).toHaveLength(0);
    expect(queued).toHaveLength(0);
  });

  it("a padded link from the iPhone app is stored and queued trimmed, in the form the worker accepts", async () => {
    const res = await POST(req("  https://www.tiktok.com/@a/video/123?lang=en\n", "tiktok_url"));
    expect(res.status).toBeLessThan(300);
    const stored = (inserts[0] as { source_url: string }).source_url;
    const sent = (queued[0] as [string, { sourceUrl: string }])[1].sourceUrl;
    expect(stored).toBe("https://www.tiktok.com/@a/video/123?lang=en");
    expect(sent).toBe(stored);
    // The worker's own check (worker/src/lib/clipforge-ownership.ts) takes it unchanged.
    expect(workerNormaliseSourceUrl(sent)).toBe(sent);
  });
});
