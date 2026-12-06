import type { SupabaseClient } from "@supabase/supabase-js";
import { ASSISTANT_MODEL, unitsOf, usdOf, type AssistantUsage } from "./assistant-config";

/**
 * One line per assistant message, per clinic: what it cost and how it ended. Numbers and tool
 * names only, never what was asked or answered (the conversation is not stored anywhere).
 *
 * Always logged to the server log; also stored in dentvid_assistant_usage
 * (supabase/liman/0040_dentvid_assistant_usage.sql) once that migration is applied. Before it,
 * the insert is skipped quietly for ten minutes at a time. Never throws.
 */

export type AssistantOutcome = "answered" | "refused" | "provider_error" | "internal_error" | "truncated";

export type AssistantUsageRow = {
  clinic_id: string;
  owner_id: string;
  model: string;
  outcome: AssistantOutcome;
  rounds: number;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  units: number;
  tools: string[];
  locale: string;
};

export function usageRow(args: { clinicId: string; ownerId: string; outcome: AssistantOutcome; rounds: number; usage: AssistantUsage; tools: string[]; locale: string }): AssistantUsageRow {
  return {
    clinic_id: args.clinicId,
    owner_id: args.ownerId,
    model: ASSISTANT_MODEL,
    outcome: args.outcome,
    rounds: args.rounds,
    input_tokens: args.usage.input,
    output_tokens: args.usage.output,
    cache_read_tokens: args.usage.cacheRead,
    cache_write_tokens: args.usage.cacheWrite,
    units: unitsOf(args.usage),
    tools: args.tools.slice(0, 16),
    locale: args.locale,
  };
}

let missingUntil = 0;
const MISSING_BACKOFF_MS = 10 * 60_000;

const missingTable = (e: { code?: string; message?: string } | null | undefined) =>
  !!e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|Could not find the table/i.test(e.message ?? ""));

export async function logAssistantUsage(row: AssistantUsageRow, db?: SupabaseClient): Promise<boolean> {
  console.info("[dentvideo assistant] usage", JSON.stringify({ ...row, usd: Number(usdOf(row.units).toFixed(6)) }));
  if (Date.now() < missingUntil) return false;
  try {
    const client = db ?? (await import("./supabase")).dvAdmin();
    const { error } = (await client.from("dentvid_assistant_usage").insert(row)) as { error: { code?: string; message?: string } | null };
    if (!error) return true;
    if (missingTable(error)) missingUntil = Date.now() + MISSING_BACKOFF_MS;
    else console.warn("[dentvideo assistant] usage not stored", error.message);
    return false;
  } catch (e) {
    console.warn("[dentvideo assistant] usage not stored", (e as Error)?.message ?? String(e));
    return false;
  }
}

/** Tests only. */
export function resetAssistantUsageForTests() {
  missingUntil = 0;
}
