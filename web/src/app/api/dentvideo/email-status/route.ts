import { NextResponse } from "next/server";
import { dvSession } from "@/lib/dentvid/auth";
import { dvErrors } from "@/lib/dentvid/locale-server";
import { adminOrNull } from "@/lib/dentvid/billing-state";
import { supabaseEmailIssueStore } from "@/lib/dentvid/email-issues";
import { emailConfirmedAlert } from "@/lib/dentvid/resend-webhook";
import { clinicRefFor, raiseOwnerAlert } from "@/lib/dentvid/ops-server";
import { LIMITS } from "@/lib/rate-limit";
import { rateLimited } from "@/lib/rate-limit-server";

/**
 * POST /api/dentvideo/email-status — "This address is right" on the email banner
 * (lib/dentvid/email-issues.ts).
 *
 * A bounce or a spam report puts the address on Resend's suppression list, so a
 * click here does NOT make our email reach it again. What it does:
 *   1. alerts the owner (Turkish): the clinic confirmed its address, lift Resend's
 *      suppression. Unless that alert was delivered (sent, or already sent today),
 *      nothing is recorded and the answer is 500 (also when alerts are muted or
 *      disabled), so the banner stays and the clinic can try again;
 *   2. records the confirmation (confirmed_at; the row is kept), which hides the banner.
 * The clinic comes from the session only; no id is read from the request, so one
 * clinic can never confirm (or see) another's.
 */
export const dynamic = "force-dynamic";

export async function POST() {
  const { db, user } = await dvSession();
  if (!user) return NextResponse.json({ error: (await dvErrors()).signIn }, { status: 401 });
  const limited = await rateLimited([{ key: `rl:emailstatus:user:${user.id}`, rule: LIMITS.emailStatusUser }], async () => (await dvErrors()).tooMany);
  if (limited) return limited;
  const { data: clinic } = await db.from("dentvid_clinics").select("id").eq("owner_id", user.id).maybeSingle();
  if (!clinic) return NextResponse.json({ error: "no clinic" }, { status: 404 });
  const clinicId = clinic.id as string;
  const admin = await adminOrNull();
  if (!admin) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  const store = supabaseEmailIssueStore(admin);
  try {
    const row = await store.read(clinicId);
    if (!row || row.confirmedAt || row.kind === "delayed") return NextResponse.json({ ok: true, recorded: false });
    const sent = await raiseOwnerAlert(emailConfirmedAlert(await clinicRefFor(admin, clinicId), row));
    // Recorded only once the owner has the alert (sent now, or already sent today). Muted, disabled
    // or no recipient counts as failed: hiding the banner while nobody lifts the suppression would be
    // a silent confirmation.
    if (sent !== "sent" && sent !== "deduped") {
      console.error("[dentvideo email-status] owner alert not delivered; confirmation not recorded", clinicId, sent);
      return NextResponse.json({ error: "could not save" }, { status: 500 });
    }
    await store.confirm(clinicId, new Date());
  } catch (e) {
    console.error("[dentvideo email-status] could not record", (e as Error).message);
    return NextResponse.json({ error: "could not save" }, { status: 500 });
  }
  return NextResponse.json({ ok: true, recorded: true });
}
