/**
 * Narration text → what the TTS voice should actually read.
 *
 * The narrator writes for the eye as well as the ear: "z. B.", "%20",
 * "20-22 Stunden", "2x täglich", "Dr.", "fırça/ip", "¡Pide cita!". OpenAI's
 * TTS takes plain text only (no SSML), so everything a voice could misread
 * is spelled out here, per language, and punctuation is shaped for calm
 * prosody: sentence breaks where a section ends, commas for dashes and
 * brackets, no exclamation marks (they make tts-1 sound like an advert).
 *
 * Only the audio is affected; the plan keeps the narrator's text.
 */

import { knownAcronyms, respellings } from "./lexicon.js";
import { plNumbersToWords, trNumbersToWords } from "./spoken-numbers.js";

type Lang = "tr" | "de" | "es" | "en" | "fr" | "it" | "pt" | "pl" | "ar" | "ja";

/** Letters and digits either side: a token boundary that works for ş, ß, ñ, ł. */
const B = "(?<![\\p{L}\\p{N}])";
const E = "(?![\\p{L}\\p{N}])";
const NUM = "(\\d+(?:[.,]\\d+)?)";

type Rule = [RegExp, string | ((...m: string[]) => string)];

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** "z. B." matches "z.B." and "z. B." (the inner dots may or may not have a space; the last one keeps its space). */
const esc = (s: string) => s.split(/\.\s?/).map(escRe).join("\\.\\s?").replace(/\\s\?$/, "");
const cap = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);
/** Whole tokens only; a lower-case abbreviation also matches capitalised at a sentence start ("Z. B." → "Zum Beispiel"). */
const abbr = (map: Record<string, string>, flags = "gu"): Rule[] =>
  Object.entries(map).flatMap(([k, v]) => {
    const pairs: [string, string][] = [[k, v]];
    if (/^\p{Ll}/u.test(k)) pairs.push([cap(k), cap(v)]);
    return pairs.map(([kk, vv]): Rule => [new RegExp(`${B}${esc(kk)}${kk.endsWith(".") ? "" : E}`, flags), vv]);
  });

/** Abbreviations a TTS voice reads letter by letter or skips. */
const ABBREVIATIONS: Partial<Record<Lang, Record<string, string>>> = {
  tr: { "Dr.": "Doktor", "Dt.": "Diş hekimi", "Prof.": "Profesör", "Doç.": "Doçent", "Uzm.": "Uzman", "vb.": "ve benzeri", "vs.": "vesaire", "örn.": "örneğin", "yak.": "yaklaşık", "bkz.": "bakınız", "DSÖ": "Dünya Sağlık Örgütü" },
  // PZR: tts-1-hd read "Eine PZR dauert…" as "Dann passiert er…" (round trip
  // through gpt-4o-transcribe, Nov 2026); the written-out form is what a
  // patient understands anyway. Aligner, Bleaching and Veneers were read
  // correctly as written, and respelled they got worse, so they stay.
  de: { PZR: "professionelle Zahnreinigung", KFO: "Kieferorthopädie", "Dr.": "Doktor", "Prof.": "Professor", "z. B.": "zum Beispiel", "d. h.": "das heißt", "u. a.": "unter anderem", "bzw.": "beziehungsweise", "usw.": "und so weiter", "ca.": "circa", "evtl.": "eventuell", "ggf.": "gegebenenfalls", "inkl.": "inklusive", "sog.": "sogenannte", "WHO": "Weltgesundheitsorganisation" },
  es: { "Dra.": "doctora", "Dr.": "doctor", "p. ej.": "por ejemplo", "etc.": "etcétera", "aprox.": "aproximadamente", "Uds.": "ustedes", "Ud.": "usted", "OMS": "Organización Mundial de la Salud" },
  en: { "Dr.": "Doctor", "e.g.": "for example", "i.e.": "that is", "etc.": "et cetera", "vs.": "versus", "approx.": "approximately", "WHO": "World Health Organization" },
  fr: { "p. ex.": "par exemple", "etc.": "et cetera", "env.": "environ" },
  // "ad es." and "per es." first, or "es." inside them gives "ad ad esempio".
  it: { "Dott.ssa": "dottoressa", "Dott.": "dottor", "ecc.": "eccetera", "ad es.": "ad esempio", "per es.": "per esempio", "es.": "ad esempio", "ca.": "circa" },
  pt: { "Dra.": "doutora", "Dr.": "doutor", "p. ex.": "por exemplo", "etc.": "et cetera", "aprox.": "aproximadamente" },
  pl: { "np.": "na przykład", "itd.": "i tak dalej", "itp.": "i tym podobne", "ok.": "około", "m.in.": "między innymi" },
};

