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
import { numberMentions, type Unit } from "./number-mentions.js";
import { spokenSlipFix, trSpokenRepair, trSpokenSlips } from "./tr-spoken.js";
import { reviewAccuracy, type AccuracyResult } from "./accuracy.js";

/**
 * The shoot card: a one-screen brief a dentist can film from in five minutes
 * on a phone. Patients trust a clinic they have seen and heard; generated
 * slides do not build that. The card is how the clinic's own face gets into
 * the content without the dentist having to plan anything — they read it,
 * press record, and the clip pipeline does the rest.
 *
 * Since 2026-12-04 (elite pipeline, design §1.6) the card is DERIVED from the
 * approved script, on the small model, instead of written from the topic
 * (which let it say things the video never said). It then gets two checks:
 * a free deterministic net (anything the script does not say: a number or a
 * number of a unit, a medicine, ingredient, product, treatment, diagnosis or
 * certainty; a hard rule, a known mistake, a Turkish closing that steers to
 * the clinic), and the clinical accuracy review the script had. The second
 * compliance review is dropped: the card says nothing the compliance-checked
 * script did not, and the net runs the hard rules. A card that cannot pass is
 * left out; the video never depends on it (KM-140).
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
- Use ONLY what the script says. No new facts, numbers, durations, medications, products, brands or claims; keep every hedge ("usually", "for most people") the script has.
- opening: the first sentence to say, built on the script's hook.
- points: 2-5 talking points in the script's order, each one idea from the script, each a whole sentence the dentist can say as it stands (with its verb and what it is about), never a clipped note or label.${
    tr ? ` In Turkish: name what is chewed or eaten ("sert bir şey çiğnemeyin", never "sert çiğnemeyin"), and say "çiğnemeyin", never "çiğnemeyi denemeyin".` : ""
  }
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
    (fixes.length
      ? `\nYour previous card was sent back: ${fixes.join(" | ")}` +
        `\nFix it using only what the approved script says, in the script's own words where you can. Where a fix would need a fact, number, symptom or advice the script does not have, leave that line out instead of adding it.`
      : "")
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
 * Terms a card could add that the reviewers of the script never saw, as
 * stems in all ten profile languages. A card that names one the approved
 * script does not is sent back. Over-matching is the safe direction: the
 * retry costs a small-model call, a missed one goes on camera.
 */
const ADDED_TERMS: readonly { kind: string; re: RegExp }[] = [
  // Medicines: named ones and the generic words ("a painkiller").
  { kind: "medicine", re: /ibuprof|paracetam|parasetam|acetaminoph|asetaminof|paracétam|aspirin|aspiryn|naproks|naprox|diclofen|diklofen|metamizol|novalgin|amoxi|amoksi|benzokain|benzocain|lidokain|lidocain/iu },
  { kind: "medicine", re: /antibiyoti|antibiot|antybiot|antibiót|مضاد حيوي|抗生/iu },
  {
    kind: "medicine",
    re: /ağrı ?kesici|painkill|pain ?reliev|analgesic|anti-?inflammator|schmerzmittel|schmerztablette|entzündungshemm|analgésic|analgésiq|analgesic|antidolorif|antidolorí|antidouleur|antinfiammator|anti-?inflamat|antiinflamat|przeciwbólow|przeciwzapal|iltihap giderici|مسكن|مسكّن|مضاد للالتهاب|鎮痛|痛み止め|抗炎症/iu,
  },
  { kind: "medicine", re: /\bilaç|medication|medicine|medikament|arznei|medicament|médicament|farmac|\bleki\b|\bleków\b|\blek\b|دواء|أدوية|(?<![\p{L}])薬(?!用)/iu },
  // Active ingredients.
  { kind: "ingredient", re: /klorheksidin|chlorhexid|clorhexid|clorexid|chlorheksyd|florür|fluorid|fluorure|flúor|fluoreto|fluoruro|fluorek|\bflor\b|فلورايد|フッ素|フッ化/iu },
  { kind: "ingredient", re: /potasyum nitrat|potassium nitrat|kaliumnitrat|nitrato de pot|nitrate de pot|nitrato di pot|azotan potasu|نترات البوتاسيوم|硝酸カリウム|hidrojen peroksit|hydrogen peroxid|wasserstoffperoxid|peróxido|peroxyde|perossido|nadtlenek|بيروكسيد|過酸化/iu },
  // Products a patient would buy.
  { kind: "product", re: /gargara|mouthwash|mouth ?rinse|mundspül|colutorio|enjuague|bain de bouche|collutorio|enxaguat|colutório|płyn do płukania|płukank|غسول الفم|マウスウォッシュ|洗口液|hassasiyet macun|desensiti|sensitive toothpaste|duyarsızlaştır/iu },
  { kind: "brand", re: /\b(?:advil|tylenol|nurofen|parol|majezik|arveles|dolorex|minoset|sensodyne|listerine|elmex|meridol|colgate|oral-?b|sonicare|waterpik|parodontax|corsodyl|invisalign)\b/iu },
  // Treatments and diagnoses: "dolgu gerekir", "a sign of decay".
  {
    kind: "treatment",
    re: /dolgu|kanal tedavi|\bçekim|kuron|\bkron\b|köprü|filling|root canal|\bcrown|extraction|füllung|wurzelbehandl|\bkrone|extraktion|empaste|endodonc|\bcorona\b|extracci|plombage|obturation|dévitalis|couronne|otturazion|devitalizz|estrazion|obturaç|desvitaliz|\bcoroa|extraç|plomb|leczenie kanałow|\bkoron|ekstrakcj|حشو|علاج العصب|تاج|خلع|詰め物|根管|被せ物|抜歯/iu,
  },
  { kind: "diagnosis", re: /çürü|caries|\bdecay|cavity|cavities|karies|\bcarie|cárie|próchnic|تسوس|虫歯|う蝕|apse|abscess|abszess|absceso|abcès|ascesso|abscesso|ropień|خراج|膿/iu },
];

