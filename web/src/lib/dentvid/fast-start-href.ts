// The one-screen start's address, apart from its code (the landing links to it).
import type { DvTier } from "./billing";

export const FAST_TIERS = ["starter", "practice"] as const satisfies readonly DvTier[];
export type FastTier = (typeof FAST_TIERS)[number];

// ?plan= from a pricing card; anything else is Starter.
export function fastPlan(v: string | null | undefined): FastTier {
  return v === "practice" ? "practice" : "starter";
}

export function fastStartHref(locale: string, plan?: FastTier): string {
  const q = new URLSearchParams({ flow: "fast", lang: locale });
  if (plan) q.set("plan", plan);
  return `/dentvideo/start?${q.toString()}`;
}
