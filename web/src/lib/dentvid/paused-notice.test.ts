import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { paymentProblemEmail } from "./lifecycle-email";
import { sendPausedNotice } from "./paused-notice";
import { BILLING_LANGUAGES } from "@/content/dentvideo-billing";

/**
 * RELIABILITY R10 (a): a pause the clinic used to learn about only from the
 * app — a chargeback (billing webhook) or the worker's billing reconcile —
 * now also reaches it by email, with the one way out.
 */

const CLINIC = "5f1e2d3c-4b5a-4968-8776-655443322110";

describe("the paused emails", () => {
  const mail = (kind: "disputed" | "lapsed", language: string, fix: "portal" | "email" = "email") =>
    paymentProblemEmail({ language, clinicName: "Smile & Co", kind, fix, appUrl: "https://dentvideo.com/app" });

  it("a chargeback: says the payment is under review, videos paused, write to us, don't buy a new plan (EN and TR)", () => {
    const en = mail("disputed", "en");
    expect(en.subject).toBe("A payment is under review");
    expect(en.text).toMatch(/new weekly videos are paused/);
    expect(en.text).toMatch(/Please don't buy a new plan/);
    expect(en.text).toContain("hello@dentvideo.com");
    // No "update your card" panel: only we can help with a dispute.
    expect(en.text).not.toMatch(/update your card/i);
    const tr = mail("disputed", "tr");
    expect(tr.subject).toBe("Bir ödeme inceleniyor");
    expect(tr.text).toMatch(/Lütfen yeni bir plan satın almayın/);
  });

  it("a lapsed renewal: says the payment did not arrive (never that the card was declined) and how to fix it", () => {
    const en = mail("lapsed", "en", "portal");
    expect(en.text).toMatch(/haven't received the renewal payment/);
    expect(en.text).not.toContain("Your payment for DentVideo didn't go through");
    expect(en.text).toMatch(/Settings → Plan and billing/);
    const tr = mail("lapsed", "tr", "email");
    expect(tr.text).toMatch(/yenileme ödemesi bize ulaşmadı/);
    expect(tr.text).toMatch(/güvenli bir bağlantı/);
  });

  it("every billing language has its own lapsed sentence, and no email promises a discount or a free period", () => {
    const seen = new Set<string>();
    for (const l of BILLING_LANGUAGES) {
      for (const kind of ["disputed", "lapsed"] as const) {
        const m = mail(kind, l);
        expect(m.subject.length, `${l} ${kind}`).toBeGreaterThan(5);
        expect(m.text, `${l} ${kind}`).not.toMatch(/discount|coupon|free|refund|guarantee|indirim|ücretsiz/i);
      }
      seen.add(mail("lapsed", l).text);
    }
    expect(seen.size).toBe(BILLING_LANGUAGES.length);
  });
});

function clinicDb(plan: string | null) {
  return {
    from: () => {
      const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: plan ? { plan } : null, error: null }) };
      return q;
    },
  } as unknown as SupabaseClient;
}

describe("sendPausedNotice (the worker's reconcile pause, via notify kind 'paused')", () => {
  it("emails a clinic that is paused: the portal fix with a Dodo key, the email fix without", async () => {
    const send = vi.fn(async () => "sent");
    expect(await sendPausedNotice(clinicDb("paused"), CLINIC, "lapsed", { send, selfServe: true })).toEqual({ sent: true });
    expect(send).toHaveBeenCalledWith(expect.anything(), CLINIC, "lapsed", "portal");
    await sendPausedNotice(clinicDb("paused"), CLINIC, "on_hold", { send, selfServe: false });
    expect(send).toHaveBeenLastCalledWith(expect.anything(), CLINIC, "on_hold", "email");
  });

  it("sends nothing to a clinic that is no longer paused (a renewal landed meanwhile) or does not exist", async () => {
    const send = vi.fn(async () => "sent");
    expect(await sendPausedNotice(clinicDb("active"), CLINIC, "lapsed", { send })).toEqual({ sent: false, reason: "not paused" });
    expect(await sendPausedNotice(clinicDb(null), CLINIC, "lapsed", { send })).toEqual({ sent: false, reason: "no clinic" });
    expect(send).not.toHaveBeenCalled();
  });

  it("a provider failure is retryable (no reason); a decision (deduped, test account) is final", async () => {
    expect(await sendPausedNotice(clinicDb("paused"), CLINIC, "lapsed", { send: async () => "failed" })).toEqual({ sent: false });
    expect(await sendPausedNotice(clinicDb("paused"), CLINIC, "lapsed", { send: async () => "deduped" })).toEqual({ sent: false, reason: "deduped" });
  });
});
