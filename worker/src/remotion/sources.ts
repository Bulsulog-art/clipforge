import path from "node:path";
import type { SourceSize } from "./resolution.js";

/**
 * What each 2K render drew, by its output file, for the QA step (week.ts and
 * translate.ts hand their render callback's path only, as for takeFootage).
 * Same process, read once; forgotten after REMEMBERED_SOURCES more renders.
 */
const sourcesByOutput = new Map<string, SourceSize[]>();
const REMEMBERED_SOURCES = 64;

export function noteSources(outputPath: string, sources: readonly SourceSize[]): void {
  const key = path.resolve(outputPath);
  sourcesByOutput.delete(key);
  sourcesByOutput.set(key, sources.map((s) => ({ ...s })));
  while (sourcesByOutput.size > REMEMBERED_SOURCES) sourcesByOutput.delete(sourcesByOutput.keys().next().value!);
}

/** The pictures a 2K render of `outputPath` drew; undefined when it was not one (or was read already). */
export function takeSources(outputPath: string | undefined): SourceSize[] | undefined {
  if (!outputPath) return undefined;
  const key = path.resolve(outputPath);
  const sources = sourcesByOutput.get(key);
  sourcesByOutput.delete(key);
  return sources;
}
