/**
 * Every number a text states, with the unit it counts, in all ten profile
 * languages (shoot-card.ts: a card may not state a number, or a number of
 * something, that the approved script does not).
 *
 * Unlike number-words.ts (the golden fact check, which skips "one" because it
 * is mostly an article), this counts everything a viewer could take as a
 * quantity: "1", "bir", "a", "ein", "one"; halves ("yarım", "half", "anderthalb"
 * 1.5); ordinals and fractions' parts ("üçüncü", "üçte"); Arabic-Indic,
 * full-width and kanji digits; Arabic duals ("أسبوعين" two weeks).
 * Each mention carries the unit that follows it, one or two words on (day,
 * week, month, year, hour, minute, second, times, percent, age), so "2 hours"
 * and "2 full days" are not "2 weeks", and "by age 1" is not "6 months".
 *
 * Articles and words that are also ordinary words (a, ein, un, bir; Turkish
 * "altı" under / "yedi" ate, Italian "sei" you are / "prima" before, French
 * "neuf" new, Polish "drugi" other) and "first" count only next to a unit or another
 * number: "A soft brush" states no number, "a week" and "üçte bir" do.
 *
 * Over-reading is the safe direction here: a card that says a number the
 * script did not is sent back once, then left out; the video never depends on
 * it. Pure and dependency-free.
 */

export type Unit = "day" | "week" | "month" | "year" | "hour" | "minute" | "second" | "times" | "percent" | "age";
export type Mention = { n: number; unit?: Unit };

const lang2 = (l: string | undefined) => (l ?? "").toLowerCase().slice(0, 2);

/** Number words per language: exact tokens (lower case). */
const WORDS: Record<string, Record<string, number>> = {
  tr: {
    bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10,
    yirmi: 20, otuz: 30, kırk: 40, elli: 50, altmış: 60, yetmiş: 70, seksen: 80, doksan: 90, bin: 1000,
    yarım: 0.5, buçuk: 0.5,
  },
  en: {
    one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30,
    forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, half: 0.5, first: 1,
    third: 3, fourth: 4, fifth: 5, sixth: 6, couple: 2,
  },
  de: {
    ein: 1, eine: 1, einen: 1, einem: 1, einer: 1, eins: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9,
    zehn: 10, elf: 11, zwölf: 12, zwanzig: 20, dreißig: 30, vierzig: 40, fünfzig: 50, hundert: 100, halb: 0.5, halbe: 0.5, halben: 0.5,
    halbes: 0.5, anderthalb: 1.5, eineinhalb: 1.5, ersten: 1, erste: 1, zweiten: 2, zweite: 2, dritten: 3, dritte: 3,
  },
  es: {
    un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12,
    quince: 15, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, cien: 100, medio: 0.5, media: 0.5, primer: 1, primera: 1,
    primero: 1, tercer: 3, tercera: 3, tercero: 3,
  },
  fr: {
    un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, quinze: 15,
    vingt: 20, trente: 30, quarante: 40, cinquante: 50, cent: 100, demi: 0.5, demie: 0.5, premier: 1, première: 1, deuxième: 2, troisième: 3,
  },
  it: {
    un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12,
    quindici: 15, venti: 20, trenta: 30, quaranta: 40, cinquanta: 50, cento: 100, mezzo: 0.5, mezza: 0.5, primo: 1, prima: 1,
    terzo: 3, terza: 3,
  },
  pt: {
    um: 1, uma: 1, dois: 2, duas: 2, três: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12,
    quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, cem: 100, meio: 0.5, meia: 0.5, primeiro: 1, primeira: 1,
    terceiro: 3, terceira: 3,
  },
  pl: {
    jeden: 1, jedna: 1, jedno: 1, jednego: 1, jednej: 1, dwa: 2, dwie: 2, dwóch: 2, dwoma: 2, dwiema: 2, trzy: 3, trzech: 3, trzema: 3,
    cztery: 4, czterech: 4, pięć: 5, pięciu: 5, sześć: 6, sześciu: 6, siedem: 7, osiem: 8, dziewięć: 9, dziesięć: 10, dziesięciu: 10,
    dwanaście: 12, piętnaście: 15, dwadzieścia: 20, trzydzieści: 30, sto: 100, pół: 0.5, półtora: 1.5, półtorej: 1.5,
    pierwszy: 1, pierwsza: 1, drugi: 2, druga: 2, trzeci: 3, trzecia: 3,
  },
  ar: {
    واحد: 1, واحدة: 1, اثنان: 2, اثنين: 2, اثنتين: 2, ثلاثة: 3, ثلاث: 3, أربعة: 4, أربع: 4, خمسة: 5, خمس: 5, ستة: 6, ست: 6,
    سبعة: 7, سبع: 7, ثمانية: 8, ثماني: 8, تسعة: 9, تسع: 9, عشرة: 10, عشر: 10, عشرين: 20, عشرون: 20, ثلاثين: 30, مئة: 100, مائة: 100,
    نصف: 0.5,
  },
};

