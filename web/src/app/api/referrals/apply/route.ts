import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * POST /api/referrals/apply — switched off (CF-IOS-3, 2026-12-03).
 *
 * Credit rewards for codes break the no-referral-rewards / no-coupons rule,
 * and the route was broken live anyway: the database function it called
 * failed on every valid code and the route showed the raw Postgres error in
 * the app. It now answers 410 with a plain message (the iOS app shows any
 * non-2xx `error`). Whether codes come back at all is the owner's decision.
 */
export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ error: "Referral and promo codes are not available.", code: "codes_unavailable" }, { status: 410 });
}
