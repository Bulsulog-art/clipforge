import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * GET /api/dentvideo/demo/<token>/logo — a live demo's logo, same-origin, from the private bucket.
 * Refused (404, storage never touched): malformed, unknown, forged, expired or disabled tokens.
 * Served: only PNG, JPEG or WebP, and only the file at demos/<this token>.<ext> — never another
 * demo's logo or a clinic's folder, whatever the row says. In-memory store, no network.
 */

const LIVE = "Ab3dE5fG7hJ";
const NOW = Date.now();
const future = new Date(NOW + 86_400_000).toISOString();
const past = new Date(NOW - 1000).toISOString();

type Row = { token: string; logo_path: string | null; expires_at: string; disabled: boolean };
let rows: Row[];
let blobs: Record<string, Uint8Array<ArrayBuffer>>;
let dbAsked: string[];
let downloaded: string[];
let limitOk: boolean;
let limitKeys: string[];

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 4, 5, 6]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

vi.mock("@/lib/dentvid/supabase", () => ({
  BUCKET: "dentvid",
  dvAdmin: () => ({
    from: () => {
      let token: unknown;
      const q = {
        select: () => q,
        eq: (_k: string, v: unknown) => ((token = v), q),
        maybeSingle: async () => {
          dbAsked.push(String(token));
          return { data: rows.find((r) => r.token === token) ?? null, error: null };
        },
      };
      return q;
    },
    storage: {
      from: () => ({
        download: async (path: string) => {
          downloaded.push(path);
          const b = blobs[path];
          return b ? { data: new Blob([b]), error: null } : { data: null, error: { message: "Object not found" } };
        },
      }),
    },
  }),
}));
vi.mock("@/lib/rate-limit-server", () => ({
  limitChecks: async (c: { key: string }[]) => {
    limitKeys.push(...c.map((x) => x.key));
    return { ok: limitOk, remaining: 0, retryAfterSec: 42 };
  },
}));

async function get(token: string, ip = "203.0.113.9") {
  const { GET } = await import("./route");
  const res = await GET(new Request(`https://dentvideo.com/api/dentvideo/demo/${encodeURIComponent(token)}/logo`, { headers: { "x-forwarded-for": ip } }), {
    params: Promise.resolve({ token }),
  });
  return { status: res.status, headers: res.headers, bytes: new Uint8Array(await res.arrayBuffer()) };
}

const demo = (token: string, logo_path: string | null, extra: Partial<Row> = {}): Row => ({ token, logo_path, expires_at: future, disabled: false, ...extra });

beforeEach(() => {
  rows = [demo(LIVE, `demos/${LIVE}.png`)];
  blobs = { [`demos/${LIVE}.png`]: PNG };
  dbAsked = [];
  downloaded = [];
  limitOk = true;
  limitKeys = [];
});

describe("GET demo/<token>/logo: serves a live demo's logo", () => {
  it("PNG, with nosniff, a sandboxing CSP, noindex and a private cache", async () => {
    const r = await get(LIVE);
    expect(r.status).toBe(200);
    expect([...r.bytes]).toEqual([...PNG]);
    expect(r.headers.get("content-type")).toBe("image/png");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    expect(r.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(r.headers.get("cache-control")).toBe("private, max-age=3600");
    expect(downloaded).toEqual([`demos/${LIVE}.png`]);
    expect(limitKeys).toEqual(["rl:demologo:ip:203.0.113.9"]);
  });

  it.each([
    ["jpg", JPG, "image/jpeg"],
    ["webp", WEBP, "image/webp"],
  ] as const)("%s is served as %s", async (ext, bytes, type) => {
    rows = [demo(LIVE, `demos/${LIVE}.${ext}`)];
    blobs = { [`demos/${LIVE}.${ext}`]: bytes };
    const r = await get(LIVE);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe(type);
    expect([...r.bytes]).toEqual([...bytes]);
  });
});

describe("GET demo/<token>/logo: bad, expired or forged tokens are refused", () => {
  it.each([
    ["too short", "Ab3dE5fG7"],
    ["too long", "Ab3dE5fG7hJkL"],
    ["dot-dot", ".."],
    ["path traversal", "../../x"],
    ["encoded traversal", "%2e%2e%2fAb3dE5fG7h"],
    ["slash inside", "Ab3dE/5fG7h"],
    ["punctuation", "Ab3dE5fG7h!"],
    ["non-ASCII", "Ab3dE5fG7hĴ"],
    ["empty", ""],
  ])("malformed (%s) → 404 without touching the database or storage", async (_label, token) => {
    const r = await get(token);
    expect(r.status).toBe(404);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(dbAsked).toEqual([]);
    expect(downloaded).toEqual([]);
    expect(limitKeys).toEqual([]);
  });

  it("well-formed but unknown (a forged or guessed token, one character off a live one) → 404", async () => {
    const r = await get("Ab3dE5fG7hK");
    expect(r.status).toBe(404);
    expect(dbAsked).toEqual(["Ab3dE5fG7hK"]);
    expect(downloaded).toEqual([]);
  });

  it("expired → 404, storage not touched", async () => {
    rows = [demo(LIVE, `demos/${LIVE}.png`, { expires_at: past })];
    expect((await get(LIVE)).status).toBe(404);
    expect(downloaded).toEqual([]);
  });

  it("disabled → 404, storage not touched", async () => {
    rows = [demo(LIVE, `demos/${LIVE}.png`, { disabled: true })];
    expect((await get(LIVE)).status).toBe(404);
    expect(downloaded).toEqual([]);
  });

  it("a live demo without a logo, or whose file is gone → 404", async () => {
    rows = [demo(LIVE, null)];
    expect((await get(LIVE)).status).toBe(404);
    rows = [demo(LIVE, `demos/${LIVE}.png`)];
    blobs = {};
    expect((await get(LIVE)).status).toBe(404);
  });

  it("rate-limited → 429 with retry-after, before any read", async () => {
    limitOk = false;
    const r = await get(LIVE);
    expect(r.status).toBe(429);
    expect(r.headers.get("retry-after")).toBe("42");
    expect(dbAsked).toEqual([]);
    expect(downloaded).toEqual([]);
  });
});

describe("GET demo/<token>/logo: only this demo's PNG/JPEG/WebP, whatever the row says", () => {
  // The table's CHECK (0009) allows only ^demos/<token>\.(png|jpg|webp)$; the route does not rely on it.
  it.each([
    ["an SVG (scriptable)", `demos/${LIVE}.svg`],
    ["HTML", `demos/${LIVE}.html`],
    ["no extension", `demos/${LIVE}`],
    ["a jpeg alias", `demos/${LIVE}.jpeg`],
    ["upper-case extension", `demos/${LIVE}.PNG`],
    ["another demo's logo", "demos/Zz9yX8wV7uT.png"],
    ["a clinic's folder", "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e/logo.png"],
    ["traversal out of demos/", `demos/../1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e/logo.png`],
    ["traversal back in", `demos/../demos/${LIVE}.png`],
    ["absolute", `/demos/${LIVE}.png`],
  ])("%s → 404, never downloaded", async (_label, path) => {
    rows = [demo(LIVE, path)];
    blobs = { [path]: PNG };
    const r = await get(LIVE);
    expect(r.status).toBe(404);
    expect(downloaded).toEqual([]);
  });
});
