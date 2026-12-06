import { createHmac, timingSafeEqual } from "node:crypto";
import type { ClinicRef, OwnerAlert } from "./ops-alert";
import { addressHash, clipCodePoints, DELAY_ALERT_AT, redactAddresses, type EmailIssueKind, type EmailIssueStore, type FlagOutcome, type IssueRow } from "./email-issues";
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
 * Events handled: email.bounced, email.complained, email.delivery_delayed,
 * email.delivered. The recipient address is matched to exactly one clinic by
 * its owner's login (the only address DentVideo writes to); that clinic alone
 * is flagged (0037). A bounce or a spam report alerts the owner at once; a
 * delay is only counted, and the owner hears at DELAY_ALERT_AT delays within
 * 7 days; a delivery removes the delay row for that address. An address that
 * matches no clinic or several is never flagged on a guess.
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

export const RESEND_EVENTS: Record<string, EmailIssueKind | "delivered"> = {
  "email.bounced": "bounced",
  "email.complained": "complained",
  "email.delivery_delayed": "delayed",
  "email.delivered": "delivered",
};

export type ResendEvent = {
  type?: unknown;
  created_at?: unknown;
  data?: { to?: unknown; subject?: unknown; bounce?: { message?: unknown; type?: unknown; subType?: unknown } | null } | null;
};

/** RFC 5321's longest path: a longer `to` entry is skipped before any regex runs. */
export const MAX_TO_ENTRY = 320;

/** Addresses that are not a clinic's: Resend's test sink and our own. */
const NOT_A_CLINIC = new Set(["delivered@resend.dev", "bounced@resend.dev", "complained@resend.dev", "hello@dentvideo.com"]);
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}$/;

export function recipients(evt: ResendEvent): string[] {
  const to = evt.data?.to;
  const list = Array.isArray(to) ? to : typeof to === "string" ? [to] : [];
  const out = new Set<string>();
  for (const v of list) {
    if (typeof v !== "string" || v.length > MAX_TO_ENTRY) continue;
    // "Name <a@b>" or a bare address (a linear scan: the last "<" and the ">" after it).
    const lt = v.lastIndexOf("<");
    const gt = lt >= 0 ? v.indexOf(">", lt + 1) : -1;
    const addr = (lt >= 0 && gt > lt + 1 ? v.slice(lt + 1, gt) : v).trim().toLowerCase();
    if (EMAIL.test(addr) && !NOT_A_CLINIC.has(addr)) out.add(addr);
  }
  return [...out].slice(0, 5);
}

/**
 * Resend's short reason, for the owner (never shown to the clinic), with
 * every email address in it replaced by "<address>" (it is stored in 0037).
 */
export function bounceDetail(evt: ResendEvent): string | null {
  const b = evt.data?.bounce;
  if (!b) return null;
  const parts = [b.type, b.subType, b.message].filter((x): x is string => typeof x === "string" && x.trim() !== "");
  return parts.length ? clipCodePoints(redactAddresses(parts.join(" · ")).replace(/\s+/g, " "), 300) : null;
}

const TITLES: Record<EmailIssueKind, { tr: string; en: string; what: string }> = {
  bounced: { tr: "Kliniğe e-posta ulaşmadı (geri döndü)", en: "An email to a clinic bounced", what: "An email to this clinic's account address bounced: the clinic is not getting our emails (ready notices, payment notices)." },
  complained: { tr: "Klinik e-postamızı spam olarak işaretledi", en: "A clinic marked our email as spam", what: "This clinic marked one of our emails as spam. Resend stops sending to an address that complains." },
  delayed: {
    tr: "Kliniğe giden e-postalar tekrar tekrar gecikiyor",
    en: "Email to a clinic keeps being delayed",
    what: `Resend reported delayed delivery to this clinic's account address ${DELAY_ALERT_AT} or more times within 7 days, with no bounce since (the receiving server is slow or refusing for now). The clinic sees nothing about it.`,
  },
};

