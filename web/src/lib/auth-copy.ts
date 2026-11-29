import { safeLocalPath } from "./safe-redirect";
import { PRICING } from "./site";

export type AuthMode = "login" | "signup";

/** What the sign-in and sign-up screens say. They share one form. */
export function authCopy(mode: AuthMode) {
  if (mode === "signup") {
    return {
      heading: "Create your free account",
      sub: `Your first clip set is free: one video up to ${PRICING.free.sourceMinutes} minutes, no card. Sign up with a magic link or Google.`,
      submit: "Email me a sign-up link",
      switchPrompt: "Already have an account?",
      switchLink: "Log in",
    };
  }
  return {
    heading: "Welcome back",
    sub: "Sign in with a magic link or Google.",
    submit: "Send magic link",
    switchPrompt: "New here?",
    switchLink: "Create an account",
  };
}

/**
 * Path of the sign-in callback, carrying where to go afterwards. The target is
 * checked here as well as in the callback route, and encoded: a raw
 * `?redirect=/studio/x?tab=a&b=c` used to be cut at the first `&`.
 */
export function authCallbackPath(redirect: string | null | undefined): string {
  return `/auth/callback?redirect=${encodeURIComponent(safeLocalPath(redirect, "/dashboard"))}`;
}

const OFFLINE = "Could not reach the sign-in service. Check your connection and try again.";

/**
 * What to show when sign-in fails. A dropped connection comes back from the
 * auth client as a bare "Failed to fetch"; a rate limit as a 429.
 */
export function authErrorMessage(error: { message?: string; status?: number; name?: string } | null | undefined): string {
  if (!error) return OFFLINE;
  if (error.name === "AuthRetryableFetchError" || error.status === 0 || /failed to fetch|network/i.test(error.message ?? "")) {
    return OFFLINE;
  }
  if (error.status === 429) return "Too many sign-in emails in a short time. Wait a minute, then try again.";
  return error.message?.trim() || "Sign-in failed. Please try again.";
}
