import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Security round 2026-12-03 (after the review of PR #311): the clips job's credit refund, its refusal
 * message, its input limits and the push thumbnail. The real downloadSource runs here (yt-dlp and
 * storage are fakes), so a refused source goes through the same path as in production.
 */

const ME = "11111111-1111-4111-8111-111111111111";
const VICTIM = "22222222-2222-4222-8222-222222222222";

/** A ledger row; `user_id` defaults to ME, the job's user. */
type Event = { kind: string; amount: number; reference: string; user_id?: string };
let ledger: Event[] | "unreadable";
let consumeRefused = false;
const rpcCalls: [string, Record<string, unknown>][] = [];
const jobUpdates: Record<string, unknown>[] = [];
const ytdlCalls: unknown[][] = [];
const storageCalls: { op: string; bucket: string; path: string }[] = [];
const clipFilters: [string, unknown][][] = [];
let clipRow: { thumbnail_path: string } | null = null;
let downloadOk = false;

/** A PostgREST-shaped query: every filter is recorded, the table decides the answer. */
function query(table: string) {
  const filters: [string, unknown][] = [];
  const answer = async () => {
    if (table === "profiles") return { data: { tier: "starter", credits_balance: 5, watermark_enabled: true }, error: null };
    if (table === "credit_events") {
      if (ledger === "unreadable") return { data: null, error: { message: "timeout" } };
      const refs = (filters.find(([k]) => k === "in:reference")?.[1] ?? []) as string[];
      const user = filters.find(([k]) => k === "user_id");
      return { data: ledger.filter((e) => refs.includes(e.reference) && (!user || (e.user_id ?? ME) === user[1])), error: null };
    }
    if (table === "clips") {
      clipFilters.push(filters);
      return { data: clipRow, error: null };
    }
    return { data: null, error: null };
  };
  const q: Record<string, unknown> = {
    select: () => q,
    eq: (k: string, v: unknown) => (filters.push([k, v]), q),
    in: (k: string, v: unknown) => (filters.push([`in:${k}`, v]), q),
    not: () => q,
    order: () => q,
    limit: () => q,
    single: answer,
    maybeSingle: answer,
    then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => answer().then(res, rej),
    update: (v: Record<string, unknown>) => {
      if (table === "video_jobs") jobUpdates.push(v);
      return { eq: async () => ({ error: null }) };
    },
  };
  return q;
}

vi.mock("./supabase.js", () => ({
  supabase: {
    rpc: async (name: string, args: Record<string, unknown>) => {
      rpcCalls.push([name, args]);
      if (name === "consume_credits" && consumeRefused) return { data: null, error: { code: "P0001", message: "insufficient_credits" } };
      return { data: 4, error: null };
    },
    from: (table: string) => query(table),
    storage: {
      from: (bucket: string) => ({
        download: async (path: string) => (
          storageCalls.push({ op: "download", bucket, path }),
          downloadOk ? { data: new Blob([new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70])]), error: null } : { data: null, error: { message: "not in this test" } }
        ),
        createSignedUrl: async (path: string) => (storageCalls.push({ op: "sign", bucket, path }), { data: { signedUrl: `https://signed.example/${bucket}/${path}` } }),
      }),
    },
  },
}));
vi.mock("youtube-dl-exec", () => ({
  create: () => async (...a: unknown[]) => {
    ytdlCalls.push(a);
    throw new Error("ERROR: not available");
  },
}));
vi.mock("fluent-ffmpeg", () => ({ default: { ffprobe: (_f: string, cb: (e: unknown, d: unknown) => void) => cb(null, { format: { duration: 42 } }) } }));
vi.mock("./logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
const transcribe = vi.fn(async (_audio: string, _language: string) => {
  throw new Error("stop after the ledger");
});
vi.mock("./steps/extract-audio.js", () => ({ extractAudio: async () => "/tmp/a.wav" }));
vi.mock("./steps/transcribe.js", () => ({ transcribe: (a: string, l: string) => transcribe(a, l) }));
vi.mock("./steps/select-moments.js", () => ({ selectMoments: vi.fn() }));
vi.mock("./steps/hook-overlay.js", () => ({ remotionHookEnabled: () => false, renderHookOverlay: vi.fn() }));
vi.mock("./remotion/HookOverlay.js", () => ({ hookBand: vi.fn() }));
vi.mock("./steps/render.js", () => ({ renderClip: vi.fn() }));
vi.mock("./steps/thumbnail.js", () => ({ generateThumbnail: vi.fn() }));
vi.mock("./steps/bg-music.js", () => ({ pickTrack: vi.fn(), downloadTrack: vi.fn() }));
vi.mock("./steps/reframe.js", () => ({ detectFaces: vi.fn(), faceCropOffset: vi.fn() }));
vi.mock("./jobs/winning-patterns.js", () => ({ getWinningHooks: async () => [] }));
vi.mock("./push.js", () => ({ sendPush: vi.fn() }));
vi.mock("./steps/branding-logo.js", () => ({ loadBranding: async () => undefined }));

const { runVideoPipeline, withInputLimits, pickThumbnailForJob } = await import("./pipeline.js");
const { SourceNotAllowedError } = await import("./steps/download.js");
const { planRefund } = await import("./lib/credit-ledger.js");

const grants = () => rpcCalls.filter(([n]) => n === "grant_credits").map(([, a]) => [a.p_amount, a.p_reference]);
const failedWith = () => jobUpdates.find((u) => u.status === "failed")?.error_message;
const linkJob = { jobId: "job-1", userId: ME, sourceType: "tiktok_url" as const, sourceUrl: "https://www.tiktok.com/@a/video/1" };

beforeEach(() => {
  ledger = [];
  consumeRefused = false;
  rpcCalls.length = 0;
  jobUpdates.length = 0;
  ytdlCalls.length = 0;
  storageCalls.length = 0;
  clipFilters.length = 0;
  clipRow = null;
  downloadOk = false;
  transcribe.mockClear();
});

describe("security: the clips job refunds what it holds, never more", () => {
  it("a job whose credit could not be taken (balance 0) gives none back: no credit is minted", async () => {
    // Before: consume_credits refused (P0001), and the failure refund still granted 1 credit. POST
    // /api/jobs and remix do not check the balance, so each queued link job added a credit.
    consumeRefused = true;
    await expect(runVideoPipeline(linkJob)).rejects.toThrow();
    expect(grants()).toEqual([]);
  });

  it("…and still none when the ledger cannot be read", async () => {
    consumeRefused = true;
    ledger = "unreadable";
    await expect(runVideoPipeline(linkJob)).rejects.toThrow();
    expect(grants()).toEqual([]);
  });

  it("a job the stuck-job reaper already refunded, run again by 'try again' and failing, gives nothing back twice", async () => {
    // consume_credits is idempotent per job id, so the rerun was free; its failure refund used to come
    // on top of the reaper's ('refund' and 'admin_grant' are different kinds to grant_credits).
    ledger = [
      { kind: "consume", amount: -1, reference: "job-1" },
      { kind: "refund", amount: 1, reference: "job-1" },
    ];
    await expect(runVideoPipeline(linkJob)).rejects.toThrow();
    expect(grants()).toEqual([]);
  });

  it("an ordinary failure still returns the upfront credit and a long source's extra", async () => {
    ledger = [
      { kind: "consume", amount: -1, reference: "job-1" },
      { kind: "consume", amount: -2, reference: "job-1:length" },
    ];
    await expect(runVideoPipeline(linkJob)).rejects.toThrow();
    expect(grants()).toEqual([
      [1, "job-1"],
      [2, "job-1:length"],
    ]);
  });

  it("an unreadable ledger falls back to what this run itself took", async () => {
    ledger = "unreadable";
    await expect(runVideoPipeline(linkJob)).rejects.toThrow();
    expect(grants()).toEqual([[1, "job-1"]]);
  });

  it("re-review: upfront refunded by an earlier attempt, a later attempt pays for a long source and fails: all 2 come back under ':length'", async () => {
    // Before: 1 was granted under job-1, where an admin_grant already existed, so grant_credits
    // dropped it and only 1 of the 2 came back (replayed on Postgres: balance 10 -> 9).
    ledger = [
      { kind: "consume", amount: -1, reference: "job-1" },
      { kind: "admin_grant", amount: 1, reference: "job-1" },
      { kind: "consume", amount: -2, reference: "job-1:length" },
    ];
    await expect(runVideoPipeline(linkJob)).rejects.toThrow();
    expect(grants()).toEqual([[2, "job-1:length"]]);
  });

  it("security (re-review 2, C7b): another account's charge under the same reference is never refunded to this job's user", async () => {
    // Until 0034 a user can insert a video_jobs row whose id is another account's paid translation
    // (consume_credits is idempotent per reference for every account, so the run is free) and queue it
    // with "Try again"; when it failed, the refund paid out the other account's 2 credits.
    ledger = [{ kind: "consume", amount: -2, reference: "job-1", user_id: VICTIM }];
    await expect(runVideoPipeline(linkJob)).rejects.toThrow();
    expect(grants()).toEqual([]);
  });

  it("re-review: the reaper refunded everything under the job id (0035): nothing more, ':length' included", async () => {
    ledger = [
      { kind: "consume", amount: -1, reference: "job-1" },
      { kind: "consume", amount: -2, reference: "job-1:length" },
      { kind: "refund", amount: 3, reference: "job-1" },
    ];
    await expect(runVideoPipeline(linkJob)).rejects.toThrow();
    expect(grants()).toEqual([]);
  });
});

describe("planRefund (credit-ledger): what grant_credits can still take, per reference", () => {
  const refs = ["job-1", "job-1:length"];
  it("ordinary failure: each reference its own charge", () => {
    expect(planRefund([{ kind: "consume", amount: -1, reference: "job-1" }, { kind: "consume", amount: -2, reference: "job-1:length" }], refs)).toEqual([
      ["job-1", 1],
      ["job-1:length", 2],
    ]);
  });
  it("both already refunded by an earlier attempt: nothing", () => {
    const rows = [
      { kind: "consume", amount: -1, reference: "job-1" },
      { kind: "admin_grant", amount: 1, reference: "job-1" },
      { kind: "consume", amount: -2, reference: "job-1:length" },
      { kind: "admin_grant", amount: 2, reference: "job-1:length" },
    ];
    expect(planRefund(rows, refs)).toEqual([]);
  });
  it("the old 0017 reaper gave back only the upfront credit (kind 'refund'): ':length' still gets its 2", () => {
    const rows = [
      { kind: "consume", amount: -1, reference: "job-1" },
      { kind: "consume", amount: -2, reference: "job-1:length" },
      { kind: "refund", amount: 1, reference: "job-1" },
    ];
    expect(planRefund(rows, refs)).toEqual([["job-1:length", 2]]);
  });
  it("never more than the total, never under a reference that already has an admin_grant", () => {
    const rows = [
      { kind: "consume", amount: -1, reference: "job-1" },
      { kind: "consume", amount: -2, reference: "job-1:length" },
      { kind: "admin_grant", amount: 1, reference: "job-1:length" },
    ];
    // Owed 2 in total; ':length' cannot take a second admin_grant, so all 2 go under the job id.
    expect(planRefund(rows, refs)).toEqual([["job-1", 2]]);
  });
  it("a charge that was never taken: nothing", () => {
    expect(planRefund([], refs)).toEqual([]);
  });
});

describe("security: C2 a refused source fails the job with its own plain message", () => {
  it("a stored file outside the owner's folder: setFailed gets SourceNotAllowedError's message, storage is not touched, the credit comes back once", async () => {
    ledger = [{ kind: "consume", amount: -1, reference: "job-1" }];
    const err = await runVideoPipeline({ jobId: "job-1", userId: ME, sourceType: "upload", storagePath: `${VICTIM}/7d1e2f3a-4b5c-4d6e-8f7a-9b0c1d2e3f4a.mp4` }).catch((e) => e);
    expect(err).toBeInstanceOf(SourceNotAllowedError);
    expect(failedWith()).toBe(err.userMessage);
    expect(failedWith()).toMatch(/Upload the file again/);
    expect(storageCalls).toEqual([]);
    expect(grants()).toEqual([[1, "job-1"]]);
  });

  it("a backslash-@ link: link advice (not 'upload'), yt-dlp never runs", async () => {
    ledger = [{ kind: "consume", amount: -1, reference: "job-1" }];
    const err = await runVideoPipeline({ ...linkJob, sourceUrl: "http://www.tiktok.com\\@169.254.169.254/latest/meta-data/" }).catch((e) => e);
    expect(err).toBeInstanceOf(SourceNotAllowedError);
    expect(failedWith()).toMatch(/link/i);
    expect(failedWith()).not.toMatch(/upload/i);
    expect(ytdlCalls).toEqual([]);
    expect(grants()).toEqual([[1, "job-1"]]);
  });
});

describe("security: the niche and language that reach paid calls are held to POST /api/jobs's limits", () => {
  it("cuts the niche to 40 and the language to 8 characters; too short falls back", () => {
    const out = withInputLimits({ ...linkJob, niche: ` ${"n".repeat(100_000)} `, language: "l".repeat(5000) });
    expect(out.niche).toBe("n".repeat(40));
    expect(out.language).toBe("l".repeat(8));
    expect(withInputLimits({ ...linkJob, niche: "x", language: "" })).toMatchObject({ niche: undefined, language: "en" });
    expect(withInputLimits({ ...linkJob, niche: "fitness", language: "pt-BR" })).toMatchObject({ niche: "fitness", language: "pt-BR" });
  });

  it("the transcriber gets the clamped language", async () => {
    ledger = [{ kind: "consume", amount: -1, reference: "job-1" }];
    downloadOk = true;
    const upload = { jobId: "job-1", userId: ME, sourceType: "upload" as const, storagePath: `${ME}/0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d.mp4`, language: "x".repeat(10_000) };
    await expect(runVideoPipeline(upload)).rejects.toThrow("stop after the ledger");
    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(transcribe.mock.calls[0][1]).toBe("x".repeat(8));
  });
});

describe("security: the push thumbnail is the job owner's own file", () => {
  it("signs only a thumbnail in the owner's folder, from the thumbnails bucket, reading only the owner's clip rows", async () => {
    clipRow = { thumbnail_path: `${ME}/job-1/thumb-0.jpg` };
    const url = await pickThumbnailForJob("job-1", ME);
    expect(url).toBe(`https://signed.example/clipforge-thumbnails/${ME}/job-1/thumb-0.jpg`);
    expect(clipFilters[0]).toEqual(expect.arrayContaining([["job_id", "job-1"], ["user_id", ME]]));
  });

  it.each([
    `${VICTIM}/job-v/clip-0.mp4`,
    `${ME}/../${VICTIM}/job-v/clip-0.mp4`,
    `${ME}/%2e%2e/${VICTIM}/clip-0.mp4`,
  ])("a rewritten clip row pointing at another account's file (%s) gets no signed URL", async (thumbnail_path) => {
    // PATCH /rest/v1/clips {"job_id": <my running job>, "thumbnail_path": "<victim>/<job>/clip-0.mp4"}
    clipRow = { thumbnail_path };
    expect(await pickThumbnailForJob("job-1", ME)).toBeUndefined();
    expect(storageCalls.filter((c) => c.op === "sign")).toEqual([]);
  });
});
