import { assistantCaps, type AssistantCaps } from "./assistant-config";

/**
 * The assistant's spend caps: messages and units per clinic per day and per month, and units for
 * everyone together per day (assistant-config.ts says what a unit is).
 *
 * FAIL-CLOSED, unlike the rate limits (lib/rate-limit-server.ts): this guards paid API credit, so
 * a counter that cannot be read or written means "no", never "go on". In production the counters
 * live in Redis (REDIS_URL, the queues' Redis); without it the assistant refuses. Outside
 * production a per-process map stands in, so local previews and tests work.
 *
 * A message is counted before the provider is asked (a refused or failed one still counts), and
 * its units are added when the answer is in. A cap can therefore be passed by at most the one
 * message that crosses it, which the per-message limits bound (rounds, max tokens).
 */

export interface BudgetStore {
  /** Atomically add `by` to `key` (creating it at 0), keep it for `ttlSec`, and return the new value. */
  add(key: string, by: number, ttlSec: number): Promise<number>;
  /** The current value of `key`, 0 when missing. */
  get(key: string): Promise<number>;
}

export class MemoryBudgetStore implements BudgetStore {
  private map = new Map<string, number>();
  async add(key: string, by: number): Promise<number> {
    const n = (this.map.get(key) ?? 0) + by;
    this.map.set(key, n);
    return n;
  }
  async get(key: string): Promise<number> {
    return this.map.get(key) ?? 0;
  }
}

export type BudgetRefusal = "day" | "month" | "global" | "unavailable";
export type BudgetCheck = { ok: true } | { ok: false; reason: BudgetRefusal };

const DAY_TTL = 2 * 86_400;
const MONTH_TTL = 35 * 86_400;

const dayOf = (now: Date) => now.toISOString().slice(0, 10);
const monthOf = (now: Date) => now.toISOString().slice(0, 7);

export function budgetKeys(clinicId: string, now: Date) {
  const d = dayOf(now);
  const m = monthOf(now);
  return {
    dayMessages: `dv:asst:msg:d:${clinicId}:${d}`,
    monthMessages: `dv:asst:msg:m:${clinicId}:${m}`,
    dayUnits: `dv:asst:u:d:${clinicId}:${d}`,
    monthUnits: `dv:asst:u:m:${clinicId}:${m}`,
    globalDayUnits: `dv:asst:u:g:${d}`,
  };
}

/**
 * May this clinic send one more message? Counts it when the answer is yes or when a message cap
 * says no. Never throws: a store that fails answers "unavailable".
 */
export async function reserveMessage(store: BudgetStore | null, clinicId: string, now = new Date(), caps: AssistantCaps = assistantCaps()): Promise<BudgetCheck> {
  if (!store) return { ok: false, reason: "unavailable" };
  const k = budgetKeys(clinicId, now);
  try {
    const [dayUnits, monthUnits, globalUnits] = await Promise.all([store.get(k.dayUnits), store.get(k.monthUnits), store.get(k.globalDayUnits)]);
    if (![dayUnits, monthUnits, globalUnits].every(Number.isFinite)) return { ok: false, reason: "unavailable" };
    if (globalUnits >= caps.globalDayUnits) return { ok: false, reason: "global" };
    if (monthUnits >= caps.monthUnits) return { ok: false, reason: "month" };
    if (dayUnits >= caps.dayUnits) return { ok: false, reason: "day" };
    const [dayMessages, monthMessages] = await Promise.all([store.add(k.dayMessages, 1, DAY_TTL), store.add(k.monthMessages, 1, MONTH_TTL)]);
    if (!Number.isFinite(dayMessages) || !Number.isFinite(monthMessages)) return { ok: false, reason: "unavailable" };
    if (monthMessages > caps.monthMessages) return { ok: false, reason: "month" };
    if (dayMessages > caps.dayMessages) return { ok: false, reason: "day" };
    return { ok: true };
  } catch (e) {
    console.error("[dentvideo assistant] budget unavailable, refusing", (e as Error)?.message ?? String(e));
    return { ok: false, reason: "unavailable" };
  }
}

/** Add what a message cost. Returns false when it could not be written (logged loudly: the cap is then blind to it). */
export async function chargeUnits(store: BudgetStore | null, clinicId: string, units: number, now = new Date()): Promise<boolean> {
  if (!store || units <= 0) return !!store;
  const k = budgetKeys(clinicId, now);
  try {
    await Promise.all([store.add(k.dayUnits, units, DAY_TTL), store.add(k.monthUnits, units, MONTH_TTL), store.add(k.globalDayUnits, units, DAY_TTL)]);
    return true;
  } catch (e) {
    console.error("[dentvideo assistant] spend not counted", JSON.stringify({ clinicId, units, error: (e as Error)?.message ?? String(e) }));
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
  };
}
