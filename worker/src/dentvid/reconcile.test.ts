import { describe, expect, it, vi } from "vitest";
import { checkDodoEnvironment, dodoLookup, purgeAdData, reconcileBilling, revenuecatLookup, RENEWAL_GRACE_MS, type ActiveClinic, type AppleClinic, type ReconcileDb } from "./reconcile.js";
import type { OwnerAlert } from "./ops-alert.js";
import { noticeLost, notifyPausedChecked, type NotifyOutcome, type PauseReason } from "./notify.js";

const NOW = new Date("2026-11-20T03:17:00Z");

function fakeDb(clinics: ActiveClinic[]) {
  const plans = new Map(clinics.map((c) => [c.id, "active"]));
  const renews = new Map(clinics.map((c) => [c.id, c.plan_renews_at]));
  const ledger: [string, string][] = [];
  const db: ReconcileDb = {
    activeClinics: async () => clinics.filter((c) => plans.get(c.id) === "active"),
    setPlan: async (c, plan) => {
      if (plans.get(c.id) !== "active" || renews.get(c.id) !== c.plan_renews_at) return false;
      plans.set(c.id, plan);
      return true;
    },
    setRenewsAt: async (id, at) => void renews.set(id, at),
    markLedger: async (sub, status) => void ledger.push([sub, status]),
    clinic: async (id) => ({ id, name: `Clinic ${id}` }),
  };
  return { db, plans, renews, ledger };
}

const due = (offsetMs: number) => new Date(NOW.getTime() - offsetMs).toISOString();

