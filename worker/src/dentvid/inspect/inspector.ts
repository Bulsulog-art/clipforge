import fs from "node:fs/promises";
import type Anthropic from "@anthropic-ai/sdk";
import { ClaudeStopError, extractJson, JSON_INSTRUCTION, logUsage, type MessagesApi } from "../../lib/claude-chat.js";
import { assertModelAllowed } from "../../lib/model-policy.js";
import { withoutFootageFields } from "../../remotion/stock.js";
import type { InspectConfig } from "./config.js";
import { callUsd } from "./cost.js";
import type { Evidence } from "./evidence.js";
import { KNOWN_MISTAKES_REGISTER } from "./register.js";
import { ACTIONS, CATEGORIES, isBlocking, parseReport, type Finding } from "./schema.js";

/**
 * The model half of the inspector: Claude (the reviewers' model, high effort)
 * looks at the frames, the narration as heard, the plan and the measurements
 * of one rendered video and returns findings.
 *
 * It talks to the Messages API directly rather than through the
 * chat-completions adapter (lib/claude-chat.ts), which carries text only;
 * the model policy, the stop-reason handling and the usage log are the
 * adapter's own.
 */

const lang2 = (l: string | undefined) => (l ?? "").toLowerCase().slice(0, 2);

/** The register as the prompt shows it: every row's id and why; the example too for rows about this language or every language. */
export function registerDigest(language: string | undefined): string {
  const l = lang2(language);
  return KNOWN_MISTAKES_REGISTER.map((r) => {
    const mine = /\ball\b/i.test(r.lang) || (!!l && new RegExp(`\\b${l}\\b`, "i").test(r.lang));
    return `${r.id} [${r.lang.split(" (")[0]}] ${r.why}${mine ? ` (seen: ${r.example})` : ""}`;
  }).join("\n");
}

export const SYSTEM_INTRO = `Video inspector for DentVideo. You are the last check before a dental clinic's dentist sees a short patient-education video made for their practice. The dentist posts it under the clinic's own name, so the bar is: would this dentist be proud to post it exactly as it is? A video with a defect must not reach the clinic, and a video without one must not be held back, because a held video costs the clinic one of its five videos that week.

You are shown, for one rendered video: frames taken from the finished file (one in each scene after its text has settled, then one about every 1.5 seconds, and the last frame), the render plan (the scenes with their on-screen text and timings, the narration script, the clinic and its market), the narration as a local transcriber heard it in the finished audio, the measurements and pattern checks the pipeline ran, and the register of every mistake seen in earlier renders.

What to look for, by category:
- text: on-screen text cut off at an edge, overlapping other text or the logo, too small or too low in contrast to read on a phone, a typo, a word in the wrong language, text that differs from the plan.
- caption: on-screen cards that do not match what the voice is saying at that moment (use the cue times and the scene times).
- imagery: a photo or clip that is wrong for the topic, not dental, or unsafe: the wrong body part, blood or an open wound, another company's logo or product name, a recognisable person who reads as a patient, anything that looks like a before/after result.
- logo: the clinic's logo missing when the clinic has one, stretched, cropped or unreadable; colours that are not the clinic's.
- frames: an empty, black, frozen or visibly broken frame; a scene with nothing on it.
- claims: an on-screen or spoken claim that breaks the health-advertising rules of the clinic's market (a promise of a result, a guarantee, a superlative, a price or offer, a testimonial, urgency to book, a comparison with other clinics) or that is clinically wrong.
- script: read the narration and the on-screen text as a native speaker of the video's language: an awkward or unnatural sentence, a grammar error, a sentence that reads as translated, a wrong fact.
- audio: narration problems the transcript or the measurements show (wrong or missing words, the wrong language). The pattern checks already measured loudness, silences, clipping and speech rate; do not repeat a finding listed under "Checks already run", and do not guess at sound you cannot hear.
- polish: anything else that would make the dentist not proud to post it.

Go through the known-mistakes register below and check the video against every row that could apply to it; when a finding is an instance of a row, give its id in knownMistake.

Severity: "blocker" for something that must never be posted (a false or non-compliant claim, an unsafe image, the wrong language, unreadable text), "major" for a defect a dentist would notice and not want posted, "minor" for a note that does not justify holding the video. Only blocker and major findings hold a video. Report what you can see or read in the evidence; where the evidence does not show a problem, there is no finding.

For every finding choose the fix the pipeline can make:
- repick_clip: another stock clip for that footage scene.
- repick_photo: other library photos behind the cards.
- retime: fit the cards to the narration's pauses again.
- rewrite: send the text back to the writer; the compliance and clinical reviewers check the new version. Write the instruction as what to change, in English, in at most 250 characters, quoting the text.
- revoice: make the narration again from the same script.
- rerender: render the same plan again (a one-off render glitch).
- none: nothing automatic can fix it; the video is held for a person.

Reply with one JSON object:
{"verdict": "clean" | "not_clean", "framesSeen": <number of frames you were shown>, "registerChecked": true, "summary": "<one sentence>", "findings": [{"category": ${CATEGORIES.map((c) => `"${c}"`).join(" | ")}, "severity": "blocker" | "major" | "minor", "scene": <0-based scene index or null>, "atSec": <seconds or null>, "problem": "<what is wrong, quoting the text or naming the frame>", "knownMistake": "KM-<n>" or null, "fix": {"action": ${ACTIONS.map((c) => `"${c}"`).join(" | ")}, "instruction": "<what to do>"}}]}
"verdict" is "clean" only when there is no blocker or major finding.`;

