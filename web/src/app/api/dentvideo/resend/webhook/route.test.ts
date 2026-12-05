import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryReplayStore } from "@/lib/webhook-replay";
import { addressHash } from "@/lib/dentvid/email-issues";
import { signSvix, verifySvix } from "@/lib/dentvid/resend-webhook";
import type { OwnerAlert } from "@/lib/dentvid/ops-alert";

// RELIABILITY R5: Resend's bounce / spam / delay events, Svix-signed, flag the one clinic whose
// account address it was, alert the owner, and never touch another clinic.

const SECRET = "whsec_" + Buffer.from("a-test-signing-secret-of-32-bytes!").toString("base64");
const A = "aaaaaaaa-1111-4111-8111-111111111111";
const B = "bbbbbbbb-2222-4222-8222-222222222222";
const OWNERS: Record<string, { clinicId: string } | { problem: "several clinics" | "no clinic" | "lookup failed" }> = {
  "dr@a.example": { clinicId: A },
  "dr@b.example": { clinicId: B },
  "shared@x.example": { problem: "several clinics" },
  "broken@x.example": { problem: "lookup failed" },
};

/** dentvid_email_issues in memory, behind the slice of the Supabase client the store uses. */
const rows = new Map<string, Record<string, unknown>>();
let tableMissing = false;
const db = {
  from(table: string) {
    if (table !== "dentvid_email_issues") throw new Error(`unexpected table ${table}`);
    const filters: [string, unknown][] = [];
    const missing = { data: null, error: { code: "42P01", message: 'relation "dentvid_email_issues" does not exist' } };
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => (filters.push([k, v]), q),
      maybeSingle: async () => (tableMissing ? missing : { data: rows.get(String(filters.find(([k]) => k === "clinic_id")?.[1])) ?? null, error: null }),
      upsert: async (row: Record<string, unknown>) => {
        if (tableMissing) return missing;
        rows.set(String(row.clinic_id), { ...rows.get(String(row.clinic_id)), ...row });
        return { error: null };
      },
    };
    return q;
  },
};

const raised: OwnerAlert[] = [];
const sigFailures = vi.fn(async () => {});
let replay: MemoryReplayStore | null;
let dvAdminCalls = 0;

vi.mock("@/lib/dentvid/supabase", () => ({ dvAdmin: () => (dvAdminCalls++, db) }));
vi.mock("@/lib/dentvid/billing-webhook", () => ({ clinicByOwnerEmail: async (_db: unknown, email: string) => OWNERS[email] ?? { problem: "no clinic" } }));
vi.mock("@/lib/dentvid/ops-server", () => ({
  raiseOwnerAlert: async (a: OwnerAlert) => (raised.push(a), "sent"),
  clinicRefFor: async (_db: unknown, id: string) => ({ id, name: id === A ? "Clinic A" : "Clinic B" }),
  noteWebhookSignatureFailure: () => sigFailures(),
}));
vi.mock("@/lib/rate-limit-server", () => ({ rateLimited: async () => null, replayStore: () => replay }));

const now = () => Math.floor(Date.now() / 1000);
const bounce = (to: string | string[], type = "email.bounced") =>
  JSON.stringify({ type, created_at: "2026-12-05T09:00:00Z", data: { email_id: "em_1", to: Array.isArray(to) ? to : [to], subject: "Your videos are ready", bounce: { type: "Permanent", subType: "General", message: "mailbox does not exist" } } });

async function post(body: string, opts: { id?: string; ts?: number; secret?: string; signature?: string | null } = {}) {
  const id = opts.id ?? "msg_1";
  const ts = String(opts.ts ?? now());
  const headers: Record<string, string> = { "content-type": "application/json", "svix-id": id, "svix-timestamp": ts };
  const sig = opts.signature === undefined ? signSvix(opts.secret ?? SECRET, id, ts, body) : opts.signature;
  if (sig !== null) headers["svix-signature"] = sig;
  const { POST } = await import("./route");
  return POST(new Request("https://dentvideo.com/api/dentvideo/resend/webhook", { method: "POST", headers, body }));
}

