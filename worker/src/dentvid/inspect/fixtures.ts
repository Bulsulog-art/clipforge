import fs from "node:fs/promises";
import path from "node:path";
import type { VideoPackage } from "../../dental/week.js";
import type { MessagesApi } from "../../lib/claude-chat.js";
import type { ScenePlan } from "../../remotion/scene-plan.js";
import { inspectConfig, type InspectConfig } from "./config.js";
import type { Evidence, Subject } from "./evidence.js";
import type { Finding } from "./schema.js";

/** Shared by the inspector's tests and its dry run (scripts/inspect-dry-run.ts). No network, no paid call. */

export const NARRATION =
  "Bleeding gums are not normal. They are often the first sign of gum disease. Brush gently twice a day and clean between your teeth. If the bleeding lasts more than a week, book a visit for a check.";

export function plan(over: Partial<ScenePlan> = {}): ScenePlan {
  return {
    title: "Bleeding gums",
    aspect: "9:16",
    theme: "editorial",
    music: "none",
    language: "en",
    scenes: [
      { kind: "hook", text: "Bleeding gums are not normal", seconds: 3 },
      { kind: "statement", text: "Often the first sign of gum disease.", seconds: 4 },
      { kind: "list", heading: "What helps", items: ["Brush gently twice a day", "Clean between your teeth"], seconds: 5 },
      { kind: "cta", text: "Lasts more than a week? Book a check.", seconds: 4 },
    ],
    voiceover: { text: NARRATION, voice: "nova" },
    ...over,
  } as ScenePlan;
}

export const cfgOf = (env: Record<string, string | undefined> = {}): InspectConfig => inspectConfig({ DENTVID_INSPECT: "enforce", ...env });

/** Evidence with `n` frames on disk (1x1 jpegs are enough for the request builder). */
export async function evidence(dir: string, subject: Subject, checks: Finding[] = [], n = 3): Promise<Evidence> {
  await fs.mkdir(dir, { recursive: true });
  const frames = [];
  for (let i = 1; i <= n; i++) {
    const file = path.join(dir, `f${i}-${Math.random().toString(36).slice(2, 8)}.jpg`);
    await fs.writeFile(file, Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z", "base64"));
    frames.push({ index: i, atSec: i * 1.5, scene: Math.min(i, subject.plan.scenes.length) - 1, kind: subject.plan.scenes[Math.min(i, subject.plan.scenes.length) - 1].kind, why: "scene" as const, file, width: 540, height: 960 });
  }
  return { subject, ctx: { clinicName: "Northside Dental", country: "GB", language: "en" }, durationSec: 16, frames, cues: [], heard: null, checks, facts: { durationSec: 16 } };
}

export const finding = (action: Finding["fix"]["action"], problem: string, over: Partial<Finding> = {}): Finding => ({ category: "imagery", severity: "major", problem, fix: { action, instruction: `Fix: ${problem}` }, ...over });

export const reportJson = (framesSeen: number, findings: Finding[] = [], verdict?: "clean" | "not_clean") =>
  JSON.stringify({ verdict: verdict ?? (findings.some((f) => f.severity !== "minor") ? "not_clean" : "clean"), framesSeen, registerChecked: true, findings, summary: findings.length ? "Findings listed." : "Nothing to fix." });

/** A Messages API double: replies in order (the last one repeats), counts calls, keeps the requests. */
export function fakeApi(replies: (string | Error | { stop_reason: string; text?: string } | ((frames: number) => string))[]) {
  const calls: unknown[] = [];
  const api: MessagesApi = {
    messages: {
      create: (async (req: unknown) => {
        calls.push(req);
        const given = replies[Math.min(calls.length - 1, replies.length - 1)];
        // A reply written as a function is told how many frames the request carried.
        const r = typeof given === "function" ? given(((req as { messages: { content: { type: string }[] }[] }).messages[0].content ?? []).filter((b) => b.type === "image").length) : given;
        if (r instanceof Error) throw r;
        const text = typeof r === "string" ? r : (r.text ?? "");
        return {
          id: "msg_test",
          type: "message",
          role: "assistant",
          model: (req as { model: string }).model,
          content: text ? [{ type: "text", text }] : [],
          stop_reason: typeof r === "string" ? "end_turn" : r.stop_reason,
          usage: { input_tokens: 30_000, output_tokens: 3_000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
        };
      }) as never,
    },
  };
  return { api, calls };
}

export const readyPackage = (videoPath: string, p: ScenePlan = plan(), title = "Bleeding gums"): Extract<VideoPackage, { status: "ready" }> =>
  ({
    status: "ready",
    approval: "pending",
    topic: { title, service: "periodontal care" },
    plan: p,
    copy: { caption: "Bleeding gums are worth a check.", hashtags: [] },
    checks: { script: { compliance: { pass: true }, clinical: { pass: true } }, copy: { compliance: { pass: true }, clinical: { pass: true } } },
    videoPath,
  }) as unknown as Extract<VideoPackage, { status: "ready" }>;
