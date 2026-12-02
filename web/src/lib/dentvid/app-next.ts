/** App screens a signed-out visitor is brought back to after sign-in (start-mode.ts appAfterSignIn takes the same two). */
export const APP_NEXT = ["settings", "record"] as const;
export type AppNext = (typeof APP_NEXT)[number];
export const appNext = (raw: string | null | undefined): AppNext | null => ((APP_NEXT as readonly string[]).includes(raw ?? "") ? (raw as AppNext) : null);

/**
 * Where a signed-out request for an app screen goes: the sign-in form,
 * remembering the screen as ?next=settings|record.
 * Emails link straight to Settings (a failed payment: "update your card") and
 * a bookmark may be the recording page. Before, a clinic signing in on a new
 * device always landed in the library and had to find the screen again; the
 * payment email's #billing-title was lost with it. Only these names are
 * accepted, never a URL, so the parameter cannot send anyone off the site.
 * Server-only (the app pages): kept out of start-mode.ts, which ships with
 * the sign-up page (client-bundle.test.ts budget).
 */
export function signInFor(next?: AppNext): string {
  return next ? `/dentvideo/start?mode=signin&next=${next}` : "/dentvideo/start?mode=signin";
}

/**
 * Where "Sign in again" goes when the session ran out on a screen with a plan
 * to buy (components/dentvid/plan-panel). Named targets only, never a URL:
 *   plan      the sign-up wizard's plan step (?step=plan: start-mode stepAfterSignIn)
 *   settings  Plan and billing in Settings (?next=settings, with its #billing-title)
 *   app       the library (no target: sign-in lands there for a paying clinic)
 * Before, the plan step only said "Please sign in again." with no way to do
 * it but finding the sign-in page and then the plan step again.
 */
export type SignInAgain = "plan" | "settings" | "app";
export function signInAgainHref(where: SignInAgain): string {
  if (where === "plan") return "/dentvideo/start?mode=signin&step=plan";
  if (where === "settings") return `${signInFor("settings")}#billing-title`;
  return signInFor();
}
