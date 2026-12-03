import { beforeEach, describe, expect, it, vi } from "vitest";

// CF-IOS-3: no credit reward for codes; never a raw database error.
const state = { user: { id: "u1" } as { id: string } | null, rpc: 0 };
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    rpc: async () => ((state.rpc++), { data: null, error: { message: "function clipforge.x does not exist" } }),
  }),
}));

const { POST } = await import("./route");
const call = () =>
  (POST as unknown as (r: Request) => Promise<Response>)(
    new Request("https://clipforge.bulsulabs.com/api/referrals/apply", { method: "POST", body: JSON.stringify({ code: "ABCD1234" }) }),
  );

describe("POST /api/referrals/apply", () => {
  beforeEach(() => {
    state.user = { id: "u1" };
    state.rpc = 0;
  });

  it("answers 410 with a plain message and never calls the database function", async () => {
    const res = await call();
    expect(res.status).toBe(410);
    const text = await res.text();
    expect(text).toContain("not available");
    expect(text).not.toMatch(/function|does not exist|clipforge\./);
    expect(state.rpc).toBe(0);
  });

  it("401s without a user", async () => {
    state.user = null;
    expect((await call()).status).toBe(401);
  });
});
