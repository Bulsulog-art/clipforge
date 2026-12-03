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
