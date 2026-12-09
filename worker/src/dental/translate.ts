import { z } from "zod";
import { agentJson, AGENT_MODEL } from "./llm.js";
import { reviewAccuracy } from "./accuracy.js";
import { finalHashtags, type PostCopy } from "./copywriter.js";
import { addressRule, type ClinicProfile } from "./profile.js";
import { variantRule } from "./locale.js";
import { narratorOf, openaiVoiceFor } from "./voice.js";
import { captionNotice, withCaptionNotice, withoutNotice } from "./mandatory-notice.js";
import { captionProblems, narrationProblems, planText, reviewed, scriptProblems, withSpokenRepairs, type VideoPackage, type WeekDeps } from "./week.js";
import { inspectVideo } from "../steps/qa.js";
import { takeFootage, withShownClips, type FootageFields } from "../remotion/stock.js";
import { dentvidFrame } from "../remotion/resolution.js";
import { takeSources } from "../remotion/sources.js";
import { LIMITS, parseScenePlan, type Scene, type ScenePlan } from "../remotion/scene-plan.js";
import type { Topic } from "./strategist.js";
import { trSpokenRepair } from "./tr-spoken.js";

/**
 * Practice's second language (dentvid/entitlements.ts): a week video the
 * reviewers already passed, made again in the clinic's second language.
 *
 *   translate (text fields only; scenes, timing, photos and clips are kept)
 *     → the same deterministic checks a script gets, in that language
 *     → compliance (hard rules + the clinic COUNTRY's market rules) and
 *       clinical accuracy, exactly as for a new script (week.ts reviewed):
 *       fixes go back to the translator, three rounds in all
 *     → the caption the same way, with the market's required sentence added by code
 *     → narrated with the second language's voice of the clinic's narrator
 *       (female/male), rendered with the same scenes, photos and clips
 *
 * Any failure here concerns this version only: jobs.ts stores the primary
 * videos first and never lets a translation stop them.
 */

/** One text field of a scene plan the viewer reads or hears, with its schema limit. */
type Field = { id: string; text: string; max: number };

/** The texts of a plan the viewer sees or hears, in order, each with an id and its schema maximum. */
export function planFields(plan: Pick<ScenePlan, "title" | "scenes" | "voiceover">): Field[] {
  const out: Field[] = [{ id: "title", text: plan.title, max: 80 }];
  plan.scenes.forEach((s, i) => {
    const f = (key: string, text: string | undefined, max: number) => {
      if (typeof text === "string" && text.trim()) out.push({ id: `s${i}.${key}`, text, max });
    };
    switch (s.kind) {
      case "hook":
        f("text", s.text, LIMITS.hookChars);
        f("sub", s.sub, LIMITS.bodyChars);
        break;
      case "statement":
        f("text", s.text, LIMITS.bodyChars);
        (s.emphasis ?? []).forEach((e, k) => f(`emphasis${k}`, e, 40));
        break;
      case "list":
        f("heading", s.heading, 70);
        s.items.forEach((it, k) => f(`item${k}`, it, 90));
        break;
      case "stat":
        f("value", s.value, 16);
        f("label", s.label, 80);
        f("context", s.context, LIMITS.bodyChars);
        break;
      case "quote":
        f("text", s.text, LIMITS.bodyChars);
        f("attribution", s.attribution, 60);
        break;
      case "compare":
        f("leftLabel", s.left.label, 24);
        f("leftText", s.left.text, 120);
        f("rightLabel", s.right.label, 24);
        f("rightText", s.right.text, 120);
        break;
      case "footage":
        f("caption", s.caption, LIMITS.bodyChars);
        break;
      case "cta":
        f("text", s.text, 90);
        break;
    }
  });
  if (plan.voiceover?.text?.trim()) out.push({ id: "voiceover", text: plan.voiceover.text, max: 1200 });
  return out;
}

