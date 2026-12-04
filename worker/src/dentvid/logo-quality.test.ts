import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { recordLogoQuality, storedLogoQuality } from "./logo-quality.js";
import { LOGO_PIPELINE_VERSION, type LogoQuality } from "../remotion/logo-normalise.js";

const CLINIC = "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d";
const KEY = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e/logo-1731081600000.png";

const QUALITY: LogoQuality = {
  v: LOGO_PIPELINE_VERSION,
  score: 72,
  grade: "good",
  reasons: ["low-resolution"],
  fixes: ["background-removed", "trimmed"],
  mode: "cleaned",
  background: "solid",
  source: { width: 320, height: 120 },
  legibility: 5.1,
  edgeWidth: 1.4,
  layout: "wide",
  treatment: "dark",
  plate: "#C62828",
  by: "web",
  path: KEY,
};

/** A db stub: what a select of logo_quality answers, and the (filtered) updates it receives. */
function fakeDb(answer: { data?: unknown; error?: { message: string } | null; throws?: boolean }, updateError: { message: string } | null = null) {
  const updates: { row: Record<string, unknown>; filters: string[] }[] = [];
  const db = {
    from(table: string) {
      expect(table).toBe("dentvid_clinics");
      return {
        select(cols: string) {
          expect(cols).toBe("logo_quality");
          return {
            eq: (_c: string, id: string) => ({
              maybeSingle: async () => {
                expect(id).toBe(CLINIC);
                if (answer.throws) throw new Error("network");
                return { data: answer.data === undefined ? null : answer.data, error: answer.error ?? null };
              },
            }),
          };
        },
        update(row: Record<string, unknown>) {
          const u = { row, filters: [] as string[] };
          updates.push(u);
          const chain = {
            eq: (c: string, v: string) => (u.filters.push(`${c}=${v}`), chain),
            or: async (f: string) => (u.filters.push(`or:${f}`), { error: updateError }),
          };
          return chain;
        },
      };
    },
  };
  return { db: db as unknown as SupabaseClient, updates };
}

describe("storedLogoQuality: fresh, none or unknown", () => {
  it("fresh: a quality that describes this very file", async () => {
    const r = await storedLogoQuality(fakeDb({ data: { logo_quality: QUALITY } }).db, CLINIC, KEY);
    expect(r).toMatchObject({ state: "fresh", quality: { mode: "cleaned", treatment: "dark", plate: "#C62828" } });
  });

  it("fresh even when a newer pipeline wrote reasons or keys this code does not know (forward compatible)", async () => {
    const r = await storedLogoQuality(fakeDb({ data: { logo_quality: { ...QUALITY, v: 2, reasons: ["low-resolution", "new-reason"], extra: { a: 1 } } } }).db, CLINIC, KEY);
    expect(r.state).toBe("fresh");
    if (r.state === "fresh") expect(r.quality.reasons).toEqual(["low-resolution"]);
  });

  it("none: no quality yet, or one of an older logo file", async () => {
    expect(await storedLogoQuality(fakeDb({ data: { logo_quality: null } }).db, CLINIC, KEY)).toEqual({ state: "none" });
    expect(await storedLogoQuality(fakeDb({ data: { logo_quality: { ...QUALITY, path: KEY.replace("1600000", "1699999") } } }).db, CLINIC, KEY)).toEqual({ state: "none" });
  });

  it("unknown (never a guess): before 0032, a failed read, a thrown error, a value it cannot parse", async () => {
    expect((await storedLogoQuality(fakeDb({ error: { message: 'column "logo_quality" does not exist' } }).db, CLINIC, KEY)).state).toBe("unknown");
    expect((await storedLogoQuality(fakeDb({ throws: true }).db, CLINIC, KEY)).state).toBe("unknown");
    expect((await storedLogoQuality(fakeDb({ data: { logo_quality: { ...QUALITY, score: 500 } } }).db, CLINIC, KEY)).state).toBe("unknown");
    expect((await storedLogoQuality(fakeDb({ data: { logo_quality: "great" } }).db, CLINIC, KEY)).state).toBe("unknown");
    expect((await storedLogoQuality(fakeDb({ data: null }).db, CLINIC, KEY)).state).toBe("unknown");
  });
});

describe("recordLogoQuality", () => {
  const measured: LogoQuality = { ...QUALITY, by: "worker", score: 60, grade: "fair", path: undefined };

  it("stores the worker's measurement only when the row has none, conditionally on this logo and no quality for it", async () => {
    const { db, updates } = fakeDb({});
    await recordLogoQuality(db, CLINIC, KEY, measured, { state: "none" });
    expect(updates).toHaveLength(1);
    expect(updates[0].row.logo_quality).toMatchObject({ score: 60, by: "worker", path: KEY, mode: "cleaned" });
    expect(updates[0].filters).toEqual([`id=${CLINIC}`, `logo_path=${KEY}`, `or:logo_quality.is.null,logo_quality->>path.neq."${KEY}"`]);
  });

  it("never writes over a fresh quality (the clinic's choice), nor after a read that failed", async () => {
    const { db, updates } = fakeDb({});
    await recordLogoQuality(db, CLINIC, KEY, measured, { state: "fresh", quality: { ...QUALITY, mode: "original" } });
    await recordLogoQuality(db, CLINIC, KEY, measured, { state: "unknown", reason: "column missing" });
    expect(updates).toHaveLength(0);
  });

  it("a refused or failing write never fails the job", async () => {
    const { db } = fakeDb({}, { message: 'column "logo_quality" does not exist' });
    await expect(recordLogoQuality(db, CLINIC, KEY, measured, { state: "none" })).resolves.toBeUndefined();
    const broken = { from: () => ({ update: () => ({ eq: () => ({ eq: () => ({ or: async () => Promise.reject(new Error("down")) }) }) }) }) } as unknown as SupabaseClient;
    await expect(recordLogoQuality(broken, CLINIC, KEY, measured, { state: "none" })).resolves.toBeUndefined();
  });
});

