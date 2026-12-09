import type { OpsStore } from "../ops-alert.js";

/**
 * What the inspector spent, written where the cost monitor reads it
 * (jobs/cost-monitor.ts): one entry per metered step in a per-day list of the
 * ops store. Never throws: metering must not hold a video.
 */

const DAY_S = 86_400;
export const INSPECT_SPEND_KEY = (day: string) => `dv:inspect:spend:${day}`;
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export type SpendEntry = { at: number; usd: number; clinic: string; topic: string; kind: "inspect" | "revoice" | "rewrite" };

export async function recordInspectSpend(store: OpsStore | null, e: Omit<SpendEntry, "at">, now = Date.now()): Promise<void> {
  if (!store || !(e.usd > 0)) return;
  const entry: SpendEntry = { at: now, ...e, usd: Math.round(e.usd * 10000) / 10000, topic: e.topic.slice(0, 80) };
  await store.push(INSPECT_SPEND_KEY(dayOf(now)), JSON.stringify(entry), 8 * DAY_S, 5000).catch(() => {});
}

/** The inspector's spend since `sinceMs` (today's and yesterday's lists). */
export async function inspectSpendSince(store: OpsStore | null, sinceMs: number, now = Date.now()): Promise<{ usd: number; inspections: number; revoices: number; rewrites: number }> {
  const out = { usd: 0, inspections: 0, revoices: 0, rewrites: 0 };
  if (!store) return out;
  for (const day of new Set([dayOf(sinceMs), dayOf(now)])) {
    const rows = await store.list(INSPECT_SPEND_KEY(day)).catch(() => [] as string[]);
    for (const raw of rows) {
      try {
        const e = JSON.parse(raw) as SpendEntry;
        if (!(e.at >= sinceMs) || !(e.usd > 0)) continue;
        out.usd += e.usd;
        if (e.kind === "inspect") out.inspections++;
        else if (e.kind === "revoice") out.revoices++;
        else out.rewrites++;
      } catch {
        // a broken entry is skipped
      }
    }
  }
  out.usd = Math.round(out.usd * 10000) / 10000;
  return out;
}
