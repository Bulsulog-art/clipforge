import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { activeClinicRows, clinicsToRun, deliveryWeek, dispatchWeeks, DISPATCH_SCHEDULE, isPaying, planBatch, projectedLate, validWeek, voiceSeedKey, waves, weekOf, type ClinicRow } from "./schedule.js";
import { notifyDelayChecked, notifyReady } from "./notify.js";

describe("monday dispatch", () => {
  it("uses the same Monday key as the web app", () => {
    expect(weekOf(new Date("2026-11-08T11:00:00Z"))).toBe("2026-11-02"); // Sunday
    expect(weekOf(new Date("2026-11-09T05:00:00Z"))).toBe("2026-11-09"); // Monday
  });
  it("runs only paying clinics — a trial (not paid yet) clinic never gets a week, made before or not", () => {
    const clinics = [
      { id: "a", plan: "active" },
      { id: "t1", plan: "trial" },
      { id: "t2", plan: "trial" },
      { id: "p", plan: "paused" },
      { id: "c", plan: "cancelled" },
      { id: "a2", plan: "active" },
    ];
    expect(clinicsToRun(clinics)).toEqual(["a", "a2"]);
    expect(clinicsToRun([{ id: "t", plan: "trial" }])).toEqual([]);
  });
  it("only an active plan pays for model calls", () => {
    expect(isPaying("active")).toBe(true);
    for (const p of ["trial", "paused", "cancelled", "", null, undefined]) expect(isPaying(p)).toBe(false);
  });
});

describe("the weekend batch, in waves by time zone", () => {
  // Fake clock: the Saturday 18:00 UTC dispatch before Monday 2026-11-16.
  const SAT = new Date("2026-11-14T18:00:00Z");
  const clinic = (id: string, country?: string, plan = "active"): ClinicRow => ({ id, plan, profile: country ? { country } : null });
  const clinics = [
    clinic("nyc", "US"),
    clinic("ldn", "GB"),
    clinic("tky", "JP"),
    clinic("ist", "TR"),
    clinic("ber", "DE"),
    clinic("akl", "NZ"),
    clinic("unknown"),
    clinic("trial-jp", "JP", "trial"),
  ];

  it("starts Saturday 18:00 UTC", () => {
    expect(DISPATCH_SCHEDULE).toEqual({ pattern: "0 18 * * 6", tz: "UTC" });
  });

  it("is for the coming Monday from the dispatch on, this Monday before it", () => {
    expect(deliveryWeek(SAT)).toBe("2026-11-16");
    expect(deliveryWeek(new Date("2026-11-14T17:59:59Z"))).toBe("2026-11-09");
    expect(deliveryWeek(new Date("2026-11-16T05:00:00Z"))).toBe("2026-11-16");
    expect(deliveryWeek(new Date("2026-11-20T12:00:00Z"))).toBe("2026-11-16");
    expect(validWeek("2026-11-16")).toBe("2026-11-16");
    for (const bad of [undefined, "", "2026-13-45", "next week", 20261116]) expect(validWeek(bad)).toBeUndefined();
  });

  it("runs the earliest Monday morning first: Auckland, Tokyo, Istanbul, Berlin, London (and unknown → UTC), New York", () => {
    const batch = planBatch(clinics, "2026-11-16", SAT);
    expect(batch.map((b) => b.clinicId)).toEqual(["akl", "tky", "ist", "ber", "ldn", "unknown", "nyc"]);
    // Priority = 100 + hours from the dispatch to that clinic's Monday 07:00.
    expect(batch.map((b) => b.priority)).toEqual([124, 128, 134, 136, 137, 137, 142]);
    expect(batch[0].deadline.toISOString()).toBe("2026-11-15T18:00:00.000Z");
    expect(waves(batch).map((w) => `${w.tz}:${w.clinics}`)).toEqual([
      "Pacific/Auckland:1",
      "Asia/Tokyo:1",
      "Europe/Istanbul:1",
      "Europe/Berlin:1",
      "Europe/London:1",
      "UTC:1",
      "America/New_York:1",
    ]);
  });

  it("queues every paying clinic's week stamped with the coming Monday, flagged as batch, ordered by deadline", async () => {
    const db = pagedDb(clinics);
    const add = vi.fn(async () => ({}));
    expect(await dispatchWeeks(db as never, { add } as never, SAT)).toBe(7);
    const calls = add.mock.calls as unknown as [string, { clinicId: string; week: string; batch: boolean }, { jobId: string; priority: number }][];
    expect(calls.every(([name, data, opts]) => name === "week" && data.week === "2026-11-16" && data.batch === true && opts.jobId === `week:${data.clinicId}:2026-11-16`)).toBe(true);
    expect(calls.find(([, d]) => d.clinicId === "tky")![2].priority).toBeLessThan(calls.find(([, d]) => d.clinicId === "nyc")![2].priority);
  });

  it("reads every active clinic past the server's 1000-row cap — none is silently left without a week", async () => {
    const many: ClinicRow[] = Array.from({ length: 2345 }, (_, i) => ({ id: `c${String(i).padStart(5, "0")}`, plan: i % 10 === 0 ? "trial" : "active" }));
    const db = pagedDb(many, 1000);
    const rows = await activeClinicRows(db as never);
    expect(rows.length).toBe(many.filter((c) => c.plan === "active").length);
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
    const add = vi.fn(async () => ({}));
    expect(await dispatchWeeks(db as never, { add } as never, SAT)).toBe(rows.length);
  });

  it("a database error stops the dispatch loudly (the job fails and is retried / watched), never a silent zero", async () => {
    const db = { from: () => ({ select: () => ({ eq: () => ({ order: () => ({ range: async () => ({ data: null, error: { message: "fetch failed" } }) }) }) }) }) };
    await expect(dispatchWeeks(db as never, { add: vi.fn() } as never, SAT)).rejects.toThrow(/dispatch: active clinics: fetch failed/);
  });

  it("projects which clinics would miss their morning at a given speed — the signal to add a render server", () => {
    const batch = planBatch([clinic("a1", "NZ"), clinic("a2", "NZ"), clinic("b", "GB")], "2026-11-16", SAT);
    // 13 h a week: the second Auckland clinic finishes 26 h in (deadline 24 h), London 39 h in (deadline 37 h).
    expect(projectedLate(batch, 13 * 60, SAT)).toEqual(["a2", "b"]);
    expect(projectedLate(batch, 13 * 60, SAT, 2)).toEqual([]);
    expect(projectedLate(batch, 9, SAT)).toEqual([]);
  });
});