describe("nightly billing reconciliation", () => {
  it("no Dodo key: pauses a clinic whose renewal is more than 3 days overdue and alerts the owner; within the grace nothing happens", async () => {
    const f = fakeDb([
      { id: "late", plan_renews_at: due(RENEWAL_GRACE_MS + 3600_000), dodo_subscription_id: "sub_late" },
      { id: "grace", plan_renews_at: due(RENEWAL_GRACE_MS - 3600_000), dodo_subscription_id: "sub_grace" },
      { id: "future", plan_renews_at: new Date(NOW.getTime() + 86_400_000).toISOString(), dodo_subscription_id: "sub_f" },
      { id: "nodate", plan_renews_at: null, dodo_subscription_id: null },
    ]);
    const raised: OwnerAlert[] = [];
    const r = await reconcileBilling({ db: f.db, dodo: null, alert: async (a) => raised.push(a), now: NOW });
    expect(r.paused).toEqual(["late"]);
    expect(f.plans.get("late")).toBe("paused");
    expect(f.plans.get("grace")).toBe("active");
    expect(f.ledger).toEqual([["sub_late", "lapsed"]]);
    expect(raised.map((a) => a.key)).toEqual([expect.stringMatching(/^lapsed:late:/)]);
  });

  it("with Dodo: active with a later billing date → the date is corrected, never paused; ended → access stops", async () => {
    const f = fakeDb([
      { id: "renewed", plan_renews_at: due(RENEWAL_GRACE_MS * 2), dodo_subscription_id: "sub_r" },
      // Cancelled, paid period over → cancelled. Cancelled but paid until tomorrow → kept until then
      // (docs/RELIABILITY.md F9; plan-end.ts ends it at that date).
      { id: "gone", plan_renews_at: new Date(NOW.getTime() - 86_400_000).toISOString(), dodo_subscription_id: "sub_g" },
      { id: "paidup", plan_renews_at: new Date(NOW.getTime() + 86_400_000).toISOString(), dodo_subscription_id: "sub_g" },
      { id: "hold", plan_renews_at: due(0), dodo_subscription_id: "sub_h" },
    ]);
    const next = "2026-12-20T00:00:00.000Z";
    const dodo = vi.fn(async (id: string) => (id === "sub_r" ? { status: "active", next_billing_date: next } : id === "sub_g" ? { status: "cancelled" } : { status: "on_hold" }));
    const alert = vi.fn(async () => "sent");
    const r = await reconcileBilling({ db: f.db, dodo, alert, now: NOW });
    expect(r.corrected).toEqual(["renewed"]);
    expect(f.renews.get("renewed")).toBe(next);
    expect(f.plans.get("renewed")).toBe("active");
    expect(r.cancelled).toEqual(["gone"]);
    expect(f.plans.get("paidup")).toBe("active");
    expect(r.paused).toEqual(["hold"]);
    expect(alert).toHaveBeenCalledTimes(2);
  });

  it("a subscription Dodo has nothing to say about (null) still falls back to the clock", async () => {
    const f = fakeDb([{ id: "late", plan_renews_at: due(RENEWAL_GRACE_MS + 1000), dodo_subscription_id: "sub_late" }]);
    const r = await reconcileBilling({ db: f.db, dodo: async () => null, alert: async () => "sent", now: NOW });
    expect(r.paused).toEqual(["late"]);
  });

  it("R6: Dodo unreachable (a failed lookup) never pauses a paying clinic; the owner gets one alert for the run", async () => {
    // Before R6 a failed lookup returned null, the same as "nothing to ask", and the clock paused
    // a clinic that had paid: a Dodo outage at 03:17 cut off every clinic past its date + grace.
    const f = fakeDb([
      { id: "late", plan_renews_at: due(RENEWAL_GRACE_MS + 1000), dodo_subscription_id: "sub_late" },
      { id: "late2", plan_renews_at: due(RENEWAL_GRACE_MS + 5000), dodo_subscription_id: "sub_late2" },
    ]);
    const raised: OwnerAlert[] = [];
    const r = await reconcileBilling({ db: f.db, dodo: async () => ({ failed: "HTTP 502" }), alert: async (a) => (raised.push(a), "sent"), now: NOW });
    expect(r.paused).toEqual([]);
    expect(f.plans.get("late")).toBe("active");
    expect(r.heldBack?.sort()).toEqual(["late", "late2"]);
    expect(r.dodoFailed).toBe(2);
    expect(raised).toHaveLength(1);
    expect(raised[0]).toMatchObject({ key: "dodo_lookup_failed:all", severity: "urgent" });
  });

  it("R6: a thrown lookup counts as failed too; a partial failure is one warning, and the answered clinics are still handled", async () => {
    const f = fakeDb([
      { id: "ok", plan_renews_at: due(RENEWAL_GRACE_MS + 1000), dodo_subscription_id: "sub_ok" },
      { id: "boom", plan_renews_at: new Date(NOW.getTime() + 86_400_000).toISOString(), dodo_subscription_id: "sub_boom" },
    ]);
    const raised: OwnerAlert[] = [];
    const dodo = async (id: string) => {
      if (id === "sub_boom") throw new Error("socket hang up");
      return { status: "cancelled" };
    };
    const r = await reconcileBilling({ db: f.db, dodo, alert: async (a) => (raised.push(a), "sent"), now: NOW });
    expect(r.cancelled).toEqual(["ok"]);
    expect(r.dodoFailed).toBe(1);
    const lookup = raised.filter((a) => a.key.startsWith("dodo_lookup_failed"));
    expect(lookup).toHaveLength(1);
    expect(lookup[0].key).toBe("dodo_lookup_failed");
  });

  it("R6: dodoLookup reports a failure distinctly (HTTP error, no status, network), and null only for an id it will not ask about", async () => {
    const look = (res: () => Promise<Response>) => dodoLookup({ DODO_API_KEY: "k", DODO_ENVIRONMENT: "live" }, (async () => res()) as unknown as typeof fetch)!;
    expect(await look(async () => new Response("no", { status: 503 }))("sub_1")).toEqual({ failed: "HTTP 503" });
    expect(await look(async () => new Response(JSON.stringify({})))("sub_1")).toEqual({ failed: "an answer without a status" });
    expect(await look(async () => { throw new Error("ECONNRESET"); })("sub_1")).toEqual({ failed: "ECONNRESET" });
    expect(await look(async () => new Response("{}"))("../x")).toBeNull();
  });

  it("fail safe: in production without DODO_ENVIRONMENT=live Dodo is NOT called (it used to ask the test API); every lookup counts as failed", async () => {
    for (const DODO_ENVIRONMENT of [undefined, "test", "Live"]) {
      const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ status: "active" })));
      const look = dodoLookup({ NODE_ENV: "production", DODO_API_KEY: "sk_secret", DODO_ENVIRONMENT }, fetchImpl as unknown as typeof fetch)!;
      const answer = (await look("sub_1")) as { failed: string };
      expect(answer.failed).toContain("DODO_ENVIRONMENT");
      expect(answer.failed).not.toContain("sk_secret");
      // An id it would never ask about stays "no answer", as before.
      expect(await look("../x")).toBeNull();
      expect(fetchImpl).not.toHaveBeenCalled();
    }
    // Production with live asks the live API; outside production the test default stays (local runs).
    const live = vi.fn(async () => new Response(JSON.stringify({ status: "active" })));
    await dodoLookup({ NODE_ENV: "production", DODO_API_KEY: "k", DODO_ENVIRONMENT: "live" }, live as unknown as typeof fetch)!("sub_1");
    expect((live.mock.calls[0] as unknown[])[0]).toBe("https://live.dodopayments.com/subscriptions/sub_1");
    const local = vi.fn(async () => new Response(JSON.stringify({ status: "active" })));
    await dodoLookup({ DODO_API_KEY: "k" }, local as unknown as typeof fetch)!("sub_1");
    expect((local.mock.calls[0] as unknown[])[0]).toBe("https://test.dodopayments.com/subscriptions/sub_1");
  });

  it("fail safe: a refused lookup never pauses a clinic past its renewal; it is held and the owner is told once", async () => {
    const c = { id: "paying", plan_renews_at: due(RENEWAL_GRACE_MS + 86_400_000), dodo_subscription_id: "sub_paying" };
    const f = fakeDb([c]);
    const raised: OwnerAlert[] = [];
    const fetchImpl = vi.fn();
    const dodo = dodoLookup({ NODE_ENV: "production", DODO_API_KEY: "k" }, fetchImpl as unknown as typeof fetch);
    const r = await reconcileBilling({ db: f.db, dodo, alert: async (a) => (raised.push(a), "sent"), now: NOW });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(r.paused).toEqual([]);
    expect(r.cancelled).toEqual([]);
    expect(r.heldBack).toEqual(["paying"]);
    expect(f.plans.get("paying") ?? "active").toBe("active");
    expect(raised.filter((a) => a.key.startsWith("dodo_lookup_failed"))).toHaveLength(1);
  });

  it("H6: a Dodo key with DODO_ENVIRONMENT not 'live' is logged and alerted once at start-up; live or no key is quiet", async () => {
    const raised: OwnerAlert[] = [];
    const alert = async (a: OwnerAlert) => raised.push(a);
    expect(await checkDodoEnvironment({ DODO_API_KEY: "k" }, alert)).toBe(true);
    expect(await checkDodoEnvironment({ DODO_API_KEY: "k", DODO_ENVIRONMENT: "test_mode" }, alert)).toBe(true);
    expect(await checkDodoEnvironment({ DODO_API_KEY: "k", DODO_ENVIRONMENT: "live" }, alert)).toBe(false);
    expect(await checkDodoEnvironment({ DODO_ENVIRONMENT: "test_mode" }, alert)).toBe(false);
    expect(raised.map((a) => a.key)).toEqual([expect.stringMatching(/^dodo_not_live/), expect.stringMatching(/^dodo_not_live/)]);
  });

  it("a webhook that renewed the clinic mid-run wins (conditional update)", async () => {
    const c = { id: "late", plan_renews_at: due(RENEWAL_GRACE_MS + 1000), dodo_subscription_id: "sub_late" };
    const f = fakeDb([c]);
    f.renews.set("late", "2026-12-20T00:00:00.000Z"); // the renewal landed after the list was read
    const r = await reconcileBilling({ db: { ...f.db, activeClinics: async () => [c] }, dodo: null, alert: async () => "sent", now: NOW });
    expect(r.paused).toEqual([]);
    expect(f.plans.get("late")).toBe("active");
  });

  it("dodoLookup: off without a key, and never builds a URL from an odd id", async () => {
    expect(dodoLookup({})).toBeNull();
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ status: "active", next_billing_date: "2026-12-01T00:00:00Z" })));
    const look = dodoLookup({ DODO_API_KEY: "k", DODO_ENVIRONMENT: "live" }, fetchImpl as unknown as typeof fetch)!;
    expect(await look("../payments")).toBeNull();
    expect(await look("sub_1")).toEqual({ status: "active", next_billing_date: "2026-12-01T00:00:00Z" });
    expect((fetchImpl.mock.calls[0] as unknown[])[0]).toBe("https://live.dodopayments.com/subscriptions/sub_1");
  });
});

