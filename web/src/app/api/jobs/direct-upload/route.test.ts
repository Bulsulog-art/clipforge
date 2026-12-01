import { beforeEach, describe, expect, it, vi } from "vitest";

// Direct-to-storage upload: POST /api/jobs/direct-upload signs a one-time URL
// in the caller's own folder; POST .../complete checks the stored object and
// only then creates the job. Success and failure paths, plus cross-account.

const state = {
  user: { id: "11111111-aaaa-4aaa-8aaa-111111111111" } as { id: string } | null,
  balance: 1 as number | null,
  quota: { videos_used: 0, videos_limit: 2 },
  objects: new Map<string, number>(),
  existingJob: null as { id: string } | null,
  signError: null as { message: string } | null,
  signed: [] as string[],
  infos: [] as string[],
  removed: [] as string[],
  inserts: [] as Record<string, unknown>[],
  queued: [] as unknown[],
  queueFails: false,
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
        single: async () => ({ data: table === "v_user_quota" ? state.quota : null }),
        maybeSingle: async () => {
          if (table === "video_jobs") return { data: state.existingJob };
          if (selected.includes("credits_balance"))
            return { data: state.balance === null ? null : { credits_balance: state.balance } };
          return { data: { tier: "free" } };
        },
        insert: (row: Record<string, unknown>) => {
          state.inserts.push(row);
          return { select: () => ({ single: async () => ({ data: { id: "job1" }, error: null }) }) };
        },
        update: () => q,
      };
      return q;
    },
    storage: {
      from: () => ({
        createSignedUploadUrl: async (path: string) => {
          state.signed.push(path);
          return state.signError
            ? { data: null, error: state.signError }
            : { data: { signedUrl: `https://x.supabase.co/storage/v1/object/upload/sign/raw/${path}?token=t`, token: "t", path }, error: null };
        },
        info: async (path: string) => {
          state.infos.push(path);
          return state.objects.has(path)
            ? { data: { size: state.objects.get(path) }, error: null }
            : { data: null, error: { message: "Object not found" } };
        },
        remove: async (paths: string[]) => {
          state.removed.push(...paths);
          return {};
        },
      }),
    },
  }),
}));
vi.mock("@/lib/queue", () => ({
  videoQueue: {
    add: async (...a: unknown[]) => {
      if (state.queueFails) throw new Error("redis down");
      state.queued.push(a);
    },
  },
}));

const { GET, POST: SIGN } = await import("./route");
const { POST: COMPLETE } = await import("./complete/route");
const { UPLOAD_MAX_BYTES, UPLOAD_MAX_MB } = await import("@/lib/upload-guard");

const UID = "11111111-aaaa-4aaa-8aaa-111111111111";
const OTHER = "22222222-bbbb-4bbb-8bbb-222222222222";
const FILE_ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const own = `${UID}/${FILE_ID}.mp4`;

