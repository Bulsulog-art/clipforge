"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Scissors, Mail, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { authCallbackPath, authCopy, authErrorMessage, googleSignInEnabled, type AuthMode } from "@/lib/auth-copy";

/**
 * Sign-in and sign-up share one form (magic link, or Google when enabled: an account is
 * created on first sign-in either way), but not one greeting. /signup used to
 * re-export /login, so someone who clicked "Start free" was met with
 * "Welcome back".
 */
function AuthForm({ mode }: { mode: AuthMode }) {
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const google = googleSignInEnabled();
  const copy = authCopy(mode, google);
  const linkFailed = params.get("error") === "link";

  function callbackUrl(): string {
    return `${location.origin}${authCallbackPath(params.get("redirect"))}`;
  }

  async function handleMagicLink(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await createClient().auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: callbackUrl() },
      });
      if (error) {
        toast.error(authErrorMessage(error));
        return;
      }
      setSentTo(email.trim());
      toast.success("Check your email for the sign-in link.");
    } catch {
      toast.error("Could not reach the sign-in service. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setLoading(true);
    try {
      const { error } = await createClient().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: callbackUrl() },
      });
      // On success the browser is already leaving for Google; only a failure returns here.
      if (error) {
        toast.error(authErrorMessage(error));
        setLoading(false);
      }
    } catch {
      toast.error("Could not reach the sign-in service. Check your connection and try again.");
      setLoading(false);
    }
  }

  const other = mode === "signup" ? "/login" : "/signup";
  const otherHref = params.get("redirect") ? `${other}?redirect=${encodeURIComponent(params.get("redirect")!)}` : other;

  return (
    <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-sm backdrop-blur">
      <Link
        href="/"
        className="mb-6 flex items-center gap-2 rounded-md text-lg font-semibold text-foreground transition hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
      >
        <Scissors className="h-5 w-5 text-brand" aria-hidden="true" />
        ClipForge
      </Link>
      <h1 className="text-2xl font-bold text-foreground">{copy.heading}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{copy.sub}</p>

      {linkFailed && (
        <p role="alert" className="mt-6 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
          That sign-in link did not work. It may have expired, been used already, or been opened in a different
          browser from the one you asked for it in. Send a new one below and open it on this device.
        </p>
      )}

      {sentTo ? (
        <div role="status" className="mt-8 rounded-lg border border-border bg-muted/50 p-4 text-sm">
          <p className="font-medium text-foreground">Check your inbox</p>
          <p className="mt-1 text-muted-foreground">
            We sent a sign-in link to <span className="font-medium text-foreground">{sentTo}</span>. Open it in this
            browser. Nothing there after a minute? Check spam, or{" "}
            <button
              type="button"
              onClick={() => setSentTo(null)}
              className="rounded text-brand underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
            >
              use a different address
            </button>
            .
          </p>
        </div>
      ) : (
        <form onSubmit={handleMagicLink} className="mt-8 space-y-3">
          <label htmlFor="email" className="block text-sm font-medium text-foreground">Email</label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-brand/40"
            placeholder="you@studio.com"
          />
          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-brand py-2.5 text-sm font-medium text-white transition hover:bg-brand-glow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Mail className="h-4 w-4" aria-hidden="true" />}
            {copy.submit}
          </button>
        </form>
      )}

      {google && (
        <>
          <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" aria-hidden="true" />
            OR
            <span className="h-px flex-1 bg-border" aria-hidden="true" />
          </div>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={loading}
            className="w-full rounded-full border border-border bg-card py-2.5 text-sm font-medium text-foreground transition hover:bg-accent disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            Continue with Google
          </button>
        </>
      )}

      {mode === "signup" && (
        <p className="mt-4 text-center text-xs text-muted-foreground">
          By continuing you agree to the{" "}
          <Link href="/legal/terms" className="underline underline-offset-2 hover:text-foreground">Terms</Link> and{" "}
          <Link href="/legal/privacy" className="underline underline-offset-2 hover:text-foreground">Privacy Policy</Link>.
        </p>
      )}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        {copy.switchPrompt}{" "}
        <Link href={otherHref} className="text-brand transition hover:underline">{copy.switchLink}</Link>
      </p>
    </div>
  );
}

export function AuthPage({ mode }: { mode: AuthMode }) {
  return (
    <main className="flex min-h-screen items-center justify-center gradient-bg px-4">
      <Suspense
        fallback={
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Loading…
          </div>
        }
      >
        <AuthForm mode={mode} />
      </Suspense>
    </main>
  );
}