beforeEach(() => {
  vi.stubEnv("RESEND_WEBHOOK_SECRET", SECRET);
  rows.clear();
  raised.length = 0;
  sigFailures.mockClear();
  replay = new MemoryReplayStore();
  tableMissing = false;
  dvAdminCalls = 0;
});

describe("Svix signature (verifySvix)", () => {
  const body = bounce("dr@a.example");
  it("accepts Svix's own scheme, with several signatures in the header (key rotation)", () => {
    const ts = String(now());
    const good = signSvix(SECRET, "msg_x", ts, body);
    expect(verifySvix({ secret: SECRET, id: "msg_x", timestamp: ts, signature: good, body })).toBe(true);
    expect(verifySvix({ secret: SECRET, id: "msg_x", timestamp: ts, signature: `v1,AAAA ${good}`, body })).toBe(true);
  });
  it("refuses a changed body, id or timestamp, another version tag, and a missing header", () => {
    const ts = String(now());
    const good = signSvix(SECRET, "msg_x", ts, body);
    expect(verifySvix({ secret: SECRET, id: "msg_x", timestamp: ts, signature: good, body: body + " " })).toBe(false);
    expect(verifySvix({ secret: SECRET, id: "msg_y", timestamp: ts, signature: good, body })).toBe(false);
    expect(verifySvix({ secret: SECRET, id: "msg_x", timestamp: String(Number(ts) + 1), signature: good, body })).toBe(false);
    expect(verifySvix({ secret: SECRET, id: "msg_x", timestamp: ts, signature: good.replace("v1,", "v2,"), body })).toBe(false);
    expect(verifySvix({ secret: SECRET, id: "msg_x", timestamp: ts, signature: null, body })).toBe(false);
  });
  it("allows 5 minutes of clock difference either way, not more", () => {
    const sign = (ts: number) => signSvix(SECRET, "m", String(ts), body);
    const t = 1_800_000_000;
    expect(verifySvix({ secret: SECRET, id: "m", timestamp: String(t - 300), signature: sign(t - 300), body, nowSec: t })).toBe(true);
    expect(verifySvix({ secret: SECRET, id: "m", timestamp: String(t + 300), signature: sign(t + 300), body, nowSec: t })).toBe(true);
    expect(verifySvix({ secret: SECRET, id: "m", timestamp: String(t - 301), signature: sign(t - 301), body, nowSec: t })).toBe(false);
    expect(verifySvix({ secret: SECRET, id: "m", timestamp: String(t + 301), signature: sign(t + 301), body, nowSec: t })).toBe(false);
  });
});

