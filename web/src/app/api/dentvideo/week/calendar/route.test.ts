import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import { APP_TEXT } from "@/content/dentvideo-app";

/** The route's guard: no session → 401 and no calendar. What a signed-in owner gets, and only for its own clinic, is in lib/dentvid/posting-ics.test.ts. */
let user: { id: string } | null = null;
let limited = false;
const asked: string[] = [];

vi.mock("@/lib/dentvid/auth", () => ({ dvSession: async () => ({ user, db: {} }), deliveryWeek: () => "2026-12-07" }));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvErrors: async () => APP_TEXT.en.errors }));
vi.mock("@/lib/rate-limit-server", () => ({ rateLimited: async (_c: unknown, msg: () => string) => (limited ? NextResponse.json({ error: msg() }, { status: 429 }) : null) }));
vi.mock("@/lib/dentvid/posting-ics", () => ({
  supabaseCalendarStore: () => ({}),
  calendarFor: async (owner: string, _s: unknown, week: string | null) => (asked.push(`${owner}:${week}`), new NextResponse("BEGIN:VCALENDAR", { status: 200 })),
}));

const { GET } = await import("./route");
const get = (q = "?week=2026-12-07") => GET(new Request(`https://dentvideo.com/api/dentvideo/week/calendar${q}`));

beforeEach(() => {
  user = null;
  limited = false;
  asked.length = 0;
});

describe("GET /api/dentvideo/week/calendar", () => {
  it("no session: 401, no calendar", async () => {
    const res = await get();
    expect(res.status).toBe(401);
    expect(asked).toEqual([]);
  });
  it("signed in: the calendar is asked for as that user", async () => {
    user = { id: "u1" };
    expect((await get()).status).toBe(200);
    expect(asked).toEqual(["u1:2026-12-07"]);
  });
  it("rate limited: 429 before anything is read", async () => {
    user = { id: "u1" };
    limited = true;
    expect((await get()).status).toBe(429);
    expect(asked).toEqual([]);
  });
});