/** Certainty no script may promise ("kesin geçer", "hiç ağrımaz", "garantili", "%100"). */
const CERTAINTY: readonly RegExp[] = [
  /kesin(?:likle)? geç|kesin(?:likle)? iyileş|hiç ağrı(?:maz|mıyor|yok)|hiç acı(?:maz|tmaz)|garanti|%\s?100|100\s?%|yüzde yüz/iu,
  /guarantee|never hurts?|completely painless|100 ?percent|garantiert|garantie|schmerzfrei|garantizad|sin ningún dolor|garanti|sans aucune douleur|garantit|senza alcun dolore|garantid|sem nenhuma dor|gwarant|bezboles|مضمون|بدون أي ألم|保証|絶対|痛くない|必ず/iu,
];

const UNIT_WORD: Record<Unit, string> = { day: "days", week: "weeks", month: "months", year: "years", hour: "hours", minute: "minutes", second: "seconds", times: "times", percent: "percent", age: "years of age" };

/** The whole word around a stem, for the fix ("ibuprofen", not "ibuprof"). */
function wordAround(text: string, re: RegExp): string | undefined {
  const m = text.match(new RegExp(`[\\p{L}-]*(?:${re.source})[\\p{L}-]*`, "iu"));
  return m?.[0];
}

/**
 * The deterministic net (KM-140), a cheap first filter before the accuracy
 * review: the card states no number, no number of a unit, and no medicine,
 * ingredient, product, treatment, diagnosis or certainty the approved script
 * does not, and nothing a hard rule, a known mistake or the Turkish closing
 * rule forbids. Each problem is a fix for the one retry.
 */
