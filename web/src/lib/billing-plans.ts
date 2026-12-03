import { PRICING } from "@/lib/site";

/**
 * What /dashboard/billing offers, built from PRICING (lib/site) so the page
 * cannot drift from /pricing again (CF-MW-9: it said "about $5/mo" and
 * "Hour-long sources" while the rest of the site said $4.17 and 90 minutes).
 * Products must match the webhook's catalogue (lib/revenuecat-products).
 */
export const PLUS_PLANS = [
  {
    product: "clipforge_plus_yearly",
    name: PRICING.yearly.label,
    price: PRICING.yearly.price,
    cadence: "/yr",
    credits: `${PRICING.yearly.credits.toLocaleString("en-US")} credits a year · ${PRICING.yearly.perMonth}/mo`,
    highlight: true,
  },
  {
    product: "clipforge_plus_weekly",
    name: PRICING.weekly.label,
    price: PRICING.weekly.price,
    cadence: "/wk",
    credits: `${PRICING.weekly.credits} credits every week`,
    highlight: false,
  },
] as const;

export const PLUS_FEATURES = [
  "No watermark",
  `Sources up to ${PRICING.plus.sourceMinutes} minutes (free is capped at ${PRICING.free.sourceMinutes})`,
  "Tell it what to clip · prompt-driven",
  "5 caption styles + niche-tuned looks",
  "Speaker-tracked vertical framing",
  "Translate a clip's captions into 14 languages",
  "Credits refill every billing cycle",
];

export const CREDIT_PACKS = [
  { product: "clipforge_credits_topup", name: "Top-up", price: PRICING.topup.price, credits: PRICING.topup.credits, best: true },
];

/** Same wording as /pricing. Nothing ever expires credits. */
export const TOPUP_NOTE = "One-time packs for when you need credits right now. Credits don't expire.";

export const SUPPORT_EMAIL = "info@bulsulabs.com";

/** How a web subscriber stops renewal; the web has no cancel button of its own yet (CF-MW-7). */
export const CANCEL_HOW =
  "To cancel, use the “Manage subscription” link in your Dodo Payments receipt email (web purchases) or Settings → Manage subscription in the iOS app. Or email us and we cancel it for you. You keep Plus until the end of the period you paid for.";

/** The banner after Dodo sends the person back with ?checkout=done (CF-MW-5). */
export function paidBanner(isPlus: boolean): string {
  return isPlus
    ? "Payment received. Your plan is active."
    : "Payment received. Your plan and credits usually appear within a minute.";
}
