import { NextResponse } from "next/server";
import { z } from "zod";
import { dvAdmin } from "@/lib/dentvid/supabase";
import { workerAuthorised } from "@/lib/dentvid/internal-auth";
import { sendReadyNotice } from "@/lib/dentvid/ready-notice";
import { sendDelayNotice } from "@/lib/dentvid/delay-notice";
import { parseWeekDowngrade } from "@/lib/dentvid/week-downgrade";
import { sendChangeNotice } from "@/lib/dentvid/change-notice";
import { sendReadyPush } from "@/lib/dentvid/apns";
import { sendPausedNotice } from "@/lib/dentvid/paused-notice";
import { LIMITS } from "@/lib/rate-limit";
import { rateLimited } from "@/lib/rate-limit-server";

/**
 * Called by the worker:
 *   week | recording   a clinic's week or recording is ready: emails the
 *                      clinic owner a "ready for your review" note in the
 *                      clinic's language, and pushes the same notice to the
 *                      owner's iPhones (lib/dentvid/apns.ts);
 *                      `downgraded` (optional): the worker made the week smaller
 *                      than the plan promised; the email says "{made} of {promised}".
 *   change             a change request ended (done / refused / failed): one
 *                      email saying so (lib/dentvid/change-notice.ts). The web
 *                      reads the request itself; it must be this clinic's.
 *   late | first-late  a watchdog found the clinic's week late: one calm
 *                      "running late" email (lib/dentvid/delay-notice.ts).
 *                      The worker asks once per clinic and week, and says
 *                      whether the week is really queued (`queued`; absent
 *                      reads as not, so the email never claims it wrongly);
 *   paused             billing reconcile paused the clinic (reason on_hold:
 *                      Dodo says so; lapsed: no renewal past the grace): the
 *                      clinic's "videos paused, here is how to fix billing"
 *                      email (lib/dentvid/paused-notice.ts), only while the
 *                      clinic is still paused.
 * Authenticated with the shared WORKER_INTERNAL_TOKEN (Bearer), which also
 * exempts it from the browser Origin check. Every kind shares the same rate
 * limits, so a worker bug (or a leaked token) cannot become an email storm.
 *
 * Answers the worker reads (worker/src/dentvid/notify.ts): {sent: true};
 * {sent: false, reason} when it decided not to send (final); {sent: false}
 * when the email provider failed (worth a retry); 404 for an unknown clinic.
 */
const Week = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Body = z.union([
  z.object({
    clinicId: z.string().uuid(),
    kind: z.enum(["week", "recording"]),
    ready: z.number().int().min(0),
    flagged: z.number().int().min(0),
    week: Week.optional(),
    // B2 (worker/src/dentvid/downgrade.ts): the week came out smaller than the plan promised. Optional
    // (older workers do not send it) and read leniently: a malformed value is dropped, never a 400,
    // so the ready email still goes (lib/dentvid/week-downgrade.ts parseWeekDowngrade).
    downgraded: z.unknown().optional(),
  }),
  z.object({
    clinicId: z.string().uuid(),
    kind: z.literal("change"),
    requestId: z.string().uuid(),
  }),
  z.object({
    clinicId: z.string().uuid(),
    kind: z.enum(["late", "first-late"]),
    week: Week.optional(),
    queued: z.boolean().optional(),
  }),
  z.object({
    clinicId: z.string().uuid(),
    kind: z.literal("paused"),
    reason: z.enum(["on_hold", "lapsed"]),
  }),
]);

/** Reasons the web app decided not to send: final, the worker does not retry them. */
const FINAL = new Set([
  "no email",
  "test account",
  "nothing ready",
  "already delivered",
  "not active",
  // change: no such request for this clinic, or it is not finished yet.
  "no request",
  "not finished",
  // paused: sendPaymentProblem's decisions, and a clinic that is no longer paused.
  "not paused",
  "app store",
  "deduped",
  "unverified",
  "disabled",
  "no email key",
  "migration missing",
]);

export async function POST(req: Request) {
  if (!workerAuthorised(req.headers.get("authorization"))) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const body = parsed.data;
  const { clinicId } = body;
  const limited = await rateLimited(
    [
      { key: `rl:notify:clinic:${clinicId}`, rule: LIMITS.notifyClinic },
      { key: "rl:notify:global", rule: LIMITS.notifyGlobal },
    ],
    () => "too many notices",
  );
  if (limited) return limited;

  const admin = dvAdmin();
  if (body.kind === "change") return answer(await sendChangeNotice(admin, clinicId, body.requestId));
  if (body.kind === "paused") return answer(await sendPausedNotice(admin, clinicId, body.reason));
  if (!("ready" in body)) {
    const res = await sendDelayNotice(admin, clinicId, body.kind, { week: body.week ?? null, queued: body.queued === true });
    return answer(res);
  }
  const { kind, ready, flagged } = body;
  const downgraded = kind === "week" && body.downgraded !== undefined ? parseWeekDowngrade(body.downgraded) : null;
  if (kind === "week" && body.downgraded !== undefined && !downgraded) console.warn("[dentvideo notify] ignored a malformed `downgraded`", { clinicId });
  const res = downgraded ? await sendReadyNotice(admin, clinicId, kind, { ready, flagged }, { downgraded }) : await sendReadyNotice(admin, clinicId, kind, { ready, flagged });
  // The iPhone app's push: independent of the email (a bounced address still gets the push). Never throws.
  if (res.reason !== "no clinic") await sendReadyPush(admin, clinicId, kind, { ready, flagged });
  return answer(res);
}

function answer(res: { sent: boolean; reason?: string }) {
  if (res.reason === "no clinic") return NextResponse.json({ error: "no clinic" }, { status: 404 });
  // A test account used to come back as a bare {sent: false}, which the worker reads as a
  // provider failure and retried for hours; it is a decision, like no address.
  if (res.reason && FINAL.has(res.reason)) return NextResponse.json({ sent: false, reason: res.reason });
  return NextResponse.json({ sent: res.sent });
}
