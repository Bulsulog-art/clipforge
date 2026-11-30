import { beforeEach, describe, expect, it, vi } from "vitest";
import { APP_TEXT } from "@/content/dentvideo-app";
import { accountText } from "@/content/dentvideo-account";

/**
 * POST /api/dentvideo/account/export — the route wrapper around lib/dentvid/account
 * (the lib has its own tests). Here: the session check, the two rate limits, the
 * 500 that replaces a partial export, and clinic A never receiving clinic B's rows,
 * even if row-level security or the service-role filter let them through.
 * In-memory Liman; nothing leaves the process.
 */

const A = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const B = "2d0c5e8a-3f4b-4c7d-9e0f-1a2b3c4d5e6f";
const CLINIC_A = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const CLINIC_B = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";

type Row = Record<string, unknown>;
type Err = { code?: string; message: string } | null;

let sessionUser: { id: string; email: string; created_at: string } | null;
let limitedPrefix: string | null;
let rateKeys: string[];
/** RLS off and query filters ignored: the owner's client returns every clinic's rows, files and links (the lib must still filter). */
let rlsLeaky: boolean;
/** The service role ignores the clinic_id filter. */
let serviceLeaky: boolean;
/** Store failures to inject, by table name or "storage.list" / "storage.sign". */
let failing: Set<string>;
/** Tables answering PostgREST "undefined table" (migration not applied). */
let missing: Set<string>;
let serviceAsked: string[];

const tables = (): Record<string, Row[]> => ({
  dentvid_clinics: [
    { id: CLINIC_A, owner_id: A, profile: { name: "Clinic A", language: "de" }, plan: "active", logo_path: `${A}/logo.png` },
    { id: CLINIC_B, owner_id: B, profile: { name: "Clinic B", language: "tr" }, plan: "active", logo_path: `${B}/logo.png` },
  ],
  dentvid_items: [
    { id: "item-a", owner_id: A, clinic_id: CLINIC_A, title: "Floss A", video_path: `${A}/videos/item-a.mp4`, created_at: "2026-11-01T00:00:00Z" },
    { id: "item-b", owner_id: B, clinic_id: CLINIC_B, title: "Floss B", video_path: `${B}/videos/item-b.mp4`, created_at: "2026-11-01T00:00:00Z" },
  ],
  dentvid_subscriptions: [
    { dodo_subscription_id: "sub_A", clinic_id: CLINIC_A, status: "active" },
    { dodo_subscription_id: "sub_B", clinic_id: CLINIC_B, status: "active" },
  ],
  dentvid_payments: [
    { dodo_payment_id: "pay_A", clinic_id: CLINIC_A },
    { dodo_payment_id: "pay_B", clinic_id: CLINIC_B },
  ],
  dentvid_email_log: [{ clinic_id: CLINIC_A, kind: "welcome" }, { clinic_id: CLINIC_B, kind: "welcome" }],
  dentvid_email_sends: [{ clinic_id: CLINIC_A, kind: "ready" }, { clinic_id: CLINIC_B, kind: "ready" }],
  dentvid_events: [{ clinic_id: CLINIC_A, name: "clinic_saved" }, { clinic_id: CLINIC_B, name: "clinic_saved" }],
});
const FILES = [`${A}/logo.png`, `${A}/videos/item-a.mp4`, `${B}/logo.png`, `${B}/videos/item-b.mp4`];

/** `owner` = the signed-in user (RLS client); null = service role. */
function fakeDb(owner: string | null) {
  const data = tables();
  const from = (table: string) => {
    const filters: [string, unknown][] = [];
    const run = (): { data: Row[] | null; error: Err } => {
      if (owner === null) serviceAsked.push(`${table} ${JSON.stringify(filters)}`);
      if (missing.has(table)) return { data: null, error: { code: "42P01", message: `relation "public.${table}" does not exist` } };
      if (failing.has(table)) return { data: null, error: { code: "57014", message: "canceling statement due to statement timeout" } };
      let rows = data[table] ?? [];
      if (owner !== null && !rlsLeaky) rows = rows.filter((r) => r.owner_id === owner);
      // Leaky = the store answers with every row, whatever the query asked for.
      const leaky = owner === null ? serviceLeaky : rlsLeaky;
      const filtered = leaky ? rows : rows.filter((r) => filters.every(([k, v]) => r[k] === v));
      return { data: filtered.map((r) => ({ ...r })), error: null };
    };
    const q = {
      select: () => q,
      order: () => q,
      limit: () => q,
      eq: (k: string, v: unknown) => (filters.push([k, v]), q),
      maybeSingle: async () => {
        const r = run();
        return { data: r.data?.[0] ?? null, error: r.error };
      },
      then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => Promise.resolve(run()).then(resolve, reject),
    };
    return q;
  };
  const visible = (p: string) => rlsLeaky || owner === null || p.startsWith(`${owner}/`);
  const storage = {
    from: () => ({
      list: async (prefix: string) => {
        if (failing.has("storage.list")) return { data: null, error: { message: "storage unavailable" } };
        const names = new Map<string, boolean>();
        for (const p of FILES.filter(visible)) {
          if (!p.startsWith(`${prefix}/`)) continue;
          const [head, ...more] = p.slice(prefix.length + 1).split("/");
          names.set(head, more.length > 0 || names.get(head) === true);
        }
        return { data: [...names].map(([name, folder]) => (folder ? { name, id: null, metadata: null } : { name, id: `id-${name}`, metadata: { size: 10, mimetype: "video/mp4" } })), error: null };
      },
      createSignedUrls: async (paths: string[]) => {
        if (failing.has("storage.sign")) return { data: null, error: { message: "signing unavailable" } };
        // Leaky: it also signs every other file it can see, asked for or not.
        const signed = rlsLeaky ? [...new Set([...paths, ...FILES])] : paths.filter(visible);
        return { data: signed.map((p) => ({ path: p, signedUrl: `https://liman.example/sign/${p}?t=1`, error: null })), error: null };
      },
    }),
  };
  return { from, storage };
}

