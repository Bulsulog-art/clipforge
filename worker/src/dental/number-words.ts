/**
 * Numbers in a script, whether written as digits ("3-6 ay") or as words
 * ("üç ila altı ay", "drei bis sechs Monate"). The golden-set fact check
 * (golden.ts) reads both, so a narration that says the number in words is
 * held to the same ranges as one that writes digits.
 *
 * "One" is not read as a number in any language: "bir", "a/one", "ein/eine"
 * are mostly articles, and a count of one is never the claim that goes wrong.
 * Pure and dependency-free.
 */

type Table = { units: Record<string, number>; tens: Record<string, number>; hundred?: string };

const TABLES: Record<string, Table> = {
  tr: {
    units: { iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9 },
    tens: { on: 10, yirmi: 20, otuz: 30, kırk: 40, elli: 50, altmış: 60, yetmiş: 70, seksen: 80, doksan: 90 },
    hundred: "yüz",
  },
  en: {
    units: {
      two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
      fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
    },
    tens: { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 },
    hundred: "hundred",
  },
  de: {
    units: {
      zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, dreizehn: 13,
      vierzehn: 14, fünfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19,
    },
    tens: { zwanzig: 20, dreißig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90 },
    hundred: "hundert",
  },
};

const lang2 = (l: string | undefined) => (l ?? "").toLowerCase().slice(0, 2);

/** One word as a number ("altı" 6, "twenty-two" 22, "zweiundzwanzig" 22), or undefined. */
export function wordValue(word: string, language: string | undefined): number | undefined {
  const t = TABLES[lang2(language)];
  if (!t) return undefined;
  const w = word.toLocaleLowerCase(lang2(language));
  if (w in t.units) return t.units[w];
  if (w in t.tens) return t.tens[w];
  if (t.hundred && w === t.hundred) return 100;
  // en "twenty-two"; de "zweiundzwanzig" / "einundzwanzig".
  const en = /^(\p{L}+)-(\p{L}+)$/u.exec(w);
  if (en && en[1] in t.tens && en[2] in t.units && t.units[en[2]] < 10) return t.tens[en[1]] + t.units[en[2]];
  const de = /^(\p{L}+)und(\p{L}+)$/u.exec(w);
  if (lang2(language) === "de" && de && de[2] in t.tens && (de[1] === "ein" || (de[1] in t.units && t.units[de[1]] < 10)))
    return t.tens[de[2]] + (de[1] === "ein" ? 1 : t.units[de[1]]);
  return undefined;
}

/**
 * Every number in a text, in order: digits (decimals with "." or ","), and
 * number words, with Turkish compounds joined ("on beş" 15, "yirmi iki" 22,
 * "iki yüz" 200).
 */
export function numbersInText(text: string, language: string | undefined): number[] {
  const out: number[] = [];
  const tokens = text.split(/[^\p{L}\p{N}.,-]+/u).map((t) => t.replace(/^[.,-]+|[.,-]+$/g, "")).filter(Boolean);
  const l = lang2(language);
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    // "3-6" is two numbers.
    const digits = tok.match(/\d+(?:[.,]\d+)?/g);
    if (digits && /^[\d.,-]+$/.test(tok)) {
      for (const d of digits) {
        const n = Number(d.replace(",", "."));
        if (n !== 1) out.push(n);
      }
      continue;
    }
    const v = wordValue(tok, l);
    if (v === undefined) continue;
    let n = v;
    if (l === "tr") {
      // "iki yüz", "on beş", "yirmi iki": a tens or hundred word followed by a smaller part.
      const nextTok = tokens[i + 1];
      const next = nextTok ? wordValue(nextTok, l) : undefined;
      if (next !== undefined && TABLES.tr.hundred === nextTok.toLocaleLowerCase("tr") && v < 10) {
        n = v * 100;
        i++;
      } else if (next !== undefined && next < 10 && v >= 10 && v % 10 === 0) {
        n = v + next;
        i++;
      }
    }
    out.push(n);
  }
  return out;
}
