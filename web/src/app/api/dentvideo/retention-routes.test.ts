import { beforeEach, describe, expect, it, vi } from "vitest";
import { APP_TEXT } from "@/content/dentvideo-app";
import { WEEK_OPTIONS_TEXT } from "@/content/dentvideo-week-options";
import { SHARE_PAGES_TEXT } from "@/content/dentvideo-share-pages";
import { deliveryWeek, weekOf } from "@/lib/dentvid/week";

/**
 * The routes of the three retention features, end to end through the real
 * handlers and the real Supabase store code, against an in-memory Liman that
 * enforces row-level security like the real policies (a user's client sees
 * only rows with owner_id = that user and cannot write the new tables; the
 * service role sees all) and the unique constraints of 0043 and 0045.
 *
 *   PATCH /api/dentvideo/items/[id]   a decline asks for one replacement (0043)
 *   GET/PUT /api/dentvideo/skip-weeks "Skip a week" (0044)
 *   GET/POST/DELETE /api/dentvideo/share-links, GET /tv/<token>, GET /watch/<token> (0045)
 *
 * Every route: signed out, clinic A against clinic B's rows, success, and each
 * failure a clinic can hit.
 */

const A = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const B = "2d0c5e8a-3f4b-4c7d-9e0f-1a2b3c4d5e6f";
const CLINIC_A = "aaaaaaaa-0000-4000-8000-00000000000a";
const CLINIC_B = "bbbbbbbb-0000-4000-8000-00000000000b";
const id = (n: number) => `9d1e2f3a-4b5c-4d6e-8f7a-${String(n).padStart(12, "0")}`;
const [A1, A2, A3, A_OLD, A_REC, A_PENDING, B1] = [1, 2, 3, 4, 5, 6, 7].map(id);
const SECRET = "test-share-secret";
const NOW = new Date();
const WEEK = weekOf(NOW);

type Row = Record<string, unknown>;
let db: Record<string, Row[]>;
let missing: Set<string>;
let me: string | null;
let limited: string[];
let queued: unknown[][];
let queueDown: boolean;
let signed: string[];

/** Unique constraints the real tables have: [table, columns, only rows that match]. */
const UNIQUE: [string, string[], string, (r: Row) => boolean][] = [
  ["dentvid_replacements", ["source_item_id"], "dentvid_replacements_pkey", () => true],
  ["dentvid_replacements", ["clinic_id", "week_of", "slot"], "dentvid_replacements_week_slot", () => true],
  ["dentvid_skip_weeks", ["clinic_id", "week_of"], "dentvid_skip_weeks_pkey", () => true],
  ["dentvid_share_links", ["clinic_id"], "dentvid_share_links_one_playlist", (r) => r.kind === "playlist" && r.revoked_at == null],
  ["dentvid_share_links", ["item_id"], "dentvid_share_links_one_per_video", (r) => r.kind === "video" && r.revoked_at == null],
];
const OWNER_WRITABLE = new Set(["dentvid_items"]);