const RANGE: Partial<Record<Lang, string>> = { tr: "ile", de: "bis", es: "a", en: "to", fr: "à", pt: "a" };
const PERCENT: Partial<Record<Lang, string>> = { de: "Prozent", es: "por ciento", en: "percent", fr: "pour cent", it: "per cento", pt: "por cento", pl: "procent", ar: "بالمئة", ja: "パーセント" };
const AND: Partial<Record<Lang, string>> = { tr: "ve", de: "und", es: "y", en: "and", fr: "et", it: "e", pt: "e", pl: "i", ar: "و" };
const OR: Partial<Record<Lang, string>> = { tr: "ya da", de: "oder", es: "o", en: "or", fr: "ou", it: "o", pt: "ou", pl: "lub", ar: "أو" };
const ROUND_THE_CLOCK: Partial<Record<Lang, string>> = { tr: "7 gün 24 saat", de: "rund um die Uhr", es: "las 24 horas", en: "twenty-four seven", fr: "24 heures sur 24", it: "24 ore su 24", pt: "24 horas por dia", pl: "całą dobę" };
/** "2x" — [one, many]. */
const TIMES: Partial<Record<Lang, [string, string]>> = { tr: ["kez", "kez"], de: ["Mal", "Mal"], es: ["vez", "veces"], en: ["time", "times"], fr: ["fois", "fois"], it: ["volta", "volte"], pt: ["vez", "vezes"], pl: ["raz", "razy"] };
/** Units after a number — [one, many]. Polish and Arabic inflect by count in ways a table can't, so they keep the symbol. */
const UNITS: Partial<Record<Lang, Record<string, [string, string]>>> = {
  tr: { mm: ["milimetre", "milimetre"], cm: ["santimetre", "santimetre"], ml: ["mililitre", "mililitre"], mg: ["miligram", "miligram"], "°C": ["derece", "derece"], dk: ["dakika", "dakika"], sn: ["saniye", "saniye"] },
  de: { mm: ["Millimeter", "Millimeter"], cm: ["Zentimeter", "Zentimeter"], ml: ["Milliliter", "Milliliter"], mg: ["Milligramm", "Milligramm"], "°C": ["Grad", "Grad"], "Min.": ["Minute", "Minuten"], min: ["Minute", "Minuten"], "Std.": ["Stunde", "Stunden"] },
  es: { mm: ["milímetro", "milímetros"], cm: ["centímetro", "centímetros"], ml: ["mililitro", "mililitros"], mg: ["miligramo", "miligramos"], "°C": ["grado", "grados"], min: ["minuto", "minutos"] },
  en: { mm: ["millimeter", "millimeters"], cm: ["centimeter", "centimeters"], ml: ["milliliter", "milliliters"], mg: ["milligram", "milligrams"], "°C": ["degree Celsius", "degrees Celsius"], min: ["minute", "minutes"], hrs: ["hour", "hours"], hr: ["hour", "hours"] },
  fr: { mm: ["millimètre", "millimètres"], cm: ["centimètre", "centimètres"], ml: ["millilitre", "millilitres"], mg: ["milligramme", "milligrammes"], "°C": ["degré", "degrés"], min: ["minute", "minutes"] },
  it: { mm: ["millimetro", "millimetri"], cm: ["centimetro", "centimetri"], ml: ["millilitro", "millilitri"], mg: ["milligrammo", "milligrammi"], "°C": ["grado", "gradi"], min: ["minuto", "minuti"] },
  pt: { mm: ["milímetro", "milímetros"], cm: ["centímetro", "centímetros"], ml: ["mililitro", "mililitros"], mg: ["miligrama", "miligramas"], "°C": ["grau", "graus"], min: ["minuto", "minutos"] },
  ja: { mm: ["ミリ", "ミリ"] },
};

const isOne = (n: string) => /^1(?:[.,]0+)?$/.test(n);

