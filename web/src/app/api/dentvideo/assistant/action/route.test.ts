import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The confirm tap, end to end: the route with the real checks (assistant-tools.confirmAction) and
 * the app's handler mocked. A tap is a plain POST, so anyone signed in can forge one: what the
 * model was allowed to offer must be enforced here again.
 */

const who = vi.fn();
vi.mock("@/lib/dentvid/assistant-server", () => ({ assistantWho: () => who() }));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvLocale: async () => "en" }));
vi.mock("@/lib/rate-limit-server", () => ({ rateLimited: async () => null, limiterRedis: () => null }));
const patchItem = vi.fn(async (..._a: unknown[]): Promise<NextResponse> => NextResponse.json({ ok: true }));
vi.mock("@/lib/dentvid/handlers/item-patch", () => ({ patchItem: (...a: unknown[]) => patchItem(...a) }));

import { POST } from "./route";
import { assistantText } from "@/content/dentvideo-assistant";

const t = assistantText("en");
const ME = "11111111-1111-4111-8111-111111111111";
const READY = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const FLAGGED = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac";
const THEIRS = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const rows = [
  { id: READY, owner_id: ME, kind: "generated", status: "ready", approval: "pending", title: "Ready", week_of: "2026-11-30", findings: null },
  { id: FLAGGED, owner_id: ME, kind: "generated", status: "flagged", approval: "pending", title: "Needs a look", week_of: "2026-11-30", findings: null },
  { id: THEIRS, owner_id: "22222222-2222-4222-8222-222222222222", kind: "generated", status: "ready", approval: "pending", title: "Other clinic", week_of: "2026-11-30", findings: null },
];
const db = {
  from: () => {
    const filters: [string, unknown][] = [];
    const q: Record<string, unknown> = {
      select: () => q,
      eq: (k: string, v: unknown) => (filters.push([k, v]), q),
      maybeSingle: async () => ({ data: rows.find((r) => filters.every(([k, v]) => (r as Record<string, unknown>)[k] === v)) ?? null, error: null }),
    };
    return q;
  },
} as unknown as SupabaseClient;
const ctx = { db, user: { id: ME }, clinic: { id: "c1", profile: {}, logoPath: null }, plan: { canMake: true }, locale: "en" };
const tap = (video_id: string, decision: string) =>
  POST(new Request("https://dentvideo.com/api/dentvideo/assistant/action", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tool: "set_video_decision", input: { video_id, decision } }) }));

beforeEach(() => {
  vi.stubEnv("DENTVID_ASSISTANT", "1");
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key-not-real");
  who.mockReset().mockResolvedValue({ state: "ok", ctx });
  patchItem.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("the confirm tap with the real checks", () => {
  it("approving a ready video runs the app's handler once", async () => {
    const res = await tap(READY, "approve");
    expect(res.status).toBe(200);
    expect(patchItem).toHaveBeenCalledTimes(1);
    expect(patchItem.mock.calls[0][1]).toBe(READY);
  });

  it("approving a video that needs a look is refused: it is approved on the Videos page after watching it", async () => {
    const res = await tap(FLAGGED, "approve");
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: t.errors.actionFailed, code: "refused" });
    expect(patchItem).not.toHaveBeenCalled();
  });

  it("declining a video that needs a look still works", async () => {
    expect((await tap(FLAGGED, "decline")).status).toBe(200);
    expect(patchItem).toHaveBeenCalledTimes(1);
  });

  it("another clinic's video is refused", async () => {
    expect((await tap(THEIRS, "approve")).status).toBe(409);
    expect(patchItem).not.toHaveBeenCalled();
  });
});
