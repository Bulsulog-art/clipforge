import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Email that could not reach a clinic (migration 0037, dentvid_email_issues).
 *
 * Resend tells us (POST /api/dentvideo/resend/webhook) when an email to a
 * clinic's account address bounced, was marked as spam, or is being delayed.
 * One row per clinic holds the latest problem; the app shows a banner while
 * the row exists and its address hash still matches the account's address.
 * The clinic clears it with "This address is right"; a changed address no
 * longer matches, so the banner goes by itself.
 *
 * Only a SHA-256 of the address is stored, never the address or the email.
 */

export type EmailIssueKind = "bounced" | "complained" | "delayed";

export type EmailIssue = { kind: EmailIssueKind; at: string };

/** Lower-cased, trimmed, SHA-256 hex: what 0037 stores instead of the address. */
export function addressHash(address: string): string {
  return createHash("sha256").update(address.trim().toLowerCase()).digest("hex");
}

/** A delay never hides a bounce or a spam report; a bounce or a report replaces anything. */
export function replaces(next: EmailIssueKind, current: EmailIssueKind | null): boolean {
  if (!current) return true;
  if (next === "delayed") return current === "delayed";
  return true;
}

export type FlagOutcome = "flagged" | "duplicate" | "kept" | "migration missing";

export interface EmailIssueStore {
  /** Record one event for a clinic. "duplicate": this event id was already applied; "kept": a worse problem is already shown. */
  flag(clinicId: string, e: { addressHash: string; kind: EmailIssueKind; detail: string | null; eventId: string; at: Date }): Promise<FlagOutcome>;
  /** The clinic's open problem, or null. */
  read(clinicId: string): Promise<{ kind: EmailIssueKind; addressHash: string; at: string } | null>;
  /** The clinic confirmed its address (or it changed): the banner goes. */
  clear(clinicId: string): Promise<void>;
}

type PgError = { code?: string; message?: string } | null;
const missing = (e: PgError) => !!e && (e.code === "42P01" || e.code === "PGRST205" || /relation .* does not exist|Could not find the table/i.test(e.message ?? ""));
const KINDS = new Set<EmailIssueKind>(["bounced", "complained", "delayed"]);

/** The Liman store (service role: the table has no policies). */
export function supabaseEmailIssueStore(admin: SupabaseClient): EmailIssueStore {
  const table = () => admin.from("dentvid_email_issues");
  return {
    async flag(clinicId, e) {
      const { data, error } = await table().select("kind, last_event_id, events").eq("clinic_id", clinicId).maybeSingle();
      if (missing(error)) return "migration missing";
      if (error) throw new Error(`email issues: read: ${error.message}`);
      const cur = data as { kind: EmailIssueKind; last_event_id: string; events: number } | null;
      if (cur?.last_event_id === e.eventId) return "duplicate";
      if (!replaces(e.kind, cur?.kind ?? null)) return "kept";
      const row = {
        clinic_id: clinicId,
        address_hash: e.addressHash,
        kind: e.kind,
        detail: e.detail ? e.detail.slice(0, 300) : null,
        last_event_id: e.eventId.slice(0, 200),
        events: (cur?.events ?? 0) + 1,
        last_at: e.at.toISOString(),
        ...(cur ? {} : { first_at: e.at.toISOString() }),
      };
      const { error: werr } = await table().upsert(row, { onConflict: "clinic_id" });
      if (missing(werr)) return "migration missing";
      if (werr) throw new Error(`email issues: write: ${werr.message}`);
      return "flagged";
    },
    async read(clinicId) {
      const { data, error } = await table().select("kind, address_hash, last_at").eq("clinic_id", clinicId).maybeSingle();
      if (error || !data) return null;
      const r = data as { kind: string; address_hash: string; last_at: string };
      return KINDS.has(r.kind as EmailIssueKind) ? { kind: r.kind as EmailIssueKind, addressHash: r.address_hash, at: r.last_at } : null;
    },
    async clear(clinicId) {
      const { error } = await table().delete().eq("clinic_id", clinicId);
      if (error && !missing(error)) throw new Error(`email issues: clear: ${error.message}`);
    },
  };
}

/**
 * What the app shows for this clinic and account address: the open problem
 * when it was reported for this very address, else null. Never throws (no
 * banner is better than a broken page).
 */
export async function loadEmailIssue(store: EmailIssueStore | null, clinicId: string, accountEmail: string | null | undefined): Promise<EmailIssue | null> {
  if (!store || !accountEmail) return null;
  try {
    const row = await store.read(clinicId);
    if (!row || row.addressHash !== addressHash(accountEmail)) return null;
    return { kind: row.kind, at: row.at };
  } catch {
    return null;
  }
}