function post(url: string, body: unknown) {
  return new Request(`https://clipforge.bulsulabs.com${url}`, {
    method: "POST",
    headers: { authorization: "Bearer eyJ.a.b", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
const sign = (body: unknown) => SIGN(post("/api/jobs/direct-upload", body));
const complete = (body: unknown) => COMPLETE(post("/api/jobs/direct-upload/complete", body));

beforeEach(() => {
  state.user = { id: UID };
  state.balance = 1;
  state.quota = { videos_used: 0, videos_limit: 2 };
  state.objects = new Map();
  state.existingJob = null;
  state.signError = null;
  state.queueFails = false;
  for (const k of ["signed", "infos", "removed", "inserts", "queued"] as const) state[k].length = 0;
});

describe("GET /api/jobs/direct-upload", () => {
  it("publishes the one upload limit the app reads", async () => {
    const res = await GET();
    expect(await res.json()).toMatchObject({ maxMB: UPLOAD_MAX_MB, maxBytes: UPLOAD_MAX_BYTES, minSourceSeconds: 5 });
  });
});

describe("POST /api/jobs/direct-upload (sign)", () => {
  it("signs a URL inside the caller's own folder", async () => {
    const res = await sign({ ext: "MOV", bytes: 20 * 1024 * 1024 });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.path).toMatch(new RegExp(`^${UID}/[0-9a-f-]{36}\\.mov$`));
    expect(body.uploadUrl).toContain("token=");
    expect(body.contentType).toBe("video/quicktime");
    expect(state.signed).toEqual([body.path]);
  });

  it("401s without a user", async () => {
    state.user = null;
    expect((await sign({ ext: "mp4", bytes: 10 })).status).toBe(401);
    expect(state.signed).toHaveLength(0);
  });

  it("refuses a declared size over the limit before signing", async () => {
    const res = await sign({ ext: "mp4", bytes: UPLOAD_MAX_BYTES + 1 });
    expect(res.status).toBe(413);
    expect((await res.json()).code).toBe("too_big");
    expect(state.signed).toHaveLength(0);
  });

  it("refuses a non-video extension and a missing size", async () => {
    expect((await sign({ ext: "exe", bytes: 10 })).status).toBe(400);
    expect((await sign({ ext: "mp4" })).status).toBe(400);
    expect(state.signed).toHaveLength(0);
  });

  it("says 'no credits' before the upload starts", async () => {
    state.balance = 0;
    const res = await sign({ ext: "mp4", bytes: 10 });
    expect(res.status).toBe(402);
    expect((await res.json()).code).toBe("no_credits");
    expect(state.signed).toHaveLength(0);
  });

  it("refuses over the monthly quota", async () => {
    state.quota = { videos_used: 2, videos_limit: 2 };
    expect((await sign({ ext: "mp4", bytes: 10 })).status).toBe(402);
  });

  it("answers 503 without leaking storage text when signing fails", async () => {
    state.signError = { message: "internal bucket detail" };
    const res = await sign({ ext: "mp4", bytes: 10 });
    expect(res.status).toBe(503);
    expect(JSON.stringify(await res.json())).not.toContain("internal bucket detail");
  });

  it("limits how many URLs one account can open per hour", async () => {
    state.user = { id: "33333333-cccc-4ccc-8ccc-333333333333" };
    let last = 0;
    for (let i = 0; i < 21; i++) last = (await sign({ ext: "mp4", bytes: 10 })).status;
    expect(last).toBe(429);
  });
});

describe("POST /api/jobs/direct-upload/complete", () => {
  it("creates and queues one job after the stored object checks out", async () => {
    state.objects.set(own, 30 * 1024 * 1024);
    const res = await complete({ path: own, niche: "business", language: "tr", thumbnailStyle: "minimal" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ jobId: "job1" });
    expect(state.inserts).toHaveLength(1);
    expect(state.inserts[0]).toMatchObject({ user_id: UID, source_type: "upload", storage_path: own, niche: "business", language: "tr" });
    expect(state.queued).toHaveLength(1);
  });

  it("refuses another account's file without asking storage (cross-account)", async () => {
    const theirs = `${OTHER}/${FILE_ID}.mp4`;
    state.objects.set(theirs, 1000);
    const res = await complete({ path: theirs, niche: "business" });
    expect(res.status).toBe(403);
    expect(state.infos).toHaveLength(0);
    expect(state.inserts).toHaveLength(0);
  });

  it("refuses paths that are not of the shape the API hands out", async () => {
    for (const p of [`${UID}/../${OTHER}/${FILE_ID}.mp4`, `${UID}/x/${FILE_ID}.mp4`, `${UID}/${FILE_ID}.exe`, `${UID}/notes.mp4`, 42, null]) {
      expect((await complete({ path: p })).status).toBe(403);
    }
    expect(state.infos).toHaveLength(0);
  });

  it("409s when the object never arrived, and creates no job", async () => {
    const res = await complete({ path: own });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("not_uploaded");
    expect(state.inserts).toHaveLength(0);
  });

  it("deletes and refuses a stored object over the limit", async () => {
    state.objects.set(own, UPLOAD_MAX_BYTES + 1);
    const res = await complete({ path: own });
    expect(res.status).toBe(413);
    expect(state.removed).toEqual([own]);
    expect(state.inserts).toHaveLength(0);
  });

  it("deletes and refuses an empty object", async () => {
    state.objects.set(own, 0);
    expect((await complete({ path: own })).status).toBe(400);
    expect(state.removed).toEqual([own]);
  });

  it("refuses without credits and keeps the file for a retry", async () => {
    state.objects.set(own, 1000);
    state.balance = 0;
    const res = await complete({ path: own });
    expect(res.status).toBe(402);
    expect(state.inserts).toHaveLength(0);
    expect(state.removed).toHaveLength(0);
  });

  it("returns the existing job on a retry instead of charging twice", async () => {
    state.objects.set(own, 1000);
    state.existingJob = { id: "job0" };
    const res = await complete({ path: own });
    expect(await res.json()).toMatchObject({ jobId: "job0", existing: true });
    expect(state.inserts).toHaveLength(0);
    expect(state.queued).toHaveLength(0);
  });

  it("marks the job failed and removes the file when the queue is down", async () => {
    state.objects.set(own, 1000);
    state.queueFails = true;
    const res = await complete({ path: own });
    expect(res.status).toBe(503);
    expect(state.removed).toEqual([own]);
  });

  it("401s without a user", async () => {
    state.user = null;
    expect((await complete({ path: own })).status).toBe(401);
  });

  it("falls back to defaults for unknown options instead of failing", async () => {
    state.objects.set(own, 1000);
    const res = await complete({ path: own, niche: 7, captionStyle: "rainbow", aspect: "4:3" });
    expect(res.status).toBe(200);
    expect(state.inserts[0]).toMatchObject({ niche: "motivation", caption_style: null, aspect_ratio: null });
  });
});

describe("middleware matcher", () => {
  it("keeps the small JSON direct-upload routes behind the middleware (Origin + rate limit)", async () => {
    const { config } = await import("@/middleware");
    const re = new RegExp(`^${config.matcher[0]}$`);
    expect(re.test("/api/jobs/direct-upload")).toBe(true);
    expect(re.test("/api/jobs/direct-upload/complete")).toBe(true);
  });
});