function query(table: string, owner: string | null) {
  const filters: ((r: Row) => boolean)[] = [];
  let op: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  let payload: Row = {};
  let ignoreDup = false;
  let returning = false;
  let single = false;
  let limitN = Infinity;
  const visible = (r: Row) => owner === null || r.owner_id === owner;
  const clash = (rows: Row[], row: Row) => UNIQUE.find(([t, cols, , when]) => t === table && when(row) && rows.some((r) => when(r) && cols.every((c) => r[c] === row[c])));
  const run = () => {
    if (missing.has(table)) return { data: null, count: null, error: { code: "42P01", message: `relation "public.${table}" does not exist` } };
    const rows = (db[table] ??= []);
    const hit = () => rows.filter((r) => visible(r) && filters.every((f) => f(r)));
    if (op === "insert" || op === "upsert") {
      // No insert policy on the new tables: only the service role writes.
      if (owner !== null) return { data: null, error: { code: "42501", message: "row-level security" } };
      const defaults: Row = table === "dentvid_replacements" ? { status: "queued", reason: null, replacement_item_id: null } : table === "dentvid_share_links" ? { id: crypto.randomUUID(), revoked_at: null } : {};
      const row = { ...defaults, created_at: new Date().toISOString(), ...payload };
      const hitUnique = clash(rows, row);
      if (hitUnique) return ignoreDup ? { data: null, error: null } : { data: null, error: { code: "23505", message: `duplicate key value violates unique constraint "${hitUnique[2]}"` } };
      rows.push(row);
      return { data: single ? { ...row } : [{ ...row }], error: null };
    }
    if (op === "update") {
      if (owner !== null && !OWNER_WRITABLE.has(table)) return { data: null, error: { code: "42501", message: "row-level security" } };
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
    return { data: single ? (m[0] ?? null) : m.map((r) => ({ ...r })), error: null };
  };
  const q = {
    select: () => (op !== "select" && (returning = true), q),
    insert: (row: Row) => ((op = "insert"), (payload = row), q),
    update: (p: Row) => ((op = "update"), (payload = p), q),
    upsert: (row: Row, o?: { ignoreDuplicates?: boolean }) => ((op = "upsert"), (payload = row), (ignoreDup = !!o?.ignoreDuplicates), q),
    delete: () => ((op = "delete"), q),
    eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
    is: (k: string, v: unknown) => (filters.push((r) => (r[k] ?? null) === v), q),
    in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), q),
    gte: (k: string, v: string) => (filters.push((r) => String(r[k]) >= v), q),
    order: () => q,
    limit: (n: number) => ((limitN = n), q),
    maybeSingle: async () => ((single = true), run()),
    single: async () => ((single = true), run()),
    then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve().then(run).then(ok, bad),
  };
  return q;
}
const client = (owner: string | null) => ({
  from: (t: string) => query(t, owner),
  storage: { from: () => ({ createSignedUrls: async (paths: string[]) => (signed.push(...paths), { data: paths.map((path) => ({ path, signedUrl: `https://liman.test/signed/${path}?token=t` })) }) }) },
});

vi.mock("@/lib/dentvid/auth", () => ({ dvSession: async () => ({ db: client(me ?? "nobody"), user: me ? { id: me, email: "dr@clinic.example" } : null }) }));
vi.mock("@/lib/dentvid/supabase", () => ({ BUCKET: "dentvid", dvAdmin: () => client(null) }));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvErrors: async () => APP_TEXT.en.errors }));
vi.mock("@/lib/rate-limit-server", () => ({
  rateLimited: async (checks: { key: string }[]) => (checks.some((c) => limited.some((k) => c.key.startsWith(k))) ? Response.json({ error: "Too many" }, { status: 429 }) : null),
  limitChecks: async (checks: { key: string }[]) => (checks.some((c) => limited.some((k) => c.key.startsWith(k))) ? { ok: false, remaining: 0, retryAfterSec: 60 } : { ok: true, remaining: 1, retryAfterSec: 0 }),
}));
vi.mock("@/lib/queue", () => ({
  dentvidQueue: {
    add: async (...a: unknown[]) => {
      if (queueDown) throw new Error("redis down");
      queued.push(a);
    },
  },
}));
vi.mock("@/lib/dentvid/events-server", () => ({ recordEvent: vi.fn() }));
vi.mock("@/lib/dentvid/ops-server", () => ({ noteEnqueueFailure: async () => {}, raiseOwnerAlert: async () => "sent", clinicRefFor: async (_db: unknown, cid: string) => ({ id: cid, name: "x" }) }));
process.env.DENTVIDEO_UNSUBSCRIBE_SECRET = SECRET;

const items = await import("./items/[id]/route");
const skip = await import("./skip-weeks/route");
const share = await import("./share-links/route");
const tv = await import("../../dentvideo/tv/[token]/route");
const watch = await import("../../dentvideo/watch/[token]/route");
const { REPLACEMENT_JOB_OPTS } = await import("@/lib/dentvid/job-options");
const { SKIP_AHEAD_WEEKS, SKIP_MAX, skippableWeeks } = await import("@/lib/dentvid/skip-weeks");
const { shareToken } = await import("@/lib/dentvid/share-links");

