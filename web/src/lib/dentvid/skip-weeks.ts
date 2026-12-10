import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fillText, weekOptionsText, type WeekOptionsText } from "@/content/dentvideo-week-options";
import { isMissing, type DvActor, type OwnClinic } from "./clinic-requests";
import { deliveryWeek } from "./week";

/**
 * "Skip a week" (migration 0047, table dentvid_skip_weeks): the clinic picks
 * upcoming weeks it wants no videos for (closed, on holiday).
 *
 * What it means, and all it means: the weekly batch queues no job for a
 * skipped week and the week job makes nothing for it, so nothing is spent
 * (worker/src/dentvid/skip-weeks.ts). It is NOT a billing pause: the
 * subscription keeps running and is charged as usual by Dodo, and a skipped
 * week is not credited, refunded or made later. The card says exactly that
 * (content/dentvideo-week-options.ts `skip.billing`).
 *
 * Limits:
 *   - only weeks after the one being delivered now (deliveryWeek): the coming
 *     week is locked once its batch starts, Saturday 18:00 UTC;
 *   - at most SKIP_AHEAD_WEEKS weeks ahead;
 *   - at most SKIP_MAX skipped weeks at a time.
 * A skip of the week being delivered now can still be taken back (the clinic
 * then starts the week with the "make this week" button).
 *
 * Owner-scoped like every request: the clinic comes from the session's user,
 * never from the body; reads go through the user's client (RLS), writes through
 * the service role (0047 has no write policy).
 */

export const SKIP_AHEAD_WEEKS = 6;
export const SKIP_MAX = 4;

const WEEK = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

const addWeeks = (monday: string, n: number) => new Date(Date.parse(`${monday}T00:00:00Z`) + n * 7 * DAY_MS).toISOString().slice(0, 10);

/** The Mondays a clinic may skip right now: the SKIP_AHEAD_WEEKS weeks after the one being delivered. */
export function skippableWeeks(now = new Date()): string[] {
  const current = deliveryWeek(now);
  return Array.from({ length: SKIP_AHEAD_WEEKS }, (_, i) => addWeeks(current, i + 1));
}

export type SkipWeekView = { week: string; skipped: boolean; /** The week being delivered now: its skip can only be taken back. */ current?: boolean };

/** What the card lists: the weeks that can be skipped, and the current week when it was skipped. */
export function skipWeekRows(skipped: readonly string[], now = new Date()): SkipWeekView[] {
  const current = deliveryWeek(now);
  const set = new Set(skipped);
  return [...(set.has(current) ? [{ week: current, skipped: true, current: true }] : []), ...skippableWeeks(now).map((week) => ({ week, skipped: set.has(week) }))];
}

export interface SkipStore {
  clinic(ownerId: string): Promise<OwnClinic | null>;
  /** The owner's skipped weeks from `fromWeek` on; "missing" when 0047 is not applied. */
  skipped(ownerId: string, fromWeek: string): Promise<string[] | "missing">;
  add(row: { clinic_id: string; owner_id: string; week_of: string }): Promise<"ok" | "missing">;
  remove(clinicId: string, week: string): Promise<"ok" | "missing">;
}

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });
const limits = { max: SKIP_MAX, ahead: SKIP_AHEAD_WEEKS };

/** GET: the weeks and which of them are skipped. */
export async function getSkipWeeks(actor: DvActor, store: SkipStore, opts: { now?: Date } = {}): Promise<NextResponse> {
  const now = opts.now ?? new Date();
  const skipped = await store.skipped(actor.user.id, deliveryWeek(now));
  if (skipped === "missing") return json({ weeks: [], available: false, limits });
  return json({ weeks: skipWeekRows(skipped, now), available: true, limits });
}

