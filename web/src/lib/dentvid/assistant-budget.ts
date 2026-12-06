import { assistantCaps, type AssistantCaps } from "./assistant-config";

/**
 * The assistant's spend caps: messages and units per clinic per day and per month, and units per
 * day for all paying clinics together and, separately, for all accounts without an active plan
 * (assistant-config.ts says what a unit is and how hard each cap is).
 *
 * FAIL-CLOSED, unlike the rate limits (lib/rate-limit-server.ts): this guards paid API credit, so
 * a counter that cannot be read or written means "no", never "go on". In production the counters
 * live in Redis (REDIS_URL, the queues' Redis); without it the assistant refuses. Outside
 * production a per-process map stands in, so local previews and tests work.
 *
 * One message goes through three steps:
 *  1. beginTurn: one message per clinic at a time (a lock that expires by itself). A second
 *     request while one is being answered is refused, so a clinic cannot fan out past its caps.
 *  2. reserveMessage: the message's reserve is ADDED to every unit counter that applies, each with
 *     one atomic increment, and the message is refused (and the reserve given back) if any counter
 *     is then over its cap. Requests from different clinics that arrive together therefore cannot
 *     pass a shared cap together. The message is counted the same way.
 *  3. settleUnits: when the answer is in, the counters are corrected from the reserve to what the
 *     message cost. A message that fails before the provider answers keeps its reserve as its
 *     charge (assistant route).
 */

export interface BudgetStore {
  /** Atomically add `by` (may be negative) to `key` (creating it at 0), keep it for `ttlSec`, and return the new value. */
  add(key: string, by: number, ttlSec: number): Promise<number>;
  /** The current value of `key`, 0 when missing. */
  get(key: string): Promise<number>;
  /** Take `key` if nobody holds it (it frees itself after `ttlSec`). True when taken. */
  lock(key: string, ttlSec: number): Promise<boolean>;
  unlock(key: string): Promise<void>;
}

export class MemoryBudgetStore implements BudgetStore {
  private map = new Map<string, number>();
  private locks = new Map<string, number>();
  async add(key: string, by: number, _ttlSec?: number): Promise<number> {
    const n = (this.map.get(key) ?? 0) + by;
    this.map.set(key, n);
    return n;
  }
  async get(key: string): Promise<number> {
    return this.map.get(key) ?? 0;
  }
  async lock(key: string, ttlSec: number): Promise<boolean> {
    const now = Date.now();
    if ((this.locks.get(key) ?? 0) > now) return false;
    this.locks.set(key, now + ttlSec * 1000);
    return true;
  }
  async unlock(key: string): Promise<void> {
    this.locks.delete(key);
  }
}

export type BudgetRefusal = "day" | "month" | "global" | "unavailable";
export type BudgetCheck = { ok: true; reserved: number } | { ok: false; reason: BudgetRefusal };
export type TurnCheck = "ok" | "busy" | "unavailable";

const DAY_TTL = 2 * 86_400;
const MONTH_TTL = 35 * 86_400;
/** Longer than the route may run (maxDuration 120 s): a crashed request frees the clinic by itself. */
export const TURN_TTL = 130;

const dayOf = (now: Date) => now.toISOString().slice(0, 10);
const monthOf = (now: Date) => now.toISOString().slice(0, 7);

export function budgetKeys(clinicId: string, now: Date) {
  const d = dayOf(now);
  const m = monthOf(now);
  return {
    busy: `dv:asst:busy:${clinicId}`,
    dayMessages: `dv:asst:msg:d:${clinicId}:${d}`,
    monthMessages: `dv:asst:msg:m:${clinicId}:${m}`,
    dayUnits: `dv:asst:u:d:${clinicId}:${d}`,
    monthUnits: `dv:asst:u:m:${clinicId}:${m}`,
    /** All paying clinics together. */
    globalDayUnits: `dv:asst:u:g:${d}`,
    /** All accounts without an active plan together: their own, smaller pool. */
    freeGlobalDayUnits: `dv:asst:u:gf:${d}`,
  };
}

/** The unit counters a message is charged to, with their caps. `free`: no active plan. */
function unitCounters(clinicId: string, now: Date, caps: AssistantCaps, free: boolean): { key: string; cap: number; ttl: number; reason: BudgetRefusal }[] {
  const k = budgetKeys(clinicId, now);
  return [
    free ? { key: k.freeGlobalDayUnits, cap: caps.freeGlobalDayUnits, ttl: DAY_TTL, reason: "global" } : { key: k.globalDayUnits, cap: caps.globalDayUnits, ttl: DAY_TTL, reason: "global" },
    { key: k.monthUnits, cap: caps.monthUnits, ttl: MONTH_TTL, reason: "month" },
    { key: k.dayUnits, cap: free ? Math.min(caps.freeDayUnits, caps.dayUnits) : caps.dayUnits, ttl: DAY_TTL, reason: "day" },
  ];
}