export function emailIssueAlert(a: { clinic: ClinicRef; kind: EmailIssueKind; subject: string | null; detail: string | null; flagged: boolean; delays?: number }): OwnerAlert {
  const t = TITLES[a.kind];
  const facts: [string, string][] = [];
  if (a.kind === "delayed" && a.delays) facts.push(["Delays in 7 days", String(a.delays)]);
  if (a.subject) facts.push(["Email", clipCodePoints(a.subject, 120)]);
  if (a.detail) facts.push(["Reason", a.detail]);
  return {
    key: `email_issue:${a.clinic.id}:${a.kind}`,
    severity: a.kind === "bounced" ? "urgent" : "warning",
    titleTr: t.tr,
    titleEn: t.en,
    clinic: a.clinic,
    what: [t.what],
    facts,
    done:
      a.kind === "delayed"
        ? ["Nothing is shown to the clinic for a delay. The count resets when Resend reports a delivery to this address."]
        : a.flagged
          ? ["The clinic's app now shows a banner asking it to check its address (it goes away when the clinic confirms the address or the address changes). If the clinic confirms it, you get a separate alert."]
          : ["Nothing was flagged in the app (migration 0037 is not applied yet)."],
    todo:
      a.kind === "delayed"
        ? ["Check the clinic's address and its mail server in Resend's logs; if a bounce follows, you will hear about it."]
        : [
            "Check the clinic's account address in /dentvideo/admin; if it has a typo, contact the clinic another way.",
            "Resend keeps the address on its suppression list: once the address is fixed or confirmed, remove it there, or no email will go out to it.",
          ],
  };
}

/** The clinic clicked "This address is right" (POST /api/dentvideo/email-status). */
export function emailConfirmedAlert(clinic: ClinicRef, row: IssueRow): OwnerAlert {
  const what = row.kind === "complained" ? "marked one of our emails as spam" : "had an email bounce";
  return {
    key: `email_confirmed:${clinic.id}`,
    severity: "warning",
    titleTr: "Klinik e-posta adresini doğruladı: Resend engelini kaldırın",
    titleEn: "A clinic confirmed its email address: lift Resend's suppression",
    clinic,
    what: [
      `This clinic's account address ${what} (${row.at.slice(0, 10)}). The clinic has now clicked "This address is right" in the app.`,
      "Resend still suppresses the address: until it is removed from the suppression list, no email of ours reaches the clinic.",
    ],
    facts: [["Reported", row.kind]],
    done: ["The banner is hidden for the clinic and the confirmation is recorded (dentvid_email_issues.confirmed_at). The clinic was told we will check it and write to them, not that delivery resumes."],
    todo: [
      "Resend dashboard → Suppressions: remove the clinic's account address.",
      "Then write to the clinic from hello@dentvideo.com to confirm the address works.",
      row.kind === "complained" ? "A spam report means they asked not to get our email: ask before removing it." : "If the address bounces again, the banner comes back by itself.",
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
  if (kind === "delivered") {
    // No clinic lookup: the delay row is found by the address hash alone.
    let cleared = 0;
    for (const addr of recipients(evt)) if (deps.store && (await deps.store.clearDelayed(addressHash(addr)))) cleared++;
    return { status: 200, body: { ok: true, event: type, cleared } };
  }
  const subject = typeof evt.data?.subject === "string" ? evt.data.subject : null;
  const detail = bounceDetail(evt);
  const now = deps.now?.() ?? new Date();
  const outcomes: { clinic?: string; outcome: FlagOutcome | "no clinic" | "several clinics"; delays?: number }[] = [];
  for (const addr of recipients(evt)) {
    const found = await deps.clinicByEmail(addr);
    if ("problem" in found) {
      if (found.problem === "lookup failed") return { status: 500, body: { error: "clinic lookup failed" } };
      deps.log?.(`resend ${type}: ${found.problem}`);
      outcomes.push({ outcome: found.problem });
      continue;
    }
    const { outcome, delays } = deps.store
      ? await deps.store.flag(found.clinicId, { addressHash: addressHash(addr), kind, detail, eventId, at: now })
      : { outcome: "migration missing" as const, delays: 0 };
    outcomes.push({ clinic: found.clinicId, outcome, ...(kind === "delayed" ? { delays } : {}) });
    if (outcome === "duplicate" || outcome === "kept") continue;
    if (outcome === "migration missing") deps.log?.("resend webhook: apply migration 0037 (dentvid_email_issues)");
    // A delay is only counted; the owner hears once it reaches DELAY_ALERT_AT (exactly then,
    // so a long run of delays is one alert, not one per event; the key also dedupes).
    if (kind === "delayed" && !(outcome === "flagged" && delays === DELAY_ALERT_AT)) continue;
    await deps
      .alert(emailIssueAlert({ clinic: await deps.clinicRef(found.clinicId), kind, subject, detail, flagged: outcome === "flagged", delays }))
      .catch(() => {});
  }
  return { status: 200, body: { ok: true, event: type, outcomes } };
}
