import { beforeEach, describe, expect, it, vi } from "vitest";

// CF-COST-8: POST used to add an ElevenLabs voice to the company account with
// no limit and no consumer. It now refuses before any storage or ElevenLabs work.

const state = { user: { id: "u1" } as { id: string } | null, uploads: 0, serviceClients: 0 };

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: state.user } }) } }),
  createServiceClient: () => {
    state.serviceClients++;
    return {
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { tier: "pro" } }) }) }) }),
      storage: { from: () => ({ upload: async () => ((state.uploads++), { error: null }) }) },
    };
  },
}));

const { POST } = await import("./route");
const fetchSpy = vi.fn(async () => new Response("{}", { status: 200 }));

function req() {
  const form = new FormData();
  form.set("name", "me");
  form.set("sample", new File([new Uint8Array(10)], "clip.mp4/%2e%2e/%2e%2e/x/pwn", { type: "audio/mp4" }));
  return new Request("https://clipforge.bulsulabs.com/api/voice-clones", { method: "POST", body: form });
}

describe("POST /api/voice-clones", () => {
  beforeEach(() => {
    state.user = { id: "u1" };
    state.uploads = 0;
    state.serviceClients = 0;
    fetchSpy.mockClear();
    vi.stubGlobal("fetch", fetchSpy);
  });

  it("a signed-in paid user gets 410 and nothing is stored or sent to ElevenLabs", async () => {
    const res = await (POST as unknown as (r: Request) => Promise<Response>)(req());
    expect(res.status).toBe(410);
    expect((await res.json()).code).toBe("voice_clone_unavailable");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(state.uploads).toBe(0);
    expect(state.serviceClients).toBe(0);
  });

  it("an anonymous caller gets 401", async () => {
    state.user = null;
    const res = await (POST as unknown as (r: Request) => Promise<Response>)(req());
    expect(res.status).toBe(401);
  });
});
