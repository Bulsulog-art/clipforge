import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs/promises";

/**
 * These are about the credit ledger, which is the part of this job that costs
 * real money when it is wrong. Everything else — planning, rendering — is
 * covered where it lives; here the question is only ever "who got charged, and
 * did they get it back".
 */

const rpc = vi.fn();
const update = vi.fn();
const insert = vi.fn();
const storageUpload = vi.fn();
const storageDownload = vi.fn();
/** Rows credit_events answers for "was this job charged by an earlier run". */
let priorConsume: { data: unknown[] | null; error: unknown } = { data: [], error: null };
/** What credit_events answers for "what does this job still hold" (owedFor). Unreadable by default:
 * the refund then falls back to what the run took, which the older tests below describe. */
let ledger: { data: unknown[] | null; error: unknown } = { data: null, error: { message: "not in this test" } };

vi.mock("./supabase.js", () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpc(...args),
    from: (table: string) => ({
      update: (values: unknown) => {
        update(table, values);
        return { eq: () => Promise.resolve({ error: null }) };
      },
      insert: (values: unknown) => {
        insert(table, values);
        return Promise.resolve({ error: null });
      },
      select: () => ({
        in: () => Promise.resolve(table === "credit_events" ? ledger : { data: [], error: null }),
        eq: () => ({
          single: () => Promise.resolve({ data: { tier: "starter", watermark_enabled: false } }),
          eq: () => ({ limit: () => Promise.resolve(table === "credit_events" ? priorConsume : { data: [], error: null }) }),
        }),
      }),
    }),
    storage: {
      from: () => ({
        upload: (...a: unknown[]) => storageUpload(...a),
        download: (...a: unknown[]) => storageDownload(...a),
      }),
    },
  },
}));

