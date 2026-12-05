/**
 * The golden set (elite pipeline design 2026-12-04, section 4): per language, the topics a clinic's week is made of, each with
 *
 *  - a reference package (scenes + narration) a good answer looks like. It is
 *    held out: no sentence of it may appear in any prompt (KM-132), so a
 *    writer cannot pass by copying it. `reviewed` says whether a person (the
 *    owner or a dentist) approved it; unreviewed drafts are listed by the test
 *    so they can be read before the paid eval E1 relies on them.
 *  - `mustCover`: the concrete things a patient wants to hear on this topic,
 *    each as a set of phrasings; a reference reaches `minCover` of them.
 *  - `numbers`: the ranges a number may fall in on this topic (a fact lock
 *    before the fact library exists): "10-15 yıl" on an implant-healing
 *    video is outside every range and fails.
 *  - `mustNot`: what is never said on this topic (outdated myths, mix-ups).
 *  - known-bad variants (published samples the owner rejected, OpenAI-era
 *    baseline scripts, broken copies of a reference) with the findings they
 *    must keep producing.
 *
 * Everything here is deterministic and free: it runs in CI without keys.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ScenePlan } from "../remotion/scene-plan.js";
import { scanWorkerKnownMistakes } from "./known-mistakes-worker.js";
import { voiceSlips } from "./narrate.js";
import { numbersInText } from "./number-words.js";
import { pacingProblems } from "./pacing.js";
import { spokenFormProblems } from "./speech-text.js";
import { screenLines, type RubricScene } from "./rubric.js";
import { narrationProblems, scriptProblems } from "./week.js";

export const GOLDEN_LANGUAGES = ["tr", "en", "de"] as const;
export type GoldenLanguage = (typeof GOLDEN_LANGUAGES)[number];

export type GoldenScene = RubricScene & { seconds?: number };
export type GoldenScript = { scenes: GoldenScene[]; narration: string };
export type GoldenReference = GoldenScript & { provenance: string; reviewed: boolean };
export type GoldenVariant = GoldenScript & { source: string; expect: string[] };
export type GoldenTopic = {
  id: string;
  title: string;
  question: string;
  service: string;
  numbers: [number, number][];
  mustCover: { id: string; any: string[] }[];
  minCover: number;
  mustNot: { id: string; pattern: string }[];
  reference: GoldenReference;
  bad: GoldenVariant[];
};
export type GoldenSet = { language: GoldenLanguage; country: string; address: "formal" | "informal"; topics: GoldenTopic[] };

type RawScript = Partial<GoldenScript> & { from?: string };
type RawTopic = Omit<GoldenTopic, "reference" | "bad"> & {
  reference: RawScript & { provenance?: string; reviewed?: boolean };
  bad?: (RawScript & { expect: string[]; source?: string })[];
};

const here = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.join(here, "fixtures");
const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(path.join(FIXTURES, file), "utf8")) as T;

/** The existing fixtures a golden entry may point at instead of copying them ("published:tr/implant-asamalari"). */
function sources(): Map<string, GoldenScript> {
  const out = new Map<string, GoldenScript>();
  for (const s of readJson<{ id: string; scenes: GoldenScene[]; narration: string }[]>("published-samples.json")) out.set(`published:${s.id}`, s);
  for (const s of readJson<{ slug: string; scenes: GoldenScene[]; narration: string }[]>("tr-rewrites-2026-12-03.json")) out.set(`rewrite:${s.slug}`, s);
  for (const s of readJson<{ id: string; scenes: GoldenScene[]; narration: string }[]>("baseline-scripts.json")) out.set(`baseline:${s.id}`, s);
  return out;
}

function resolve(raw: RawScript, known: Map<string, GoldenScript>, where: string): GoldenScript {
  if (raw.from) {
    const s = known.get(raw.from);
    if (!s) throw new Error(`${where}: no fixture "${raw.from}"`);
    return { scenes: s.scenes, narration: s.narration ?? "" };
  }
  if (!raw.scenes || !raw.narration) throw new Error(`${where}: needs "from" or scenes + narration`);
  return { scenes: raw.scenes, narration: raw.narration };
}

