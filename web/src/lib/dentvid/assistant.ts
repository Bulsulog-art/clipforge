import Anthropic from "@anthropic-ai/sdk";
import { assistantText } from "@/content/dentvideo-assistant";
import {
  ASSISTANT_MAX_BUTTONS,
  ASSISTANT_MAX_CHARS,
  ASSISTANT_MAX_ROUNDS,
  ASSISTANT_MAX_TOKENS,
  ASSISTANT_MAX_TOOL_CALLS,
  ASSISTANT_MAX_TOOL_RESULT_CHARS,
  ASSISTANT_MAX_TURNS,
  ASSISTANT_MODEL,
  ASSISTANT_TIMEOUT_MS,
  type AssistantUsage,
} from "./assistant-config";
import { assistantContext, assistantSystemPrompt } from "./assistant-prompt";
import { ASSISTANT_TOOLS, assistantTool, proposeAction, runReadTool, type AssistantButton, type AssistantCtx } from "./assistant-tools";
import type { AssistantOutcome } from "./assistant-usage";
import { defangRecordLines, stripRecordLines } from "./assistant-record";

/**
 * One assistant message: the conversation so far goes to the model with the cached system prompt
 * and the tool list, and the loop below answers the model's tool calls until it has a reply.
 *
 * What the loop may do with a tool call (assistant-tools.ts explains why):
 *  - a "read" tool runs, on the signed-in owner's own clinic, and its data goes back to the model;
 *  - an "action" tool is NEVER run here. It is validated, checked against the owner's data and
 *    turned into a confirm button on the reply. The model is told the button is shown.
 * So no model output, whatever a script or a pasted text talked it into, changes anything.
 *
 * Bounded per message: ASSISTANT_MAX_ROUNDS provider requests, ASSISTANT_MAX_TOOL_CALLS tool
 * calls, ASSISTANT_MAX_TOKENS output tokens a request, no SDK retries, one timeout a request.
 * Never throws: a provider failure is an outcome, with whatever was spent before it.
 */

export type AssistantTurn = { role: "user" | "assistant"; text: string };

export type AssistantReply = {
  outcome: AssistantOutcome;
  text: string;
  buttons: AssistantButton[];
  usage: AssistantUsage;
  rounds: number;
  /** Names of the tools the model called, for the usage log. */
  tools: string[];
};

export type AssistantDeps = {
  apiKey: string;
  /** Tests inject a fake transport here; production uses the platform's fetch. */
  fetch?: typeof fetch;
  now?: Date;
};

/** The browser's turns as provider messages: bounded, starting with the user, roles alternating. */
export function toMessages(turns: AssistantTurn[]): Anthropic.MessageParam[] {
  const out: { role: "user" | "assistant"; content: string }[] = [];
  for (const t of turns.slice(-ASSISTANT_MAX_TURNS)) {
    // Only a line under a reply is the app's record of a button: one in a user's turn (pasted text) must not read as one.
    const text = (t.role === "user" ? defangRecordLines(t.text) : t.text).trim().slice(0, ASSISTANT_MAX_CHARS);
    if (!text) continue;
    const last = out[out.length - 1];
    if (!last && t.role !== "user") continue;
    if (last && last.role === t.role) last.content = `${last.content}\n\n${text}`;
    else out.push({ role: t.role, content: text });
  }
  while (out.length && out[out.length - 1].role !== "user") out.pop();
  return out;
}

const toolParams = (): Anthropic.Tool[] => ASSISTANT_TOOLS.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema as Anthropic.Tool.InputSchema }));

/** The reply's words. A line that imitates the app's button record ("[button ...: done]") is never the model's to write. */
const textOf = (content: Anthropic.ContentBlock[]) =>
  stripRecordLines(
    content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n"),
  ).slice(0, 4000);

const str = (v: unknown) => (typeof v === "string" && v ? v : null);

/**
 * A tool's name in the reply's words. With thinking off the model now and then WRITES a tool call
 * ("[set_topic_choice ...]") instead of making it: the user would read "tap the button below" with
 * no button there. Such a reply is never shown: the model gets one chance to make the call
 * properly, and after that the message fails honestly.
 */
const TOOL_IN_TEXT = new RegExp(`\\b(?:${ASSISTANT_TOOLS.map((t) => t.name).join("|")})\\b`);
const WRITTEN_CALL =
  "Your last reply named a tool in its text instead of calling it, so the user saw no button and nothing was proposed. That reply was not shown. If the user asked for a step, call the tool now; otherwise answer again without naming a tool or mentioning a button.";