export function shootCardProblems(card: ShootCard, script: string, profile: Pick<ClinicProfile, "language" | "country">): string[] {
  const text = shootCardText(card);
  const out: string[] = [];
  const said = numberMentions(script, profile.language);
  const values = new Set(said.map((m) => m.n));
  const pairs = new Set(said.filter((m) => m.unit).map((m) => `${m.n}|${m.unit}`));
  const extra = new Set<number>();
  for (const m of numberMentions(text, profile.language)) {
    if (!values.has(m.n)) extra.add(m.n);
    else if (m.unit && !pairs.has(`${m.n}|${m.unit}`)) out.push(`"${m.unit === "age" ? `age ${m.n}` : `${m.n} ${m.n === 1 ? UNIT_WORD[m.unit].replace(/s$/, "") : UNIT_WORD[m.unit]}`}" is not what the approved script says — use the script's own amounts, or none`);
  }
  if (extra.size) out.push(`the number${extra.size > 1 ? "s" : ""} ${[...extra].join(", ")} ${extra.size > 1 ? "are" : "is"} not in the approved script — use only the script's numbers, or none`);
  for (const t of ADDED_TERMS) {
    const w = t.re.test(text) ? wordAround(text, t.re) : undefined;
    if (w && !t.re.test(script)) out.push(`"${w}" (${/^[aeiou]/.test(t.kind) ? "an" : "a"} ${t.kind}) is not in the approved script — say only what the script says`);
  }
  for (const re of CERTAINTY) {
    if (re.test(script)) continue;
    for (const [w] of text.matchAll(new RegExp(re.source, "giu"))) out.push(`"${w}" promises a certain outcome — no guarantees, keep the script's hedges`);
  }
  for (const h of [...scanHardRules(text), ...scanMarketRules(text, profile.country)]) out.push(`"${h.match}": ${h.why}`);
  for (const k of scanKnownMistakes({ caption: text }, profile.language)) out.push(knownMistakeFix(k));
  for (const k of scanWorkerKnownMistakes({ narration: text }, profile.language, script, profile.country)) out.push(knownMistakeFix(k));
  // KM-173, KM-174, KM-177, KM-179: Turkish no dentist says (tr-spoken.ts); the dentist reads these lines aloud.
  for (const s of trSpokenSlips(text, profile.language)) out.push(spokenSlipFix(s));
  if ((profile.country ?? "").toUpperCase() === "TR") {
    const s = trSteering(text);
    if (s) out.push(`"${s}" steers the viewer to book or to the clinic — RG 33075 allows information only`);
  }
  return [...new Set(out)];
}

/**
 * The card's spoken lines with the Turkish wording code can put right
 * (KM-175, KM-176, KM-179: tr-spoken.ts). The small model clips a point to
 * "Sert çiğnemeyin"; sending that back costs the card its one retry, and a
 * card that fails twice is left out. A repair costs nothing.
 */
export function withSpokenCard(card: ShootCard, language: string | undefined): ShootCard {
  const fix = (t: string) => trSpokenRepair(t, language, { semicolon: true });
  const next = { ...card, opening: fix(card.opening), points: card.points.map(fix), closing: fix(card.closing) };
  // Never past the card's own limits (shootCardSchema): a longer line stays as it was, for the net.
  const fits = next.opening.length <= 140 && next.closing.length <= 140 && next.points.every((p) => p.length <= 200);
  return fits ? next : card;
}

/**
 * What a text states that the approved script does not: amounts, numbers and
 * the named terms of the net (KM-141). The reviewer's requested fix is read
 * with it: a fix that needs one of these cannot be made from the script, and
 * the net would reject the card that made it.
 */
export function factsOutsideScript(text: string, script: string, language: string | undefined): string[] {
  const said = numberMentions(script, language);
  const values = new Set(said.map((m) => m.n));
  const pairs = new Set(said.filter((m) => m.unit).map((m) => `${m.n}|${m.unit}`));
  const out: string[] = [];
  for (const m of numberMentions(text, language)) {
    if (values.has(m.n) && (!m.unit || pairs.has(`${m.n}|${m.unit}`))) continue;
    out.push(m.unit ? (m.unit === "age" ? `age ${m.n}` : `${m.n} ${m.n === 1 ? UNIT_WORD[m.unit].replace(/s$/, "") : UNIT_WORD[m.unit]}`) : String(m.n));
  }
  for (const t of ADDED_TERMS) {
    const w = t.re.test(text) ? wordAround(text, t.re) : undefined;
    if (w && !t.re.test(script)) out.push(w);
  }
  return [...new Set(out)];
}

/**
 * Content words (five letters or more) as six-letter stems: tolerant of
 * inflection, and long enough to tell "Schmerzen" from "Schmelz". Japanese,
 * which has no spaces, as character pairs.
 */
function contentStems(text: string, language: string | undefined): string[] {
  const lang = (language ?? "").toLowerCase().slice(0, 2);
  if (lang === "ja") {
    const chars = [...text.replace(/[^\p{L}\p{N}]/gu, "")];
    return chars.slice(1).map((c, i) => chars[i] + c);
  }
  let lower: string;
  try {
    lower = text.toLocaleLowerCase(lang || undefined);
  } catch {
    lower = text.toLowerCase();
  }
  return (lower.match(/\p{L}{5,}/gu) ?? []).map((w) => w.slice(0, 6));
}