export function loadGolden(language: GoldenLanguage): GoldenSet {
  const raw = readJson<Omit<GoldenSet, "topics"> & { topics: RawTopic[] }>(path.join("golden", `${language}.json`));
  const known = sources();
  return {
    ...raw,
    topics: raw.topics.map((t) => ({
      ...t,
      reference: {
        ...resolve(t.reference, known, `${t.id} reference`),
        provenance: t.reference.provenance ?? t.reference.from ?? "unknown",
        reviewed: t.reference.reviewed === true,
      },
      bad: (t.bad ?? []).map((b, i) => ({ ...resolve(b, known, `${t.id} bad[${i}]`), source: b.source ?? b.from ?? `inline ${i}`, expect: b.expect })),
    })),
  };
}

/** A golden script as the ScenePlan the gates read (seconds default to a typical card). */
export function goldenPlan(s: GoldenScript): ScenePlan {
  return {
    title: "golden",
    aspect: "9:16",
    scenes: s.scenes.map((sc) => ({ seconds: sc.kind === "hook" ? 3 : 4, ...sc })),
    voiceover: { text: s.narration, voice: "nova" },
  } as unknown as ScenePlan;
}

export function goldenProfile(set: Pick<GoldenSet, "language" | "country" | "address">, topic: Pick<GoldenTopic, "service">) {
  return { name: "Demo Clinic", city: "", language: set.language, country: set.country, address: set.address, services: [topic.service] };
}

const kmIds = (texts: string[]) => texts.flatMap((t) => t.match(/KM-\d+/g) ?? []);

/** Which mustCover items a script says (narration and screen). */
export function covered(s: GoldenScript, topic: Pick<GoldenTopic, "mustCover">): string[] {
  const text = `${s.narration}\n${screenLines(s.scenes).join("\n")}`;
  return topic.mustCover.filter((c) => c.any.some((p) => new RegExp(p, "iu").test(text))).map((c) => c.id);
}

/** Numbers outside every range the topic allows (the narration and the screen). */
export function numbersOutside(s: GoldenScript, topic: Pick<GoldenTopic, "numbers">, language: string): number[] {
  const all = [...numbersInText(s.narration, language), ...screenLines(s.scenes).flatMap((l) => numbersInText(l, language))];
  return [...new Set(all.filter((n) => !topic.numbers.some(([lo, hi]) => n >= lo && n <= hi)))];
}

/**
 * Every finding the free checks make on one script, as codes:
 *   KM-nnn       a known-mistake rule (the register's scan, or named in a gate's fix)
 *   gate         scriptProblems would send it back before any paid reviewer
 *   narration    the narration is missing or too short for the video
 *   voice        a voice slip the narrator's extra pass would be asked to fix
 *   numbers      a number outside the topic's ranges
 *   cover        fewer mustCover points than the topic's minimum
 *   mustNot:<id> a line the topic must never contain
 */
export function goldenFindings(s: GoldenScript, set: Pick<GoldenSet, "language" | "country" | "address">, topic: Omit<GoldenTopic, "reference" | "bad">): string[] {
  const language = set.language;
  const plan = goldenPlan(s);
  const hook = s.scenes.find((x) => x.kind === "hook")?.text ?? "";
  const scan = scanWorkerKnownMistakes({ hook, screen: screenLines(s.scenes).filter((l) => l !== hook), narration: s.narration }, language, undefined, set.country).map((h) => h.id);
  const gate = scriptProblems(plan, goldenProfile(set, topic), undefined, { title: topic.title });
  const voice = voiceSlips(s.narration, { language, address: set.address });
  const out = new Set<string>([...scan, ...kmIds(gate), ...kmIds(voice)]);
  if (gate.length) out.add("gate");
  if (narrationProblems(plan, language).length) out.add("narration");
  if (voice.length) out.add("voice");
  if (numbersOutside(s, topic, language).length) out.add("numbers");
  // Pacing (pacing.ts, KM-137) and spoken form (speech-text.ts, KM-139), one code per finding kind.
  for (const p of pacingProblems(s.narration, language)) out.add(`pacing:${p.code}`);
  if (spokenFormProblems(s.narration, language).length) out.add("spoken");
  if (covered(s, topic).length < topic.minCover) out.add("cover");
  const text = `${s.narration}\n${screenLines(s.scenes).join("\n")}`;
  for (const m of topic.mustNot) if (new RegExp(m.pattern, "iu").test(text)) out.add(`mustNot:${m.id}`);
  return [...out].sort();
}

/** Sentences of a text long enough to be recognisable when copied (six words or more). */
export function quotableSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?。？！])\s+/u)
    .map((x) => x.trim())
    .filter((x) => x.split(/\s+/).length >= 6);
}
