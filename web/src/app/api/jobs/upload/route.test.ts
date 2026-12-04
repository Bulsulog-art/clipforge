import { beforeEach, describe, expect, it, vi } from "vitest";

// POST /api/jobs/upload is outside the middleware (Next.js truncated the body to
// 10 MB there), so its own guards are tested here: rate limit / Origin, size,
// credits, malformed bodies, and the happy path that queues one job.

const state = {
  user: { id: "u1" } as { id: string } | null,
  balance: 1 as number | null,
  uploadError: null as { message: string } | null,
  inserts: [] as unknown[],
  uploads: [] as string[],
  queued: [] as unknown[],
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: state.user } }) } }),
  createServiceClient: () => ({
    from: (table: string) => {
      let selected = "";
      const q = {
        select: (cols?: string) => {
          selected = cols ?? "";
          return q;
        },
        eq: () => q,
        single: async () => ({ data: table === "v_user_quota" ? { videos_used: 0, videos_limit: 2 } : null }),
        maybeSingle: async () =>
          selected.includes("credits_balance")
            ? { data: state.balance === null ? null : { credits_balance: state.balance } }
            : { data: { tier: "free" } },
        insert: (row: unknown) => {
          state.inserts.push(row);
          return { select: () => ({ single: async () => ({ data: { id: "job1" }, error: null }) }) };
        },
        update: () => q,
      };
      return q;
    },
    storage: {
      from: () => ({
        upload: async (path: string) => {
          state.uploads.push(path);
          return { error: state.uploadError };
        },
        remove: async () => ({}),
      }),
    },
  }),
}));
vi.mock("@/lib/queue", () => ({ videoQueue: { add: async (...a: unknown[]) => void state.queued.push(a) } }));

const { POST } = await import("./route");
const { UPLOAD_MAX_BYTES } = await import("@/lib/upload-guard");

let ip = 0;
function upload(opts: { bytes?: number; headers?: Record<string, string>; body?: BodyInit; name?: string } = {}) {
  ip += 1;
  const form = new FormData();
  form.set("niche", "business");
  form.set("file", new File([new Uint8Array(opts.bytes ?? 1024)], opts.name ?? "clip.mp4", { type: "video/mp4" }));
  return new Request("https://clipforge.bulsulabs.com/api/jobs/upload", {
    method: "POST",
    headers: { authorization: "Bearer eyJ.a.b", "x-forwarded-for": `10.0.0.${ip}`, ...(opts.headers ?? {}) },
    body: opts.body ?? form,
  });
}

describe("POST /api/jobs/upload", () => {
  beforeEach(() => {
    state.user = { id: "u1" };
    state.balance = 1;
    state.uploadError = null;
    state.inserts.length = 0;
    state.uploads.length = 0;
    state.queued.length = 0;
  });

  it("stores the file, inserts one job and queues it", async () => {
    const res = await POST(upload());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ jobId: "job1" });
    expect(state.uploads).toHaveLength(1);
    expect(state.uploads[0]).toMatch(/^u1\//);
    expect(state.inserts).toHaveLength(1);
    expect(state.queued).toHaveLength(1);
  });

  it("refuses a cookie request from another site (CSRF) before any work", async () => {
    const res = await POST(upload({ headers: { authorization: "", origin: "https://evil.example" } }));
    expect(res.status).toBe(403);
    expect(state.uploads).toHaveLength(0);
  });

  it("refuses an upload whose declared size is over the storage limit, before reading it", async () => {
    const res = await POST(upload({ headers: { "content-length": String(UPLOAD_MAX_BYTES * 2) } }));
    expect(res.status).toBe(413);
    const body = await res.json();
    expect(body.code).toBe("too_big");
    expect(body.error).toMatch(/over 50 MB/);
    expect(state.uploads).toHaveLength(0);
  });

  it("refuses a parsed file over the limit even without a Content-Length", async () => {
    const res = await POST(upload({ bytes: UPLOAD_MAX_BYTES + 1 }));
    expect(res.status).toBe(413);
    expect(state.uploads).toHaveLength(0);
    expect(state.inserts).toHaveLength(0);
  });

  it("tells someone with no credits before the upload is stored", async () => {
    state.balance = 0;
    const res = await POST(upload());
    expect(res.status).toBe(402);
    expect((await res.json()).code).toBe("no_credits");
    expect(state.uploads).toHaveLength(0);
  });

  it("answers a truncated or malformed body with 400 and a readable message, not a crash", async () => {
    const res = await POST(
      upload({ headers: { "content-type": "multipart/form-data; boundary=x" }, body: "--x\r\nContent-Disposition: form-data; name=\"file\"" }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("bad_body");
    expect(state.inserts).toHaveLength(0);
  });

  it("does not leak the storage error text and creates no job when storage refuses", async () => {
    state.uploadError = { message: "The object exceeded the maximum allowed size" };
    const res = await POST(upload());
    expect(res.status).toBe(500);
    expect((await res.json()).code).toBe("storage");
    expect(state.inserts).toHaveLength(0);
  });

  it("401s without a user", async () => {
    state.user = null;
    const res = await POST(upload());
    expect(res.status).toBe(401);
  });
  it("keeps only a plain extension from the file's name, so the worker accepts the path as the user's own (security round 2026-12-03, C2)", async () => {
    for (const name of ["My clip.mp4 (1)", "clip.m%2e4", "clip.mp4?x=1", "noextension", "clip.MOV"]) {
      state.uploads.length = 0;
      expect((await POST(upload({ name }))).status, name).toBeLessThan(300);
      expect(state.uploads[0], name).toMatch(/^u1\/[0-9a-f-]{36}\.[a-z0-9]{1,8}$/);
    }
  });
});

describe("middleware matcher", () => {
  it("keeps /api/jobs/upload out of the middleware (body would be cut at 10 MB)", async () => {
    const { config } = await import("@/middleware");
    const re = new RegExp(`^${config.matcher[0]}$`);
    expect(re.test("/api/jobs/upload")).toBe(false);
    expect(re.test("/api/jobs")).toBe(true);
    expect(re.test("/studio/new")).toBe(true);
  });
});