/**
 * The plan with its texts replaced by `texts` (by field id). Everything else
 * is kept: scene kinds, seconds, footage queries, the clinic's handle,
 * photos, theme. An id missing from `texts` keeps its original text, which
 * the language checks then send back. A statement's emphasis words are kept
 * only when they still occur in its translated line.
 */
export function applyFields<P extends Pick<ScenePlan, "title" | "scenes" | "voiceover">>(plan: P, texts: Record<string, string>): P {
  const t = (id: string, fallback: string) => {
    const v = texts[id];
    return typeof v === "string" && v.trim() ? v.trim() : fallback;
  };
  const opt = (id: string, v: string | undefined) => (v === undefined ? undefined : t(id, v));
  const scenes = plan.scenes.map((s, i): Scene => {
    const k = (key: string) => `s${i}.${key}`;
    switch (s.kind) {
      case "hook":
        return { ...s, text: t(k("text"), s.text), ...(s.sub !== undefined ? { sub: opt(k("sub"), s.sub) } : {}) };
      case "statement": {
        const text = t(k("text"), s.text);
        const emphasis = (s.emphasis ?? []).map((e, n) => t(k(`emphasis${n}`), e)).filter((e) => text.includes(e));
        const { emphasis: _drop, ...rest } = s;
        return { ...rest, text, ...(emphasis.length ? { emphasis } : {}) };
      }
      case "list":
        return { ...s, heading: t(k("heading"), s.heading), items: s.items.map((it, n) => t(k(`item${n}`), it)) };
      case "stat":
        return {
          ...s,
          value: t(k("value"), s.value),
          label: t(k("label"), s.label),
          ...(s.context !== undefined ? { context: opt(k("context"), s.context) } : {}),
        };
      case "quote":
        return { ...s, text: t(k("text"), s.text), ...(s.attribution !== undefined ? { attribution: opt(k("attribution"), s.attribution) } : {}) };
      case "compare":
        return {
          ...s,
          left: { label: t(k("leftLabel"), s.left.label), text: t(k("leftText"), s.left.text) },
          right: { label: t(k("rightLabel"), s.right.label), text: t(k("rightText"), s.right.text) },
        };
      case "footage":
        return { ...s, ...(s.caption !== undefined ? { caption: opt(k("caption"), s.caption) } : {}) };
      case "cta":
        return { ...s, text: t(k("text"), s.text) };
    }
  });
  return {
    ...plan,
    title: t("title", plan.title),
    scenes,
    ...(plan.voiceover ? { voiceover: { ...plan.voiceover, text: t("voiceover", plan.voiceover.text) } } : {}),
  };
}

/** Texts over their schema limit after translation, phrased as fixes for the translator. */
export function overLimit(fields: Field[], texts: Record<string, string>): string[] {
  return fields
    .filter((f) => typeof texts[f.id] === "string" && [...texts[f.id]].length > f.max)
    .map((f) => `"${f.id}" is ${[...texts[f.id]].length} characters; it must fit in ${f.max} — say the same thing more briefly`);
}

/** Names of the languages, for the translator (the codes the profile stores). */
const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  de: "German",
  es: "Spanish",
  fr: "French",
  it: "Italian",
  pt: "European Portuguese",
  tr: "Turkish",
  ja: "Japanese",
  ar: "Modern Standard Arabic",
  pl: "Polish",
};
export const languageName = (code: string | undefined) => LANGUAGE_NAMES[code ?? ""] ?? code ?? "the language";

const translationSchema = z.object({ texts: z.record(z.string().max(1500)) });
const captionSchema = z.object({ caption: z.string().min(10).max(1500), hashtags: z.array(z.string().min(2).max(40)).min(3).max(12) });