export function systemPrompt(language: string | undefined): string {
  return `${SYSTEM_INTRO}\n\nKnown-mistakes register (docs/KNOWN_MISTAKES.md), ${KNOWN_MISTAKES_REGISTER.length} rows:\n${registerDigest(language)}`;
}

/** The text part of the request: plan, transcript, measurements. */
export function evidenceText(e: Evidence): string {
  const { plan } = e.subject;
  const starts: number[] = [];
  let acc = 0;
  for (const s of plan.scenes) {
    starts.push(acc);
    acc += s.seconds;
  }
  const scenes = (withoutFootageFields(plan).scenes as (typeof plan.scenes)).map((s, i) => ({ scene: i, from: Math.round(starts[i] * 10) / 10, to: Math.round((starts[i] + s.seconds) * 10) / 10, ...s }));
  return [
    `Clinic: ${e.ctx.clinicName ?? plan.clinic ?? "unknown"} | market: ${e.ctx.country ?? "unknown"} | language: ${plan.language ?? e.ctx.language ?? "unknown"} | logo: ${e.ctx.hasLogo === undefined ? "unknown" : e.ctx.hasLogo ? "the clinic has a logo; it should be in the top corner and on the sign-off" : "the clinic has no logo; its name is shown instead"}${e.ctx.brandColor ?? plan.brandColor ? ` | brand colour: ${e.ctx.brandColor ?? plan.brandColor}` : ""}`,
    e.ctx.topic ? `Topic: ${e.ctx.topic.title ?? ""}${e.ctx.topic.service ? ` (service: ${e.ctx.topic.service})` : ""}` : "",
    `Render plan (scene times in seconds):\n${JSON.stringify({ aspect: plan.aspect, theme: plan.theme, backgrounds: plan.backgrounds ?? [], disclaimer: plan.disclaimer ?? null, scenes })}`,
    `Approved narration script:\n${plan.voiceover?.text ?? "(none)"}`,
    e.cues.length ? `Narration cues as timed from the audio's pauses:\n${e.cues.map((c) => `${c.start.toFixed(1)}-${c.end.toFixed(1)} ${c.text.replace(/\s+/g, " ")}`).join("\n")}` : "",
    e.heard
      ? `Narration as heard in the finished audio (local transcription, may misspell names):\n${e.heard.text.trim()}`
      : "Narration as heard: no transcript is available.",
    e.ctx.caption ? `Post caption (already reviewed, for context):\n${e.ctx.caption}` : "",
    `Measurements: ${JSON.stringify(e.facts)}`,
    `Checks already run (deterministic): ${e.checks.length ? `\n${e.checks.map((c) => `- [${c.category}/${c.severity}] ${c.problem}`).join("\n")}` : "none found a problem."}`,
    `Frames: ${e.frames.length}, in order. Each is labelled with its time and scene.`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** The Messages API request for one inspection. Exported for tests. */
export async function inspectionRequest(e: Evidence, cfg: InspectConfig): Promise<Anthropic.MessageCreateParamsNonStreaming> {
  const content: Anthropic.ContentBlockParam[] = [{ type: "text", text: evidenceText(e) }];
  for (const f of e.frames) {
    content.push({ type: "text", text: `Frame ${f.index} of ${e.frames.length}: ${f.atSec.toFixed(1)} s, scene ${f.scene} (${f.kind})${f.why === "end" ? ", last frame" : ""}` });
    content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: (await fs.readFile(f.file)).toString("base64") } });
  }
  return {
    model: assertModelAllowed(cfg.model),
    max_tokens: 16_000,
    // The same prompt serves a clinic's whole week; renders sit between its videos, so the entry lives an hour.
    system: [{ type: "text", text: `${systemPrompt(e.subject.plan.language ?? e.ctx.language)}\n\n${JSON_INSTRUCTION}`, cache_control: { type: "ephemeral", ttl: "1h" } }],
    messages: [{ role: "user", content }],
    output_config: { effort: cfg.effort },
  };
}