vi.mock("@/lib/dentvid/auth", () => ({ dvSession: async () => ({ user: sessionUser, db: sessionUser ? fakeDb(sessionUser.id) : null }) }));
vi.mock("@/lib/dentvid/supabase", () => ({ BUCKET: "dentvid", dvAdmin: () => fakeDb(null) }));
vi.mock("@/lib/dentvid/locale-server", () => ({
  dvErrors: async () => APP_TEXT.en.errors,
  dvLocale: async (l?: string) => (l === "de" || l === "tr" ? l : "en"),
}));
vi.mock("@/lib/rate-limit-server", async () => {
  const { NextResponse } = await import("next/server");
  return {
    rateLimited: async (checks: { key: string }[], msg: () => string | Promise<string>) => {
      rateKeys.push(...checks.map((c) => c.key));
      return limitedPrefix && checks.some((c) => c.key.startsWith(limitedPrefix!)) ? NextResponse.json({ error: await msg() }, { status: 429 }) : null;
    },
  };
});

async function exportAs() {
  const { POST } = await import("./route");
  const res = await POST();
  const text = await res.text();
  return { status: res.status, headers: res.headers, text, body: JSON.parse(text) as Record<string, unknown> };
}

const asA = () => (sessionUser = { id: A, email: "a@clinic-a.example", created_at: "2026-10-01T00:00:00Z" });
const asB = () => (sessionUser = { id: B, email: "b@clinic-b.example", created_at: "2026-10-02T00:00:00Z" });

beforeEach(() => {
  sessionUser = null;
  limitedPrefix = null;
  rateKeys = [];
  rlsLeaky = false;
  serviceLeaky = false;
  failing = new Set();
  missing = new Set();
  serviceAsked = [];
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/dentvideo/account/export: success", () => {
  it("returns the whole export as a JSON download, not cached", async () => {
    asA();
    const r = await exportAs();
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(r.headers.get("content-disposition")).toMatch(/^attachment; filename="dentvideo-export-\d{4}-\d{2}-\d{2}\.json"$/);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.body.format).toBe("dentvideo-export/1");
    expect(r.body.account).toEqual({ id: A, email: "a@clinic-a.example", created_at: "2026-10-01T00:00:00Z" });
    expect((r.body.clinic as Row).id).toBe(CLINIC_A);
    expect((r.body.clinic as Row).logo_url).toBe(`https://liman.example/sign/${A}/logo.png?t=1`);
    expect((r.body.videos as Row[]).map((v) => v.id)).toEqual(["item-a"]);
    expect((r.body.files as Row[]).map((f) => f.path).sort()).toEqual([`${A}/logo.png`, `${A}/videos/item-a.mp4`]);
    const rec = r.body.records as Record<string, Row[]>;
    expect(rec.subscriptions.map((s) => s.dodo_subscription_id)).toEqual(["sub_A"]);
    expect(rec.payments.map((p) => p.dodo_payment_id)).toEqual(["pay_A"]);
    expect(rec.emails).toHaveLength(1);
    expect(rec.email_sends).toHaveLength(1);
    expect(rec.events).toHaveLength(1);
  });

  it("checks both per-user limits, keyed by the signed-in user", async () => {
    asA();
    await exportAs();
    expect(rateKeys).toEqual([`rl:export:user:${A}`, `rl:export:day:${A}`]);
  });
});

