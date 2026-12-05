import { createHmac, timingSafeEqual } from "node:crypto";
import type { ClinicRef, OwnerAlert } from "./ops-alert";
import { addressHash, type EmailIssueKind, type EmailIssueStore, type FlagOutcome } from "./email-issues";
import type { ClinicByEmail } from "./billing-webhook";

/**
 * Resend's delivery webhooks for DentVideo (POST /api/dentvideo/resend/webhook).
 *
 * Signature: Resend signs with Svix (https://docs.svix.com/receiving/verifying-payloads/how-manual):
 *   signed content = `${svix-id}.${svix-timestamp}.${raw body}`
 *   key            = base64-decode(the secret without its `whsec_` prefix)
 *   svix-signature = space-separated `v1,<base64 HMAC-SHA256>` entries (any one may match)
 * A timestamp more than 5 minutes from now (either way) is refused, and every
 * comparison is constant-time.
 *
 * Events handled: email.bounced, email.complained, email.delivery_delayed.
 * The recipient address is matched to exactly one clinic by its owner's login
 * (the only address DentVideo writes to); that clinic alone is flagged
 * (0037) and the owner is alerted. An address that matches no clinic or
 * several is never flagged on a guess.
 */

export const SVIX_TOLERANCE_SEC = 300;

export function verifySvix(args: { secret: string; id: string | null; timestamp: string | null; signature: string | null; body: string; nowSec?: number }): boolean {
  const { secret, id, timestamp, signature, body } = args;
  if (!secret || !id || !timestamp || !signature) return false;
  if (!/^\d{1,12}$/.test(timestamp)) return false;
  const ts = Number(timestamp);
  const now = args.nowSec ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - ts) > SVIX_TOLERANCE_SEC) return false;
  const key = Buffer.from(secret.trim().replace(/^whsec_/, ""), "base64");
  if (!key.length) return false;
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();
  let ok = false;
  for (const part of signature.trim().split(/\s+/)) {
    const comma = part.indexOf(",");
    if (comma < 0 || part.slice(0, comma) !== "v1") continue;
    const given = Buffer.from(part.slice(comma + 1), "base64");
    // No early return: every entry is compared, so timing does not reveal which one matched.
    if (given.length === expected.length && timingSafeEqual(given, expected)) ok = true;
  }
  return ok;
}

/** Sign like Svix does (tests, and the owner's local check). */
export function signSvix(secret: string, id: string, timestamp: string, body: string): string {
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  return `v1,${createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64")}`;
}

export const RESEND_EVENTS: Record<string, EmailIssueKind> = {
  "email.bounced": "bounced",
  "email.complained": "complained",
  "email.delivery_delayed": "delayed",
};

export type ResendEvent = {
  type?: unknown;
  created_at?: unknown;
  data?: { to?: unknown; subject?: unknown; bounce?: { message?: unknown; type?: unknown; subType?: unknown } | null } | null;
};

/** Addresses that are not a clinic's: Resend's test sink and our own. */
const NOT_A_CLINIC = new Set(["delivered@resend.dev", "bounced@resend.dev", "complained@resend.dev", "hello@dentvideo.com"]);
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}$/;

export function recipients(evt: ResendEvent): string[] {
  const to = evt.data?.to;
  const list = Array.isArray(to) ? to : typeof to === "string" ? [to] : [];
  const out = new Set<string>();
  for (const v of list) {
    if (typeof v !== "string") continue;
    // "Name <a@b>" or a bare address.
    const addr = (/<([^>]+)>/.exec(v)?.[1] ?? v).trim().toLowerCase();
    if (EMAIL.test(addr) && !NOT_A_CLINIC.has(addr)) out.add(addr);
  }
  return [...out].slice(0, 5);
}

/** Resend's short reason, for the owner (never shown to the clinic). */
export function bounceDetail(evt: ResendEvent): string | null {
  const b = evt.data?.bounce;
  if (!b) return null;
  const parts = [b.type, b.subType, b.message].filter((x): x is string => typeof x === "string" && x.trim() !== "");
  return parts.length ? parts.join(" · ").replace(/\s+/g, " ").slice(0, 300) : null;
}

