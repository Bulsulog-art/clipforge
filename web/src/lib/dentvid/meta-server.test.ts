import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { applyMetaWithdrawal, consentWithdrawn, metaWithdrawnAppMetadata, recordMetaPurchase, recordMetaRegistration, recordMetaSignup, META_WITHDRAWN_KEY } from "./meta-server";
import { purchaseEventId, registrationEventId } from "./meta-capi";
import { DV_LIST_PRICES } from "./pricing";
import { verifiedAppMetadata } from "./verify-email";

const config = { pixelId: "123456789012345", token: "t", version: "v24.0" };
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const FBC_A = `fb.1.1764500000000.IwAR-clinicA-click-0001`;
const FBC_B = `fb.1.1764500000000.IwAR-clinicB-click-0002`;
const CONSENTED = "2026-12-01T09:00:00.000Z";

type Account = { id: string; email: string; app_metadata: Record<string, unknown> };
const verified = (email: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({ product: "dentvideo", ...verifiedAppMetadata(email, "code"), ...extra });

/**
 * Two clinics' owners in the database; every read, delete and account write is
 * filtered by owner / clinic id and recorded, so a test can prove which
 * account a call touched.
 */
function fakeDb(
  opts: {
    consentError?: { message: string; code?: string };
    deleteError?: { message: string; code?: string };
    updateError?: { message: string };
    accounts?: Record<string, Partial<Account>>;
  } = {},
) {
  const consents: Record<string, { fbc: string | null; fbp: string | null; user_agent: string; consented_at: string }> = {
    "owner-a": { fbc: FBC_A, fbp: "fb.1.1764500000000.1116446470", user_agent: "UA-A", consented_at: CONSENTED },
    "owner-b": { fbc: FBC_B, fbp: null, user_agent: "UA-B", consented_at: CONSENTED },
  };
  const clinics: Record<string, { profile: { country: string; name: string } }> = {
    "clinic-a": { profile: { country: "GB", name: "Example Dental One" } },
    "clinic-b": { profile: { country: "DE", name: "Praxis B" } },
    "clinic-c": { profile: { country: "TR", name: "Klinik C" } },
  };
  const accounts: Record<string, Account> = {
    "owner-a": { id: "owner-a", email: "a@clinic-a.example", app_metadata: verified("a@clinic-a.example") },
    "owner-b": { id: "owner-b", email: "b@clinic-b.example", app_metadata: verified("b@clinic-b.example") },
    "owner-c": { id: "owner-c", email: "c@clinic-c.example", app_metadata: verified("c@clinic-c.example") },
  };
  for (const [id, a] of Object.entries(opts.accounts ?? {})) accounts[id] = { ...accounts[id], ...a } as Account;
  const reads: string[] = [];
  const deletes: string[] = [];
  const updates: { id: string; attrs: Record<string, unknown> }[] = [];
  const db = {
    from: (table: string) => ({
      select: () => ({
        eq: (col: string, val: string) => ({
          maybeSingle: async () => {
            reads.push(`${table}.${col}=${val}`);
            if (table === "dentvid_meta_consents") return opts.consentError ? { data: null, error: opts.consentError } : { data: consents[val] ?? null, error: null };
            if (table === "dentvid_clinics") return { data: clinics[val] ?? null, error: null };
            return { data: null, error: null };
          },
        }),
      }),
      delete: () => ({
        eq: async (col: string, val: string) => {
          deletes.push(`${table}.${col}=${val}`);
          if (opts.deleteError) return { error: opts.deleteError };
          if (table === "dentvid_meta_consents" && col === "owner_id") delete consents[val];
          return { error: null };
        },
      }),
    }),
    auth: {
      admin: {
        getUserById: async (id: string) => ({ data: { user: accounts[id] ?? null }, error: null }),
        updateUserById: async (id: string, attrs: { app_metadata?: Record<string, unknown> }) => {
          updates.push({ id, attrs });
          if (opts.updateError) return { data: null, error: opts.updateError };
          if (accounts[id] && attrs.app_metadata) accounts[id].app_metadata = { ...accounts[id].app_metadata, ...attrs.app_metadata };
          return { data: { user: accounts[id] }, error: null };
        },
      },
    },
  };
  return { db: db as unknown as SupabaseClient, reads, deletes, updates, consents, accounts };
}

function capture(status = 200) {
  const bodies: Record<string, unknown>[] = [];
  const f = vi.fn(async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    return new Response("{}", { status });
  });
  return { f: f as unknown as typeof fetch, bodies, calls: f };
}