/** A changed line drifts when at least this many of its content words are new and fewer than half are the script's. */
const DRIFT_NEW_WORDS = 4;
const DRIFT_COVERAGE = 0.5;

/**
 * Drift after a revise (KM-142): the spoken lines the revise changed
 * (opening, points, closing) that are mostly not the script's words. Seen in
 * E1: a reviewer's fix put pain, urgency and a call to the clinic into a
 * closing the video never says, and the second review passed it. The net
 * cannot see such a line (no number, no listed term), so the changed lines
 * are measured against the script's vocabulary. Lines the first card already
 * had are not measured: the first card is the script's own derivation.
 */
export function shootCardDrift(card: ShootCard, previous: ShootCard, script: string, language: string | undefined): string[] {
  const before = new Set(shootCardText(previous).split("\n").map((l) => l.trim()));
  const known = new Set(contentStems(script, language));
  return [card.opening, ...card.points, card.closing].filter((line) => {
    if (before.has(line.trim())) return false;
    const stems = contentStems(line, language);
    const fresh = stems.filter((w) => !known.has(w)).length;
    return fresh >= DRIFT_NEW_WORDS && (stems.length - fresh) / stems.length < DRIFT_COVERAGE;
  });
}

/** The card's clinical review: the script's own accuracy reviewer, on what the dentist will say, with the approved script as its reference (KM-150). */
export type CardReview = (card: ShootCard) => Promise<AccuracyResult>;

const reviewFixes = (r: AccuracyResult) => r.issues.map((i) => `"${i.quote}": ${i.problem} → ${i.fix}`);

/**
 * Derive the card, run the net, then one accuracy review (the reviewer that
 * passed the script). Two attempts in all: the net's or the reviewer's
 * findings go into the second. A card that still fails, a reviewer that
 * blocks it, or an error anywhere leaves the card out; the video is always
 * delivered.
 *
 * Two things end it early, both free (E1, 2026-12-06):
 * - the reviewer's fix needs a fact the script does not have (KM-141): the
 *   net would reject the card that made the fix, so no retry is paid for;
 * - the card revised after a review drifts from the script (KM-142): it is
 *   left out before the second review is paid for.
 */
export async function shootCardFromScript(
  client: OpenAI,
  profile: ClinicProfile,
  topic: Topic,
  script: string,
  log?: (msg: string, extra?: Record<string, unknown>) => void,
  // Read against the approved script, the reference the script's own review passed (KM-150).
  review: CardReview = (card) => reviewAccuracy(client, profile, topic, { script: shootCardText(card), approved: script }),
): Promise<ShootCard | undefined> {
  let fixes: string[] = [];
  /** The card a reviewer sent back: the next one is measured against it. */
  let reviewed: ShootCard | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const derived = await deriveShootCard(client, profile, topic, script, fixes).catch((e: Error) => {
      log?.("shoot card failed", { topic: topic.title, attempt, error: e.message });
      return undefined;
    });
    const card = derived && withSpokenCard(derived, profile.language);
    if (!card) return undefined;
    fixes = shootCardProblems(card, script, profile);
    log?.("shoot card check", { topic: topic.title, attempt, problems: fixes });
    if (fixes.length) continue;
    if (reviewed) {
      const lines = shootCardDrift(card, reviewed, script, profile.language);
      if (lines.length) {
        log?.("shoot card drift", { topic: topic.title, attempt, lines });
        return undefined;
      }
    }
    const accuracy = await review(card).catch((e: Error) => {
      log?.("shoot card accuracy failed", { topic: topic.title, attempt, error: e.message });
      return undefined;
    });
    if (!accuracy) return undefined;
    log?.("shoot card accuracy", { topic: topic.title, attempt, verdict: accuracy.verdict, ...(accuracy.verdict === "pass" ? {} : { fixes: reviewFixes(accuracy) }) });
    if (accuracy.verdict === "pass") return card;
    if (accuracy.verdict === "block") return undefined;
    if (attempt === 0) {
      const needs = [...new Set(accuracy.issues.flatMap((i) => factsOutsideScript(i.fix, script, profile.language)))];
      if (needs.length) {
        log?.("shoot card retry skipped", { topic: topic.title, attempt, needs });
        return undefined;
      }
    }
    fixes = reviewFixes(accuracy);
    reviewed = card;
  }
  return undefined;
}