describe("POST /api/dentvideo/resend/webhook", () => {
  it("a signed bounce flags the clinic whose address it was and alerts the owner", async () => {
    const res = await post(bounce("Dr@A.example"));
    expect(res.status).toBe(200);
    expect(rows.get(A)).toMatchObject({ kind: "bounced", address_hash: addressHash("dr@a.example"), last_event_id: "msg_1", events: 1 });
    expect(rows.get(A)?.detail).toContain("mailbox does not exist");
    expect(raised).toHaveLength(1);
    expect(raised[0]).toMatchObject({ key: `email_issue:${A}:bounced`, severity: "urgent", titleTr: "Kliniğe e-posta ulaşmadı (geri döndü)", clinic: { id: A } });
    expect(raised[0].todo.join(" ")).toMatch(/suppression list/);
  });

  it("unsigned, badly signed or signed with another secret: 401, nothing read or written", async () => {
    const body = bounce("dr@a.example");
    expect((await post(body, { signature: null })).status).toBe(401);
    expect((await post(body, { signature: "v1,bm90LWEtc2lnbmF0dXJl" })).status).toBe(401);
    expect((await post(body, { secret: "whsec_" + Buffer.from("some-other-secret-entirely-000000").toString("base64") })).status).toBe(401);
    expect(rows.size).toBe(0);
    expect(raised).toEqual([]);
    expect(dvAdminCalls).toBe(0);
    expect(sigFailures).toHaveBeenCalledTimes(3);
  });

  it("a stale (or far-future) timestamp: 401, even with a valid signature for it", async () => {
    expect((await post(bounce("dr@a.example"), { ts: now() - 600 })).status).toBe(401);
    expect((await post(bounce("dr@a.example"), { ts: now() + 600 })).status).toBe(401);
    expect(rows.size).toBe(0);
    expect(raised).toEqual([]);
  });

  it("a replayed svix-id has no second effect (Redis), and none when Redis is down either (the row keeps the id)", async () => {
    const body = bounce("dr@a.example");
    expect((await post(body, { id: "msg_r" })).status).toBe(200);
    const again = await post(body, { id: "msg_r" });
    expect(await again.json()).toEqual({ ok: true, duplicate: true });
    replay = null;
    expect((await post(body, { id: "msg_r" })).status).toBe(200);
    expect(rows.get(A)?.events).toBe(1);
    expect(raised).toHaveLength(1);
    // A new delivery (another id) is a new event.
    await post(body, { id: "msg_r2" });
    expect(rows.get(A)?.events).toBe(2);
  });

  it("missing secret: 503 and nothing done (fail closed)", async () => {
    vi.stubEnv("RESEND_WEBHOOK_SECRET", "");
    const res = await post(bounce("dr@a.example"));
    expect(res.status).toBe(503);
    expect(rows.size).toBe(0);
    expect(raised).toEqual([]);
    expect(dvAdminCalls).toBe(0);
  });

  it("cross-clinic: clinic A's bounce never flags clinic B; an address shared by several clinics flags none", async () => {
    await post(bounce("dr@a.example"), { id: "m1" });
    expect([...rows.keys()]).toEqual([A]);
    expect(raised.every((a) => a.clinic?.id === A)).toBe(true);
    await post(bounce("shared@x.example"), { id: "m2" });
    expect([...rows.keys()]).toEqual([A]);
    expect(raised).toHaveLength(1);
    // Our own and Resend's test addresses are never a clinic.
    await post(bounce(["delivered@resend.dev", "hello@dentvideo.com"]), { id: "m3" });
    expect(rows.size).toBe(1);
  });

  it("a spam report and a delay are flagged too, but a delay never hides a bounce", async () => {
    await post(bounce("dr@b.example", "email.complained"), { id: "c1" });
    expect(rows.get(B)).toMatchObject({ kind: "complained" });
    await post(bounce("dr@a.example"), { id: "b1" });
    await post(bounce("dr@a.example", "email.delivery_delayed"), { id: "d1" });
    expect(rows.get(A)).toMatchObject({ kind: "bounced", last_event_id: "b1" });
    expect(raised.map((a) => a.key)).toEqual([`email_issue:${B}:complained`, `email_issue:${A}:bounced`]);
  });

  it("other event types are acknowledged and ignored", async () => {
    const res = await post(JSON.stringify({ type: "email.delivered", data: { to: ["dr@a.example"] } }));
    expect(await res.json()).toMatchObject({ ok: true, ignored: "email.delivered" });
    expect(rows.size).toBe(0);
  });

  it("a failed clinic lookup answers 500 and releases the id, so Resend's retry is processed", async () => {
    expect((await post(bounce("broken@x.example"), { id: "lf" })).status).toBe(500);
    OWNERS["broken@x.example"] = { clinicId: A };
    expect((await post(bounce("broken@x.example"), { id: "lf" })).status).toBe(200);
    expect(rows.get(A)).toMatchObject({ last_event_id: "lf" });
    OWNERS["broken@x.example"] = { problem: "lookup failed" };
  });

  it("before migration 0037 the owner is still told, and the webhook answers 200", async () => {
    tableMissing = true;
    expect((await post(bounce("dr@a.example"))).status).toBe(200);
    expect(raised).toHaveLength(1);
    expect(raised[0].done.join(" ")).toMatch(/0037/);
  });
});
