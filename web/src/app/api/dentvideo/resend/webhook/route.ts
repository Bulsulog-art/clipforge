import { NextResponse } from "next/server";
import { dvAdmin } from "@/lib/dentvid/supabase";
import { alerts, cleanError } from "@/lib/dentvid/ops-alert";
import { clinicRefFor, noteWebhookSignatureFailure, raiseOwnerAlert } from "@/lib/dentvid/ops-server";
import { clinicByOwnerEmail } from "@/lib/dentvid/billing-webhook";
import { supabaseEmailIssueStore } from "@/lib/dentvid/email-issues";
import { handleResendEvent, verifySvix, type ResendEvent } from "@/lib/dentvid/resend-webhook";
import { claimWebhook, settleWebhook } from "@/lib/webhook-replay";
import { LIMITS, clientIp } from "@/lib/rate-limit";
import { rateLimited, replayStore } from "@/lib/rate-limit-server";

/**
 * POST /api/dentvideo/resend/webhook — Resend's delivery events for DentVideo's emails
 * (email.bounced, email.complained, email.delivery_delayed). lib/dentvid/resend-webhook.ts
 * holds the rules.
 *
 * Auth: the Svix signature (svix-id, svix-timestamp, svix-signature) with the webhook's
 * signing secret in RESEND_WEBHOOK_SECRET (whsec_…). FAIL-CLOSED: without the secret every
 * call answers 503 and nothing is read or written. A bad signature or a timestamp more than
 * 5 minutes off answers 401.
 *
 * Each delivery is applied once: Redis keyed by svix-id (lib/webhook-replay), and the
 * clinic's row (0037) also remembers the last svix-id it applied. A failed delivery is
 * released so Resend's retry runs.
 *
 * Owner setup: Resend → Webhooks → Add endpoint https://dentvideo.com/api/dentvideo/resend/webhook,
 * events email.bounced, email.complained, email.delivery_delayed; copy its signing secret into
 * RESEND_WEBHOOK_SECRET on the web app (Coolify), then apply supabase/liman/0037.
 */
export const dynamic = "force-dynamic";

const MAX_BODY = 64 * 1024;

export async function POST(req: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
  if (!secret) {
    console.warn("[resend:dentvideo] webhook refused: RESEND_WEBHOOK_SECRET is not set");
    return NextResponse.json({ error: "not configured" }, { status: 503 });
  }
  const limited = await rateLimited([{ key: `rl:resendwh:ip:${clientIp(req.headers)}`, rule: LIMITS.resendWebhookIp }], () => "too many requests");
  if (limited) return limited;
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return NextResponse.json({ error: "payload too large" }, { status: 413 });
  const raw = await req.text();
  if (raw.length > MAX_BODY) return NextResponse.json({ error: "payload too large" }, { status: 413 });

  const id = req.headers.get("svix-id");
  const ok = verifySvix({ secret, id, timestamp: req.headers.get("svix-timestamp"), signature: req.headers.get("svix-signature"), body: raw });
  if (!ok || !id) {
    await noteWebhookSignatureFailure().catch(() => {});
    return NextResponse.json({ error: "bad signature" }, { status: 401 });
  }

  let evt: ResendEvent;
  try {
    evt = JSON.parse(raw) as ResendEvent;
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  if (!evt || typeof evt !== "object") return NextResponse.json({ error: "no event" }, { status: 400 });

  const eventId = id.trim().slice(0, 200);
  const store = replayStore();
  const claimKey = `resend-dv:${eventId}`;
  const claim = await claimWebhook(store, claimKey);
  if (claim === "duplicate") return NextResponse.json({ ok: true, duplicate: true });
  if (claim === "inflight") return NextResponse.json({ error: "delivery in progress" }, { status: 409 });

  let status = 500;
  try {
    const db = dvAdmin();
    const result = await handleResendEvent(evt, eventId, {
      store: supabaseEmailIssueStore(db),
      clinicByEmail: (email) => clinicByOwnerEmail(db, email).catch(() => ({ problem: "lookup failed" as const })),
      clinicRef: (clinicId) => clinicRefFor(db, clinicId),
      alert: raiseOwnerAlert,
      log: (msg) => console.warn(`[resend:dentvideo] ${msg}`),
    });
    status = result.status;
    return NextResponse.json(result.body, { status: result.status });
  } catch (e) {
    await raiseOwnerAlert(alerts.webhookError({ event: `Resend ${String(evt.type ?? "unknown")}`, error: cleanError(e) })).catch(() => {});
    return NextResponse.json({ error: "could not process" }, { status: 500 });
  } finally {
    await settleWebhook(store, claimKey, status < 300);
  }
}