/** Spanish, French, Italian and Portuguese 1-99, built (veinticuatro, vingt-quatre, ventiquattro, quarantotto, vinte e dois is two tokens). */
function romance(): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = { es: {}, fr: {}, it: {}, pt: {} };
  // es
  const esU = ["", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve"];
  const esTeen = ["diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve"];
  const esT = ["", "", "veinte", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
  const veinti = ["", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
  esU.forEach((w, i) => w && (out.es[w] = i));
  esTeen.forEach((w, i) => (out.es[w] = 10 + i));
  esT.forEach((w, i) => w && (out.es[w] = i * 10));
  veinti.forEach((w, i) => w && (out.es[w] = 20 + i));
  Object.assign(out.es, { veintiún: 21, veintiuna: 21, dieciseis: 16, veintidos: 22, veintitres: 23, veintiseis: 26 });
  // fr
  const frU = ["", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf"];
  const frTeen = ["dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
  const frT = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"];
  frU.forEach((w, i) => w && (out.fr[w] = i));
  frTeen.forEach((w, i) => (out.fr[w] = 10 + i));
  for (let t = 2; t <= 6; t++) {
    out.fr[frT[t]] = t * 10;
    out.fr[`${frT[t]}-et-un`] = t * 10 + 1;
    for (let u = 2; u <= 9; u++) out.fr[`${frT[t]}-${frU[u]}`] = t * 10 + u;
  }
  frTeen.forEach((w, i) => (out.fr[`soixante-${w}`] = 70 + i));
  out.fr["soixante-et-onze"] = 71;
  out.fr["quatre-vingts"] = 80;
  out.fr["quatre-vingt"] = 80;
  for (let u = 1; u <= 9; u++) out.fr[`quatre-vingt-${frU[u]}`] = 80 + u;
  frTeen.forEach((w, i) => (out.fr[`quatre-vingt-${w}`] = 90 + i));
  // it
  const itU = ["", "uno", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove"];
  const itTeen = ["dieci", "undici", "dodici", "tredici", "quattordici", "quindici", "sedici", "diciassette", "diciotto", "diciannove"];
  const itT = ["", "", "venti", "trenta", "quaranta", "cinquanta", "sessanta", "settanta", "ottanta", "novanta"];
  itU.forEach((w, i) => w && (out.it[w] = i));
  itTeen.forEach((w, i) => (out.it[w] = 10 + i));
  for (let t = 2; t <= 9; t++) {
    out.it[itT[t]] = t * 10;
    for (let u = 1; u <= 9; u++) {
      const stem = u === 1 || u === 8 ? itT[t].slice(0, -1) : itT[t];
      out.it[stem + (u === 3 ? "tré" : itU[u])] = t * 10 + u;
      if (u === 3) out.it[`${stem}tre`] = t * 10 + 3;
    }
  }
  // pt
  const ptU = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove"];
  const ptTeen = ["dez", "onze", "doze", "treze", "catorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
  const ptT = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
  ptU.forEach((w, i) => w && (out.pt[w] = i));
  ptTeen.forEach((w, i) => (out.pt[w] = 10 + i));
  ptT.forEach((w, i) => w && (out.pt[w] = i * 10));
  Object.assign(out.pt, { quatorze: 14, dezasseis: 16, dezassete: 17, dezanove: 19, duas: 2, uma: 1 });
  return out;
}
const ROMANCE = romance();
for (const l of ["es", "fr", "it", "pt"]) WORDS[l] = { ...ROMANCE[l], ...WORDS[l] };
Object.assign(WORDS.de, {
  dreizehn: 13, vierzehn: 14, fünfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19,
  sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90, eines: 1,
});
Object.assign(WORDS.pl, {
  jedenaście: 11, trzynaście: 13, czternaście: 14, szesnaście: 16, siedemnaście: 17, osiemnaście: 18, dziewiętnaście: 19,
  czterdzieści: 40, pięćdziesiąt: 50, sześćdziesiąt: 60, siedemdziesiąt: 70, osiemdziesiąt: 80, dziewięćdziesiąt: 90,
  dwudziestu: 20, trzydziestu: 30, czterdziestu: 40, pięćdziesięciu: 50, sześćdziesięciu: 60,
});
Object.assign(WORDS.en, { seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, twentieth: 20 });

/** Articles, "first", and words that are also ordinary words: a number only next to a unit or another number. */
const WEAK: Record<string, ReadonlySet<string>> = {
  // "first" too: "the first visit" is an order, not an amount ("the first day" still counts).
  en: new Set(["a", "an", "first"]),
  de: new Set(["ein", "eine", "einen", "einem", "einer", "eines", "erste", "ersten"]),
  es: new Set(["un", "una", "uno", "primer", "primera", "primero"]),
  fr: new Set(["un", "une", "neuf", "premier", "première"]),
  it: new Set(["un", "uno", "una", "sei", "prima", "primo"]),
  pt: new Set(["um", "uma", "primeiro", "primeira"]),
  pl: new Set(["drugi", "druga", "pierwszy", "pierwsza"]),
  tr: new Set(["bir", "altı", "yedi"]),
};

/** Ordinals that are also a unit ("a second"): a number only before another unit ("second day", "segundo día"). */
const SECOND: Record<string, string> = { en: "second", es: "segundo", it: "secondo", pt: "segundo" };

/** Turkish stems that carry a suffix ("üçte", "ikiye", "beşinci", "dördüncü"); not "on", "altı", "yedi": they are also words. */
const TR_STEMS: [RegExp, number][] = [
  [/^bir(?:inci|er|i|e|de|den|den)$/u, 1],
  [/^iki(?:nci|şer|si|ye|yi|de|den|ncisi)$/u, 2],
  [/^üç(?:üncü|er|te|ten|ü|e|ün)$/u, 3],
  [/^dörd(?:üncü|ü|e|er)$|^dört(?:te|ten)$/u, 4],
  [/^beş(?:inci|er|te|ten|i|e)$/u, 5],
  [/^altı(?:ncı|şar|da|dan|ya|yı)$/u, 6],
  [/^yedi(?:nci|şer|de|den|ye|yi)$/u, 7],
  [/^sekiz(?:inci|er|de|den|i|e)$/u, 8],
  [/^dokuz(?:uncu|ar|da|dan|u|a)$/u, 9],
  [/^on(?:uncu|ar|da|dan)$/u, 10],
  [/^yirmi(?:nci|şer|de|den|ye|yi)$/u, 20],
  [/^otuz(?:uncu|ar|da|dan|u|a)$/u, 30],
];

/** Age, after the number ("1 yaşında", "6 Jahre alt" is a year) or before it ("age 1", "edad de"). */
const AGE_WORD = /^(?:yaş(?:ında|ından|ına|ını|ı|lı|tan|ta|a|lar\p{L}*)?|ages?|aged|alter[sn]?|edad(?:es)?|âges?|età|idades?|wiek\p{L}*|عمر\p{L}*)$/iu;

/** Units: [unit, token pattern] per language; a token is checked against every language's list (cards mix nothing, but it is cheap). */
const UNIT_PATTERNS: [Unit, RegExp][] = [
  ["day", /^(?:gün\p{L}*|days?|tag\p{L}*|tage\p{L}*|días?|dias?|jours?|giorn[oi]|dni|dzie[nń]\p{L}*|dnia|يوم|أيام|يومين|يوما)$/iu],
  ["week", /^(?:hafta\p{L}*|weeks?|woche\p{L}*|semanas?|semaines?|settiman[ae]|tygod\p{L}*|tydzie[nń]|أسبوع|أسابيع|أسبوعين|أسبوعا)$/iu],
  ["month", /^(?:ay|aya|ayda|aydan|ayı|ayın|aylık|aylar\p{L}*|months?|monat\p{L}*|meses|mes|mois|mes[ei]|mês|miesi\p{L}*|شهر|أشهر|شهرين|شهور|شهرا)$/iu],
  ["year", /^(?:yıl\p{L}*|sene\p{L}*|years?|jahr\p{L}*|años?|ans?|années?|ann[oi]|anos?|lat|lata|rok\p{L}*|سنة|سنوات|سنتين|عام|أعوام)$/iu],
  ["hour", /^(?:saat\p{L}*|hours?|hrs?|stunde\p{L}*|horas?|heures?|or[ae]|godzin\p{L}*|ساعة|ساعات|ساعتين)$/iu],
  ["minute", /^(?:dakika\p{L}*|dk|minutes?|mins?|minute\p{L}*|minutos?|minut[oi]|minut\p{L}*|دقيقة|دقائق|دقيقتين)$/iu],
  ["second", /^(?:saniye\p{L}*|sn|seconds?|secs?|sekunde\p{L}*|segundos?|secondes?|second[oi]|sekund\p{L}*|ثانية|ثوان)$/iu],
  ["times", /^(?:kez|kere|defa|times?|mal|vez|veces|fois|volt[ae]|vezes|raz|razy|مرة|مرات|مرتين)$/iu],
  ["percent", /^(?:pct|percent|prozent|por|pour|per|procent|بالمئة|بالمائة)$/iu],
  ["age", AGE_WORD],
];

/** Arabic duals: one token, two of a unit. */
const AR_DUAL: [RegExp, Unit][] = [
  [/^(?:[وبل])?يومين$/u, "day"],
  [/^(?:[وبل])?أسبوعين$/u, "week"],
  [/^(?:[وبل])?شهرين$/u, "month"],
  [/^(?:[وبل])?سنتين$/u, "year"],
  [/^(?:[وبل])?ساعتين$/u, "hour"],
  [/^(?:[وبل])?دقيقتين$/u, "minute"],
  [/^(?:[وبل])?مرتين$/u, "times"],
];

/** English "once"/"twice", German "einmal"/"zweimal": a count of times in one word. */
const TIMES_WORDS: Record<string, number> = { once: 1, twice: 2, einmal: 1, zweimal: 2, dreimal: 3 };

function unitOf(token: string | undefined): Unit | undefined {
  if (!token) return undefined;
  for (const [u, re] of UNIT_PATTERNS) if (re.test(token)) return u;
  return undefined;
}

/** Digits of any script → ASCII: Arabic-Indic, Persian, full-width. */
export function asciiDigits(text: string): string {
  return text
    .replace(/[٠-٩]/gu, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/gu, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[０-９]/gu, (d) => String(d.charCodeAt(0) - 0xff10))
    .replace(/[٫]/gu, ".")
    .replace(/[％٪]/gu, "%");
}

const KANJI: Record<string, number> = { 〇: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };

/** "二十五" 25, "十" 10, "百" 100, "三" 3. */
export function kanjiValue(s: string): number | undefined {
  if (!/^[〇一二三四五六七八九十百千]+$/u.test(s)) return undefined;
  let total = 0;
  let cur = 0;
  for (const ch of s) {
    if (ch in KANJI) cur = KANJI[ch];
    else {
      const mult = ch === "十" ? 10 : ch === "百" ? 100 : 1000;
      total += (cur || 1) * mult;
      cur = 0;
    }
  }
  return total + cur;
}

const JA_UNITS: [Unit, RegExp][] = [
  ["week", /^週間?/u],
  ["month", /^(?:ヶ月|か月|カ月|ヵ月)/u],
  ["year", /^年/u],
  ["hour", /^時間/u],
  ["minute", /^分/u],
  ["second", /^秒/u],
  ["times", /^回/u],
  ["percent", /^[%％]/u],
  ["day", /^日/u],
  ["age", /^歳/u],
];

function japanese(text: string): Mention[] {
  const out: Mention[] = [];
  const t = asciiDigits(text);
  for (const m of t.matchAll(/(\d+(?:\.\d+)?|[〇一二三四五六七八九十百千]+)(?:半)?/gu)) {
    const raw = m[1];
    let n = /\d/.test(raw) ? Number(raw) : kanjiValue(raw);
    if (n === undefined) continue;
    const rest = t.slice((m.index ?? 0) + m[0].length);
    if (m[0].endsWith("半")) n += 0.5;
    // 一 alone inside a word (一緒, 一番) is not a count unless a counter follows.
    const unit = JA_UNITS.find(([, re]) => re.test(rest))?.[0];
    if (!/\d/.test(raw) && raw === "一" && !unit) continue;
    out.push({ n, unit });
  }
  for (const _ of t.matchAll(/(?<![0-9〇一二三四五六七八九十百千])半(?:分|日|年)/gu)) out.push({ n: 0.5 });
  return out;
}

/** Every number the text states, in order, with the unit it counts. */
export function numberMentions(text: string, language: string | undefined): Mention[] {
  const l = lang2(language);
  if (l === "ja") return japanese(text);
  const t = asciiDigits(text).replace(/%/g, " pct ");
  const tokens = t
    .split(/[^\p{L}\p{N}.,\-]+/u)
    .map((x) => x.replace(/^[.,\-]+|[.,\-]+$/g, ""))
    .filter(Boolean);
  const words = WORDS[l] ?? {};
  const weakWords = WEAK[l] ?? new Set<string>();
  // s: the first token of the mention, i: its last (a compound spans several).
  type Found = { s: number; i: number; n: number; unit?: Unit; weak?: boolean };
  const found: Found[] = [];
  const push = (i: number, n: number, extra: Partial<Found> = {}) => found.push({ s: i, i, n, ...extra });
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const low = tok.toLocaleLowerCase(l || "en");
    // Digits: "3-6" is two numbers, "3,5"/"3.5" one.
    if (/^[\d.,\-]+$/.test(tok) && /\d/.test(tok)) {
      for (const d of tok.match(/\d+(?:[.,]\d+)?/g) ?? []) push(i, Number(d.replace(",", ".")));
      continue;
    }
    // Digits glued to a unit or a suffix: "2x", "10mm", "3'te" (the apostrophe was a split).
    const glued = /^(\d+(?:[.,]\d+)?)(\p{L}+)$/u.exec(tok);
    if (glued) {
      push(i, Number(glued[1].replace(",", ".")), { unit: unitOf(glued[2]) });
      continue;
    }
    if (low in TIMES_WORDS && (l === "en" || l === "de")) {
      push(i, TIMES_WORDS[low], { unit: "times" });
      continue;
    }
    if (l === "ar") {
      const dual = AR_DUAL.find(([re]) => re.test(tok));
      if (dual) {
        push(i, 2, { unit: dual[1] });
        continue;
      }
    }
    // Turkish "yüz" is 100 only in a number: after a unit word ("iki yüz") or before a number word ("yüz elli").
    if (l === "tr" && low === "yüz") {
      const prev = found.at(-1);
      const next = tokens[i + 1]?.toLocaleLowerCase("tr");
      if (prev && prev.i === i - 1 && prev.n < 10) {
        prev.n *= 100;
        prev.i = i;
        prev.weak = false;
      } else if (next && (next in words || /^\d/.test(next))) push(i, 100);
      continue;
    }
    // "second day" is 2; "a second" is a unit.
    if (SECOND[l] === low) {
      const u = unitOf(tokens[i + 1]);
      if (u && u !== "second") push(i, 2);
      continue;
    }
    let v: number | undefined = words[low];
    if (v === undefined && l === "tr") v = TR_STEMS.find(([re]) => re.test(low))?.[1];
    if (v === undefined && l === "de") {
      const c = /^(\p{L}+?)und(\p{L}+)$/u.exec(low);
      if (c && c[2] in words && (c[1] === "ein" || c[1] in words)) v = words[c[2]] + (c[1] === "ein" ? 1 : words[c[1]]);
    }
    // Hyphenated words: "twenty-two" is one number, "iki-üç" two (a range).
    if (v === undefined && low.includes("-")) {
      const parts = low.split("-").map((x) => words[x] ?? (l === "tr" ? TR_STEMS.find(([re]) => re.test(x))?.[1] : undefined));
      if (parts.length === 2 && parts.every((x) => x !== undefined)) {
        const [a, b] = parts as number[];
        if (a >= 20 && a % 10 === 0 && b >= 1 && b < 10) push(i, a + b);
        else {
          push(i, a);
          push(i, b);
        }
      }
      continue;
    }
    if (v === undefined) continue;
    const weak = weakWords.has(low);
    // "half an hour": the article after "half" is not a second number.
    const last = found.at(-1);
    if (last && last.i === i - 1 && last.n === 0.5 && v === 1 && !/\d/.test(tokens[i - 1])) {
      last.i = i;
      continue;
    }
    // Compounds: "yirmi iki", "on beş", "twenty two", "üç buçuk" (3.5), "treinta y dos", "vinte e dois", "vingt et un".
    let prev = found.at(-1);
    let gap = 1;
    if (prev && prev.i === i - 2 && /^(?:y|e|et)$/.test(tokens[i - 1]?.toLowerCase() ?? "") && ["es", "pt", "fr"].includes(l) && prev.n >= 20) gap = 2;
    else if (!prev || prev.i !== i - 1) prev = undefined;
    if (
      prev &&
      !prev.unit &&
      !prev.weak &&
      ((prev.n >= 10 && prev.n % 10 === 0 && v < 10 && v >= 1) || (gap === 1 && prev.n >= 100 && prev.n % 100 === 0 && v < 100 && v >= 1) || (v === 0.5 && low === "buçuk"))
    ) {
      prev.n += v;
      prev.i = i;
      continue;
    }
    push(i, v, weak ? { weak } : {});
  }
  // The unit: one or two tokens after the number ("2 weeks", "2 full days"), or after a range
  // ("3-6 ay", "üç ila altı ay", "two to three weeks"); "yüzde 20", "age 1" before it.
  const RANGE_WORD = /^(?:ila|ile|veya|ya|to|or|bis|oder|a|o|à|ou|do|lub|albo|إلى|أو|-)$/iu;
  const isNumberAt = (j: number) => found.some((f) => f.s <= j && j <= f.i);
  for (let k = 0; k < found.length; k++) {
    const f = found[k];
    if (f.unit) continue;
    let j = f.i + 1;
    // Within a range: skip the connector and the next number.
    const next = found[k + 1];
    if (next && next.s > f.i && (next.s === j || (next.s === j + 1 && RANGE_WORD.test(tokens[j] ?? "")))) j = next.i + 1;
    // An article looks one word on ("a few days" is not "1 day"); a number two, past a word that is not a number.
    f.unit = unitOf(tokens[j]) ?? (!f.weak && tokens[j] && !isNumberAt(j) ? unitOf(tokens[j + 1]) : undefined);
    if (!f.unit) {
      const before = tokens[f.s - 1] ?? "";
      if (/^(?:yüzde|pct)$/iu.test(before)) f.unit = "percent";
      else if (AGE_WORD.test(before)) f.unit = "age";
    }
  }
  // An article or an everyday word is a number only with a unit, or next to another number ("üçte bir", "bir iki gün").
  const kept = found.filter((f) => !f.weak || f.unit || isNumberAt(f.s - 1) || isNumberAt(f.i + 1));
  return kept.map(({ n, unit }) => (unit ? { n, unit } : { n }));
}
