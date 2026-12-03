/**
 * Logic and rhythm a pattern can see in a whole script, not in one sentence
 * (docs/KNOWN_MISTAKES.md KM-128 to KM-131). Found in the Turkish samples on
 * dentvideo.com/tr, which the owner called "mantıksız ve gereksiz" and "ses
 * çok yapay" (2026-12-03):
 *
 *  - KM-128 countMismatch: the implant video said "Yani süreç iki adımdır."
 *    and then listed four stages aloud and three on a card.
 *  - KM-129 listReadAloud: "Süreç genelde böyle ilerler: muayene ve planlama,
 *    yerleştirme, iyileşme ve üst yapı." A list read aloud is the clearest
 *    "robot" moment in a narration.
 *  - KM-130 choppyNarration: 5.6 to 6.6 words a sentence, eight to ten full
 *    stops in 25 seconds, six sentences of four or five words in a row. Each
 *    stop is a falling cadence and a pause, so the voice sounds like it reads
 *    a list of facts.
 *  - KM-131 sequenceToldTwice: "İmplant önce kemiğe tutunur, sonra üst parça
 *    eklenir." then "Önce implant çene kemiğine yerleştirilir. Ardından üst
 *    yapı takılır." The same order, twice, in 15 seconds.
 *
 * KM-128 is a logic error and blocks (scriptProblems). The other three are
 * how the narration sounds: they go to the narrator's extra pass
 * (narrate.ts voiceSlips), which keeps whichever version has fewer, so they
 * never cost the video. Pure and dependency-free.
 */

const lang2 = (l: string | undefined) => (l ?? "").toLowerCase().slice(0, 2);

export function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.!?。？！؟…])\s+|\n+/u)
    .map((s) => s.trim())
    .filter((s) => /\p{L}/u.test(s));
}

const wordsOf = (s: string) => s.split(/\s+/).filter((x) => /\p{L}|\p{N}/u.test(x));

/** Number words, per language, for "two steps" / "iki adım". */
const COUNT_WORDS: Record<string, Record<string, number>> = {
  tr: { iki: 2, üç: 3, dört: 4, beş: 5, altı: 6 },
  en: { two: 2, three: 3, four: 4, five: 5, six: 6 },
  de: { zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6 },
  es: { dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6 },
  fr: { deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6 },
  pl: { dwa: 2, dwóch: 2, trzy: 3, cztery: 4, pięć: 5 },
  it: { due: 2, tre: 3, quattro: 4, cinque: 5 },
  pt: { dois: 2, duas: 2, três: 3, quatro: 4, cinco: 5 },
};

/** The nouns a process is counted in ("adım", "steps", "Schritte"). */
const STEP_NOUN: Record<string, string> = {
  tr: "(?:adım|aşama|basamak|evre)\\p{L}*",
  en: "(?:steps?|stages?|phases?)",
  de: "(?:schritt|phase|stufe|etappe)\\p{L}*",
  es: "(?:pasos?|fases?|etapas?)",
  fr: "(?:étapes?|phases?|temps)",
  pl: "(?:krok|etap|faz)\\p{L}*",
  it: "(?:passi|passaggi|fasi|tappe)",
  pt: "(?:passos?|fases?|etapas?)",
};

/** A heading or lead-in that introduces the steps of a process. */
const PROCESS: Record<string, RegExp> = {
  tr: /süreç|aşama|adım|basamak|ilerler|sırayla/iu,
  en: /\b(process|steps?|stages?|how it goes|in order)\b/iu,
  de: /ablauf|schritt|phase|so läuft/iu,
  es: /proceso|pasos?|fases?|etapas?/iu,
  fr: /étapes?|déroul|phases?/iu,
  pl: /etap|krok|przebieg/iu,
  it: /fasi|passaggi|percorso/iu,
  pt: /processo|etapas?|fases?/iu,
};

/** "The next stages" lists only part of the process: its count is not the whole. */
const LATER = /sonraki|kalan|ardından gelen|\b(next|remaining|then)\b|weitere|nächste|siguientes|restantes|suivantes|kolejne|successiv|seguintes/iu;

