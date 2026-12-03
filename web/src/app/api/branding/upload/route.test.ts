import { beforeEach, describe, expect, it, vi } from "vitest";

// CF-BUG-1: the live project has no clipforge-faces bucket; the raw storage
// error must stay in the log, the person gets a plain message.
const state = { upErr: null as { message: string } | null, upserts: 0 };
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) } }),
  createServiceClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { tier: "pro" } }) }) }),
      upsert: async () => ((state.upserts++), { error: null }),
    }),
    storage: { from: () => ({ upload: async () => ({ error: state.upErr }) }) },
  }),
}));
const { POST } = await import("./route");

function req() {
  const form = new FormData();
  form.set("logo", new File([new Uint8Array(100)], "logo.png", { type: "image/png" }));
  return new Request("https://clipforge.bulsulabs.com/api/branding/upload", { method: "POST", body: form });
}

describe("POST /api/branding/upload", () => {
  beforeEach(() => {
    state.upErr = null;
    state.upserts = 0;
  });

  it("stores the logo under the user's own folder", async () => {
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect((await res.json()).logoPath).toBe("u1/branding/logo.png");
    expect(state.upserts).toBe(1);
  });

  it("a storage failure answers a plain message, never the raw storage error", async () => {
    state.upErr = { message: "Bucket not found" };
    const res = await POST(req());
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe("Upload failed. Please try again.");
    expect(JSON.stringify(body)).not.toContain("Bucket");
    expect(state.upserts).toBe(0);
  });
});
