import { notFound } from "next/navigation";
import { isKnownOgParams, prerenderOgCards } from "@/lib/dentvid/og-build";
import { OG_PARAMS } from "@/lib/dentvid/og-params";
import { isLegalKind } from "@/content/legal";
import { OG_SIZE } from "@/lib/dentvid/og";
import { legalCard, pageOgImage } from "@/lib/dentvid/og-page";

// One share card per legal page.
export const dynamicParams = true;

function ogParams(): Array<Record<string, string>> {
  return OG_PARAMS["/dentvideo/ar/[doc]"]();
}

// Rendered on the first request, then cached (see lib/dentvid/og-build).
export function generateStaticParams() {
  return prerenderOgCards() ? ogParams() : [];
}

export const alt = "DentVideo";
export const size = OG_SIZE;
export const contentType = "image/png";

type Params = { doc: string };

export default async function Image({ params }: { params: Params | Promise<Params> }) {
  if (!isKnownOgParams(ogParams(), await params)) notFound();
  const { doc } = await params;
  return pageOgImage(legalCard(isLegalKind(doc) ? doc : "terms", "ar"));
}