describe("stale: the worker's own measurement by an older pipeline is measured again (KM-100)", () => {
  // The paid test week's photographed print, as pipeline 1 stored it.
  const OLD: LogoQuality = { ...QUALITY, v: LOGO_PIPELINE_VERSION - 1, by: "worker", score: 92, grade: "great", background: "complex", fixes: [], treatment: "none", plate: undefined };
  const NOW: LogoQuality = { ...QUALITY, by: "worker", score: 70, grade: "good", reasons: ["photo"], background: "photo", treatment: "light", plate: undefined, path: undefined };

  /** A db stub whose update chain is awaitable after any filter (as supabase-js is). */
  function db(answer: unknown, updateError: { message: string } | null = null) {
    const updates: { row: Record<string, unknown>; filters: string[] }[] = [];
    const client = {
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { logo_quality: answer }, error: null }) }) }),
        update(row: Record<string, unknown>) {
          const u = { row, filters: [] as string[] };
          updates.push(u);
          const chain = {
            eq: (c: string, v: string) => (u.filters.push(`${c}=${v}`), chain),
            or: (f: string) => (u.filters.push(`or:${f}`), chain),
            then: (ok: (r: { error: unknown }) => unknown) => Promise.resolve({ error: updateError }).then(ok),
          };
          return chain;
        },
      }),
    };
    return { client: client as unknown as SupabaseClient, updates };
  }

  it("reads as stale only for the worker's own cleaned measurement of this file, by an older version", async () => {
    expect((await storedLogoQuality(db(OLD).client, CLINIC, KEY)).state).toBe("stale");
    // The web's quality (the clinic's choice in the browser), at any version: fresh.
    expect((await storedLogoQuality(db({ ...OLD, by: "web" }).client, CLINIC, KEY)).state).toBe("fresh");
    // The clinic chose its original: fresh, whoever measured it.
    expect((await storedLogoQuality(db({ ...OLD, mode: "original" }).client, CLINIC, KEY)).state).toBe("fresh");
    // This version's own: fresh.
    expect((await storedLogoQuality(db({ ...OLD, v: LOGO_PIPELINE_VERSION }).client, CLINIC, KEY)).state).toBe("fresh");
    // An older file's: none, as before.
    expect((await storedLogoQuality(db({ ...OLD, path: KEY.replace("1600000", "1699999") }).client, CLINIC, KEY)).state).toBe("none");
  });

  it("replaces it, conditionally on exactly the stale quality that was read", async () => {
    const { client, updates } = db(OLD);
    const stored = await storedLogoQuality(client, CLINIC, KEY);
    await recordLogoQuality(client, CLINIC, KEY, NOW, stored);
    expect(updates).toHaveLength(1);
    expect(updates[0].row.logo_quality).toMatchObject({ v: LOGO_PIPELINE_VERSION, score: 70, grade: "good", by: "worker", path: KEY, mode: "cleaned" });
    expect(updates[0].filters).toEqual([
      `id=${CLINIC}`,
      `logo_path=${KEY}`,
      "logo_quality->>by=worker",
      "logo_quality->>mode=cleaned",
      `logo_quality->>path=${KEY}`,
      `logo_quality->>v=${LOGO_PIPELINE_VERSION - 1}`,
    ]);
  });

  it("refuses: a browser-cleaned (marked) file, a measurement in mode original, one no newer than the stored, a fresh web quality", async () => {
    const { client, updates } = db(OLD);
    const stale = await storedLogoQuality(client, CLINIC, KEY);
    expect(stale.state).toBe("stale");
    await recordLogoQuality(client, CLINIC, KEY, NOW, stale, { marked: true });
    await recordLogoQuality(client, CLINIC, KEY, { ...NOW, mode: "original" }, stale);
    await recordLogoQuality(client, CLINIC, KEY, { ...NOW, v: LOGO_PIPELINE_VERSION - 1 }, stale);
    const web = await storedLogoQuality(db({ ...OLD, by: "web" }).client, CLINIC, KEY);
    await recordLogoQuality(client, CLINIC, KEY, NOW, web);
    expect(updates).toHaveLength(0);
  });

  it("leaves it alone when the new measurement agrees on everything but v (review round 4)", async () => {
    const { client, updates } = db(OLD);
    const stale = await storedLogoQuality(client, CLINIC, KEY);
    await recordLogoQuality(client, CLINIC, KEY, { ...OLD, v: LOGO_PIPELINE_VERSION, path: undefined }, stale);
    expect(updates).toHaveLength(0);
    // A different brand alone is a different measurement.
    await recordLogoQuality(client, CLINIC, KEY, { ...OLD, v: LOGO_PIPELINE_VERSION, path: undefined, brand: "#0F7590" }, stale);
    expect(updates).toHaveLength(1);
  });

  it("a refused or failing replacement never fails the job", async () => {
    const { client } = db(OLD, { message: "permission denied" });
    const stale = await storedLogoQuality(client, CLINIC, KEY);
    await expect(recordLogoQuality(client, CLINIC, KEY, NOW, stale)).resolves.toBeUndefined();
  });
});
