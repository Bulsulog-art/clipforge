/**
 * checkNumbers: do the figures in one script sentence agree with one fact?
 *
 * Deterministic, no model. It reads figures written in English or Turkish
 * (digits or words), finds each one's unit, and accepts the sentence only if
 * every figure sits inside one of the fact's ranges *of the same kind*
 * (durations are converted, so "half an hour" meets a 15-30 minute range), and
 * every "N in M" is exactly one of the fact's ratios. A figure-like word it
 * cannot read ("hundreds", "forever", a vague "most" on a fact that states a
 * proportion) makes the sentence fail: when unsure, it rejects.
 *
 * What it reads (see facts.test.ts for the full regression list):
 *  - digits: 1450, 1,450 and 1.450 and 1 500 (thousands), 0.4 and 0,4 and .9
 *    (decimals), full-width and Arabic-Indic digits, glued units (5000ppm, 10x)
 *  - English words: zero-nineteen, tens, hundred/thousand/million/billion,
 *    twice/thrice/once, double/triple, half, a third, two-thirds, a quarter,
 *    dozen
 *  - Turkish words: bir-dokuz, on-doksan, yüz/bin/milyon/milyar with case
 *    suffixes (üçte, biri, ikisi), yarı/yarım/yarısı, çeyrek, yüzde N, %N
 *  - ratios: "N in M", "N in every M", "N out of M"; Turkish "3'te 1",
 *    "üçte bir", "her üç kişiden biri"; Arabic "N من M"
 *  - proportions not written as "N in M" ("2 of 3", "two of every three",
 *    "2/3", "two-thirds", "half of") are read as percentages, so they must
 *    match a percent range, never a ratio
 *  - units: %, percent, (percentage) points/puan, ppm, times/x/fold/kat,
 *    N times a day/year (günde/yılda N kez), hours a day, minute/hour/day/
 *    week/month/year and dakika/saat/gün/hafta/ay/yıl/sene, ages (age 7,
 *    7-year-old, 7 yaşında), visits/seans, cases/vaka, teeth/diş
 *
 * Limits: a figure with no unit is compared with every range of the fact by
 * value alone; it does not know which noun a figure belongs to ("25% had
 * mucositis" passes when 25% is the peri-implantitis figure); "one", "a",
 * "bir", "on", "altı" and "yüz" count only next to a unit or inside a ratio,
 * because they are also ordinary words; languages other than English and
 * Turkish are read for digits only.
 */
import type { FactUnit, NumericRange, Ratio } from "./types.js";

export type NumberCheck = { ok: boolean; unmatched: string[] };

export type Dim = "duration" | "percent" | "ppm" | "times" | "per-day" | "per-year" | "hours-per-day" | "visit" | "cases" | "teeth" | "currency" | "per-week";

const MIN = 1, HOUR = 60, DAY = 1440, WEEK = 7 * DAY, MONTH = 30.44 * DAY, YEAR = 365.25 * DAY;

const UNIT_DIM: Record<FactUnit, readonly [Dim, number]> = {
  second: ["duration", MIN / 60],
  minute: ["duration", MIN],
  hour: ["duration", HOUR],
  day: ["duration", DAY],
  week: ["duration", WEEK],
  month: ["duration", MONTH],
  year: ["duration", YEAR],
  "age-months": ["duration", MONTH],
  "age-years": ["duration", YEAR],
  percent: ["percent", 1],
  ppm: ["ppm", 1],
  "times-per-day": ["per-day", 1],
  "times-per-year": ["per-year", 1],
  "hours-per-day": ["hours-per-day", 1],
  visit: ["visit", 1],
  times: ["times", 1],
  teeth: ["teeth", 1],
  cases: ["cases", 1],
};

// ---------- words ----------

