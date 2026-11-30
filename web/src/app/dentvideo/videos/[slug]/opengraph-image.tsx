import { notFound } from "next/navigation";
import { isKnownOgParams, prerenderOgCards } from "@/lib/dentvid/og-build";
import { OG_PARAMS } from "@/lib/dentvid/og-params";
import { SOLUTIONS, findSolution } from "@/content/solutions";
import { OG_SIZE } from "@/lib/dentvid/og";
import { pageOgImage, solutionCard } from "@/lib/dentvid/og-page";

// One share card per commercial page, in its language.
export const dynamicParams = true;

function ogParams(): Array<Record<string, string>> {
  return OG_PARAMS["/dentvideo/videos/[slug]"]();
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
  const p = findSolution((await params).slug) ?? SOLUTIONS[0];
  return pageOgImage(solutionCard(p));
}
