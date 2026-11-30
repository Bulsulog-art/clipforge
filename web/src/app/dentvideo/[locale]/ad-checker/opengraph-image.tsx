import { notFound } from "next/navigation";
import { isKnownOgParams, prerenderOgCards } from "@/lib/dentvid/og-build";
import { OG_PARAMS } from "@/lib/dentvid/og-params";
import { SHARED_ROUTE_LOCALES, type Locale } from "@/content/dentvideo";
import { OG_SIZE } from "@/lib/dentvid/og";
import { checkerCard, pageOgImage } from "@/lib/dentvid/og-page";

// One share card per checker page.
const OTHER = SHARED_ROUTE_LOCALES;
export const dynamicParams = true;

function ogParams(): Array<Record<string, string>> {
  return OG_PARAMS["/dentvideo/[locale]/ad-checker"]();
}

// Rendered on the first request, then cached (see lib/dentvid/og-build).
export function generateStaticParams() {
  return prerenderOgCards() ? ogParams() : [];
}

export const alt = "DentVideo";
export const size = OG_SIZE;
export const contentType = "image/png";

type Params = { locale: string };

export default async function Image({ params }: { params: Params | Promise<Params> }) {
  if (!isKnownOgParams(ogParams(), await params)) notFound();
  const { locale } = await params;
  return pageOgImage(checkerCard(((OTHER as string[]).includes(locale) ? locale : "en") as Locale));
}
