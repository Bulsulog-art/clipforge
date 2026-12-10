import { weekWeightFor } from "./entitlements.js";
import type { Queue } from "bullmq";
import type { SupabaseClient } from "@supabase/supabase-js";
import { logger } from "../logger.js";
import { batchWeekJobOpts, type WeekJobData } from "./job-options.js";
import type { DeliverResult, OpsStore, OwnerAlert } from "./ops-alert.js";
import { clinicTimeZone, mondayMorning } from "./timezone.js";
import { CAPACITY_ALERT_TTL_SEC, capacityAlert, capacityAlertKey, weekPace } from "./capacity.js";
import { ownerAlertOnce } from "./ops.js";
import { skippedClinicsOrNone } from "./skip-weeks.js";

/**
 * Weekly delivery. The worker starts the coming week for each clinic that
 * should get one, so the dentist does not have to remember to press a
 * button — the videos are simply there on Monday morning, and an email says so.
 *
 *   active               every week
 *   trial                never — "trial" means signed up but not paid yet.
 *                        There is no free week: such a clinic has seen a live
 *                        preview in the browser, and its first week is queued
 *                        by the payment webhook the moment it pays.
 *   paused / cancelled   nothing
 *
 * When: Saturday 18:00 UTC (DISPATCH_SCHEDULE), for the Monday that follows.
 * One render runs at a time on a shared 2-core box (docs/CAPACITY.md), so
 * "every Monday" cannot start on Monday: the batch gets the weekend. Each
 * clinic's job carries a priority from its own deadline — Monday 07:00 in its
 * time zone (timezone.ts) — so the queue runs in waves, earliest morning
 * first: Auckland and Tokyo on Saturday night, Istanbul and Berlin next,
 * London, then the Americas. A first week, a restyle or a recording someone
 * is waiting for still jumps the whole batch (job-options.ts).
 *
 * The job id is the same one the web app uses ("week:<clinic>:<monday>",
 * web/src/lib/dentvid/week-job.ts), and the Monday is carried in the job
 * data, so a week made on Saturday is stamped with the week it is for and a
 * clinic whose week was already queued (button or payment) gets nothing twice.
 */

/** The Monday (UTC) of the week a date falls in, "YYYY-MM-DD" — same as web/src/lib/dentvid/week.ts. */
export function weekOf(d = new Date()): string {
  const day = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day)).toISOString().slice(0, 10);
}

/** Saturday 18:00 UTC: the weekly batch starts (BullMQ job scheduler "dentvid-monday"). */
export const DISPATCH_SCHEDULE = { pattern: "0 18 * * 6", tz: "UTC" } as const;
/** Hours from Monday 00:00 UTC to the dispatch (Saturday 18:00 UTC). */
const DISPATCH_HOURS_INTO_WEEK = 5 * 24 + 18;
const HOUR = 3_600_000;

/**
 * The week something made now is for — same as web/src/lib/dentvid/week.ts.
 * From the Saturday 18:00 UTC dispatch onward that is the coming Monday's
 * week; before it, this Monday's. weekOf(now + 30 h).
 */
export function deliveryWeek(d = new Date()): string {
  return weekOf(new Date(d.getTime() + (7 * 24 - DISPATCH_HOURS_INTO_WEEK) * HOUR));
}

/** "YYYY-MM-DD" and a real date, or undefined. */
export function validWeek(w: unknown): string | undefined {
  return typeof w === "string" && /^\d{4}-\d{2}-\d{2}$/.test(w) && !Number.isNaN(Date.parse(`${w}T00:00:00Z`)) ? w : undefined;
}

/**
 * The ElevenLabs seed key of a week's narration (elevenlabs.ts elevenSeed):
 * the clinic and the video's own week, so a week video, its translations,
 * and a later restyle or change of it share one seed. No week, no seed.
 */
export function voiceSeedKey(clinicId: string, week: string | null | undefined): string | undefined {
  const w = validWeek(week ?? undefined);
  return w ? `${clinicId}|${w}` : undefined;
}