/** The clinic's profile as the second-language version is checked and narrated: same clinic and market, other language. */
export function secondProfile(profile: ClinicProfile, language: string): ClinicProfile {
  // The clinic's own closing line is in its first language: the post kit falls back to ours in this one.
  const { narratorVoiceId: _id, closingLine: _line, secondLanguage: _second, ...rest } = profile;
  // The narrator the clinic chose (its voice pick decides the gender), in this language's own voice.
  return { ...rest, language: language as ClinicProfile["language"], narratorVoice: narratorOf(profile) };
}

function translatorSystem(from: string | undefined, to: ClinicProfile): string {
  return [
    `You translate a finished, already-approved short patient-education video for a dental clinic from ${languageName(from)} into ${languageName(to.language)}.`,
    `- Write it as a native ${languageName(to.language)}-speaking dental team would say it to patients: natural, plain, warm; not word for word, but the SAME content.`,
    "- Add nothing and leave nothing out: no new claims, numbers, promises, prices or offers; keep every hedge (can, may, often) as cautious as the original.",
    `- ${addressRule(to)}`,
    `- The clinic is in ${to.country}: keep within that country's health-advertising rules (information only; no guarantees, superlatives or steering to book).`,
    // The language as it is spoken where the clinic is (KM-87: a US clinic's Spanish, not Spain's).
    ...(variantRule(to) ? [`- ${variantRule(to)}`] : []),
    "- Use the standard dental terms of the language. Keep the clinic's name and handle exactly as written.",
    "- Every text must fit in its character limit. Keep each line short enough to read on a phone.",
    '- Reply with JSON only: { "texts": { "<id>": "<translation>", ... } } with exactly the ids you were given.',
  ].join("\n");
}

/**
 * The second-language version of one ready week video. Resolves to a ready
 * package (rendered when deps.render is set) or a rejected one with the
 * reviewers' reasons; throws on a technical failure (the caller records it).
 */
