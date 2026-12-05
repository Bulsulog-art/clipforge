import { beforeEach, describe, expect, it, vi } from "vitest";
import { addressHash, loadEmailIssue, type EmailIssueStore, type IssueRow } from "@/lib/dentvid/email-issues";
import type { OwnerAlert } from "@/lib/dentvid/ops-alert";

// "This address is right" on the email banner (RELIABILITY R5). Resend still suppresses the
// address, so the click records a confirmation (confirmed_at, the row is kept) and alerts the
// owner to lift the suppression. The clinic is found from the session alone.

const A = "aaaaaaaa-1111-4111-8111-111111111111";
const B = "bbbbbbbb-2222-4222-8222-222222222222";
const CLINICS: Record<string, string> = { "owner-a": A, "owner-b": B };
type Row = { kind: string; address_hash: string; last_at: string; confirmed_at: string | null };
let user: { id: string; email: string } | null;
let rows: Record<string, Row>;
let alerts: OwnerAlert[];
let alertResult: string;

const sessionDb = {
  from: () => {
    const filters: [string, unknown][] = [];
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => (filters.push([k, v]), q),
      maybeSingle: async () => {
        const owner = String(filters.find(([k]) => k === "owner_id")?.[1]);
        return { data: CLINICS[owner] ? { id: CLINICS[owner] } : null, error: null };
      },
    };
    return q;
  },
};
// The service-role client: dentvid_email_issues (read + conditional update). There is no delete.
const admin = {
  from: (table: string) => {
    expect(table).toBe("dentvid_email_issues");
    const filters: Record<string, unknown> = {};
    let patch: Partial<Row> | null = null;
    const q = {
      select: () => q,
      update: (p: Partial<Row>) => ((patch = p), q),
      eq: (k: string, v: unknown) => ((filters[k] = v), q),
      is: (k: string, v: unknown) => {
        filters[`is:${k}`] = v;
        const r = rows[String(filters.clinic_id)];
        if (patch && r && r.confirmed_at === null) Object.assign(r, patch);
        return Promise.resolve({ error: null });
      },
      maybeSingle: async () => ({ data: rows[String(filters.clinic_id)] ?? null, error: null }),
    };
    return q;
  },
};

vi.mock("@/lib/dentvid/auth", () => ({ dvSession: async () => ({ db: sessionDb, user }) }));
vi.mock("@/lib/dentvid/billing-state", () => ({ adminOrNull: async () => admin }));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvErrors: async () => ({ signIn: "Please sign in", tooMany: "Too many" }) }));
vi.mock("@/lib/rate-limit-server", () => ({ rateLimited: async () => null }));
vi.mock("@/lib/dentvid/ops-server", () => ({
  clinicRefFor: async (_db: unknown, id: string) => ({ id, name: `Clinic ${id.slice(0, 1)}` }),
  raiseOwnerAlert: async (a: OwnerAlert) => (alerts.push(a), alertResult),
}));

async function post(body?: unknown) {
  const { POST } = await import("./route");
  void body; // the route reads no body: any clinic id sent is ignored
  return POST();
}
const row = (kind: string, confirmed: string | null = null): Row => ({ kind, address_hash: "a".repeat(64), last_at: "2026-12-04T09:00:00Z", confirmed_at: confirmed });

beforeEach(() => {
  user = { id: "owner-a", email: "dr@a.example" };
  rows = { [A]: row("bounced"), [B]: row("complained") };
  alerts = [];
  alertResult = "sent";
});

