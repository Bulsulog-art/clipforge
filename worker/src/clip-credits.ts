import { supabase } from "./supabase.js";

/**
 * The clips job's credit ledger, read back so a job is charged once per run
 * and refunded at most once per charge.
 *
 * Why this exists (CF-COST-1, 2026-12-03): consume_credits is idempotent per
 * reference and grant_credits per (reference, kind). The pipeline used to
 * charge and refund under the bare jobId on EVERY attempt, so
 *   - attempt 1 failed and refunded, attempt 2 hit the idempotent consume (no
 *     charge) and succeeded: a delivered job for 0 credits;
 *   - "Try again" on a failed job reused the jobId, so the re-run was free too.
 *
 * Now each run charges under its own reference: the jobId for the first run,
 * `${jobId}:run2`, `${jobId}:run3` ... for a re-run after a refund. A BullMQ
 * retry of the same run finds its charge still open (nothing refunded it) and
 * keeps it; a re-run after the final refund pays again. The long-source extra
 * is charged under `${reference}:length`.
 */

export type LedgerRow = { reference: string | null; kind: string; amount: number };

const REFUND_KINDS = new Set(["admin_grant", "refund"]);

/** Ledger rows of this job (its own references only), newest last. Throws if unreadable. */
export async function readJobLedger(userId: string, jobId: string): Promise<LedgerRow[]> {
  const { data, error } = await supabase
    .from("credit_events")
    .select("reference, kind, amount")
    .eq("user_id", userId)
    .like("reference", `${jobId}%`)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`credit ledger unreadable: ${error.message}`);
  return ((data ?? []) as LedgerRow[]).filter((r) => belongsToJob(r.reference, jobId));
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** jobId, jobId:runN, and either with :length. Nothing else (another job's id cannot start with this one). */
function belongsToJob(reference: string | null, jobId: string): boolean {
  if (!reference) return false;
  return new RegExp(`^${escapeRe(jobId)}(:run\\d+)?(:length)?$`).test(reference);
}

function runReference(reference: string, jobId: string): boolean {
  return new RegExp(`^${escapeRe(jobId)}(:run\\d+)?$`).test(reference);
}

function refunded(rows: LedgerRow[], reference: string): boolean {
  return rows.some((r) => r.reference === reference && REFUND_KINDS.has(r.kind));
}

/**
 * Which reference this run charges under, and whether that charge is already
 * held (an earlier attempt of the same run took it and nothing gave it back).
 */
export function planCharge(rows: LedgerRow[], jobId: string): { reference: string; held: boolean } {
  const charges = rows.filter((r) => r.kind === "consume" && r.reference && runReference(r.reference, jobId));
  const open = charges.find((r) => !refunded(rows, r.reference!));
  if (open) return { reference: open.reference!, held: true };
  if (charges.length === 0) return { reference: jobId, held: false };
  const used = new Set(charges.map((r) => r.reference));
  let n = charges.length + 1;
  while (used.has(`${jobId}:run${n}`)) n++;
  return { reference: `${jobId}:run${n}`, held: false };
}

/** Charges of this job that nothing has refunded yet: [reference, credits]. */
export function openCharges(rows: LedgerRow[]): Array<[string, number]> {
  const byRef = new Map<string, number>();
  for (const r of rows) {
    if (r.kind !== "consume" || !r.reference) continue;
    byRef.set(r.reference, (byRef.get(r.reference) ?? 0) - Number(r.amount));
  }
  return [...byRef.entries()].filter(([ref, credits]) => credits > 0 && !refunded(rows, ref));
}

/**
 * Refund every charge of this job that is still open. Used when a job ends
 * without the pipeline's own catch running (a stalled job, a killed worker).
 * grant_credits is idempotent per (reference, kind), and a refunded charge is
 * no longer open, so this can never pay twice. Returns the credits granted.
 */
export async function refundOpenCharges(userId: string, jobId: string, reason: string): Promise<number> {
  const rows = await readJobLedger(userId, jobId);
  let total = 0;
  for (const [reference, credits] of openCharges(rows)) {
    const { error } = await supabase.rpc("grant_credits", {
      p_user_id: userId,
      p_amount: credits,
      p_kind: "admin_grant",
      p_reason: reason,
      p_reference: reference,
    });
    if (!error) total += credits;
  }
  return total;
}
