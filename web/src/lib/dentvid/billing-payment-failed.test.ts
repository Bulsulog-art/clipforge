import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { handleDentvideoEvent, type DvWebhookDeps } from "./billing-webhook";
import { _resetEventBackoff } from "./events-server";

/**
 * payment_failed: a card declined on a clinic's FIRST checkout (Dodo payment.failed while the clinic has
 * never been active) is a funnel event, recorded like payment_succeeded (clinic id, the owner's account
 * first touch, internal flag, the clinic's country from the alert that already reads it). A renewal
 * failure of a paying clinic is not. Recording never changes or delays the webhook's answer.
 */

const A = { id: "11111111-2222-3333-4444-555555555555", owner: "owner-a" };
const META = { utm_source: "meta", utm_medium: "paid", utm_campaign: "dv_gb_lpv" };

type Row = { name: string; props: Record<string, unknown>; clinic_id: string | null };
type Clinic = { id: string; owner_id: string; plan: string; plan_tier: string | null; dodo_subscription_id: string | null; plan_renews_at: string | null };

/** One clinic row, the event table and Liman's users (for the owner's first touch). */
function fakeDb(clinic: Clinic, users: Record<string, { app_metadata?: Record<string, unknown> }> = {}) {
  const events: Row[] = [];
  const db = {
    auth: {
      admin: {
        getUserById: async (id: string) => (users[id] ? { data: { user: { id, ...users[id] } }, error: null } : { data: { user: null }, error: { message: "User not found" } }),
      },
    },
    from(table: string) {
      if (table === "dentvid_events") return { insert: (row: Row) => (events.push(row), Promise.resolve({ error: null })) };
      const filters: [string, unknown][] = [];
      const q = {
        select: () => q,
        eq: (k: string, v: unknown) => (filters.push([k, v]), q),
        maybeSingle: async () => ({ data: filters.every(([k, v]) => (clinic as Record<string, unknown>)[k] === v) ? { ...clinic } : null, error: null }),
      };
      return q;
    },
  } as unknown as SupabaseClient;
  return { db, events };
}

const subs = { get: async () => null, put: async () => true, recordPayment: async () => true, paymentClinic: async () => null, forClinic: async () => [] };

const deps = (over: Partial<DvWebhookDeps> = {}): DvWebhookDeps => ({
  alert: vi.fn(async () => "sent"),
  clinicRef: vi.fn(async (_db: SupabaseClient, id: string) => ({ id, name: "Smile Leeds", country: "GB", tier: null, email: null })),
  sendPaymentMail: vi.fn(async () => "sent"),
  appleManaged: vi.fn(async () => false),
  ownerInternal: vi.fn(async () => false),
  subs: subs as never,
  selfServe: true,
  ...over,
});

const failed = (type = "payment.failed", owner = A.owner) => ({
  type,
  data: { payment_id: "pay_1", status: "failed", metadata: { app: "dentvideo", clinic_id: A.id, owner_id: owner, plan: "starter", interval: "month" } },
});

const trialClinic = (): Clinic => ({ id: A.id, owner_id: A.owner, plan: "trial", plan_tier: null, dodo_subscription_id: null, plan_renews_at: null });
const activeClinic = (): Clinic => ({ id: A.id, owner_id: A.owner, plan: "active", plan_tier: "starter", dodo_subscription_id: "sub_1", plan_renews_at: null });

/** What the webhook answers for a first-checkout failure (unchanged by this event). */
const FIRST_ANSWER = { status: 200, body: { ok: true, app: "dentvideo", ignored: "payment.failed", alerted: true } };

/** Let fire-and-forget work settle. */
const settle = () => new Promise((r) => setTimeout(r, 20));

beforeEach(() => _resetEventBackoff());

