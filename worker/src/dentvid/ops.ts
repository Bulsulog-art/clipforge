import type IORedis from "ioredis";
import type { SupabaseClient } from "@supabase/supabase-js";
import { logger } from "../logger.js";
import { cleanError, countSpike, deliverAlert, resendSender, thresholds, weekStateKey, alerts, type ClinicRef, type DeliverResult, type MailSender, type OpsStore, type OwnerAlert, type WeekDelay } from "./ops-alert.js";

/**
 * The worker's side of owner alerts (ops-alert.ts holds the shared rules):
 * the Redis store, the configured transport, and the small helpers jobs use
 * — raise an alert, count a render failure, say in the library that a week
 * is delayed. index.ts calls configureOps with the worker's Redis; until
 * then (and in tests) alerts are only logged.
 */

export class RedisOpsStore implements OpsStore {
  constructor(private r: IORedis) {}
  private ready() {
    if (this.r.status !== "ready") throw new Error(`redis ${this.r.status}`);
  }
  async setNx(key: string, ttlSec: number) {
    this.ready();
    return (await this.r.set(key, "1", "EX", ttlSec, "NX")) === "OK";
  }
  async incr(key: string, ttlSec: number) {
    this.ready();
    const res = await this.r.multi().incr(key).expire(key, ttlSec).exec();
    return Number(res?.[0]?.[1] ?? 0);
  }
  async push(key: string, value: string, ttlSec: number, max: number) {
    this.ready();
    await this.r.multi().rpush(key, value).ltrim(key, -max, -1).expire(key, ttlSec).exec();
  }
  async list(key: string) {
    this.ready();
    return this.r.lrange(key, 0, -1);
  }
  async take(key: string) {
    this.ready();
    const res = await this.r.multi().lrange(key, 0, -1).del(key).exec();
    const err = res?.[0]?.[0];
    if (err) throw err;
    return (res?.[0]?.[1] as string[] | undefined) ?? [];
  }
  async get(key: string) {
    this.ready();
    return this.r.get(key);
  }
  async set(key: string, value: string, ttlSec: number) {
    this.ready();
    await this.r.set(key, value, "EX", ttlSec);
  }
  async del(key: string) {
    this.ready();
    await this.r.del(key);
  }
}

type OpsDeps = { store: OpsStore | null; send: MailSender; env: Record<string, string | undefined>; now: () => Date };

let deps: OpsDeps = { store: null, send: async () => false, env: process.env, now: () => new Date() };

export function configureOps(d: Partial<OpsDeps>): void {
  deps = { store: null, send: resendSender(process.env), env: process.env, now: () => new Date(), ...d };
}

export function opsStore(): OpsStore | null {
  return deps.store;
}

const log = (level: "info" | "warn" | "error", msg: string, extra?: Record<string, unknown>) => logger[level](extra ?? {}, `dentvid: ${msg}`);

export async function ownerAlert(a: OwnerAlert): Promise<DeliverResult> {
  const res = await deliverAlert({ store: deps.store, send: deps.send, env: deps.env, now: deps.now, log }, a);
  if ((res === "muted" || res === "failed") && missable(a)) await noteMissed(a);
  return res;
}

/* ------------------------------------------------------------ missed alerts (R7) */

/**
 * Alerts raised once for an incident that no later run raises again: when the hourly cap mutes
 * them or their email fails, deliverAlert gives the key back, but nothing comes back for it. They
 * are kept here and sent as one summary on the next hourly run (flushMissedAlerts, index.ts with
 * the delivery watchdog), so a noisy hour or a Resend outage never loses a short week.
 */
export const MISSED_ALERTS_KEY = "dv:ops:alerts:missed";
const ONE_TIME = /^(thin_week|week_failed|second_language_short|weekly_coverage|coverage_behind|dodo_lookup_failed|dodo_not_live|delay_notice_failed|parked_dropped|ready_email_failed|pause_notice_failed|billing_lookup_held|change_notice_failed):/;
const missable = (a: OwnerAlert) => a.key !== "muted" && !a.key.startsWith("missed_alerts:") && (a.severity === "urgent" || ONE_TIME.test(`${a.key}:`)) && (deps.send as { configured?: boolean }).configured !== false;

type MissedEntry = { at: string; key: string; title: string; clinic: string | null; what: string };

async function noteMissed(a: OwnerAlert): Promise<void> {
  const s = deps.store;
  if (!s) return;
  const entry: MissedEntry = { at: deps.now().toISOString(), key: a.key, title: a.titleEn, clinic: a.clinic?.name ?? a.clinic?.id ?? null, what: a.what[0] ?? "" };
  await s.push(MISSED_ALERTS_KEY, JSON.stringify(entry), 3 * 86_400, 100).catch((e: Error) => logger.warn({ key: a.key, err: e.message }, "dentvid: a missed alert could not be kept for the summary"));
}