describe("notifyReady", () => {
  it("posts to the app with the internal token and reports whether mail went out", async () => {
    process.env.WORKER_INTERNAL_TOKEN = "tok";
    const f = vi.fn(async () => new Response(JSON.stringify({ sent: true }), { status: 200 }));
    expect(await notifyReady("c1", "week", { ready: 4, flagged: 1 }, f as unknown as typeof fetch)).toBe(true);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://dentvideo.com/api/internal/dentvideo/notify");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body as string)).toEqual({ clinicId: "c1", kind: "week", ready: 4, flagged: 1 });
  });
  it("never throws", async () => {
    const f = vi.fn(async () => { throw new Error("down"); });
    expect(await notifyReady("c1", "week", { ready: 1, flagged: 0 }, f as unknown as typeof fetch)).toBe(false);
  });
});

describe("notifyDelayChecked: the clinic's 'running late' email, through the web app", () => {
  const res = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  const Q = { queued: true };
  it("posts kind 'late' (or 'first-late') with the week and whether it is queued to the internal notify route, with the internal token", async () => {
    process.env.WORKER_INTERNAL_TOKEN = "tok";
    const f = vi.fn(async () => res(200, { sent: true }));
    expect(await notifyDelayChecked("c1", "2026-11-16", "late", Q, f as unknown as typeof fetch)).toEqual({ sent: true, retry: false, reason: "sent" });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://dentvideo.com/api/internal/dentvideo/notify");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body as string)).toEqual({ clinicId: "c1", kind: "late", week: "2026-11-16", queued: true });
    await notifyDelayChecked("c1", "2026-11-09", "first-late", { queued: false }, f as unknown as typeof fetch);
    expect(JSON.parse((f.mock.calls[1] as unknown as [string, RequestInit])[1].body as string)).toEqual({ clinicId: "c1", kind: "first-late", week: "2026-11-09", queued: false });
  });
  it("never throws: a network error, a 5xx or a provider failure is a retryable outcome", async () => {
    process.env.WORKER_INTERNAL_TOKEN = "tok";
    const down = vi.fn(async () => {
      throw new Error("fetch failed");
    });
    await expect(notifyDelayChecked("c1", "2026-11-16", "late", Q, down as unknown as typeof fetch)).resolves.toMatchObject({ sent: false, retry: true });
    expect(await notifyDelayChecked("c1", "2026-11-16", "late", Q, (async () => res(503, {})) as unknown as typeof fetch)).toMatchObject({ sent: false, retry: true });
    expect(await notifyDelayChecked("c1", "2026-11-16", "late", Q, (async () => res(200, { sent: false })) as unknown as typeof fetch)).toMatchObject({ sent: false, retry: true });
    const garbled = (async () => new Response("<html>", { status: 502 })) as unknown as typeof fetch;
    expect(await notifyDelayChecked("c1", "2026-11-16", "late", Q, garbled)).toMatchObject({ sent: false, retry: true });
  });
  it("the web app's decisions are final (test account, no address, no longer getting weeks, the week already arrived, unknown clinic)", async () => {
    process.env.WORKER_INTERNAL_TOKEN = "tok";
    for (const reason of ["test account", "no email", "not active", "already delivered"]) {
      expect(await notifyDelayChecked("c1", "2026-11-16", "late", Q, (async () => res(200, { sent: false, reason })) as unknown as typeof fetch)).toEqual({ sent: false, retry: false, reason });
    }
    expect(await notifyDelayChecked("c1", "2026-11-16", "late", Q, (async () => res(404, { error: "no clinic" })) as unknown as typeof fetch)).toMatchObject({ sent: false, retry: false });
  });
  it("without the internal token nothing is sent and nothing is fetched", async () => {
    delete process.env.WORKER_INTERNAL_TOKEN;
    const f = vi.fn();
    expect(await notifyDelayChecked("c1", "2026-11-16", "late", Q, f as unknown as typeof fetch)).toEqual({ sent: false, retry: false, reason: "no WORKER_INTERNAL_TOKEN" });
    expect(f).not.toHaveBeenCalled();
  });
});

