/**
 * Which Claude models the worker may call. Owner decision 2026-12-09: the
 * product runs on Sonnet and Haiku (Opus for the fixed eval judge) and never
 * on Anthropic's top-priced tier, whatever an env var or a stored value asks
 * for. One place, checked where every Claude request is built
 * (claude-chat.ts toClaudeRequest, dentvid/inspect), so a model id that
 * arrives from configuration cannot select it either.
 * model-policy.test.ts scans the worker's code for these ids.
 */
const BANNED_FAMILIES = ["fable", "mythos"] as const;
const BANNED = new RegExp(`^claude-(${BANNED_FAMILIES.join("|")})(-|$)`, "i");

/** Is this a Claude model the worker must never call? */
export function isBannedModel(model: string | undefined | null): boolean {
  return typeof model === "string" && BANNED.test(model.trim());
}

export class BannedModelError extends Error {
  constructor(readonly model: string) {
    super(`model "${model}" is not allowed in this product (owner rule: Sonnet/Haiku only)`);
    this.name = "BannedModelError";
  }
}

/** The model, or a throw when it is one the worker must never call. */
export function assertModelAllowed(model: string): string {
  if (isBannedModel(model)) throw new BannedModelError(model);
  return model;
}
