import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * POST /api/clips/:id/translate — price and ownership.
 * Voice clone was charged 5 credits but never built; it is refused now.
 */

const ME = "11111111-1111-4111-8111-111111111111";
let balance = 10;
let clipOwner = ME;
const inserted: unknown[] = [];
const queued: unknown[] = [];

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: ME } } }) } }),
  createServiceClient: () => ({
    from: (table: string) => {
      const filters: Record<string, unknown> = {};
      const chain = {
        select: () => chain,
        eq: (k: string, v: unknown) => {
          filters[k] = v;
          return chain;
        },
        single: async () => {
          if (table === "clips") {
            return filters.user_id === clipOwner
              ? { data: { id: "clip-1", user_id: clipOwner, status: "ready" }, error: null }
              : { data: null, error: { message: "not found" } };
          }
          return { data: { credits_balance: balance, tier: "starter" }, error: null };
        },
        insert: (row: unknown) => {
          inserted.push({ table, row });
          return { select: () => ({ single: async () => ({ data: { id: "der-1" }, error: null }) }) };
        },
      };
      return chain;
    },
  }),
}));
vi.mock("@/lib/queue", () => ({ derivativeQueue: { add: async (...a: unknown[]) => void queued.push(a) } }));
let limitedNext = false;
const limitKeys: string[][] = [];
vi.mock("@/lib/rate-limit-server", () => ({
  rateLimited: async (checks: { key: string }[], message: () => string) => {
    limitKeys.push(checks.map((c) => c.key));
    return limitedNext ? Response.json({ error: message() }, { status: 429 }) : null;
  },
}));

const { POST } = await import("./route");

const send = (body: Record<string, unknown>) =>
  POST(
    new Request("https://clipforge.example/api/clips/clip-1/translate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ clipId: "clip-1" }) },
  );

beforeEach(() => {
  balance = 10;
  clipOwner = ME;
  inserted.length = 0;
  queued.length = 0;
  limitedNext = false;
  limitKeys.length = 0;
});

describe("POST /api/clips/:id/translate", () => {
  it("queues a captions translation for 2 credits", async () => {
    const res = await send({ targetLanguage: "tr" });
    expect(res.status).toBe(200);
    expect(queued).toHaveLength(1);
    expect((inserted[0] as { row: { voice_clone: boolean } }).row.voice_clone).toBe(false);
  });

  it("refuses voice clone (never built) without storing or queueing anything", async () => {
    const res = await send({ targetLanguage: "tr", voiceClone: true });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("voice_clone_unavailable");
    expect(inserted).toEqual([]);
    expect(queued).toEqual([]);
  });

  it("refuses with fewer than 2 credits", async () => {
    balance = 1;
    const res = await send({ targetLanguage: "tr" });
    expect(res.status).toBe(402);
    expect(queued).toEqual([]);
  });

  it("security: refuses another account's clip", async () => {
    clipOwner = "22222222-2222-4222-8222-222222222222";
    const res = await send({ targetLanguage: "tr" });
    expect(res.status).toBe(404);
    expect(queued).toEqual([]);
  });

  it("security: braked per user (each translation is a paid model call, a failed one is refunded): 429, nothing stored or queued", async () => {
    limitedNext = true;
    const res = await send({ targetLanguage: "tr" });
    expect(res.status).toBe(429);
    expect(inserted).toEqual([]);
    expect(queued).toEqual([]);
    expect(limitKeys[0]).toEqual([`rl:cf-translate:user:${ME}`, `rl:cf-translate:userday:${ME}`]);
  });

  it("a refused request (another account's clip, too few credits) does not count against the limit", async () => {
    clipOwner = "22222222-2222-4222-8222-222222222222";
    await send({ targetLanguage: "tr" });
    balance = 1;
    clipOwner = ME;
    await send({ targetLanguage: "tr" });
    expect(limitKeys).toEqual([]);
  });
});