describe("ad click retention purge", () => {
  it("runs the 0019 SQL function and returns rows deleted; never throws", async () => {
    const rpc = vi.fn(async () => ({ data: 3, error: null }));
    expect(await purgeAdData({ rpc } as never)).toBe(3);
    expect(rpc).toHaveBeenCalledWith("dentvid_purge_ad_data");
    expect(await purgeAdData({ rpc: async () => ({ data: null, error: { message: "function does not exist" } }) } as never)).toBeNull();
    expect(
      await purgeAdData({
        rpc: async () => {
          throw new Error("network");
        },
      } as never),
    ).toBeNull();
  });
});

describe("App Store clinics (billing_source = apple, web migration 0026)", () => {
  const U = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
  const withApple = (clinics: ActiveClinic[], apple: Record<string, AppleClinic>) => {
    const f = fakeDb(clinics);
    return { ...f, db: { ...f.db, appleClinics: async () => new Map(Object.entries(apple)) } };
  };

  it("never asks Dodo about them; without RevenueCat: a cancelled plan past its end is cancelled, a silent one paused after the grace", async () => {
    const f = withApple(
      [
        { id: "ended", plan_renews_at: due(3600_000), dodo_subscription_id: null },
        { id: "silent", plan_renews_at: due(RENEWAL_GRACE_MS + 3600_000), dodo_subscription_id: null },
        { id: "fresh", plan_renews_at: due(3600_000), dodo_subscription_id: null },
      ],
      { ended: { owner_id: U, status: "cancelled" }, silent: { owner_id: U, status: "active" }, fresh: { owner_id: U, status: "active" } },
    );
    const dodo = vi.fn(async () => ({ status: "cancelled" }));
    const r = await reconcileBilling({ db: f.db, dodo, revenuecat: null, alert: async () => {}, now: NOW });
    expect(dodo).not.toHaveBeenCalled();
    expect(r.appStore).toBe(3);
    expect(r.cancelled).toEqual(["ended"]);
    expect(r.paused).toEqual(["silent"]);
    expect(f.plans.get("fresh")).toBe("active");
    expect(f.ledger).toEqual([]);
  });

  it("with RevenueCat: paid through later → date corrected, never paused; not paid → cancelled and the owner told; no answer → the clock", async () => {
    const f = withApple(
      [
        { id: "paid", plan_renews_at: due(RENEWAL_GRACE_MS * 2), dodo_subscription_id: null },
        { id: "gone", plan_renews_at: new Date(NOW.getTime() + 86_400_000).toISOString(), dodo_subscription_id: null },
        { id: "unknown", plan_renews_at: due(RENEWAL_GRACE_MS + 3600_000), dodo_subscription_id: null },
      ],
      { paid: { owner_id: "u-paid", status: "active" }, gone: { owner_id: "u-gone", status: "active" }, unknown: { owner_id: "u-unknown", status: "active" } },
    );
    const later = new Date(NOW.getTime() + 20 * 86_400_000).toISOString();
    const rc = async (id: string) => (id === "u-paid" ? { active: true, expiresAt: later } : id === "u-gone" ? { active: false, expiresAt: due(86_400_000) } : null);
    const raised: OwnerAlert[] = [];
    const r = await reconcileBilling({ db: f.db, dodo: null, revenuecat: rc, alert: async (a) => void raised.push(a), now: NOW });
    expect(r.corrected).toEqual(["paid"]);
    expect(f.renews.get("paid")).toBe(later);
    expect(r.cancelled).toEqual(["gone"]);
    expect(r.paused).toEqual(["unknown"]);
    expect(raised.map((a) => a.key)).toEqual([expect.stringMatching(/^lapsed:gone:/), expect.stringMatching(/^lapsed:unknown:/)]);
  });

  it("revenuecatLookup is off without the flag or the key, and reads the latest expiry of DentVideo's products only", async () => {
    expect(revenuecatLookup({ DENTVID_REVENUECAT_API_KEY: "sk_x" })).toBeNull();
    expect(revenuecatLookup({ DENTVID_REVENUECAT_RECONCILE: "on" })).toBeNull();
    const calls: string[] = [];
    const fetchImpl = (async (url: string, init: { headers: Record<string, string> }) => {
      calls.push(`${url} ${init.headers.Authorization}`);
      return new Response(
        JSON.stringify({
          subscriber: {
            subscriptions: {
              dentvideo_starter_monthly: { expires_date: "2026-11-01T00:00:00Z" },
              dentvideo_practice_monthly: { expires_date: "2026-11-25T00:00:00Z", grace_period_expires_date: null },
              clipforge_pro_monthly: { expires_date: "2027-06-01T00:00:00Z" },
            },
          },
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const rc = revenuecatLookup({ DENTVID_REVENUECAT_API_KEY: "sk_x", DENTVID_REVENUECAT_RECONCILE: "on" }, fetchImpl, () => NOW)!;
    expect(await rc(U)).toEqual({ active: true, expiresAt: "2026-11-25T00:00:00.000Z" });
    expect(calls).toEqual([`https://api.revenuecat.com/v1/subscribers/${U} Bearer sk_x`]);
    // Not a Liman id: never sent anywhere.
    expect(await rc("../../v1/projects")).toBeNull();
    const failing = revenuecatLookup({ DENTVID_REVENUECAT_API_KEY: "sk_x", DENTVID_REVENUECAT_RECONCILE: "on" }, (async () => new Response("no", { status: 500 })) as unknown as typeof fetch)!;
    expect(await failing(U)).toEqual({ failed: "HTTP 500" });
  });

  it("review #13: a failed RevenueCat lookup holds the clinic (never paused on the clock), and a clock pause sends no Dodo-style notice", async () => {
    const f = withApple(
      [
        { id: "rcdown", plan_renews_at: due(RENEWAL_GRACE_MS + 3600_000), dodo_subscription_id: null },
        { id: "silent", plan_renews_at: due(RENEWAL_GRACE_MS + 3600_000), dodo_subscription_id: null },
      ],
      { rcdown: { owner_id: "u-down", status: "active" }, silent: { owner_id: "u-silent", status: "active" } },
    );
    const rc = async (id: string) => (id === "u-down" ? { failed: "HTTP 503" } : null);
    const notifyPaused = vi.fn(async () => ({ sent: true, retry: false, reason: "sent" }));
    const r = await reconcileBilling({ db: f.db, dodo: null, revenuecat: rc, alert: async () => {}, notifyPaused, now: NOW });
    expect(f.plans.get("rcdown")).toBe("active");
    expect(r.heldBack).toEqual(["rcdown"]);
    expect(r.paused).toEqual(["silent"]);
    // The App Store clinic's billing is with Apple: no "fix billing with us" email.
    expect(notifyPaused).not.toHaveBeenCalled();
  });

  it("a refunded subscription is not paid", async () => {
    const fetchImpl = (async () => new Response(JSON.stringify({ subscriber: { subscriptions: { dentvideo_practice_monthly: { expires_date: "2026-12-25T00:00:00Z", refunded_at: "2026-11-19T00:00:00Z" } } } }), { status: 200 })) as unknown as typeof fetch;
    const rc = revenuecatLookup({ DENTVID_REVENUECAT_API_KEY: "sk_x", DENTVID_REVENUECAT_RECONCILE: "on" }, fetchImpl, () => NOW)!;
    expect(await rc(U)).toEqual({ active: false, expiresAt: null });
  });
});

describe("reconcile tells a paused clinic (web notify kind \"paused\", PR #332)", () => {
  const sent = { sent: true, retry: false, reason: "sent" } as NotifyOutcome;
  const notices = () => {
    const calls: [string, PauseReason][] = [];
    const fn = vi.fn(async (id: string, reason: PauseReason) => (calls.push([id, reason]), sent));
    return { calls, fn };
  };

  it("on pause: 'on_hold' when Dodo says on_hold / failed / paused, 'lapsed' for no renewal past the grace", async () => {
    const f = fakeDb([
      { id: "hold", plan_renews_at: due(0), dodo_subscription_id: "sub_hold" },
      { id: "failed", plan_renews_at: due(0), dodo_subscription_id: "sub_failed" },
      { id: "late", plan_renews_at: due(RENEWAL_GRACE_MS + 1000), dodo_subscription_id: null },
      { id: "fine", plan_renews_at: due(0), dodo_subscription_id: "sub_fine" },
    ]);
    const status: Record<string, string> = { sub_hold: "on_hold", sub_failed: "failed", sub_fine: "active" };
    const n = notices();
    const r = await reconcileBilling({ db: f.db, dodo: async (id) => ({ status: status[id] }), alert: async () => "sent", notifyPaused: n.fn, now: NOW });
    expect(r.paused.sort()).toEqual(["failed", "hold", "late"]);
    expect(n.calls.sort()).toEqual([
      ["failed", "on_hold"],
      ["hold", "on_hold"],
      ["late", "lapsed"],
    ]);
    expect(r.pauseNotified?.sort()).toEqual(["failed", "hold", "late"]);
  });

  it("not sent when setPlan returns false (a webhook renewed the clinic mid-run)", async () => {
    const c = { id: "late", plan_renews_at: due(RENEWAL_GRACE_MS + 1000), dodo_subscription_id: null };
    const f = fakeDb([c]);
    f.renews.set("late", "2026-12-20T00:00:00.000Z");
    const n = notices();
    const r = await reconcileBilling({ db: { ...f.db, activeClinics: async () => [c] }, dodo: null, alert: async () => "sent", notifyPaused: n.fn, now: NOW });
    expect(r.paused).toEqual([]);
    expect(n.fn).not.toHaveBeenCalled();
  });

  it("nothing is sent for the R6 hold (Dodo lookup failed): the clinic is not paused", async () => {
    const f = fakeDb([{ id: "late", plan_renews_at: due(RENEWAL_GRACE_MS + 1000), dodo_subscription_id: "sub_late" }]);
    const n = notices();
    const r = await reconcileBilling({ db: f.db, dodo: async () => ({ failed: "HTTP 502" }), alert: async () => "sent", notifyPaused: n.fn, now: NOW });
    expect(r.heldBack).toEqual(["late"]);
    expect(n.fn).not.toHaveBeenCalled();
  });

  it("a failed or throwing notice never fails reconcile or undoes the pause; one owner alert for the run, each notice tried once", async () => {
    const f = fakeDb([
      { id: "a", plan_renews_at: due(RENEWAL_GRACE_MS + 1000), dodo_subscription_id: null },
      { id: "b", plan_renews_at: due(RENEWAL_GRACE_MS + 1000), dodo_subscription_id: null },
      { id: "c", plan_renews_at: due(RENEWAL_GRACE_MS + 1000), dodo_subscription_id: null },
    ]);
    const raised: OwnerAlert[] = [];
    const notifyPaused = vi.fn(async (id: string): Promise<NotifyOutcome> => {
      if (id === "a") throw new Error("socket hang up");
      if (id === "b") return { sent: false, retry: false, reason: "HTTP 400 invalid body" }; // an older web app
      return { sent: false, retry: false, reason: "test account" }; // the web app's own decision: quiet
    });
    const r = await reconcileBilling({ db: f.db, dodo: null, alert: async (a) => (raised.push(a), "sent"), notifyPaused, now: NOW });
    expect(r.paused.sort()).toEqual(["a", "b", "c"]);
    expect(["a", "b", "c"].map((id) => f.plans.get(id))).toEqual(["paused", "paused", "paused"]);
    expect(notifyPaused).toHaveBeenCalledTimes(3);
    const lost = raised.filter((a) => a.key === "pause_notice_failed");
    expect(lost).toHaveLength(1);
    expect(lost[0].what.join("\n")).toMatch(/a \(lapsed\): socket hang up/);
    expect(lost[0].what.join("\n")).toMatch(/b \(lapsed\): HTTP 400/);
    expect(lost[0].what.join("\n")).not.toMatch(/\bc \(lapsed\)/);
  });

  it("notifyPausedChecked: posts {clinicId, kind: 'paused', reason} with the worker bearer; a 4xx is final (not retried) and counts as lost", async () => {
    vi.stubEnv("WORKER_INTERNAL_TOKEN", "test-token");
    vi.stubEnv("DENTVIDEO_APP_URL", "https://app.test");
    vi.stubEnv("DENTVID_WEB_NOTICES", "1");
    try {
      const calls: { url: string; init: RequestInit }[] = [];
      const ok = (async (url: string, init: RequestInit) => (calls.push({ url, init }), new Response(JSON.stringify({ sent: true })))) as unknown as typeof fetch;
      expect(await notifyPausedChecked("c1", "on_hold", ok)).toEqual({ sent: true, retry: false, reason: "sent" });
      expect(calls[0].url).toBe("https://app.test/api/internal/dentvideo/notify");
      expect(JSON.parse(String(calls[0].init.body))).toEqual({ clinicId: "c1", kind: "paused", reason: "on_hold" });
      expect((calls[0].init.headers as Record<string, string>).authorization).toBe("Bearer test-token");
      const old = (async () => new Response(JSON.stringify({ error: "invalid body" }), { status: 400 })) as unknown as typeof fetch;
      const out = await notifyPausedChecked("c1", "lapsed", old);
      expect(out).toMatchObject({ sent: false, retry: false });
      expect(noticeLost(out)).toBe(true);
      expect(noticeLost({ sent: false, retry: false, reason: "not paused" })).toBe(false);
      expect(noticeLost({ sent: false, retry: true, reason: "HTTP 503" })).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("review #5: a lookup that keeps failing is escalated, never auto-paused", () => {
  it("held three nights in a row: an urgent alert naming the clinic; still active; an answer resets the count", async () => {
    const { MemoryOpsStore } = await import("./ops-alert.js");
    const { HELD_KEY, HOLD_ESCALATE_NIGHTS } = await import("./reconcile.js");
    const store = new MemoryOpsStore();
    const f = fakeDb([{ id: "late", plan_renews_at: due(RENEWAL_GRACE_MS + 1000), dodo_subscription_id: "sub_late" }]);
    const raised: OwnerAlert[] = [];
    const night = (dodo: (id: string) => Promise<{ failed: string } | { status: string; next_billing_date?: string }>) =>
      reconcileBilling({ db: f.db, dodo, alert: async (a) => (raised.push(a), "sent"), store, now: NOW });
    for (let n = 1; n < HOLD_ESCALATE_NIGHTS; n++) await night(async () => ({ failed: "HTTP 404" }));
    expect(raised.filter((a) => a.key.startsWith("billing_lookup_held"))).toEqual([]);
    await night(async () => ({ failed: "HTTP 404" }));
    const held = raised.filter((a) => a.key === "billing_lookup_held:late");
    expect(held).toHaveLength(1);
    expect(held[0].severity).toBe("urgent");
    expect(f.plans.get("late")).toBe("active");
    // Dodo answers again: the count starts over.
    await night(async () => ({ status: "active", next_billing_date: "2026-12-20T00:00:00Z" }));
    expect(await store.get(HELD_KEY("late"))).toBeNull();
  });
});
