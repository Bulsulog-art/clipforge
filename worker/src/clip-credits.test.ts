import { beforeEach, describe, expect, it, vi } from "vitest";
import { UnrecoverableError } from "bullmq";

// CF-COST-1 / CF-FR-8: one charge per run, refunded at most once, and a job
// the queue gave up on (stalled, killed worker) is failed and refunded.

const s = {
  ledger: [] as Array<{ reference: string | null; kind: string; amount: number }>,
  ledgerError: null as { message: string } | null,
  grantError: null as { message: string } | null,
  marked: [{ id: "job-1" }] as unknown[],
};
const rpc = vi.fn();
const updates: Array<Record<string, unknown>> = [];
const statusFilters: unknown[] = [];

vi.mock("./supabase.js", () => ({
  supabase: {
    rpc: async (...a: unknown[]) => (rpc(...a), { error: s.grantError }),
    from: (table: string) => {
      const q: Record<string, unknown> = {
        select: () => q,
        eq: () => q,
        like: () => q,
        order: () => q,
        in: (_c: string, v: unknown) => (statusFilters.push(v), q),
        update: (v: Record<string, unknown>) => (updates.push(v), q),
        then: (r: (v: unknown) => void) =>
          r(table === "credit_events" ? { data: s.ledger, error: s.ledgerError } : { data: s.marked, error: null }),
      };
      return q;
    },
  },
}));
vi.mock("./logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const { planCharge, openCharges, readJobLedger, refundOpenCharges } = await import("./clip-credits.js");
const { handleFailedClipJob, isFinalFailure, INTERRUPTED_MESSAGE } = await import("./clip-job-failure.js");

const consume = (reference: string, amount = 1) => ({ reference, kind: "consume", amount: -amount });
const refund = (reference: string, amount = 1) => ({ reference, kind: "admin_grant", amount });

beforeEach(() => {
  vi.clearAllMocks();
  updates.length = 0;
  statusFilters.length = 0;
  Object.assign(s, { ledger: [], ledgerError: null, grantError: null, marked: [{ id: "job-1" }] });
});

describe("planCharge", () => {
  it("first run charges under the job id", () => {
    expect(planCharge([], "job-1")).toEqual({ reference: "job-1", held: false });
  });
  it("an open charge is held (a BullMQ retry of the same run)", () => {
    expect(planCharge([consume("job-1")], "job-1")).toEqual({ reference: "job-1", held: true });
  });
  it("after a refund the next run is :run2, then :run3", () => {
    expect(planCharge([consume("job-1"), refund("job-1")], "job-1")).toEqual({ reference: "job-1:run2", held: false });
    expect(
      planCharge([consume("job-1"), refund("job-1"), consume("job-1:run2"), refund("job-1:run2")], "job-1"),
    ).toEqual({ reference: "job-1:run3", held: false });
  });
  it("the long-source extra and other jobs' rows never count as a run charge", () => {
    expect(planCharge([consume("job-1:length", 2), consume("job-10")], "job-1")).toEqual({ reference: "job-1", held: false });
  });
});

describe("openCharges", () => {
  it("lists unrefunded charges with their credits, including the long-source extra", () => {
    expect(openCharges([consume("job-1"), consume("job-1:length", 2)])).toEqual([
      ["job-1", 1],
      ["job-1:length", 2],
    ]);
  });
  it("a refunded charge is no longer open", () => {
    expect(openCharges([consume("job-1"), refund("job-1"), consume("job-1:run2")])).toEqual([["job-1:run2", 1]]);
  });
});

describe("readJobLedger", () => {
  it("keeps only this job's own references", async () => {
    s.ledger = [consume("job-1"), consume("job-10"), consume("job-1:run2"), consume("job-1:length"), { reference: null, kind: "consume", amount: -1 }];
    expect((await readJobLedger("user-1", "job-1")).map((r) => r.reference)).toEqual(["job-1", "job-1:run2", "job-1:length"]);
  });
  it("throws when the ledger cannot be read", async () => {
    s.ledgerError = { message: "timeout" };
    await expect(readJobLedger("user-1", "job-1")).rejects.toThrow(/ledger unreadable/);
  });
});

describe("refundOpenCharges", () => {
  it("refunds each open charge to the job's user under its own reference", async () => {
    s.ledger = [consume("job-1"), consume("job-1:length", 2)];
    expect(await refundOpenCharges("user-1", "job-1", "r")).toBe(3);
    expect(rpc.mock.calls.map((c) => [c[0], (c[1] as Record<string, unknown>).p_user_id, (c[1] as Record<string, unknown>).p_reference, (c[1] as Record<string, unknown>).p_amount])).toEqual([
      ["grant_credits", "user-1", "job-1", 1],
      ["grant_credits", "user-1", "job-1:length", 2],
    ]);
  });
  it("refunds nothing that is already refunded", async () => {
    s.ledger = [consume("job-1"), refund("job-1")];
    expect(await refundOpenCharges("user-1", "job-1", "r")).toBe(0);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("a failed grant is not counted", async () => {
    s.ledger = [consume("job-1")];
    s.grantError = { message: "down" };
    expect(await refundOpenCharges("user-1", "job-1", "r")).toBe(0);
  });
});

describe("handleFailedClipJob", () => {
  const job = (attemptsMade: number, attempts = 3) => ({ data: { jobId: "job-1", userId: "user-1" }, attemptsMade, opts: { attempts } });

  it("a stalled job: marked failed (only from a running status) and its open charge refunded once", async () => {
    s.ledger = [consume("job-1")];
    await handleFailedClipJob(job(1), new Error("job stalled more than allowable limit"));
    expect(updates).toEqual([expect.objectContaining({ status: "failed", error_message: INTERRUPTED_MESSAGE })]);
    expect(statusFilters).toEqual([["queued", "transcribing", "scoring", "rendering"]]);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("after the pipeline already refunded: nothing is paid again", async () => {
    s.ledger = [consume("job-1"), refund("job-1")];
    await handleFailedClipJob(job(3), new Error("x"));
    expect(rpc).not.toHaveBeenCalled();
  });

  it("an interim failure (BullMQ will retry) changes nothing", async () => {
    s.ledger = [consume("job-1")];
    await handleFailedClipJob(job(1), new Error("ffmpeg"));
    expect(updates).toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("an unreadable ledger is logged, not thrown", async () => {
    s.ledgerError = { message: "timeout" };
    await expect(handleFailedClipJob(job(3), new Error("x"))).resolves.toBeUndefined();
  });

  it("isFinalFailure: stalled, unrecoverable, or attempts used up", () => {
    expect(isFinalFailure(job(1), new Error("job stalled"))).toBe(true);
    expect(isFinalFailure(job(1), new UnrecoverableError("x"))).toBe(true);
    expect(isFinalFailure(job(3), new Error("x"))).toBe(true);
    expect(isFinalFailure(job(1), new Error("x"))).toBe(false);
  });

  it("a job without ids is ignored", async () => {
    await handleFailedClipJob({ data: {}, attemptsMade: 3, opts: {} }, new Error("x"));
    expect(updates).toEqual([]);
  });
});
