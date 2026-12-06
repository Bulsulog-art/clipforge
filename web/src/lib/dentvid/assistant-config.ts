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

/**
 * Output tokens per provider request. Thinking is switched off for the assistant (assistant.ts), so
 * all of this is answer text and tool calls: the bound is exact, and nothing is spent on thinking.
 */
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
/** What one tool result may add to the conversation (characters). */
export const ASSISTANT_MAX_TOOL_RESULT_CHARS = 8000;

/**
 * Units set aside for a message before the provider is asked, and what a message is charged when
 * the provider failed without saying what it used (a request that timed out may still be billed).
 * A typical message costs about 10,000 units; three times that is set aside.
 */
export const ASSISTANT_RESERVE_UNITS = 30_000;

/**
 * The most one message can cost. An estimate: it is not enforced as one number, the limits above
 * enforce its parts. Four requests; the prompt written to the cache once (about 25,000 units in
 * the longest language) and read three times; twelve bounded turns of history; eight bounded tool
 * results, resent each round; 1,500 output tokens a request (30,000 units in all).
 * About 200,000 units, $0.02. The usual message is about a twentieth of that.
 */
export const ASSISTANT_MESSAGE_MAX_UNITS = 200_000;

export type AssistantCaps = {
  /** Messages per clinic per UTC day / calendar month. */
  dayMessages: number;
  monthMessages: number;
  /** Units per clinic per UTC day / calendar month. */
  dayUnits: number;
  monthUnits: number;
  /** Units for all paying clinics together per UTC day. */
  globalDayUnits: number;
  /** An account without an active plan (plan.canMake false) has its own, lower day caps ... */
  freeDayMessages: number;
  freeDayUnits: number;
  /** ... and its units are counted in a separate pool for all such accounts, so they cannot use up the paying clinics' day. */
  freeGlobalDayUnits: number;
  /** Set aside per message before the provider is asked. */
  reserveUnits: number;
};

/**
 * Defaults: $0.05 a clinic a day, $0.50 a clinic a month, $2 a day for all paying clinics together;
 * $0.01 a day for an account without an active plan, $0.50 a day for all of those together.
 * So the most a day can cost is $2.50 plus the overshoot below.
 *
 * How hard the caps are. A message is refused unless its reserve (30,000 units) still fits under
 * every cap that applies; the reserve is taken with one atomic increment per counter; a clinic has
 * one message in flight at a time. So parallel requests cannot pass a cap together. What remains:
 * the ONE message that takes a counter to its cap may cost more than its reserve, by at most
 * ASSISTANT_MESSAGE_MAX_UNITS - reserve (about $0.017). Per clinic that can happen once a day; for
 * a shared pool, once per clinic that is mid-message when the pool fills.
 */
export const ASSISTANT_CAPS: AssistantCaps = {
  dayMessages: 40,
  monthMessages: 400,
  dayUnits: 500_000,
  monthUnits: 5_000_000,
  globalDayUnits: 20_000_000,
  freeDayMessages: 10,
  freeDayUnits: 100_000,
  freeGlobalDayUnits: 5_000_000,
  reserveUnits: ASSISTANT_RESERVE_UNITS,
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
    freeDayMessages: positive(env.DENTVID_ASSISTANT_FREE_DAY_MESSAGES, ASSISTANT_CAPS.freeDayMessages),
    freeDayUnits: positive(env.DENTVID_ASSISTANT_FREE_DAY_UNITS, ASSISTANT_CAPS.freeDayUnits),
    freeGlobalDayUnits: positive(env.DENTVID_ASSISTANT_FREE_GLOBAL_DAY_UNITS, ASSISTANT_CAPS.freeGlobalDayUnits),
    reserveUnits: ASSISTANT_RESERVE_UNITS,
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
