/**
 * The plan line under "Studio": the plan, and how many credits are left. The
 * balance was nowhere on the web, so someone at 0 found out only when an
 * upload was refused (CF-MW-3).
 */
export function planLine(tier: string | null | undefined, credits: number | null | undefined): string {
  const t = tier || "free";
  const plan = t === "free" ? "Free plan" : `${t.charAt(0).toUpperCase() + t.slice(1)} plan`;
  if (typeof credits !== "number" || !Number.isFinite(credits)) return plan;
  return `${plan} · ${credits} credit${credits === 1 ? "" : "s"} left`;
}
