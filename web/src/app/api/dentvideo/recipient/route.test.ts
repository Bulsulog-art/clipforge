import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import { APP_TEXT } from "@/content/dentvideo-app";

/**
 * The route's own guards: no session → 401 and nothing happens; a rate limit stops a write before
 * anything is stored or sent. What the handlers do for a signed-in owner (and that one owner never
 * reaches another clinic's row) is in lib/dentvid/extra-recipient.test.ts.
 */
let user: { id: string; email: string } | null = null;
let limited = false;
const sent: string[] = [];
const handled: string[] = [];

vi.mock("@/lib/dentvid/auth", () => ({ dvSession: async () => ({ user, db: {} }) }));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvErrors: async () => APP_TEXT.en.errors }));
vi.mock("@/lib/rate-limit-server", () => ({ rateLimited: async (_c: unknown, msg: () => string) => (limited ? NextResponse.json({ error: msg() }, { status: 429 }) : null) }));
vi.mock("@/lib/dentvid/clinic-requests", () => ({ adminClient: async () => ({}) }));
vi.mock("@/lib/dentvid/email", () => ({ sendEmail: async (to: string) => (sent.push(to), true) }));
vi.mock("@/lib/dentvid/extra-recipient", () => ({
  supabaseRecipientStore: () => ({}),
  getRecipient: async (a: { user: { id: string } }) => (handled.push(`get:${a.user.id}`), NextResponse.json({ recipient: null, available: true })),
  putRecipient: async (a: { user: { id: string } }) => (handled.push(`put:${a.user.id}`), NextResponse.json({ ok: true })),
  deleteRecipient: async (a: { user: { id: string } }) => (handled.push(`delete:${a.user.id}`), NextResponse.json({ ok: true })),
}));

const route = await import("./route");
// The handlers always answer; the route's inferred type also allows undefined.
const GET = async () => (await route.GET())!;
const PUT = async (req: Request) => (await route.PUT(req))!;
const DELETE = async () => (await route.DELETE())!;
const put = (body: unknown, headers: Record<string, string> = {}) => PUT(new Request("https://dentvideo.com/api/dentvideo/recipient", { method: "PUT", body: JSON.stringify(body), headers: { "content-type": "application/json", ...headers } }));

beforeEach(() => {
  user = null;
  limited = false;
  sent.length = 0;
  handled.length = 0;
});

describe("/api/dentvideo/recipient", () => {
  it("no session: 401 for GET, PUT and DELETE; nothing is read, stored or sent", async () => {
    for (const res of [await GET(), await put({ email: "delivered@resend.dev" }), await DELETE()]) {
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: APP_TEXT.en.errors.signIn });
    }
    expect(handled).toEqual([]);
    expect(sent).toEqual([]);
  });

  it("signed in: each method reaches its handler as that user only", async () => {
    user = { id: "u1", email: "delivered@resend.dev" };
    expect((await GET()).status).toBe(200);
    expect((await put({ email: "delivered+two@resend.dev" })).status).toBe(200);
    expect((await DELETE()).status).toBe(200);
    expect(handled).toEqual(["get:u1", "put:u1", "delete:u1"]);
  });

  it("rate limited: a write stops with 429 before the handler; reading the card is not limited", async () => {
    user = { id: "u1", email: "delivered@resend.dev" };
    limited = true;
    expect((await put({ email: "delivered+two@resend.dev" })).status).toBe(429);
    expect((await DELETE()).status).toBe(429);
    expect((await GET()).status).toBe(200);
    expect(handled).toEqual(["get:u1"]);
  });

  it("a body that is not one address-sized object is refused (413)", async () => {
    user = { id: "u1", email: "delivered@resend.dev" };
    expect((await put({ email: "x" }, { "content-length": "5000" })).status).toBe(413);
    expect(handled).toEqual([]);
  });
});
