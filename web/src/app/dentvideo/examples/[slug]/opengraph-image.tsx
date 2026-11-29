import { notFound } from "next/navigation";
import { isKnownOgParams, prerenderOgCards } from "@/lib/dentvid/og-build";
import { examplesFor, findExample } from "@/content/dentvideo-examples";
import { OG_SIZE } from "@/lib/dentvid/og";
import { exampleCard, pageOgImage } from "@/lib/dentvid/og-page";

// One share card per English example video page.
export const dynamicParams = true;

function ogParams(): Array<Record<string, string>> {
  return examplesFor("en").map((e) => ({ slug: e.slug }));
}

// Rendered on the first request, then cached (see lib/dentvid/og-build).
export function generateStaticParams() {
  return prerenderOgCards() ? ogParams() : [];
}

export const alt = "DentVideo";
export const size = OG_SIZE;
export const contentType = "image/png";

type Params = { slug: string };

export default async function Image({ params }: { params: Params | Promise<Params> }) {
  if (!isKnownOgParams(ogParams(), await params)) notFound();
  const e = findExample("en", (await params).slug) ?? examplesFor("en")[0];
  return pageOgImage(exampleCard(e));
}