export type ClinicRow = {
  id: string;
  plan: string;
  profile?: { country?: string; timezone?: string } | null;
  /** The owner paused this clinic from the admin panel (0010_dentvid_admin.sql); absent before that migration. */
  admin_paused_at?: string | null;
  /** The App Review demo clinic (0024_dentvid_review_demo.sql): active by hand, never paid, so no automatic weeks. */
  review_demo?: boolean | null;
  /** starter / practice / group (0002); a Practice week takes longer (entitlements.ts weekWeightFor). */
  plan_tier?: string | null;
};

/** Only a paying clinic has videos made (no API spend before payment). */
export function isPaying(plan: string | null | undefined): boolean {
  return plan === "active";
}

/** Paying, and not paused by the owner from the admin panel. */
export function shouldRun(c: Pick<ClinicRow, "plan" | "admin_paused_at">): boolean {
  return isPaying(c.plan) && !c.admin_paused_at;
}

/**
 * Gets the Monday batch (and is watched for it): paying, not paused, and not the App Review demo
 * clinic, whose plan is set by hand without a payment, so no week is made for it on our cost.
 */
export function getsWeeks(c: Pick<ClinicRow, "plan" | "admin_paused_at" | "review_demo">): boolean {
  return shouldRun(c) && !c.review_demo;
}

export function clinicsToRun(clinics: ClinicRow[]): string[] {
  return clinics.filter(getsWeeks).map((c) => c.id);
}

export const weekJobId = (clinicId: string, week: string) => `week:${clinicId}:${week}`;

/** Written when the weekly dispatch ran; the dispatch watchdog (watchdog.ts) looks for it. */
export const dispatchKey = (week: string) => `dv:ops:dispatch:${week}`;

export type BatchEntry = {
  clinicId: string;
  tz: string;
  deadline: Date;
  hoursToDeadline: number;
  priority: number;
  /** Render-box time of this clinic's week in Starter weeks (entitlements.ts weekWeightFor); absent: 1. */
  weight?: number;
};

/**
 * The batch in the order it should run: earliest Monday-07:00-local first.
 * Ties (same zone) keep the order the clinics came in.
 */
export function planBatch(clinics: ClinicRow[], week: string, now: Date): BatchEntry[] {
  return clinics
    .filter(getsWeeks)
    .map((c, i) => {
      const tz = clinicTimeZone(c.profile?.country, c.profile?.timezone);
      const deadline = mondayMorning(week, tz);
      const hoursToDeadline = (deadline.getTime() - now.getTime()) / HOUR;
      return { i, entry: { clinicId: c.id, tz, deadline, hoursToDeadline, priority: batchWeekJobOpts(hoursToDeadline).priority, weight: weekWeightFor(c.plan_tier) } };
    })
    .sort((a, b) => a.entry.deadline.getTime() - b.entry.deadline.getTime() || a.i - b.i)
    .map((x) => x.entry);
}

export type Wave = { tz: string; deadline: string; clinics: number; hoursToDeadline: number };

/** The batch grouped by zone, for the log and the dispatch marker. */
export function waves(batch: BatchEntry[]): Wave[] {
  const out: Wave[] = [];
  for (const b of batch) {
    const last = out.at(-1);
    if (last && last.tz === b.tz) last.clinics++;
    else out.push({ tz: b.tz, deadline: b.deadline.toISOString(), clinics: 1, hoursToDeadline: Math.round(b.hoursToDeadline * 10) / 10 });
  }
  return out;
}

/**
 * Clinics whose deadline the batch is expected to miss if one week takes
 * `minutesPerWeek` on this box and they run in order from `now`
 * (docs/CAPACITY.md). At dispatch the minutes are the measured median of
 * real weeks once there are enough (capacity.ts weekPace), and any projected
 * miss is emailed to the owner, so "add a render server" comes before a
 * Monday is missed.
 */
export function projectedLate(batch: BatchEntry[], minutesPerWeek: number, now: Date, workers = 1): string[] {
  const late: string[] = [];
  // Weeks in Starter-week units: a Practice week counts PRACTICE_WEEK_WEIGHT (entitlements.ts).
  let units = 0;
  batch.forEach((b) => {
    units += b.weight ?? 1;
    const done = now.getTime() + Math.ceil(units / Math.max(1, workers)) * minutesPerWeek * 60_000;
    if (done > b.deadline.getTime()) late.push(b.clinicId);
  });
  return late;
}