function langOf(language: string | undefined): Lang | undefined {
  const l = (language ?? "").toLowerCase().slice(0, 2);
  return (["tr", "de", "es", "en", "fr", "it", "pt", "pl", "ar", "ja"] as const).find((x) => x === l);
}

/** Things that are never spoken: emoji, links, @handles, {placeholders}, markdown marks, hashtags' "#". */
function stripUnspoken(t: string): string {
  return t
    .normalize("NFC")
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}️‍]/gu, "")
    .replace(/\bhttps?:\/\/\S+|\bwww\.\S+/giu, "")
    .replace(/\{[^{}]*\}/g, "")
    .replace(/(^|\s)@[\p{L}\p{N}_.]+/gu, "$1")
    .replace(/#(?=\p{L})/gu, "")
    .replace(/[*_`~]+(?=[\p{L}\p{N}])|(?<=[\p{L}\p{N}.!?])[*_`~]+/gu, "");
}

/**
 * In Turkish, capital "I" is the dotless ı: "Implant" is read "ımplant".
 * Text written on an English keyboard (or by a model) often capitalises
 * dotted-i words that way. Stems here all start with a dotted i; none
 * of them begins a real dotless-ı word (ılık, ışık, ısı, ızgara...).
 */
const TR_DOTTED_I = /(?<![\p{L}\p{N}])I(?=(?:mplant|nterdental|yi|yileş|lk|çin|laç|ltihap|nce|ster|htiyaç|şlem|ğne|ki|le|nvizalayn)\p{L}*)/gu;

function numbers(t: string, lang: Lang | undefined): string {
  if (!lang) return t;
  const n = NUM;
  // 24/7 first, before "/" becomes "or".
  // Turkish writes it the other way round: "7/24".
  if (lang === "tr") t = t.replace(new RegExp(`${B}7\\s?/\\s?24${E}`, "gu"), ROUND_THE_CLOCK.tr!);
  if (ROUND_THE_CLOCK[lang]) t = t.replace(new RegExp(`${B}24\\s?/\\s?7${E}`, "gu"), ROUND_THE_CLOCK[lang]!);
  // Ranges: "20-22" read as "twenty minus twenty-two" or one number. Not dates/phone numbers (a third part).
  // Opening hours ("9.00-18.00") and phone numbers ("+90 532-123", "0532-123") are not ranges.
  if (RANGE[lang])
    t = t.replace(new RegExp(`(?<![\\d.,/–+-])${n}\\s?[-–—]\\s?${n}(?![\\d]|[-–/.,]\\d)`, "gu"), (m, a: string, b: string, off: number, all: string) =>
      (/^\d{1,2}[.:]\d{2}$/.test(a) && /^\d{1,2}[.:]\d{2}$/.test(b)) || /^0\d/.test(a) || /\+\d*\s?$/.test(all.slice(0, off)) ? m : `${a} ${RANGE[lang]} ${b}`,
    );
  // Percent. Turkish writes and says it first ("%20" → "yüzde 20"), also when written after.
  if (lang === "tr") {
    t = t.replace(new RegExp(`%\\s?${n}`, "gu"), "yüzde $1").replace(new RegExp(`${n}\\s?%`, "gu"), "yüzde $1");
  } else if (PERCENT[lang]) {
    t = t.replace(new RegExp(`${n}\\s?[%٪]`, "gu"), `$1 ${PERCENT[lang]}`);
  }
  // "2x täglich", "3 x al día" — not "2x2".
  const times = TIMES[lang];
  if (times) t = t.replace(new RegExp(`${B}(\\d+)\\s?[x×](?![\\p{L}\\p{N}]|\\s?\\d)`, "gu"), (_m, d: string) => `${d} ${isOne(d) ? times[0] : times[1]}`);
  // English may hyphenate a unit before its noun ("a 5-mm gap"). A Turkish
  // suffix after the symbol ("3,5 mm'lik") joins the spelled-out word with no
  // apostrophe ("milimetrelik", KM-147): the apostrophe belongs to the
  // abbreviation, and the suffix was already written for the spoken word.
  const gap = lang === "en" ? "(\\s|-)?" : "(\\s)?";
  const apostrophe = lang === "tr" ? "(?:['’](?=\\p{L}))?" : "";
  for (const [sym, [one, many]] of Object.entries(UNITS[lang] ?? {})) {
    const s = sym.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    t = t.replace(new RegExp(`${n}${gap}${s}${sym.endsWith(".") ? "" : E}${apostrophe}`, "gu"), (m, d: string, sep: string | undefined, off: number, all: string) => {
      const single = isOne(d) || (lang === "en" && (sep === "-" || enAttributive(all.slice(0, off), all.slice(off + m.length))));
      return `${d} ${single ? one : many}`;
    });
  }
  return t;
}

