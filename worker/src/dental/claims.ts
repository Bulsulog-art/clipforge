/**
 * Checks a dentist would make before posting a video, and that a pattern can
 * make for free (they run in week.ts scriptProblems / captionProblems, before
 * any paid reviewer, and come back to the writer as exact fixes).
 *
 * Each one comes from a real script a skeptical dentist read (review of
 * 2026-11-15, and the value bench in bench/value-week.ts):
 *
 *  - practiceClaims: the video says something about THIS practice that the
 *    clinic never told us. "Ein kinderfreundliches Umfeld, interaktive Spiele
 *    und kleine Belohnungen … Unser Team erklärt alles spielerisch" (DE
 *    children's video); "call our office or after-hours line" (US caption of
 *    a practice that never said it has one). If it is not true, the clinic is
 *    publishing a misleading statement about itself, which is exactly the
 *    risk the product sells protection from.
 *  - droppedHedges: the voice says "genelde inceltmez" (usually does not thin
 *    the enamel), the on-screen card says "mineyi inceltmez" (does not). The
 *    screen is what a muted viewer reads and what a regulator screenshots, so
 *    it must be at least as careful as the narration.
 *  - stackedHedges: the opposite failure, "önerilebilir … yardımcı olabilir …
 *    katkı sağlayabilir … kolaylaştırabilir" in eight seconds — careful, but
 *    it sounds like a disclaimer read by a robot. One qualifier per claim.
 *  - wrongLanguage: an English "Not quite." on a Turkish screen, and a US
 *    caption that opened in Spanish ("Lo importante: un filling y una crown
 *    no son lo mismo.").
 *  - stockOpeners / casual tone: "Wissen Sie was?", "Wissen Sie Kinder und
 *    Zahnarzt?", "Most folks", "funky", "dodge it".
 */

const lang2 = (l: string | undefined) => (l ?? "").toLowerCase().slice(0, 2);

export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?؟…])\s+|(?<=[。？！])\s*|\n+/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
}

// ---------------------------------------------------------------------------
// Statements about the practice

/** "We / our team / our practice" in each language: the sentence speaks for this clinic. */
const PRACTICE_VOICE: Record<string, RegExp> = {
  en: /\b(we|we're|we've|our|us)\b/i,
  de: /\b(wir|unser\w*|uns)\b/i,
  tr: /(kliniğimiz\w*|ekibimiz\w*|muayenehanemiz\w*|polikliniğimiz\w*|hekimlerimiz\w*|\bbiz\b|\bbizde\b|\bbizim\b)/i,
  es: /\b(nosotros|nuestr[oa]s?|ofrecemos|contamos con|tenemos)\b/i,
  fr: /\b(nous|notre|nos)\b/i,
  it: /\b(noi|nostr[oaie]|offriamo|abbiamo)\b/i,
  pt: /\b(nós|noss[oa]s?|oferecemos|temos)\b/i,
  pl: /\b(my|nasz\w*|oferujemy|mamy)\b/i,
};

/**
 * Things a practice may or may not have, which a script must never assert on
 * its behalf: equipment, perks for children, opening hours, a phone line,
 * languages, atmosphere, sedation, financing, years of experience.
 */
