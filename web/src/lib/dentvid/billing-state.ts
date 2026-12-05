import type { SupabaseClient } from "@supabase/supabase-js";
import { billingText } from "@/content/dentvideo-billing";
import { fill } from "@/content/dentvideo-lifecycle";
import { CONTACT_EMAIL } from "./lifecycle-email";
import { checkoutBlock, planEndsAt, type DvCheckoutBlock, type DvSubRecord } from "./billing";
import { supabaseSubscriptionStore } from "./subscriptions";
import { dodoApiKey, dodoGetSubscription } from "./dodo-account";
import { readClinicSource } from "./apple-store";
import { appStoreText } from "@/content/dentvideo-app-store";
import { returnHolds, supabaseCheckoutReturnStore, type CheckoutReturn } from "./checkout-return";

/**
 * Server-side billing state for a clinic: may it open a new checkout, and
 * what should the app show instead of the plan picker? Reads the ledger with
 * the service role (dvAdmin) — owners cannot read it through RLS — and, with
 * DODO_API_KEY, Dodo's live status of the clinic's current subscription.
 * Every source is optional: without the ledger or the key the decision uses
 * the clinic row alone (billing.ts checkoutBlock).
 */

export type ClinicBillingRow = { id: string; plan: string; dodo_subscription_id?: string | null };

/** Service-role client, or null when the backend is not configured (tests, dev). */
export async function adminOrNull(): Promise<SupabaseClient | null> {
  try {
    const { dvAdmin } = await import("./supabase");
    return dvAdmin() as unknown as SupabaseClient;
  } catch {
    return null;
  }
}

async function liveStatus(subscriptionId: string | null | undefined): Promise<string | null> {
  const apiKey = dodoApiKey();
  if (!apiKey || !subscriptionId) return null;
  try {
    return (await dodoGetSubscription({ apiKey }, subscriptionId)).status ?? null;
  } catch (e) {
    console.warn("[dentvideo billing] could not read the subscription from Dodo", (e as Error).message);
    return null;
  }
}

/** The clinic's latest return from checkout (checkout-return.ts), or null when there is none or it cannot be read. */
export async function loadCheckoutReturn(clinicId: string, admin: SupabaseClient | null): Promise<CheckoutReturn | null> {
  try {
    return (await supabaseCheckoutReturnStore(admin).latest(clinicId)) ?? null;
  } catch {
    return null;
  }
}

/**
 * `returned`: the clinic's latest checkout return when the caller already read it (undefined: read it here).
 */
export async function loadCheckoutBlock(clinic: ClinicBillingRow, admin: SupabaseClient | null, now = new Date(), returnedIn?: CheckoutReturn | null): Promise<DvCheckoutBlock | null> {
  // Paid through the App Store (0026): a web checkout would be a second subscription in another channel.
  if (admin && (clinic.plan === "active" || clinic.plan === "paused") && (await readClinicSource(admin, clinic.id))?.source === "apple") return { code: "app_store" };
  if (clinic.plan === "active") {
    const subs = admin && clinic.dodo_subscription_id ? await supabaseSubscriptionStore(admin).forClinic(clinic.id) : null;
    return checkoutBlock({ clinic, subs, now });
  }
  const subs: DvSubRecord[] | null = admin ? await supabaseSubscriptionStore(admin).forClinic(clinic.id) : null;
  const dodoStatus = clinic.dodo_subscription_id ? await liveStatus(clinic.dodo_subscription_id) : null;
  const returned = returnedIn !== undefined ? returnedIn : await loadCheckoutReturn(clinic.id, admin);
  // Dodo's word on the subscription the return names, only while the return would still block.
  const returnedLive =
    returned?.subscriptionId && returned.subscriptionId !== clinic.dodo_subscription_id && returnHolds({ ret: returned, plan: clinic.plan, subs, now })
      ? await liveStatus(returned.subscriptionId)
      : returned?.subscriptionId && returned.subscriptionId === clinic.dodo_subscription_id
        ? dodoStatus
        : null;
  return checkoutBlock({ clinic, subs, dodoStatus, returnHold: returnHolds({ ret: returned, plan: clinic.plan, subs, live: returnedLive, now }), now });
}

/** When an active clinic's cancelled plan ends (null: it renews as usual, or the ledger is not readable). */
export async function loadPlanEnd(clinic: ClinicBillingRow, admin: SupabaseClient | null, now = new Date()): Promise<string | null> {
  if (clinic.plan !== "active" || !admin || !clinic.dodo_subscription_id) return null;
  try {
    return planEndsAt(clinic, await supabaseSubscriptionStore(admin).forClinic(clinic.id), now);
  } catch {
    return null;
  }
}

