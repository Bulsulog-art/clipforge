/**
 * One addressee per video (docs/KNOWN_MISTAKES.md KM-73).
 *
 * The TR sample of the 2026-12-01 render review closed on the card
 * "Sızımın nedeni hassasiyet mi, çürük mü? Bunu hekiminize sorabilirsiniz."
 * ("the cause of MY pain … ask YOUR dentist"): the writer copied the patient
 * question's first person ("dişim sızlıyor … diş hekimime") onto a card that
 * then speaks to the viewer. A native reader stops at it. Two things a pattern
 * can see:
 *
 *  - a person shift: the patient's own "my tooth / my pain / my dentist" and
 *    "you / your" in the same card, or in the same spoken or caption sentence.
 *    Quoted speech ("„Mein Zahn tut weh“, sagen viele") is left alone, and the
 *    dentist's own first person ("my patients", "baktığım") is not a body or
 *    symptom word, so it never counts;
 *  - formal and informal address mixed, or the form the clinic did not choose
 *    (TR siz/sen, DE Sie/du, ES usted/tú, FR vous/tu, PL Państwo/ty).
 *
 * Japanese and Arabic are not checked here (no reliable surface marker).
 */

const lang2 = (l: string | undefined) => (l ?? "").toLowerCase().slice(0, 2);

const B = "(?<![\\p{L}])";
const E = "(?![\\p{L}])";
/** Turkish case endings after a possessive (dişim-in, dişim-i, dişim-e, dişim-de, dişim-den, dişim-le). */
const TR_CASE = "(?:[ıiuü]n|[ıiuü]|[ae]|[dt][ae]|[dt][ae]n|l[ae]|[dt][ıiuü]r)?";

type Markers = {
  /** The patient's own body, symptom or dentist in the first person singular. */
  patient?: RegExp;
  formal?: RegExp;
  informal?: RegExp;
};

const re = (src: string, flags = "iu") => new RegExp(src, flags);
/** German formal address words (case-sensitive: "sie" is "she/they"). */
const DE_FORMAL = "Sie|Ihr|Ihre|Ihren|Ihrem|Ihrer|Ihnen";

export const ADDRESS_MARKERS: Record<string, Markers> = {
  tr: {
    patient: re(
      `${B}(?:diş(?:ler)?im|diş ?etim|dişetlerim|sızım|ağrım|ağzım|çenem|dudağım|damağım|kanamam|hassasiyetim|nefesim|gülüşüm|dolgum|dolgularım|kaplamam|implantım|şikayetim|şikâyetim|(?:diş )?hekimim)${TR_CASE}${E}`,
    ),
    // siz-pronouns and the -nız/-niz endings (hekiminize, dişinizi, sorabilirsiniz, içtiğinizde); "deniz" is the sea.
    formal: re(`${B}(?:siz|sizi|size|sizin|sizde|sizden|sizce)${E}|${B}(?!deniz)\\p{L}*n[ıiuü]z${TR_CASE}${E}`),
    // sen-pronouns and second-person-singular verb endings (biliyorsun, yapabilirsin, gitmelisin, ağrıyor mu sence).
    informal: re(
      `${B}(?:sen|seni|sana|senin|sende|senden|sence)${E}|${B}\\p{L}+(?:yorsun|[ae]bilirsin|m[ae]l[ıi]s[ıi]n|[ae]c[ae]ks[ıi]n)${E}|${B}(?:mısın|misin|musun|müsün)${E}`,
    ),
  },
  de: {
    patient: re(
      `${B}mein(?:e|en|em|er)?\\s+(?:zahn|zähne|zahnfleisch|schmerz|schmerzen|kiefer|mund|zahnarzt|zahnärztin|füllung|krone|implantat|empfindlichkeit)${E}|${B}tut mir weh${E}|${B}(?:tun|tut) mir (?:die zähne|der zahn) weh${E}`,
    ),
    // "Sie/Ihr…" only after a lower-case word in the same sentence: at the start it may be "they/their" (rubric.ts).
    // The word comes first and the look-back (lazy, so it stops at the nearest lower-case letter) runs only
    // where a word matched: with the look-back first it ran at every position, back to the sentence start
    // (quadratic: 8 000 characters of "a a a" took 11 ms, 4× the time per doubling). Same matches.
    formal: re(`(?:${DE_FORMAL})(?<=\\p{Ll}[^.!?]*?\\s(?:${DE_FORMAL}))${E}`, "u"),
    informal: re(`${B}(?:du|dich|dir|dein|deine|deinen|deinem|deiner)${E}`),
  },
  es: {
    patient: re(`${B}mis?\\s+(?:diente|dientes|muela|muelas|encía|encías|dolor|sensibilidad|boca|dentista|empaste|implante)${E}|${B}me duelen?${E}`),
    formal: re(`${B}(?:usted|ustedes|pregunte|consulte|cepíllese|pregúntele)${E}`),
    informal: re(`${B}(?:tú|tu|tus|te|contigo|tienes|puedes|quieres|cepíllate|pregúntanos|pregunta a tu|consulta a tu)${E}`),
  },
  fr: {
    patient: re(`${B}(?:ma|mes|mon)\\s+(?:dent|dents|gencive|gencives|douleur|bouche|dentiste|sensibilité|plombage|couronne|implant)${E}|${B}j['’]ai mal${E}`),
    formal: re(`${B}(?:vous|votre|vos)${E}`),
    informal: re(`${B}(?:tu|toi|ton|ta|tes|te)${E}|${B}t['’](?=\\p{L})`),
  },
  pl: {
    patient: re(`${B}(?:mój|moja|moje|mojego|mojej|moich|moim)\\s+(?:ząb|zęby|zęba|dziąsła|dziąseł|ból|bólu|dentysta|plomba|implant|szczęka)${E}|${B}boli mnie${E}|${B}bolą mnie${E}`),
    formal: re(`${B}(?:państwo|państwa|państwu|państwem|pan|pani|panu)${E}`),
    informal: re(`${B}(?:ty|cię|ciebie|tobie|twój|twoja|twoje|twojego|twojej|twoich|twoim|twoją|masz|możesz|zapytaj|umów)${E}`),
  },
  en: {
    patient: re(`${B}my\\s+(?:tooth|teeth|gums?|pain|mouth|dentist|filling|crown|implant|jaw|sensitivity)${E}`),
    // English has one "you"; both count as addressing the viewer.
    formal: re(`${B}(?:you|your|yours|you're|you've|you'll)${E}`),
  },
};

