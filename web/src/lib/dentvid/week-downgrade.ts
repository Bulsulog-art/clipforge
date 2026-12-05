import { z } from "zod";
import { deliveryNoticesText } from "@/content/dentvideo-delivery-notices";
import { fmt } from "@/content/dentvideo-app";
import { DV_SUPPORT_EMAIL } from "./app-ui";

/**
 * A week the worker made smaller than the plan promised (B2: e.g. a Practice week made at Starter
 * size because the spend guard refused the extras). The worker defines it in
 * worker/src/dentvid/downgrade.ts (copied here, not imported across packages) and sends it two ways:
 *   - as `downgraded` on the notify POST for a ready week (optional: older workers do not send it);
 *   - in Redis under dv:weekdowngrade:<clinicId>:<week> (same JSON, 14-day TTL; a later full week clears it).
 * The ready email and the library then say plainly "This week: {made} of {promised} videos".
 */
export type WeekDowngrade = {
  promised: number;
  made: number;
  /** The week's second-language versions were not made either (Practice). */
  secondLanguage: boolean;
  /** The worker's reason code; never shown to the clinic. */
  reason: string;
};

export const WeekDowngradeSchema = z
  .object({
    promised: z.number().int().min(1).max(14),
    made: z.number().int().min(0).max(14),
    secondLanguage: z.boolean(),
    reason: z.string().max(80),
  })
  .refine((d) => d.made < d.promised, { message: "made must be fewer than promised" });

/** A value from the worker (POST body or Redis), validated; anything malformed reads as no downgrade. */
export function parseWeekDowngrade(v: unknown): WeekDowngrade | null {
  let raw = v;
  if (typeof v === "string") {
    try {
      raw = JSON.parse(v);
    } catch {
      return null;
    }
  }
  const r = WeekDowngradeSchema.safeParse(raw);
  return r.success ? r.data : null;
}

export function weekDowngradeKey(clinicId: string, week: string): string {
  return `dv:weekdowngrade:${clinicId}:${week}`;
}

/** The library's read of the Redis note. Never throws: no store, no key or a bad value is null. */
export async function readWeekDowngrade(clinicId: string, week: string): Promise<WeekDowngrade | null> {
  try {
    const { webOpsStore } = await import("./ops-server");
    const v = await (await webOpsStore())?.get(weekDowngradeKey(clinicId, week));
    return v ? parseWeekDowngrade(v) : null;
  } catch {
    return null;
  }
}

/**
 * The library banner's sentence: "This week: 5 of 7 videos." + the missing second language + "we don't
 * replace them automatically, write to us". Rendered on the server so the delivery-notice copy (mostly
 * email text, every language) never ships to the browser.
 */
export function downgradeText(locale: string, d: Pick<WeekDowngrade, "made" | "promised" | "secondLanguage">): string {
  const n = deliveryNoticesText(locale).copy.downgrade;
  return [fmt(n.line, { made: d.made, promised: d.promised }), d.secondLanguage ? n.second : "", fmt(n.noReplaceApp, { email: DV_SUPPORT_EMAIL })].filter(Boolean).join(" ");
}
