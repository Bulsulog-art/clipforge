/**
 * The plan a clinic chose before its email address was confirmed.
 *
 * In the onboarding wizard, "Choose Practice" with an unconfirmed address is
 * refused by the checkout route (403 email_unverified) and the page asks for
 * the 6-digit code. Before this, the choice was dropped: once the code was
 * confirmed the clinic had to find the plans again and press the button a
 * second time, at the moment it had already decided to pay. Now the choice is
 * kept and checkout opens by itself once the code is confirmed — once, and
 * only for a plan a clinic can buy itself (Group is "Contact us").
 */
import type { DvInterval, DvTier } from "./billing";

export type CheckoutChoice = { tier: DvTier; interval: DvInterval };
/** A checkout to open now; `id` changes for every new request, so the same plan can be resumed twice. */
export type CheckoutResume = CheckoutChoice & { id: number };

const SELF_SERVE: readonly DvTier[] = ["starter", "practice"];

/** The choice to keep when checkout asked for the code; null for a plan that cannot be bought here. */
export function keepChoice(choice: CheckoutChoice | null | undefined): CheckoutChoice | null {
  if (!choice || !SELF_SERVE.includes(choice.tier)) return null;
  if (choice.interval !== "month" && choice.interval !== "year") return null;
  return { tier: choice.tier, interval: choice.interval };
}

/** The address is confirmed: the checkout to open (null when no plan was waiting). */
export function resumeAfterVerified(pending: CheckoutChoice | null, id: number): CheckoutResume | null {
  const kept = keepChoice(pending);
  return kept ? { ...kept, id } : null;
}

/** Open `resume` now? Only a new request, and never while a checkout is already being opened. */
export function shouldOpenResume(resume: CheckoutResume | null | undefined, lastOpened: number | null, busy: boolean): resume is CheckoutResume {
  return !!resume && !busy && resume.id !== lastOpened;
}