const AND_WORD: Record<string, string> = { tr: "ve", en: "and", de: "und", es: "y", fr: "et", pl: "i", it: "e", pt: "e" };

/** The items of "lead-in: a, b, c ve d" — only when the lead-in names a process and there are at least two. */
function spokenEnumeration(sentence: string, language: string): { lead: string; items: string[] } | undefined {
  const i = sentence.indexOf(":");
  if (i < 0) return undefined;
  const lead = sentence.slice(0, i);
  const rest = sentence.slice(i + 1).replace(/[.!?…]+\s*$/u, "");
  const and = AND_WORD[language];
  // Only the last part's "and" separates items ("x, y ve z"); "muayene ve planlama" before it is one item.
  const parts = rest.split(",").map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return undefined;
  const last = parts.pop() as string;
  const tail = and ? last.split(new RegExp(`\\s${and}\\s`, "iu")) : [last];
  const lastItems = tail.length > 1 ? [tail.slice(0, -1).join(` ${and} `), tail[tail.length - 1]] : tail;
  return { lead, items: [...parts, ...lastItems].map((x) => x.trim()).filter(Boolean) };
}

export type CountMismatch = { said: string; stated: number; counted: number; where: string };

/**
 * A process announced as N steps and then shown or said with another number
 * of steps (KM-128). Only process steps are counted: a list headed by a
 * process word ("Süreç genelde böyle ilerler", "The steps") and a spoken
 * enumeration after a process lead-in ("Süreç böyle ilerler: a, b, c ve d").
 */
export function countMismatch(
  plan: { scenes: readonly { kind: string; heading?: string; items?: string[]; text?: string }[]; voiceover?: { text?: string } },
  language: string | undefined,
): CountMismatch | undefined {
  const l = lang2(language);
  const nums = COUNT_WORDS[l];
  const noun = STEP_NOUN[l];
  const process = PROCESS[l];
  if (!nums || !noun || !process) return undefined;
  const narration = plan.voiceover?.text ?? "";
  const screen = plan.scenes.flatMap((s) => [s.text ?? "", s.heading ?? "", ...(s.items ?? [])]).join("\n");
  const said = new RegExp(`(?<![\\p{L}\\p{N}])(${Object.keys(nums).join("|")}|[2-6])\\s+${noun}(?![\\p{L}])`, "iu");
  const m = `${narration}\n${screen}`.match(said);
  if (!m) return undefined;
  const stated = nums[m[1].toLocaleLowerCase(l)] ?? Number(m[1]);
  const counts: { n: number; where: string }[] = [];
  for (const s of plan.scenes)
    if (s.kind === "list" && s.items?.length && process.test(s.heading ?? "") && !LATER.test(s.heading ?? "")) counts.push({ n: s.items.length, where: `list "${s.heading}"` });
  for (const sentence of sentencesOf(narration)) {
    const e = spokenEnumeration(sentence, l);
    if (e && e.items.length >= 2 && process.test(e.lead)) counts.push({ n: e.items.length, where: `narration "${sentence}"` });
  }
  const off = counts.find((c) => c.n !== stated);
  return off ? { said: m[0], stated, counted: off.n, where: off.where } : undefined;
}

/**
 * A narration sentence that reads a list aloud (KM-129): a colon followed by
 * three or more short items ("…: muayene ve planlama, yerleştirme, iyileşme
 * ve üst yapı."). Spoken explanations join their points; a list is for the
 * screen. Spaced scripts only (Japanese lists use 、 inside normal speech).
 */
export function listReadAloud(narration: string): string | undefined {
  for (const s of sentencesOf(narration)) {
    const i = s.indexOf(":");
    if (i < 0) continue;
    const rest = s.slice(i + 1).replace(/[.!?…]+\s*$/u, "");
    const parts = rest.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 3 && parts.every((p) => wordsOf(p).length <= 4)) return s;
  }
  return undefined;
}