describe("payment_failed: a card declined at the first checkout", () => {
  it("is recorded once, with the clinic id, the owner's first touch and the clinic's country; the webhook answers as before", async () => {
    const f = fakeDb(trialClinic(), { [A.owner]: { app_metadata: { product: "dentvideo", dv_first_touch: META } } });
    const d = deps();
    expect(await handleDentvideoEvent(f.db, failed(), d)).toEqual(FIRST_ANSWER);
    await vi.waitFor(() => expect(f.events).toHaveLength(1));
    await settle();
    expect(f.events).toHaveLength(1);
    expect(f.events[0]).toMatchObject({ name: "payment_failed", clinic_id: A.id });
    expect(f.events[0].props).toEqual({ first: true, country: "GB", ...META, utm_from: "account" });
    // The clinic saw the decline at checkout: no "update your card" email, the owner is still told.
    expect(d.sendPaymentMail).not.toHaveBeenCalled();
    expect(d.alert).toHaveBeenCalledTimes(1);
    // The country came from the alert's own clinic read: one read, no extra query.
    expect(d.clinicRef).toHaveBeenCalledTimes(1);
  });

  it("an internal owner's decline is tagged internal; without a first touch or country the event is still recorded", async () => {
    const f = fakeDb(trialClinic());
    await handleDentvideoEvent(f.db, failed(), deps({ ownerInternal: vi.fn(async () => true), clinicRef: vi.fn(async (_db: SupabaseClient, id: string) => ({ id })) }));
    await vi.waitFor(() => expect(f.events).toHaveLength(1));
    expect(f.events[0].props).toEqual({ first: true, internal: true });
  });

  it("is NOT recorded for a renewal failure of an active clinic (that clinic gets the card email instead)", async () => {
    const f = fakeDb(activeClinic(), { [A.owner]: { app_metadata: { dv_first_touch: META } } });
    const d = deps();
    const res = await handleDentvideoEvent(f.db, failed(), d);
    expect(res).toEqual({ status: 200, body: { ok: true, app: "dentvideo", ignored: "payment.failed", alerted: true, clinicEmail: "sent" } });
    await settle();
    expect(f.events).toEqual([]);
    expect(d.sendPaymentMail).toHaveBeenCalledTimes(1);
  });

  it("is NOT recorded for subscription.past_due, nor for a clinic that was active before (cancelled, paused)", async () => {
    const trial = fakeDb(trialClinic());
    await handleDentvideoEvent(trial.db, failed("subscription.past_due"), deps());
    for (const plan of ["cancelled", "paused"]) {
      const f = fakeDb({ ...activeClinic(), plan });
      await handleDentvideoEvent(f.db, failed(), deps());
      await settle();
      expect(f.events, plan).toEqual([]);
    }
    await settle();
    expect(trial.events).toEqual([]);
  });

  it("cross-clinic: a payment.failed naming this clinic with another owner's id records nothing for it", async () => {
    const f = fakeDb(trialClinic(), { [A.owner]: { app_metadata: { dv_first_touch: META } } });
    const res = await handleDentvideoEvent(f.db, failed("payment.failed", "owner-b"), deps());
    expect(res).toEqual({ status: 200, body: { ok: true, app: "dentvideo", ignored: "owner mismatch" } });
    await settle();
    expect(f.events).toEqual([]);
  });

  it("a recording that throws, rejects or a lookup that fails never changes the webhook's answer", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing: Partial<DvWebhookDeps>[] = [
      { recordEvent: vi.fn(() => { throw new Error("boom"); }) as never },
      { recordEvent: vi.fn(async () => Promise.reject(new Error("liman down"))) as never },
      { ownerInternal: vi.fn(async () => Promise.reject(new Error("auth down"))), ownerFirstTouch: vi.fn(() => { throw new Error("sync"); }) as never },
    ];
    for (const over of failing) {
      const f = fakeDb(trialClinic());
      expect(await handleDentvideoEvent(f.db, failed(), deps(over))).toEqual(FIRST_ANSWER);
    }
    // The event table itself failing: same answer.
    const broken = fakeDb(trialClinic());
    (broken.db as unknown as { from: (t: string) => unknown }).from = ((orig) => (t: string) => (t === "dentvid_events" ? { insert: () => Promise.reject(new Error("down")) } : orig(t)))(
      (broken.db as unknown as { from: (t: string) => unknown }).from.bind(broken.db),
    );
    expect(await handleDentvideoEvent(broken.db, failed(), deps())).toEqual(FIRST_ANSWER);
    await settle();
    errors.mockRestore();
  });

  it("a recording that hangs does not delay the webhook's answer", async () => {
    const f = fakeDb(trialClinic());
    const record = vi.fn(() => new Promise<boolean>(() => {}));
    const started = Date.now();
    expect(await handleDentvideoEvent(f.db, failed(), deps({ recordEvent: record as never }))).toEqual(FIRST_ANSWER);
    expect(Date.now() - started).toBeLessThan(500);
    await vi.waitFor(() => expect(record).toHaveBeenCalledTimes(1));
    expect(record).toHaveBeenCalledWith("payment_failed", expect.objectContaining({ clinicId: A.id, props: { first: true, country: "GB" } }));
  });
});

describe("payment_succeeded: the clinic's country when the activation already read it", () => {
  it("an activation carries the clinic's country from the owner's alert; no extra clinic read", async () => {
    const { afterPaid } = await import("./billing-activation");
    const f = fakeDb(trialClinic());
    const d = deps({ enqueueWeek: vi.fn(async () => "queued" as const), sendWelcome: vi.fn(async () => "sent"), markPaid: vi.fn(async () => {}), adConversion: vi.fn(async () => "x"), metaPurchase: vi.fn(async () => "x") });
    await afterPaid(f.db, d, { clinic: { id: A.id, owner_id: A.owner }, from: "trial", first: true, tier: "starter", interval: "month", event: "subscription.active", source: "dodo", adConversion: true });
    await vi.waitFor(() => expect(f.events).toHaveLength(1));
    expect(f.events[0].props).toMatchObject({ first: true, activated: true, country: "GB" });
    expect(d.clinicRef).toHaveBeenCalledTimes(1);
  });

  it("a renewal (already active) reads nothing extra and goes without a country", async () => {
    const { afterPaid } = await import("./billing-activation");
    const f = fakeDb(activeClinic());
    const d = deps();
    await afterPaid(f.db, d, { clinic: { id: A.id, owner_id: A.owner }, from: "active", first: false, tier: "starter", interval: "month", event: "subscription.renewed", source: "dodo", adConversion: true });
    await vi.waitFor(() => expect(f.events).toHaveLength(1));
    expect(f.events[0].props).not.toHaveProperty("country");
    expect(d.clinicRef).not.toHaveBeenCalled();
  });
});
