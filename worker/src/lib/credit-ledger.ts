import { supabase } from "../supabase.js";

/**
 * Credits a job still has to give back: what was charged under its references (the job id and its
 * own sub-references, e.g. ":length" or ":narration") minus what was already given back under them,
 * by an earlier run's failure refund (kind 'admin_grant') or by the stuck-job reaper (kind
 * 'refund'). Null when the ledger cannot be read; the caller then falls back to what its own run
 * took.
 *
 * Why (security round 2026-12-03): failure refunds were granted whatever the ledger said. That
 * minted a credit when the charge itself had failed (balance 0: consume_credits refuses, the
 * refund still gave one), and gave a second refund on a job the reaper had already refunded
 * ('refund' and 'admin_grant' are different kinds, and grant_credits is idempotent only per
 * reference AND kind).
 */
export async function owedFor(references: string[]): Promise<number | null> {
  try {
    const { data, error } = await supabase.from("credit_events").select("kind, amount").in("reference", references);
    if (error || !Array.isArray(data)) return null;
    // consume rows carry a negative amount, grants a positive one: what is owed is minus their sum.
    const net = data
      .filter((e) => e.kind === "consume" || e.kind === "refund" || e.kind === "admin_grant")
      .reduce((n, e) => n + Number(e.amount ?? 0), 0);
    return Math.max(0, -net);
  } catch {
    return null;
  }
}

type LedgerRow = { reference?: unknown; kind?: unknown; amount?: unknown };

/**
 * Where a failure refund can go, and how much under each reference: [reference, credits] pairs, in
 * the order of `references`. Null when the ledger cannot be read.
 *
 * The total is owedFor's (what the references hold together, so a reaper refund of everything under
 * the job id still counts against a ':length' charge). But it is granted per reference, because
 * grant_credits gives nothing when the reference already has a grant of that kind: a clips job whose
 * upfront credit was refunded by an earlier attempt (admin_grant under the job id) and that then paid
 * for a long source (':length') and failed again used to be granted 1 of the 2 under the job id,
 * which grant_credits dropped, so the user lost a credit (security round 2026-12-03, re-review).
 * Each reference first gets what it holds itself, then anything still owed goes to the first
 * reference that can still take an admin_grant.
 */
export function planRefund(rows: LedgerRow[], references: string[]): [string, number][] {
  const counted = rows.filter((e) => e.kind === "consume" || e.kind === "refund" || e.kind === "admin_grant");
  let remaining = Math.max(0, -counted.reduce((n, e) => n + Number(e.amount ?? 0), 0));
  const open = references.filter((r) => !rows.some((e) => e.reference === r && e.kind === "admin_grant"));
  const plan = new Map<string, number>();
  for (const r of open) {
    if (remaining <= 0) break;
    const own = Math.max(0, -counted.filter((e) => e.reference === r).reduce((n, e) => n + Number(e.amount ?? 0), 0));
    const give = Math.min(own, remaining);
    if (give > 0) {
      plan.set(r, give);
      remaining -= give;
    }
  }
  if (remaining > 0 && open.length > 0) plan.set(open[0], (plan.get(open[0]) ?? 0) + remaining);
  return references.filter((r) => plan.has(r)).map((r) => [r, plan.get(r)!]);
}

/**
 * planRefund over `userId`'s own ledger rows under `references`; null when the ledger cannot be read.
 *
 * Only the job owner's rows (security round 2026-12-03, re-review 2, C7b): consume_credits is
 * idempotent per reference for EVERY account, and until migration 0034 a user can insert a
 * video_jobs row with an id of their choosing and queue it with "Try again". A row reusing the id
 * of another account's paid translation ran free and, failing, was refunded that account's charge.
 */
export async function refundPlanFor(userId: string, references: string[]): Promise<[string, number][] | null> {
  try {
    const { data, error } = await supabase
      .from("credit_events")
      .select("reference, kind, amount")
      .eq("user_id", userId)
      .in("reference", references);
    if (error || !Array.isArray(data)) return null;
    return planRefund(data, references);
  } catch {
    return null;
  }
}