const TITLES: Record<EmailIssueKind, { tr: string; en: string; what: string }> = {
  bounced: { tr: "Kliniğe e-posta ulaşmadı (geri döndü)", en: "An email to a clinic bounced", what: "An email to this clinic's account address bounced: the clinic is not getting our emails (ready notices, payment notices)." },
  complained: { tr: "Klinik e-postamızı spam olarak işaretledi", en: "A clinic marked our email as spam", what: "This clinic marked one of our emails as spam. Resend stops sending to an address that complains." },
  delayed: { tr: "Kliniğe giden e-posta gecikiyor", en: "Email to a clinic is delayed", what: "Resend could not deliver an email to this clinic yet and is still retrying (the receiving server is slow or refusing for now)." },
};

export function emailIssueAlert(a: { clinic: ClinicRef; kind: EmailIssueKind; subject: string | null; detail: string | null; flagged: boolean }): OwnerAlert {
  const t = TITLES[a.kind];
  const facts: [string, string][] = [];
  if (a.subject) facts.push(["Email", a.subject.slice(0, 120)]);
  if (a.detail) facts.push(["Reason", a.detail]);
  return {
    key: `email_issue:${a.clinic.id}:${a.kind}`,
    severity: a.kind === "bounced" ? "urgent" : "warning",
    titleTr: t.tr,
    titleEn: t.en,
    clinic: a.clinic,
    what: [t.what],
    facts,
    done: a.flagged
      ? ["The clinic's app now shows a banner asking it to check its address (it goes away when the clinic confirms the address or the address changes)."]
      : ["Nothing was flagged in the app (migration 0037 is not applied yet)."],
    todo:
      a.kind === "delayed"
        ? ["Nothing yet; if a bounce follows, you will hear about it."]
        : [
            "Check the clinic's account address in /dentvideo/admin; if it has a typo, contact the clinic another way.",
            "Resend keeps the address on its suppression list: once the address is fixed or confirmed, remove it there, or no email will go out to it.",
          ],
  };
}

export type ResendDeps = {
  store: EmailIssueStore | null;
  clinicByEmail: (email: string) => Promise<ClinicByEmail>;
  clinicRef: (clinicId: string) => Promise<ClinicRef>;
  alert: (a: OwnerAlert) => Promise<unknown>;
  now?: () => Date;
  log?: (msg: string, extra?: Record<string, unknown>) => void;
};

export type ResendResult = { status: 200 | 500; body: Record<string, unknown> };

/** Apply one verified event. 500 only when a lookup failed, so Resend retries it. */
export async function handleResendEvent(evt: ResendEvent, eventId: string, deps: ResendDeps): Promise<ResendResult> {
  const type = typeof evt.type === "string" ? evt.type : "";
  const kind = RESEND_EVENTS[type];
  if (!kind) return { status: 200, body: { ok: true, ignored: type || "no type" } };
  const subject = typeof evt.data?.subject === "string" ? evt.data.subject : null;
  const detail = bounceDetail(evt);
  const now = deps.now?.() ?? new Date();
  const outcomes: { clinic?: string; outcome: FlagOutcome | "no clinic" | "several clinics" }[] = [];
  for (const addr of recipients(evt)) {
    const found = await deps.clinicByEmail(addr);
    if ("problem" in found) {
      if (found.problem === "lookup failed") return { status: 500, body: { error: "clinic lookup failed" } };
      deps.log?.(`resend ${type}: ${found.problem}`);
      outcomes.push({ outcome: found.problem });
      continue;
    }
    const outcome: FlagOutcome = deps.store
      ? await deps.store.flag(found.clinicId, { addressHash: addressHash(addr), kind, detail, eventId, at: now })
      : "migration missing";
    outcomes.push({ clinic: found.clinicId, outcome });
    if (outcome === "duplicate" || outcome === "kept") continue;
    if (outcome === "migration missing") deps.log?.("resend webhook: apply migration 0037 (dentvid_email_issues)");
    await deps
      .alert(emailIssueAlert({ clinic: await deps.clinicRef(found.clinicId), kind, subject, detail, flagged: outcome === "flagged" }))
      .catch(() => {});
  }
  return { status: 200, body: { ok: true, event: type, outcomes } };
}