/** PUT { week, skip }: skip one upcoming week, or take a skip back. */
export async function setSkipWeek(actor: DvActor, store: SkipStore, body: unknown, opts: { now?: Date; locale?: string } = {}): Promise<NextResponse> {
  const now = opts.now ?? new Date();
  const clinic = await store.clinic(actor.user.id);
  const t = weekOptionsText(opts.locale ?? clinic?.language).skip;
  if (!clinic) return json({ error: t.unavailable, code: "not_found" }, 404);
  const asked = (body ?? {}) as { week?: unknown; skip?: unknown };
  if (typeof asked.week !== "string" || !WEEK.test(asked.week) || typeof asked.skip !== "boolean") return json({ error: t.failed, code: "invalid" }, 400);
  const current = deliveryWeek(now);
  const allowed = skippableWeeks(now);
  // Taking a skip back also works for the week being delivered now; skipping it does not (its batch has started).
  const canChange = allowed.includes(asked.week) || (!asked.skip && asked.week === current);
  if (!canChange) return json({ error: t.locked, code: "locked" }, 409);
  const have = await store.skipped(actor.user.id, current);
  if (have === "missing") return json({ error: t.unavailable, code: "unavailable" }, 503);
  const set = new Set(have);
  if (asked.skip && !set.has(asked.week)) {
    if (set.size >= SKIP_MAX) return json({ error: fillText(t.tooMany, limits), code: "too_many" }, 409);
    // The clinic and the owner come from the session, never from the body.
    if ((await store.add({ clinic_id: clinic.id, owner_id: actor.user.id, week_of: asked.week })) === "missing") return json({ error: t.unavailable, code: "unavailable" }, 503);
    set.add(asked.week);
  } else if (!asked.skip && set.has(asked.week)) {
    if ((await store.remove(clinic.id, asked.week)) === "missing") return json({ error: t.unavailable, code: "unavailable" }, 503);
    set.delete(asked.week);
  }
  return json({ ok: true, weeks: skipWeekRows([...set], now), message: t.saved });
}

/* -------------------------------------------------------------- Liman (Supabase) */

const TABLE = "dentvid_skip_weeks";

/** Reads as the owner (`db`, RLS); writes with the service role (`admin`). */
export function supabaseSkipStore(db: SupabaseClient, admin: () => SupabaseClient | null): SkipStore {
  const w = () => {
    const a = admin();
    if (!a) throw new Error("DentVideo backend is not configured");
    return a;
  };
  return {
    async clinic(ownerId) {
      const { data } = await db.from("dentvid_clinics").select("*").eq("owner_id", ownerId).maybeSingle();
      if (!data) return null;
      const p = (data.profile ?? {}) as { country?: string; language?: string };
      return { id: data.id as string, plan: (data.plan as string) ?? "trial", country: p.country, language: p.language, adminPaused: !!(data as { admin_paused_at?: string | null }).admin_paused_at };
    },
    async skipped(ownerId, fromWeek) {
      const { data, error } = await db.from(TABLE).select("week_of").eq("owner_id", ownerId).gte("week_of", fromWeek).order("week_of", { ascending: true }).limit(60);
      if (error) {
        if (isMissing(error)) return "missing";
        // Never "nothing skipped": the limit would be counted from an empty list.
        throw new Error(`skip weeks: ${error.message}`);
      }
      return ((data ?? []) as { week_of: string }[]).map((r) => r.week_of);
    },
    async add(row) {
      const { error } = await w().from(TABLE).upsert(row, { onConflict: "clinic_id,week_of", ignoreDuplicates: true });
      if (error) {
        if (isMissing(error)) return "missing";
        throw new Error(`skip weeks: ${error.message}`);
      }
      return "ok";
    },
    async remove(clinicId, week) {
      const { error } = await w().from(TABLE).delete().eq("clinic_id", clinicId).eq("week_of", week);
      if (error) {
        if (isMissing(error)) return "missing";
        throw new Error(`skip weeks: ${error.message}`);
      }
      return "ok";
    },
  };
}

/** Did the clinic skip this week? False when 0047 is not applied or the read fails (the worker checks again before it spends). */
export async function weekIsSkipped(db: SupabaseClient, clinicId: string, week: string): Promise<boolean> {
  try {
    const { data, error } = await db.from(TABLE).select("week_of").eq("clinic_id", clinicId).eq("week_of", week).limit(1);
    return !error && !!data?.length;
  } catch {
    return false;
  }
}

/* ----------------------------------------------------------------- for the pages */

/** Everything the "Skip a week" card shows, in one language (it is a client component: this arrives as props). */
export type SkipWeeksView = { text: WeekOptionsText["skip"]; weeks: SkipWeekView[]; limits: typeof limits; locale: string };

/** The card's data for a page; null when 0047 is not applied (the card is then not shown). */
export async function loadSkipWeeksView(db: SupabaseClient, ownerId: string, locale: string, now = new Date()): Promise<SkipWeeksView | null> {
  try {
    const skipped = await supabaseSkipStore(db, () => null).skipped(ownerId, deliveryWeek(now));
    if (skipped === "missing") return null;
    return { text: weekOptionsText(locale).skip, weeks: skipWeekRows(skipped, now), limits, locale };
  } catch {
    return null;
  }
}
