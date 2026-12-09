import { beforeEach, describe, expect, it, vi } from "vitest";
import { APP_TEXT } from "@/content/dentvideo-app";

/**
 * The iPhone app's door to topic suggestions, change requests and subtitle files
 * (mobile/v1/topic-requests, topic-requests/{id}, items/{id}/change, items/{id}/subtitles).
 *
 * The web door is tested in ../../requests-routes.test.ts; this file proves the same rules hold
 * when the session is a bearer token: the real withMobileSession (token verified by Liman, other
 * products refused) and the real shared handlers, against an in-memory Liman whose user clients
 * see only their own rows (RLS) and whose service role sees everything. Clinic A's token never
 * reads, creates, withdraws or queues anything of clinic B's, whatever the body or path names.
 */

const A = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const B = "2d0c5e8a-3f4b-4c7d-9e0f-1a2b3c4d5e6f";
const OTHER_APP = "3e1d6f9b-4a5c-4d8e-8f1a-2b3c4d5e6f7a";
const CLINIC_A = "aaaaaaaa-0000-4000-8000-00000000000a";
const CLINIC_B = "bbbbbbbb-0000-4000-8000-00000000000b";
const ITEM_A = "9d1e2f3a-4b5c-4d6e-8f7a-1b2c3d4e5f6a";
const ITEM_B = "8c0d1e2f-3a4b-4c5d-9e6f-0a1b2c3d4e5f";
const TOKEN_A = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJBQUFBIn0.c2lnbmF0dXJlQUFBQQ";
const TOKEN_B = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJCQkJCIn0.c2lnbmF0dXJlQkJCQg";
const TOKEN_OTHER = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJPVEhFUiJ9.c2lnbmF0dXJlT1RIRVI";

const USERS: Record<string, { id: string; email: string; app_metadata: Record<string, unknown> }> = {
  [TOKEN_A]: { id: A, email: "a@clinic-a.example", app_metadata: { product: "dentvideo" } },
  [TOKEN_B]: { id: B, email: "b@clinic-b.example", app_metadata: { product: "dentvideo" } },
  [TOKEN_OTHER]: { id: OTHER_APP, email: "x@other.example", app_metadata: { product: "clipforge" } },
};

type Row = Record<string, unknown>;
let db: Record<string, Row[]>;
let limited: string[];
let queued: unknown[][];

function query(table: string, owner: string | null) {
  const filters: ((r: Row) => boolean)[] = [];
  let op: "select" | "insert" | "update" | "delete" = "select";
  let payload: Row = {};
  let head = false;
  let returning = false;
  let single = false;
  let limitN = Infinity;
  const visible = (r: Row) => owner === null || r.owner_id === owner;
  const run = () => {
    const rows = (db[table] ??= []);
    const hit = () => rows.filter((r) => visible(r) && filters.every((f) => f(r)));
    if (op === "insert") {
      // No insert policy on the request tables: only the service role writes.
      if (owner !== null) return { data: null, error: { code: "42501", message: "row-level security" } };
      const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), status: table === "dentvid_change_requests" ? "queued" : "pending", reason: null, week_of: null, ...payload };
      rows.push(row);
      return { data: single ? { ...row } : [{ ...row }], error: null };
    }
    if (op === "update") {
      if (owner !== null && table !== "dentvid_items") return { data: null, error: { code: "42501", message: "row-level security" } };
      const m = hit();
      m.forEach((r) => Object.assign(r, payload));
      return { data: returning ? m.map((r) => ({ ...r })) : null, error: null };
    }
    if (op === "delete") {
      if (owner !== null) return { data: [], error: null };
      const m = hit();
      db[table] = rows.filter((r) => !m.includes(r));
      return { data: returning ? m.map((r) => ({ ...r })) : null, error: null };
    }
    const m = hit().slice(0, limitN);
    if (head) return { data: null, count: m.length, error: null };
    return { data: single ? (m[0] ?? null) : m.map((r) => ({ ...r })), error: null };
  };
  const orFilter = (expr: string) => {
    const parts = expr.split(/,(?![^(]*\))/).map((p) => {
      const isNull = /^(\w+)\.is\.null$/.exec(p);
      if (isNull) return (r: Row) => r[isNull[1]] == null;
      const inList = /^(\w+)\.in\.\(([^)]*)\)$/.exec(p);
      if (inList) return (r: Row) => inList[2].split(",").includes(String(r[inList[1]]));
      throw new Error(`unsupported or(${p})`);
    });
    return (r: Row) => parts.some((f) => f(r));
  };
  const q = {
    select: (_c?: string, o?: { head?: boolean }) => ((head = !!o?.head), op !== "select" && (returning = true), q),
    insert: (row: Row) => ((op = "insert"), (payload = row), q),
    update: (p: Row) => ((op = "update"), (payload = p), q),
    delete: () => ((op = "delete"), q),
    eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
    neq: (k: string, v: unknown) => (filters.push((r) => r[k] !== v), q),
    in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), q),
    gte: (k: string, v: string) => (filters.push((r) => String(r[k]) >= v), q),
    or: (e: string) => (filters.push(orFilter(e)), q),
    order: () => q,
    limit: (n: number) => ((limitN = n), q),
    maybeSingle: async () => ((single = true), run()),
    single: async () => ((single = true), run()),
    then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve().then(run).then(ok, bad),
  };
  return q;
}

