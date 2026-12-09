import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient } from "./clinic-requests";
import { REPLACEMENT_JOB_OPTS } from "./job-options";
import { noteEnqueueFailure } from "./ops-server";
import { requestReplacement, supabaseReplacementStore, withdrawReplacement, type ReplacementOutcome } from "./replacement";

/**
 * What a decision on a video means for its replacement (lib/dentvid/replacement.ts),
 * called by the one handler both the web and the iPhone app use (handlers/item-patch.ts):
 *   declined          → ask for the one replacement, if it may have one
 *   undone / approved → a request that has not started is removed
 * Never throws: the decision itself is already stored.
 */
export async function afterDecision(db: SupabaseClient, ownerId: string, itemId: string, approval: "approved" | "rejected" | "pending"): Promise<ReplacementOutcome | { queued: false; why: "withdrawn" | "kept" | "error" }> {
  try {
    const admin = await adminClient();
    if (!admin) return { queued: false, why: "unavailable" };
    const store = supabaseReplacementStore(db, admin);
    if (approval !== "rejected") return { queued: false, why: (await withdrawReplacement(store, ownerId, itemId)) ? "withdrawn" : "kept" };
    // Imported here so this module (and the handler's tests) do not touch Redis on load.
    const { dentvidQueue } = await import("@/lib/queue");
    const out = await requestReplacement(store, dentvidQueue, ownerId, itemId, { jobOpts: REPLACEMENT_JOB_OPTS });
    if (!out.queued && out.why === "not_queued") await noteEnqueueFailure("replacement", "replacement", new Error("queue unavailable"), null).catch(() => {});
    return out;
  } catch (e) {
    console.error("dentvideo replacement request failed", (e as Error)?.message ?? String(e));
    return { queued: false, why: "error" };
  }
}