describe("POST /api/dentvideo/email-status", () => {
  it("bounced: records the confirmation (row kept) and alerts the owner in Turkish to lift the suppression", async () => {
    const res = await post();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, recorded: true });
    expect(rows[A].kind).toBe("bounced");
    expect(rows[A].confirmed_at).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].titleTr).toBe("Klinik e-posta adresini doğruladı: Resend engelini kaldırın");
    expect(alerts[0].key).toBe(`email_confirmed:${A}`);
    expect(alerts[0].clinic?.id).toBe(A);
    expect(alerts[0].todo.join(" ")).toMatch(/Suppressions/);
    expect(rows[B].confirmed_at).toBeNull();
  });
  it("complained: the owner is told it was a spam report and to ask before lifting it", async () => {
    user = { id: "owner-b", email: "dr@b.example" };
    await post();
    expect(alerts[0].what.join(" ")).toMatch(/spam/);
    expect(alerts[0].todo.join(" ")).toMatch(/ask before/);
    expect(rows[B].confirmed_at).not.toBeNull();
  });
  it("the alert was not delivered (failed, muted, disabled, no recipient): nothing recorded, 500, the banner stays", async () => {
    for (const r of ["failed", "muted", "disabled", "no_recipient"]) {
      alertResult = r;
      expect((await post()).status, r).toBe(500);
      expect(rows[A].confirmed_at, r).toBeNull();
    }
  });
  it("a deduped alert (second click the same day) still records", async () => {
    alertResult = "deduped";
    expect((await post()).status).toBe(200);
    expect(rows[A].confirmed_at).not.toBeNull();
  });
  it("already confirmed, a delay row, or no row: no alert, nothing changes", async () => {
    rows[A] = row("bounced", "2026-12-04T10:00:00Z");
    expect(await (await post()).json()).toEqual({ ok: true, recorded: false });
    expect(rows[A].confirmed_at).toBe("2026-12-04T10:00:00Z");
    rows[A] = row("delayed");
    await post();
    expect(rows[A].confirmed_at).toBeNull();
    delete rows[A];
    expect((await post()).status).toBe(200);
    expect(alerts).toEqual([]);
  });
  it("cross-clinic: owner B confirms only B, whatever it sends", async () => {
    user = { id: "owner-b", email: "dr@b.example" };
    await post({ clinicId: A });
    expect(rows[A].confirmed_at).toBeNull();
    expect(rows[B].confirmed_at).not.toBeNull();
    expect(alerts.map((a) => a.clinic?.id)).toEqual([B]);
  });
  it("401 signed out, 404 without a clinic; nothing recorded", async () => {
    user = null;
    expect((await post()).status).toBe(401);
    user = { id: "owner-x", email: "x@x.example" };
    expect((await post()).status).toBe(404);
    expect(rows[A].confirmed_at).toBeNull();
    expect(alerts).toEqual([]);
  });
});

describe("loadEmailIssue (what the app shows)", () => {
  const store = (r: IssueRow | null, fail = false): EmailIssueStore => ({
    flag: async () => ({ outcome: "flagged", delays: 0 }),
    clearDelayed: async () => false,
    read: async () => {
      if (fail) throw new Error("db down");
      return r;
    },
    confirm: async () => r,
  });
  const r: IssueRow = { kind: "bounced", addressHash: addressHash("dr@a.example"), at: "2026-12-05T09:00:00Z", confirmedAt: null };

  it("shows the problem only for the address it was reported for", async () => {
    expect(await loadEmailIssue(store(r), A, " DR@a.example ")).toEqual({ kind: "bounced", at: r.at });
    // The account's address changed since: the banner goes by itself.
    expect(await loadEmailIssue(store(r), A, "new@a.example")).toBeNull();
  });
  it("a confirmed row and a delay row are never shown", async () => {
    expect(await loadEmailIssue(store({ ...r, confirmedAt: "2026-12-05T10:00:00Z" }), A, "dr@a.example")).toBeNull();
    expect(await loadEmailIssue(store({ ...r, kind: "delayed" }), A, "dr@a.example")).toBeNull();
  });
  it("nothing without a row, an address, a store, or when the read fails", async () => {
    expect(await loadEmailIssue(store(null), A, "dr@a.example")).toBeNull();
    expect(await loadEmailIssue(store(r), A, null)).toBeNull();
    expect(await loadEmailIssue(null, A, "dr@a.example")).toBeNull();
    expect(await loadEmailIssue(store(r, true), A, "dr@a.example")).toBeNull();
  });
});