describe("Meta Purchase / Subscribe from the Dodo webhook (first payment)", () => {
  it("env unset: off, no database read, no request", async () => {
    const { db, reads } = fakeDb();
    const { f, calls } = capture();
    expect(await recordMetaPurchase(db, { id: "clinic-a", owner_id: "owner-a" }, "starter", { config: null, fetchImpl: f })).toBe("off");
    expect(reads).toEqual([]);
    expect(calls).not.toHaveBeenCalled();
  });

  it("no consent row for the owner: nothing sent", async () => {
    const { db } = fakeDb();
    const { f, calls } = capture();
    expect(await recordMetaPurchase(db, { id: "clinic-c", owner_id: "owner-c" }, "starter", { config, fetchImpl: f })).toBe("no consent");
    expect(calls).not.toHaveBeenCalled();
  });

  it("consented: Purchase + Subscribe with the list price in the clinic's currency, a stable event id, the owner's hashed email and THEIR Meta ids only", async () => {
    const { db, reads } = fakeDb();
    const { f, bodies } = capture();
    expect(await recordMetaPurchase(db, { id: "clinic-b", owner_id: "owner-b" }, "practice", { config, fetchImpl: f })).toBe("sent");
    const events = bodies[0].data as { event_name: string; event_id: string; user_data: Record<string, unknown>; custom_data: unknown }[];
    expect(events.map((e) => e.event_name)).toEqual(["Purchase", "Subscribe"]);
    expect(events[0].event_id).toBe(purchaseEventId("clinic-b"));
    expect(events[1].event_id).toBe(`${purchaseEventId("clinic-b")}-sub`);
    for (const e of events) {
      expect(e.custom_data).toEqual({ value: DV_LIST_PRICES.practice.EUR, currency: "EUR" });
      expect(e.user_data).toEqual({ em: [sha("b@clinic-b.example")], fbc: FBC_B, client_user_agent: "UA-B" });
    }
    // Cross-clinic: only owner-b's and clinic-b's rows were read; nothing of clinic A or its name went out.
    expect(reads).toEqual(["dentvid_meta_consents.owner_id=owner-b", "dentvid_clinics.id=clinic-b"]);
    const sent = JSON.stringify(bodies);
    expect(sent).not.toMatch(/clinic-a|Example Dental One|Praxis B|IwAR-clinicA|b@clinic-b/);

    const gb = capture();
    await recordMetaPurchase(db, { id: "clinic-a", owner_id: "owner-a" }, "starter", { config, fetchImpl: gb.f });
    expect((gb.bodies[0].data as { custom_data: unknown }[])[0].custom_data).toEqual({ value: 49, currency: "USD" });
  });

  it("Group (no list price) sends nothing; a Meta error or a lookup error is reported, never thrown", async () => {
    const { db } = fakeDb();
    const ok = capture();
    expect(await recordMetaPurchase(db, { id: "clinic-a", owner_id: "owner-a" }, "group", { config, fetchImpl: ok.f })).toBe("no price");
    expect(ok.calls).not.toHaveBeenCalled();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const bad = capture(500);
    expect(await recordMetaPurchase(db, { id: "clinic-a", owner_id: "owner-a" }, "starter", { config, fetchImpl: bad.f })).toBe("failed");
    const broken = fakeDb({ consentError: { message: "connection refused" } });
    expect(await recordMetaPurchase(broken.db, { id: "clinic-a", owner_id: "owner-a" }, "starter", { config, fetchImpl: ok.f })).toBe("failed");
    const missing = fakeDb({ consentError: { message: 'relation "dentvid_meta_consents" does not exist', code: "42P01" } });
    expect(await recordMetaPurchase(missing.db, { id: "clinic-a", owner_id: "owner-a" }, "starter", { config, fetchImpl: ok.f })).toBe("no consent");
    warn.mockRestore();
  });
});