const PRACTICE_FEATURES: Record<string, RegExp> = {
  en: /\b(games?|rewards?|prizes?|toys?|stickers?|treasure|tv|screens?|music|playroom|kid-friendly|child-friendly|after-hours line|hotline|24\/7|open (late|evenings|weekends|saturdays?|sundays?)|weekend hours|evening hours|same-day|walk-ins?|parking|speak (spanish|english)|bilingual|sedation|laughing gas|nitrous|laser|microscope|3d|scanner|digital x-?rays?|state-of-the-art|latest technology|modern equipment|spa|blankets?|headphones|financing|payment plans?|insurance accepted|in-network|years of experience|award)\b/i,
  de: /(spiel\w*|belohnung\w*|geschenk\w*|spielzeug|spielecke|kinderecke|kinderfreundlich\w*|aufkleber|fernseh\w*|bildschirm\w*|musik|notdienst|notfallnummer|abends|samstags|sonntags|wochenende|parkpl\w*|sprechen \w+isch|lachgas|sedierung|vollnarkose|dämmerschlaf|laser|mikroskop|3d|scanner|digitales röntgen|modernste|neueste technik|wohlfühl\w*|kopfhörer|ratenzahlung|finanzierung|jahre erfahrung|ausgezeichnet)/i,
  tr: /(oyun\w*|ödül\w*|hediye\w*|oyuncak\w*|çıkartma\w*|televizyon|ekran\w*|müzik|çocuk dostu|nöbet\w*|7\/24|hafta sonu|akşam saat\w*|otopark|sedasyon|uyutarak|genel anestezi|gülme gazı|lazer|mikroskop|3d|tarayıcı|dijital röntgen|son teknoloji|modern cihaz\w*|en yeni teknoloji|taksit\w*|yıllık deneyim|ödüllü)/i,
  es: /\b(juegos?|premios?|regalos?|juguetes?|pegatinas?|televisión|pantallas?|música|sala de juegos|urgencias 24|24 horas|fines de semana|sábados|aparcamiento|estacionamiento|sedación|óxido nitroso|láser|microscopio|3d|escáner|última tecnología|financiación|meses sin intereses|años de experiencia)\b/i,
};

/**
 * Sentences that state something about this practice — an amenity, a perk,
 * a phone line, equipment, hours — that the clinic did not put in its profile.
 * `known` is the clinic's own text (name, city, services): a feature named
 * there ("Behandlung von Angstpatienten mit Lachgas") is the clinic's claim
 * and passes.
 */