function client(owner: string | null, token?: string) {
  return {
    from: (t: string) => query(t, owner),
    auth: {
      getUser: async (jwt: string) => {
        const u = USERS[jwt];
        return u && jwt === token ? { data: { user: u }, error: null } : { data: { user: null }, error: { message: "invalid JWT" } };
      },
    },
  };
}

vi.mock("@supabase/supabase-js", () => ({
  createClient: (_url: string, _key: string, opts?: { global?: { headers?: Record<string, string> } }) => {
    const token = opts?.global?.headers?.Authorization?.replace(/^Bearer /, "");
    const user = token ? USERS[token] : undefined;
    return client(user ? user.id : "nobody", token);
  },
}));
vi.mock("@/lib/dentvid/supabase", () => ({ BUCKET: "dentvid", dvAdmin: () => client(null) }));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvErrors: async () => APP_TEXT.en.errors, dvLocale: async () => "en" }));
vi.mock("@/lib/rate-limit-server", () => ({
  rateLimited: async (checks: { key: string }[]) => (checks.some((c) => limited.some((k) => c.key.startsWith(k))) ? Response.json({ error: "Too many" }, { status: 429 }) : null),
}));
vi.mock("@/lib/queue", () => ({ dentvidQueue: { add: async (...a: unknown[]) => void queued.push(a) } }));
vi.mock("@/lib/dentvid/ops-server", () => ({ noteEnqueueFailure: async () => {} }));

const topics = await import("./topic-requests/route");
const topic = await import("./topic-requests/[id]/route");
const change = await import("./items/[id]/change/route");
const subs = await import("./items/[id]/subtitles/route");