export type Inspection = {
  /** True only when the model answered, the answer parsed, and nothing blocking was found by it or by the checks. */
  clean: boolean;
  /** Model findings and check findings together. */
  findings: Finding[];
  /** Set when the inspection itself did not work: the video is then unchecked, which is not clean. */
  error?: string;
  usd: number;
  summary?: string;
};

/**
 * One inspection. Never throws: a refused or cut-off reply, an API error or
 * a reply that does not parse come back as `error` with clean=false.
 */
export async function inspectWithClaude(api: MessagesApi, e: Evidence, cfg: InspectConfig): Promise<Inspection> {
  const checks = e.checks;
  const fail = (error: string, usd = 0): Inspection => ({ clean: false, findings: checks, error, usd });
  if (!cfg.anthropicAllowed) return fail("the inspector is Claude-only and text is switched away from Anthropic (LLM_PROVIDER=openai): not inspected");
  if (!e.frames.length) return fail("no frames could be read from the video");
  let req: Anthropic.MessageCreateParamsNonStreaming;
  try {
    req = await inspectionRequest(e, cfg);
  } catch (err) {
    return fail(`the inspection could not be prepared: ${(err as Error).message}`);
  }
  let msg: Anthropic.Message;
  try {
    msg = await api.messages.create(req);
  } catch (err) {
    return fail(`the inspector could not be reached: ${(err as Error).message.slice(0, 200)}`);
  }
  const usd = msg.usage ? callUsd(req.model, msg.usage) : 0;
  try {
    logUsage(req, msg);
  } catch {
    // A log line must never cost the answer.
  }
  if (msg.stop_reason === "refusal") return fail(new ClaudeStopError("refusal", req.model).message, usd);
  if (msg.stop_reason === "max_tokens") return fail(new ClaudeStopError("max_tokens", req.model).message, usd);
  const text = msg.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  if (!text.trim()) return fail("the inspector returned no text", usd);
  const parsed = parseReport(extractJson(text), e.frames.length);
  if (!parsed.ok) return fail(parsed.error, usd);
  const model: Finding[] = parsed.report.findings.map((f) => ({ ...f, source: "model" as const }));
  const findings = [...checks, ...model];
  return { clean: parsed.report.verdict === "clean" && !findings.some(isBlocking), findings, usd, summary: parsed.report.summary };
}
