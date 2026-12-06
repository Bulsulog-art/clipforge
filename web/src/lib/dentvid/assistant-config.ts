/**
 * The in-app assistant's switches and limits (owner direction 2026-12-06).
 *
 * Off by default: it answers only with DENTVID_ASSISTANT=1 AND an ANTHROPIC_API_KEY on the web
 * app. Unset either and every request is refused before anything is sent to the provider, so the
 * flag is the global kill switch. Server-only: nothing here may reach the browser bundle.
 *
 * Money: every limit below is a hard cap, checked fail-closed (lib/dentvid/assistant-budget.ts).
 * "Units" are input-token equivalents at the model's price list, so one number bounds the bill:
 *   1 uncached input token = 1 unit, a cache write 1.25, a cache read 0.1, an output token 5.
 * At $0.10 per million input tokens, 1,000,000 units cost $0.10.
 */

/** The current Haiku. The id is complete as written (no date suffix). */
export const ASSISTANT_MODEL = "claude-haiku-5-5";

/** USD per million units (the model's uncached input price, prompts up to 100K tokens). */
export const USD_PER_MILLION_UNITS = 0.1;

/** Thinking counts toward this, so it leaves room for a short answer after it. */
export const ASSISTANT_MAX_TOKENS = 1500;
/** Requests to the provider per message: the first answer plus at most three rounds of tool results. */
export const ASSISTANT_MAX_ROUNDS = 4;
/** Tool calls answered per message, across all rounds. */
export const ASSISTANT_MAX_TOOL_CALLS = 8;
/** Buttons (actions to confirm, links) one reply may carry. */
export const ASSISTANT_MAX_BUTTONS = 4;
/** What the browser may send: the last turns of the conversation, each bounded. */
export const ASSISTANT_MAX_TURNS = 12;
export const ASSISTANT_MAX_CHARS = 1500;
/** One provider request may take this long (ms); the SDK does not retry (retries would spend twice). */
export const ASSISTANT_TIMEOUT_MS = 25_000;

export type AssistantCaps = {
  /** Messages per clinic per UTC day / calendar month. */
  dayMessages: number;
  monthMessages: number;
  /** Units per clinic per UTC day / calendar month. */
  dayUnits: number;
  monthUnits: number;
  /** Units for all clinics together per UTC day. */
  globalDayUnits: number;
};

/** Defaults: at most $0.05 a clinic a day, $0.50 a clinic a month, $2 a day for everyone together. */
export const ASSISTANT_CAPS: AssistantCaps = {
  dayMessages: 40,
  monthMessages: 400,
  dayUnits: 500_000,
  monthUnits: 5_000_000,
  globalDayUnits: 20_000_000,
};

type Env = Record<string, string | undefined>;

const positive = (v: string | undefined, fallback: number): number => {
  const n = Number(v);
  return v && Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
};

/** The caps in force: the defaults, lowered or raised by env (a bad value keeps the default). */
export function assistantCaps(env: Env = process.env): AssistantCaps {
  return {
    dayMessages: positive(env.DENTVID_ASSISTANT_DAY_MESSAGES, ASSISTANT_CAPS.dayMessages),
    monthMessages: positive(env.DENTVID_ASSISTANT_MONTH_MESSAGES, ASSISTANT_CAPS.monthMessages),
    dayUnits: positive(env.DENTVID_ASSISTANT_DAY_UNITS, ASSISTANT_CAPS.dayUnits),
    monthUnits: positive(env.DENTVID_ASSISTANT_MONTH_UNITS, ASSISTANT_CAPS.monthUnits),
    globalDayUnits: positive(env.DENTVID_ASSISTANT_GLOBAL_DAY_UNITS, ASSISTANT_CAPS.globalDayUnits),
  };
}

/** The kill switch: on only with DENTVID_ASSISTANT=1 and a provider key. */
export function assistantEnabled(env: Env = process.env): boolean {
  return env.DENTVID_ASSISTANT === "1" && !!env.ANTHROPIC_API_KEY?.trim();
}

export type AssistantUsage = { input: number; output: number; cacheRead: number; cacheWrite: number };

export const NO_USAGE: AssistantUsage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

/** Input-token equivalents of one or more provider requests (see the header). Always a whole number. */
export function unitsOf(u: AssistantUsage): number {
  return Math.ceil(u.input + u.cacheWrite * 1.25 + u.cacheRead * 0.1 + u.output * 5);
}

/** What that many units cost, in USD. */
export function usdOf(units: number): number {
  return (units / 1_000_000) * USD_PER_MILLION_UNITS;
}
