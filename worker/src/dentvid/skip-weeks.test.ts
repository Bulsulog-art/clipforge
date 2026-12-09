import { describe, expect, it, vi } from "vitest";
import { memoryLiman } from "./memory-liman.js";
import { skippedAmong, skippedClinics, skippedClinicsOrNone, weekSkipped } from "./skip-weeks.js";
import { dispatchWeeks, deliveryWeek } from "./schedule.js";

/**
 * Skip a week (0044_dentvid_skip_weeks.sql): a clinic that asked for no videos
 * in a week gets no job, the watchdog and the delivery check do not count it
 * as late, and a database without the table behaves as before.
 */

const A = "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d";
const B = "9a9a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d";
const SAT = new Date("2026-12-12T18:00:00Z");
const WEEK = deliveryWeek(SAT);

function db(skips: { clinic_id: string; week_of: string }[]) {
  const liman = memoryLiman();
  liman.tables.set("dentvid_clinics", [
    { id: A, owner_id: "o-a", plan: "active", profile: { country: "DE" } },
    { id: B, owner_id: "o-b", plan: "active", profile: { country: "DE" } },
  ]);
  liman.tables.set("dentvid_skip_weeks", skips);
  return liman;
}

const failing = (message: string, code?: string) =>
  ({ from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ limit: async () => ({ data: null, error: { message, code } }) }), order: () => ({ range: async () => ({ data: null, error: { message, code } }) }) }) }) }) }) as never;

describe("reading the skipped weeks", () => {
  it("is per clinic and per week", async () => {
    const liman = db([{ clinic_id: A, week_of: WEEK }]);
    expect(await weekSkipped(liman as never, A, WEEK)).toBe(true);
    expect(await weekSkipped(liman as never, B, WEEK)).toBe(false);
    expect(await weekSkipped(liman as never, A, "2026-12-21")).toBe(false);
    expect([...(await skippedClinics(liman as never, WEEK))]).toEqual([A]);
    expect([...(await skippedAmong(liman as never, [A, B], WEEK))]).toEqual([A]);
    expect((await skippedAmong(liman as never, [B], WEEK)).size).toBe(0);
  });

  it("a database without the table (0044 not applied) skips nobody", async () => {
    const missing = failing('relation "public.dentvid_skip_weeks" does not exist', "42P01");
    expect(await weekSkipped(missing, A, WEEK)).toBe(false);
    expect((await skippedClinics(missing, WEEK)).size).toBe(0);
  });

  it("an unreadable table is not 'not skipped' for the week job: it fails so the job is retried, never made by mistake", async () => {
    const down = failing("connection refused");
    await expect(weekSkipped(down, A, WEEK)).rejects.toThrow(/skip/i);
    await expect(skippedClinics(down, WEEK)).rejects.toThrow();
    expect((await skippedClinicsOrNone(down, WEEK)).size).toBe(0);
  });
});

describe("the weekly dispatch", () => {
  it("queues no week for a clinic that skipped it, and still queues everyone else", async () => {
    const add = vi.fn(async () => ({}));
    const n = await dispatchWeeks(db([{ clinic_id: A, week_of: WEEK }]) as never, { add } as never, SAT, null, 1, { alertOnce: async () => "sent" as never, env: {} });
    expect(n).toBe(1);
    expect(add.mock.calls.map((c) => (c as unknown as [string, { clinicId: string }])[1].clinicId)).toEqual([B]);
  });

  it("a skip of another week changes nothing", async () => {
    const add = vi.fn(async () => ({}));
    expect(await dispatchWeeks(db([{ clinic_id: A, week_of: "2027-01-04" }]) as never, { add } as never, SAT, null, 1, { alertOnce: async () => "sent" as never, env: {} })).toBe(2);
  });
});