describe("Meta Purchase after a withdrawal (security round 2026-12-02 M3b)", () => {
  it("a withdrawal recorded on the account after the consent: nothing sent, the stale row is deleted", async () => {
    const { db, deletes } = fakeDb({ accounts: { "owner-a": { app_metadata: verified("a@clinic-a.example", { [META_WITHDRAWN_KEY]: "2026-12-02T08:00:00.000Z" }) } } });
    const { f, calls } = capture();
    expect(await recordMetaPurchase(db, { id: "clinic-a", owner_id: "owner-a" }, "starter", { config, fetchImpl: f })).toBe("withdrawn");
    expect(calls).not.toHaveBeenCalled();
    expect(deletes).toEqual(["dentvid_meta_consents.owner_id=owner-a"]);
  });

  it("a consent given after the recorded withdrawal counts again (the newest answer wins)", async () => {
    const { db } = fakeDb({ accounts: { "owner-a": { app_metadata: verified("a@clinic-a.example", { [META_WITHDRAWN_KEY]: "2026-11-30T08:00:00.000Z" }) } } });
    const { f, calls } = capture();
    expect(await recordMetaPurchase(db, { id: "clinic-a", owner_id: "owner-a" }, "starter", { config, fetchImpl: f })).toBe("sent");
    expect(calls).toHaveBeenCalledTimes(1);
  });

  it("cross-clinic: B's withdrawal never stops A's purchase, and A's purchase never touches B's row", async () => {
    const { db, deletes } = fakeDb({ accounts: { "owner-b": { app_metadata: verified("b@clinic-b.example", { [META_WITHDRAWN_KEY]: "2026-12-02T08:00:00.000Z" }) } } });
    const { f, bodies } = capture();
    expect(await recordMetaPurchase(db, { id: "clinic-a", owner_id: "owner-a" }, "starter", { config, fetchImpl: f })).toBe("sent");
    expect(JSON.stringify(bodies)).not.toMatch(/clinicB|b@clinic-b/);
    expect(deletes).toEqual([]);
  });

  it("an unconfirmed address (M3a): the payment is still reported, without the hashed email", async () => {
    const { db } = fakeDb({ accounts: { "owner-a": { app_metadata: { product: "dentvideo" } } } });
    const { f, bodies } = capture();
    expect(await recordMetaPurchase(db, { id: "clinic-a", owner_id: "owner-a" }, "starter", { config, fetchImpl: f })).toBe("sent");
    for (const e of bodies[0].data as { user_data: Record<string, unknown> }[]) expect(e.user_data).not.toHaveProperty("em");
  });
});

describe("Meta at sign-up: the consent is kept, nothing is sent (security round 2026-12-02 M3a)", () => {
  const signal = { consent: "granted" as const, eventId: "abcdefgh-9", fbc: FBC_A, fbp: "fb.1.1764500000000.1116446470" };

  it("pixel not configured: nothing stored, no event id", async () => {
    const upsert = vi.fn();
    const db = { from: () => ({ upsert }) } as unknown as SupabaseClient;
    expect(await recordMetaSignup(db, { ownerId: "o", signal, userAgent: "UA" }, { pixelId: null })).toEqual({ stored: "off", eventId: null });
    expect(upsert).not.toHaveBeenCalled();
  });

  it("pixel on: the consent and Meta's ids are kept (no email), and the event id for the browser's own event is the account's registration id", async () => {
    const upsert = vi.fn(async () => ({ error: null }));
    const db = { from: () => ({ upsert }) } as unknown as SupabaseClient;
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const r = await recordMetaSignup(db, { ownerId: "o", signal, userAgent: "UA" }, { pixelId: "123456789012345" });
    vi.unstubAllGlobals();
    expect(r).toEqual({ stored: "stored", eventId: registrationEventId("o") });
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ owner_id: "o", fbc: FBC_A, fbp: signal.fbp, user_agent: "UA" }), { onConflict: "owner_id", ignoreDuplicates: true });
    expect(Object.keys((upsert.mock.calls[0] as unknown[])[0] as object)).not.toContain("email");
    // No request at all: nothing reaches Meta before the address is proven.
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("the registration event id: stable per account, different between accounts, nothing of the id readable", () => {
    expect(registrationEventId("owner-a")).toBe(registrationEventId("owner-a"));
    expect(registrationEventId("owner-a")).not.toBe(registrationEventId("owner-b"));
    expect(registrationEventId("owner-a")).toMatch(/^dvreg-[0-9a-f]{32}$/);
    expect(registrationEventId("owner-a")).not.toContain("owner");
  });
});

