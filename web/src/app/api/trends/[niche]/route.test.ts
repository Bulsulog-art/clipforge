import { beforeEach, describe, expect, it, vi } from "vitest";
import { withoutEvidence } from "@/lib/trend-items";

// CF-IOS-4: the model-written "evidence" line (invented channel handles) never
// leaves the server, and a database error is not echoed.

const state: { user: { id: string } | null; data: unknown; error: { message: string } | null } = {
  user: { id: "u1" },
  data: null,
  error: null,
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from: () => {
      const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: state.data, error: state.error }) };
      return q;
    },
  }),
}));

const { GET } = await import("./route");
const call = () => GET(new Request("https://x/api/trends/business"), { params: Promise.resolve({ niche: "business" }) });

describe("GET /api/trends/[niche]", () => {
  beforeEach(() => {
    state.user = { id: "u1" };
    state.data = null;
    state.error = null;
  });

  it("strips evidence from every item and keeps the rest", async () => {
    state.data = {
      niche: "business", generated_at: "2026-12-01", source: "x",
      items: [{ title: "a", evidence: "@someone posted" }, { title: "b" }],
    };
    const res = await call();
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.items).toEqual([{ title: "a" }, { title: "b" }]);
    expect(JSON.stringify(body)).not.toContain("evidence");
  });

  it("does not echo a database error", async () => {
    state.error = { message: "relation v_trend_latest does not exist" };
    const res = await call();
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("relation");
  });

  it("needs a signed-in user", async () => {
    state.user = null;
    expect((await call()).status).toBe(401);
  });

  it("withoutEvidence tolerates a non-array", () => {
    expect(withoutEvidence(null)).toEqual([]);
    expect(withoutEvidence([1, null])).toEqual([1, null]);
  });
});
