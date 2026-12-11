import type OpenAI from "openai";
import { parseScenePlan, ScenePlanError, LIMITS, CLIPFORGE_THEMES } from "./scene-plan.js";
import { normalisePlanShape } from "./normalise-plan.js";
import { modelParams } from "../lib/model-params.js";
import { clipforgeModel, textClient } from "../lib/text-llm.js";
import { cacheHint } from "../lib/claude-chat.js";
import type { ScenePlan } from "./scene-plan.js";

/**
 * Turns "make me a video about morning routines" into a scene plan.
 *
 * The model is given the format catalogue and a hard schema, then its output
 * is validated by the same parser the renderer trusts. When validation fails
 * the error is handed back once and only once: a single repair round fixes
 * almost every real failure (a missing field, a scene one second too long),
 * and looping further mostly burns money watching a model fail the same way
 * repeatedly.
 *
 * If the second attempt also fails we surface the plain-language message from
 * the validator rather than retrying forever. A person waiting on a video
 * would rather be told to rephrase after ten seconds than watch a spinner for
 * a minute and get the same answer.
 */

/**
 * The default planner (ClipForge's prompt-to-video): the provider's small
 * model, claude-haiku-5-5 on Claude, gpt-4o-mini on OpenAI (lib/text-llm.ts).
 * DentVideo passes its own writer model.
 */
export const PLAN_MODEL = clipforgeModel();

/** Roughly what a scene plan costs to produce, for the cost model. */
export const PLAN_COST_USD = 0.005;

/**
 * The longest request text (characters) the planner sends, whoever calls it. A backstop, not the
 * product limit: ClipForge's prompt-to-video takes 500 characters (POST /api/generate, checked again
 * in generate.ts before any credit is taken), and DentVideo's longest possible brief (a change
 * request on a 20-scene plan, the previous draft and a reviewer's fixes) measured about 91,000
 * characters on 2026-12-03, 14,000-21,000 in practice. A stored 500 KB prompt reached this call
 * (security round 2026-12-03, as reviewed); nothing over the limit reaches the model now.
 */
export const PLAN_PROMPT_MAX_CHARS = 120_000;

const SYSTEM_PROMPT = `You write scene plans for short vertical videos. You return JSON only — no prose, no markdown fences.

You do NOT control layout, colour, fonts, animation or timing curves. Those are handled by the renderer. You control what is said, in what order, and for how long.

SCENE KINDS

Every scene object carries its kind in a field literally named "kind". For example:

  { "kind": "hook", "text": "Nobody tells you this about mornings", "seconds": 3 }

Use exactly these values. Do not invent kinds, and do not rename the field.

hook       — the opening line. Must earn the next three seconds. { text, sub?, seconds }
statement  — one idea, large. { text, emphasis?: string[], seconds }
list       — a heading and 2-6 items. { heading, items[], seconds }
stat       — one number and what it means. { value, label, context?, seconds }
quote      — a quotation. { text, attribution?, seconds }
compare    — two sides read at a glance. { left:{label,text}, right:{label,text}, seconds }
footage    — real video. { source, caption?, seconds }
             source is either { type:"stock", query } with a 2-4 word visual search,
             or { type:"user", assetIndex } referring to a clip the user uploaded.
cta        — the close. { text, handle?, seconds }

RULES

- Open with a hook. Always.
- 4 to 8 scenes is the range that works. Fewer feels thin, more feels like a slideshow.
- Every scene needs "seconds": ${LIMITS.sceneSeconds.min}-${LIMITS.sceneSeconds.max}. Total must land between ${LIMITS.totalSeconds.min} and ${LIMITS.totalSeconds.max}.
- Budget by reading speed: about 0.4s per word, never under 1.5s for anything with text.
- Vary the kinds. Three statements in a row is a wall.
- Write for the ear and the thumb: short sentences, concrete nouns, no throat-clearing.
- Never invent statistics. Use a stat scene only when the user supplied the number or it is common knowledge.
- theme: one of ${CLIPFORGE_THEMES.join(", ")}. Pick for subject, not novelty — midnight for most, editorial for considered or literary subjects, mono for blunt statements, candy for playful, sunrise for warm and personal.
- aspect: "9:16" unless the user asks otherwise.
- voiceover is optional. Include it only if narration adds something the type does not already say.
- music: exactly one of "none", "calm", "uplifting", "tense", "playful". Nothing else — not a description.

Return exactly: { title, aspect, theme, music, scenes: [...], voiceover? }

Every entry in "scenes" must have "kind" and "seconds".`;

export type PlanRequest = {
  /** What the person typed. */
  prompt: string;
  /** How many clips they attached. Zero means no user footage may be referenced. */
  userAssetCount?: number;
  /** Short descriptions of those clips, so the model can place them sensibly. */
  userAssetDescriptions?: string[];
  /** Overrides the model's choice when the user picked one in the UI. */
  aspect?: ScenePlan["aspect"];
  theme?: ScenePlan["theme"];
  /** Model to plan with; defaults to PLAN_MODEL. DentVideo passes its writer model. */
  model?: string;
  /**
   * ClipForge: whether the person chose (and pays for) narration, and its
   * length cap in characters. Absent (DentVideo): the model decides, as before.
   */
  narration?: { on: boolean; maxChars: number };
  /**
   * The leading part of `prompt` that repeats across calls (DentVideo: a
   * clinic's script-brief rules, the same for every video of its week). On
   * Claude it is cached as its own block; the text sent does not change.
   */
  cachedPrefix?: string;
};

