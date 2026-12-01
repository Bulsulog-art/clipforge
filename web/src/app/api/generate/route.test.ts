import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * POST /api/generate — attachments (security round 2026-11-29, night).
 *
 * The worker downloads every attachment path with the service role
 * (worker/src/generate.ts). The route only checked the `<uid>/` prefix, so
 * `<me>/../<victim>/generate-assets/x.mp4` (or `%2e%2e`, which the URL parser
 * turns into `..`) was accepted, queued, and the victim's private upload
 * ended up in the attacker's video.
 */

const ME = "11111111-1111-4111-8111-111111111111";
const VICTIM = "22222222-2222-4222-8222-222222222222";

let balance = 5;
const inserted: unknown[] = [];
const queued: unknown[] = [];

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: ME } } }) } }),
  createServiceClient: () => ({
    from: (table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { tier: "starter", credits_balance: balance } }) }) }),
      insert: (row: unknown) => {
        inserted.push({ table, row });
        return { select: () => ({ single: async () => ({ data: { id: "job-1" }, error: null }) }) };
      },
      update: () => ({ eq: async () => ({ error: null }) }),
    }),
  }),
}));
vi.mock("@/lib/queue", () => ({ generateQueue: { add: async (...a: unknown[]) => void queued.push(a) } }));

const { POST } = await import("./route");

const post = (assetPaths: string[]) =>
  POST(new Request("https://clipforge.example/api/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ prompt: "a morning routine", assetPaths }) }));

beforeEach(() => {
  balance = 5;
  inserted.length = 0;
  queued.length = 0;
});

describe("POST /api/generate attachments", () => {
  it("queues the caller's own uploads", async () => {
    const res = await post([`${ME}/generate-assets/0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d.mp4`]);
    expect(res.status).toBe(202);
    expect(queued).toHaveLength(1);
  });

  it.each([
    `${ME}/../${VICTIM}/generate-assets/a.mp4`,
    `${ME}/%2e%2e/${VICTIM}/generate-assets/a.mp4`,
    `${ME}/generate-assets/.%2e/.%2e/${VICTIM}/generate-assets/a.mp4`,
    `${ME}/x?/../${VICTIM}/a.mp4`,
    `${VICTIM}/generate-assets/a.mp4`,
  ])("security: refuses an attachment outside the caller's folder (%s): nothing stored, nothing queued", async (path) => {
    const res = await post([`${ME}/generate-assets/ok.mp4`, path]);
    expect(res.status).toBe(403);
    expect(inserted).toEqual([]);
    expect(queued).toEqual([]);
  });
});

describe("POST /api/generate narration price", () => {
  const send = (body: Record<string, unknown>) =>
    POST(new Request("https://clipforge.example/api/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ prompt: "a morning routine", ...body }) }));

  it("without narration costs 1 credit and tells the worker no narration", async () => {
    const res = await send({});
    expect(res.status).toBe(202);
    expect((await res.json()).credits).toBe(1);
    expect((queued[0] as [string, { narration: boolean }])[1].narration).toBe(false);
  });

  it("with narration costs 4 credits and passes the choice on", async () => {
    const res = await send({ narration: true });
    expect(res.status).toBe(202);
    expect((await res.json()).credits).toBe(4);
    expect((queued[0] as [string, { narration: boolean }])[1].narration).toBe(true);
  });

  it("refuses narration with fewer than 4 credits, before anything is stored or queued", async () => {
    balance = 3;
    const res = await send({ narration: true });
    expect(res.status).toBe(402);
    const j = await res.json();
    expect(j.credits).toBe(4);
    expect(j.error).toContain("4 credits");
    expect(inserted).toEqual([]);
    expect(queued).toEqual([]);
  });

  it("still allows a plain video on 1 credit", async () => {
    balance = 1;
    expect((await send({ narration: false })).status).toBe(202);
  });

  it("refuses a plain video on 0 credits", async () => {
    balance = 0;
    expect((await send({})).status).toBe(402);
    expect(queued).toEqual([]);
  });
});
