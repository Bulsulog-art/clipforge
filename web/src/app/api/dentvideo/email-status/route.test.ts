import { beforeEach, describe, expect, it, vi } from "vitest";
import { addressHash, loadEmailIssue, type EmailIssueStore } from "@/lib/dentvid/email-issues";

// "This address is right" on the email banner (RELIABILITY R5): clears the signed-in owner's own
// clinic's flag, found from the session alone.

const A = "aaaaaaaa-1111-4111-8111-111111111111";
const B = "bbbbbbbb-2222-4222-8222-222222222222";
const CLINICS: Record<string, string> = { "owner-a": A, "owner-b": B };
let user: { id: string; email: string } | null;
let deleted: string[];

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
const admin = {
  from: () => ({ delete: () => ({ eq: async (_k: string, v: string) => (deleted.push(v), { error: null }) }) }),
};

vi.mock("@/lib/dentvid/auth", () => ({ dvSession: async () => ({ db: sessionDb, user }) }));
vi.mock("@/lib/dentvid/billing-state", () => ({ adminOrNull: async () => admin }));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvErrors: async () => ({ signIn: "Please sign in", tooMany: "Too many" }) }));
vi.mock("@/lib/rate-limit-server", () => ({ rateLimited: async () => null }));

async function post(body?: unknown) {
  const { POST } = await import("./route");
  void body; // the route reads no body: any clinic id sent is ignored
  return POST();
}

beforeEach(() => {
  user = { id: "owner-a", email: "dr@a.example" };
  deleted = [];
});

describe("POST /api/dentvideo/email-status", () => {
  it("clears the signed-in owner's own clinic", async () => {
    expect((await post()).status).toBe(200);
    expect(deleted).toEqual([A]);
  });
  it("cross-clinic: owner B clears only B, whatever it sends", async () => {
    user = { id: "owner-b", email: "dr@b.example" };
    await post({ clinicId: A });
    expect(deleted).toEqual([B]);
  });
  it("401 signed out, 404 without a clinic; nothing cleared", async () => {
    user = null;
    expect((await post()).status).toBe(401);
    user = { id: "owner-x", email: "x@x.example" };
    expect((await post()).status).toBe(404);
    expect(deleted).toEqual([]);
  });
});

describe("loadEmailIssue (what the app shows)", () => {
  const store = (row: { kind: "bounced"; addressHash: string; at: string } | null, fail = false): EmailIssueStore => ({
    flag: async () => "flagged",
    read: async () => {
      if (fail) throw new Error("db down");
      return row;
    },
    clear: async () => {},
  });
  const row = { kind: "bounced" as const, addressHash: addressHash("dr@a.example"), at: "2026-12-05T09:00:00Z" };

  it("shows the problem only for the address it was reported for", async () => {
    expect(await loadEmailIssue(store(row), A, " DR@a.example ")).toEqual({ kind: "bounced", at: row.at });
    // The account's address changed since: the banner goes by itself.
    expect(await loadEmailIssue(store(row), A, "new@a.example")).toBeNull();
  });
  it("nothing without a row, an address, a store, or when the read fails", async () => {
    expect(await loadEmailIssue(store(null), A, "dr@a.example")).toBeNull();
    expect(await loadEmailIssue(store(row), A, null)).toBeNull();
    expect(await loadEmailIssue(null, A, "dr@a.example")).toBeNull();
    expect(await loadEmailIssue(store(row, true), A, "dr@a.example")).toBeNull();
  });
});
