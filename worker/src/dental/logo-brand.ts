import type { LogoAnalysis, ReadyLogo } from "./logo.js";

/**
 * The logo colours that may fill the brand (brandFromLogo). Normally the
 * uploaded file's own analysis, then the stored suggestion for a box colour
 * the browser removed. A photographed print cleaned here is read from the
 * cleaned mark instead: in the upload the paper, its shadow and the table are
 * most of the pixels, so the analysis finds no brand colour (or takes the
 * table's brown for one). The cleaned mark's colours, or none when it is grey
 * ink: never the photo's (KM-100).
 *
 * Its own module, so the jobs' tests that mock logo.ts keep working without it.
 */
export function logoBrandAnalysis(ready: Extract<ReadyLogo, { ok: true }>, storedBrand?: string): LogoAnalysis {
  const q = ready.quality;
  const print = !!q && !!ready.colours && !ready.marked && q.mode === "cleaned" && q.reasons.includes("photo") && q.fixes.includes("background-removed");
  if (print) return { ...ready.analysis, brandColor: ready.colours!.brand, accentColor: ready.colours!.brand ? ready.colours!.accent : undefined };
  return ready.analysis.brandColor || !storedBrand ? ready.analysis : { ...ready.analysis, brandColor: storedBrand };
}