vi.mock("./logger.js", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const planFromPrompt = vi.fn();
vi.mock("./remotion/plan-from-prompt.js", () => ({
  planFromPrompt: (...a: unknown[]) => planFromPrompt(...a),
}));

const renderPlan = vi.fn();
vi.mock("./remotion/render-plan.js", () => ({
  renderPlan: (...a: unknown[]) => renderPlan(...a),
}));

const prepareVoiceover = vi.fn();
vi.mock("./remotion/voiceover.js", () => ({
  prepareVoiceover: (...a: unknown[]) => prepareVoiceover(...a),
}));

const { runGenerate } = await import("./generate.js");
const { ScenePlanError } = await import("./remotion/scene-plan.js");

const plan = {
  title: "T",
  aspect: "9:16",
  theme: "midnight",
  music: "none",
  scenes: [
    { kind: "hook", text: "Hi", seconds: 3 },
    { kind: "statement", text: "There", seconds: 4 },
  ],
};

/** Every rpc call made, as [name, args] pairs. */
const rpcCalls = () => rpc.mock.calls.map((c) => [c[0], c[1]] as [string, Record<string, unknown>]);
const called = (name: string) => rpcCalls().filter(([n]) => n === name);

beforeEach(() => {
  vi.clearAllMocks();
  priorConsume = { data: [], error: null };
  ledger = { data: null, error: { message: "not in this test" } };
  prepareVoiceover.mockImplementation(async (p: { voiceover?: unknown }) =>
    p.voiceover ? { plan: p, voiceoverPath: "/tmp/voice.mp3" } : { plan: p },
  );
  rpc.mockResolvedValue({ data: 1, error: null });
  planFromPrompt.mockResolvedValue({ plan, repaired: false });
  storageUpload.mockResolvedValue({ error: null });
  // renderPlan is stubbed, so nothing writes the output file. Create it, or
  // the job correctly fails on the "did the render actually produce a file"
  // check that exists precisely to catch that case in production.
  renderPlan.mockImplementation(async (args: { outputPath: string }) => {
    await fs.writeFile(args.outputPath, Buffer.from([0, 1, 2, 3]));
    return { outputPath: args.outputPath, durationSec: 7, width: 1080, height: 1920, missingFootage: 0 };
  });
});

const payload = { jobId: "job-1", userId: "user-1", prompt: "morning routines" };

describe("a job that works", () => {
  it("charges once and never refunds", async () => {
    await runGenerate(payload);
    expect(called("consume_credits")).toHaveLength(1);
    expect(called("grant_credits")).toHaveLength(0);
  });

  it("records the finished video", async () => {
    await runGenerate(payload);
    const clip = insert.mock.calls.find(([table]) => table === "clips");
    expect(clip).toBeDefined();
    expect(clip?.[1]).toMatchObject({ status: "ready", aspect_ratio: "9:16" });
  });

  it("finishes at 100%", async () => {
    await runGenerate(payload);
    const progresses = update.mock.calls
      .filter(([table]) => table === "video_jobs")
      .map(([, v]) => v as { status?: string; progress?: number });
    expect(progresses.at(-1)).toMatchObject({ status: "ready", progress: 100 });
  });
});

describe("a job that fails after being charged", () => {
  it("refunds exactly once", async () => {
    renderPlan.mockRejectedValue(new Error("ffmpeg exploded"));
    await expect(runGenerate(payload)).rejects.toThrow();
    expect(called("consume_credits")).toHaveLength(1);
    expect(called("grant_credits")).toHaveLength(1);
  });

  it("marks the job failed with something a person can act on", async () => {
    renderPlan.mockRejectedValue(new Error("ENOSPC: no space left on device"));
    await expect(runGenerate(payload)).rejects.toThrow();
    const failed = update.mock.calls
      .filter(([table]) => table === "video_jobs")
      .map(([, v]) => v as { status?: string; error_message?: string })
      .find((v) => v.status === "failed");
    expect(failed?.error_message).toBeTruthy();
    expect(failed?.error_message).not.toMatch(/ENOSPC|device/);
  });

  it("passes a plan failure through in the user's language", async () => {
    planFromPrompt.mockRejectedValue(
      new ScenePlanError("scenes: too few", "Try describing it in a sentence or two."),
    );
    await expect(runGenerate(payload)).rejects.toThrow();
    const failed = update.mock.calls
      .filter(([table]) => table === "video_jobs")
      .map(([, v]) => v as { status?: string; error_message?: string })
      .find((v) => v.status === "failed");
    expect(failed?.error_message).toBe("Try describing it in a sentence or two.");
  });
});

describe("a job that was never charged", () => {
  it("does not mint credits out of a failure to pay", async () => {
    // consume_credits raises P0001 when the balance is short.
    rpc.mockImplementation(async (name: string) =>
      name === "consume_credits"
        ? { data: null, error: { code: "P0001", message: "insufficient" } }
        : { data: 1, error: null },
    );

    await expect(runGenerate(payload)).rejects.toThrow(/insufficient_credits/);
    expect(called("grant_credits")).toHaveLength(0);
  });

  it("tells the person why, rather than showing an error code", async () => {
    rpc.mockImplementation(async (name: string) =>
      name === "consume_credits"
        ? { data: null, error: { code: "P0001", message: "insufficient" } }
        : { data: 1, error: null },
    );

    await expect(runGenerate(payload)).rejects.toThrow();
    const failed = update.mock.calls
      .filter(([table]) => table === "video_jobs")
      .map(([, v]) => v as { status?: string; error_message?: string })
      .find((v) => v.status === "failed");
    expect(failed?.error_message).toMatch(/out of credits/i);
    expect(failed?.error_message).not.toMatch(/P0001|insufficient_credits/);
  });
});

describe("watermark", () => {
  it("is off for a paying member", async () => {
    await runGenerate(payload);
    expect(renderPlan.mock.calls[0][0]).toMatchObject({ watermark: false });
  });
});

describe("a render that lies about succeeding", () => {
  it("fails the job and refunds, rather than throwing from a stream", async () => {
    renderPlan.mockResolvedValue({
      outputPath: "/tmp/never-written.mp4",
      durationSec: 7,
      width: 1080,
      height: 1920,
      missingFootage: 0,
    });
    await expect(runGenerate(payload)).rejects.toThrow(/produced no file/);
    expect(called("grant_credits")).toHaveLength(1);
  });
});

describe("security: attachments outside the owner's folder (night round 2026-11-29)", () => {
  const me = "11111111-1111-4111-8111-111111111111";
  const victim = "22222222-2222-4222-8222-222222222222";

  it("security: never downloads another account's upload through .. or %2e%2e", async () => {
    storageDownload.mockResolvedValue({ data: null, error: { message: "not found" } });
    await runGenerate({
      ...payload,
      userId: me,
      assetPaths: [
        `${me}/../${victim}/generate-assets/a.mp4`,
        `${me}/%2e%2e/${victim}/generate-assets/b.mp4`,
        `${me}/.%2E/${victim}/c.mp4`,
        `${victim}/generate-assets/d.mp4`,
        `${me}/generate-assets/ok.mp4`,
      ],
    });
    expect(storageDownload.mock.calls.map((c) => c[0])).toEqual([`${me}/generate-assets/ok.mp4`]);
  });

  it("security: why — the URL parser turns %2e%2e into a parent directory before the request leaves", () => {
    const u = new URL(`https://liman.example/storage/v1/object/clipforge-videos-raw/${me}/%2e%2e/${victim}/b.mp4`);
    expect(u.pathname).toBe(`/storage/v1/object/clipforge-videos-raw/${victim}/b.mp4`);
  });
});

describe("narration is priced (docs/CLIPFORGE_ECONOMICS.md)", () => {
  const voiced = { ...plan, voiceover: { text: "A short spoken line.", voice: "nova" } };
  const amounts = (name: string) => called(name).map(([, a]) => a.p_amount);

  it("without narration: charges 1 and drops a voiceover the model added", async () => {
    planFromPrompt.mockResolvedValue({ plan: voiced, repaired: false });
    await runGenerate(payload);
    expect(amounts("consume_credits")).toEqual([1]);
    expect(prepareVoiceover.mock.calls[0][0].voiceover).toBeUndefined();
    expect(planFromPrompt.mock.calls[0][0].narration).toEqual({ on: false, maxChars: 400 });
  });

  it("with narration: charges 4, speaks it, refunds nothing", async () => {
    planFromPrompt.mockResolvedValue({ plan: voiced, repaired: false });
    await runGenerate({ ...payload, narration: true });
    expect(amounts("consume_credits")).toEqual([4]);
    expect(called("grant_credits")).toHaveLength(0);
    expect(prepareVoiceover.mock.calls[0][0].voiceover.text).toBe("A short spoken line.");
  });

  it("trims a paid narration to 400 characters before it is spoken", async () => {
    const long = { ...plan, voiceover: { text: "This sentence is spoken aloud. ".repeat(40), voice: "nova" } };
    planFromPrompt.mockResolvedValue({ plan: long, repaired: false });
    await runGenerate({ ...payload, narration: true });
    expect([...prepareVoiceover.mock.calls[0][0].voiceover.text].length).toBeLessThanOrEqual(400);
  });

  it("refunds the 3 narration credits when the voice cannot be made, keeps the video", async () => {
    planFromPrompt.mockResolvedValue({ plan: voiced, repaired: false });
    prepareVoiceover.mockRejectedValue(new Error("elevenlabs down"));
    await runGenerate({ ...payload, narration: true });
    const grants = called("grant_credits");
    expect(grants).toHaveLength(1);
    expect(grants[0][1]).toMatchObject({ p_amount: 3, p_reference: "job-1:narration" });
  });

  it("refunds the 3 narration credits when the plan has no voiceover", async () => {
    await runGenerate({ ...payload, narration: true });
    expect(called("grant_credits").map(([, a]) => a.p_amount)).toEqual([3]);
  });

  it("a failed narrated job gets all 4 back, in two parts that do not clash", async () => {
    planFromPrompt.mockResolvedValue({ plan: voiced, repaired: false });
    prepareVoiceover.mockRejectedValue(new Error("elevenlabs down"));
    renderPlan.mockRejectedValue(new Error("ffmpeg exploded"));
    await expect(runGenerate({ ...payload, narration: true })).rejects.toThrow();
    const grants = called("grant_credits").map(([, a]) => [a.p_amount, a.p_reference]);
    expect(grants).toEqual([
      [3, "job-1:narration"],
      [1, "job-1"],
    ]);
  });

  it("a re-run of a job already charged refunds nothing (no minted credits)", async () => {
    priorConsume = { data: [{ id: "e1" }], error: null };
    planFromPrompt.mockResolvedValue({ plan: voiced, repaired: false });
    prepareVoiceover.mockRejectedValue(new Error("elevenlabs down"));
    renderPlan.mockRejectedValue(new Error("ffmpeg exploded"));
    await expect(runGenerate({ ...payload, narration: true })).rejects.toThrow();
    expect(called("grant_credits")).toHaveLength(0);
  });

  it("an unreadable ledger is treated as already charged: no refund", async () => {
    priorConsume = { data: null, error: { message: "boom" } };
    prepareVoiceover.mockRejectedValue(new Error("elevenlabs down"));
    await runGenerate({ ...payload, narration: true });
    expect(called("grant_credits")).toHaveLength(0);
  });

  it("out of credits for narration: the message names the price", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "insufficient" } });
    await expect(runGenerate({ ...payload, narration: true })).rejects.toThrow();
    const failed = update.mock.calls.find(([, v]) => (v as { status?: string }).status === "failed");
    expect((failed?.[1] as { error_message: string }).error_message).toContain("4 credits");
    expect(called("grant_credits")).toHaveLength(0);
  });
});

