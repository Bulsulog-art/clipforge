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
