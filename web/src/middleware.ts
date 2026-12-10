import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { allowedOrigins, isBadOrigin } from "@/lib/origin-guard";
import { isDentvideoHost, routeForHost } from "@/lib/dentvid/host";
import { aliasFor } from "@/lib/dentvid/host-alias";
import { movedAsset } from "@/lib/dentvid/moved-assets";
import { MERGED_STATUS, mergedPageFor } from "@/lib/dentvid/merged-pages";
import { OG_ROBOTS, isKnownOgPath, isUnknownOgPath } from "@/lib/dentvid/og-guard";
import { publicCacheControl } from "@/lib/dentvid/cache-policy";
import { TOO_MANY, requestLocale } from "@/lib/dentvid/request-locale";
import { shouldRefreshDvSession, withFreshDvSession } from "@/lib/dentvid/session-refresh";
import { API_GLOBAL_PER_IP, MemoryStore, clientIp, slidingWindow } from "@/lib/rate-limit";
import { safeLocalPath } from "@/lib/safe-redirect";

// A cheap first line against floods of /api requests: a per-IP sliding
// window kept in this process's memory (one app instance on one VPS, so it
// sees all traffic). Pages and static files are not counted. Per-route
// limits with tighter numbers live in Redis (lib/rate-limit-server).
const apiBuckets = new MemoryStore(50_000);

type CookieToSet = { name: string; value: string; options: CookieOptions };

// CSRF defence: Origin check on state-changing /api requests, with an
// exemption for bearer-authenticated (native app) calls. See lib/origin-guard.
export async function middleware(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith("/api/")) {
    const r = await slidingWindow(apiBuckets, `api:${clientIp(req.headers)}`, API_GLOBAL_PER_IP);
    if (!r.ok) {
      // DentVideo screens show `error` as-is: say it in the visitor's language there.
      const error = req.nextUrl.pathname.startsWith("/api/dentvideo/")
        ? TOO_MANY[requestLocale(req.headers.get("cookie"), req.headers.get("accept-language"))]
        : "Too many requests";
      return NextResponse.json({ error }, { status: 429, headers: { "Retry-After": String(r.retryAfterSec) } });
    }
  }

  // Guessed addresses on dentvideo.com (/pricing, /login, /tr/start …) go to the page that answers them (lib/dentvid/host-alias).
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (isDentvideoHost(host) && !host?.toLowerCase().startsWith("www.")) {
    const alias = aliasFor(req.nextUrl.pathname, req.nextUrl.search);
    if (alias) return NextResponse.redirect(`https://dentvideo.com${alias}`, 308);
    // English pages merged into one (lib/dentvid/merged-pages): permanently to the page that holds their content now.
    const merged = mergedPageFor(req.nextUrl.pathname, req.nextUrl.search);
    if (merged) return NextResponse.redirect(`https://dentvideo.com${merged}`, MERGED_STATUS);
    // Sample files Google saw at an older address (lib/dentvid/moved-assets).
    const moved = movedAsset(req.nextUrl.pathname);
    if (moved?.kind === "moved") return NextResponse.redirect(`https://dentvideo.com${moved.location}`, 308);
    if (moved?.kind === "gone") return new NextResponse(null, { status: 410 });
  }

  // dentvideo.com is served from the /dentvideo section (lib/dentvid/host).
  const route = routeForHost(
    req.headers.get("x-forwarded-host") ?? req.headers.get("host"),
    req.nextUrl.pathname,
    req.nextUrl.search,
    process.env.NEXT_PUBLIC_DENTVIDEO_URL || undefined,
  );
  if (route.kind === "redirect") return NextResponse.redirect(route.url, route.status);
  // A share-card address that is not a real card: 404 here, before Next's route cache stores it (lib/dentvid/og-guard).
  if (isUnknownOgPath(route.kind === "rewrite" ? route.path : req.nextUrl.pathname)) {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "public, max-age=300" } });
  }
  if (route.kind === "rewrite") {
    const url = req.nextUrl.clone();
    url.pathname = route.path;
    // A signed-in clinic's page: refresh an expired dv-auth session first (lib/dentvid/session-refresh).
    if (shouldRefreshDvSession(route.path, req.method, req.headers.get("cookie"))) {
      return withFreshDvSession(req, () => NextResponse.rewrite(url, { request: { headers: req.headers } }));
    }
    const res = NextResponse.rewrite(url);
    // A share card is for link previews, not a search result (lib/dentvid/og-guard).
    if (isKnownOgPath(route.path)) res.headers.set("X-Robots-Tag", OG_ROBOTS);
    // The marketing pages are the same for everyone: a CDN may keep them (lib/dentvid/cache-policy).
    const cache = publicCacheControl(route.path, req.method);
    if (cache) res.headers.set("Cache-Control", cache);
    return res;
  }

  // CSRF / Origin guard — runs before any DB work.
  if (
    isBadOrigin({
      pathname: req.nextUrl.pathname,
      method: req.method,
      origin: req.headers.get("origin"),
      authorization: req.headers.get("authorization"),
      allowed: allowedOrigins(process.env),
    })
  ) {
    return NextResponse.json({ error: "Bad Origin" }, { status: 403 });
  }

  // A share card at its in-app address: an image for link previews, no session work, not for the index (lib/dentvid/og-guard).
  if (isKnownOgPath(req.nextUrl.pathname)) {
    const card = NextResponse.next({ request: req });
    card.headers.set("X-Robots-Tag", OG_ROBOTS);
    return card;
  }

  // DentVideo's marketing pages on this host (before dentvideo.com is canonical):
  // public and cacheable, so no session work and no cookies on them.
  const dvCache = publicCacheControl(req.nextUrl.pathname, req.method);
  if (dvCache) {
    const pub = NextResponse.next({ request: req });
    pub.headers.set("Cache-Control", dvCache);
    return pub;
  }

  // DentVideo's per-person pages on this host: DentVideo's session, not ClipForge's.
  if (shouldRefreshDvSession(req.nextUrl.pathname, req.method, req.headers.get("cookie"))) {
    return withFreshDvSession(req, () => NextResponse.next({ request: req }));
  }

  let res = NextResponse.next({ request: req });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (cookiesToSet: CookieToSet[]) => {
          cookiesToSet.forEach(({ name, value }) => req.cookies.set(name, value));
          res = NextResponse.next({ request: req });
          cookiesToSet.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        },
      },
    },
  );

  const { data: { user } } = await supabase.auth.getUser();

  const isProtected = req.nextUrl.pathname.startsWith("/dashboard") || req.nextUrl.pathname.startsWith("/studio");
  const isAuth = req.nextUrl.pathname.startsWith("/login") || req.nextUrl.pathname.startsWith("/signup");

  if (!user && isProtected) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("redirect", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  if (user && isAuth) {
    // Already signed in: go where the link meant to go (e.g. Billing from the
    // pricing page), if that is a plain same-site path, else the dashboard.
    const target = safeLocalPath(req.nextUrl.searchParams.get("redirect"), "/dashboard");
    return NextResponse.redirect(new URL(target, req.nextUrl.origin));
  }

  return res;
}

export const config = {
  // api/jobs/upload is left out on purpose: Next.js gives a route behind
  // middleware only the first 10 MB of the request body, which broke every
  // real video upload. That route runs its own rate limit and Origin check.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.well-known|api/health|api/jobs/upload).*)"],
};
