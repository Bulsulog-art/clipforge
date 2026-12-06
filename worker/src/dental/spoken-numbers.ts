/**
 * Digits → words where the grammar of the language decides how a number is
 * said, so the voice cannot guess (design §3.2). Pure and dependency-free.
 *
 * Turkish: the case suffix is written after an apostrophe ("%80'i", "3'e")
 * and the voice has to join it to a word it never saw ("sekseni", "üçe").
 * Ordinals are "3." before a lower-case word ("3. gün" → "üçüncü gün").
 * Every integer up to 999 999 and every decimal is spelled out (",5" is
 * "buçuk", as Turkish says it); longer runs (phone numbers) and times or dates
 * are left as written.
 *
 * Polish: the number takes the case and gender the noun after it asks for
 * ("2 tygodnie" → "dwa tygodnie", "po 2 tygodniach" → "po dwóch tygodniach",
 * "z 3 zębami" → "z trzema zębami"). Only numbers before a noun in the table
 * below are converted, and only when the noun's form agrees with the number;
 * anything else keeps its digits (ElevenLabs then reads it in the nominative,
 * which is what it did before). A range with no preposition in front
 * ("2-3 tygodnie") becomes "od dwóch do trzech tygodni".
 */

/** A word that replaced digits at the start of a sentence starts with a capital ("3. gün…" → "Üçüncü gün…"). */
function capitalAt(text: string, offset: number, word: string, locale: string): string {
  return offset === 0 || /[.!?]\s+$/u.test(text.slice(0, offset)) ? word.charAt(0).toLocaleUpperCase(locale) + word.slice(1) : word;
}

// ---- Turkish -----------------------------------------------------------------

const TR_UNITS = ["", "bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz"];
const TR_TENS = ["", "on", "yirmi", "otuz", "kırk", "elli", "altmış", "yetmiş", "seksen", "doksan"];

/** 0..999 999 in words: "yüz" and "bin" take no "bir" in front. */
export function trCardinal(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999_999) throw new RangeError(`trCardinal: ${n}`);
  if (n === 0) return "sıfır";
  const out: string[] = [];
  const th = Math.floor(n / 1000);
  if (th) out.push(th === 1 ? "bin" : `${trCardinal(th)} bin`);
  const r = n % 1000;
  const h = Math.floor(r / 100);
  if (h) out.push(h === 1 ? "yüz" : `${TR_UNITS[h]} yüz`);
  const t = Math.floor((r % 100) / 10);
  if (t) out.push(TR_TENS[t]);
  if (r % 10) out.push(TR_UNITS[r % 10]);
  return out.join(" ");
}

const TR_VOWEL = /[aeıioöuü]/iu;
const lastVowel = (w: string) => [...w].reverse().find((c) => TR_VOWEL.test(c)) ?? "e";
const harmony4 = (w: string) => ({ a: "ı", ı: "ı", e: "i", i: "i", o: "u", u: "u", ö: "ü", ü: "ü" })[lastVowel(w).toLocaleLowerCase("tr")] ?? "i";

/** A final stop softens before a vowel: dört → dörd-, buçuk → buçuğ-. */
function trSoften(word: string): string {
  if (/dört$/u.test(word)) return word.replace(/dört$/u, "dörd");
  if (/buçuk$/u.test(word)) return word.replace(/buçuk$/u, "buçuğ");
  return word;
}

/**
 * A suffix written after the apostrophe, joined to the spoken word ("dört" +
 * "e" → "dörde"). The suffix was written for the digits ("3,5'e" for "beş");
 * after "buçuk" it takes back vowels and a voiceless d: "buçuğa", "buçuktan",
 * "buçuğu", "buçukta".
 */