/**
 * Send the alerts kept by noteMissed as one summary. An incident delivered meanwhile (its
 * per-day key is set again) is left out. Kept when the summary itself does not go out.
 * Resolves to how many alerts the summary named (0: nothing to send). Never throws.
 */
export async function flushMissedAlerts(): Promise<number> {
  const s = deps.store;
  if (!s) return 0;
  // Taken in one step (review #9): an alert noted while the summary is being sent lands in a fresh
  // list for the next hour instead of being deleted unsent. A summary that does not go out puts
  // what it took back.
  let raw: string[] = [];
  let taken = false;
  try {
    raw = s.take ? await s.take(MISSED_ALERTS_KEY) : await s.list(MISSED_ALERTS_KEY);
    taken = !!s.take;
    if (!raw.length) return 0;
    const seen = new Set<string>();
    const items: MissedEntry[] = [];
    for (const r of raw) {
      try {
        const e = JSON.parse(r) as MissedEntry;
        if (seen.has(e.key)) continue;
        seen.add(e.key);
        // Delivered since (a later raise of the same incident went out): not missed any more.
        if (await s.get(`dv:alert:${e.key}:${e.at.slice(0, 10)}`)) continue;
        items.push(e);
      } catch {
        // ignore a corrupt entry
      }
    }
    if (!items.length) {
      if (!taken) await s.del(MISSED_ALERTS_KEY);
      return 0;
    }
    const now = deps.now();
    const res = await deliverAlert({ store: s, send: deps.send, env: deps.env, now: deps.now, log }, alerts.missedAlerts({ hour: now.toISOString().slice(0, 16), items }));
    if (res === "sent" || res === "disabled") {
      if (!taken) await s.del(MISSED_ALERTS_KEY);
      return res === "sent" ? items.length : 0;
    }
    if (taken) await putBack(s, items);
    return 0;
  } catch (e) {
    logger.warn({ err: (e as Error).message }, "dentvid: missed alerts summary not sent");
    if (taken && raw.length) await putBack(s, raw.map((r) => { try { return JSON.parse(r) as MissedEntry; } catch { return null; } }).filter((x): x is MissedEntry => !!x));
    return 0;
  }
}

async function putBack(s: OpsStore, items: MissedEntry[]): Promise<void> {
  for (const e of items) await s.push(MISSED_ALERTS_KEY, JSON.stringify(e), 3 * 86_400, 100).catch(() => {});
}

/**
 * Raise an alert at most once per `onceKey` for `ttlSec` (deliverAlert itself
 * dedupes per key and day only). The claim is given back when the alert did
 * not go out (muted, failed), so a later raise still reaches the owner.
 */
export async function ownerAlertOnce(onceKey: string, ttlSec: number, a: OwnerAlert): Promise<DeliverResult | "already"> {
  const s = deps.store;
  if (s) {
    let first = true;
    try {
      first = await s.setNx(onceKey, ttlSec);
    } catch {
      first = true; // no store: fall back to the per-day dedupe
    }
    if (!first) return "already";
  }
  const res = await ownerAlert(a);
  if (s && (res === "failed" || res === "muted" || res === "no_recipient")) await s.del(onceKey).catch(() => {});
  return res;
}

/** One video failed to render; past the hourly threshold the owner hears about it once. */
export async function noteRenderFailure(err: unknown): Promise<void> {
  const t = thresholds(deps.env).renderFailPerHour;
  const { count, tripped } = await countSpike(deps.store, "render_fail", t, deps.now());
  if (tripped) await ownerAlert(alerts.errorSpike({ kind: "render", count, threshold: t, sample: cleanError(err) }));
}

/** What the clinic's library says about this week (read by the web app); null clears it. */
export async function setWeekDelay(clinicId: string, week: string, state: WeekDelay | null): Promise<void> {
  const s = deps.store;
  if (!s) return;
  try {
    if (state) await s.set(weekStateKey(clinicId, week), state, 8 * 86_400);
    else await s.del(weekStateKey(clinicId, week));
  } catch (e) {
    logger.warn({ clinicId, err: (e as Error).message }, "dentvid: week state not saved");
  }
}

/** Name, country, tier for an alert. Never throws: an id is enough. */
export async function clinicRef(db: SupabaseClient | null, clinicId: string): Promise<ClinicRef> {
  if (!db) return { id: clinicId };
  try {
    const { data } = await db.from("dentvid_clinics").select("id, profile, plan_tier").eq("id", clinicId).maybeSingle();
    const p = ((data as { profile?: { name?: string; country?: string } } | null)?.profile ?? {}) as { name?: string; country?: string };
    return { id: clinicId, name: p.name ?? null, country: p.country ?? null, tier: (data as { plan_tier?: string } | null)?.plan_tier ?? null };
  } catch {
    return { id: clinicId };
  }
}