/** The sentence a refused checkout answers with, in the clinic's language. */
export function checkoutBlockMessage(block: DvCheckoutBlock, language: string | null | undefined, opts: { selfServe: boolean; alreadySubscribed: string }): string {
  const { lang, copy } = billingText(language);
  const r = copy.refuse;
  const vars = { email: CONTACT_EMAIL };
  switch (block.code) {
    case "active":
      return opts.alreadySubscribed;
    case "pending":
      return r.pending;
    case "confirming":
      return fill(r.confirming, vars);
    case "payment_update":
      return fill(r.updatePayment, { how: fill(opts.selfServe ? r.updateHowPortal : r.updateHowEmail, vars) });
    case "disputed":
      return fill(r.disputed, vars);
    case "cancelled_pending":
      return fill(r.cancelledPending, { ...vars, date: formatDate(block.until, lang) });
    case "app_store":
      return appStoreText(lang).refuse;
  }
}

export function formatDate(iso: string, lang: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  try {
    return new Intl.DateTimeFormat(lang === "ar" ? "ar" : lang, { dateStyle: "long", timeZone: "UTC" }).format(d);
  } catch {
    return iso.slice(0, 10);
  }
}

/** How long after a payment event the "being made" screen may show for a clinic that is not active yet. */
const PAYMENT_SEEN_MS = 2 * 3600_000;
/** How long a ?billing=success return alone (no payment event yet) keeps the "activating" screen up. */
export const RETURN_GRACE_MS = 15 * 60_000;

/**
 * May ?billing=success show "your first week is being made" for a clinic
 * that is not active yet? Only with evidence of a payment: a recent ledger
 * row for one of its subscriptions or a payment_succeeded event — or within
 * a short grace after the clinic first came back from checkout (the webhook
 * is usually seconds behind the redirect). A bookmarked or shared
 * ?billing=success link alone does not.
 */
export async function paymentSeen(clinicId: string, admin: SupabaseClient | null, now = new Date(), returned?: CheckoutReturn | null): Promise<boolean> {
  // Back from checkout with Dodo's own parameters, within RETURN_GRACE_MS: the card says "confirming", never "received".
  if (returned && returnHolds({ ret: returned, plan: "trial", now }) && now.getTime() - Date.parse(returned.at) < RETURN_GRACE_MS) return true;
  const since = now.getTime() - PAYMENT_SEEN_MS;
  if (admin) {
    const subs = await supabaseSubscriptionStore(admin).forClinic(clinicId);
    if (subs?.some((r) => (r.status === "pending" || r.status === "active") && Date.parse(r.updated_at ?? "") >= since)) return true;
    try {
      const { count } = await admin
        .from("dentvid_events")
        .select("id", { count: "exact", head: true })
        .eq("clinic_id", clinicId)
        .eq("name", "payment_succeeded")
        .gte("created_at", new Date(since).toISOString());
      if ((count ?? 0) > 0) return true;
    } catch {
      // no events table: fall through to the grace window
    }
  }
  return successReturnFresh(clinicId, now);
}

/** True the first time a clinic lands on ?billing=success and for RETURN_GRACE_MS after; true when Redis is unavailable (old behaviour). */
async function successReturnFresh(clinicId: string, now: Date): Promise<boolean> {
  try {
    const { webOpsStore } = await import("./ops-server");
    const store = await webOpsStore();
    if (!store) return true;
    const key = `dv:billing-return:${clinicId}`;
    const first = await store.get(key);
    if (!first) {
      await store.set(key, now.toISOString(), 6 * 3600);
      return true;
    }
    return now.getTime() - Date.parse(first) < RETURN_GRACE_MS;
  } catch {
    return true;
  }
}

/** What the app shows where the plan picker would be. */
export type AppBillingPanel =
  | { kind: "plans" }
  | { kind: "update_payment"; selfServe: boolean }
  | { kind: "pending" }
  /** Back from checkout, the plan not on yet (checkout-return.ts): "we're confirming your payment, don't pay again". */
  | { kind: "confirming" }
  | { kind: "disputed" }
  | { kind: "admin_paused" }
  | { kind: "cancelled_pending"; until: string }
  /** An App Store plan Apple could not renew: fixed in the iPhone's Settings, never by buying again. */
  | { kind: "app_store" };

/** Paused on a card problem → "update your payment", not "choose a plan" (a new plan would charge twice). */
export async function loadAppBillingPanel(
  clinic: ClinicBillingRow & { adminPaused?: boolean },
  admin: SupabaseClient | null,
  now = new Date(),
  returned?: CheckoutReturn | null,
): Promise<AppBillingPanel> {
  // Paused by the owner from the admin panel: say so honestly (never "choose a plan" to a paying clinic).
  if (clinic.adminPaused) return { kind: "admin_paused" };
  if (clinic.plan === "active") return { kind: "plans" };
  const block = await loadCheckoutBlock(clinic, admin, now, returned);
  if (!block || block.code === "active") return { kind: "plans" };
  if (block.code === "payment_update") return { kind: "update_payment", selfServe: !!dodoApiKey() };
  if (block.code === "pending") return { kind: "pending" };
  if (block.code === "confirming") return { kind: "confirming" };
  if (block.code === "disputed") return { kind: "disputed" };
  if (block.code === "app_store") return { kind: "app_store" };
  return { kind: "cancelled_pending", until: block.until };
}