/** Minutes one week takes end to end on the production box (render + AI provider wait), for projectedLate. DENTVID_WEEK_MINUTES overrides. */
export function weekMinutes(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.DENTVID_WEEK_MINUTES);
  return Number.isFinite(n) && n > 0 ? n : WEEK_MINUTES_DEFAULT;
}
/** Measured: docs/CAPACITY.md (5 renders on 2 cores + AI provider time). */
export const WEEK_MINUTES_DEFAULT = 12;

/** Rows per request: PostgREST caps a response (Liman: 1000 rows), so lists are read page by page. */
export const ACTIVE_PAGE = 1000;

/**
 * Every clinic with plan = 'active', page by page (ordered by id so pages do
 * not overlap). A single select would stop silently at the server's row cap,
 * and every clinic past it would get no week, no watchdog and no reconcile.
 * Throws on a database error.
 */
export async function activeClinicRows<T = ClinicRow>(db: Pick<SupabaseClient, "from">, columns = "*", page = ACTIVE_PAGE): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 200_000; from += page) {
    const { data, error } = await db.from("dentvid_clinics").select(columns).eq("plan", "active").order("id", { ascending: true }).range(from, from + page - 1);
    if (error) throw new Error(`active clinics: ${error.message}`);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < page) break;
  }
  return out;
}

/** Raise an owner alert at most once per claim key (ops.ts ownerAlertOnce); replaceable in tests. */
export type AlertOnce = (onceKey: string, ttlSec: number, a: OwnerAlert) => Promise<DeliverResult | "already">;

export async function dispatchWeeks(
  db: SupabaseClient,
  queue: Pick<Queue, "add">,
  now = new Date(),
  store: OpsStore | null = null,
  workers = 1,
  opts: { alertOnce?: AlertOnce; env?: Record<string, string | undefined> } = {},
): Promise<number> {
  // "*": admin_paused_at (0010) may not exist yet on a given database.
  const clinics = await activeClinicRows<ClinicRow>(db).catch((e: Error) => {
    throw new Error(`dispatch: ${e.message}`);
  });
  const week = deliveryWeek(now);
  // Clinics that asked for no videos this week (skip-weeks.ts, 0047) get no job. An unreadable list is
  // "nobody": the week job checks again before it spends, so the worst case is a job that makes nothing.
  const skipped = await skippedClinicsOrNone(db, week);
  const batch = planBatch(skipped.size ? clinics.filter((c) => !skipped.has(c.id)) : clinics, week, now);
  for (const b of batch) {
    const data: WeekJobData = { clinicId: b.clinicId, count: 5, week, batch: true };
    await queue.add("week", data, { jobId: weekJobId(b.clinicId, week), ...batchWeekJobOpts(b.hoursToDeadline) });
  }
  // Measured minutes per week once enough full weeks were recorded (capacity.ts), else the configured estimate.
  const pace = await weekPace(store, weekMinutes(opts.env));
  const late = projectedLate(batch, pace.minutes, now, workers);
  const w = waves(batch);
  if (store) await store.set(dispatchKey(week), JSON.stringify({ at: now.toISOString(), jobs: batch.length, waves: w.length, projectedLate: late.length }), 8 * 86_400).catch(() => {});
  logger.info({ week, clinics: batch.length, skippedWeek: skipped.size, waves: w, projectedLate: late.length, minutesPerWeek: pace.minutes, minutesSource: pace.source }, "dentvid: weekly dispatch");
  if (late.length) {
    logger.warn(
      { week, clinics: batch.length, projectedLate: late.length, minutesPerWeek: pace.minutes, minutesSource: pace.source, workers },
      "dentvid: the batch is projected to miss some Monday-morning deadlines — time for a render server (docs/CAPACITY.md)",
    );
  }
  // The owner hears it, once per delivery week (a re-run dispatch the same week sends nothing more).
  const lateSet = new Set(late);
  const lateZones = [...new Set(batch.filter((b) => lateSet.has(b.clinicId)).map((b) => b.tz))];
  const alert = capacityAlert({ week, clinics: batch.length, late: late.length, lateZones, pace, workers: Math.max(1, workers) });
  // Never fails the dispatch: every week is already queued.
  if (alert) await Promise.resolve().then(() => (opts.alertOnce ?? ownerAlertOnce)(capacityAlertKey(week), CAPACITY_ALERT_TTL_SEC, alert)).catch(() => "failed");
  return batch.length;
}