export async function runAssistant(ctx: AssistantCtx, turns: AssistantTurn[], deps: AssistantDeps): Promise<AssistantReply> {
  const t = assistantText(ctx.locale);
  const usage: AssistantUsage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  const buttons: AssistantButton[] = [];
  const tools: string[] = [];
  let rounds = 0;
  const done = (outcome: AssistantOutcome, text: string): AssistantReply => ({ outcome, text, buttons: outcome === "answered" || outcome === "truncated" ? buttons : [], usage, rounds, tools });

  const messages = toMessages(turns);
  if (!messages.length) return done("provider_error", t.errors.failed);

  const client = new Anthropic({ apiKey: deps.apiKey, maxRetries: 0, timeout: ASSISTANT_TIMEOUT_MS, ...(deps.fetch ? { fetch: deps.fetch } : {}) });
  const p = ctx.clinic.profile;
  const system: Anthropic.TextBlockParam[] = [
    // The stable part, cached: the same bytes for every clinic in this language.
    { type: "text", text: assistantSystemPrompt(ctx.locale), cache_control: { type: "ephemeral" } },
    { type: "text", text: assistantContext({ today: (deps.now ?? new Date()).toISOString().slice(0, 10), clinicName: str(p.name), videoLanguage: str(p.language), country: str(p.country), plan: ctx.plan.plan, tier: ctx.plan.tier }) },
  ];
  const toolList = toolParams();
  let calls = 0;
  let corrected = false;

  try {
    for (;;) {
      rounds += 1;
      // Thinking off, effort low: the cheaper setting, and max_tokens is then all answer (a thinking
      // model can spend the whole cap before it writes a word). The model accepts this combination.
      const res = await client.messages.create({ model: ASSISTANT_MODEL, max_tokens: ASSISTANT_MAX_TOKENS, system, tools: toolList, messages, thinking: { type: "disabled" }, output_config: { effort: "low" } });
      usage.input += res.usage?.input_tokens ?? 0;
      usage.output += res.usage?.output_tokens ?? 0;
      usage.cacheRead += res.usage?.cache_read_input_tokens ?? 0;
      usage.cacheWrite += res.usage?.cache_creation_input_tokens ?? 0;

      if (res.stop_reason === "refusal") return done("refused", t.errors.failed);
      const text = textOf(res.content);
      if (res.stop_reason !== "tool_use") {
        // A cut-off reply gets no second chance, so a tool call written into it is not shown either.
        if (res.stop_reason === "max_tokens" || res.stop_reason === "model_context_window_exceeded") return done("truncated", (TOOL_IN_TEXT.test(text) ? "" : text) || (buttons.length ? t.confirmHint : t.errors.failed));
        if (TOOL_IN_TEXT.test(text)) {
          if (corrected || rounds >= ASSISTANT_MAX_ROUNDS) return done("refused", t.errors.failed);
          corrected = true;
          messages.push({ role: "assistant", content: res.content as unknown as Anthropic.ContentBlockParam[] }, { role: "user", content: WRITTEN_CALL });
          continue;
        }
        return done("answered", text || (buttons.length ? t.confirmHint : t.errors.failed));
      }

      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const block of res.content) {
        if (block.type !== "tool_use") continue;
        calls += 1;
        tools.push(block.name);
        const result = (content: string, isError = false): void =>
          void results.push({ type: "tool_result", tool_use_id: block.id, content: content.slice(0, ASSISTANT_MAX_TOOL_RESULT_CHARS), ...(isError ? { is_error: true } : {}) });
        const tool = assistantTool(block.name);
        if (!tool) result("There is no such tool.", true);
        else if (calls > ASSISTANT_MAX_TOOL_CALLS) result("Too many tool calls for one message. Answer with what you have.", true);
        else {
          try {
            if (tool.kind === "read") {
              const r = await runReadTool(ctx, tool, block.input);
              if (!r.ok) result(r.error, true);
              else {
                if (r.button && buttons.length < ASSISTANT_MAX_BUTTONS) buttons.push(r.button);
                result(typeof r.data === "string" ? r.data : JSON.stringify(r.data));
              }
            } else if (buttons.length >= ASSISTANT_MAX_BUTTONS) result("A reply carries at most four buttons. Tell the user to ask for the rest next.", true);
            else {
              // Proposed, never executed: the step runs only when the user taps Confirm.
              const r = await proposeAction(ctx, tool, block.input);
              if (!r.ok) result(r.error, true);
              else {
                buttons.push(r.button);
                // The model is given the button's own words, so what it tells the user is what the button will do.
                result(`NOT DONE YET. A Confirm button for this step is now shown under your reply. It reads: ${JSON.stringify(r.button.label)}. Tell the user what it will do and that it happens when they confirm.`);
              }
            }
          } catch (e) {
            // Ours (a database or code error in a tool), not the provider's: logged as such, and the model carries on.
            console.error("[dentvideo assistant] tool error", JSON.stringify({ tool: block.name, error: (e as Error)?.message ?? String(e) }));
            result("This could not be looked up right now.", true);
          }
        }
      }

      // Out of rounds: answer with what this round said, and keep the buttons that were prepared.
      if (rounds >= ASSISTANT_MAX_ROUNDS) return done("answered", (TOOL_IN_TEXT.test(text) ? "" : text) || (buttons.length ? t.confirmHint : t.errors.failed));
      // The model's turn goes back exactly as it came (thinking blocks included), then the results.
      messages.push({ role: "assistant", content: res.content as unknown as Anthropic.ContentBlockParam[] }, { role: "user", content: results });
    }
  } catch (e) {
    // The provider's failure (HTTP error, timeout, dropped connection) and ours are told apart: they are
    // different alarms, and only a provider failure may have been billed without a usage report.
    if (e instanceof Anthropic.APIError) {
      console.error("[dentvideo assistant] provider error", JSON.stringify({ status: e.status ?? null, name: e.name }));
      return done("provider_error", t.errors.failed);
    }
    console.error("[dentvideo assistant] internal error", JSON.stringify({ name: (e as Error)?.name ?? "Error", error: (e as Error)?.message ?? String(e) }));
    return done("internal_error", t.errors.failed);
  }
}
