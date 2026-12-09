import type { SupabaseClient } from "@supabase/supabase-js";
import { canMakeVideos } from "./billing";
import { isMissing, type OwnClinic } from "./clinic-requests";
import { deliveryWeek, weekOf } from "./week";

/**
 * A replacement for a declined video (migration 0043, table dentvid_replacements).
 *
 * When a dentist declines one of this week's videos, the worker makes ONE new
 * video on a different topic, so the week still has its videos to post
 * (worker/src/dentvid/replacement.ts: the week's own writer, reviewers,
 * narration and render, inside the spend guard).
 *
 * This is where the request is decided, before anything is queued:
 *   - only a video we made for the week on show now (this week, or the coming
 *     one once its batch has started); not a recording, not a translation;
 *   - only for a clinic with an active plan that the owner has not paused
 *     (not cancelled, not past due), and not for a week the clinic skipped;
 *   - never for a video that is itself a replacement (no loop);
 *   - one per declined video (the table's primary key), REPLACEMENTS_PER_WEEK a
 *     clinic-week (the table's unique slots) — the database holds both, so two
 *     requests at once cannot get past them.
 *
 * The job waits a few minutes (job-options.ts REPLACEMENT_DELAY_MS): "Undo"
 * removes a request that has not started, so a slip of the finger costs
 * nothing and uses no slot.
 */

export const REPLACEMENTS_PER_WEEK = 2;

export type ReplacementStatus = "queued" | "working" | "done" | "refused" | "failed";
/** What the declined video's card shows. */
export type ReplacementView = { state: "making" | "done" | "notMade" };

export function replacementView(status: string | null | undefined): ReplacementView | undefined {
  if (status === "queued" || status === "working") return { state: "making" };
  if (status === "done") return { state: "done" };
  // "undone", "no plan" and the like are not worth a line; a failure or a turned-down script is.
  if (status === "failed" || status === "refused:checks") return { state: "notMade" };
  return undefined;
}

export type ReplaceableItem = { id: string; clinic_id: string; kind: string; week_of: string | null; replacementOf: boolean };

export interface ReplacementStore {
  clinic(ownerId: string): Promise<OwnClinic | null>;
  /** The owner's own video; null for anyone else's id. */
  item(ownerId: string, itemId: string): Promise<ReplaceableItem | null>;
  /** Is this video recorded as some request's replacement? */
  isReplacement(itemId: string): Promise<boolean>;
  weekSkipped(clinicId: string, week: string): Promise<boolean>;
  /** "exists": this video already has a request. "taken": the slot is used. "missing": 0043 is not applied. */
  insert(row: { source_item_id: string; clinic_id: string; owner_id: string; week_of: string; slot: number }): Promise<"ok" | "exists" | "taken" | "missing">;
  /** Remove the video's request if it has not started; true when one was removed. */
  removeQueued(sourceItemId: string, ownerId: string): Promise<boolean>;
}

export type ReplacementQueue = { add(name: string, data: { sourceItemId: string }, opts: Record<string, unknown>): Promise<unknown> };

