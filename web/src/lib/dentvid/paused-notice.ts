import type { SupabaseClient } from "@supabase/supabase-js";
import type { PaymentFix } from "./lifecycle-email";
import { DV_SUB_ENDED } from "./billing";

/**
 * The clinic's own "your videos are paused" email when the WORKER paused it
 * (billing reconcile: Dodo says on hold / failed, or no renewal arrived past
 * the 3-day grace). Until now only the owner heard (alerts.accessLapsed).
 *
 * The worker asks through POST /api/internal/dentvideo/notify
 *   { clinicId, kind: "paused", reason: "on_hold" | "lapsed" }
 * after setPlan(c, "paused") returned true. The email goes only when the
 * clinic is still paused right now (a renewal that landed meanwhile wins),
 * once per clinic and reason per 3 days (dv:billmail:<clinic>:<kind>), with
 * the same transport and checks as the webhook's payment emails
 * (lifecycle.ts sendPaymentProblem: verified, non-test address).
 *
 * Which fix the email offers:
 *   App Store clinic  no email ("app store", final): the payment is Apple's, and
 *                     a card link or "choose a plan" would be the wrong store.
 *                     The app already shows Apple's own wording (billing-issue.tsx).
 *   lapsed, and Dodo says the subscription has ENDED (cancelled / expired /
 *                     failed): "checkout" (choose a plan again), since there is
 *                     no subscription left to update.
 *   otherwise         "portal" (update the card in Settings) when self-serve is
 *                     on, else "email" (reply and we send a link).
 * A Dodo status that cannot be read keeps the portal / email choice.
 *
 * The worker caller (reconcile → notify kind "paused") is added in PR #331.
 */
export type PausedReason = "on_hold" | "lapsed";

export type PausedNoticeDeps = {
  send?: (db: SupabaseClient, clinicId: string, kind: PausedReason, fix: PaymentFix) => Promise<string>;
  selfServe?: boolean;
  appleManaged?: (db: SupabaseClient, clinic: { id: string; plan: string }) => Promise<boolean>;
  /** Dodo's live status for a subscription id; null when it cannot be read. */
  dodoStatus?: (subscriptionId: string) => Promise<string | null>;
};

export async function sendPausedNotice(db: SupabaseClient, clinicId: string, reason: PausedReason, deps: PausedNoticeDeps = {}): Promise<{ sent: boolean; reason?: string }> {
  const { data, error } = await db.from("dentvid_clinics").select("plan, dodo_subscription_id").eq("id", clinicId).maybeSingle();
  if (error) return { sent: false };
  if (!data) return { sent: false, reason: "no clinic" };
  const row = data as { plan?: string; dodo_subscription_id?: string | null };
  if (row.plan !== "paused") return { sent: false, reason: "not paused" };
  if (await (deps.appleManaged ?? defaultAppleManaged)(db, { id: clinicId, plan: "paused" })) return { sent: false, reason: "app store" };
  const selfServe = deps.selfServe ?? !!process.env.DODO_API_KEY?.trim();
  let fix: PaymentFix = selfServe ? "portal" : "email";
  if (reason === "lapsed" && row.dodo_subscription_id) {
    const status = await (deps.dodoStatus ?? defaultDodoStatus)(row.dodo_subscription_id).catch(() => null);
    if (status && DV_SUB_ENDED.has(status)) fix = "checkout";
  }
  const result = await (deps.send ?? defaultSend)(db, clinicId, reason, fix);
  if (result === "sent") return { sent: true };
  // A provider failure is worth the worker's retry; everything else is a decision.
  if (result === "failed") return { sent: false };
  return { sent: false, reason: result };
}

async function defaultAppleManaged(db: SupabaseClient, clinic: { id: string; plan: string }): Promise<boolean> {
  const { isAppleManaged } = await import("./apple-store");
  return isAppleManaged(db, clinic);
}

async function defaultDodoStatus(subscriptionId: string): Promise<string | null> {
  const { dodoApiKey, dodoGetSubscription } = await import("./dodo-account");
  const apiKey = dodoApiKey();
  if (!apiKey) return null;
  return (await dodoGetSubscription({ apiKey }, subscriptionId)).status ?? null;
}

async function defaultSend(db: SupabaseClient, clinicId: string, kind: PausedReason, fix: PaymentFix): Promise<string> {
  if (!process.env.RESEND_API_KEY) return "no email key";
  const [{ sendPaymentProblem, supabaseLifecycleStore, lifecycleConfig }, { sendEmail }, { webOpsStore }] = await Promise.all([import("./lifecycle"), import("./email"), import("./ops-server")]);
  const store = await webOpsStore().catch(() => null);
  const claim = async (key: string) => (store ? store.setNx(key, 3 * 86_400).catch(() => true) : true);
  return sendPaymentProblem({ store: supabaseLifecycleStore(db), send: sendEmail, config: lifecycleConfig(), claim }, clinicId, kind, fix);
}
