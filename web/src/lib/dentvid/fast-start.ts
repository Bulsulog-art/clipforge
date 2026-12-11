/**
 * The one-screen start (components/dentvid/fast-start.tsx): the rules it runs on, pure and tested.
 *
 * The path from an ad: landing (the clinic's name on a real sample) → this one screen (name, treatments,
 * country, email, password, plan) → the emailed 6-digit code on the same screen → Dodo's checkout.
 * Nothing about auth is weaker than the wizard's: the same sign-up (bot brakes, Turnstile, limits),
 * the same code before money (api/dentvideo/checkout refuses an unconfirmed address), the same clinic save.
 */
import { suggestedServices } from "./service-hints";

export { FAST_TIERS, fastPlan, fastStartHref, type FastTier } from "./fast-start-href";

/** Is this /start visit the one-screen start? Sign-in and password reset keep their own form. */
export function isFastFlow(flow: string | null | undefined, mode: string | null | undefined): boolean {
  return flow === "fast" && (!mode || mode === "signup");
}

/** Treatments ticked before the clinic touches the list: the two nearly every clinic offers. */
export function defaultTreatments(language: string): string[] {
  return suggestedServices(language).slice(0, 2);
}

/** What the sign-up answered, as the screen acts on it. */
export type SignupOutcome =
  /** A new account, signed in by the server (or by the browser right after). */
  | { kind: "created"; signedIn: boolean }
  /** An address that already had an account, and its password matched: signed in, the server page takes over. */
  | { kind: "existing"; signedIn: boolean }
  /** Refused: a message for the clinic, and a support reference unless it is a slip they fix themselves. */
  | { kind: "error"; message: string; help: string | null };

export function signupOutcome(
  status: number,
  body: { ok?: boolean; existing?: boolean; signedIn?: boolean; error?: string; code?: string } | null,
  fallback: string,
  slips: readonly string[],
): SignupOutcome {
  const b = body ?? {};
  if (status >= 200 && status < 300 && b.ok) return b.existing ? { kind: "existing", signedIn: !!b.signedIn } : { kind: "created", signedIn: !!b.signedIn };
  const message = typeof b.error === "string" && b.error ? b.error : fallback;
  const slip = status === 400 && (b.code === "password_too_long" || slips.includes(message));
  return { kind: "error", message, help: slip ? null : `signup-${status}` };
}

/** What the checkout answered. Only a Dodo https URL is ever followed. */
export type CheckoutOutcome =
  | { kind: "go"; url: string }
  | { kind: "code" }
  | { kind: "error"; message: string; help: string; signedOut: boolean };

export function checkoutOutcome(status: number, body: { url?: unknown; error?: unknown; code?: unknown } | null, fallback: string): CheckoutOutcome {
  const b = body ?? {};
  if (status >= 200 && status < 300 && typeof b.url === "string" && /^https:\/\//.test(b.url)) return { kind: "go", url: b.url };
  if (status === 403 && b.code === "email_unverified") return { kind: "code" };
  return { kind: "error", message: typeof b.error === "string" && b.error ? b.error : fallback, help: `checkout-${status}`, signedOut: status === 401 };
}

/** Where one press of "Continue to secure payment" ends. */
export type FastSubmitResult =
  /** Account and clinic ready: the code card, on this screen. */
  | { next: "code"; accountReady: true }
  /** An existing account, now signed in: the server page takes over (its own clinic, never overwritten). */
  | { next: "resume" }
  /** Stays on the form with a message. accountReady: a new press only retries the clinic save. */
  | { next: "form"; accountReady: boolean; message: string; help: string | null; existing?: boolean };

/**
 * One press, in order: the account (skipped once made), then the clinic. An address that already had an account
 * never reaches the clinic save: the fast screen's minimal clinic must not replace one that exists.
 */
export async function fastSubmit(deps: {
  accountReady: boolean;
  signup: () => Promise<SignupOutcome>;
  /** The browser's own sign-in, when the server's did not take. */
  signIn: () => Promise<boolean>;
  saveClinic: () => Promise<void>;
  text: { existing: string; signInFailed: string };
}): Promise<FastSubmitResult> {
  if (!deps.accountReady) {
    const out = await deps.signup();
    if (out.kind === "error") return { next: "form", accountReady: false, message: out.message, help: out.help };
    const signedIn = out.signedIn || (await deps.signIn());
    if (out.kind === "existing") {
      return signedIn ? { next: "resume" } : { next: "form", accountReady: false, message: deps.text.existing, help: null, existing: true };
    }
    if (!signedIn) return { next: "form", accountReady: false, message: deps.text.signInFailed, help: "signup-signin" };
  }
  try {
    await deps.saveClinic();
  } catch (e) {
    return { next: "form", accountReady: true, message: (e as Error).message, help: "clinic-save" };
  }
  return { next: "code", accountReady: true };
}
