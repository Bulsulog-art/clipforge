// Share cards (opengraph-image routes) are rendered on the first request and then
// cached, not at build time. On the 2-core production VPS the ~200 cards pushed the
// web deploy past Coolify's 60-minute limit (2026-11-29). PRERENDER_OG=1 restores
// build-time rendering, e.g. for a local check of every card.
export function prerenderOgCards(): boolean {
  return process.env.PRERENDER_OG === "1";
}

// On-demand rendering caches every path it serves, so only the known parameter
// sets may render; anything else is a 404. Next stores that 404 in its route cache
// too (a directory and two files per address), so the middleware turns unknown
// card addresses away before the route is reached (lib/dentvid/og-guard.ts).
export function isKnownOgParams(
  known: ReadonlyArray<Record<string, string>>,
  params: Record<string, string | undefined>,
): boolean {
  return known.some((k) => {
    const keys = Object.keys(k);
    return keys.length === Object.keys(params).length && keys.every((key) => k[key] === params[key]);
  });
}
