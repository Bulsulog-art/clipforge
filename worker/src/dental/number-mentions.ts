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
 * Each mention carries the unit that follows it (day, week, month, year,
 * hour, minute, second, times, percent), so "2 hours" is not "2 weeks".
 *
 * Over-reading is the safe direction here: a card that says a number the
 * script did not is sent back once, then left out; the video never depends on
 * it. Pure and dependency-free.
 */

export type Unit = "day" | "week" | "month" | "year" | "hour" | "minute" | "second" | "times" | "percent";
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
  const words = { ...(WORDS[l] ?? {}) };
  const found: { i: number; n: number; unit?: Unit }[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const low = tok.toLocaleLowerCase(l || "en");
    // Digits: "3-6" is two numbers, "3,5"/"3.5" one.
    if (/^[\d.,\-]+$/.test(tok) && /\d/.test(tok)) {
      for (const d of tok.match(/\d+(?:[.,]\d+)?/g) ?? []) found.push({ i, n: Number(d.replace(",", ".")) });
      continue;
    }
    // Digits glued to a unit or a suffix: "2x", "10mm", "3'te" (the apostrophe was a split).
    const glued = /^(\d+(?:[.,]\d+)?)(\p{L}+)$/u.exec(tok);
    if (glued) {
      found.push({ i, n: Number(glued[1].replace(",", ".")), unit: unitOf(glued[2]) });
      continue;
    }
    if (low in TIMES_WORDS) {
      found.push({ i, n: TIMES_WORDS[low], unit: "times" });
      continue;
    }
    if (l === "ar") {
      const dual = AR_DUAL.find(([re]) => re.test(tok));
      if (dual) {
        found.push({ i, n: 2, unit: dual[1] });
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
      } else if (next && (next in words || /^\d/.test(next))) found.push({ i, n: 100 });
      continue;
    }
    let v: number | undefined = words[low];
    if (v === undefined && l === "tr") v = TR_STEMS.find(([re]) => re.test(low))?.[1];
    if (v === undefined && l === "en") {
      const c = /^(\p{L}+)-(\p{L}+)$/u.exec(low);
      if (c && c[1] in words && c[2] in words) v = words[c[1]] + words[c[2]];
    }
    if (v === undefined && l === "de") {
      const c = /^(\p{L}+?)und(\p{L}+)$/u.exec(low);
      if (c && c[2] in words && (c[1] === "ein" || c[1] in words)) v = words[c[2]] + (c[1] === "ein" ? 1 : words[c[1]]);
    }
    if (v === undefined) continue;
    // "half an hour": the article after "half" is not a second number.
    const last = found.at(-1);
    if (last && last.i === i - 1 && last.n === 0.5 && v === 1 && !/\d/.test(tokens[i - 1])) {
      last.i = i;
      continue;
    }
    // Compounds: "yirmi iki", "on beş", "twenty two", "üç buçuk" (3.5).
    const prev = found.at(-1);
    if (prev && prev.i === i - 1 && !prev.unit && ((prev.n >= 10 && prev.n % 10 === 0 && v < 10 && v >= 1) || (prev.n >= 100 && prev.n % 100 === 0 && v < 100 && v >= 1) || (v === 0.5 && low === "buçuk"))) {
      prev.n += v;
      prev.i = i;
      continue;
    }
    found.push({ i, n: v });
  }
  // The unit: the token after the number, or after a range ("3-6 ay", "üç ila altı ay", "two to three weeks"); "yüzde 20" before it.
  const RANGE_WORD = /^(?:ila|ile|veya|ya|to|or|bis|oder|a|o|à|ou|do|lub|albo|إلى|أو|-)$/iu;
  for (let k = 0; k < found.length; k++) {
    const f = found[k];
    if (f.unit) continue;
    let j = f.i + 1;
    // Within a range: skip the connector and the next number.
    const next = found[k + 1];
    if (next && (next.i === j || (next.i === j + 1 && RANGE_WORD.test(tokens[j] ?? "")))) j = next.i + 1;
    f.unit = unitOf(tokens[j]) ?? (/^(?:yüzde|pct)$/iu.test(tokens[f.i - 1] ?? "") ? "percent" : undefined);
  }
  return found.map(({ n, unit }) => (unit ? { n, unit } : { n }));
}
