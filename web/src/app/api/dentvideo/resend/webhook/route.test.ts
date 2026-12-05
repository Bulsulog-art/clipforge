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

/**
 * dentvid_email_issues in memory, behind the slice of the Supabase client the store uses: the
 * rpc mirrors 0037's dentvid_flag_email_issue (its SQL is proved in email-issues-sql.test.ts).
 */
const rows = new Map<string, Record<string, unknown>>();
let tableMissing = false;
const DAY = 86_400_000;
const missingErr = { code: "42883", message: "function public.dentvid_flag_email_issue does not exist" };
function flagFn(p: { p_clinic: string; p_hash: string; p_kind: string; p_detail: string | null; p_event: string; p_at: string }) {
  const r = rows.get(p.p_clinic);
  const delayed = p.p_kind === "delayed";
  if (!r) {
    rows.set(p.p_clinic, { clinic_id: p.p_clinic, address_hash: p.p_hash, kind: p.p_kind, detail: p.p_detail, last_event_id: p.p_event, events: 1, delays: delayed ? 1 : 0, delay_since: delayed ? p.p_at : null, confirmed_at: null, last_at: p.p_at });
    return { o_outcome: "flagged", o_delays: delayed ? 1 : 0 };
  }
  if (r.last_event_id === p.p_event) return { o_outcome: "duplicate", o_delays: r.delays };
  if (delayed) {
    if (r.kind !== "delayed") return { o_outcome: "kept", o_delays: r.delays };
    const n = r.address_hash === p.p_hash && r.delay_since && Date.parse(String(r.delay_since)) > Date.parse(p.p_at) - 7 * DAY ? Number(r.delays) + 1 : 1;
    Object.assign(r, { address_hash: p.p_hash, detail: p.p_detail, last_event_id: p.p_event, events: Number(r.events) + 1, delays: n, delay_since: n === 1 ? p.p_at : r.delay_since, last_at: p.p_at });
    return { o_outcome: "flagged", o_delays: n };
  }
  Object.assign(r, { kind: p.p_kind, address_hash: p.p_hash, detail: p.p_detail, last_event_id: p.p_event, events: Number(r.events) + 1, delays: 0, delay_since: null, confirmed_at: null, last_at: p.p_at });
  return { o_outcome: "flagged", o_delays: 0 };
}
const db = {
  async rpc(fn: string, args: Parameters<typeof flagFn>[0]) {
    if (fn !== "dentvid_flag_email_issue") throw new Error(`unexpected rpc ${fn}`);
    if (tableMissing) return { data: null, error: missingErr };
    return { data: [flagFn(args)], error: null };
  },
  from(table: string) {
    if (table !== "dentvid_email_issues") throw new Error(`unexpected table ${table}`);
    const filters: Record<string, unknown> = {};
    let deleting = false;
    const q = {
      delete: () => ((deleting = true), q),
      eq: (k: string, v: unknown) => ((filters[k] = v), q),
      select: async () => {
        if (!deleting) throw new Error("only delete().select() is used here");
        if (tableMissing) return { data: null, error: { code: "42P01", message: 'relation "dentvid_email_issues" does not exist' } };
        const gone = [...rows.entries()].filter(([, r]) => r.address_hash === filters.address_hash && r.kind === filters.kind);
        for (const [k] of gone) rows.delete(k);
        return { data: gone.map(([k]) => ({ clinic_id: k })), error: null };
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

  it("a spam report is flagged too; a delay never hides a bounce", async () => {
    await post(bounce("dr@b.example", "email.complained"), { id: "c1" });
    expect(rows.get(B)).toMatchObject({ kind: "complained" });
    await post(bounce("dr@a.example"), { id: "b1" });
    await post(bounce("dr@a.example", "email.delivery_delayed"), { id: "d1" });
    expect(rows.get(A)).toMatchObject({ kind: "bounced", last_event_id: "b1" });
    expect(raised.map((a) => a.key)).toEqual([`email_issue:${B}:complained`, `email_issue:${A}:bounced`]);
  });

  it("a bounce and a delay at the same moment: the bounce wins whichever lands last", async () => {
    await Promise.all([post(bounce("dr@a.example"), { id: "x1" }), post(bounce("dr@a.example", "email.delivery_delayed"), { id: "x2" })]);
    expect(rows.get(A)).toMatchObject({ kind: "bounced" });
    rows.clear();
    await Promise.all([post(bounce("dr@a.example", "email.delivery_delayed"), { id: "y1" }), post(bounce("dr@a.example"), { id: "y2" })]);
    expect(rows.get(A)).toMatchObject({ kind: "bounced", delays: 0 });
  });

  it("delays: counted, no clinic banner, the owner hears once at the third within 7 days", async () => {
    const delay = bounce("dr@a.example", "email.delivery_delayed");
    await post(delay, { id: "d1" });
    await post(delay, { id: "d2" });
    expect(rows.get(A)).toMatchObject({ kind: "delayed", delays: 2 });
    expect(raised).toEqual([]);
    await post(delay, { id: "d3" });
    expect(raised).toHaveLength(1);
    expect(raised[0]).toMatchObject({ key: `email_issue:${A}:delayed`, severity: "warning", titleTr: "Kliniğe giden e-postalar tekrar tekrar gecikiyor" });
    expect(raised[0].facts).toContainEqual(["Delays in 7 days", "3"]);
    expect(raised[0].done.join(" ")).toMatch(/Nothing is shown to the clinic/);
    await post(delay, { id: "d4" });
    expect(raised).toHaveLength(1);
    // A delay older than 7 days starts the count again.
    rows.get(A)!.delay_since = new Date(Date.now() - 8 * DAY).toISOString();
    await post(delay, { id: "d5" });
    expect(rows.get(A)).toMatchObject({ delays: 1 });
  });

  it("email.delivered removes a delay row for that address (no clinic lookup), never a bounce", async () => {
    await post(bounce("dr@a.example", "email.delivery_delayed"), { id: "d1" });
    await post(bounce("dr@b.example"), { id: "b1" });
    const res = await post(JSON.stringify({ type: "email.delivered", data: { to: ["Dr A <DR@a.example>", "dr@b.example"] } }), { id: "ok1" });
    expect(await res.json()).toMatchObject({ ok: true, event: "email.delivered", cleared: 1 });
    expect(rows.has(A)).toBe(false);
    expect(rows.get(B)).toMatchObject({ kind: "bounced" });
  });

  it("an address in the bounce reason is never stored or sent to the owner", async () => {
    const body = JSON.stringify({
      type: "email.bounced",
      data: { to: ["dr@a.example"], bounce: { type: "Permanent", message: "550 5.1.1 <owner@clinic.com>: Recipient address rejected" } },
    });
    await post(body);
    expect(rows.get(A)?.detail).toBe("Permanent · 550 5.1.1 <<address>>: Recipient address rejected");
    expect(JSON.stringify(raised)).not.toContain("owner@clinic.com");
    expect(JSON.stringify([...rows.values()])).not.toMatch(/[^\s<>@]+@[^\s<>@]+/);
  });

  it("other event types are acknowledged and ignored", async () => {
    const res = await post(JSON.stringify({ type: "email.opened", data: { to: ["dr@a.example"] } }));
    expect(await res.json()).toMatchObject({ ok: true, ignored: "email.opened" });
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