const BASE = "https://dentvideo.com/api/dentvideo/mobile/v1";
function req(path: string, token: string | null, init: { method?: string; body?: unknown; cookie?: string } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;
  if (init.cookie) headers.cookie = init.cookie;
  return new Request(`${BASE}/${path}`, { method: init.method ?? "GET", headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
}
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = async (r: Response) => ({ status: r.status, body: (await r.json()) as Record<string, unknown>, headers: r.headers });
const snapshot = () => JSON.stringify(db);

beforeEach(() => {
  limited = [];
  queued = [];
  db = {
    dentvid_clinics: [
      { id: CLINIC_A, owner_id: A, plan: "active", profile: { name: "A", language: "en", country: "US" } },
      { id: CLINIC_B, owner_id: B, plan: "active", profile: { name: "B", language: "tr", country: "TR" } },
    ],
    dentvid_items: [
      { id: ITEM_A, owner_id: A, clinic_id: CLINIC_A, kind: "generated", status: "ready", plan: { scenes: [] }, title: "Whitening", week_of: "2026-11-16", subtitles: { v: 1, cues: [{ start: 0.2, end: 2.5, text: "A's words." }] } },
      { id: ITEM_B, owner_id: B, clinic_id: CLINIC_B, kind: "generated", status: "ready", plan: { scenes: [] }, title: "Diş taşı", week_of: "2026-11-16", subtitles: { v: 1, cues: [{ start: 0, end: 2, text: "B's words." }] } },
    ],
    dentvid_topic_requests: [],
    dentvid_change_requests: [],
  };
});

describe("mobile requests routes: who may call them", () => {
  it("no token, a forged token, another product's token, or the web's cookie: 401 everywhere, nothing written or queued", async () => {
    const before = snapshot();
    for (const t of [null, "not-a-jwt", "eyJ.eyJ.sig", TOKEN_OTHER]) {
      expect((await topics.GET(req("topic-requests", t))).status, String(t)).toBe(401);
      expect((await topics.POST(req("topic-requests", t, { method: "POST", body: { text: "How long does sensitivity last?" } }))).status).toBe(401);
      expect((await topic.DELETE(req(`topic-requests/${ITEM_A}`, t, { method: "DELETE" }), ctx(ITEM_A))).status).toBe(401);
      expect((await change.POST(req(`items/${ITEM_A}/change`, t, { method: "POST", body: { note: "Shorter please" } }), ctx(ITEM_A))).status).toBe(401);
      expect((await subs.GET(req(`items/${ITEM_A}/subtitles`, t), ctx(ITEM_A))).status).toBe(401);
    }
    const cookie = "sb-dv-auth-token=whatever";
    expect((await subs.GET(req(`items/${ITEM_A}/subtitles`, null, { cookie }), ctx(ITEM_A))).status).toBe(401);
    expect(snapshot()).toBe(before);
    expect(queued).toEqual([]);
  });
});

describe("mobile topic-requests across clinics", () => {
  it("stores A's suggestion for A whatever the body names, and each token lists only its own", async () => {
    const r = await json(await topics.POST(req("topic-requests", TOKEN_A, { method: "POST", body: { text: "How long does sensitivity last?", clinic_id: CLINIC_B, owner_id: B } })));
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(db.dentvid_topic_requests).toHaveLength(1);
    expect(db.dentvid_topic_requests[0]).toMatchObject({ owner_id: A, clinic_id: CLINIC_A });
    expect(((await json(await topics.GET(req("topic-requests", TOKEN_A)))).body.topics as unknown[]).length).toBe(1);
    expect(((await json(await topics.GET(req("topic-requests", TOKEN_B)))).body.topics as unknown[]).length).toBe(0);
  });

  it("B's token cannot withdraw A's suggestion; A's can", async () => {
    await topics.POST(req("topic-requests", TOKEN_A, { method: "POST", body: { text: "How long does sensitivity last?" } }));
    const id = db.dentvid_topic_requests[0].id as string;
    expect((await topic.DELETE(req(`topic-requests/${id}`, TOKEN_B, { method: "DELETE" }), ctx(id))).status).toBe(404);
    expect(db.dentvid_topic_requests).toHaveLength(1);
    expect((await topic.DELETE(req(`topic-requests/${id}`, TOKEN_A, { method: "DELETE" }), ctx(id))).status).toBe(200);
    expect(db.dentvid_topic_requests).toHaveLength(0);
  });

  it("rate-limited: 429 before anything is written", async () => {
    limited = ["rl:topicreq"];
    const before = snapshot();
    expect((await topics.POST(req("topic-requests", TOKEN_A, { method: "POST", body: { text: "How long does sensitivity last?" } }))).status).toBe(429);
    expect(snapshot()).toBe(before);
  });
});

describe("mobile items/{id}/change across clinics", () => {
  it("A's token queues a change for A's own video only", async () => {
    const ok = await json(await change.POST(req(`items/${ITEM_A}/change`, TOKEN_A, { method: "POST", body: { note: "Shorter, and calmer please" } }), ctx(ITEM_A)));
    expect(ok).toMatchObject({ status: 200, body: { ok: true } });
    expect(db.dentvid_change_requests[0]).toMatchObject({ owner_id: A, clinic_id: CLINIC_A, item_id: ITEM_A });
    expect(queued).toHaveLength(1);
  });

  it("A's token asking a change to B's video: 404, nothing stored, nothing queued (never a model spend for B)", async () => {
    const before = snapshot();
    const r = await change.POST(req(`items/${ITEM_B}/change`, TOKEN_A, { method: "POST", body: { note: "Shorter please", owner_id: B } }), ctx(ITEM_B));
    expect(r.status).toBe(404);
    expect(snapshot()).toBe(before);
    expect(queued).toEqual([]);
  });
});

describe("mobile items/{id}/subtitles across clinics", () => {
  it("the owner gets the SRT; another clinic's token gets 404 and none of its words", async () => {
    const own = await subs.GET(req(`items/${ITEM_A}/subtitles?format=srt`, TOKEN_A), ctx(ITEM_A));
    expect(own.status).toBe(200);
    expect(own.headers.get("cache-control")).toBe("no-store");
    expect(await own.text()).toContain("A's words.");
    const cross = await subs.GET(req(`items/${ITEM_A}/subtitles?format=srt`, TOKEN_B), ctx(ITEM_A));
    expect(cross.status).toBe(404);
    expect(await cross.text()).not.toContain("A's words.");
  });
});
