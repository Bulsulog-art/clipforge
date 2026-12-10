// GENERATED from worker/src/remotion/clinical/topic.ts by scripts/sync-remotion.mjs — do not edit here.
// Edit the worker file and re-run the script; web/src/remotion/sync.test.ts checks they match.
import type { Scene, ScenePlan } from "../scene-plan";
import type { Topic } from "./photos";

/**
 * What a video is about, read from its own text: picks the photo pool, the
 * eyebrow word over a headline, and which code-drawn diagram (if any) a scene
 * may carry. Deterministic and pure; nothing here writes text a reviewer has
 * not seen except the eyebrow, which is a fixed topic word per language.
 */

const TOPIC_STEMS: [Topic, RegExp][] = [
  ["whitening", /whiten|bleach|beyaz|blanq|blanch|wybiel/i],
  ["aligners", /aligner|şeffaf plak|plak |schiene|alineador|aligneur|nakładk/i],
  // Turkish capitalises the dotted i: "İmplant" (U+0130) is not matched by /implant/i.
  ["implant", /[iİ]mplant/i],
  ["cleaning", /tartar|scaling|cleaning|diş taşı|temizli|zahnstein|zahnreinigung|sarro|limpieza|tartre|détartr|kamień/i],
  ["brushing", /brush|gumline|floss|fırça|diş ipi|putz|zahnseide|cepill|hilo dental|bross|fil dentaire|szczot|nić/i],
];

export function sceneText(s: Scene): string {
  switch (s.kind) {
    case "hook":
      return [s.text, s.sub ?? ""].join(" ");
    case "statement":
    case "quote":
      return s.text;
    case "list":
      return [s.heading, ...s.items].join(" ");
    case "stat":
      return [s.value, s.label, s.context ?? ""].join(" ");
    case "compare":
      return [s.left.label, s.left.text, s.right.label, s.right.text].join(" ");
    case "footage":
      return s.caption ?? "";
    case "cta":
      return s.text;
  }
}

/** The topic: the title decides when it names one, else the text that names one most. */
export function detectTopic(plan: Pick<ScenePlan, "title" | "scenes">): Topic {
  for (const [topic, re] of TOPIC_STEMS) if (re.test(plan.title)) return topic;
  const text = plan.scenes.map(sceneText).join(" ");
  let best: Topic = "general";
  let count = 0;
  for (const [topic, re] of TOPIC_STEMS) {
    const n = (text.match(new RegExp(re.source, "gi")) ?? []).length;
    if (n > count) {
      best = topic;
      count = n;
    }
  }
  return best;
}

/** The eyebrow over a headline: the topic in one or two words, per language. Absent for a language not listed. */
const EYEBROWS: Record<string, Record<Topic, string>> = {
  en: { brushing: "Brushing", cleaning: "Cleaning", whitening: "Whitening", aligners: "Aligners", implant: "Implants", general: "Dental care" },
  tr: { brushing: "Fırçalama", cleaning: "Diş temizliği", whitening: "Beyazlatma", aligners: "Şeffaf plak", implant: "İmplant", general: "Ağız sağlığı" },
  de: { brushing: "Zähneputzen", cleaning: "Zahnreinigung", whitening: "Bleaching", aligners: "Aligner", implant: "Implantate", general: "Zahnpflege" },
  es: { brushing: "Cepillado", cleaning: "Limpieza", whitening: "Blanqueamiento", aligners: "Alineadores", implant: "Implantes", general: "Salud dental" },
  fr: { brushing: "Brossage", cleaning: "Détartrage", whitening: "Blanchiment", aligners: "Aligneurs", implant: "Implants", general: "Soins dentaires" },
  pl: { brushing: "Szczotkowanie", cleaning: "Higienizacja", whitening: "Wybielanie", aligners: "Nakładki", implant: "Implanty", general: "Zdrowie zębów" },
};

