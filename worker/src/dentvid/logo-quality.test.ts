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
  plate: "#C62828",
  by: "web",
  path: KEY,
};

/** A db stub: what a select of logo_quality answers, and the updates it receives. */
function fakeDb(answer: { data?: unknown; error?: { message: string } | null; throws?: boolean }, updateError: { message: string } | null = null) {
  const updates: { row: Record<string, unknown>; id: string }[] = [];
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
                return { data: answer.data ?? null, error: answer.error ?? null };
              },
            }),
          };
        },
        update(row: Record<string, unknown>) {
          return { eq: async (_c: string, id: string) => (updates.push({ row, id }), { error: updateError }) };
        },
      };
    },
  };
  return { db: db as unknown as SupabaseClient, updates };
}

describe("storedLogoQuality", () => {
  it("returns the stored quality when it describes this logo file", async () => {
    const { db } = fakeDb({ data: { logo_quality: QUALITY } });
    expect(await storedLogoQuality(db, CLINIC, KEY)).toEqual(QUALITY);
  });

  it("ignores a quality for another (older) logo file", async () => {
    const { db } = fakeDb({ data: { logo_quality: { ...QUALITY, path: KEY.replace("1600000", "1699999") } } });
    expect(await storedLogoQuality(db, CLINIC, KEY)).toBeNull();
  });

  it("before migration 0032 (no column), on a failed read or a malformed row: null, never a throw", async () => {
    expect(await storedLogoQuality(fakeDb({ error: { message: 'column "logo_quality" does not exist' } }).db, CLINIC, KEY)).toBeNull();
    expect(await storedLogoQuality(fakeDb({ throws: true }).db, CLINIC, KEY)).toBeNull();
    expect(await storedLogoQuality(fakeDb({ data: { logo_quality: { ...QUALITY, score: 500 } } }).db, CLINIC, KEY)).toBeNull();
    expect(await storedLogoQuality(fakeDb({ data: { logo_quality: "great" } }).db, CLINIC, KEY)).toBeNull();
  });
});

describe("recordLogoQuality", () => {
  const measured: LogoQuality = { ...QUALITY, by: "worker", score: 60, grade: "fair", path: undefined };

  it("stores the worker's measurement when the clinic has none for this file", async () => {
    const { db, updates } = fakeDb({});
    await recordLogoQuality(db, CLINIC, KEY, measured, null);
    expect(updates).toHaveLength(1);
    expect(updates[0].id).toBe(CLINIC);
    expect(updates[0].row.logo_quality).toMatchObject({ score: 60, by: "worker", path: KEY });
  });

  it("keeps the browser's measurement (of the file as chosen) when there is one", async () => {
    const { db, updates } = fakeDb({});
    await recordLogoQuality(db, CLINIC, KEY, measured, QUALITY);
    expect(updates).toHaveLength(0);
  });

  it("replaces one from an older pipeline, keeping the clinic's choice of original or cleaned", async () => {
    const { db, updates } = fakeDb({});
    await recordLogoQuality(db, CLINIC, KEY, measured, { ...QUALITY, v: 0 as never, mode: "original" });
    expect(updates[0].row.logo_quality).toMatchObject({ mode: "original", by: "worker" });
  });

  it("a refused or failing write never fails the job", async () => {
    const { db } = fakeDb({}, { message: 'column "logo_quality" does not exist' });
    await expect(recordLogoQuality(db, CLINIC, KEY, measured, null)).resolves.toBeUndefined();
    const broken = { from: () => ({ update: () => ({ eq: async () => Promise.reject(new Error("down")) }) }) } as unknown as SupabaseClient;
    await expect(recordLogoQuality(broken, CLINIC, KEY, measured, null)).resolves.toBeUndefined();
  });
});