/** supabase-js's select().eq().order().range(), with a server row cap like PostgREST's db-max-rows. */
function pagedDb(rows: ClinicRow[], cap = 1000) {
  return {
    from: () => ({
      select: () => ({
        eq: (_col: string, v: string) => ({
          order: () => ({
            range: async (a: number, b: number) => {
              const all = rows.filter((r) => r.plan === v).sort((x, y) => x.id.localeCompare(y.id));
              return { data: all.slice(a, Math.min(b + 1, a + cap)), error: null };
            },
          }),
        }),
      }),
    }),
  };
}

describe("voiceSeedKey: one seed for a clinic's week, on every narration path", () => {
  it("a valid week gives the clinic|week key; no week or a bad one gives none", () => {
    expect(voiceSeedKey("c1", "2026-12-07")).toBe("c1|2026-12-07");
    expect(voiceSeedKey("c1", null)).toBeUndefined();
    expect(voiceSeedKey("c1", undefined)).toBeUndefined();
    expect(voiceSeedKey("c1", "2026-13-45")).toBeUndefined();
    expect(voiceSeedKey("c1", "next week")).toBeUndefined();
  });

  it("the week render, the restyle and the change request (rewritten or only re-voiced) all pass the video's original week", () => {
    const src = readFileSync(new URL("./jobs.ts", import.meta.url), "utf8");
    const calls = src.match(/clinicVoice\([^\n]*\)/g) ?? [];
    expect(calls).toHaveLength(4);
    expect(calls[0]).toContain("voiceSeedKey(clinicId, week)");
    expect(calls[1]).toContain("voiceSeedKey(clinicId, item.week_of");
    expect(calls[2]).toContain("voiceSeedKey(req.clinic_id, item.week_of)");
    // A change with only "Other voice" / "Different photos" re-voices the stored script (revoiceChange).
    expect(calls[3]).toContain("voiceSeedKey(req.clinic_id, item.week_of)");
    // Both later paths read the item's week_of from the database.
    expect(src.match(/select\([^)]*week_of/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });
});
