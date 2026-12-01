import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { bearerEquals } from "@/lib/security";
import {
  SUBSCRIPTION_PRODUCTS,
  CONSUMABLE_PRODUCTS,
} from "@/lib/revenuecat-products";

type RCEvent = {
  type: string;
  app_user_id: string;
  original_app_user_id?: string;
  aliases?: string[];
  cancel_reason?: string;
  product_id?: string;
  transaction_id?: string;
  entitlement_ids?: string[];
  expiration_at_ms?: number;
  period_type?: "NORMAL" | "TRIAL" | "INTRO" | "PROMOTIONAL";
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Any write that fails must NOT be acknowledged: a 200 tells RevenueCat the
 * event was delivered and it never retries, so a paying customer would keep
 * no credits. grant_credits / record_refund are idempotent by transaction id,
 * so a retry after a partial success cannot double-grant.
 */
function retryLater(what: string) {
  console.error(`[revenuecat] ${what}; asking RevenueCat to retry`);
  return NextResponse.json(
    { error: "temporary failure — retry" },
    { status: 500 },
  );
}

export async function POST(req: Request) {
  if (
    !bearerEquals(
      req.headers.get("authorization"),
      process.env.REVENUECAT_WEBHOOK_AUTH,
    )
  ) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const payload = (await req.json()) as { event: RCEvent };
  const evt = payload.event;
  if (!evt) return NextResponse.json({ ok: true });

  const svc = createServiceClient();

  // A purchase made before the app's RevenueCat logIn() finished carries an
  // anonymous app_user_id ($RCAnonymousID:…); once logIn runs, RevenueCat
  // aliases it to the Supabase user id and lists that id in `aliases` /
  // `original_app_user_id`. Looking only at app_user_id dropped those paid
  // events as "anonymous" (paid, no credits). Try every id the event names.
  const candidates = [
    evt.app_user_id,
    evt.original_app_user_id,
    ...(evt.aliases ?? []),
  ].filter(
    (id, i, all): id is string =>
      typeof id === "string" && UUID_RE.test(id) && all.indexOf(id) === i,
  );
  let profile: { id: string } | null = null;
  for (const id of candidates) {
    const { data, error } = await svc
      .from("profiles")
      .select("id")
      .eq("id", id)
      .maybeSingle();
    if (error) return retryLater("profile lookup failed");
    if (data) {
      profile = data as { id: string };
      break;
    }
  }
  if (!profile) {
    // The profile doesn't exist yet. The old code did a no-op update (filtered
    // on a non-existent id) and returned 200 — RevenueCat then marked the event
    // delivered and never retried, so a purchase that raced ahead of signup was
    // LOST (paid, no credits). Anonymous RC ids ($RCAnonymousID:…) never map to
    // a profile, so we acknowledge + drop those. For a real (UUID) app_user_id
    // we return 503 so RevenueCat retries with backoff until the profile is
    // created at signup, at which point the retry processes normally.
    if (candidates.length === 0)
      return NextResponse.json({ ok: true, ignored: "anonymous" });
    return NextResponse.json(
      { error: "profile not ready — retry", app_user_id: evt.app_user_id },
      { status: 503 },
    );
  }

  switch (evt.type) {
    case "NON_RENEWING_PURCHASE": {
      const amount = CONSUMABLE_PRODUCTS[evt.product_id ?? ""];
      if (!amount) break;
      const { error } = await svc.rpc("grant_credits", {
        p_user_id: profile.id,
        p_amount: amount,
        p_kind: "purchase",
        p_reason: evt.product_id,
        p_reference: evt.transaction_id,
        p_metadata: { rc_type: evt.type },
      });
      if (error) return retryLater("grant_credits (pack) failed");
      break;
    }

    case "INITIAL_PURCHASE":
    case "RENEWAL":
    case "PRODUCT_CHANGE":
    case "UNCANCELLATION": {
      const sub = SUBSCRIPTION_PRODUCTS[evt.product_id ?? ""];
      if (sub) {
        const { error } = await svc.rpc("grant_credits", {
          p_user_id: profile.id,
          p_amount: sub.credits,
          p_kind: "subscription_grant",
          p_reason: `${evt.product_id} (${sub.period})`,
          p_reference: evt.transaction_id,
          p_metadata: { period: sub.period, type: evt.type },
        });
        if (error) return retryLater("grant_credits (subscription) failed");
        const { error: tierErr } = await svc
          .from("profiles")
          .update({ tier: "starter", revenuecat_app_user_id: profile.id })
          .eq("id", profile.id);
        if (tierErr) return retryLater("tier upgrade failed");
      }
      break;
    }

    // CANCELLATION means auto-renew was switched off: the customer has paid
    // until the period ends and keeps Plus until EXPIRATION arrives. Dropping
    // them to free here took away a week or a year they had paid for.
    // BILLING_ISSUE starts Apple's grace / retry period; if it fails for good,
    // RevenueCat sends EXPIRATION. RevenueCat reports an Apple refund as a
    // CANCELLATION with cancel_reason CUSTOMER_SUPPORT, handled as a refund.
    case "CANCELLATION":
      if (evt.cancel_reason !== "CUSTOMER_SUPPORT") break;
      return refund(svc, profile.id, evt);

    case "BILLING_ISSUE":
      break;

    case "EXPIRATION": {
      const { error } = await svc
        .from("profiles")
        .update({ tier: "free" })
        .eq("id", profile.id);
      if (error) return retryLater("tier downgrade failed");
      break;
    }

    case "REFUND":
      return refund(svc, profile.id, evt);
  }

  return NextResponse.json({ ok: true });
}

async function refund(
  svc: ReturnType<typeof createServiceClient>,
  userId: string,
  evt: RCEvent,
) {
  // Consumable pack refund → claw back credits up to the current balance
  // (already-spent credits can't be reclaimed). record_refund logs the
  // actual amount and is idempotent by transaction.
  const consumable = CONSUMABLE_PRODUCTS[evt.product_id ?? ""];
  if (consumable) {
    const { error } = await svc.rpc("record_refund", {
      p_user_id: userId,
      p_amount: consumable,
      p_reason: `refund ${evt.product_id}`,
      p_reference: evt.transaction_id,
    });
    if (error) return retryLater("record_refund failed");
  }
  // Subscription refund → revoke Plus access (same as an expiration).
  if (SUBSCRIPTION_PRODUCTS[evt.product_id ?? ""]) {
    const { error } = await svc
      .from("profiles")
      .update({ tier: "free" })
      .eq("id", userId);
    if (error) return retryLater("tier downgrade (refund) failed");
  }
  return NextResponse.json({ ok: true });
}