const req = (method: string, body?: unknown, url = "https://dentvideo.com/x") => new Request(url, { method, headers: { "content-type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const ctx = (itemId: string) => ({ params: Promise.resolve({ id: itemId }) });
const json = async (r: Response) => ({ status: r.status, body: (await r.json()) as Record<string, unknown> });
const decide = (itemId: string, approval: string) => items.PATCH(req("PATCH", { approval }), ctx(itemId)).then(json);
const page = (mod: typeof tv, token: string, qs = "") => mod.GET(new Request(`https://dentvideo.com/tv/${token}${qs}`), { params: Promise.resolve({ token }) });
const tokenOf = (url: unknown) => String(url).split("/").pop()!;

const video = (vid: string, owner: string, clinic: string, extra: Row = {}): Row => ({
  id: vid,
  owner_id: owner,
  clinic_id: clinic,
  kind: "generated",
  status: "ready",
  approval: "approved",
  title: `Video ${vid.slice(-1)} of ${owner === A ? "A" : "B"}`,
  topic: {},
  week_of: WEEK,
  video_path: `${owner}/${vid}.mp4`,
  thumb_path: `${owner}/${vid}.jpg`,
  created_at: "2026-12-07T06:00:00Z",
  ...extra,
});

beforeEach(() => {
  me = A;
  limited = [];
  queued = [];
  queueDown = false;
  signed = [];
  missing = new Set();
  db = {
    dentvid_clinics: [
      { id: CLINIC_A, owner_id: A, plan: "active", profile: { name: "Alpha Dental", language: "en", country: "US" }, logo_path: `${A}/logo.png` },
      { id: CLINIC_B, owner_id: B, plan: "active", profile: { name: "Beta Diş", language: "tr", country: "TR" }, logo_path: `${B}/logo.png` },
    ],
    dentvid_items: [
      video(A1, A, CLINIC_A),
      video(A2, A, CLINIC_A),
      video(A3, A, CLINIC_A),
      video(A_OLD, A, CLINIC_A, { week_of: "2026-01-05" }),
      video(A_REC, A, CLINIC_A, { kind: "recording" }),
      video(A_PENDING, A, CLINIC_A, { approval: "pending", title: "Not approved yet" }),
      video(B1, B, CLINIC_B, { title: "B's own video" }),
    ],
    dentvid_replacements: [],
    dentvid_skip_weeks: [],
    dentvid_share_links: [],
  };
});

/* ================================================================= #6 replacement */

describe("PATCH /api/dentvideo/items/[id]: a decline asks for one replacement", () => {
  it("a declined video of this week: one request for the session's clinic, and one delayed job that runs once", async () => {
    const r = await decide(A1, "rejected");
    expect(r).toEqual({ status: 200, body: { ok: true, replacement: "queued" } });
    expect(db.dentvid_replacements).toHaveLength(1);
    expect(db.dentvid_replacements[0]).toMatchObject({ source_item_id: A1, clinic_id: CLINIC_A, owner_id: A, week_of: WEEK, slot: 1, status: "queued" });
    expect(queued).toHaveLength(1);
    const [name, data, opts] = queued[0] as [string, Row, Row];
    expect(name).toBe("replacement");
    expect(data).toEqual({ sourceItemId: A1 });
    expect(opts).toMatchObject({ attempts: 1, delay: REPLACEMENT_JOB_OPTS.delay });
    expect(REPLACEMENT_JOB_OPTS.delay).toBeGreaterThanOrEqual(60_000);
    expect(String(opts.jobId)).toMatch(new RegExp(`^replacement:${A1}:\\d+$`));
  });

  it("the cap: two a clinic-week; the third decline is stored but asks for nothing", async () => {
    await decide(A1, "rejected");
    await decide(A2, "rejected");
    const third = await decide(A3, "rejected");
    expect(third).toEqual({ status: 200, body: { ok: true } });
    expect(db.dentvid_replacements.map((r) => r.slot)).toEqual([1, 2]);
    expect(queued).toHaveLength(2);
    // Declining the same video twice asks once.
    await decide(A1, "rejected");
    expect(db.dentvid_replacements).toHaveLength(2);
    expect(queued).toHaveLength(2);
  });

  it("an undo before the job ran takes the request back and frees the slot; a request that started stays", async () => {
    await decide(A1, "rejected");
    await decide(A1, "pending");
    expect(db.dentvid_replacements).toHaveLength(0);
    await decide(A1, "rejected");
    expect(db.dentvid_replacements).toHaveLength(1);
    db.dentvid_replacements[0].status = "working";
    await decide(A1, "approved");
    expect(db.dentvid_replacements).toHaveLength(1);
  });

  it("a replacement that is declined in turn asks for nothing (no loop), whichever way it is known", async () => {
    db.dentvid_items.find((i) => i.id === A2)!.topic = { replacementOf: A1 };
    expect((await decide(A2, "rejected")).body).toEqual({ ok: true });
    db.dentvid_replacements.push({ source_item_id: A1, clinic_id: CLINIC_A, owner_id: A, week_of: WEEK, slot: 1, status: "done", replacement_item_id: A3 });
    expect((await decide(A3, "rejected")).body).toEqual({ ok: true });
    expect(db.dentvid_replacements).toHaveLength(1);
    expect(queued).toHaveLength(0);
    expect(db.dentvid_items.find((i) => i.id === A3)!.approval).toBe("rejected");
  });

  it.each([
    ["cancelled", { plan: "cancelled" }],
    ["past due", { plan: "past_due" }],
    ["not paying yet", { plan: "trial" }],
    ["paused by the owner", { plan: "active", admin_paused_at: "2026-12-01T00:00:00Z" }],
  ])("a clinic that is %s: the decline is stored, no replacement is asked for", async (_n, patch) => {
    Object.assign(db.dentvid_clinics[0], patch);
    expect(await decide(A1, "rejected")).toEqual({ status: 200, body: { ok: true } });
    expect(db.dentvid_replacements).toHaveLength(0);
    expect(queued).toHaveLength(0);
  });

  it("not for an older week, a recording, or a week the clinic skipped", async () => {
    await decide(A_OLD, "rejected");
    await decide(A_REC, "rejected");
    db.dentvid_skip_weeks.push({ clinic_id: CLINIC_A, owner_id: A, week_of: WEEK });
    await decide(A1, "rejected");
    expect(db.dentvid_replacements).toHaveLength(0);
    expect(queued).toHaveLength(0);
  });

  it("clinic A cannot decline, or get a replacement for, clinic B's video", async () => {
    const r = await decide(B1, "rejected");
    expect(r.status).toBe(409);
    expect(db.dentvid_items.find((i) => i.id === B1)!.approval).toBe("approved");
    expect(db.dentvid_replacements).toHaveLength(0);
    expect(queued).toHaveLength(0);
    // And B's own decline uses B's clinic and B's two slots, untouched by A's.
    await decide(A1, "rejected");
    await decide(A2, "rejected");
    me = B;
    expect((await decide(B1, "rejected")).body).toEqual({ ok: true, replacement: "queued" });
    expect(db.dentvid_replacements.find((r) => r.source_item_id === B1)).toMatchObject({ clinic_id: CLINIC_B, owner_id: B, slot: 1 });
  });

  it("the queue is down: the decision still stands, the request is removed so nothing waits forever", async () => {
    queueDown = true;
    expect(await decide(A1, "rejected")).toEqual({ status: 200, body: { ok: true } });
    expect(db.dentvid_items.find((i) => i.id === A1)!.approval).toBe("rejected");
    expect(db.dentvid_replacements).toHaveLength(0);
  });

  it("before 0043 is applied the decision works as before", async () => {
    missing.add("dentvid_replacements");
    expect(await decide(A1, "rejected")).toEqual({ status: 200, body: { ok: true } });
    expect(await decide(A1, "pending")).toEqual({ status: 200, body: { ok: true } });
    expect(queued).toHaveLength(0);
  });

  it("signed out: 401, nothing changes", async () => {
    me = null;
    expect((await decide(A1, "rejected")).status).toBe(401);
    expect(db.dentvid_replacements).toHaveLength(0);
  });
});

/* ================================================================= #7 skip a week */

describe("/api/dentvideo/skip-weeks", () => {
  const weeks = skippableWeeks(NOW);
  const put = (body: unknown) => skip.PUT(req("PUT", body)).then(json);

  it("signed out: 401 on both", async () => {
    me = null;
    expect((await skip.GET()).status).toBe(401);
    expect((await put({ week: weeks[0], skip: true })).status).toBe(401);
    expect(db.dentvid_skip_weeks).toHaveLength(0);
  });

  it("lists the next weeks, none skipped, with the limits", async () => {
    const r = await json(await skip.GET());
    expect(r.body.available).toBe(true);
    expect(r.body.limits).toEqual({ max: SKIP_MAX, ahead: SKIP_AHEAD_WEEKS });
    expect((r.body.weeks as Row[]).map((w) => w.week)).toEqual(weeks);
    expect(weeks).toHaveLength(SKIP_AHEAD_WEEKS);
    expect(weeks[0] > deliveryWeek(NOW)).toBe(true);
    expect((r.body.weeks as Row[]).every((w) => w.skipped === false)).toBe(true);
  });

  it("skips a week for the session's clinic, whatever the body says, and takes it back", async () => {
    const r = await put({ week: weeks[1], skip: true, clinic_id: CLINIC_B, owner_id: B });
    expect(r.status).toBe(200);
    expect(r.body.message).toBe(WEEK_OPTIONS_TEXT.en.skip.saved);
    expect(db.dentvid_skip_weeks).toEqual([expect.objectContaining({ clinic_id: CLINIC_A, owner_id: A, week_of: weeks[1] })]);
    // Twice is once.
    await put({ week: weeks[1], skip: true });
    expect(db.dentvid_skip_weeks).toHaveLength(1);
    expect((await put({ week: weeks[1], skip: false })).status).toBe(200);
    expect(db.dentvid_skip_weeks).toHaveLength(0);
  });

  it("clinic A neither sees nor changes clinic B's skipped weeks", async () => {
    db.dentvid_skip_weeks.push({ clinic_id: CLINIC_B, owner_id: B, week_of: weeks[0] });
    const seen = await json(await skip.GET());
    expect((seen.body.weeks as Row[]).some((w) => w.skipped)).toBe(false);
    // A "takes back" the same week: B's row stays.
    expect((await put({ week: weeks[0], skip: false })).status).toBe(200);
    expect(db.dentvid_skip_weeks).toEqual([expect.objectContaining({ clinic_id: CLINIC_B, week_of: weeks[0] })]);
    // A skips it too: two rows, one each.
    await put({ week: weeks[0], skip: true });
    expect(db.dentvid_skip_weeks.map((r) => r.clinic_id).sort()).toEqual([CLINIC_A, CLINIC_B]);
    me = B;
    const b = await json(await skip.GET());
    expect((b.body.weeks as Row[]).filter((w) => w.skipped).map((w) => w.week)).toEqual([weeks[0]]);
  });

  it("limits: not the week being made now, not a past week, not further than the window, not a non-Monday, at most four", async () => {
    const dayAfter = new Date(Date.parse(`${weeks[0]}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    const tooFar = new Date(Date.parse(`${weeks[weeks.length - 1]}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
    for (const week of [deliveryWeek(NOW), "2026-01-05", tooFar, dayAfter]) {
      const r = await put({ week, skip: true });
      expect([r.status, r.body.code]).toEqual([409, "locked"]);
    }
    for (const body of [{ week: "soon", skip: true }, { week: weeks[0] }, { skip: true }, null]) expect((await put(body)).status).toBe(400);
    expect(db.dentvid_skip_weeks).toHaveLength(0);
    for (const week of weeks.slice(0, SKIP_MAX)) expect((await put({ week, skip: true })).status).toBe(200);
    const fifth = await put({ week: weeks[SKIP_MAX], skip: true });
    expect([fifth.status, fifth.body.code]).toEqual([409, "too_many"]);
    expect(fifth.body.error).toContain(String(SKIP_MAX));
    expect(db.dentvid_skip_weeks).toHaveLength(SKIP_MAX);
  });

  it("a skip of the week being delivered now can only be taken back", async () => {
    const current = deliveryWeek(NOW);
    db.dentvid_skip_weeks.push({ clinic_id: CLINIC_A, owner_id: A, week_of: current });
    const seen = await json(await skip.GET());
    expect((seen.body.weeks as Row[])[0]).toEqual({ week: current, skipped: true, current: true });
    expect((await put({ week: current, skip: false })).status).toBe(200);
    expect(db.dentvid_skip_weeks).toHaveLength(0);
  });

  it("before 0044 is applied: says so, stores nothing; rate limited: 429", async () => {
    missing.add("dentvid_skip_weeks");
    expect((await json(await skip.GET())).body).toMatchObject({ available: false, weeks: [] });
    expect((await put({ week: weeks[0], skip: true })).status).toBe(503);
    missing.clear();
    limited = ["rl:skipweeks:user:"];
    expect((await put({ week: weeks[0], skip: true })).status).toBe(429);
    expect(db.dentvid_skip_weeks).toHaveLength(0);
  });

  it("the billing sentence says, in every language, that nothing is credited or refunded", () => {
    for (const [locale, t] of Object.entries(WEEK_OPTIONS_TEXT)) {
      expect(t.skip.billing.length, locale).toBeGreaterThan(60);
      expect(t.skip.limit, locale).toContain("{max}");
      expect(t.skip.limit, locale).toContain("{ahead}");
      expect(t.skip.tooMany, locale).toContain("{max}");
      expect(t.skip.weekOf, locale).toContain("{date}");
    }
    expect(WEEK_OPTIONS_TEXT.en.skip.billing).toMatch(/not credited, refunded or made later/);
    expect(WEEK_OPTIONS_TEXT.en.skip.billing).toMatch(/charged as usual/);
  });
});

/* ================================================================= #8 share links */

describe("/api/dentvideo/share-links and the public pages", () => {
  const post = (body: unknown) => share.POST(req("POST", body)).then(json);
  const del = (body: unknown) => share.DELETE(req("DELETE", body)).then(json);
  const get = (qs: string) => share.GET(req("GET", undefined, `https://dentvideo.com/api/dentvideo/share-links?${qs}`)).then(json);

  it("signed out: 401 everywhere", async () => {
    me = null;
    expect((await get("kind=playlist")).status).toBe(401);
    expect((await post({ kind: "playlist" })).status).toBe(401);
    expect((await del({ kind: "playlist" })).status).toBe(401);
    expect(db.dentvid_share_links).toHaveLength(0);
  });

  it("creates the waiting-room link once (pressing twice gives the same one), for the session's clinic whatever the body says", async () => {
    expect((await get("kind=playlist")).body).toEqual({ url: null, available: true });
    const one = await post({ kind: "playlist", clinic_id: CLINIC_B, owner_id: B });
    const two = await post({ kind: "playlist" });
    expect(one.status).toBe(200);
    expect(two.body.url).toBe(one.body.url);
    expect(db.dentvid_share_links).toEqual([expect.objectContaining({ clinic_id: CLINIC_A, owner_id: A, kind: "playlist", item_id: null, revoked_at: null })]);
    expect(String(one.body.url)).toMatch(/\/tv\/[0-9a-f-]{36}\.[\w-]{32}$/);
    expect((await get("kind=playlist")).body.url).toBe(one.body.url);
  });

  it("the waiting-room page shows only that clinic's approved videos and its logo: nothing of clinic B, nothing unapproved", async () => {
    const { body } = await post({ kind: "playlist" });
    const res = await page(tv, tokenOf(body.url));
    expect(res.status).toBe(200);
    const html = await res.text();
    for (const vid of [A1, A2, A3, A_OLD, A_REC]) expect(html).toContain(`${A}/${vid}.mp4`);
    expect(html).toContain(`${A}/logo.png`);
    expect(html).toContain("Alpha Dental");
    expect(html).not.toContain(B);
    expect(html).not.toContain("Beta");
    expect(html).not.toContain(A_PENDING);
    expect(signed.every((p) => p.startsWith(`${A}/`))).toBe(true);
    // A page for a screen: no cookie, never cached or indexed, no referrer, nothing loaded from anyone else.
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-robots-tag")).toMatch(/noindex/);
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+href=|fbq\(|gtag\(|googletagmanager|umami|document\.cookie|localStorage|sendBeacon/i);
    // No address, phone, email or handle of the clinic: only its name and logo.
    expect(html).not.toMatch(/dr@clinic\.example|country|US\b/);
  });

  it("a declined or un-approved video leaves the page; the list for the screen is the same rule", async () => {
    const { body } = await post({ kind: "playlist" });
    db.dentvid_items.find((i) => i.id === A2)!.approval = "rejected";
    const list = (await (await page(tv, tokenOf(body.url), "?json=1")).json()) as { videos: { u: string }[] };
    expect(list.videos.map((v) => v.u).some((u) => u.includes(A2))).toBe(false);
    expect(list.videos).toHaveLength(4);
    expect(list.videos.every((v) => v.u.includes(`/${A}/`))).toBe(true);
  });

  it("a file that is not in the owner's own folder is never signed", async () => {
    db.dentvid_items.find((i) => i.id === A1)!.video_path = `${B}/${B1}.mp4`;
    db.dentvid_items.find((i) => i.id === A2)!.thumb_path = `${A}/../${B}/x.jpg`;
    const { body } = await post({ kind: "playlist" });
    const html = await (await page(tv, tokenOf(body.url))).text();
    expect(html).not.toContain(B);
    expect(signed.every((p) => p.startsWith(`${A}/`) && !p.includes(".."))).toBe(true);
  });

  it("clinic B cannot see, re-create or turn off clinic A's link; A turning it off stops the page at once and a new link is a new address", async () => {
    const { body } = await post({ kind: "playlist" });
    const token = tokenOf(body.url);
    me = B;
    expect((await get("kind=playlist")).body.url).toBeNull();
    expect((await del({ kind: "playlist" })).status).toBe(200);
    expect(db.dentvid_share_links[0].revoked_at).toBeNull();
    expect((await page(tv, token)).status).toBe(200);
    const bLink = await post({ kind: "playlist" });
    expect(bLink.body.url).not.toBe(body.url);
    const bHtml = await (await page(tv, tokenOf(bLink.body.url))).text();
    expect(bHtml).toContain(`${B}/${B1}.mp4`);
    expect(bHtml).not.toContain(A);
    me = A;
    expect((await del({ kind: "playlist" })).body).toEqual({ ok: true, url: null });
    const gone = await page(tv, token);
    expect(gone.status).toBe(404);
    const goneHtml = await gone.text();
    expect(goneHtml).toContain(SHARE_PAGES_TEXT.en.page.gone);
    expect(goneHtml).not.toContain("Alpha");
    expect((await page(tv, token, "?json=1")).status).toBe(404);
    const again = await post({ kind: "playlist" });
    expect(again.body.url).not.toBe(body.url);
    expect((await page(tv, tokenOf(again.body.url))).status).toBe(200);
  });

  it("a guessed, tampered or wrong-kind token is one plain 404", async () => {
    const { body } = await post({ kind: "playlist" });
    const token = tokenOf(body.url);
    const [linkId, sig] = token.split(".");
    const other = crypto.randomUUID();
    for (const bad of ["x", linkId, `${linkId}.${"a".repeat(32)}`, `${other}.${sig}`, `${token}.x`, shareToken("playlist", other, SECRET), shareToken("playlist", linkId, "another-secret")]) {
      expect((await page(tv, bad)).status, bad).toBe(404);
    }
    // The waiting-room token does not open the patient page, and the other way round.
    expect((await page(watch, token)).status).toBe(404);
    const v = await post({ kind: "video", itemId: A1 });
    expect((await page(tv, tokenOf(v.body.url))).status).toBe(404);
    expect((await page(watch, shareToken("video", linkId, SECRET))).status).toBe(404);
  });

  it("a patient link: one approved video of the session's clinic, and only that video on the page", async () => {
    const r = await post({ kind: "video", itemId: A1 });
    expect(r.status).toBe(200);
    expect(String(r.body.url)).toMatch(/\/watch\/[0-9a-f-]{36}\.[\w-]{32}$/);
    expect(db.dentvid_share_links).toEqual([expect.objectContaining({ clinic_id: CLINIC_A, owner_id: A, kind: "video", item_id: A1 })]);
    expect((await post({ kind: "video", itemId: A1 })).body.url).toBe(r.body.url);
    expect((await get(`kind=video&itemId=${A1}`)).body.url).toBe(r.body.url);
    const res = await page(watch, tokenOf(r.body.url));
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain(`${A}/${A1}.mp4`);
    expect(html).toContain("Video 1 of A");
    expect(html).toContain(SHARE_PAGES_TEXT.en.page.info.replace("{clinic}", "Alpha Dental"));
    for (const vid of [A2, A3, A_OLD, A_REC, A_PENDING, B1]) expect(html).not.toContain(vid);
    expect(html).not.toContain(B);
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(html).not.toMatch(/<script|<form|<input|<link[^>]+href=|fbq\(|gtag\(/i);
  });

  it("clinic A cannot make a patient link for clinic B's video, for a video that is not approved, or for an id that is not one", async () => {
    for (const itemId of [B1, A_PENDING, crypto.randomUUID()]) expect((await post({ kind: "video", itemId })).status).toBe(404);
    for (const body of [{ kind: "video" }, { kind: "video", itemId: "1 or 1=1" }, { kind: "everything" }, null]) expect((await post(body)).status).toBe(400);
    expect(db.dentvid_share_links).toHaveLength(0);
    // B's own link for its video is not A's to read or to turn off.
    me = B;
    const b = await post({ kind: "video", itemId: B1 });
    me = A;
    expect((await get(`kind=video&itemId=${B1}`)).body.url).toBeNull();
    await del({ kind: "video", itemId: B1 });
    expect(db.dentvid_share_links[0].revoked_at).toBeNull();
    expect((await page(watch, tokenOf(b.body.url))).status).toBe(200);
  });

  it("a patient link stops when the video is declined, and when the clinic turns the link off", async () => {
    const r = await post({ kind: "video", itemId: A1 });
    const token = tokenOf(r.body.url);
    db.dentvid_items.find((i) => i.id === A1)!.approval = "rejected";
    const declined = await page(watch, token);
    expect(declined.status).toBe(404);
    expect(await declined.text()).not.toContain(`${A1}.mp4`);
    db.dentvid_items.find((i) => i.id === A1)!.approval = "approved";
    expect((await page(watch, token)).status).toBe(200);
    expect((await del({ kind: "video", itemId: A1 })).status).toBe(200);
    expect((await page(watch, token)).status).toBe(404);
  });

  it("the pages speak the clinic's language and escape what a clinic typed", async () => {
    me = B;
    db.dentvid_clinics[1].profile = { name: `Beta <script>alert(1)</script> "Diş"`, language: "tr" };
    db.dentvid_items.find((i) => i.id === B1)!.title = `</script><img src=x onerror=alert(1)>`;
    const v = await post({ kind: "video", itemId: B1 });
    const html = await (await page(watch, tokenOf(v.body.url))).text();
    expect(html).toContain('lang="tr"');
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;script&gt;");
    const p = await post({ kind: "playlist" });
    const tvHtml = await (await page(tv, tokenOf(p.body.url))).text();
    expect(tvHtml).toContain(SHARE_PAGES_TEXT.tr.page.sound);
    expect(tvHtml.match(/<\/script>/g)).toHaveLength(1);
  });

  it("before 0045, without a secret, or over the limit: nothing is made and nothing of a clinic is shown", async () => {
    const live = await post({ kind: "playlist" });
    missing.add("dentvid_share_links");
    expect((await get("kind=playlist")).body).toEqual({ url: null, available: false });
    expect((await post({ kind: "playlist" })).status).toBe(503);
    expect((await page(tv, tokenOf(live.body.url))).status).toBe(404);
    missing.clear();
    limited = ["rl:share:ip:"];
    const busy = await page(tv, tokenOf(live.body.url));
    expect(busy.status).toBe(429);
    expect(await busy.text()).not.toContain("Alpha");
    limited = ["rl:sharelinks:user:"];
    expect((await post({ kind: "playlist" })).status).toBe(429);
    limited = [];
    delete process.env.DENTVIDEO_UNSUBSCRIBE_SECRET;
    delete process.env.WORKER_INTERNAL_TOKEN;
    expect((await post({ kind: "playlist" })).status).toBe(503);
    expect((await page(tv, tokenOf(live.body.url))).status).toBe(404);
    process.env.DENTVIDEO_UNSUBSCRIBE_SECRET = SECRET;
  });

  it("every language has the page texts, with the clinic placeholder where it belongs", () => {
    for (const [locale, t] of Object.entries(SHARE_PAGES_TEXT)) {
      expect(t.page.info, locale).toContain("{clinic}");
      expect(t.page.tvTitle, locale).toContain("{clinic}");
      for (const s of [t.tv.privacy, t.video.body, t.page.gone, t.page.empty, t.page.sound]) expect(s.length, locale).toBeGreaterThan(3);
    }
  });
});
