import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

// Sign-in callback: an exchanged code lands on the (safe) requested page, a
// failed one goes back to /login with a reason, and the redirect target can
// never leave the site.

let exchangeResult: { error: unknown } = { error: null };
let exchangeThrows = false;
const exchanged: string[] = [];

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      exchangeCodeForSession: async (code: string) => {
        exchanged.push(code);
        if (exchangeThrows) throw new Error("network");
        return exchangeResult;
      },
    },
  }),
}));

const { GET } = await import("./route");

function call(query: string) {
  return GET(new Request(`https://clipforge.bulsulabs.com/auth/callback${query}`) as unknown as NextRequest);
}

function target(res: Response): URL {
  const loc = res.headers.get("location");
  expect(loc).toBeTruthy();
  return new URL(loc!);
}

describe("GET /auth/callback", () => {
  beforeEach(() => {
    exchangeResult = { error: null };
    exchangeThrows = false;
    exchanged.length = 0;
    process.env.NEXT_PUBLIC_APP_URL = "https://clipforge.bulsulabs.com";
  });

  it("signs in and goes to the requested page", async () => {
    const res = await call("?code=abc&redirect=%2Fstudio%2Fnew");
    expect(exchanged).toEqual(["abc"]);
    const u = target(res);
    expect(u.host).toBe("clipforge.bulsulabs.com");
    expect(u.pathname).toBe("/studio/new");
  });

  it("defaults to the dashboard", async () => {
    expect(target(await call("?code=abc")).pathname).toBe("/dashboard");
  });

  it.each(["%2F%5Cevil.com", "%2F%09%2Fevil.com", "%2F%2Fevil.com", "https%3A%2F%2Fevil.com"])(
    "never leaves the site for redirect=%s",
    async (r) => {
      const u = target(await call(`?code=abc&redirect=${r}`));
      expect(u.host).toBe("clipforge.bulsulabs.com");
      expect(u.pathname).toBe("/dashboard");
    },
  );

  it("sends a failed exchange back to /login with a reason, keeping the safe target", async () => {
    exchangeResult = { error: { message: "invalid flow state" } };
    const u = target(await call("?code=abc&redirect=%2Fstudio%2Fnew"));
    expect(u.pathname).toBe("/login");
    expect(u.searchParams.get("error")).toBe("link");
    expect(u.searchParams.get("redirect")).toBe("/studio/new");
  });

  it("treats a thrown exchange as a failure", async () => {
    exchangeThrows = true;
    const u = target(await call("?code=abc"));
    expect(u.pathname).toBe("/login");
    expect(u.searchParams.get("error")).toBe("link");
    expect(u.searchParams.has("redirect")).toBe(false);
  });

  it("reports a provider error (expired link) without exchanging", async () => {
    const u = target(await call("?error=access_denied&error_description=Email+link+is+invalid+or+has+expired"));
    expect(exchanged).toEqual([]);
    expect(u.pathname).toBe("/login");
    expect(u.searchParams.get("error")).toBe("link");
  });

  it("does not carry an unsafe target into the login bounce", async () => {
    exchangeResult = { error: { message: "x" } };
    const u = target(await call("?code=abc&redirect=%2F%5Cevil.com"));
    expect(u.host).toBe("clipforge.bulsulabs.com");
    expect(u.searchParams.has("redirect")).toBe(false);
  });
});