export function practiceClaims(text: string, language: string | undefined, known = ""): string[] {
  const l = lang2(language);
  const voice = PRACTICE_VOICE[l] ?? PRACTICE_VOICE.en;
  const features = PRACTICE_FEATURES[l] ?? PRACTICE_FEATURES.en;
  const knownLower = known.toLocaleLowerCase(l || "en");
  const out: string[] = [];
  for (const s of splitSentences(text)) {
    if (!voice.test(s)) continue;
    const m = s.match(features);
    if (!m) continue;
    if (knownLower.includes(m[0].toLocaleLowerCase(l || "en"))) continue;
    out.push(s);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Qualifiers ("usually", "can")

/** Words that soften a claim, per language. Turkish also hedges with the -ebil-/-abil- verb form. */
const HEDGES: Record<string, RegExp> = {
  en: /\b(usually|often|can|could|may|might|most|many|some|typically|generally|tend|tends|likely|sometimes|for most people|often)\b/gi,
  de: /\b(meist\w*|oft|häufig|kann|können|könnte\w*|in der regel|manchmal|eher|wahrscheinlich|typischerweise|gewöhnlich|vielen|viele|einige)\b/gi,
  tr: /(genelde|genellikle|çoğu zaman|çoğunlukla|bazen|sıklıkla|çoğunda|olası|[a-zçğıöşü]+(?:ebil|abil)[a-zçğıöşü]*)/gi,
  es: /\b(suele\w*|normalmente|puede\w*|a menudo|generalmente|casi|algunos|muchos|habitualmente|a veces)\b/gi,
  fr: /\b(souvent|généralement|peut|peuvent|parfois|la plupart|habituellement)\b/gi,
  it: /\b(spesso|di solito|può|possono|a volte|generalmente|la maggior parte)\b/gi,
  pt: /\b(geralmente|muitas vezes|pode|podem|às vezes|normalmente|a maioria)\b/gi,
  pl: /\b(zwykle|często|może|mogą|czasem|zazwyczaj|większość)\b/gi,
};

/**
 * The qualifiers that change what a sentence claims: how often, how likely.
 * Modal verbs ("can", "kann", "-ebilir") are left out of the screen-vs-voice
 * comparison: in "you can ask" or "sorabilirsiniz" they mean ability, and a
 * card that says "Ask" is not less careful.
 */
const FREQUENCY: Record<string, RegExp> = {
  en: /\b(usually|often|typically|generally|tend|tends|likely|sometimes|in most cases|for most people)\b/gi,
  de: /\b(meist\w*|oft|häufig|in der regel|manchmal|wahrscheinlich|typischerweise|gewöhnlich|in den meisten fällen)\b/gi,
  tr: /(genelde|genellikle|çoğunlukla|çoğu zaman|çoğu kişide|bazen|sıklıkla|çoğunda)/gi,
  es: /\b(suele\w*|normalmente|a menudo|generalmente|habitualmente|a veces|en la mayoría)\b/gi,
  fr: /\b(souvent|généralement|parfois|habituellement|la plupart du temps)\b/gi,
  it: /\b(spesso|di solito|a volte|generalmente)\b/gi,
  pt: /\b(geralmente|muitas vezes|às vezes|normalmente)\b/gi,
  pl: /\b(zwykle|często|czasem|zazwyczaj)\b/gi,
};

function frequencyCount(s: string, l: string): number {
  const re = FREQUENCY[l];
  return re ? (s.toLocaleLowerCase(l || "en").match(new RegExp(re.source, "gi")) ?? []).length : 0;
}

/**
 * Turkish "-ebilir" addressed to the viewer ("hekiminize sorabilirsiniz",
 * "yiyebilirsin") offers a possibility, it does not soften a claim; counting
 * it made every polite closing look like a hedge.
 */
const TR_INVITATION = /(?:ebil|abil)ir(?:siniz|sınız|sin|sın|iz|ız|im|ım)$/u;

export function hedgeCount(sentence: string, language: string | undefined): number {
  const l = lang2(language);
  const re = HEDGES[l];
  if (!re) return 0;
  const found = sentence.toLocaleLowerCase(l || "en").match(new RegExp(re.source, "gi")) ?? [];
  return l === "tr" ? found.filter((w) => !TR_INVITATION.test(w)).length : found.length;
}

/** The narration sentences that carry a qualifier, out of all of them. */
export function hedgeRatio(narration: string, language: string | undefined): { hedged: string[]; total: number; ratio: number } {
  const l = lang2(language);
  const sents = splitSentences(narration);
  const hedged = HEDGES[l] ? sents.filter((s) => hedgeCount(s, l) > 0) : [];
  return { hedged, total: sents.length, ratio: sents.length ? hedged.length / sents.length : 0 };
}

/**
 * Most of the narration hedged, so a well-established fact sounds as unsure
 * as a side effect that really varies. Turkish needs a lower bar: "-ebilir"
 * is a verb ending, so a writer told to "hedge where outcomes vary" puts it
 * on nearly every verb ("seçimi önem taşıyabilir … sınırlamak faydalı olabilir
 * … daha uygun olabilir … sınırlanabilir", the TR whitening video of the Nov
 * 2026 bench, 5 of 6 sentences). Returns the fix, naming the sentences.
 */
export function overHedged(narration: string, language: string | undefined): string | undefined {
  const l = lang2(language);
  const { hedged, total, ratio } = hedgeRatio(narration, l);
  const tooMany = l === "tr" ? total >= 4 && ratio > 0.5 : total >= 5 && ratio > 0.6;
  if (!tooMany) return undefined;
  const keep = Math.max(1, Math.floor(total / 3));
  const list = hedged
    .slice(0, 4)
    .map((s) => `"${s.length > 90 ? `${s.slice(0, 87)}…` : s}"`)
    .join(", ");
  return (
    `${hedged.length} of ${total} narration sentences are hedged (${list}). Keep a qualifier on at most ${keep}, the ones whose outcome really varies from person to person (how long, how much, whether a side effect comes), ` +
    `and say the rest plainly: what the treatment is, what is well established, what to do. Plain is not absolute: never add "always", "guaranteed", "no risk", "kesin", "garanti", "hiç" or a promise of a result`
  );
}

const tokens = (s: string, l: string) =>
  new Set(
    s
      .toLocaleLowerCase(l || "en")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .split(" ")
      // Stems, so "inceltmez"/"inceltmez." and "Zähne"/"Zähnen" still meet.
      .map((t) => t.slice(0, 6))
      .filter((t) => t.length > 2),
  );

function sharedShare(a: string, b: string, l: string): number {
  const A = tokens(a, l);
  const B = tokens(b, l);
  if (A.size < 2 || !B.size) return 0;
  let n = 0;
  for (const t of A) if (B.has(t)) n++;
  return n / A.size;
}

/**
 * On-screen lines that state as certain what the narration says with a
 * qualifier. A line is matched to the narration sentence it shares most of
 * its words with; when that sentence hedges and the line does not, the
 * qualifier was dropped on the way to the screen.
 */
/**
 * A compare side's label that is itself the qualifier ("Common: Short-lived
 * sensitivity", "Häufig: …"): the card hedges in its label (review round 1,
 * en/whitening-myths-debunked).
 */
const LABEL_QUALIFIER = /(?<!\p{L})(?:common|most common|typical|frequent|usual|likely|often|usually|häufig|meist\p{L}*|typisch|gewöhnlich|común|frecuente|habitual|a menudo|fréquent\p{L}*|courant\p{L}*|habituel\p{L}*|souvent|częst\p{L}*|typow\p{L}*|comune|frequente|comum)(?!\p{L})|çoğu|sık|yaygın|genelde|genellikle/iu;

export function droppedHedges(screen: string[], narration: string, language: string | undefined): { line: string; spoken: string }[] {
  const l = lang2(language);
  if (!HEDGES[l] || !narration.trim()) return [];
  // Matched clause by clause: "it usually has a temporary filling, so avoid
  // chewing hard things there" hedges the filling, not the instruction.
  // Whole sentences count too: "Inside, it's hollow now, and usually drier and
  // weaker than before." spreads the card's words over three clauses (KM-101).
  const sents = splitSentences(narration);
  const clauses = [...sents.flatMap((s) => s.split(/[,;:–—]\s+/u)), ...sents].map((c) => c.trim()).filter(Boolean);
  const out: { line: string; spoken: string }[] = [];
  for (const line of screen) {
    // A compare side's label ("After: A hollow tooth that's drier and weaker")
    // names the case; the claim is what follows it, so the label is taken off
    // instead of skipping the line (KM-101, US root-canal card, 2026-12-03).
    // A label with a short case ("Gut: helle Speisen", "Bigger break: filling
    // or crown") leaves too few words to claim anything and still passes.
    const claim = line.replace(/^[^:]{1,24}:\s+/u, "");
    if (claim !== line && LABEL_QUALIFIER.test(line.slice(0, line.length - claim.length))) continue;
    // Labels and list items ("Wasser, Joghurt") carry no claim to hedge.
    // Questions ask, they do not claim ("Whitening ruins enamel?").
    // A card with a frequency word ("çoğu kişide", which HEDGES does not list) keeps its qualifier (KM-133).
    if (tokens(claim, l).size < 3 || hedgeCount(line, l) > 0 || frequencyCount(line, l) > 0 || /[?？؟]\s*$/u.test(claim)) continue;
    let best: string | undefined;
    let bestShare = 0;
    for (const c of clauses) {
      const share = sharedShare(claim, c, l);
      if (share > bestShare) {
        best = c;
        bestShare = share;
      }
    }
    if (best && bestShare >= 0.6 && frequencyCount(best, l) > 0) out.push({ line, spoken: best });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Cards against the voice: order and strength

/** The words a card and a spoken sentence are compared on, not the glue words. */
const ORDER_STOP = new Set(
  "that this with your have from they them will what when then than there their about more just like been into also only very some most many much make makes made does doesn want here these those which while where would could should after before over under again being because".split(" "),
);

/** Content-word stems: "skipping"/"skip", "drinks"/"drink", "worse"/"worse". */
function contentStems(s: string, l: string): Set<string> {
  const out = new Set<string>();
  for (const raw of s.toLocaleLowerCase(l || "en").replace(/[^\p{L}\p{N}]+/gu, " ").split(" ")) {
    if (raw.length < 4 || ORDER_STOP.has(raw)) continue;
    let w = raw;
    if (l === "en") {
      if (/ies$/.test(w) && w.length > 5) w = `${w.slice(0, -3)}y`;
      else if (/ing$/.test(w) && w.length > 5) w = w.slice(0, -3);
      else if (/ed$/.test(w) && w.length > 4) w = w.slice(0, -2);
      else if (/s$/.test(w) && !/ss$/.test(w) && w.length > 4) w = w.slice(0, -1);
      if (/([b-df-hj-np-tv-z])\1$/.test(w)) w = w.slice(0, -1);
    }
    out.add(w.slice(0, 6));
  }
  return out;
}

type OrderScene = {
  kind: string;
  text?: string;
  heading?: string;
  caption?: string;
  sub?: string;
  items?: string[];
  left?: { label?: string; text?: string };
  right?: { label?: string; text?: string };
};

/**
 * The narration voices the cards in another order (KM-107). US whitening
 * video, paid quality week 2026-12-03: the compare card "Usually: Sensitivity
 * that fades / Worth a call: Pain that gets worse" came first and the list
 * "Ease the zing: Skip very hot or cold drinks, Ask about sensitivity
 * toothpaste…" second, while the voice said the tips first and the warning
 * second, so for about 11 s the viewer read one thing and heard the other.
 * Moving a cut cannot fix that; the order has to be the same.
 *
 * Each body card (not the hook or the closing) is matched to the narration
 * sentence holding the largest share of its content words (at least two words
 * and a third of the card); cards with no clear match are left out. The matched
 * sentences must come in screen order. Returns the first pair that does not.
 *
 * English only: the word matching has no stemming for other languages, and on
 * the published TR, ES and DE samples it paired cards with the wrong sentence
 * (5 false positives; quality-week-2026-12-03.test.ts).
 */
export function narrationOrder(scenes: readonly OrderScene[], narration: string, language: string | undefined): { first: string; second: string } | undefined {
  const l = lang2(language);
  if (l !== "en") return undefined;
  const sents = splitSentences(narration).map((t) => contentStems(t, l));
  if (sents.length < 3) return undefined;
  const shared = (words: Set<string>, ws: Set<string>) => {
    let n = 0;
    for (const w of words) if (ws.has(w)) n++;
    return n;
  };
  // Review round 1: a sentence that restates the hook ("Think whitening wears
  // your enamel down?") shares the topic's words with every card, so it is no
  // card's sentence.
  const hookWords = contentStems(scenes.filter((sc) => sc.kind === "hook").map((sc) => sc.text ?? "").join(" "), l);
  const restatesHook = sents.map((ws) => hookWords.size >= 2 && shared(hookWords, ws) >= 2 && shared(hookWords, ws) / hookWords.size >= 1 / 3);
  const matched: { card: string; at: number }[] = [];
  for (const sc of scenes) {
    if (sc.kind === "hook" || sc.kind === "cta") continue;
    const card = [sc.text, sc.heading, sc.caption, sc.sub, ...(sc.items ?? []), sc.left?.label, sc.left?.text, sc.right?.label, sc.right?.text].filter(Boolean).join(" / ");
    const words = contentStems(card, l);
    if (words.size < 2) continue;
    const counts = sents.map((ws, i) => (restatesHook[i] ? 0 : shared(words, ws)));
    const bestN = Math.max(...counts);
    const at = counts.indexOf(bestN);
    // Two sentences equally close: no clear match, so the card says nothing about the order.
    if (counts.filter((n) => n === bestN).length > 1) continue;
    if (bestN >= 2 && bestN / words.size >= 1 / 3) matched.push({ card, at });
  }
  for (let i = 1; i < matched.length; i++) if (matched[i].at < matched[i - 1].at) return { first: matched[i - 1].card, second: matched[i].card };
  return undefined;
}

/** "go easy on", "try not to": a softer instruction than a card's "No …". */
const SOFTENED: Record<string, RegExp> = {
  en: /\b(go easy on|take it easy on|try not to|try to avoid|limit|cut back on|cut down on|keep [^.,;]{0,24} to a minimum|easy on)\b/iu,
};

/**
 * A card that forbids ("No spitting", "No straws") while the voice only asks to
 * go easy (KM-106). US implant-recovery video, paid quality week 2026-12-03:
 * list "Your first 24 hours: No vigorous rinsing / No spitting / No straws",
 * narration "For day one, go easy on rinsing, spitting and straws; they can
 * disturb the healing spot." The voice is weaker than the card and than the
 * usual first-day instructions, and "go easy on straws" is not English.
 * Returns each softening narration sentence once, with the cards it softens.
 */
export function softenedProhibitions(screen: readonly string[], narration: string, language: string | undefined): { spoken: string; lines: string[] }[] {
  const l = lang2(language);
  const soft = SOFTENED[l];
  if (!soft || !narration.trim()) return [];
  const sents = splitSentences(narration);
  const found = new Map<string, string[]>();
  for (const line of screen) {
    const m = line.match(/^(?:[^:]{1,30}:\s*)?no\s+(\p{L}[^.!?]*)$/iu);
    if (!m) continue;
    const words = contentStems(m[1], l);
    if (!words.size) continue;
    const spoken = sents.find((t) => {
      const ws = contentStems(t, l);
      return [...words].some((w) => ws.has(w)) && soft.test(t);
    });
    if (spoken) found.set(spoken, [...(found.get(spoken) ?? []), line]);
  }
  return [...found].map(([spoken, lines]) => ({ spoken, lines }));
}

/**
 * Hedging piled on until it sounds like a disclaimer: two qualifiers in one
 * sentence ("genelde ilk günlerde görülebilir"), or most sentences of the
 * narration hedged. Returns the fix, or nothing.
 */
export function stackedHedges(narration: string, language: string | undefined): string | undefined {
  const l = lang2(language);
  if (!HEDGES[l]) return undefined;
  const sents = splitSentences(narration);
  if (!sents.length) return undefined;
  // Turkish stacks most easily ("genelde … görülebilir"); elsewhere three
  // ordinary qualifiers in one sentence still read naturally ("some … can … usually").
  const double = sents.find((s) => hedgeCount(s, l) >= (l === "tr" ? 2 : 4));
  if (double) return `"${double}" stacks qualifiers — keep one per claim and say the rest plainly`;
  return overHedged(narration, l);
}

// ---------------------------------------------------------------------------
// Language

/** Very common function words; enough to tell which language a sentence is in. */
// No word that is also an everyday word of another language here (KM-62):
// Spanish "es" is German "es", Portuguese "do" is Polish (and English) "do",
// Turkish "de"/"da" are French, Spanish and Portuguese "de"/"da". Each sent
// a correct sentence back as "not in <language>" until the topic was lost:
// "Hält es an oder pocht es, lassen Sie es bald zahnärztlich abklären." (de),
// "Do herbaty nakładki trafiają do pudełka." (pl).
const STOPWORDS: Record<string, string[]> = {
  en: ["the", "and", "is", "are", "your", "you", "it", "of", "to", "with", "not", "quite", "really", "what", "this", "that", "for", "can", "usually"],
  es: ["el", "la", "los", "las", "lo", "un", "una", "y", "son", "no", "que", "para", "con", "tu", "su", "del", "importante"],
  de: ["der", "die", "das", "und", "ist", "sind", "nicht", "sie", "ihr", "ihre", "mit", "für", "ein", "eine", "auf", "zu"],
  tr: ["ve", "bir", "bu", "için", "ile", "değil", "mi", "ama", "çok", "daha", "sonra", "gibi", "olan"],
  fr: ["le", "la", "les", "et", "est", "sont", "pas", "vous", "votre", "avec", "pour", "un", "une", "des"],
  it: ["il", "gli", "è", "non", "per", "con", "una", "che", "del", "della", "sono"],
  pt: ["os", "é", "não", "para", "com", "um", "uma", "que", "dos", "você"],
  pl: ["jest", "nie", "się", "że", "czy", "jak", "dla", "przez"],
};

function counts(sentence: string): Record<string, number> {
  const words = sentence.toLocaleLowerCase().replace(/[^\p{L}\s]+/gu, " ").split(/\s+/).filter(Boolean);
  const out: Record<string, number> = {};
  for (const [l, list] of Object.entries(STOPWORDS)) out[l] = words.filter((w) => list.includes(w)).length;
  return out;
}

/**
 * "Not quite" in each language: how a myth is answered without an absolute.
 * The prompts give the writer ONLY its own language's phrase. A prompt that
 * listed several ("Pek sayılmaz", "Nicht ganz", "No del todo") got a German
 * card that opened "Pek sayılmaz: Die frische Zahnoberfläche…" (bench, Nov 2026).
 */
export const NOT_QUITE: Record<string, string> = {
  en: "Not quite",
  tr: "Pek sayılmaz",
  de: "Nicht ganz",
  es: "No del todo",
  fr: "Pas tout à fait",
  it: "Non proprio",
  pt: "Não exatamente",
  pl: "Nie do końca",
  ja: "そうとも限りません",
  ar: "ليس تماماً",
};

export function notQuite(language: string | undefined): string {
  return NOT_QUITE[lang2(language)] ?? NOT_QUITE.en;
}

/** English phrases models carry into other languages from an English prompt. */
const ENGLISH_CARRYOVER = /\b(not quite|not really|usually not|here's why|fun fact|pro tip)\b/i;

/**
 * Sentences (or on-screen lines) written in another language than the video:
 * an English "Not quite." on a Turkish card, a Spanish opening line in a US
 * caption. Japanese and Arabic are not checked (their scripts make a stray
 * Latin sentence obvious to the reviewers already).
 */
export function wrongLanguage(lines: string[], language: string | undefined): string[] {
  const l = lang2(language);
  if (!STOPWORDS[l]) return [];
  const out: string[] = [];
  for (const line of lines.flatMap(splitSentences)) {
    if (l !== "en" && ENGLISH_CARRYOVER.test(line)) {
      out.push(line);
      continue;
    }
    // Another language's "not quite", carried over from an example.
    const lower = line.toLocaleLowerCase();
    if (Object.entries(NOT_QUITE).some(([k, v]) => k !== l && k !== "en" && lower.includes(v.toLocaleLowerCase()))) {
      out.push(line);
      continue;
    }
    const c = counts(line);
    const own = c[l] ?? 0;
    const [other, n] = Object.entries(c)
      .filter(([k]) => k !== l)
      .sort((a, b) => b[1] - a[1])[0];
    // Two clear function words of another language and more of them than of
    // the video's own: that sentence is in the other language.
    if (other && n >= 2 && n > own + 1) out.push(line);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Register

/** Stock openers and a register too casual for a practice's feed, per language. */
const OFF_REGISTER: Record<string, RegExp> = {
  en: /\b(most folks|folks|funky|zippy|dodge|gonna|wanna|y'all|super easy|no biggie|totally)\b/i,
  de: /^\s*wissen sie\b|\bwissen sie was\b|\bkrass\b|\bmega\b|\bsuper easy\b/i,
  tr: /^\s*biliyor muydunuz|\bsüper kolay\b|\bkanka\b/i,
  es: /^\s*¿sabías que|\bsúper fácil\b|\bguay\b/i,
};

export function offRegister(text: string, language: string | undefined): string[] {
  const re = OFF_REGISTER[lang2(language)];
  if (!re) return [];
  return splitSentences(text)
    .map((s) => s.match(re)?.[0]?.trim())
    .filter((m): m is string => !!m);
}
