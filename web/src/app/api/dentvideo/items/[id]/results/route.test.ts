import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import { APP_TEXT } from "@/content/dentvideo-app";

/** The route's guards: no session → 401, nothing saved. Ownership of the video (another clinic's is 404) is in lib/dentvid/post-results.test.ts. */
let user: { id: string } | null = null;
let limited = false;
const handled: string[] = [];

vi.mock("@/lib/dentvid/auth", () => ({ dvSession: async () => ({ user, db: {} }) }));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvErrors: async () => APP_TEXT.en.errors }));
vi.mock("@/lib/rate-limit-server", () => ({ rateLimited: async (_c: unknown, msg: () => string) => (limited ? NextResponse.json({ error: msg() }, { status: 429 }) : null) }));
vi.mock("@/lib/dentvid/clinic-requests", () => ({ adminClient: async () => ({}) }));
vi.mock("@/lib/dentvid/post-results", () => ({
  supabaseResultsStore: () => ({}),
  saveResults: async (a: { user: { id: string } }, _s: unknown, id: string) => (handled.push(`save:${a.user.id}:${id}`), NextResponse.json({ ok: true })),
  removeResults: async (a: { user: { id: string } }, _s: unknown, id: string) => (handled.push(`remove:${a.user.id}:${id}`), NextResponse.json({ ok: true })),
}));

const route = await import("./route");
const ctx = { params: Promise.resolve({ id: "item-1" }) };
// The handlers always answer; the route's inferred type also allows undefined.
const put = async (headers: Record<string, string> = {}) => (await route.PUT(new Request("https://dentvideo.com/x", { method: "PUT", body: JSON.stringify({ views: 10 }), headers }), ctx))!;
const del = async () => (await route.DELETE(new Request("https://dentvideo.com/x", { method: "DELETE" }), ctx))!;

beforeEach(() => {
  user = null;
  limited = false;
  handled.length = 0;
});

describe("/api/dentvideo/items/[id]/results", () => {
  it("no session: 401 for PUT and DELETE, nothing saved or removed", async () => {
    for (const res of [await put(), await del()]) expect(res.status).toBe(401);
    expect(handled).toEqual([]);
  });
  it("signed in: reaches the handler as that user and that video", async () => {
    user = { id: "u1" };
    expect((await put()).status).toBe(200);
    expect((await del()).status).toBe(200);
    expect(handled).toEqual(["save:u1:item-1", "remove:u1:item-1"]);
  });
  it("rate limited or oversized: stopped before the handler", async () => {
    user = { id: "u1" };
    expect((await put({ "content-length": "5000" })).status).toBe(413);
    limited = true;
    expect((await put()).status).toBe(429);
    expect((await del()).status).toBe(429);
    expect(handled).toEqual([]);
  });
});
