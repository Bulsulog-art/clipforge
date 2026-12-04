import type OpenAI from "openai";
import { z } from "zod";
import { agentJson } from "./llm.js";
import { addressRule, type ClinicProfile } from "./profile.js";
import { marketRules } from "./locale.js";
import type { Topic } from "./strategist.js";
import { clipforgeModel } from "../lib/text-llm.js";
import { scanHardRules, scanMarketRules } from "./hard-rules.js";
import { knownMistakeFix, scanKnownMistakes } from "./known-mistakes.js";
import { scanWorkerKnownMistakes } from "./known-mistakes-worker.js";
import { trSteering } from "./closing-line.js";
import { numbersInText } from "./number-words.js";

/**
 * The shoot card: a one-screen brief a dentist can film from in five minutes
 * on a phone. Patients trust a clinic they have seen and heard; generated
 * slides do not build that. The card is how the clinic's own face gets into
 * the content without the dentist having to plan anything — they read it,
 * press record, and the clip pipeline does the rest.
 *
 * Since 2026-12-04 (elite pipeline, design §1.6) the card is DERIVED from the
 * approved script, on the small model, instead of written from the topic and
 * reviewed again by both Sonnet reviewers (three calls, about a third of a
 * video's text cost). Everything on it must already be in the approved
 * script, which passed both reviews; the deterministic net below is what
 * makes skipping the second review safe: a number, a medication or a product
 * the script does not have, a hard compliance rule, a known mistake, or a
 * Turkish closing that steers to the clinic sends it back once, and a card
 * that still fails is left out (the video never depends on it, KM-140).
 */

export const shootCardSchema = z.object({
  opening: z.string().min(3).max(140),
  points: z.array(z.string().min(3).max(200)).min(2).max(5),
  closing: z.string().min(3).max(140),
  avoid: z.array(z.string().min(3).max(140)).max(5).default([]),
  setup: z.array(z.string().min(3).max(140)).min(1).max(4),
  minutes: z.number().min(1).max(10),
});
export type ShootCard = z.infer<typeof shootCardSchema>;

/** What the dentist will say: the lines the net checks. */
export function shootCardText(c: ShootCard): string {
  return [c.opening, ...c.points, c.closing].join("\n");
}

/** The small model on Claude (Haiku), the mocked client's on openai. */
export const SHOOT_CARD_MODEL = clipforgeModel();

/** The system prompt: the same for every clinic of a market (cacheable), no clinic name. */
export function shootCardSystem(country: string): string {
  const tr = country.toUpperCase() === "TR";
  return `You turn an approved video script into a filming card for the dentist, who will record a short talking-to-camera version of the same video on a phone.
Everything in the script's language. Plain, spoken sentences the dentist can say naturally, not a script to read word for word.
The script was checked by a clinical and a compliance reviewer; the card is not checked again, so:
- Use ONLY what the script says. No new facts, numbers, durations, medications, products, brands or claims; keep every hedge ("usually", "for most people") the script has.
- opening: the first sentence to say, built on the script's hook.
- points: 2-5 talking points in the script's order, each one idea from the script.
- closing: ${
    tr
      ? `the script's own closing idea, as one sentence: the concrete tip, never "randevu alın/planlayın", "bize yazın/ulaşın/sorun" or "kliniğimiz" (Türkiye, RG 33075: information only).`
      : "the script's own closing idea, as one calm sentence (no prices, offers, guarantees or urgency)."
  }${marketRules(country) ? `\n- ${marketRules(country)}` : ""}