const EN_ONES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const EN_TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const EN_SCALE: Record<string, number> = { hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9 };
const TR_ONES: Record<string, number> = { sıfır: 0, bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9 };
const TR_TENS: Record<string, number> = { on: 10, yirmi: 20, otuz: 30, kırk: 40, elli: 50, altmış: 60, yetmiş: 70, seksen: 80, doksan: 90 };
const TR_SCALE: Record<string, number> = { yüz: 100, bin: 1e3, milyon: 1e6, milyar: 1e9 };
/** Number words that are also ordinary words: figures only beside a unit or in a ratio. */
const WEAK = new Set(["one", "a", "an", "bir", "on", "altı", "yüz", "bin"]);
/** Turkish case/possessive endings a number word may carry. Ordinal endings are not here on purpose. */
const TR_SUFFIX = /^(?:'?(?:y?[ıiuü]|s[ıiuü]|n?[ıiuü]n|[ae]|y[ae]|n?d[ae]|n?t[ae]|n?d[ae]n|n?t[ae]n|[ıiuü]nd[ae]|[ıiuü]nd[ae]n|[ae]r|ş[ae]r|l[ae]r|l[ae]rd[ae]|s[ıiuü]n[ae]|s[ıiuü]nd[ae]|s[ıiuü]nd[ae]n))?$/;
const TR_LOCATIVE = /^(?:'?n?[dt][ae])$/;
const FRACTION_DEN: Record<string, number> = {
  half: 2, halves: 2, third: 3, thirds: 3, quarter: 4, quarters: 4, fourth: 4, fourths: 4, fifth: 5, fifths: 5,
  sixth: 6, sixths: 6, seventh: 7, sevenths: 7, eighth: 8, eighths: 8, ninth: 9, ninths: 9, tenth: 10, tenths: 10,
};
/** Figure-like words that state an amount nobody can check. */
const VAGUE = new Set([
  "forever", "lifelong", "lifetime", "dozens", "hundreds", "thousands", "millions", "billions", "countless", "umpteen",
  "sonsuza", "ömür", "yüzlerce", "binlerce", "milyonlarca", "onlarca", "düzinelerce",
]);
/** Vague proportion words: rejected on a fact that states a proportion (use its figure instead). */
const VAGUE_PROPORTION = new Set(["most", "majority", "minority", "çoğu", "çoğunluğu", "çoğunluk", "azınlık"]);
const MOST_OK_NEXT = new Set(["common", "commonly", "likely", "important", "effective", "often", "frequent", "frequently", "widely", "strongly", "useful", "serious", "severe", "recent", "recently", "popular", "bad", "chewing"]);

export type Unit = { dim: Dim; factor: number };
const U = (dim: Dim, factor = 1): Unit => ({ dim, factor });

const EN_UNITS: Record<string, Unit> = {
  second: U("duration", MIN / 60), seconds: U("duration", MIN / 60), secs: U("duration", MIN / 60),
  minute: U("duration", MIN), minutes: U("duration", MIN), min: U("duration", MIN), mins: U("duration", MIN),
  hour: U("duration", HOUR), hours: U("duration", HOUR), hr: U("duration", HOUR), hrs: U("duration", HOUR),
  day: U("duration", DAY), days: U("duration", DAY),
  week: U("duration", WEEK), weeks: U("duration", WEEK), wk: U("duration", WEEK), wks: U("duration", WEEK),
  month: U("duration", MONTH), months: U("duration", MONTH),
  year: U("duration", YEAR), years: U("duration", YEAR), yr: U("duration", YEAR), yrs: U("duration", YEAR),
  percent: U("percent"), percentage: U("percent"), points: U("percent"), point: U("percent"), pts: U("percent"),
  ppm: U("ppm"),
  times: U("times"), fold: U("times"), x: U("times"),
  visit: U("visit"), visits: U("visit"), appointment: U("visit"), appointments: U("visit"),
  case: U("cases"), cases: U("cases"),
  tooth: U("teeth"), teeth: U("teeth"),
};
const TR_UNITS: [string, Unit][] = [
  ["dakika", U("duration", MIN)], ["dk", U("duration", MIN)], ["saat", U("duration", HOUR)], ["gün", U("duration", DAY)],
  ["hafta", U("duration", WEEK)], ["ay", U("duration", MONTH)], ["yıl", U("duration", YEAR)], ["sene", U("duration", YEAR)],
  ["yaş", U("duration", YEAR)], ["puan", U("percent")], ["kat", U("times")], ["kez", U("times")], ["kere", U("times")],
  ["defa", U("times")], ["seans", U("visit")], ["ziyaret", U("visit")], ["randevu", U("visit")], ["vaka", U("cases")], ["diş", U("teeth")],
];
const TR_UNIT_SUFFIX = /^(?:l[ıiuü]k)?(?:l[ae]r)?(?:y?[ıiuü]|s[ıiuü]|n?[ıiuü]n|y?[ae]|n?[dt][ae]|n?[dt][ae]n|[ıiuü]nd[ae]|[ıiuü]n[ae]|d[ıiuü]r|t[ıiuü]r|[ıiuü]nd[ae]n)?(?:d[ıiuü]r)?$/;
/** Hedge words that may sit inside a ratio ("her 3 kişiden yaklaşık 2'si"). */
const APPROX = ["yaklaşık", "aşağı", "yukarı", "about", "around", "roughly", "approximately"];
/** Idioms where a number word is not a figure: "two-way", "iki yönlü", "iki yanındaki". */
const IDIOM_NEXT = /^(way|sided|yön|yan|taraf)/;
const FILLER = new Set(["more", "full", "whole", "extra", "further", "additional", "entire", "daha", "tam", "-"]);

function unitOf(word: string): Unit | null {
  const en = EN_UNITS[word];
  if (en) return en;
  for (const [stem, u] of TR_UNITS) {
    if (word.startsWith(stem) && TR_UNIT_SUFFIX.test(word.slice(stem.length))) return u;
  }
  return null;
}

/** A word's number value: { value, scale?, weak, suffix } or null. */
function wordNumber(word: string): { value: number; kind: "ones" | "tens" | "scale"; weak: boolean; suffix: string } | null {
  if (word in EN_ONES) return { value: EN_ONES[word]!, kind: "ones", weak: WEAK.has(word), suffix: "" };
  if (word in EN_TENS) return { value: EN_TENS[word]!, kind: "tens", weak: false, suffix: "" };
  if (word in EN_SCALE) return { value: EN_SCALE[word]!, kind: "scale", weak: false, suffix: "" };
  const tables: [Record<string, number>, "ones" | "tens" | "scale"][] = [[TR_ONES, "ones"], [TR_TENS, "tens"], [TR_SCALE, "scale"]];
  let best: { value: number; kind: "ones" | "tens" | "scale"; weak: boolean; suffix: string } | null = null;
  for (const [table, kind] of tables)
    for (const stem of Object.keys(table)) {
      if (!word.startsWith(stem)) continue;
      const rest = word.slice(stem.length);
      if (!TR_SUFFIX.test(rest)) continue;
      if (!best || stem.length > word.length - best.suffix.length) best = { value: table[stem]!, kind, weak: WEAK.has(stem) || rest !== "", suffix: rest };
    }
  // A Turkish stem with a suffix is weak unless the stem cannot be an ordinary word.
  if (best && best.suffix && !["bir", "on", "altı", "yüz", "bin"].some((s) => word.startsWith(s))) best.weak = false;
  return best;
}

// ---------- tokens ----------

type Tok =
  | { t: "num"; v: number; text: string; weak: boolean; suffix: string; end: number }
  | { t: "word"; w: string }
  | { t: "sym"; s: string };

function normalize(s: string): string {
  let t = s.normalize("NFKC");
  t = t.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
  t = t.replace(/٫/g, ".").replace(/٬/g, ",").replace(/٪/g, "%");
  t = t.replace(/[‐-―−﹘﹣]/g, "-").replace(/[    ]/g, " ").replace(/[’ʼ`´]/g, "'");
  // Upper-case I: dotless in Turkish words, dotted in English ones ("In" -> "in", "IŞIK" -> "ışık").
  t = t.replace(/\p{L}+/gu, (w) => (w.includes("I") ? w.replace(/I/g, /[çğıöşüÇĞÖŞÜİ]/.test(w) ? "ı" : "i") : w));
  t = t.replace(/İ/g, "i").toLowerCase();
  // Glued figures: "5000ppm" -> "5000 ppm", "10x" -> "10 x", "1in3" -> "1 in 3".
  t = t.replace(/(?<![\p{L}\d.,])(\d+(?:[.,]\d+)*)(?=\p{L})/gu, "$1 ");
  t = t.replace(/(?<=\s)(in|of)(?=\d)/g, "$1 ");
  return t;
}

const NUM_RE = String.raw`(?<![\p{L}\d])(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?(?![\d,]\d)|[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?(?![\d.]\d)|\d{1,3}(?: \d{3})+(?![\d.,]?\d)|\d+,\d+|\d*\.\d+|\d+)`;
const TOKEN_RE = new RegExp(String.raw`(?<num>${NUM_RE})|(?<word>\p{L}+)|(?<sym>[%\-\/'()+£€$¥₺])`, "gu");

function parseDigits(s: string): number {
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ""));
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) return Number(s.replace(/\./g, "").replace(",", "."));
  if (/ /.test(s)) return Number(s.replace(/ /g, ""));
  return Number(s.replace(",", "."));
}

function tokenize(sentence: string): Tok[] {
  const raw: Tok[] = [];
  for (const m of normalize(sentence).matchAll(TOKEN_RE)) {
    if (m.groups!.num) raw.push({ t: "num", v: parseDigits(m.groups!.num), text: m.groups!.num, weak: false, suffix: "", end: 0 });
    else if (m.groups!.word) raw.push({ t: "word", w: m.groups!.word });
    else raw.push({ t: "sym", s: m.groups!.sym! });
  }
  // Apostrophe suffixes: "3'te" -> number 3 with suffix "te".
  const toks: Tok[] = [];
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i]!, b = raw[i + 1], c = raw[i + 2];
    if (a.t === "num" && b?.t === "sym" && b.s === "'" && c?.t === "word") {
      toks.push({ ...a, suffix: c.w });
      i += 2;
      continue;
    }
    toks.push(a);
  }
  return toks;
}

// ---------- figures ----------

export type Figure =
  | { kind: "ratio"; count: number; outOf: number; text: string }
  | { kind: "value"; value: number; unit: Unit | null; text: string; approx?: true }
  | { kind: "vague"; text: string; proportion: boolean };

/** Read a number (digits or words, optionally scaled) starting at i. */
function readNumber(toks: Tok[], i: number): { v: number; next: number; weak: boolean; suffix: string; text: string } | null {
  const t = toks[i];
  if (!t) return null;
  if (t.t === "num") {
    let v = t.v, next = i + 1;
    const s = toks[next];
    if (s?.t === "word" && (s.w in EN_SCALE || ["milyon", "milyar", "bin"].includes(s.w)) && !t.suffix) {
      v *= EN_SCALE[s.w] ?? TR_SCALE[s.w]!;
      next++;
    }
    return { v, next, weak: false, suffix: t.suffix, text: t.text };
  }
  if (t.t !== "word") return null;
  if (t.w === "a" || t.w === "an") {
    const s = toks[i + 1];
    if (s?.t === "word" && (s.w in EN_SCALE || s.w === "dozen")) return { v: s.w === "dozen" ? 12 : EN_SCALE[s.w]!, next: i + 2, weak: false, suffix: "", text: `a ${s.w}` };
    return { v: 1, next: i + 1, weak: true, suffix: "", text: t.w };
  }
  if (t.w === "dozen") return { v: 12, next: i + 1, weak: false, suffix: "", text: "dozen" };
  let total = 0, current = 0, next = i, weak = true, suffix = "", words: string[] = [], seen = false;
  while (next < toks.length) {
    const tk = toks[next]!;
    if (tk.t === "sym" && tk.s === "-" && seen && toks[next + 1]?.t === "word" && wordNumber((toks[next + 1] as { w: string }).w)) { next++; continue; }
    if (tk.t === "word" && tk.w === "and" && seen && toks[next + 1]?.t === "word" && (toks[next + 1] as { w: string }).w in EN_ONES === false && (toks[next + 1] as { w: string }).w in EN_TENS) { next++; continue; }
    if (tk.t !== "word") break;
    const n = wordNumber(tk.w);
    if (!n) break;
    if (suffix) break; // a suffixed word ends the run ("üçte bir" is two numbers)
    if (n.kind === "scale") {
      if (n.value === 100) current = (current || 1) * 100;
      else { total += (current || 1) * n.value; current = 0; }
    } else if (seen && n.kind === "ones" && current % 10 !== 0) break; // "one two" is not 12
    else if (seen && n.kind === "tens" && current !== 0 && current % 100 !== 0) break;
    else current += n.value;
    if (!n.weak) weak = false;
    suffix = n.suffix;
    words.push(tk.w);
    seen = true;
    next++;
  }
  if (!seen) return null;
  if (words.length > 1) weak = false;
  return { v: total + current, next, weak, suffix, text: words.join(" ") };
}

const isWord = (t: Tok | undefined, ...ws: string[]): boolean => t?.t === "word" && ws.includes(t.w);

/** Frequency after a multiplier: "a day", "per day", "daily", "a year"... */
function frequencyAfter(toks: Tok[], i: number): { dim: Dim; next: number } | null {
  const a = toks[i], b = toks[i + 1];
  if (isWord(a, "daily")) return { dim: "per-day", next: i + 1 };
  if (isWord(a, "yearly", "annually")) return { dim: "per-year", next: i + 1 };
  if (isWord(a, "weekly")) return { dim: "per-week", next: i + 1 };
  if (isWord(a, "a", "per", "each", "every") && b?.t === "word") {
    if (b.w === "day") return { dim: "per-day", next: i + 2 };
    if (b.w === "year") return { dim: "per-year", next: i + 2 };
    if (b.w === "week") return { dim: "per-week", next: i + 2 };
  }
  return null;
}

/** Every figure a sentence states, as checkNumbers reads them (exported for the pipeline gate, dental/fact-wire.ts). */
export function extractFigures(sentence: string): Figure[] {
  const toks = tokenize(sentence);
  const figs: Figure[] = [];
  let pendingUnit: Unit | null = null; // a prefix unit (%, yüzde, age) carried across "92-97"
  let prefixFreq: Dim | null = null; // "günde", "yılda"
  let lastValue: { idx: number } | null = null;

  for (let i = 0; i < toks.length; ) {
    const t = toks[i]!;

    // Prefix units.
    if (t.t === "sym" && t.s === "%") {
      if (readNumber(toks, i + 1)) { pendingUnit = U("percent"); i++; continue; }
      // trailing "%" after a figure: handled when the figure was read
      i++;
      continue;
    }
    if (t.t === "sym" && "£€$¥₺".includes(t.s)) { pendingUnit = U("currency"); i++; continue; }
    if (t.t === "word") {
      if (t.w === "yüzde") { pendingUnit = U("percent"); i++; continue; }
      if (t.w === "age" || t.w === "aged" || t.w === "ages") { if (readNumber(toks, i + 1)) { pendingUnit = U("duration", YEAR); i++; continue; } }
      if (t.w === "günde" || t.w === "günlük") { prefixFreq = "per-day"; i++; continue; }
      if (t.w === "yılda" || t.w === "senede") { prefixFreq = "per-year"; i++; continue; }
      if (t.w === "haftada") { prefixFreq = "per-week"; i++; continue; }
      if (VAGUE.has(t.w)) { figs.push({ kind: "vague", text: t.w, proportion: false }); i++; continue; }
      if (t.w === "for" && isWord(toks[i + 1], "life")) { figs.push({ kind: "vague", text: "for life", proportion: false }); i += 2; continue; }
      if (VAGUE_PROPORTION.has(t.w)) {
        const n = toks[i + 1];
        if (!(t.w === "most" && n?.t === "word" && MOST_OK_NEXT.has(n.w))) figs.push({ kind: "vague", text: t.w, proportion: true });
        i++;
        continue;
      }
      // twice / thrice / once / double / triple
      const mult: Record<string, number> = { twice: 2, thrice: 3, once: 1, double: 2, doubles: 2, doubled: 2, triple: 3, triples: 3, tripled: 3 };
      if (t.w in mult) {
        const f = frequencyAfter(toks, i + 1);
        if (f) { figs.push({ kind: "value", value: mult[t.w]!, unit: U(f.dim), text: t.w }); i = f.next; continue; }
        if (t.w !== "once") figs.push({ kind: "value", value: mult[t.w]!, unit: U("times"), text: t.w });
        i++;
        continue;
      }
      // half / yarım / çeyrek + unit ("half an hour"), else a proportion ("half of").
      if (t.w === "half" || t.w === "yarım" || t.w === "yarı" || t.w === "yarısı" || t.w === "çeyrek" || t.w === "quarter") {
        const frac = t.w === "çeyrek" || t.w === "quarter" ? 0.25 : 0.5;
        let j = i + 1;
        if (isWord(toks[j], "of") && isWord(toks[j + 1], "a", "an")) j++;
        if (isWord(toks[j], "a", "an")) j++;
        const u = toks[j]?.t === "word" ? unitOf((toks[j] as { w: string }).w) : null;
        if (u && u.dim === "duration") { figs.push({ kind: "value", value: frac, unit: u, text: `${t.w} ${(toks[j] as { w: string }).w}` }); i = j + 1; continue; }
        if (t.w === "quarter" && !isWord(toks[i - 1], "a", "one")) { i++; continue; }
        figs.push({ kind: "value", value: frac * 100, unit: U("percent"), text: t.w });
        i++;
        continue;
      }
    }

    const n = readNumber(toks, i);
    if (!n) { i++; continue; }
    let j = n.next;

    // Turkish locative ratio: "3'te 1", "üçte bir".
    if (n.suffix && TR_LOCATIVE.test(n.suffix)) {
      const m = readNumber(toks, j);
      if (m) { figs.push({ kind: "ratio", count: m.v, outOf: n.v, text: `${n.text}'${n.suffix} ${m.text}` }); i = m.next; pendingUnit = null; continue; }
    }
    // Turkish "her M kişiden N".
    if (isWord(toks[i - 1], "her") && toks[j]?.t === "word" && /(?:d|t)[ae]n$/.test((toks[j] as { w: string }).w)) {
      let a = j + 1;
      while (isWord(toks[a], ...APPROX)) a++;
      const m = readNumber(toks, a);
      if (m) { figs.push({ kind: "ratio", count: m.v, outOf: n.v, text: `her ${n.text} … ${m.text}` }); i = m.next; continue; }
    }
    // English ratios: "N in M", "N in every M", "N out of M"; Arabic "N من M".
    {
      let k = j;
      let isRatio = false;
      if (isWord(toks[k], "in")) { k++; if (isWord(toks[k], "every", "each")) k++; isRatio = true; }
      else if (isWord(toks[k], "out") && isWord(toks[k + 1], "of")) { k += 2; isRatio = true; }
      else if (isWord(toks[k], "من")) { k++; isRatio = true; }
      const m = isRatio ? readNumber(toks, k) : null;
      if (m && !(toks[m.next]?.t === "word" && unitOf((toks[m.next] as { w: string }).w)?.dim === "duration")) {
        figs.push({ kind: "ratio", count: n.v, outOf: m.v, text: `${n.text} in ${m.text}` });
        i = m.next;
        continue;
      }
      // Other proportions: "2 of 3", "two of every three", "2/3", "two-thirds", "a third of".
      k = j;
      if (isWord(toks[k], "of")) { k++; if (isWord(toks[k], "every", "each")) k++; }
      else if (toks[k]?.t === "sym" && (toks[k] as { s: string }).s === "/") k++;
      else k = -1;
      const d = k > 0 ? readNumber(toks, k) : null;
      if (n.text === "24" && d?.text === "7") { i = d.next; continue; } // "24/7" is opening hours, not a figure
      if (d && d.v > 0) {
        figs.push({ kind: "value", value: (n.v / d.v) * 100, unit: U("percent"), text: `${n.text}/${d.text}`, approx: true });
        i = d.next;
        continue;
      }
      let f = j;
      if (toks[f]?.t === "sym" && (toks[f] as { s: string }).s === "-") f++;
      const fw = toks[f];
      if (fw?.t === "word" && fw.w in FRACTION_DEN && (fw.w.endsWith("s") || isWord(toks[f + 1], "of"))) {
        // "a quarter of an hour", "three quarters of a day": a duration
        let g = f + 1;
        if (isWord(toks[g], "of")) g++;
        if (isWord(toks[g], "a", "an")) g++;
        const du = toks[g]?.t === "word" ? unitOf((toks[g] as { w: string }).w) : null;
        if (du && du.dim === "duration") {
          figs.push({ kind: "value", value: n.v / FRACTION_DEN[fw.w]!, unit: du, text: `${n.text} ${fw.w} of ${(toks[g] as { w: string }).w}` });
          i = g + 1;
          continue;
        }
        figs.push({ kind: "value", value: (n.v / FRACTION_DEN[fw.w]!) * 100, unit: U("percent"), text: `${n.text} ${fw.w}`, approx: true });
        i = f + 1;
        continue;
      }
    }

    // Unit after the number (skipping fillers and hyphens).
    let unit: Unit | null = null;
    let k = j;
    for (let skip = 0; skip <= 2 && k < toks.length; skip++) {
      const tk = toks[k]!;
      if (tk.t === "sym" && tk.s === "%") { unit = U("percent"); k++; break; }
      if (tk.t === "word") {
        if (tk.w === "per" && isWord(toks[k + 1], "cent")) { unit = U("percent"); k += 2; break; }
        if (tk.w === "percentage" && isWord(toks[k + 1], "points", "point")) { unit = U("percent"); k += 2; break; }
        const u = unitOf(tk.w);
        if (u) { unit = u; k++; break; }
        if (FILLER.has(tk.w)) { k++; continue; }
        break;
      }
      if (tk.t === "sym" && tk.s === "-") { k++; continue; }
      break;
    }
    if (unit) {
      if (unit.dim === "times") {
        const f = frequencyAfter(toks, k);
        if (f) { unit = U(f.dim); k = f.next; }
        else if (prefixFreq) unit = U(prefixFreq);
      } else if (unit.dim === "duration" && unit.factor === HOUR && isWord(toks[k], "a", "per") && isWord(toks[k + 1], "day")) {
        unit = U("hours-per-day");
        k += 2;
      }
      if (unit.dim === "duration" && unit.factor === HOUR && prefixFreq === "per-day") unit = U("hours-per-day");
      if (isWord(toks[k], "old")) k++;
    }
    const connectorAfter = isWord(toks[k], "to", "or", "and", "ila", "ile", "veya") || (toks[k]?.t === "sym" && (toks[k] as { s: string }).s === "-");
    if (!connectorAfter && unit) prefixFreq = null;

    // A weak word ("one", "a", "bir", "on") is a figure only beside a unit.
    if (n.weak && (!unit || !unitMatchesLanguage(n.text, toks, k - 1) || !["duration", "per-day", "per-year", "per-week", "hours-per-day", "percent"].includes(unit.dim))) { i = j; continue; }
    // "two-way", "iki yönlü": not a figure.
    if (!unit && n.text.length > 0 && /^\p{L}/u.test(n.text)) {
      let x = j;
      if (toks[x]?.t === "sym" && (toks[x] as { s: string }).s === "-") x++;
      if (toks[x]?.t === "word" && IDIOM_NEXT.test((toks[x] as { w: string }).w)) { i = x + 1; continue; }
    }

    // Range ends share a unit: "3 to 8 months", "%92-97", "2800 or 5000 ppm".
    if (!unit && pendingUnit) unit = pendingUnit;
    if (!unit) {
      let c = j;
      if (isWord(toks[c], "to", "or", "and", "ila", "ile", "veya", "until", "till") || (toks[c]?.t === "sym" && (toks[c] as { s: string }).s === "-")) {
        c++;
        if (isWord(toks[c - 1], "ya") && isWord(toks[c], "da")) c++;
        const m = readNumber(toks, c);
        if (m) {
          // find the unit of the next number by a dry run
          const rest = extractFigures(toks.slice(c).map(tokText).join(" "));
          const first = rest[0];
          if (first && first.kind === "value" && first.unit) unit = first.unit;
          if (unit && unit.dim === "duration" && unit.factor === HOUR && prefixFreq === "per-day") unit = U("hours-per-day");
        }
      }
    }
    figs.push({ kind: "value", value: n.v, unit, text: n.text });
    lastValue = { idx: figs.length - 1 };
    // keep a prefix unit across a range connector only
    if (!connectorAfter) pendingUnit = null;
    i = k;
  }
  void lastValue;
  return figs;
}

/** "on day 3" must not read as "ten days": a weak word takes only a unit of its own language. */
function unitMatchesLanguage(numberText: string, toks: Tok[], unitIdx: number): boolean {
  const u = toks[unitIdx];
  if (!u || u.t !== "word") return true; // "%" and other symbols
  if (numberText === "a" || numberText === "an") return u.w in EN_UNITS && EN_UNITS[u.w]!.dim === "duration";
  const turkishNumber = /^(bir|on|altı|yüz|bin)/.test(numberText) && !["one", "a", "an"].includes(numberText);
  const englishUnit = u.w in EN_UNITS || u.w === "old" || u.w === "cent" || u.w === "points" || u.w === "day" || u.w === "year" || u.w === "week";
  return turkishNumber ? !englishUnit : englishUnit;
}

function tokText(t: Tok): string {
  if (t.t === "num") return t.suffix ? `${t.text}'${t.suffix}` : t.text;
  if (t.t === "word") return t.w;
  return t.s;
}

const close = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

function inRange(v: number, min: number, max: number, tolerance = 0): boolean {
  return (v > min || close(v, min) || v >= min - tolerance) && (v < max || close(v, max) || v <= max + tolerance);
}

/**
 * Do the figures in a sentence agree with a fact? See the file header for
 * what is read. A sentence with no figures passes.
 */
export function checkNumbers(sentence: string, fact: { numbers: readonly NumericRange[]; ratios: readonly Ratio[] }): NumberCheck {
  const unmatched: string[] = [];
  const statesProportion = fact.ratios.length > 0 || fact.numbers.some((r) => r.unit === "percent");
  for (const f of extractFigures(sentence)) {
    if (f.kind === "vague") {
      if (!f.proportion || statesProportion) unmatched.push(f.text);
      continue;
    }
    if (f.kind === "ratio") {
      if (!fact.ratios.some((r) => r.count === f.count && r.outOf === f.outOf)) unmatched.push(f.text);
      continue;
    }
    const ok = fact.numbers.some((r) => valueFits(f, r));
    if (!ok) unmatched.push(f.text);
  }
  return { ok: unmatched.length === 0, unmatched };
}

/** A range's dimension and its factor to the dimension's base unit (minutes for durations). */
export function rangeDim(r: Pick<NumericRange, "unit">): readonly [Dim, number] {
  return UNIT_DIM[r.unit];
}

/**
 * Does one value figure sit inside one range? Same dimension (durations
 * converted), or by value alone when the figure has no unit. The one range
 * test: checkNumbers uses it for every value figure.
 */
export function valueFits(f: Extract<Figure, { kind: "value" }>, r: NumericRange): boolean {
  if (!f.unit) return inRange(f.value, r.min, r.max);
  const [dim, factor] = UNIT_DIM[r.unit];
  if (dim !== f.unit.dim) return false;
  // fractions turned into percentages ("two-thirds" = 66.7) may round by half a point
  const tol = f.approx ? 0.5 : 0;
  return inRange(f.value * f.unit.factor, r.min * factor, r.max * factor, tol * factor);
}
