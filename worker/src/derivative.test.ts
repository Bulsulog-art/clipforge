import { beforeEach, describe, expect, it, vi } from "vitest";

/** Translation price: always 2 credits. "Voice clone" was charged 5 but never built. */

const rpc = vi.fn();
const runTranslation = vi.fn();
let row: Record<string, unknown> = {};

vi.mock("./supabase.js", () => ({
  supabase: {
    rpc: (...a: unknown[]) => {
      const p = rpc(...a);
      return { throwOnError: () => p, then: (f: (v: unknown) => unknown, r?: (e: unknown) => unknown) => p.then(f, r) };
    },
    from: (table: string) => ({
      update: () => ({ eq: async () => ({ error: null }) }),
      select: () => ({
        eq: () => ({
          single: async () => {
            if (table === "clip_derivatives") return { data: row, error: null };
            if (table === "clips") return { data: { storage_path: "u/c.mp4", job_id: "j", start_seconds: 0, end_seconds: 30 }, error: null };
            return { data: { transcript: { words: [{ word: "hi", start: 0, end: 1 }] }, niche: "default" }, error: null };
          },
        }),
      }),
    }),
  },
}));
vi.mock("./logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("./steps/translate.js", () => ({ runTranslation: (...a: unknown[]) => runTranslation(...a) }));

const { runDerivative, derivativeCost } = await import("./derivative.js");
const payload = { derivativeId: "d1", userId: "u1", kind: "translation" as const };
const amounts = (name: string) => rpc.mock.calls.filter((c) => c[0] === name).map((c) => (c[1] as { p_amount: number }).p_amount);

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: 3, error: null });
  runTranslation.mockResolvedValue({ storagePath: "u/out.mp4" });
  row = { id: "d1", source_clip_id: "c1", target_language: "tr", voice_clone: false };
});

describe("runDerivative credits", () => {
  it("costs 2 credits", () => {
    expect(derivativeCost("translation")).toBe(2);
  });

  it("charges 2 for a row stored with voice_clone (never built), and asks for captions only", async () => {
    row = { ...row, voice_clone: true };
    await runDerivative(payload);
    expect(amounts("consume_credits")).toEqual([2]);
    expect(runTranslation.mock.calls[0][0].voiceClone).toBe(false);
    expect(amounts("grant_credits")).toEqual([]);
  });

  it("refunds the 2 credits when translation fails", async () => {
    runTranslation.mockRejectedValue(new Error("boom"));
    await expect(runDerivative(payload)).rejects.toThrow("boom");
    expect(amounts("grant_credits")).toEqual([2]);
  });
});