/**
 * A narration chopped into short statements (KM-130): on average under seven
 * words a sentence over six sentences or more, or three sentences of five
 * words or fewer in a row. Turkish only: its words are long (one Turkish word
 * is often two or three English ones), so the samples' 5.6 words a sentence
 * is a telegram, and every full stop gives the voice a falling cadence and a
 * pause. Other languages have their own measure in the eval.
 */
export function choppyNarration(narration: string, language: string | undefined): { mean: number; run: number; sentences: number } | undefined {
  if (lang2(language) !== "tr") return undefined;
  const lens = sentencesOf(narration).map((s) => wordsOf(s).length);
  if (lens.length < 4) return undefined;
  const mean = lens.reduce((a, b) => a + b, 0) / lens.length;
  let run = 0;
  let best = 0;
  for (const n of lens) {
    run = n <= 5 ? run + 1 : 0;
    best = Math.max(best, run);
  }
  if ((lens.length >= 6 && mean < 7) || best >= 3) return { mean: Math.round(mean * 10) / 10, run: best, sentences: lens.length };
  return undefined;
}

/**
 * The same order of events told twice (KM-131): "önce … sonra" in one
 * sentence, then "Önce … Ardından …" again. Turkish adverbial "önce" only:
 * after an ablative ("yemekten önce") it is a postposition, a time, not a
 * sequence.
 */
export function sequenceToldTwice(narration: string, language: string | undefined): boolean {
  if (lang2(language) !== "tr") return false;
  const adverbial = [...narration.matchAll(/(?<![\p{L}])(\p{L}+\s+)?önce(?![\p{L}])/giu)].filter((m) => !/(?:dan|den|tan|ten)\s+$/iu.test(m[1] ?? ""));
  return adverbial.length >= 2;
}

/** The viewer sent to a dentist: "hekiminize sorun / danışın / gösterin", "hekiminiz söyler". */
const TR_REFERRAL = /(?<![\p{L}])(?:diş hekim|hekim|doktor)\p{L}*\s+(?:\p{L}+\s+){0,2}?(?:sor|danış|göster|söyle|başvur|anlat|konuş|git|açıkla|belirle|karar ver)\p{L}*/iu;
/**
 * A concrete trigger: a Turkish conditional verb ("geçerse", "azalmazsa",
 * "zonklarsa", "artarsa"). The empty ones are not triggers: "varsa"
 * ("sorunuz varsa"), "isterseniz", "merak ederseniz", "emin değilseniz".
 */
const TR_TRIGGER = /(?<![\p{L}])(?!(?:varsa|yoksa|isterseniz|istersen|ederseniz|değilseniz|değilsen)(?![\p{L}]))\p{L}{2,}(?:se|sa)(?:niz|nız)?(?![\p{L}])/iu;

export type ReferralClosing = { line: string; trigger: boolean };

/**
 * Owner decision, 2026-12-03 (KM-136): a Turkish video ends on the useful
 * tip itself. The RG 33075 notice under every Turkish video already tells
 * the viewer to consult their doctor, so a closing "hekiminize sorun" says it
 * a second time and teaches nothing. A referral stays only for a real
 * warning sign, with its trigger ("İki haftada azalmazsa hekiminize
 * gösterin."), and goes BEFORE the final tip.
 *
 * Looks at the closing card and the last spoken sentence. `trigger: false`
 * is a bare referral (blocking); `trigger: true` is a warning-sign referral
 * in the wrong place (a wording fix asked for once).
 */
export function referralClosing(cta: string | undefined, narration: string, language: string | undefined): ReferralClosing | undefined {
  if (lang2(language) !== "tr") return undefined;
  const last = sentencesOf(narration).at(-1);
  const found = [cta, last].filter((s): s is string => !!s?.trim()).map((s) => ({ line: s.trim(), trigger: TR_TRIGGER.test(s) })).filter((c) => TR_REFERRAL.test(c.line));
  return found.find((c) => !c.trigger) ?? found[0];
}
