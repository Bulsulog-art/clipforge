import { beforeEach, describe, expect, it, vi } from "vitest";

/** The public link route: rate limit first, then the handler; GET and POST are passed on as what they are. */
let ok = true;
const seen: { method: string; url: string }[] = [];

vi.mock("@/lib/dentvid/supabase", () => ({ dvAdmin: () => ({}) }));
vi.mock("@/lib/dentvid/lifecycle", () => ({ lifecycleConfig: () => ({ base: "https://dentvideo.com" }) }));
vi.mock("@/lib/dentvid/unsubscribe-token", () => ({ unsubscribeSecret: () => "s" }));
vi.mock("@/lib/dentvid/request-locale", () => ({ requestLocale: () => "en" }));
vi.mock("@/lib/rate-limit-server", () => ({ limitChecks: async () => (ok ? { ok: true } : { ok: false, retryAfterSec: 60 }) }));
vi.mock("@/lib/dentvid/extra-recipient", () => ({
  supabaseRecipientStore: () => ({}),
  recipientPage: ({ state }: { state: string }) => `<page ${state}>`,
  handleRecipientLink: async (req: { method: string; url: string }) => (seen.push({ method: req.method, url: req.url }), { status: 200, contentType: "text/html; charset=utf-8", body: "<ok>" }),
}));

const { GET, POST } = await import("./route");
const URL_ = "https://dentvideo.com/api/dentvideo/recipient/link?t=x&a=stop";

beforeEach(() => {
  ok = true;
  seen.length = 0;
});

describe("/api/dentvideo/recipient/link", () => {
  it("passes GET and POST to the handler and never caches or indexes the answer", async () => {
    const g = await GET(new Request(URL_));
    const p = await POST(new Request(URL_, { method: "POST" }));
    expect(seen).toEqual([{ method: "GET", url: URL_ }, { method: "POST", url: URL_ }]);
    for (const r of [g, p]) {
      expect(r.status).toBe(200);
      expect(r.headers.get("cache-control")).toBe("no-store");
      expect(r.headers.get("x-robots-tag")).toBe("noindex");
      expect(r.headers.get("referrer-policy")).toBe("no-referrer");
    }
  });

  it("rate limited: 429 with retry-after, and the handler is never reached (nothing confirmed, nothing deleted)", async () => {
    ok = false;
    const r = await POST(new Request(URL_, { method: "POST" }));
    expect(r.status).toBe(429);
    expect(r.headers.get("retry-after")).toBe("60");
    expect(await r.text()).toBe("<page error>");
    expect(seen).toEqual([]);
  });
});
