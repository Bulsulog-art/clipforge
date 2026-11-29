/**
 * The job error shown when the credit reservation fails. Free users upgrade;
 * members top up or wait for the refill. It used to promise "10 credits/week"
 * (Plus gives 30) and told paying members they had used their *free* clip.
 */
export function outOfCreditsMessage(tier: string | null | undefined): string {
  return !tier || tier === "free"
    ? "You've used your free clip set. Upgrade to Plus to keep clipping."
    : "You're out of credits. Add a credit pack from Billing, or wait for your plan's next refill.";
}
