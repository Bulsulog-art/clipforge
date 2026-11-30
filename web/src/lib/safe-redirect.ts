/**
 * Is `value` a path on this site that is safe to redirect a browser to?
 *
 * Redirect targets often arrive in the query string (`?redirect=`, `?returnTo=`),
 * so an attacker controls them. "Starts with `/` but not `//`" is not enough:
 * browsers (and the WHATWG URL parser that `new URL()` and our appUrl() use)
 * treat a backslash like a slash, so `/\evil.com` resolves to
 * `https://evil.com/`, and tabs or newlines are stripped before parsing, so
 * `/\t/evil.com` becomes `//evil.com`. Both turned sign-in into an open
 * redirect. Only a plain same-site path is accepted here.
 */
export function isSafeLocalPath(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (value.length === 0 || value.length > 2048) return false;
  if (!value.startsWith("/")) return false;
  if (value.startsWith("//")) return false;
  if (value.includes("\\")) return false;
  // Control characters (tab, CR, LF, NUL…) are dropped by URL parsers and can
  // turn "/\t/host" into "//host".
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(value)) return false;
  // The resolved URL must stay on the origin it was resolved against.
  try {
    const base = "https://same-origin.invalid";
    return new URL(value, base).origin === base;
  } catch {
    return false;
  }
}

/** `value` when it is a safe same-site path, otherwise `fallback`. */
export function safeLocalPath(value: unknown, fallback = "/dashboard"): string {
  return isSafeLocalPath(value) ? value : fallback;
}

/**
 * Where a social OAuth callback sends the browser: the `oauth_return_to` cookie
 * plus `extra` in its query. The cookie is checked again here, not only when the
 * start route set it: a sibling *.bulsulabs.com host can plant a cookie for this
 * one, and a plain path has to be made absolute (NextResponse.redirect throws on
 * "/dashboard", which answered 500). Anything unsafe goes to /dashboard/social.
 */
export function oauthReturnUrl(target: string, extra: Record<string, string>, origin: string): string {
  const qs = new URLSearchParams(extra).toString();
  if (!isSafeReturnTo(target)) return new URL(`/dashboard/social?${qs}`, origin + "/").toString();
  const withQs = target + (target.includes("?") ? "&" : "?") + qs;
  return target.startsWith("clipforge://") ? withQs : new URL(withQs, origin + "/").toString();
}

/**
 * Return target for the social OAuth start routes: a same-site path, or the
 * iOS app's own `clipforge://` scheme (the app passes clipforge://oauth/...).
 */
export function isSafeReturnTo(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0) return false;
  if (value.startsWith("clipforge://")) {
    // eslint-disable-next-line no-control-regex
    return value.length <= 2048 && !/[\u0000-\u001f\u007f\\]/.test(value);
  }
  return isSafeLocalPath(value);
}
