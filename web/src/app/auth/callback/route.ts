import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { appUrl } from "@/lib/app-url";
import { safeLocalPath } from "@/lib/safe-redirect";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");

  // `redirect` arrives from the query string, so it is attacker-controllable:
  // only plain same-site paths are honoured (lib/safe-redirect also rejects
  // `/\host` and control characters, which the old "starts with / and not //"
  // check let through to another host), anything else falls back to the
  // dashboard. Built through appUrl because behind the proxy `url.origin` is
  // the container's hostname, which no browser can reach.
  const safe = safeLocalPath(url.searchParams.get("redirect"), "/dashboard");

  // A link that failed (expired, already used, or opened in a different
  // browser from the one that asked for it, which loses the PKCE verifier)
  // used to fall through to /dashboard, and the middleware then bounced the
  // visitor to a plain sign-in form with no word about what went wrong. Say so.
  const providerError = url.searchParams.get("error_description") ?? url.searchParams.get("error");
  let failed = Boolean(providerError) || !code;
  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      failed = Boolean(error);
    } catch {
      failed = true;
    }
  }

  if (failed) {
    const back = new URLSearchParams({ error: "link" });
    if (safe !== "/dashboard") back.set("redirect", safe);
    return NextResponse.redirect(appUrl(`/login?${back.toString()}`, req));
  }

  return NextResponse.redirect(appUrl(safe, req));
}
