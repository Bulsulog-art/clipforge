/**
 * Older snapshots carry a model-written "evidence" line (invented channel
 * handles) that the app showed as if it were a sourced fact (CF-IOS-4). It is
 * dropped from every item before it leaves the server.
 */
export function withoutEvidence(items: unknown): unknown[] {
  if (!Array.isArray(items)) return [];
  return items.map((item) => {
    if (typeof item !== "object" || item === null) return item;
    const { evidence: _evidence, ...rest } = item as Record<string, unknown>;
    return rest;
  });
}
