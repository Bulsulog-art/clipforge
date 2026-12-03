import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { appUrl } from "@/lib/app-url";
import { LIVE_SUBSCRIPTIONS, LIVE_TOPUP } from "@/lib/revenuecat-products";
import { createDodoCheckout, dodoProductId, type PlanKey } from "@/lib/dodo";
import type { CheckoutErrorCode } from "@/lib/checkout-errors";

// Web payments go through Dodo Payments (hosted checkout). The iOS app keeps
// buying through the App Store / RevenueCat; both land in the same credit
// ledger, keyed by the same catalogue (lib/revenuecat-products).

const SELLABLE = new Set<string>([...LIVE_SUBSCRIPTIONS, LIVE_TOPUP]);
const SUBSCRIPTIONS = new Set<string>(LIVE_SUBSCRIPTIONS);

// The billing buttons are plain links, so an error used to be a page of raw
// JSON on the phone. Every refusal now goes back to Billing with a short code
// the page turns into a message (lib/checkout-errors).

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(appUrl("/login?redirect=/dashboard/billing", req));

  const product = new URL(req.url).searchParams.get("product");
  const fail = (code: CheckoutErrorCode) =>
    NextResponse.redirect(appUrl(`/dashboard/billing?checkout_error=${code}`, req), 303);

  if (!product || !SELLABLE.has(product)) return fail("invalid_product");
  const plan = product as PlanKey;

  const { data: profile } = await supabase
    .from("profiles")
    .select("tier")
    .eq("id", user.id)
    .maybeSingle();
  const tier = (profile?.tier as string | undefined) ?? "free";

  // Top-ups are for members only: credits alone don't lift the watermark or
  // the source-length cap, so a pack bought without a plan is a dead end.
  if (plan === LIVE_TOPUP && (!profile || tier === "free")) return fail("plan_required");

  // A member cannot start a second subscription by accident: the profile
  // cannot tell which plan is current, and a new checkout is a new
  // subscription (CF-MW-5). Changing plans goes through cancelling first.
  if (SUBSCRIPTIONS.has(plan) && tier !== "free") return fail("already_subscribed");

  const apiKey = process.env.DODO_API_KEY?.trim();
  const productId = dodoProductId(plan);
  if (!apiKey || !productId) return fail("unavailable");

  try {
    const checkoutUrl = await createDodoCheckout({
      apiKey,
      productId,
      plan,
      userId: user.id,
      email: user.email,
      returnUrl: appUrl("/dashboard/billing?checkout=done", req).toString(),
    });
    return NextResponse.redirect(checkoutUrl);
  } catch (e) {
    console.error("[checkout] dodo checkout failed", (e as Error).message);
    return fail("failed");
  }
}
