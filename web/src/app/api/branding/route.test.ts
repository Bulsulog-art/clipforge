import { beforeEach, describe, expect, it, vi } from "vitest";

// GET/DELETE /api/branding sign and remove the row's logo_path with the service role. The row is
// writable by its user (policy "branding self all"), so only the user's own branding file is ever
// signed or removed; another user's object in the private clipforge-faces bucket never is
// (PR #299 review, M2). Success and failure paths, plus cross-account.

const USER = "11111111-aaaa-4aaa-8aaa-111111111111";
const OTHER = "22222222-bbbb-4bbb-8bbb-222222222222";

const state = {
  user: { id: USER } as { id: string } | null,
  row: null as Record<string, unknown> | null,
  signed: [] as string[],
  removed: [] as string[][],
  deletedRows: 0,
};

vi.mock("@/lib/supabase/server", () => {
  const rowQuery = () => {
    const q = {
      select: () => q,
      eq: () => q,
      maybeSingle: async () => ({ data: state.row }),
      delete: () => ({ eq: async () => ((state.deletedRows += 1), { error: null }) }),
    };
    return q;
  };
  return {
    createClient: async () => ({
      auth: { getUser: async () => ({ data: { user: state.user } }) },
      schema: () => ({ from: () => rowQuery() }),
    }),
    createServiceClient: () => ({
      from: () => rowQuery(),
      storage: {
        from: () => ({
          createSignedUrl: async (p: string) => (state.signed.push(p), { data: { signedUrl: `https://storage.test/sign/${p}` } }),
          remove: async (paths: string[]) => (state.removed.push(paths), { data: [], error: null }),
        }),
      },
    }),
  };
});

const { GET, DELETE } = await import("./route");

beforeEach(() => {
  state.user = { id: USER };
  state.row = null;
  state.signed = [];
  state.removed = [];
  state.deletedRows = 0;
});

describe("GET /api/branding", () => {
  it("the user's own logo: signed and returned", async () => {
    state.row = { logo_path: `${USER}/branding/logo.png`, position: "top-left", opacity: 0.7, updated_at: "2026-12-01" };
    const body = await (await GET()).json();
    expect(state.signed).toEqual([`${USER}/branding/logo.png`]);
    expect(body.branding).toMatchObject({ logoPath: `${USER}/branding/logo.png`, previewUrl: expect.stringContaining("/branding/logo.png") });
  });

  for (const bad of [`${OTHER}/faces/selfie.jpg`, `${OTHER}/branding/logo.png`, `${USER}/branding/../../${OTHER}/faces/a.jpg`, `/${USER}/branding/logo.png`]) {
    it(`a row pointing at ${JSON.stringify(bad)}: never signed, no URL returned`, async () => {
      state.row = { logo_path: bad, position: "top-left", opacity: 0.7, updated_at: "2026-12-01" };
      const res = await GET();
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(state.signed).toEqual([]);
      expect(body.branding).toMatchObject({ logoPath: null, previewUrl: null });
    });
  }

  it("signed out: 401, nothing signed", async () => {
    state.user = null;
    expect((await GET()).status).toBe(401);
    expect(state.signed).toEqual([]);
  });
});

describe("DELETE /api/branding", () => {
  it("the user's own logo: the file and the row are removed", async () => {
    state.row = { logo_path: `${USER}/branding/logo.webp` };
    expect((await DELETE()).status).toBe(204);
    expect(state.removed).toEqual([[`${USER}/branding/logo.webp`]]);
    expect(state.deletedRows).toBe(1);
  });

  it("a row pointing at another user's file: that file is never removed, the row still is", async () => {
    state.row = { logo_path: `${OTHER}/faces/selfie.jpg` };
    expect((await DELETE()).status).toBe(204);
    expect(state.removed).toEqual([]);
    expect(state.deletedRows).toBe(1);
  });

  it("signed out: 401, nothing removed", async () => {
    state.user = null;
    expect((await DELETE()).status).toBe(401);
    expect(state.removed).toEqual([]);
    expect(state.deletedRows).toBe(0);
  });
});