export async function produceTranslation(
  deps: WeekDeps,
  profile: ClinicProfile,
  language: string,
  source: { topic: Topic; plan: ScenePlan & Pick<FootageFields, "footageIds">; copy: PostCopy },
): Promise<VideoPackage> {
  const to = secondProfile(profile, language);
  const topic = source.topic;
  const fields = planFields(source.plan);
  const listed = (fs: Field[]) => fs.map((f) => ({ id: f.id, maxChars: f.max, text: f.text }));

  const script = await reviewed<ScenePlan & Pick<FootageFields, "footageIds">>(
    deps,
    "translation",
    topic,
    async (fixes, previous) => {
      const user = [
        `Translate these texts into ${languageName(language)}:`,
        JSON.stringify(listed(fields)),
        ...(previous && fixes.length
          ? [
              "Your previous translation is below. Change ONLY what is needed to fix these points:",
              ...fixes.map((f) => `- ${f}`),
              JSON.stringify(planFields(previous).map((f) => ({ id: f.id, text: f.text }))),
            ]
          : []),
      ].join("\n");
      const { texts } = await agentJson(deps.client, { system: translatorSystem(profile.language, to), user, schema: translationSchema, temperature: 0.3, model: AGENT_MODEL });
      const long = overLimit(fields, texts);
      // Over a limit: kept as the original text so the plan still parses; the check below asks again.
      const fitted = Object.fromEntries(Object.entries(texts).filter(([id]) => !long.some((l) => l.startsWith(`"${id}"`))));
      // Turkish as the second language gets the same code repairs as a Turkish script (KM-175, KM-176, KM-179).
      const plan = withSpokenRepairs(applyFields(source.plan, fitted), to.language);
      return Object.assign(plan, { __long: long }) as typeof plan;
    },
    planText,
    (plan) => reviewAccuracy(deps.client, to, topic, { script: planText(plan) }),
    to,
    (plan) => {
      const long = (plan as { __long?: string[] }).__long ?? [];
      const invalid = (() => {
        try {
          parseScenePlan(stripInternal(plan));
          return [];
        } catch (e) {
          return [`the plan is not valid after translation: ${(e as Error).message.slice(0, 200)}`];
        }
      })();
      // The script's own checks in the new language; the topic drift check is left out (the topic is in the first language).
      return [...long, ...invalid, ...narrationProblems(plan, to.language), ...scriptProblems(plan, to)];
    },
  );
  if (!script.ok) return { status: "rejected", topic, stage: "script", reasons: script.rejected };
  const translated = stripInternal(script.value);

  // The caption: translated without the market's required sentence (added again by code, word for word).
  const notice = captionNotice(profile.country);
  const body = notice ? withoutNotice(source.copy.caption, notice) : source.copy.caption;
  const facts = planText(translated);
  const post = await reviewed<PostCopy>(
    deps,
    "translation copy",
    topic,
    async (fixes, previous) => {
      const user = [
        `Translate this Instagram/TikTok caption and its hashtags into ${languageName(language)}. Hashtags: natural ones people search in that language, no spaces, each starting with #.`,
        JSON.stringify({ caption: body, hashtags: source.copy.hashtags }),
        `The video it goes under says: ${facts}`,
        ...(previous && fixes.length ? ["Your previous version is below. Fix ONLY these points:", ...fixes.map((f) => `- ${f}`), JSON.stringify(previous)] : []),
        'Reply with JSON only: { "caption": "...", "hashtags": ["#...", ...] }',
      ].join("\n");
      const c = await agentJson(deps.client, { system: translatorSystem(profile.language, to), user, schema: captionSchema, temperature: 0.3, model: AGENT_MODEL });
      // KM-176: the same code repair as the first language's caption (week.ts).
      return { caption: trSpokenRepair(c.caption.trim(), to.language, { semicolon: "caption" }), hashtags: finalHashtags(c.hashtags, to) };
    },
    (c) => `${c.caption}\n${c.hashtags.join(" ")}`,
    (c) => reviewAccuracy(deps.client, to, topic, { script: facts, caption: c.caption }),
    to,
    (c) => captionProblems(c.caption, translated.voiceover?.text, to.country, to),
  );
  if (!post.ok) return { status: "rejected", topic, stage: "copy", reasons: post.rejected };

  const plan: ScenePlan & Pick<FootageFields, "footageIds"> = {
    ...translated,
    language: to.language,
    ...(translated.voiceover ? { voiceover: { ...translated.voiceover, voice: openaiVoiceFor(to.language, narratorOf(to)) } } : {}),
  };
  // Painted in the clinic's colours exactly as its week video (week.ts produceVideo): the stored plan
  // carries no brand colour (the week adds it at render time), so a version rendered from it came out
  // on the light default look with the default accent, next to a video in the clinic's teal (KM-91).
  const toRender: typeof plan = profile.brandColor ? { ...plan, brandColor: profile.brandColor, ...(profile.brandAccent ? { brandAccent: profile.brandAccent } : {}) } : plan;
  // The same clips as the first-language video (its footageIds), so the two versions match.
  const videoPath = deps.render ? await deps.render(toRender, topic) : undefined;
  const stored = withShownClips(plan, takeFootage(videoPath));
  // At least 2K, and no picture drawn larger than its pixels (remotion/resolution.ts, KM-192).
  const qa = videoPath
    ? await inspectVideo(videoPath, { ...dentvidFrame(toRender), minSec: 8, maxSec: 90, expectAudio: true, sharp: { sources: takeSources(videoPath) } }).catch(() => undefined)
    : undefined;
  return {
    status: "ready",
    approval: "pending",
    topic,
    plan: stored,
    copy: { ...post.value, caption: withCaptionNotice(post.value.caption, profile.country) },
    checks: { script: script.checks, copy: post.checks },
    videoPath,
    qa,
  };
}

/** The plan without the translator's bookkeeping field. */
function stripInternal<P extends object>(plan: P): P {
  const { __long: _l, ...rest } = plan as P & { __long?: unknown };
  return rest as P;
}
