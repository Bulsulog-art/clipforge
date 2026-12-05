import type { SupabaseClient } from "@supabase/supabase-js";
import { requestsText, type ChangeReason } from "@/content/dentvideo-requests";
import { CHANGE_EMAIL_TEXT } from "@/content/dentvideo-change-email";
import { fill, lifecycleText } from "@/content/dentvideo-lifecycle";
import { CONTACT_EMAIL, renderEmail, type Rendered } from "./email-layout";
import { clinicLabel, tidy } from "./lifecycle-email";
import { isTestEmail, lifecycleConfig } from "./lifecycle";
import { sendEmail } from "./email";

/**
 * "Your video change is ready" / "We couldn't make your video change" (journey C4), in the
 * clinic's language. The worker asks for it through api/internal/dentvideo/notify
 * ({kind: "change", clinicId, requestId}) once it has set a change request (dentvid_change_requests,
 * 0025) to done, refused or failed.
 *
 * The request row is read here, never taken from the worker's call: its status and reason decide
 * the email, and it must belong to the clinic named in the call (a request id of another clinic is
 * "no request", nothing is sent). Skipped like the other notices: no address, a test account, a
 * request still queued or working. At most one email per request (Resend idempotency key).
 */
export type ChangeNoticeResult = { sent: boolean; reason?: "no clinic" | "no request" | "not finished" | "no email" | "test account" | "send failed" };

const REASONS = new Set<ChangeReason>(["checks", "no_plan", "busy", "technical", "not_possible"]);

export function changeEmail(args: { language: string; clinicName: string; outcome: "done" | "refused" | "failed"; reason: string | null; appUrl: string }): Rendered {
  const { lang, copy: c } = lifecycleText(args.language);
  const t = requestsText(lang);
  const e = CHANGE_EMAIL_TEXT[(lang in CHANGE_EMAIL_TEXT ? lang : "en") as keyof typeof CHANGE_EMAIL_TEXT];
  const clinic = clinicLabel(args.clinicName);
  const done = args.outcome === "done";
  const reason = (REASONS.has(args.reason as ChangeReason) ? args.reason : args.outcome === "refused" ? "not_possible" : "technical") as ChangeReason;
  const subject = done ? e.doneSubject : e.notSubject;
  const body = done ? e.doneBody : t.change.reasons[reason];
  return renderEmail({
    lang,
    subject,
    preheader: body,
    title: subject,
    hello: tidy(fill(c.hello, { clinic, email: CONTACT_EMAIL })),
    blocks: [{ kind: "p", text: body }],
    button: { label: e.button, url: args.appUrl },
    signoff: c.signoff,
    footer: e.footer,
    brand: { name: clinic },
  });
}

export async function sendChangeNotice(
  db: SupabaseClient,
  clinicId: string,
  requestId: string,
  opts: { send?: typeof sendEmail; appUrl?: string } = {},
): Promise<ChangeNoticeResult> {
  const { data: clinic } = await db.from("dentvid_clinics").select("owner_id, profile").eq("id", clinicId).maybeSingle();
  if (!clinic) return { sent: false, reason: "no clinic" };
  const { data: req } = await db.from("dentvid_change_requests").select("id, clinic_id, status, reason").eq("id", requestId).eq("clinic_id", clinicId).maybeSingle();
  const row = req as { id: string; clinic_id: string; status: string; reason: string | null } | null;
  // Only this clinic's own request (the filter above, and again here).
  if (!row || row.clinic_id !== clinicId) return { sent: false, reason: "no request" };
  if (row.status !== "done" && row.status !== "refused" && row.status !== "failed") return { sent: false, reason: "not finished" };
  const { data: owner } = await db.auth.admin.getUserById(clinic.owner_id as string);
  const email = owner?.user?.email;
  if (!email) return { sent: false, reason: "no email" };
  if (isTestEmail(email)) return { sent: false, reason: "test account" };
  const profile = (clinic.profile ?? {}) as { name?: string; language?: string };
  const msg = changeEmail({
    language: profile.language ?? "en",
    clinicName: profile.name ?? "",
    outcome: row.status,
    reason: row.reason,
    appUrl: opts.appUrl ?? `${lifecycleConfig(process.env).base}/app`,
  });
  const sent = await (opts.send ?? sendEmail)(email, msg, {
    idempotencyKey: `dentvideo-change-${row.id}`,
    log: { clinicId, kind: row.status === "done" ? "change_done" : row.status === "refused" ? "change_refused" : "change_failed", language: profile.language ?? null },
  });
  return sent ? { sent: true } : { sent: false, reason: "send failed" };
}
