import { NextResponse } from "next/server";
import { dvSession } from "@/lib/dentvid/auth";
import { dvErrors } from "@/lib/dentvid/locale-server";
import { adminOrNull } from "@/lib/dentvid/billing-state";
import { supabaseEmailIssueStore } from "@/lib/dentvid/email-issues";
import { LIMITS } from "@/lib/rate-limit";
import { rateLimited } from "@/lib/rate-limit-server";

/**
 * POST /api/dentvideo/email-status — "This address is right" on the email banner
 * (lib/dentvid/email-issues.ts): clears the signed-in owner's own clinic's flag.
 * The clinic comes from the session only; no id is read from the request, so one
 * clinic can never clear (or see) another's.
 */
export const dynamic = "force-dynamic";

export async function POST() {
  const { db, user } = await dvSession();
  if (!user) return NextResponse.json({ error: (await dvErrors()).signIn }, { status: 401 });
  const limited = await rateLimited([{ key: `rl:emailstatus:user:${user.id}`, rule: LIMITS.emailStatusUser }], async () => (await dvErrors()).tooMany);
  if (limited) return limited;
  const { data: clinic } = await db.from("dentvid_clinics").select("id").eq("owner_id", user.id).maybeSingle();
  if (!clinic) return NextResponse.json({ error: "no clinic" }, { status: 404 });
  const admin = await adminOrNull();
  if (!admin) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  try {
    await supabaseEmailIssueStore(admin).clear(clinic.id as string);
  } catch (e) {
    console.error("[dentvideo email-status] could not clear", (e as Error).message);
    return NextResponse.json({ error: "could not save" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