/** Each opening quotation mark and the marks that close it. */
const QUOTE_CLOSERS: Record<string, string> = { '"': '"', "“": "”", "„": "“”", "«": "»", "‚": "‘’", "‘": "’" };

/**
 * Text inside quotation marks is someone's quoted words, not the card's voice.
 *
 * Exactly what `text.replace(/"[^"]*"|“[^”]*”|„[^“”]*[“”]|«[^»]*»|‚[^‘’]*[‘’]|‘[^’]*’/gu, " ")` does
 * (the test compares the two on random text), in one pass: the regex looked for a closing mark from
 * every opening one, so a run of opening marks with none closing was quadratic (security round
 * 2026-12-02, M4: 2 000 characters took about 0.2 s per check, 8 000 about 3 s). Here the next
 * closing mark of each kind is known for every position before the scan starts.
 */
export function withoutQuotes(text: string): string {
  const n = text.length;
  // next[c][i]: the index of the first closing mark of kind c at or after i (n when there is none).
  const next: Record<string, Int32Array> = {};
  for (const closers of new Set(Object.values(QUOTE_CLOSERS))) {
    const at = new Int32Array(n + 1);
    at[n] = n;
    for (let i = n - 1; i >= 0; i--) at[i] = closers.includes(text[i]) ? i : at[i + 1];
    next[closers] = at;
  }
  let out = "";
  let from = 0;
  for (let i = 0; i < n; i++) {
    const closers = QUOTE_CLOSERS[text[i]];
    if (!closers) continue;
    const end = next[closers][i + 1];
    if (end === n) continue;
    out += `${text.slice(from, i)} `;
    from = end + 1;
    i = end;
  }
  return out + text.slice(from);
}

const sentences = (text: string) =>
  text
    .split(/(?<=[.!?؟…])\s+|\n+/u)
    .map((s) => s.trim())
    .filter(Boolean);

/** The patient's "my …" and the viewer's "you" in one unit: [the "my" words, the "you" words], or undefined. */
export function personShift(unit: string, language: string | undefined): [string, string] | undefined {
  const m = ADDRESS_MARKERS[lang2(language)];
  if (!m?.patient) return undefined;
  const text = withoutQuotes(unit);
  const mine = text.match(m.patient)?.[0];
  if (!mine) return undefined;
  const you = text.match(m.formal ?? /$^/)?.[0] ?? (m.informal ? text.match(m.informal)?.[0] : undefined);
  return you ? [mine, you] : undefined;
}

/** The first formal and the first informal marker in the text (quotes left out). */
export function addressForms(text: string, language: string | undefined): { formal?: string; informal?: string } {
  const m = ADDRESS_MARKERS[lang2(language)];
  if (!m || lang2(language) === "en") return {};
  const t = withoutQuotes(text);
  return { formal: m.formal ? t.match(m.formal)?.[0] : undefined, informal: m.informal ? t.match(m.informal)?.[0] : undefined };
}

/**
 * Fixes for the writer: a card, spoken sentence or caption sentence that
 * shifts person, formal and informal address mixed, or the form the clinic
 * did not choose. Cards are checked whole (the TR card was two sentences);
 * narration and caption sentence by sentence, so "Many patients say my tooth
 * hurts. Your dentist…" across two sentences is left to the reviewers.
 */
export function addresseeProblems(
  parts: { cards?: string[]; narration?: string; caption?: string },
  language: string | undefined,
  address?: "formal" | "informal",
): string[] {
  const out: string[] = [];
  const shift = (where: string, unit: string) => {
    const s = personShift(unit, language);
    if (s)
      out.push(
        `${where}: "${unit}" mixes the patient's own voice ("${s[0]}") with speaking to the viewer ("${s[1]}") — keep one addressee: speak to the viewer throughout (known mistake KM-73)`,
      );
  };
  for (const c of parts.cards ?? []) shift("screen", c);
  for (const s of sentences(parts.narration ?? "")) shift("narration", s);
  for (const s of sentences(parts.caption ?? "")) shift("caption", s);

  const all = [...(parts.cards ?? []), parts.narration ?? "", parts.caption ?? ""].join("\n");
  const { formal, informal } = addressForms(all, language);
  if (formal && informal) out.push(`formal ("${formal}") and informal ("${informal}") address are mixed — use one form throughout (known mistake KM-73)`);
  else if (address === "formal" && informal) out.push(`the clinic addresses viewers formally, but "${informal}" is informal — use the formal form throughout (known mistake KM-73)`);
  else if (address === "informal" && formal) out.push(`the clinic addresses viewers informally, but "${formal}" is formal — use the informal form throughout (known mistake KM-73)`);
  return out;
}