describe("POST /api/dentvideo/account/export: refusals", () => {
  it("401 when signed out, and nothing is read", async () => {
    const r = await exportAs();
    expect(r.status).toBe(401);
    expect(r.body).toEqual({ error: APP_TEXT.en.errors.signIn });
    expect(serviceAsked).toEqual([]);
    expect(rateKeys).toEqual([]);
  });

  it("429 when either limit is reached, and nothing is read", async () => {
    asA();
    for (const prefix of ["rl:export:user:", "rl:export:day:"]) {
      limitedPrefix = prefix;
      const r = await exportAs();
      expect(r.status).toBe(429);
      expect(r.body).toEqual({ error: APP_TEXT.en.errors.tooMany });
    }
    expect(serviceAsked).toEqual([]);
  });
});

describe("POST /api/dentvideo/account/export: a store error is a 500, never a partial export", () => {
  const cases: [string, string][] = [
    ["the clinic row", "dentvid_clinics"],
    ["the videos", "dentvid_items"],
    ["the storage listing", "storage.list"],
    ["the download links", "storage.sign"],
    ["the subscriptions (service role)", "dentvid_subscriptions"],
    ["the payments (service role)", "dentvid_payments"],
    ["the email log (service role)", "dentvid_email_log"],
    ["the email sends (service role)", "dentvid_email_sends"],
    ["the events (service role)", "dentvid_events"],
  ];
  it.each(cases)("%s cannot be read → 500 in the clinic's language, no export body", async (_label, what) => {
    asA();
    failing = new Set([what]);
    const r = await exportAs();
    expect(r.status).toBe(500);
    // Clinic A's profile language is German; when the clinic row itself fails, the fallback is English.
    const lang = what === "dentvid_clinics" ? "en" : "de";
    expect(r.body).toEqual({ error: accountText(lang).errors.exportFailed });
    expect(r.text).not.toContain("dentvideo-export/1");
    expect(r.text).not.toContain("liman.example/sign");
    expect(r.headers.get("content-disposition")).toBeNull();
  });

  it("a service-role table that is not migrated yet is not an error (empty list, 200)", async () => {
    asA();
    missing = new Set(["dentvid_email_sends"]);
    const r = await exportAs();
    expect(r.status).toBe(200);
    expect((r.body.records as Record<string, Row[]>).email_sends).toEqual([]);
    expect((r.body.records as Record<string, Row[]>).subscriptions).toHaveLength(1);
  });
});

describe("POST /api/dentvideo/account/export: clinic A never receives clinic B's data", () => {
  const leaksB = (text: string) => [B, CLINIC_B, "Clinic B", "item-b", "sub_B", "pay_B"].filter((s) => text.includes(s));

  it("with RLS and filters working as designed", async () => {
    asA();
    const r = await exportAs();
    expect(r.status).toBe(200);
    expect(leaksB(r.text)).toEqual([]);
    // Every service-role read is scoped to A's clinic id, taken from A's own row.
    expect(serviceAsked.length).toBeGreaterThan(0);
    expect(serviceAsked.every((q) => q.includes(CLINIC_A) && !q.includes(CLINIC_B))).toBe(true);
  });

  it("even if RLS let every clinic's rows and files through, and the service role ignored the clinic filter", async () => {
    asA();
    rlsLeaky = true;
    serviceLeaky = true;
    const r = await exportAs();
    expect(r.status).toBe(200);
    expect(leaksB(r.text)).toEqual([]);
    expect((r.body.clinic as Row).id).toBe(CLINIC_A);
    expect((r.body.videos as Row[]).map((v) => v.id)).toEqual(["item-a"]);
    expect((r.body.files as Row[]).every((f) => String(f.path).startsWith(`${A}/`))).toBe(true);
  });

  it("and B, signed in, gets B's export and none of A's", async () => {
    asB();
    serviceLeaky = true;
    const r = await exportAs();
    expect(r.status).toBe(200);
    expect((r.body.account as Row).id).toBe(B);
    expect((r.body.clinic as Row).id).toBe(CLINIC_B);
    expect((r.body.records as Record<string, Row[]>).subscriptions.map((s) => s.dodo_subscription_id)).toEqual(["sub_B"]);
    for (const s of [A, CLINIC_A, "Clinic A", "item-a", "sub_A", "pay_A"]) expect(r.text).not.toContain(s);
  });

  it("B against a store that answers with A's rows first: nothing of A's, rather than A's clinic under B's name", async () => {
    asB();
    rlsLeaky = true;
    serviceLeaky = true;
    const r = await exportAs();
    expect(r.status).toBe(200);
    expect((r.body.account as Row).id).toBe(B);
    for (const s of [A, CLINIC_A, "Clinic A", "item-a", "sub_A", "pay_A"]) expect(r.text).not.toContain(s);
  });
});