/** One message per clinic at a time. "busy": another is being answered. Never throws. */
export async function beginTurn(store: BudgetStore | null, clinicId: string): Promise<TurnCheck> {
  if (!store) return "unavailable";
  try {
    return (await store.lock(budgetKeys(clinicId, new Date()).busy, TURN_TTL)) ? "ok" : "busy";
  } catch (e) {
    console.error("[dentvideo assistant] budget unavailable, refusing", (e as Error)?.message ?? String(e));
    return "unavailable";
  }
}

/** The clinic's message is answered (or failed): the next one may start. Never throws (the lock expires by itself). */
export async function endTurn(store: BudgetStore | null, clinicId: string): Promise<void> {
  try {
    await store?.unlock(budgetKeys(clinicId, new Date()).busy);
  } catch {
    // it expires after TURN_TTL
  }
}

/**
 * May this clinic send one more message? On yes, the message is counted and its reserve is held in
 * every unit counter that applies. On no, nothing is held (a message refused by a message cap stays
 * counted). Never throws: a store that fails answers "unavailable".
 */
export async function reserveMessage(store: BudgetStore | null, clinicId: string, now = new Date(), caps: AssistantCaps = assistantCaps(), free = false): Promise<BudgetCheck> {
  if (!store) return { ok: false, reason: "unavailable" };
  const k = budgetKeys(clinicId, now);
  const counters = unitCounters(clinicId, now, caps, free);
  const reserve = caps.reserveUnits;
  try {
    // Atomic per counter: the new value includes every other request's reserve.
    const held = await Promise.all(counters.map((c) => store.add(c.key, reserve, c.ttl)));
    const giveBack = () => Promise.all(counters.map((c) => store.add(c.key, -reserve, c.ttl)));
    if (!held.every(Number.isFinite)) {
      await giveBack().catch(() => {});
      return { ok: false, reason: "unavailable" };
    }
    const over = counters.find((c, i) => held[i] > c.cap);
    if (over) {
      await giveBack();
      return { ok: false, reason: over.reason };
    }
    const [dayMessages, monthMessages] = await Promise.all([store.add(k.dayMessages, 1, DAY_TTL), store.add(k.monthMessages, 1, MONTH_TTL)]);
    const refused: BudgetRefusal | null =
      !Number.isFinite(dayMessages) || !Number.isFinite(monthMessages) ? "unavailable" : monthMessages > caps.monthMessages ? "month" : dayMessages > (free ? Math.min(caps.freeDayMessages, caps.dayMessages) : caps.dayMessages) ? "day" : null;
    if (refused) {
      await giveBack();
      return { ok: false, reason: refused };
    }
    return { ok: true, reserved: reserve };
  } catch (e) {
    // A reserve that could not be given back stays counted: the caps err on the side of "no".
    console.error("[dentvideo assistant] budget unavailable, refusing", (e as Error)?.message ?? String(e));
    return { ok: false, reason: "unavailable" };
  }
}

/**
 * Correct the counters from the reserve to what the message cost. Returns false when it could not
 * be written (logged loudly: the reserve then stays as the charge).
 */
export async function settleUnits(store: BudgetStore | null, clinicId: string, reserved: number, units: number, now = new Date(), caps: AssistantCaps = assistantCaps(), free = false): Promise<boolean> {
  if (!store) return false;
  const delta = Math.ceil(units) - reserved;
  if (delta === 0) return true;
  try {
    await Promise.all(unitCounters(clinicId, now, caps, free).map((c) => store.add(c.key, delta, c.ttl)));
    return true;
  } catch (e) {
    console.error("[dentvideo assistant] spend not counted", JSON.stringify({ clinicId, units, reserved, error: (e as Error)?.message ?? String(e) }));
    return false;
  }
}

let _memory: MemoryBudgetStore | null = null;

/**
 * The store for this process: Redis when REDIS_URL is set, else (outside production only) a
 * per-process map. null means "no counter": the assistant refuses.
 */
export async function budgetStore(): Promise<BudgetStore | null> {
  const { limiterRedis } = await import("@/lib/rate-limit-server");
  const r = limiterRedis();
  if (!r) return process.env.NODE_ENV === "production" ? null : (_memory ??= new MemoryBudgetStore());
  return {
    add: async (key, by, ttlSec) => {
      const res = await r.multi().incrby(key, Math.ceil(by)).expire(key, ttlSec).exec();
      const n = res?.[0]?.[1];
      if (typeof n !== "number") throw new Error("assistant budget: bad INCRBY reply");
      return n;
    },
    get: async (key) => {
      const v = await r.get(key);
      const n = Number(v ?? 0);
      if (!Number.isFinite(n)) throw new Error("assistant budget: bad counter");
      return n;
    },
    lock: async (key, ttlSec) => (await r.set(key, "1", "EX", ttlSec, "NX")) === "OK",
    unlock: async (key) => void (await r.del(key)),
  };
}