export function eyebrowFor(topic: Topic, language: string | undefined): string | undefined {
  const lang = (language ?? "en").toLowerCase().slice(0, 2);
  const word = EYEBROWS[lang]?.[topic];
  return word ? word.toLocaleUpperCase(lang) : undefined;
}

/** Upper-cased in the video's own language (Turkish i becomes İ, not I). */
export function caps(text: string, language: string | undefined): string {
  return text.toLocaleUpperCase((language ?? "en").slice(0, 2));
}

// MARK: - Diagrams

export type DiagramId = "arch" | "brush45" | "floss";
/** Zones of the tooth arch a list can point at, in the order the badges are numbered. */
export type ArchZone = "molars" | "lingual" | "gumline";

/**
 * Every diagram needs a dentist's one-time sign-off before a clinic's video may
 * carry it (spec section 7). Until then it is drawn only where the caller asks
 * for unsigned diagrams explicitly (sample review renders, never the week).
 */
export const DIAGRAMS: Record<DiagramId, { signedOff: boolean; note: string }> = {
  arch: { signedOff: false, note: "upper arch from below: molars, lingual of the incisors, gingival margin" },
  brush45: { signedOff: false, note: "bristles at 45 degrees to the gumline, side view of one tooth" },
  floss: { signedOff: false, note: "floss wrapped in a C around one tooth, below the gumline" },
};

export function diagramAllowed(id: DiagramId, allowUnsigned: boolean): boolean {
  return DIAGRAMS[id].signedOff || allowUnsigned;
}

const ZONE_STEMS: [ArchZone, RegExp][] = [
  ["molars", /molar|back teeth|azı|backenz|muela|molaire|trzonow/i],
  ["lingual", /inside|inner|tongue side|lingual|iç yüz|innen|cara interna|intérieur|wewnętrz/i],
  ["gumline", /gum|diş eti|zahnfleisch|encía|gencive|dziąs/i],
];

/** The arch zones a list names, in item order (one per item at most). */
export function archZones(items: string[]): (ArchZone | undefined)[] {
  return items.map((it) => ZONE_STEMS.find(([, re]) => re.test(it))?.[0]);
}

/** The diagram that explains a scene, if one does (brushing topics only). */
export function diagramFor(scene: Scene, topic: Topic): DiagramId | undefined {
  if (topic !== "brushing" && topic !== "cleaning") return undefined;
  const text = sceneText(scene);
  if (/floss|diş ipi|zahnseide|hilo dental|fil dentaire|nić/i.test(text)) return "floss";
  if (scene.kind === "list" && archZones(scene.items).filter(Boolean).length >= 2) return "arch";
  if (/(angle|45|tilt|açı|eğ|winkel|ángulo|inclin|kąt)/i.test(text) && /(gum|diş eti|zahnfleisch|encía|gencive|dziąs)/i.test(text)) return "brush45";
  return undefined;
}

// MARK: - Keyword

const STOP = new Set(
  "the a an and or but of to in on at for your you it is are be do does not with as by from this that than then these those every each one can will just so if into out up its our we us they them their his her my me".split(" "),
);

/** Lower-cased, punctuation stripped from the ends. */
export function bare(word: string): string {
  return word.toLocaleLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
}

/**
 * The one word a scene highlights: the plan's own emphasis when it has one,
 * else the longest content word (a word the narration also says wins a tie,
 * when spoken words are known). Returns its index among the text's words.
 */
export function keywordIndex(text: string, emphasis: string[] | undefined, spoken: string[] = []): number | undefined {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return undefined;
  if (emphasis?.length) {
    const first = bare(emphasis[0].split(/\s+/)[0]);
    const i = words.findIndex((w) => bare(w) === first);
    if (i >= 0) return i;
  }
  const said = new Set(spoken.map(bare));
  let best = -1;
  let score = -1;
  words.forEach((w, i) => {
    const b = bare(w);
    if (b.length < 3 || STOP.has(b)) return;
    const s = b.length + (said.has(b) ? 4 : 0);
    if (s > score) {
      best = i;
      score = s;
    }
  });
  return best >= 0 ? best : undefined;
}
