import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { recordMetaPurchase, recordMetaSignup } from "./meta-server";
import { purchaseEventId } from "./meta-capi";
import { DV_LIST_PRICES } from "./pricing";

const config = { pixelId: "123456789012345", token: "t", version: "v24.0" };
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const FBC_A = `fb.1.1764500000000.IwAR-clinicA-click-0001`;
const FBC_B = `fb.1.1764500000000.IwAR-clinicB-click-0002`;

/** Two clinics' owners in the database; every read is filtered by owner / clinic id. */
function fakeDb(opts: { consentError?: { message: string; code?: string } } = {}) {
  const consents: Record<string, { fbc: string; fbp: string | null; user_agent: string }> = {
    "owner-a": { fbc: FBC_A, fbp: "fb.1.1764500000000.111", user_agent: "UA-A" },
    "owner-b": { fbc: FBC_B, fbp: null, user_agent: "UA-B" },
  };
  const clinics: Record<string, { profile: { country: string; name: string } }> = {
    "clinic-a": { profile: { country: "GB", name: "Example Dental One" } },
    "clinic-b": { profile: { country: "DE", name: "Praxis B" } },
    "clinic-c": { profile: { country: "TR", name: "Klinik C" } },
  };
  const emails: Record<string, string> = { "owner-a": "a@clinic-a.example", "owner-b": "b@clinic-b.example", "owner-c": "c@clinic-c.example" };
  const reads: string[] = [];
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
    }),
    auth: { admin: { getUserById: async (id: string) => ({ data: { user: emails[id] ? { id, email: emails[id] } : null }, error: null }) } },
  };
  return { db: db as unknown as SupabaseClient, reads };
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

describe("Meta CompleteRegistration from the sign-up", () => {
  it("pixel not configured: nothing stored, nothing sent", async () => {
    const upsert = vi.fn();
    const { f, calls } = capture();
    const db = { from: () => ({ upsert }) } as unknown as SupabaseClient;
    const r = await recordMetaSignup(db, { ownerId: "o", email: "a@b.example", signal: { consent: "granted", eventId: "abcdefgh-9" }, userAgent: "UA" }, { pixelId: null, config, fetchImpl: f });
    expect(r).toEqual({ stored: "off", sent: "off" });
    expect(upsert).not.toHaveBeenCalled();
    expect(calls).not.toHaveBeenCalled();
  });

  it("pixel on, Conversions API token missing: the consent is kept for later, nothing is sent", async () => {
    const upsert = vi.fn(async () => ({ error: null }));
    const { f, calls } = capture();
    const db = { from: () => ({ upsert }) } as unknown as SupabaseClient;
    const r = await recordMetaSignup(db, { ownerId: "o", email: "a@b.example", signal: { consent: "granted", eventId: "abcdefgh-9" }, userAgent: "UA" }, { pixelId: "123456789012345", config: null, fetchImpl: f });
    expect(r).toEqual({ stored: "stored", sent: "off" });
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ owner_id: "o", fbc: null, fbp: null, clicked_at: null }), { onConflict: "owner_id", ignoreDuplicates: true });
    expect(calls).not.toHaveBeenCalled();
  });
});
