import { beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { oauthReturnUrl } from "@/lib/safe-redirect";

/**
 * Security night 2026-11-30. The social OAuth callbacks redirected to the
 * `oauth_return_to` cookie as it came back, trusting that the start route had
 * checked it. A sibling *.bulsulabs.com host can plant that cookie for
 * clipforge.bulsulabs.com (cookie tossing), so the callback was an open redirect
 * for anyone who controls a page on a sibling host. And a plain path
 * ("/dashboard/social", which the start route accepts) made NextResponse.redirect
 * throw: the visitor got a 500 instead of their page.
 */

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) } }),
  createServiceClient: () => ({}),
}));

beforeAll(() => {
  process.env.NEXT_PUBLIC_APP_URL = "https://clipforge.bulsulabs.com";
  delete process.env.X_CLIENT_ID;
  delete process.env.TIKTOK_CLIENT_KEY;
});

const SITE = "clipforge.bulsulabs.com";

function req(path: string, returnTo?: string) {
  const headers: Record<string, string> = { host: SITE };
  if (returnTo !== undefined) headers.cookie = `oauth_return_to=${encodeURIComponent(returnTo)}; yt_state=s1; ig_state=s1`;
  return new NextRequest(`https://${SITE}${path}`, { headers });
}

describe("oauthReturnUrl", () => {
  it("keeps the iOS scheme and makes a site path absolute", () => {
    expect(oauthReturnUrl("clipforge://oauth/x", { connected: "x" }, `https://${SITE}`)).toBe("clipforge://oauth/x?connected=x");
    expect(oauthReturnUrl("/dashboard/social?a=1", { connected: "x" }, `https://${SITE}`)).toBe(`https://${SITE}/dashboard/social?a=1&connected=x`);
  });

  it.each(["https://evil.com", "//evil.com", "/\\evil.com", "/\t/evil.com", "javascript:alert(1)", "evil://x"])(
    "sends %j to the site's own social page",
    (t) => {
      const u = new URL(oauthReturnUrl(t, { error: "e" }, `https://${SITE}`));
      expect(u.host).toBe(SITE);
      expect(u.pathname).toBe("/dashboard/social");
    },
  );
});

describe("social OAuth callbacks", () => {
  for (const p of ["youtube", "instagram"]) {
    it(`${p}: a planted oauth_return_to cookie does not leave the site`, async () => {
      const { GET } = await import(`./${p}/callback/route`);
      const res: Response = await GET(req(`/api/auth/${p}/callback?state=wrong`, "https://evil.com/phish"));
      expect(res.status).toBeGreaterThanOrEqual(300);
      expect(new URL(res.headers.get("location") ?? "").host).toBe(SITE);
    });

    it(`${p}: a plain path in the cookie redirects instead of throwing`, async () => {
      const { GET } = await import(`./${p}/callback/route`);
      const res: Response = await GET(req(`/api/auth/${p}/callback?state=wrong`, "/dashboard/social"));
      const u = new URL(res.headers.get("location") ?? "");
      expect([u.host, u.pathname]).toEqual([SITE, "/dashboard/social"]);
      expect(u.searchParams.get("error")).toBe(`${p}_oauth`);
    });
  }

  for (const p of ["x", "tiktok"]) {
    it(`${p} start route, not configured: a plain returnTo path redirects instead of throwing`, async () => {
      const { GET } = await import(`./${p}/route`);
      const res: Response = await GET(req(`/api/auth/${p}?returnTo=%2Fdashboard%2Fsocial`));
      const u = new URL(res.headers.get("location") ?? "");
      expect([u.host, u.pathname]).toEqual([SITE, "/dashboard/social"]);
      expect(u.searchParams.get("error")).toBe(`${p}_not_configured`);
    });
  }
});