export type PlanResult = {
  plan: ScenePlan;
  /** True when the first attempt failed validation and the repair round saved it. */
  repaired: boolean;
};

function userMessage(req: PlanRequest): string {
  const parts = [`Make a video about: ${req.prompt}`];

  const count = req.userAssetCount ?? 0;
  if (count > 0) {
    const described = (req.userAssetDescriptions ?? [])
      .slice(0, count)
      .map((d, i) => `  assetIndex ${i}: ${d}`)
      .join("\n");
    parts.push(
      `The user attached ${count} clip${count === 1 ? "" : "s"}. Use them with footage scenes ` +
        `({ type:"user", assetIndex }). Valid indexes are 0 to ${count - 1}.` +
        (described ? `\n${described}` : ""),
    );
  } else {
    parts.push(
      `The user attached no clips, so you may NOT use { type:"user" }. Build the video from ` +
        `text scenes, and stock footage only where a real shot genuinely helps.`,
    );
  }

  if (req.narration) {
    parts.push(
      req.narration.on
        ? `Include a voiceover. Its text must be at most ${req.narration.maxChars} characters in total: short, spoken sentences.`
        : `Do not include a voiceover. The video carries itself on type and music.`,
    );
  }
  if (req.aspect) parts.push(`aspect must be "${req.aspect}".`);
  if (req.theme) parts.push(`theme must be "${req.theme}".`);
  return parts.join("\n\n");
}

export async function planFromPrompt(
  req: PlanRequest,
  client: OpenAI = textClient(),
): Promise<PlanResult> {
  const assets = req.userAssetCount ?? 0;

  // Hard size backstop, before any model call (PLAN_PROMPT_MAX_CHARS).
  const request = typeof req.prompt === "string" ? userMessage(req) : "";
  if (!request || request.length > PLAN_PROMPT_MAX_CHARS) {
    throw new ScenePlanError(
      `planner request of ${request.length} characters refused (limit ${PLAN_PROMPT_MAX_CHARS})`,
      "That description is too long to make a video from. Shorten it and try again.",
    );
  }

  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: request },
  ];

  const model = req.model ?? PLAN_MODEL;
  // userMessage() starts with "Make a video about: " + prompt, so the stable part is that plus the prefix.
  const userPrefix = req.cachedPrefix && typeof req.prompt === "string" && req.prompt.startsWith(req.cachedPrefix) ? `Make a video about: ${req.cachedPrefix}` : undefined;
  const first = await complete(client, messages, model, userPrefix);
  try {
    return { plan: offeredTheme(parseScenePlan(first.parsed, assets), req.theme), repaired: false };
  } catch (firstError) {
    if (!(firstError instanceof ScenePlanError)) throw firstError;

    // One repair round. The validator's message names the exact path and rule
    // that failed, which is far more actionable than "try again".
    messages.push({ role: "assistant", content: first.raw });
    messages.push({
      role: "user",
      content:
        `That was rejected: ${firstError.message}\n\n` +
        `Return the corrected JSON. Change only what is needed to satisfy the rule.`,
    });

    const second = await complete(client, messages, model, userPrefix);
    // A second failure is surfaced as-is; the caller shows userMessage.
    return { plan: offeredTheme(parseScenePlan(second.parsed, assets), req.theme), repaired: true };
  }
}

/**
 * DentVideo's "clinical" look is used only when the caller asked for it: a plan
 * that picked it unasked (a ClipForge video) goes back to the default theme,
 * since that look draws from the dental photo library.
 */
export function offeredTheme(plan: ScenePlan, requested: ScenePlan["theme"] | undefined): ScenePlan {
  return plan.theme === "clinical" && requested !== "clinical" ? { ...plan, theme: "midnight" } : plan;
}

async function complete(
  client: OpenAI,
  messages: OpenAI.Chat.ChatCompletionMessageParam[],
  model: string = PLAN_MODEL,
  userPrefix?: string,
): Promise<{ raw: string; parsed: unknown }> {
  const response = await client.chat.completions.create({
    model,
    // Warm enough for the writing to have a pulse, cool enough that the
    // structure stays put. Above ~0.9 the model starts inventing scene kinds.
    ...modelParams(model, 0.7),
    response_format: { type: "json_object" },
    // max_completion_tokens, not max_tokens: the reasoning models reject the latter.
    // On Claude the adapter raises it to leave room for thinking (lib/claude-chat.ts).
    max_completion_tokens: 1600,
    // The prefix (a clinic's rules) repeats for every video of its week, which can run past
    // five minutes between two videos: one-hour entries, the system prompt's included.
    ...(userPrefix ? cacheHint(model, { userPrefix, ttl: "1h" }) : {}),
    messages,
  });

  const raw = response.choices[0]?.message?.content ?? "";
  if (!raw.trim()) {
    throw new ScenePlanError(
      "model returned an empty completion",
      "We couldn't come up with anything for that. Try describing it differently.",
    );
  }

  try {
    // Translated before it is judged: a model that wrote `type` or `outro`
    // meant the right scene, and failing it there costs a whole repair round.
    return { raw, parsed: normalisePlanShape(JSON.parse(raw)) };
  } catch {
    throw new ScenePlanError(
      `model returned unparseable json: ${raw.slice(0, 200)}`,
      "We couldn't come up with anything for that. Try describing it differently.",
    );
  }
}