export type ReplacementOutcome =
  | { queued: true; slot: number }
  | { queued: false; why: "not_found" | "not_this" | "old_week" | "is_replacement" | "no_plan" | "skipped" | "exists" | "limit" | "unavailable" | "not_queued" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** After a decline: ask for the one replacement, if this video and this clinic may have one. */
export async function requestReplacement(store: ReplacementStore, queue: ReplacementQueue, ownerId: string, itemId: string, opts: { now?: Date; jobOpts?: Record<string, unknown> } = {}): Promise<ReplacementOutcome> {
  const now = opts.now ?? new Date();
  if (!UUID.test(itemId)) return { queued: false, why: "not_found" };
  const clinic = await store.clinic(ownerId);
  // Owner-scoped: another clinic's video is simply not found.
  const item = clinic ? await store.item(ownerId, itemId) : null;
  if (!clinic || !item || item.clinic_id !== clinic.id) return { queued: false, why: "not_found" };
  if (item.kind !== "generated") return { queued: false, why: "not_this" };
  if (!item.week_of || (item.week_of !== weekOf(now) && item.week_of !== deliveryWeek(now))) return { queued: false, why: "old_week" };
  if (item.replacementOf || (await store.isReplacement(item.id))) return { queued: false, why: "is_replacement" };
  if (!canMakeVideos(clinic.plan as never) || clinic.adminPaused) return { queued: false, why: "no_plan" };
  if (await store.weekSkipped(clinic.id, item.week_of)) return { queued: false, why: "skipped" };
  let slot = 0;
  for (let s = 1; s <= REPLACEMENTS_PER_WEEK && !slot; s++) {
    const r = await store.insert({ source_item_id: item.id, clinic_id: clinic.id, owner_id: ownerId, week_of: item.week_of, slot: s });
    if (r === "missing") return { queued: false, why: "unavailable" };
    if (r === "exists") return { queued: false, why: "exists" };
    if (r === "ok") slot = s;
  }
  if (!slot) return { queued: false, why: "limit" };
  try {
    // The time in the id: a decline, an undo and a second decline are two jobs; the first finds no request and stops.
    await queue.add("replacement", { sourceItemId: item.id }, { jobId: `replacement:${item.id}:${now.getTime()}`, ...(opts.jobOpts ?? {}) });
  } catch (e) {
    console.error("dentvideo replacement not queued", (e as Error).message);
    // Nothing will run for it: the request goes, so the slot is free again.
    await store.removeQueued(item.id, ownerId).catch(() => false);
    return { queued: false, why: "not_queued" };
  }
  return { queued: true, slot };
}

/** After an undo (or an approval after all): a request that has not started is removed. */
export async function withdrawReplacement(store: Pick<ReplacementStore, "removeQueued">, ownerId: string, itemId: string): Promise<boolean> {
  if (!UUID.test(itemId)) return false;
  return store.removeQueued(itemId, ownerId);
}

/* -------------------------------------------------------------- Liman (Supabase) */

const TABLE = "dentvid_replacements";
const UNIQUE = (e: { code?: string; message?: string }) => e.code === "23505" || /duplicate key|unique constraint/i.test(e.message ?? "");

/** Reads as the owner (`db`, RLS); writes with the service role (`admin`). */
export function supabaseReplacementStore(db: SupabaseClient, admin: SupabaseClient): ReplacementStore {
  return {
    async clinic(ownerId) {
      const { data } = await db.from("dentvid_clinics").select("*").eq("owner_id", ownerId).maybeSingle();
      if (!data) return null;
      const p = (data.profile ?? {}) as { country?: string; language?: string };
      return { id: data.id as string, plan: (data.plan as string) ?? "trial", country: p.country, language: p.language, adminPaused: !!(data as { admin_paused_at?: string | null }).admin_paused_at };
    },
    async item(ownerId, itemId) {
      const { data } = await db.from("dentvid_items").select("id, clinic_id, kind, week_of, topic").eq("id", itemId).eq("owner_id", ownerId).maybeSingle();
      if (!data) return null;
      const r = data as { id: string; clinic_id: string; kind: string; week_of?: string | null; topic?: { replacementOf?: unknown } | null };
      return { id: r.id, clinic_id: r.clinic_id, kind: r.kind, week_of: r.week_of ?? null, replacementOf: !!r.topic?.replacementOf };
    },
    async isReplacement(itemId) {
      const { data, error } = await db.from(TABLE).select("source_item_id").eq("replacement_item_id", itemId).limit(1);
      // Unreadable is not "no": better no replacement than a loop.
      if (error) return !isMissing(error);
      return !!data?.length;
    },
    async weekSkipped(clinicId, week) {
      const { data, error } = await db.from("dentvid_skip_weeks").select("week_of").eq("clinic_id", clinicId).eq("week_of", week).limit(1);
      return !error && !!data?.length;
    },
    async insert(row) {
      const { error } = await admin.from(TABLE).insert(row);
      if (!error) return "ok";
      if (isMissing(error)) return "missing";
      if (UNIQUE(error)) return /pkey|source_item_id/i.test(error.message ?? "") ? "exists" : "taken";
      throw new Error(`replacement: ${error.message}`);
    },
    async removeQueued(sourceItemId, ownerId) {
      const { data, error } = await admin.from(TABLE).delete().eq("source_item_id", sourceItemId).eq("owner_id", ownerId).eq("status", "queued").select("source_item_id");
      if (error) return false;
      return !!data?.length;
    },
  };
}

/** The replacement state per declined video, and which videos are replacements. A database without 0043 has none. */
export async function loadReplacements(db: SupabaseClient, ownerId: string, sinceWeek: string): Promise<{ bySource: Map<string, ReplacementView>; made: Set<string> }> {
  const bySource = new Map<string, ReplacementView>();
  const made = new Set<string>();
  try {
    const { data, error } = await db.from(TABLE).select("source_item_id, status, reason, replacement_item_id").eq("owner_id", ownerId).gte("week_of", sinceWeek).limit(200);
    if (error) return { bySource, made };
    for (const r of (data ?? []) as { source_item_id: string; status: string; reason?: string | null; replacement_item_id?: string | null }[]) {
      const view = replacementView(r.status === "refused" ? `refused:${r.reason ?? ""}` : r.status);
      if (view) bySource.set(r.source_item_id, view);
      if (r.replacement_item_id) made.add(r.replacement_item_id);
    }
  } catch {
    // The library never breaks over replacements.
  }
  return { bySource, made };
}
