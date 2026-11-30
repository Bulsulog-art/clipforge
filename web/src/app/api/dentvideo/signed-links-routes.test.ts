import { beforeEach, describe, expect, it, vi } from "vitest";
import { approveToken } from "@/lib/dentvid/approve-link";
import { unsubscribeToken } from "@/lib/dentvid/unsubscribe-token";

/**
 * The two no-login links in DentVideo's emails, end to end through the real
 * routes, the real handlers and the real Supabase store code
 * (supabaseApproveStore, supabaseLifecycleStore), against an in-memory Liman
 * holding two clinics. These routes run on the service role (no RLS), so the
 * token and the store's own filters are the only thing between clinic A's
 * link and clinic B's rows. lib/dentvid/approve-link.test.ts and
 * unsubscribe.test.ts test the handlers with a fake store; this file tests
 * the store queries and the route wiring.
 *
 *   /api/dentvideo/approve      "Approve all" from the week-ready email
 *   /api/dentvideo/unsubscribe  reminder opt-out (RFC 8058)
 */

const SECRET = "test-unsub-secret";
const CLINIC_A = "aaaaaaaa-0000-4000-8000-00000000000a";
const CLINIC_B = "bbbbbbbb-0000-4000-8000-00000000000b";
const WEEK = "2026-11-30";
const OTHER_WEEK = "2026-11-23";

type Row = Record<string, unknown>;
let db: Record<string, Row[]>;
let limited: boolean;
let failing: string | null;
let events: unknown[][];

function query(table: string) {
  const filters: ((r: Row) => boolean)[] = [];
  let op: "select" | "update" = "select";
  let payload: Row = {};
  let returning = false;
  let single = false;
  let limitN = Infinity;
  const run = () => {
    if (failing === table) return { data: null, error: { code: "XX000", message: "liman down" } };
    const hit = (db[table] ?? []).filter((r) => filters.every((f) => f(r)));
    if (op === "update") {
      hit.forEach((r) => Object.assign(r, payload));
      return { data: returning ? hit.map((r) => ({ ...r })) : null, error: null };
    }
    const m = hit.slice(0, limitN);
    return { data: single ? (m[0] ? { ...m[0] } : null) : m.map((r) => ({ ...r })), error: null };
  };
  const q = {
    select: () => (op !== "select" && (returning = true), q),
    update: (p: Row) => ((op = "update"), (payload = p), q),
    eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
    in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), q),
    is: (k: string, v: unknown) => (filters.push((r) => (r[k] ?? null) === v), q),
    order: () => q,
    limit: (n: number) => ((limitN = n), q),
    maybeSingle: async () => ((single = true), run()),
    then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve().then(run).then(ok, bad),
  };
  return q;
}

vi.mock("@/lib/dentvid/supabase", () => ({ BUCKET: "dentvid", dvAdmin: () => ({ from: (t: string) => query(t) }) }));
vi.mock("@/lib/rate-limit-server", () => ({
  limitChecks: async () => (limited ? { ok: false, remaining: 0, retryAfterSec: 60 } : { ok: true, remaining: 10, retryAfterSec: 0 }),
}));
vi.mock("@/lib/dentvid/events-server", () => ({ recordEvent: async (...a: unknown[]) => void events.push(a) }));

process.env.DENTVIDEO_UNSUBSCRIBE_SECRET = SECRET;
const approve = await import("./approve/route");
const unsub = await import("./unsubscribe/route");

const item = (id: string, clinic: string, over: Row = {}): Row => ({
  id,
  clinic_id: clinic,
  owner_id: clinic === CLINIC_A ? "owner-a" : "owner-b",
  week_of: WEEK,
  kind: "generated",
  status: "ready",
  approval: "pending",
  title: `video ${id}`,
  created_at: "2026-11-29T10:00:00Z",
  ...over,
});

const approveUrl = (t: string) => `https://dentvideo.com/api/dentvideo/approve?t=${encodeURIComponent(t)}`;
const unsubUrl = (t: string) => `https://dentvideo.com/api/dentvideo/unsubscribe?t=${encodeURIComponent(t)}`;
const req = (url: string, method: "GET" | "POST", headers: Record<string, string> = {}) => new Request(url, { method, headers: { "x-forwarded-for": "203.0.113.9", ...headers } });
const approvals = () => Object.fromEntries((db.dentvid_items ?? []).map((r) => [r.id, r.approval]));
const optOuts = () => Object.fromEntries((db.dentvid_clinics ?? []).map((r) => [r.id, r.email_opt_out_at ?? null]));

beforeEach(() => {
  limited = false;
  failing = null;
  events = [];
  db = {
    dentvid_clinics: [
      { id: CLINIC_A, owner_id: "owner-a", plan: "active", profile: { language: "en" }, email_opt_out_at: null },
      { id: CLINIC_B, owner_id: "owner-b", plan: "active", profile: { language: "tr" }, email_opt_out_at: null },
    ],
    dentvid_items: [
      item("a1", CLINIC_A),
      item("a2", CLINIC_A),
      item("a-flagged", CLINIC_A, { status: "flagged" }),
      item("a-declined", CLINIC_A, { approval: "declined" }),
      item("a-old-week", CLINIC_A, { week_of: OTHER_WEEK }),
      item("a-recording", CLINIC_A, { kind: "recording" }),
      item("b1", CLINIC_B),
      item("b2", CLINIC_B),
    ],
  };
});

