import { GUIDES, SHARED_ROUTE_LOCALES, hasGuides } from "@/content/dentvideo";
import { examplesFor } from "@/content/dentvideo-examples";
import { LEGAL_KINDS } from "@/content/legal";
import { SOLUTIONS } from "@/content/solutions";

/**
 * The parameter sets of every share-card route with a dynamic segment, keyed by its
 * in-app route. The routes read their list from here (generateStaticParams and the
 * 404 for anything else), and og-paths.generated.ts is the same list as plain paths
 * for the middleware, which turns every other share-card address away before Next's
 * route cache stores it (lib/dentvid/og-guard.ts).
 */
type Params = Array<Record<string, string>>;

export const OG_PARAMS: Record<string, () => Params> = {
  "/dentvideo/[locale]": () => SHARED_ROUTE_LOCALES.map((locale) => ({ locale })),
  "/dentvideo/[locale]/about": () => SHARED_ROUTE_LOCALES.map((locale) => ({ locale })),
  "/dentvideo/[locale]/ad-checker": () => SHARED_ROUTE_LOCALES.map((locale) => ({ locale })),
  "/dentvideo/[locale]/examples": () => SHARED_ROUTE_LOCALES.map((locale) => ({ locale })),
  "/dentvideo/[locale]/examples/[slug]": () => SHARED_ROUTE_LOCALES.flatMap((locale) => examplesFor(locale).map((e) => ({ locale, slug: e.slug }))),
  "/dentvideo/[locale]/guides": () => SHARED_ROUTE_LOCALES.filter(hasGuides).map((locale) => ({ locale })),
  "/dentvideo/[locale]/help": () => SHARED_ROUTE_LOCALES.map((locale) => ({ locale })),
  "/dentvideo/[locale]/[doc]": () => SHARED_ROUTE_LOCALES.flatMap((locale) => LEGAL_KINDS.map((doc) => ({ locale, doc }))),
  "/dentvideo/ar/[doc]": () => LEGAL_KINDS.map((doc) => ({ doc })),
  "/dentvideo/ar/examples/[slug]": () => examplesFor("ar").map((e) => ({ slug: e.slug })),
  "/dentvideo/examples/[slug]": () => examplesFor("en").map((e) => ({ slug: e.slug })),
  "/dentvideo/guides/[slug]": () => GUIDES.map((g) => ({ slug: g.slug })),
  "/dentvideo/ja/[doc]": () => LEGAL_KINDS.map((doc) => ({ doc })),
  "/dentvideo/ja/examples/[slug]": () => examplesFor("ja").map((e) => ({ slug: e.slug })),
  "/dentvideo/videos/[slug]": () => SOLUTIONS.map((p) => ({ slug: p.slug })),
};

/** The share-card paths of one route ("/dentvideo/[locale]" → "/dentvideo/de/opengraph-image" …). */
export function ogPathsOf(route: string, params: Params): string[] {
  return params.map((p) => `${route.replace(/\[(\w+)\]/g, (_, k: string) => p[k])}/opengraph-image`);
}