export function trJoin(words: string, suffix: string): string {
  if (!suffix) return words;
  if (/buçuk$/u.test(words)) {
    const back = suffix
      .toLocaleLowerCase("tr")
      .replace(/^y(?=[aeıioöuü])/u, "")
      .replace(/^d/u, "t")
      .replace(/[eiıüöuo]/gu, (v) => (v === "e" ? "a" : "u"));
    return (TR_VOWEL.test(back[0]) ? trSoften(words) : words) + back;
  }
  return (TR_VOWEL.test(suffix[0]) ? trSoften(words) : words) + suffix;
}

/** "üçüncü", "dördüncü", "yirminci". */
export function trOrdinal(n: number): string {
  const w = trCardinal(n);
  const v = harmony4(w);
  return TR_VOWEL.test(w.slice(-1)) ? `${w}nc${v}` : `${trSoften(w)}${v}nc${v}`;
}

function trDecimal(int: string, frac: string): string {
  const head = trCardinal(Number(int));
  if (frac === "5") return `${head} buçuk`;
  // "0,25" → "sıfır virgül yirmi beş"; a leading zero is said ("0,05" → "sıfır virgül sıfır beş").
  const lead = frac.match(/^0+/)?.[0].length ?? 0;
  const rest = frac.slice(lead);
  return `${head} virgül ${[...Array(lead)].map(() => "sıfır").concat(rest ? [trCardinal(Number(rest))] : []).join(" ")}`;
}

/**
 * Turkish digits in words. Leaves alone: more than six digits, times and
 * dates ("14:30", "15.30'da", "9.00-18.00", "12.05.2026"), digits glued to
 * letters ("B12", "3D"), phone numbers and grouped digits ("0532 123 45 67",
 * "+90 …", "1 500"), and a number before ". " that is not a lower-case
 * ordinal ("2. Molar"): if unsure, the digits stay.
 */