describe("GET/POST /api/dentvideo/approve", () => {
  const tokenA = () => approveToken(CLINIC_A, WEEK, SECRET);

  it("GET lists clinic A's ready videos of that week and changes nothing", async () => {
    const before = approvals();
    const r = await approve.GET(req(approveUrl(tokenA()), "GET"));
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("referrer-policy")).toBe("no-referrer");
    const html = await r.text();
    expect(html).toContain("video a1");
    expect(html).toContain("video a2");
    expect(html).not.toContain("video b1");
    expect(html).not.toContain("video a-flagged");
    expect(approvals()).toEqual(before);
  });

  it("POST approves exactly clinic A's ready, pending, generated videos of that week — nothing of clinic B", async () => {
    const r = await approve.POST(req(approveUrl(tokenA()), "POST"));
    expect(r.status).toBe(200);
    expect(approvals()).toEqual({
      a1: "approved",
      a2: "approved",
      "a-flagged": "pending",
      "a-declined": "declined",
      "a-old-week": "pending",
      "a-recording": "pending",
      b1: "pending",
      b2: "pending",
    });
    expect(events).toEqual([
      ["video_approved", { clinicId: CLINIC_A }],
      ["video_approved", { clinicId: CLINIC_A }],
    ]);
    // A second tap approves nothing more.
    await approve.POST(req(approveUrl(tokenA()), "POST"));
    expect(events).toHaveLength(2);
  });

  it("clinic A's token with clinic B's id swapped in is refused (400) and approves nothing", async () => {
    const forged = tokenA().replace(CLINIC_A, CLINIC_B);
    const r = await approve.POST(req(approveUrl(forged), "POST"));
    expect(r.status).toBe(400);
    expect(Object.values(approvals()).filter((v) => v === "approved")).toHaveLength(0);
  });

  it("a token signed with another secret, or for another week, approves nothing", async () => {
    for (const t of [approveToken(CLINIC_B, WEEK, "not-the-secret"), tokenA().replace(WEEK, OTHER_WEEK), "", "garbage"]) {
      const r = await approve.POST(req(approveUrl(t), "POST"));
      expect(r.status, t).toBe(400);
    }
    expect(Object.values(approvals()).filter((v) => v === "approved")).toHaveLength(0);
  });

  it("an unsubscribe token for the same clinic can never approve", async () => {
    const r = await approve.POST(req(approveUrl(unsubscribeToken(CLINIC_A, SECRET)), "POST"));
    expect(r.status).toBe(400);
    expect(approvals().a1).toBe("pending");
  });

  it("a clinic that no longer pays approves nothing", async () => {
    db.dentvid_clinics[0].plan = "cancelled";
    const r = await approve.POST(req(approveUrl(tokenA()), "POST"));
    expect(r.status).toBe(200);
    expect(approvals().a1).toBe("pending");
  });

  it("429 when rate-limited, before the token is even read", async () => {
    limited = true;
    const r = await approve.POST(req(approveUrl(tokenA()), "POST"));
    expect(r.status).toBe(429);
    expect(r.headers.get("retry-after")).toBe("60");
    expect(approvals().a1).toBe("pending");
  });

  it("a database failure is a 503 error page, never 'approved'", async () => {
    failing = "dentvid_items";
    const r = await approve.POST(req(approveUrl(tokenA()), "POST"));
    expect(r.status).toBe(503);
    expect(events).toHaveLength(0);
  });
});

describe("GET/POST /api/dentvideo/unsubscribe", () => {
  it("GET confirms and changes nothing (mail scanners open links)", async () => {
    const r = await unsub.GET(req(unsubUrl(unsubscribeToken(CLINIC_A, SECRET)), "GET"));
    expect(r.status).toBe(200);
    expect(r.headers.get("x-robots-tag")).toBe("noindex");
    expect(optOuts()).toEqual({ [CLINIC_A]: null, [CLINIC_B]: null });
  });

  it("POST opts out clinic A only; clinic B keeps its reminders", async () => {
    const r = await unsub.POST(req(unsubUrl(unsubscribeToken(CLINIC_A, SECRET)), "POST", { accept: "text/html" }));
    expect(r.status).toBe(200);
    const o = optOuts();
    expect(o[CLINIC_A]).toEqual(expect.any(String));
    expect(o[CLINIC_B]).toBeNull();
  });

  it("one-click POST from a mail client answers plain text", async () => {
    const r = await unsub.POST(req(unsubUrl(unsubscribeToken(CLINIC_B, SECRET)), "POST"));
    expect(r.status).toBe(200);
    expect(await r.text()).toBe("unsubscribed");
    expect(optOuts()[CLINIC_A]).toBeNull();
  });

  it("a forged token (clinic B's id on clinic A's signature, another secret, an approve token) opts nobody out", async () => {
    const forged = unsubscribeToken(CLINIC_A, SECRET).replace(CLINIC_A, CLINIC_B);
    for (const t of [forged, unsubscribeToken(CLINIC_B, "not-the-secret"), approveToken(CLINIC_B, WEEK, SECRET), ""]) {
      const r = await unsub.POST(req(unsubUrl(t), "POST"));
      expect(r.status, t).toBe(400);
    }
    expect(optOuts()).toEqual({ [CLINIC_A]: null, [CLINIC_B]: null });
  });

  it("429 when rate-limited, and nobody is opted out", async () => {
    limited = true;
    const r = await unsub.POST(req(unsubUrl(unsubscribeToken(CLINIC_A, SECRET)), "POST"));
    expect(r.status).toBe(429);
    expect(optOuts()[CLINIC_A]).toBeNull();
  });

  it("a database failure on POST is a 503, never 'unsubscribed'", async () => {
    failing = "dentvid_clinics";
    const r = await unsub.POST(req(unsubUrl(unsubscribeToken(CLINIC_A, SECRET)), "POST"));
    expect(r.status).toBe(503);
    expect(await r.text()).toBe("error");
  });
});
