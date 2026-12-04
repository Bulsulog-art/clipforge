import { describe, expect, it, vi } from "vitest";

/**
 * POST /api/clips/:id/translate against the REAL limits (LIMITS, rateLimited, checkAll); only Redis is
 * an in-memory stand-in. Security round 2026-12-03, re-review 2: the hourly limit was 20, so a person
 * translating one clips job (up to 12 clips, worker/src/pipeline.ts maxClips) into two languages, one
 * tap per clip and language, was refused at tap 21, and the iPhone app showed that 429 as an unreadable
 * network error. 40 an hour fits that; the day cap (60) still stops a loop.
 */

const ME = "11111111-1111-4111-8111-111111111111";
vi.mock("ioredis", () => {
  class FakeRedis {
    status = "ready";
    m = new Map<string, number>();
    on() {
      return this;
    }
    once() {
      return this;
    }
    async get(k: string) {
      return this.m.has(k) ? String(this.m.get(k)) : null;
    }
    multi() {
      let key = "";
      const c = {
        incr: (k: string) => ((key = k), c),
        expire: () => c,
        exec: async () => {
          const n = (this.m.get(key) ?? 0) + 1;
          this.m.set(key, n);
          return [
            [null, n],
            [null, 1],
          ];
        },
      };
      return c;
    }
  }
  return { default: FakeRedis };
});
const inserted: unknown[] = [];
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: ME } } }) } }),
  createServiceClient: () => ({
    from: (table: string) => {
      const f: Record<string, unknown> = {};
      const chain = {
        select: () => chain,
        eq: (k: string, v: unknown) => ((f[k] = v), chain),
        single: async () =>
          table === "clips"
            ? { data: { id: f.id ?? "clip", user_id: ME, status: "ready" }, error: null }
            : { data: { credits_balance: 1000, tier: "starter" }, error: null },
        insert: (row: unknown) => {
          inserted.push(row);
          return { select: () => ({ single: async () => ({ data: { id: `der-${inserted.length}` }, error: null }) }) };
        },
      };
      return chain;
    },
  }),
}));
const queued: unknown[] = [];
vi.mock("@/lib/queue", () => ({ derivativeQueue: { add: async (...a: unknown[]) => void queued.push(a) } }));

process.env.REDIS_URL = "redis://in-memory";
const { POST } = await import("./route");
const { LIMITS } = await import("@/lib/rate-limit");

const tap = (clip: number, lang: string) =>
  POST(
    new Request(`https://clipforge.example/api/clips/clip-${clip}/translate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targetLanguage: lang }),
    }),
    { params: Promise.resolve({ clipId: `clip-${clip}` }) },
  );

describe("translate limits, as a person meets them", () => {
  it("one job's 12 clips into 2 languages (24 taps) all go through; the hourly cap still refuses tap 41, readably, before anything is stored", async () => {
    expect(LIMITS.translateUser).toEqual({ limit: 40, windowSec: 3600 });
    expect(LIMITS.translateUserDay).toEqual({ limit: 60, windowSec: 86400 });

    const statuses: number[] = [];
    for (let clip = 1; clip <= 12; clip++) for (const lang of ["tr", "de"]) statuses.push((await tap(clip, lang)).status);
    expect(statuses).toEqual(Array(24).fill(200));
    expect(queued).toHaveLength(24);

    for (let i = 25; i <= 40; i++) expect((await tap(i, "fr")).status).toBe(200);
    const refused = await tap(41, "fr");
    expect(refused.status).toBe(429);
    expect((await refused.json()).error).toBe("Too many translations for now. Try again in a while.");
    expect(inserted).toHaveLength(40);
    expect(queued).toHaveLength(40);
  });
});
