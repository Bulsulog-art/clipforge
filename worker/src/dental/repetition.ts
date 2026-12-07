/**
 * A narration that says a thing twice (docs/KNOWN_MISTAKES.md KM-153), for
 * every language. Seen in the paid eval E1 of 2026-12-06:
 *
 *  - `tr-implant-wait` told the order of the treatment twice: "İlk gün çene
 *    kemiğine yerleşir, asıl iş sonraki aylarda olur…" and, two sentences
 *    on, "Önce implant yerleşir, sonra iyileşme gelir, diş en son takılır."
 *    KM-131 only counted the word "önce", so one "önce" and one "ilk gün"
 *    passed.
 *  - `tr-children-night` ended "O yüzden sütü, atıştırmalıkları da,
 *    fırçalamadan önce verin. Fırçalamadan sonra çocuğunuza süt vermeyin.":
 *    the same advice, once as what to do and once as what not to do.
 *
 * Three measures, all on content words (function words dropped, endings
 * matched by their stem, because Turkish, German and Polish inflect):
 *  - two sentences that share most of their content words;
 *  - the last sentence restating the one before it (a lower bar: the closing
 *    is where a narration repeats itself);
 *  - the order of events ("first … then") told in two sentences about the
 *    same things.
 *
 * A finding is wording for the narrator's one repair pass (week.ts
 * fitNarration), never a reason to reject: a twenty-five second narration on
 * one subject repeats its subject's words by nature, so the bars are set
 * where the reviewed reference scripts (fixtures/golden) have no finding.
 * Pure and dependency-free except for the sentence splitter.
 */
import { sentencesForPacing } from "./pacing.js";

const lang2 = (l: string | undefined) => (l ?? "").toLowerCase().slice(0, 2);

/** Function words, per language: they make two unrelated sentences look alike. */
const STOP: Record<string, string> = {
  tr: "bir bu şu o ve ile de da ki mi mı mu mü ama fakat ancak çünkü için gibi kadar daha çok en az her hem ya veya yani ise değil var yok olan olarak olur oldu olabilir sonra önce bile sadece yalnızca hiç pek biraz zaman yüzden nedenle bunu bunun buna şunu onu onun ona siz sizi size sizin biz bizi bize bizim ben kendi ne neden nasıl hangi bazı bazen genelde genellikle çoğu arada sırada artık hâlâ hala hemen böyle şöyle öyle yine iyi üzere göre karşı beri",
  en: "the a an and or but so because if when then than that this these those it its is are was were be been being have has had do does did will would can could should may might must not no of to in on at by for with from as about into over after before up down out off your you we us our they them their there here what which who how why very more most just also only too some any all each every much many still again once own same other both few",
  de: "der die das den dem des ein eine einen einem einer eines und oder aber denn weil wenn dann als dass ist sind war waren sein wird werden kann können hat haben nicht kein keine auch nur noch schon sehr mehr mit von zu zum zur im in an am auf für bei nach vor über unter aus um durch sie ihr ihre ihren ihrem ihrer ihnen wir uns unser es man so wie was wer wo warum doch mal eben dabei danach davor damit darum deshalb meist meistens oft",
  es: "el la los las un una unos unas y o pero porque si cuando entonces que este esta esto estos estas es son era fue ser estar está están ha han no de del al a en con por para sin sobre tras su sus tu tus te se le lo nos más muy también solo ya como qué cuál quién dónde cada todo toda todos todas algo mucho poco aún todavía",
  fr: "le la les un une des du de et ou mais car parce que qui quand alors si ce cet cette ces est sont était être a ont avoir ne pas plus très aussi seulement déjà encore avec sans pour par sur sous dans en au aux vous votre vos nous notre nos il elle ils elles on se sa son ses leur leurs comme quoi où tout toute tous toutes peu bien",
  it: "il lo la i gli le un uno una e o ma perché se quando allora che questo questa questi queste è sono era essere ha hanno avere non di del della dei delle a al alla in con per su tra fra da dal dalla il suo sua suoi tue tuo tua vi ci si più molto anche solo già ancora come cosa dove ogni tutto tutta tutti tutte poco bene",
  pt: "o a os as um uma uns umas e ou mas porque se quando então que este esta isto estes estas é são era foi ser estar está estão tem têm não de do da dos das em no na nos nas com por para sem sobre seu sua seus suas você vocês te se lhe nos mais muito também só já ainda como onde cada todo toda todos todas pouco bem",
  pl: "i a o w z we ze na do od po za przy przez dla bez nad pod że to ten ta te tym tej tego jest są był była było być ma mają nie się jak co czy gdy kiedy bo więc ale lub oraz też już jeszcze tylko bardzo bardziej może można trzeba pan pani państwo ich jego jej nasz nasze wasz po prostu także zwykle często",
  ar: "في من على إلى عن مع أن إن كان كانت يكون هذا هذه ذلك تلك التي الذي هو هي هم نحن أنت أنتم لا ما لم لن قد ثم أو و ف ب ل ك بعد قبل عند كل بعض أيضا فقط جدا أكثر حتى إذا لأن لكن بين",
};
/**
 * Number words: a timeframe said twice is not a repeat. The reviewed English
 * reference gives the outcome and then its warning sign with the same
 * number ("…settles within one to two weeks. If it's still bleeding after
 * two weeks, have it checked.").
 */