/**
 * English: a unit before the noun it measures is singular ("a 3.5 millimeter
 * pocket", not "a 3.5 millimeters pocket", KM-148). Read from the words
 * around it, and only where they leave no doubt (review of PR #339):
 *  - after "a"/"an" the phrase can only be attributive ("a 2 min timer"),
 *    unless a preposition, verb or conjunction follows the unit;
 *  - after "the", "that", "every", "your"… both readings exist ("that 4 mm
 *    pocket", but "every 2 hrs take a break", "the 10 ml your dentist gave
 *    you", "the 30 min following a meal"), so the singular needs a noun this
 *    list knows after the unit. An unknown noun keeps the plural, as before
 *    the rule: "the 2 minutes rule" is a smaller slip than "every 2 hour".
 * Written without a hyphen: a voice can read one after a number as "minus"
 * or as a range.
 */
const EN_ARTICLE = /(?<![\p{L}\p{N}])an?\s$/iu;
const EN_DETERMINER = /(?<![\p{L}\p{N}])(?:the|this|that|each|every|any|another|your|our|their|its|my|his|her)\s$/iu;
const EN_NOT_A_NOUN =
  /^\s(?:of|in|on|at|to|from|for|by|with|within|between|into|per|a|an|the|and|or|but|is|are|was|were|will|would|can|may|should|than|then|before|after|until|when|while|if|so|as|away|apart|each|every|we|you|it|they|this|that|these|those|later|ago|more|less|not)(?!\p{L})/iu;
const EN_MEASURED_NOUN =
  /^\s(?:pocket|gap|space|spacing|opening|hole|crack|chip|cut|incision|margin|layer|depth|recession|overjet|overbite|shift|movement|implant|screw|post|brush|head|strip|tray|cup|cap|spoon|syringe|dose|tablet|pill|capsule|timer|rule|appointment|visit|session|wait|window|break|routine|interval|period|limit|mark|minimum|maximum|check|checkup|check-up|cleaning|rinse|soak|step|habit|video|walk)s?(?![\p{L}\p{N}])/iu;
function enAttributive(before: string, after: string): boolean {
  if (!/^\s\p{L}/u.test(after)) return false;
  if (EN_ARTICLE.test(before)) return !EN_NOT_A_NOUN.test(after);
  return EN_DETERMINER.test(before) && EN_MEASURED_NOUN.test(after);
}

/**
 * German "PZR" in the case its sentence needs (KM-146). One fixed expansion
 * gave "Nach der professionelle Zahnreinigung" (V1, 2026-12-06): the
 * adjective takes its ending from the word before it. After a dative or
 * genitive determiner ("der", "einer", "Ihrer", "zur") it is
 * "professionellen", after a dative preposition with no article ("nach PZR")
 * "professioneller", otherwise "professionelle". With an adjective in between
 * it takes that adjective's ending, read from the word before the adjective
 * ("bei Ihrer nächsten PZR" → "nächsten professionellen", "mit regelmäßiger
 * PZR" → "regelmäßiger professioneller"; a verb is not an adjective: "Wir
 * empfehlen PZR" stays "professionelle"). In a compound ("PZR-Termin") the
 * case-neutral "Zahnreinigungs-" is used, and an abbreviation introduced in
 * brackets after its own long form ("die professionelle Zahnreinigung (PZR)")
 * is said once.
 */
