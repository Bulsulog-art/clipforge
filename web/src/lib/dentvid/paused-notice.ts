import type { SupabaseClient } from "@supabase/supabase-js";
import type { PaymentFix } from "./lifecycle-email";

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
 */
export type PausedReason = "on_hold" | "lapsed";

export type PausedNoticeDeps = {
  send?: (db: SupabaseClient, clinicId: string, kind: PausedReason, fix: PaymentFix) => Promise<string>;
  selfServe?: boolean;
};

export async function sendPausedNotice(db: SupabaseClient, clinicId: string, reason: PausedReason, deps: PausedNoticeDeps = {}): Promise<{ sent: boolean; reason?: string }> {
  const { data, error } = await db.from("dentvid_clinics").select("plan").eq("id", clinicId).maybeSingle();
  if (error) return { sent: false };
  if (!data) return { sent: false, reason: "no clinic" };
  if ((data as { plan?: string }).plan !== "paused") return { sent: false, reason: "not paused" };
  const selfServe = deps.selfServe ?? !!process.env.DODO_API_KEY?.trim();
  const result = await (deps.send ?? defaultSend)(db, clinicId, reason, selfServe ? "portal" : "email");
  if (result === "sent") return { sent: true };
  // A provider failure is worth the worker's retry; everything else is a decision.
  if (result === "failed") return { sent: false };
  return { sent: false, reason: result };
}

async function defaultSend(db: SupabaseClient, clinicId: string, kind: PausedReason, fix: PaymentFix): Promise<string> {
  if (!process.env.RESEND_API_KEY) return "no email key";
  const [{ sendPaymentProblem, supabaseLifecycleStore, lifecycleConfig }, { sendEmail }, { webOpsStore }] = await Promise.all([import("./lifecycle"), import("./email"), import("./ops-server")]);
  const store = await webOpsStore().catch(() => null);
  const claim = async (key: string) => (store ? store.setNx(key, 3 * 86_400).catch(() => true) : true);
  return sendPaymentProblem({ store: supabaseLifecycleStore(db), send: sendEmail, config: lifecycleConfig(), claim }, clinicId, kind, fix);
}