- avoid: 1-5 things NOT to say on camera for this topic (promises, prices, naming patients, anything the script left out).
- setup: 1-4 practical filming tips (vertical, eye level, quiet room, window light).
- minutes: suggested length, usually 1-3.
Return JSON: { "opening", "points": [], "closing", "avoid": [], "setup": [], "minutes" }`;
}

export function shootCardBrief(profile: Pick<ClinicProfile, "language" | "tone" | "address">, topic: Pick<Topic, "title" | "hook">, script: string, fixes: string[] = []): string {
  return (
    `Language: ${profile.language}. Tone: ${profile.tone}. ${addressRule(profile as ClinicProfile)}\n` +
    `Video: ${topic.title}. Hook: ${topic.hook}\n` +
    `The approved script (screen text and narration):\n${script}` +
    (fixes.length ? `\nYour previous card was sent back: ${fixes.join(" | ")}` : "")
  );
}

export async function deriveShootCard(client: OpenAI, profile: ClinicProfile, topic: Topic, script: string, fixes: string[] = []): Promise<ShootCard> {
  return agentJson(client, {
    model: SHOOT_CARD_MODEL,
    system: shootCardSystem(profile.country),
    user: shootCardBrief(profile, topic, script, fixes),
    schema: shootCardSchema,
    temperature: 0.4,
  });
}

/**
 * Medications, active ingredients and product brands a card could add
 * (stems, any of the ten languages). A card that names one the approved
 * script does not is sent back: the reviewers never saw it.
 */
const ADDED_TERMS: readonly RegExp[] = [
  /ibuprof/iu, /paracetam|parasetam|acetaminoph|asetaminof|paracétam/iu, /aspirin|aspiryn/iu, /naproks|naprox/iu, /diclofen|diklofen/iu, /metamizol|novalgin/iu,
  /antibiyoti|antibiot|antybiot|antibiót/iu, /amoxi|amoksi/iu, /klorheksidin|chlorhexid|clorhexid|clorexid|chlorheksyd/iu, /benzokain|benzocain/iu, /lidokain|lidocain/iu,
  /\b(?:advil|tylenol|nurofen|parol|majezik|arveles|dolorex|minoset|sensodyne|listerine|elmex|meridol|colgate|oral-?b|sonicare|waterpik|parodontax|corsodyl|invisalign)\b/iu,
];

/**
 * The deterministic net (KM-140): the card says nothing the approved script
 * did not, and nothing a hard rule, a known mistake or the Turkish closing
 * rule forbids. Each problem is a fix for the one retry.
 */
export function shootCardProblems(card: ShootCard, script: string, profile: Pick<ClinicProfile, "language" | "country">): string[] {
  const text = shootCardText(card);
  const out: string[] = [];
  const allowed = new Set(numbersInText(script, profile.language));
  const added = [...new Set(numbersInText(text, profile.language).filter((n) => !allowed.has(n)))];
  if (added.length) out.push(`the number${added.length > 1 ? "s" : ""} ${added.join(", ")} ${added.length > 1 ? "are" : "is"} not in the approved script — use only the script's numbers, or none`);
  for (const re of ADDED_TERMS) {
    // The whole word, for the fix ("ibuprofen", not the stem).
    const m = re.test(text) ? text.match(new RegExp(`[\\p{L}-]*(?:${re.source})[\\p{L}-]*`, "iu")) : null;
    if (m && !re.test(script)) out.push(`"${m[0]}" is not in the approved script — no medication, ingredient or brand the script does not name`);
  }
  for (const h of [...scanHardRules(text), ...scanMarketRules(text, profile.country)]) out.push(`"${h.match}": ${h.why}`);
  for (const k of scanKnownMistakes({ caption: text }, profile.language)) out.push(knownMistakeFix(k));
  for (const k of scanWorkerKnownMistakes({ narration: text }, profile.language, script, profile.country)) out.push(knownMistakeFix(k));
  if ((profile.country ?? "").toUpperCase() === "TR") {
    const s = trSteering(text);
    if (s) out.push(`"${s}" steers the viewer to book or to the clinic — RG 33075 allows information only`);
  }
  return [...new Set(out)];
}

/**
 * Derive the card, check it, one retry with the findings, then give up
 * without failing the video. Returns undefined when no card passes.
 */
export async function shootCardFromScript(
  client: OpenAI,
  profile: ClinicProfile,
  topic: Topic,
  script: string,
  log?: (msg: string, extra?: Record<string, unknown>) => void,
): Promise<ShootCard | undefined> {
  let fixes: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const card = await deriveShootCard(client, profile, topic, script, fixes).catch((e: Error) => {
      log?.("shoot card failed", { topic: topic.title, attempt, error: e.message });
      return undefined;
    });
    if (!card) return undefined;
    fixes = shootCardProblems(card, script, profile);
    log?.("shoot card check", { topic: topic.title, attempt, problems: fixes });
    if (!fixes.length) return card;
  }
  return undefined;
}
