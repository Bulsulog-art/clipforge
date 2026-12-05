import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Email that could not reach a clinic (migration 0037, dentvid_email_issues).
 *
 * Resend tells us (POST /api/dentvideo/resend/webhook) when an email to a
 * clinic's account address bounced, was marked as spam, is being delayed, or
 * was delivered. One row per clinic, written only through the SQL function
 * dentvid_flag_email_issue, which applies an event atomically:
 *
 *   bounced / complained  replace anything, clear an earlier confirmation;
 *                         the app shows a banner until the clinic confirms
 *                         the address (confirmed_at) or the address changes
 *   delayed               never shown to the clinic; counted over a rolling
 *                         7 days, never replaces a bounce or a report; the
 *                         owner hears at DELAY_ALERT_AT delays
 *   delivered             removes a delay row for that address
 *
 * Only a SHA-256 of the address is stored, never the address or the email.
 */

export type EmailIssueKind = "bounced" | "complained" | "delayed";
/** What the clinic sees: delays are the owner's business only. */
export type EmailIssue = { kind: "bounced" | "complained"; at: string };

/** Delays within 7 days (and no bounce since) before the owner hears. */
export const DELAY_ALERT_AT = 3;

/** Lower-cased, trimmed, SHA-256 hex: what 0037 stores instead of the address. */
export function addressHash(address: string): string {
  return createHash("sha256").update(address.trim().toLowerCase()).digest("hex");
}

export type FlagOutcome = "flagged" | "duplicate" | "kept" | "migration missing";
export type FlagResult = { outcome: FlagOutcome; delays: number };
export type IssueRow = { kind: EmailIssueKind; addressHash: string; at: string; confirmedAt: string | null };

export interface EmailIssueStore {
  /** Apply one event for a clinic, atomically (bounce beats delay; a seen event id is "duplicate"). */
  flag(clinicId: string, e: { addressHash: string; kind: EmailIssueKind; detail: string | null; eventId: string; at: Date }): Promise<FlagResult>;
  /** email.delivered: a delay for this address is over. True when a row was removed. */
  clearDelayed(addressHash: string): Promise<boolean>;
  /** The clinic's row, or null. */
  read(clinicId: string): Promise<IssueRow | null>;
  /** The clinic says the address is right: recorded (confirmed_at), not deleted. Returns the row as it was, or null. */
  confirm(clinicId: string, at: Date): Promise<IssueRow | null>;
}

type PgError = { code?: string; message?: string } | null;
const missing = (e: PgError) =>
  !!e && (e.code === "42P01" || e.code === "42883" || e.code === "PGRST202" || e.code === "PGRST205" || /relation .* does not exist|Could not find the (table|function)/i.test(e.message ?? ""));
const KINDS = new Set<EmailIssueKind>(["bounced", "complained", "delayed"]);
const OUTCOMES = new Set<FlagOutcome>(["flagged", "duplicate", "kept"]);

/** The Liman store (service role: the table has no policies). */
export function supabaseEmailIssueStore(admin: SupabaseClient): EmailIssueStore {
  const table = () => admin.from("dentvid_email_issues");
  const toRow = (r: { kind: string; address_hash: string; last_at: string; confirmed_at?: string | null }): IssueRow | null =>
    KINDS.has(r.kind as EmailIssueKind) ? { kind: r.kind as EmailIssueKind, addressHash: r.address_hash, at: r.last_at, confirmedAt: r.confirmed_at ?? null } : null;
  return {
    async flag(clinicId, e) {
      const { data, error } = await admin.rpc("dentvid_flag_email_issue", {
        p_clinic: clinicId,
        p_hash: e.addressHash,
        p_kind: e.kind,
        p_detail: e.detail ? clipCodePoints(e.detail, 300) : null,
        p_event: e.eventId.slice(0, 200),
        p_at: e.at.toISOString(),
      });
      if (missing(error)) return { outcome: "migration missing", delays: 0 };
      if (error) throw new Error(`email issues: flag: ${error.message}`);
      const row = (Array.isArray(data) ? data[0] : data) as { o_outcome?: string; o_delays?: number } | null;
      const outcome = row?.o_outcome as FlagOutcome;
      if (!OUTCOMES.has(outcome)) throw new Error(`email issues: flag: unexpected answer ${JSON.stringify(data)}`);
      return { outcome, delays: Number(row?.o_delays ?? 0) };
    },
    async clearDelayed(hash) {
      const { data, error } = await table().delete().eq("address_hash", hash).eq("kind", "delayed").select("clinic_id");
      if (missing(error)) return false;
      if (error) throw new Error(`email issues: clear delay: ${error.message}`);
      return (data ?? []).length > 0;
    },
    async read(clinicId) {
      const { data, error } = await table().select("kind, address_hash, last_at, confirmed_at").eq("clinic_id", clinicId).maybeSingle();
      if (error || !data) return null;
      return toRow(data as { kind: string; address_hash: string; last_at: string; confirmed_at: string | null });
    },
    async confirm(clinicId, at) {
      const before = await this.read(clinicId);
      if (!before || before.confirmedAt) return before;
      const { error } = await table().update({ confirmed_at: at.toISOString() }).eq("clinic_id", clinicId).is("confirmed_at", null);
      if (error && !missing(error)) throw new Error(`email issues: confirm: ${error.message}`);
      return before;
    },
  };
}

/**
 * What the app shows for this clinic and account address: a bounce or a spam
 * report not yet confirmed, reported for this very address; else null. A
 * delay is never shown. Never throws (no banner is better than a broken page).
 */
export async function loadEmailIssue(store: EmailIssueStore | null, clinicId: string, accountEmail: string | null | undefined): Promise<EmailIssue | null> {
  if (!store || !accountEmail) return null;
  try {
    const row = await store.read(clinicId);
    if (!row || row.kind === "delayed" || row.confirmedAt || row.addressHash !== addressHash(accountEmail)) return null;
    return { kind: row.kind, at: row.at };
  } catch {
    return null;
  }
}

/**
 * Every email address in a provider's text replaced by "<address>" (bounce
 * reasons often quote the recipient: "550 5.1.1 <dr@clinic.com>: ..."). The
 * bounded quantifiers keep it linear; anything with an "@" left after that is
 * withheld whole, so 0037's check (no address in `detail`) always holds.
 */
export function redactAddresses(s: string): string {
  const out = clipCodePoints(s.slice(0, 4000), 2000).replace(/[^\s<>@]{1,64}@[^\s<>@]{1,253}/g, "<address>");
  return out.includes("@") ? "(reason withheld: it contained an address)" : out;
}

/**
 * The first `max` characters by code point (what Postgres' length() counts), never by UTF-16
 * unit: a cut through an emoji would leave half a surrogate pair, which is not valid text.
 */
export function clipCodePoints(s: string, max: number): string {
  if (s.length <= max) return s;
  let out = "";
  let n = 0;
  for (const ch of s) {
    if (n++ >= max) break;
    out += ch;
  }
  return out;
}