describe("Meta CompleteRegistration once the address is confirmed (security round 2026-12-02 M3a)", () => {
  it("unconfirmed address: nothing with the email (nothing at all) is sent", async () => {
    const { db } = fakeDb({ accounts: { "owner-a": { app_metadata: { product: "dentvideo" } } } });
    const { f, calls } = capture();
    expect(await recordMetaRegistration(db, "owner-a", { config, fetchImpl: f })).toBe("unverified");
    // Verified for an earlier address does not count for the current one.
    const changed = fakeDb({ accounts: { "owner-a": { email: "new@clinic-a.example", app_metadata: verified("a@clinic-a.example") } } });
    expect(await recordMetaRegistration(changed.db, "owner-a", { config, fetchImpl: f })).toBe("unverified");
    expect(calls).not.toHaveBeenCalled();
  });

  it("confirmed: exactly one CompleteRegistration with the hashed email, the account's own Meta ids and the browser's event id", async () => {
    const { db, reads } = fakeDb();
    const { f, bodies, calls } = capture();
    expect(await recordMetaRegistration(db, "owner-a", { config, fetchImpl: f })).toBe("sent");
    expect(calls).toHaveBeenCalledTimes(1);
    const events = bodies[0].data as Record<string, unknown>[];
    expect(events).toEqual([
      {
        event_name: "CompleteRegistration",
        event_time: expect.any(Number),
        event_id: registrationEventId("owner-a"),
        action_source: "website",
        event_source_url: expect.stringMatching(/\/start$/),
        user_data: { em: [sha("a@clinic-a.example")], fbc: FBC_A, fbp: "fb.1.1764500000000.1116446470", client_user_agent: "UA-A" },
      },
    ]);
    expect(reads).toEqual(["dentvid_meta_consents.owner_id=owner-a"]);
    expect(JSON.stringify(bodies)).not.toMatch(/a@clinic-a|clinicB|b@clinic-b/);
  });

  it("no consent row (the browser did not accept the prompt), the pixel or token unset, or an internal account: nothing sent", async () => {
    const { db } = fakeDb();
    const { f, calls } = capture();
    expect(await recordMetaRegistration(db, "owner-c", { config, fetchImpl: f })).toBe("no consent");
    expect(await recordMetaRegistration(db, "owner-a", { config: null, fetchImpl: f })).toBe("off");
    const internal = fakeDb({ accounts: { "owner-a": { app_metadata: verified("a@clinic-a.example", { internal: true }) } } });
    expect(await recordMetaRegistration(internal.db, "owner-a", { config, fetchImpl: f })).toBe("off");
    const missing = fakeDb({ consentError: { message: 'relation "dentvid_meta_consents" does not exist', code: "42P01" } });
    expect(await recordMetaRegistration(missing.db, "owner-a", { config, fetchImpl: f })).toBe("no consent");
    expect(calls).not.toHaveBeenCalled();
  });

  it("withdrawn after the consent: nothing sent and the row goes", async () => {
    const { db, deletes } = fakeDb({ accounts: { "owner-a": { app_metadata: verified("a@clinic-a.example", { [META_WITHDRAWN_KEY]: "2026-12-02T08:00:00.000Z" }) } } });
    const { f, calls } = capture();
    expect(await recordMetaRegistration(db, "owner-a", { config, fetchImpl: f })).toBe("withdrawn");
    expect(calls).not.toHaveBeenCalled();
    expect(deletes).toEqual(["dentvid_meta_consents.owner_id=owner-a"]);
  });

  it("a Meta error, a network failure or a lookup error is reported, never thrown", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { db } = fakeDb();
    expect(await recordMetaRegistration(db, "owner-a", { config, fetchImpl: capture(500).f })).toBe("failed");
    const down = vi.fn(async () => {
      throw new Error("ETIMEDOUT");
    }) as unknown as typeof fetch;
    expect(await recordMetaRegistration(db, "owner-a", { config, fetchImpl: down })).toBe("failed");
    const broken = fakeDb({ consentError: { message: "connection refused" } });
    expect(await recordMetaRegistration(broken.db, "owner-a", { config, fetchImpl: capture().f })).toBe("failed");
    const throwing = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => Promise.reject(new Error("boom")) }) }) }) } as unknown as SupabaseClient;
    expect(await recordMetaRegistration(throwing, "owner-a", { config, fetchImpl: capture().f })).toBe("failed");
    warn.mockRestore();
  });
});

