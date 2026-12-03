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
  uploadTypes: [] as string[],
  queued: [] as unknown[],
  events: [] as Array<{ user_id: string | null; event: string; props: Record<string, unknown> }>,
  eventsThrow: false,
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
          if (table === "app_events") {
            if (state.eventsThrow) throw new Error("db down");
            state.events.push(row as (typeof state.events)[number]);
            return Promise.resolve({ error: null });
          }
          state.inserts.push(row);
          return { select: () => ({ single: async () => ({ data: { id: "job1" }, error: null }) }) };
        },
        update: () => q,
      };
      return q;
    },
    storage: {
      from: () => ({
        upload: async (path: string, body: Blob, opts?: { contentType?: string }) => {
          state.uploads.push(path);
          state.uploadTypes.push(`${body.type}|${opts?.contentType ?? ""}`);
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
function upload(
  opts: { bytes?: number; headers?: Record<string, string>; body?: BodyInit; name?: string; type?: string } = {},
) {
  ip += 1;
  const form = new FormData();
  form.set("niche", "business");
  form.set(
    "file",
    new File([new Uint8Array(opts.bytes ?? 1024)], opts.name ?? "clip.mp4", { type: opts.type ?? "video/mp4" }),
  );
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
    state.uploadTypes.length = 0;
    state.queued.length = 0;
    state.events.length = 0;
    state.eventsThrow = false;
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

  // CF-FR-1: every refusal leaves a trace (app_events + a log line).
  it("records a declared 413 as too_big_declared with its size bucket, body unchanged", async () => {
    const res = await POST(upload({ headers: { "content-length": String(300 * 1024 * 1024) } }));
    expect(res.status).toBe(413);
    const body = await res.json();
    expect(body).toEqual({ error: expect.stringMatching(/over 50 MB/), code: "too_big" });
    expect(state.events).toEqual([
      {
        user_id: null,
        event: "upload_refused",
        props: { code: "too_big_declared", status: 413, size_bucket: "200MB-1GB", client: "ios" },
      },
    ]);
  });

  it("records a missing user as unauthorized with user_id null, body unchanged", async () => {
    state.user = null;
    const res = await POST(upload({ headers: { authorization: "", origin: "https://clipforge.bulsulabs.com" } }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
    expect(state.events).toHaveLength(1);
    expect(state.events[0].user_id).toBeNull();
    expect(state.events[0].props).toMatchObject({ code: "unauthorized", status: 401, client: "web" });
    // No token or email is ever written.
    expect(JSON.stringify(state.events)).not.toMatch(/eyJ|@/);
  });

  it("records refusals after sign-in with the user id", async () => {
    state.balance = 0;
    await POST(upload());
    expect(state.events[0]).toMatchObject({ user_id: "u1", props: { code: "no_credits", status: 402 } });
  });

  it("a failing event insert never changes the response", async () => {
    state.eventsThrow = true;
    state.user = null;
    const res = await POST(upload());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  it("writes nothing for a successful upload", async () => {
    await POST(upload());
    expect(state.events).toHaveLength(0);
  });

  // CF-SEC-1: the file name's extension goes into a storage path.
  it("never puts an encoded traversal from the file name into the storage path", async () => {
    const res = await POST(upload({ name: "clip.mp4/%2e%2e/%2e%2e/x/pwn", type: "text/html" }));
    expect(res.status).toBe(200);
    expect(state.uploads).toHaveLength(1);
    expect(state.uploads[0]).toMatch(/^u1\/[0-9a-f-]{36}\.mp4$/);
    expect(state.uploads[0]).not.toMatch(/%|\.\./);
    // The client's text/html type is not what storage gets.
    expect(state.uploadTypes[0]).toBe("video/mp4|video/mp4");
  });

  it("keeps a real .mov extension and its content type", async () => {
    await POST(upload({ name: "IMG_0001.MOV", type: "video/quicktime" }));
    expect(state.uploads[0]).toMatch(/^u1\/[0-9a-f-]{36}\.mov$/);
    expect(state.uploadTypes[0]).toBe("video/quicktime|video/quicktime");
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