const DE_DATIVE_DETERMINERS = new Set(["der", "einer", "dieser", "jeder", "jener", "ihrer", "unserer", "meiner", "deiner", "seiner", "eurer", "keiner", "zur"]);
const DE_DATIVE_PREPOSITIONS = new Set(["nach", "bei", "mit", "von", "zu", "seit", "aus", "vor", "wegen", "statt", "trotz", "während", "dank"]);
function dePzr(t: string): string {
  t = t.replace(/(Zahnreinigung)\s*\(\s*(?:kurz:?\s*)?PZR\s*\)/giu, "$1");
  return t.replace(/(?<![\p{L}\p{N}])(?:(\p{L}+)(\s+))?PZR(?![\p{L}\p{N}])(-(?=\p{L}))?/gu, (_m, word: string | undefined, space: string | undefined, hyphen: string | undefined, off: number, all: string) => {
    const before = `${word ?? ""}${space ?? ""}`;
    if (hyphen) return `${before}Zahnreinigungs-`;
    const prev = (word ?? "").toLowerCase();
    let adjective = DE_DATIVE_DETERMINERS.has(prev) ? "professionellen" : DE_DATIVE_PREPOSITIONS.has(prev) ? "professioneller" : "professionelle";
    // An adjective between the determiner (or preposition) and PZR: lower case, ending in -en or -er.
    if (word && adjective === "professionelle" && /^\p{Ll}/u.test(word) && /e[nr]$/.test(prev)) {
      const governing = (all.slice(0, off).match(/(\p{L}+)\s+$/u)?.[1] ?? "").toLowerCase();
      if (prev.endsWith("en") && DE_DATIVE_DETERMINERS.has(governing)) adjective = "professionellen";
      else if (prev.endsWith("er") && DE_DATIVE_PREPOSITIONS.has(governing)) adjective = "professioneller";
    }
    const opensSentence = !word && /(?:^|[.!?…:]\s*|\n\s*)$/u.test(all.slice(0, off));
    return `${before}${opensSentence ? cap(adjective) : adjective} Zahnreinigung`;
  });
}

function symbols(t: string, lang: Lang | undefined): string {
  if (lang && AND[lang]) t = t.replace(/\s[&+]\s/g, ` ${AND[lang]} `).replace(/(?<=\p{L})&(?=\p{L})/gu, ` ${AND[lang]} `);
  // "fırça/ip" → "fırça ya da ip"; Japanese has no spaces to put around it.
  if (lang && OR[lang]) t = t.replace(/(?<=\p{L})\s?\/\s?(?=\p{L})/gu, ` ${OR[lang]} `);
  return t;
}

const NUMBERED = /^\s*\d+[.)]\s+/;

/**
 * "1." / "2)" at the start of a line is a list marker only in a real list:
 * two or more numbered lines in a row (blank lines between them allowed).
 * A lone "2. Molar dişte…" keeps its number, for the ordinal step to read.
 * Runs before the numbers are spelled out, which would hide the marker.
 */
function stripListNumbers(t: string): string {
  const lines = t.split("\n");
  const filled = lines.map((l, i) => [l, i] as const).filter(([l]) => l.trim());
  const strip = new Set<number>();
  filled.forEach(([l, i], k) => {
    if (NUMBERED.test(l) && (NUMBERED.test(filled[k - 1]?.[0] ?? "") || NUMBERED.test(filled[k + 1]?.[0] ?? ""))) strip.add(i);
  });
  return lines.map((l, i) => (strip.has(i) ? l.replace(NUMBERED, "") : l)).join("\n");
}

/**
 * Prosody through punctuation. Each line (a section in the narrator's text)
 * ends a sentence, so the voice pauses there; dashes and brackets become
 * commas (tts-1 runs straight through a dash); "!" becomes "." (a calm
 * clinician, not an advert); "…" becomes a plain stop, not a hesitation.
 */