describe("a withdrawal reaching an account (security round 2026-12-02 M3b)", () => {
  const NOW = new Date("2026-12-02T10:00:00.000Z");

  it("deletes that owner's row and records the withdrawal on that account only (A's never touches B's)", async () => {
    const { db, deletes, updates, consents } = fakeDb();
    expect(await applyMetaWithdrawal(db, "owner-a", { now: NOW })).toBe("applied");
    expect(deletes).toEqual(["dentvid_meta_consents.owner_id=owner-a"]);
    expect(updates).toEqual([{ id: "owner-a", attrs: { app_metadata: { [META_WITHDRAWN_KEY]: NOW.toISOString() } } }]);
    expect(consents["owner-a"]).toBeUndefined();
    expect(consents["owner-b"]).toBeDefined();
  });

  it("then no event goes for A, while B's still do", async () => {
    const { db } = fakeDb();
    await applyMetaWithdrawal(db, "owner-a", { now: NOW });
    const { f, calls } = capture();
    expect(await recordMetaRegistration(db, "owner-a", { config, fetchImpl: f })).toBe("no consent");
    expect(await recordMetaPurchase(db, { id: "clinic-a", owner_id: "owner-a" }, "starter", { config, fetchImpl: f })).toBe("no consent");
    expect(calls).not.toHaveBeenCalled();
    expect(await recordMetaPurchase(db, { id: "clinic-b", owner_id: "owner-b" }, "starter", { config, fetchImpl: f })).toBe("sent");
  });

  it("the row could not be deleted: the record on the account still stops every event", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { db, consents } = fakeDb({ deleteError: { message: "connection reset" } });
    expect(await applyMetaWithdrawal(db, "owner-a", { now: NOW })).toBe("applied");
    expect(consents["owner-a"]).toBeDefined();
    const { f, calls } = capture();
    expect(await recordMetaPurchase(db, { id: "clinic-a", owner_id: "owner-a" }, "starter", { config, fetchImpl: f })).toBe("withdrawn");
    expect(await recordMetaRegistration(db, "owner-a", { config, fetchImpl: f })).toBe("withdrawn");
    expect(calls).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("only the record failed: the row is gone, so nothing is sent either; both failed: 'failed' (the browser keeps it and tries again)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const onlyRow = fakeDb({ updateError: { message: "admin API down" } });
    expect(await applyMetaWithdrawal(onlyRow.db, "owner-a", { now: NOW })).toBe("applied");
    expect(onlyRow.consents["owner-a"]).toBeUndefined();
    const neither = fakeDb({ deleteError: { message: "down" }, updateError: { message: "down" } });
    expect(await applyMetaWithdrawal(neither.db, "owner-a", { now: NOW })).toBe("failed");
    const missingTable = fakeDb({ deleteError: { message: 'relation "dentvid_meta_consents" does not exist', code: "42P01" }, updateError: { message: "down" } });
    expect(await applyMetaWithdrawal(missingTable.db, "owner-a", { now: NOW })).toBe("applied");
    const throwing = { from: () => ({ delete: () => ({ eq: async () => Promise.reject(new Error("boom")) }) }), auth: { admin: { updateUserById: async () => Promise.reject(new Error("boom")) } } } as unknown as SupabaseClient;
    expect(await applyMetaWithdrawal(throwing, "owner-a")).toBe("failed");
    warn.mockRestore();
  });

  it("consentWithdrawn: older or equal consent is covered, newer is not, an unreadable record or consent time counts as withdrawn", () => {
    const app = metaWithdrawnAppMetadata(NOW);
    expect(consentWithdrawn("2026-12-01T00:00:00Z", app)).toBe(true);
    expect(consentWithdrawn(NOW.toISOString(), app)).toBe(true);
    expect(consentWithdrawn("2026-12-03T00:00:00Z", app)).toBe(false);
    expect(consentWithdrawn("2026-12-01T00:00:00Z", {})).toBe(false);
    expect(consentWithdrawn("2026-12-01T00:00:00Z", null)).toBe(false);
    expect(consentWithdrawn("2026-12-01T00:00:00Z", { [META_WITHDRAWN_KEY]: "garbage" })).toBe(true);
    expect(consentWithdrawn("2026-12-01T00:00:00Z", { [META_WITHDRAWN_KEY]: 12 })).toBe(true);
    expect(consentWithdrawn(null, app)).toBe(true);
  });
});
