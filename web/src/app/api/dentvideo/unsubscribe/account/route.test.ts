import { beforeEach, describe, expect, it, vi } from "vitest";

/** The public account-unsubscribe route: rate limit first, then the handler; GET and POST passed on as what they are. */
let ok = true;
const seen: string[] = [];

vi.mock("@/lib/dentvid/supabase", () => ({ dvAdmin: () => ({}) }));
vi.mock("@/lib/dentvid/lifecycle", () => ({ lifecycleConfig: () => ({ base: "https://dentvideo.com" }) }));
vi.mock("@/lib/dentvid/lifecycle-email", () => ({ unsubscribePage: ({ state }: { state: string }) => `<page ${state}>` }));
vi.mock("@/lib/dentvid/unsubscribe-token", () => ({ unsubscribeSecret: () => "s" }));
vi.mock("@/lib/dentvid/request-locale", () => ({ requestLocale: () => "en" }));
vi.mock("@/lib/rate-limit-server", () => ({ limitChecks: async () => (ok ? { ok: true } : { ok: false, retryAfterSec: 60 }) }));
vi.mock("@/lib/dentvid/account-nudge", () => ({
  supabaseAccountNudgeStore: () => ({}),
  handleAccountUnsubscribe: async (req: { method: string }) => (seen.push(req.method), { status: 200, contentType: "text/plain", body: "unsubscribed" }),
}));

const { GET, POST } = await import("./route");
const URL_ = "https://dentvideo.com/api/dentvideo/unsubscribe/account?t=x";

beforeEach(() => {
  ok = true;
  seen.length = 0;
});

describe("/api/dentvideo/unsubscribe/account", () => {
  it("passes GET and POST to the handler; the answer is never cached or indexed", async () => {
    const g = await GET(new Request(URL_));
    const p = await POST(new Request(URL_, { method: "POST" }));
    expect(seen).toEqual(["GET", "POST"]);
    for (const r of [g, p]) {
      expect(r.status).toBe(200);
      expect(r.headers.get("cache-control")).toBe("no-store");
      expect(r.headers.get("x-robots-tag")).toBe("noindex");
    }
  });
  it("rate limited: 429 and nobody is opted out", async () => {
    ok = false;
    const r = await POST(new Request(URL_, { method: "POST" }));
    expect(r.status).toBe(429);
    expect(r.headers.get("retry-after")).toBe("60");
    expect(seen).toEqual([]);
  });
});