function prosody(t: string): string {
  return t
    .split(/\n+/)
    .map((l) => l.replace(/^\s*[-•–—*]\s+/, "").trim())
    .filter(Boolean)
    .map((l) => (/[.!?…:;,。？！]$/.test(l) ? l : `${l}.`))
    .join(" ")
    .replace(/¡/g, "")
    .replace(/[!！]+/g, (m) => (m.includes("！") ? "。" : "."))
    .replace(/\?[!.]+|\?{2,}/g, "?")
    .replace(/(?:\.\.\.|…)+(?=\s*$|\s+\p{Lu})/gu, ".")
    .replace(/(?:\.\.\.|…)+/g, ",")
    .replace(/\s*;\s*/g, ", ")
    .replace(/\s+[—–-]\s+|(?<=\p{L})—(?=\p{L})/gu, ", ")
    .replace(/\s*\(([^()]*)\)\s*/g, (_m, inner: string) => `, ${inner.trim()}, `)
    .replace(/\s+([,.?:])/g, "$1")
    .replace(/,\s*([.?:])/g, "$1")
    .replace(/([.?])[.,]+/g, "$1")
    .replace(/,{2,}/g, ",")
    .replace(/^[\s,.]+/, "")
    .replace(/([.?!,:])(?=\p{L})/gu, "$1 ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function speechText(text: string, language: string | undefined): string {
  const lang = langOf(language);
  let t = stripListNumbers(stripUnspoken(text));
  // Before the table below, whose one fixed form cannot follow the sentence's case.
  if (lang === "de") t = dePzr(t);
  for (const [re, to] of abbr(ABBREVIATIONS[lang ?? "en"] && lang ? ABBREVIATIONS[lang]! : {})) t = t.replace(re, to as string);
  // Brand names spelled the way the language's speakers say them (lexicon.ts).
  for (const [re, to] of abbr(respellings(lang), "giu")) t = t.replace(re, to as string);
  if (lang === "tr") t = t.replace(TR_DOTTED_I, "İ");
  t = numbers(t, lang);
  t = symbols(t, lang);
  // Where grammar decides how a number is said (spoken-numbers.ts): Turkish suffixes, Polish case.
  if (lang === "tr") t = trNumbersToWords(t);
  if (lang === "pl") t = plNumbersToWords(t);
  return prosody(t);
}

export type SpokenFormProblem = { code: "decimal" | "roman" | "acronym" | "unspoken" | "symbol"; text: string };

/**
 * What the voice would still misread after speechText, or what speechText
 * drops although the narrator meant it to be heard (design §3.1, KM-139).
 * Run on the narration before it goes to the voice; each finding goes to the
 * narrator's extra pass (narrate.ts voiceSlips), never blocks a video.
 *  - decimal: the other language's decimal mark ("3.5" in German, "3,5" in
 *    English, read "thirty-five"). Turkish decimals are spelled out.
 *  - roman: "II", "IV" (read as letters).
 *  - acronym: two or more capitals the language's abbreviation table and the
 *    lexicon do not know (read letter by letter, or as a word).
 *  - unspoken: a link, @handle, hashtag or emoji: speechText removes it, so
 *    the sentence around it no longer makes sense.
 *  - symbol: =, <, >, ~, § and the like, which no table spells out.
 */
export function spokenFormProblems(text: string, language: string | undefined): SpokenFormProblem[] {
  const lang = langOf(language);
  const out: SpokenFormProblem[] = [];
  const raw = text.normalize("NFC");
  for (const m of raw.matchAll(/\bhttps?:\/\/\S+|\bwww\.\S+|(?:^|\s)[@#][\p{L}\p{N}_.]+|[\p{Extended_Pictographic}]/gu)) out.push({ code: "unspoken", text: m[0].trim() });
  const spoken = speechText(text, language);
  // The other language's decimal mark: "3.5" in German or Polish, "3,5" in English (read "thirty-five").
  // Three digits after the mark are a thousands group, not a decimal.
  const wrongMark = lang === "en" || lang === "ja" ? "," : ".";
  if (lang && lang !== "tr" && lang !== "ar")
    for (const m of spoken.matchAll(/(?<![\p{N}.,])\d+([.,])(\d+)(?![\p{N}]|[.,]\d)/gu)) if (m[1] === wrongMark && m[2].length !== 3) out.push({ code: "decimal", text: m[0] });
  for (const m of spoken.matchAll(/(?<![\p{L}\p{N}])(?:II|III|IV|VI|VII|VIII|IX|XI|XII)(?![\p{L}\p{N}])/gu)) out.push({ code: "roman", text: m[0] });
  const known = new Set([...Object.keys(ABBREVIATIONS[lang ?? "en"] ?? {}), ...knownAcronyms(lang), "OK"]);
  for (const m of spoken.matchAll(/(?<![\p{L}\p{N}])\p{Lu}{2,6}(?![\p{L}\p{N}])/gu)) {
    if (known.has(m[0]) || /^(?:II|III|IV|VI|VII|VIII|IX|XI|XII)$/.test(m[0])) continue;
    out.push({ code: "acronym", text: m[0] });
  }
  for (const m of spoken.matchAll(/[=<>~§^|\\]/gu)) out.push({ code: "symbol", text: m[0] });
  return out;
}