/**
 * Security round 2026-12-03 (as reviewed). "Try again" re-queues a stored row, and until migration
 * 0034 is applied a video_jobs row is its user's to write: a generate row with a 500 KB prompt went
 * to the paid planner (twice, with the repair round) before anything could fail. POST /api/generate's
 * limits are applied here too, before any credit is taken or model called, and the job fails for good
 * (UnrecoverableError: BullMQ does not retry it) with a plain message.
 */
describe("security: a generate job outside POST /api/generate's limits never reaches the planner", () => {
  it.each([
    ["a 500 KB prompt", { prompt: "p".repeat(500_000) }, /longer than 500/],
    ["a 501-character prompt", { prompt: "p".repeat(501) }, /longer than 500/],
    ["an empty prompt", { prompt: "  " }, /no description/],
    ["an aspect the route does not offer", { aspect: "4:5" }, /settings/],
    ["a theme the route does not offer", { theme: "x".repeat(10_000) }, /settings/],
    ["more than 8 attachments", { assetPaths: Array.from({ length: 9 }, (_, i) => `user-1/generate-assets/${i}.mp4`) }, /settings/],
  ])("%s: no charge, no planner call, a plain message, not retried", async (_label, over, message) => {
    const err = await runGenerate({ ...payload, ...(over as object) } as never).catch((e) => e);
    const { UnrecoverableError } = await import("bullmq");
    expect(err).toBeInstanceOf(UnrecoverableError);
    expect(planFromPrompt).not.toHaveBeenCalled();
    expect(called("consume_credits")).toHaveLength(0);
    expect(called("grant_credits")).toHaveLength(0);
    const failed = update.mock.calls.find(([, v]) => (v as { status?: string }).status === "failed");
    expect((failed?.[1] as { error_message: string }).error_message).toMatch(message);
  });

  it("a prompt of exactly 500 characters still runs, and the planner gets it trimmed", async () => {
    await runGenerate({ ...payload, prompt: ` ${"z".repeat(500)}\n` });
    expect(planFromPrompt.mock.calls[0][0]).toMatchObject({ prompt: "z".repeat(500) });
  });
});

describe("security: a failure refund never exceeds what the job still holds (security round 2026-12-03)", () => {
  it("the stuck-job reaper already refunded this job while it ran: the failure gives nothing back again", async () => {
    // Order: charged 1, the run outlived the reaper's window, reap_stuck_jobs refunded 1 (kind
    // 'refund'), then the render failed. grant_credits dedupes per (reference, kind), so the
    // 'admin_grant' refund used to come on top.
    ledger = { data: [{ kind: "consume", amount: -1 }, { kind: "refund", amount: 1 }], error: null };
    renderPlan.mockRejectedValueOnce(new Error("render crashed"));
    await expect(runGenerate(payload)).rejects.toThrow("render crashed");
    expect(called("grant_credits")).toHaveLength(0);
  });

  it("an ordinary failure still refunds what was charged", async () => {
    ledger = { data: [{ kind: "consume", amount: -1 }], error: null };
    renderPlan.mockRejectedValueOnce(new Error("render crashed"));
    await expect(runGenerate(payload)).rejects.toThrow("render crashed");
    expect(called("grant_credits").map(([, a]) => [a.p_amount, a.p_reference])).toEqual([[1, "job-1"]]);
  });
});