export function trNumbersToWords(text: string): string {
  // Ordinals first: "3. gün", "2. hafta" (a lower-case word after the stop).
  let t = text.replace(/(?<![\p{L}\p{N}.,:/+]|\d\s)(\d{1,3})\.(?=\s+\p{Ll})/gu, (_m, d: string, off: number, all: string) => capitalAt(all, off, trOrdinal(Number(d)), "tr"));
  t = t.replace(
    // "." is a decimal mark only before exactly one digit ("3.5"); "1.000" is a thousand (the first alternative).
    /(?<![\p{L}\p{N}.,:/+]|\d\s)(\d{1,3}(?:\.\d{3})+|\d{1,6})(?:,(\d{1,3})|\.(\d)(?!\d))?(?:['’](\p{L}+))?(?![\p{L}\p{N}]|[.,:/]\d|\.\s|\s\d)/gu,
    (m, int: string, comma: string | undefined, dot: string | undefined, suffix: string | undefined, off: number, all: string) => {
      // A phone number or a code: a leading zero and more digits.
      if (/^0\d/.test(int)) return m;
      const frac = comma ?? dot;
      const n = Number(int.replace(/\./g, ""));
      if (!Number.isFinite(n) || n > 999_999) return m;
      const words = frac ? trDecimal(String(n), frac) : trCardinal(n);
      return capitalAt(all, off, trJoin(words, suffix ?? ""), "tr");
    },
  );
  return t;
}

// ---- Polish ------------------------------------------------------------------

type PlCase = "nom" | "gen" | "ins";

const PL: Record<PlCase, { units: string[]; teens: string[]; tens: string[]; hundreds: string[] }> = {
  nom: {
    units: ["", "jeden", "dwa", "trzy", "cztery", "pięć", "sześć", "siedem", "osiem", "dziewięć"],
    teens: ["dziesięć", "jedenaście", "dwanaście", "trzynaście", "czternaście", "piętnaście", "szesnaście", "siedemnaście", "osiemnaście", "dziewiętnaście"],
    tens: ["", "", "dwadzieścia", "trzydzieści", "czterdzieści", "pięćdziesiąt", "sześćdziesiąt", "siedemdziesiąt", "osiemdziesiąt", "dziewięćdziesiąt"],
    hundreds: ["", "sto", "dwieście", "trzysta", "czterysta", "pięćset", "sześćset", "siedemset", "osiemset", "dziewięćset"],
  },
  gen: {
    units: ["", "jednego", "dwóch", "trzech", "czterech", "pięciu", "sześciu", "siedmiu", "ośmiu", "dziewięciu"],
    teens: ["dziesięciu", "jedenastu", "dwunastu", "trzynastu", "czternastu", "piętnastu", "szesnastu", "siedemnastu", "osiemnastu", "dziewiętnastu"],
    tens: ["", "", "dwudziestu", "trzydziestu", "czterdziestu", "pięćdziesięciu", "sześćdziesięciu", "siedemdziesięciu", "osiemdziesięciu", "dziewięćdziesięciu"],
    hundreds: ["", "stu", "dwustu", "trzystu", "czterystu", "pięciuset", "sześciuset", "siedmiuset", "ośmiuset", "dziewięciuset"],
  },
  ins: {
    units: ["", "jednym", "dwoma", "trzema", "czterema", "pięcioma", "sześcioma", "siedmioma", "ośmioma", "dziewięcioma"],
    teens: ["dziesięcioma", "jedenastoma", "dwunastoma", "trzynastoma", "czternastoma", "piętnastoma", "szesnastoma", "siedemnastoma", "osiemnastoma", "dziewiętnastoma"],
    tens: ["", "", "dwudziestoma", "trzydziestoma", "czterdziestoma", "pięćdziesięcioma", "sześćdziesięcioma", "siedemdziesięcioma", "osiemdziesięcioma", "dziewięćdziesięcioma"],
    hundreds: ["", "stoma", "dwustoma", "trzystoma", "czterystoma", "pięciuset", "sześciuset", "siedmiuset", "ośmiuset", "dziewięciuset"],
  },
};

/** 2..999 in a case; feminine changes only the "two": dwie / dwiema. A compound's final 1 is "jeden" in every case. */
export function plCardinal(n: number, c: PlCase, feminine = false): string {
  if (!Number.isInteger(n) || n < 2 || n > 999) throw new RangeError(`plCardinal: ${n}`);
  const t = PL[c];
  const out: string[] = [];
  const h = Math.floor(n / 100);
  if (h) out.push(t.hundreds[h]);
  const r = n % 100;
  if (r >= 10 && r < 20) out.push(t.teens[r - 10]);
  else {
    if (r >= 20) out.push(t.tens[Math.floor(r / 10)]);
    const u = r % 10;
    if (u === 1) out.push("jeden");
    else if (u === 2 && feminine && c !== "gen") out.push(c === "nom" ? "dwie" : "dwiema");
    else if (u) out.push(t.units[u]);
  }
  return out.join(" ");
}

type PlNoun = { nomPl: string; genPl: string; insPl: string; locPl: string; feminine: boolean };

/** Nouns a dental narration counts, in their plural forms. */
const PL_NOUNS: PlNoun[] = [
  { nomPl: "tygodnie", genPl: "tygodni", insPl: "tygodniami", locPl: "tygodniach", feminine: false },
  { nomPl: "dni", genPl: "dni", insPl: "dniami", locPl: "dniach", feminine: false },
  { nomPl: "miesiące", genPl: "miesięcy", insPl: "miesiącami", locPl: "miesiącach", feminine: false },
  { nomPl: "lata", genPl: "lat", insPl: "latami", locPl: "latach", feminine: false },
  { nomPl: "godziny", genPl: "godzin", insPl: "godzinami", locPl: "godzinach", feminine: true },
  { nomPl: "minuty", genPl: "minut", insPl: "minutami", locPl: "minutach", feminine: true },
  { nomPl: "sekundy", genPl: "sekund", insPl: "sekundami", locPl: "sekundach", feminine: true },
  { nomPl: "razy", genPl: "razy", insPl: "razami", locPl: "razach", feminine: false },
  { nomPl: "zęby", genPl: "zębów", insPl: "zębami", locPl: "zębach", feminine: false },
];

/** Prepositions that take the genitive (after "ok." became "około"). */
const PL_GEN_PREP = new Set([
  "od", "do", "około", "ponad", "bez", "dla", "koło", "wokół", "sprzed", "spod", "zamiast", "według", "podczas", "obok",
  // "w ciągu 2 tygodni"; "z"/"ze" take the instrumental too, which the noun form decides first ("z 5 zębami").
  "ciągu", "z", "ze", "spośród", "wśród", "u", "oprócz", "blisko",
]);

/** 2-4 (not 12-14) and their compounds take the nominative plural; the rest the genitive plural. */
const plTakesNomPl = (n: number) => n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14);

function plNoun(word: string): PlNoun | undefined {
  const w = word.toLocaleLowerCase("pl");
  return PL_NOUNS.find((x) => [x.nomPl, x.genPl, x.insPl, x.locPl].includes(w));
}

/** The number's words for this noun form and preposition, or undefined when they do not agree. */
function plSay(n: number, noun: string, prep: string | undefined): string | undefined {
  const x = plNoun(noun)!;
  const w = noun.toLocaleLowerCase("pl");
  if (w === x.insPl) return plCardinal(n, "ins", x.feminine);
  // Locative numerals are the genitive forms ("po dwóch tygodniach").
  if (w === x.locPl) return plCardinal(n, "gen", x.feminine);
  if (prep && PL_GEN_PREP.has(prep)) return w === x.genPl ? plCardinal(n, "gen", x.feminine) : undefined;
  // Nominative / accusative: the noun form must be the one the number asks for.
  const wanted = plTakesNomPl(n) ? x.nomPl : x.genPl;
  return w === wanted ? plCardinal(n, "nom", x.feminine) : undefined;
}

export function plNumbersToWords(text: string): string {
  const word = "\\p{L}+";
  // Ranges first: "2-3 tygodnie" with no preposition in front → "od dwóch do trzech tygodni".
  let t = text.replace(
    new RegExp(`(?<=^|[\\s,(])(?:(${word})\\s+)?(?<![+]|\\d\\s)(\\d{1,3})\\s?[-–—]\\s?(\\d{1,3})\\s+(${word})(?![\\p{L}])`, "gu"),
    (m, prep: string | undefined, a: string, b: string, noun: string, off: number, all: string) => {
      const x = plNoun(noun);
      const lo = Number(a);
      const hi = Number(b);
      if (!x || lo < 2 || hi <= lo || hi > 999 || /^0\d/.test(a) || /^0\d/.test(b)) return m;
      if (prep && (PL_GEN_PREP.has(prep.toLocaleLowerCase("pl")) || /^(?:po|w|we|z|ze|za|na|przez|co|przed|między|o|pod|nad)$/iu.test(prep))) return m;
      return `${prep ? `${prep} ` : ""}${prep ? "od" : capitalAt(all, off, "od", "pl")} ${plCardinal(lo, "gen", x.feminine)} do ${plCardinal(hi, "gen", x.feminine)} ${x.genPl}`;
    },
  );
  // Not after a dash ("2–3"), a "+", or grouped digits ("2 500 zębów", a phone number).
  t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}.,:/+\\-–—])(?:(${word})\\s+)?(?<![\\p{N}.,:/+\\-–—]|\\d\\s)(\\d{1,3})(?![\\p{N}])\\s+(${word})(?![\\p{L}])`, "gu"), (m, prep: string | undefined, d: string, noun: string, off: number, all: string) => {
    const n = Number(d);
    if (n < 2 || /^0\d/.test(d) || !plNoun(noun)) return m;
    const said = plSay(n, noun, prep?.toLocaleLowerCase("pl"));
    return said ? `${prep ? `${prep} ` : capitalAt(all, off, "", "pl")}${prep ? said : capitalAt(all, off, said, "pl")} ${noun}` : m;
  });
  return t;
}