const NUMBERS: Record<string, string> = {
  tr: "iki üç dört beş altı yedi sekiz dokuz",
  en: "one two three four five six seven eight nine ten",
  de: "eins zwei drei vier fünf sechs sieben acht neun zehn",
  es: "uno dos tres cuatro cinco seis siete ocho nueve diez",
  fr: "deux trois quatre cinq six sept huit neuf dix",
  it: "due tre quattro cinque sei sette otto nove dieci",
  pt: "dois duas três quatro cinco seis sete oito nove dez",
  pl: "dwa dwie trzy cztery pięć sześć siedem osiem",
};
const STOP_SETS = new Map(Object.entries(STOP).map(([l, s]) => [l, new Set(`${s} ${NUMBERS[l] ?? ""}`.split(" ").filter(Boolean))]));
/** French and Italian elide the article onto the word ("l'implant", "dell'impianto"): the word is what follows the apostrophe. */
const ELIDES = new Set(["fr", "it"]);

/** The words a sentence is about: three letters or more, no function words. Japanese: character pairs with a kanji or katakana in them. */
export function contentWords(sentence: string, language: string | undefined): string[] {
  const l = lang2(language);
  if (l === "ja") {
    const chars = [...sentence.replace(/[\s\p{P}\p{S}]/gu, "")];
    const out = new Set<string>();
    for (let i = 0; i + 1 < chars.length; i++) {
      const pair = chars[i] + chars[i + 1];
      if (/[\p{Script=Han}\p{Script=Katakana}]/u.test(pair)) out.add(pair);
    }
    return [...out];
  }
  const stop = STOP_SETS.get(l) ?? STOP_SETS.get("en")!;
  const out = new Set<string>();
  // An apostrophe opens a suffix in Turkish ("İzmir'de") and a contraction in English ("don't"): the word before it is the word.
  const joined = sentence.toLocaleLowerCase(l || "en").replace(/(\p{L}+)['’](\p{L}+)/gu, (_m, before: string, after: string) => (ELIDES.has(l) ? after : before));
  for (const raw of joined.replace(/[^\p{L}\p{N}]+/gu, " ").split(" ")) {
    let t = raw;
    if (l === "ar") t = t.replace(/^(?:وال|بال|لل|ال)/u, "");
    if ([...t].length < 3 || stop.has(t) || stop.has(raw)) continue;
    out.add(t);
  }
  return [...out];
}

/**
 * The same word in two forms: one is the start of the other ("süt" / "sütü",
 * "brush" / "brushing"), or they share a stem of five letters and half the
 * longer word ("takılır" / "takılmaz", "kaynaşır" / "kaynaşması"). Not "kanal"
 * / "kanama" (four letters) or "toothbrush" / "toothpaste" in a short pair.
 */
export function sameWord(a: string, b: string, language?: string): boolean {
  if (a === b) return true;
  if (lang2(language) === "tr") {
    const [x, y] = [trStem(a), trStem(b)];
    if (x.length >= 3 && x === y) return true;
  }
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  if (s.length < 3) return false;
  if (l.startsWith(s)) return s.length >= 4 || l.length - s.length <= 3;
  let n = 0;
  while (n < s.length && s[n] === l[n]) n++;
  return n >= 5 && n >= l.length * 0.5;
}

/**
 * A Turkish verb or noun without its last ending: the imperative and its
 * negative ("verin" / "vermeyin" → "ver"), the aorist ("takılır" / "takılmaz"),
 * a case or possessive ending. Enough to see that "do it before" and "do not
 * do it after" are about the same verb; not a stemmer.
 */
function trStem(w: string): string {
  return w.replace(/(?:m[ae]y[ıi]n(?:[ıi]z)?|m[ae]z|[ıiuü]n(?:[ıiuü]z)?|[ıiuü]r|[ae]r|l[ae]r[ıi]?|[ıiuü])$/u, "");
}

/** How many of the shorter sentence's content words the other one has too, and their share. */
function shared(a: string[], b: string[], language: string): { n: number; share: number; min: number } {
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  const n = s.filter((x) => l.some((y) => sameWord(x, y, language))).length;
  return { n, share: s.length ? n / s.length : 0, min: s.length };
}

/** "First … then": the markers of an order of events, per language. */
const FIRST: Record<string, RegExp> = {
  tr: /(?<![\p{L}])(?:önce|ilk gün\p{L}*|ilk olarak|ilk başta|başta|başlangıçta|ilkin)(?![\p{L}])/iu,
  en: /(?<![\p{L}])(?:first|at first|to begin with|to start)(?![\p{L}])/iu,
  de: /(?<![\p{L}])(?:zuerst|zunächst|erst|am anfang|anfangs|als erstes)(?![\p{L}])/iu,
  es: /(?<![\p{L}])(?:primero|al principio|en primer lugar)(?![\p{L}])/iu,
  fr: /(?<![\p{L}])(?:d['’]abord|au début|en premier)(?![\p{L}])/iu,
  it: /(?<![\p{L}])(?:prima|all['’]inizio|per prima cosa)(?![\p{L}])/iu,
  pt: /(?<![\p{L}])(?:primeiro|no início|em primeiro lugar)(?![\p{L}])/iu,
  pl: /(?<![\p{L}])(?:najpierw|na początku|po pierwsze)(?![\p{L}])/iu,
};
const THEN: Record<string, RegExp> = {
  tr: /(?<![\p{L}])(?:sonra|sonraki|sonrasında|ardından|en son|daha sonra|son olarak)(?![\p{L}])/iu,
  en: /(?<![\p{L}])(?:then|after that|afterwards|later|next|finally|last)(?![\p{L}])/iu,
  de: /(?<![\p{L}])(?:dann|danach|anschließend|später|zum schluss|zuletzt|erst dann)(?![\p{L}])/iu,
  es: /(?<![\p{L}])(?:luego|después|más tarde|por último|al final)(?![\p{L}])/iu,
  fr: /(?<![\p{L}])(?:puis|ensuite|après|plus tard|enfin)(?![\p{L}])/iu,
  it: /(?<![\p{L}])(?:poi|dopo|in seguito|più tardi|infine)(?![\p{L}])/iu,
  pt: /(?<![\p{L}])(?:depois|em seguida|mais tarde|por fim)(?![\p{L}])/iu,
  pl: /(?<![\p{L}])(?:potem|następnie|później|na koniec|dopiero)(?![\p{L}])/iu,
};
/** Turkish "önce" after an ablative ("yemekten önce") is a time, not an order (KM-131); so is "-dan sonra". */
const TR_POSTPOSITION = /(?:dan|den|tan|ten)\s+(?:önce|sonra)(?![\p{L}])/giu;

function tellsAnOrder(sentence: string, l: string): boolean {
  const first = FIRST[l];
  const then = THEN[l];
  if (!first || !then) return false;
  // Lower-cased in the language's own way first: "İlk" does not case-fold to "ilk" in a regex.
  const low = sentence.toLocaleLowerCase(l);
  const s = l === "tr" ? low.replace(TR_POSTPOSITION, " ") : low;
  return first.test(s) && then.test(s);
}

export type Repetition = { kind: "same" | "closing" | "order"; first: string; second: string };

/**
 * Two sentences sharing this share of the shorter one's content words (at
 * least four of them) say the same thing. Three of four is not enough: the
 * reviewed English reference says "…the bleeding usually settles within one
 * to two weeks. If it's still bleeding after two weeks, have it checked.", an
 * outcome and its warning sign.
 */
const SAME_SHARE = 0.8;
/**
 * The closing against the sentence before it: three words and six in ten.
 * Half is a reason followed by its instruction (the reviewed German
 * reference: "Die provisorische Füllung ist weicher als die endgültige. Kauen
 * Sie deshalb bis zur endgültigen Füllung auf der anderen Seite.").
 */
const CLOSING_SHARE = 0.6;

/**
 * What a narration says twice: at most one finding per pair of sentences,
 * in the order they are spoken.
 */
export function repeatedSentences(narration: string, language: string | undefined): Repetition[] {
  const l = lang2(language);
  const sentences = sentencesForPacing(narration);
  const words = sentences.map((s) => contentWords(s, l));
  const out: Repetition[] = [];
  const seen = new Set<string>();
  const add = (kind: Repetition["kind"], i: number, j: number) => {
    if (seen.has(`${i}:${j}`)) return;
    seen.add(`${i}:${j}`);
    out.push({ kind, first: sentences[i], second: sentences[j] });
  };
  // Japanese is compared on character pairs: a pair is a weaker sign than a word, so more of them must agree.
  const min = l === "ja" ? 8 : 4;
  const question = (s: string) => /[?？؟]["“”»«]?$/u.test(s);
  for (let i = 0; i < sentences.length; i++)
    for (let j = i + 1; j < sentences.length; j++) {
      const s = shared(words[i], words[j], l);
      // An answer takes up the words of the question it answers: that is not a repeat.
      if (s.min >= min && s.share >= SAME_SHARE && !question(sentences[i])) add("same", i, j);
      else if (tellsAnOrder(sentences[i], l) && tellsAnOrder(sentences[j], l) && s.n >= 2) add("order", i, j);
    }
  const last = sentences.length - 1;
  if (last >= 1) {
    const s = shared(words[last - 1], words[last], l);
    if (s.n >= (l === "ja" ? 6 : 3) && s.share >= CLOSING_SHARE && !question(sentences[last - 1])) add("closing", last - 1, last);
  }
  return out;
}

const short = (s: string) => ([...s].length > 70 ? `${[...s].slice(0, 70).join("")}…` : s);

/** The narrator's instruction for what repeatedSentences found, or undefined. */
export function repetitionFix(narration: string, language: string | undefined): string | undefined {
  const found = repeatedSentences(narration, language);
  if (!found.length) return undefined;
  const parts = found.slice(0, 2).map((r) =>
    r.kind === "order"
      ? `the order of events is told twice ("${short(r.first)}" and again "${short(r.second)}") — tell it once`
      : r.kind === "closing"
        ? `the last two sentences say the same thing ("${short(r.first)}" / "${short(r.second)}") — say it once, as the closing`
        : `"${short(r.second)}" repeats "${short(r.first)}" — keep the one that says it best`,
  );
  return `${parts.join("; ")}. Cut the repeat; do not replace it with new filler (known mistake KM-153)`;
}
