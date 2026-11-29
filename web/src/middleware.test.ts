import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// ClipForge's sign-in bounces: signed-out visitors to /studio and /dashboard go
// to /login carrying the page they wanted; signed-in visitors to /login or
// /signup go on to the requested page, never to another host.

let user: { id: string } | null = null;

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getUser: async () => ({ data: { user } }) } }),
}));

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:9";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";

const { middleware } = await import("./middleware");

function get(path: string) {
  return middleware(
    new NextRequest(`https://clipforge.bulsulabs.com${path}`, { headers: { host: "clipforge.bulsulabs.com" } }),
  );
}

function location(res: Response): URL | null {
  const l = res.headers.get("location");
  return l ? new URL(l) : null;
}

describe("middleware sign-in bounces (ClipForge)", () => {
  beforeEach(() => {
    user = null;
  });

  it("sends a signed-out visitor from /studio/new to /login with the page they wanted", async () => {
    const u = location(await get("/studio/new"));
    expect(u?.pathname).toBe("/login");
    expect(u?.searchParams.get("redirect")).toBe("/studio/new");
  });

  it("lets a signed-out visitor see /signup", async () => {
    expect(location(await get("/signup?redirect=%2Fdashboard%2Fbilling"))).toBeNull();
  });

  it("takes a signed-in visitor from /signup to the requested page", async () => {
    user = { id: "u1" };
    const u = location(await get("/signup?redirect=%2Fdashboard%2Fbilling"));
    expect(u?.host).toBe("clipforge.bulsulabs.com");
    expect(u?.pathname).toBe("/dashboard/billing");
  });

  it("defaults a signed-in visitor on /login to the dashboard", async () => {
    user = { id: "u1" };
    expect(location(await get("/login"))?.pathname).toBe("/dashboard");
  });

  it.each(["%2F%5Cevil.com", "%2F%2Fevil.com", "https%3A%2F%2Fevil.com", "%2F%09%2Fevil.com"])(
    "never leaves the site for redirect=%s",
    async (r) => {
      user = { id: "u1" };
      const u = location(await get(`/login?redirect=${r}`));
      expect(u?.host).toBe("clipforge.bulsulabs.com");
      expect(u?.pathname).toBe("/dashboard");
    },
  );
});
