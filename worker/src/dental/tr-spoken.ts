/**
 * Spoken Turkish: what a calm Turkish dentist would not say across the chair,
 * although every word of it is Turkish (docs/KNOWN_MISTAKES.md KM-173 to
 * KM-179). From the paid sample run on main after PR #341 (2026-12-07), read
 * by the owner:
 *
 *   KM-173  "Diş takılmadı diye o tarafta sert bir şey çiğnemeyin."
 *           "… diye" gives the excuse people use ("Kanıyor diye fırçalamayı
 *           bırakmayın."). A state that is not finished yet is the real
 *           reason for the care, and is said with "-ene kadar".
 *   KM-174  "Dişi aynı gün takmayı planlamadıysak, kaynaşma bitince takarız."
 *           A condition on the dentist's own plan: the speaker knows it.
 *   KM-175  "iyileşince ise çiğnemeye hazır olur": "ise" after a converb is
 *           written register; in speech it is simply left out.
 *   KM-176  "Sert çiğnemeyin", "sert yiyecekleri çiğnemeyi denemeyin":
 *           "don't chew hard" and "try not to chew", word for word.
 *   KM-177  "Sabah aynaya baktınız, yanağınız şişmiş mi?" asks the viewer
 *           what they have just seen.
 *   KM-178  Closing "Giden şey diş taşıdır.": a fact the body already gave,
 *           where the brief asks for something to do.
 *   KM-179  "…mineyi değil; o yüzden doğru yapıldığında genellikle aşınmaya
 *           yol açmaz": a reviewer's written wording, with a semicolon and
 *           two qualifiers on one claim.
 *
 * Two tools, both free:
 *  - trSpokenRepair: what code can fix without changing the meaning (drop
 *    "ise" after a converb, give "sert çiğnemeyin" its object, "çiğnemeyi
 *    denemeyin" → "çiğnemeyin", a semicolon in the narration → a full stop).
 *    Nothing is sent back for these.
 *  - trSpokenSlips: what needs a writer. The narration gets them in the
 *    narrator's one extra pass (narrate.ts voiceSlips, week.ts smootherVoice:
 *    kept only if the slips go down); the cards get them once, on the first
 *    draft (week.ts softScriptProblems). Neither can cost the clinic a video.
 *
 * Every pattern is narrow on purpose. What must keep passing is pinned in
 * tr-voice-polish-2026-12-07.test.ts: "ise" after a noun ("Şekerli bir içecek
 * ise…") and as a condition ("… ise hekiminize gösterin"), real conditions
 * ("Ağrı geçmediyse…", "Hekiminiz başka bir şey söylemediyse…"), real
 * questions ("Soğuk su içince dişiniz sızlıyor mu?", "Şeffaf plakla çay
 * içtiniz, plak sarardı mı?"), and every golden reference, reference
 * narration and reviewed rewrite.
 *
 * Pure and dependency-free.
 */

const L = "\\p{L}";
const lang2 = (l: string | undefined) => (l ?? "").toLowerCase().slice(0, 2);
const isTurkish = (l: string | undefined) => lang2(l) === "tr";

export type SpokenSlip = { id: string; code: string; line: string; match: string; why: string; fix: string };

function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.!?…])\s+|\n+/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
}

// ---------------------------------------------------------------------------
// Slips: a writer has to say it again

/**
 * States that are not finished yet: the reason to be careful, never an excuse
 * to stop being careful. ("Ağrımadı diye", "kanamadı diye" are excuses, and
 * are what "diye" is for.) "İ" is written out: JavaScript's /i does not fold
 * the Turkish dotted capital.
 */
const NOT_YET = "takıl|tak|kaynaş|[iİ]yileş|sertleş|kapan|otur|yerleş|tamamlan|yapıl|kuru|don";
/**
 * What a patient is told to hold back from while it heals. Not "bırak", "atla", "ertele": those are the excuse
 * sentences. Not "bit" above or "kullan", "iç", "ye" here: "Ağrı bitmedi diye ağrı kesiciyi fazla kullanmayın."
 * is the excuse use, and good advice.
 */
const CAUTION = "çiğne|[ıI]sır|zorla|yor|yüklen|bastır|kurcala|dokun";

const QUALIFIER_COND =
  "(?:doğru|uygun|düzgün|usulüne uygun|kurallara uygun|gerektiği gibi)(?:\\s+bir\\s+(?:şekilde|biçimde))?\\s+(?:yapıldığında|uygulandığında|yapılırsa|uygulanırsa|yapılınca|yapıldığı sürece|yapıldığı zaman)";
/** Frequency words only: "doğru yapıldığında birkaç gün sürebilir" qualifies two different things and stays. */
const QUALIFIER_FREQ = "genellikle|genelde|çoğu zaman|çoğunlukla|çoğu durumda|normalde";

const SAME_CLAUSE = `(?:(?!\\sve\\s)[^.!?,])*?`;

type SlipRule = { id: string; code: string; re: RegExp; why: string; fix: string };

const SLIPS: readonly SlipRule[] = [
  {
    id: "KM-173",
    code: "tr_diye_ters_neden",
    re: new RegExp(`(?<!${L})(?:${NOT_YET})m[ae](?:d[ıi]|m[ıi]ş)\\s+diye(?!${L})[^.!?]*?(?<!${L})(?:${CAUTION})m[ae]y[ıi]n(?:[ıi]z)?(?!${L})`, "iu"),
    why: '"… diye" gives the excuse people use ("kanıyor diye"); something that is not finished yet is the real reason, so the sentence says the opposite of what it means',
    fix: 'say until when, or why: "-ene kadar" ("Diş takılana kadar o tarafla sert bir şey çiğnemeyin."), or "çünkü" with the reason',
  },
  {
    id: "KM-174",
    code: "tr_plan_kosulu",
    // The plan only. "Bugün kanalı bitirmediysek üstünde geçici dolgu vardır." tells the patient what was done today.
    re: new RegExp(`(?<!${L})plan(?:la|lan)m[ae]d[ıi]ys[ae]${L}*(?!${L})`, "iu"),
    why: "a condition on the dentist's own plan: the speaker is the dentist and knows the plan, so the patient hears a condition nobody can check",
    fix: 'drop the condition and say what usually happens, with one "çoğu zaman" or "genellikle" (for an implant tooth: "Dişi çoğu zaman kaynaşma bitince takarız.")',
  },
  {
    id: "KM-177",
    code: "tr_gordugunu_sormak",
    // The looking verb in the second person, then, directly after it, a question about the state of the viewer's
    // own body it showed ("yanağınız şişmiş mi", "diş etiniz kanıyor mu"). Not "… baktınız mı?" (did you look), and
    // not a question looking cannot answer: "… bir leke gördünüz, çürük başlamış mı?", "… fark ettiniz, bu ilerliyor mu?".
    re: new RegExp(
      `(?<!${L})(?:bakt[ıi]n(?:[ıi]z)?|gördün(?:üz)?|fark ettin(?:iz)?|kontrol ettin(?:iz)?)(?:,|\\s+ve(?!${L}))\\s*(?:${L}+\\s+){0,2}${L}+[ıiuü]n[ıiuü]z\\s+(?:${L}+\\s+){0,2}${L}+(?:m[ıiuü]ş|yor)\\s+m[ıiuü]\\s*\\?`,
      "iu",
    ),
    why: "asks the viewer what they have just seen: they looked, so they know, and the question sounds staged",
    fix: 'say the moment as a statement and go straight to the reason ("Sabah aynaya baktınız, yanağınız şişmiş."); a question only where the viewer does not know the answer yet',
  },
  {
    id: "KM-179",
    code: "tr_cifte_kayit",
    // In one clause: a comma or "ve" between them means two claims with one qualifier each.
    re: new RegExp(`(?<!${L})(?:${QUALIFIER_COND})(?!${L})${SAME_CLAUSE}(?<!${L})(?:${QUALIFIER_FREQ})(?!${L})|(?<!${L})(?:${QUALIFIER_FREQ})(?!${L})${SAME_CLAUSE}(?<!${L})(?:${QUALIFIER_COND})(?!${L})`, "iu"),
    why: 'two qualifiers on one claim ("doğru yapıldığında" and "genellikle") read like a disclaimer, not like a dentist talking',
    fix: 'keep one qualifier and say the rest plainly, in one short spoken sentence ("genellikle" or "doğru yapıldığında", not both)',
  },
];

/** The slips of a Turkish text, sentence by sentence (a card line is one sentence). Empty for other languages. */
export function trSpokenSlips(text: string, language: string | undefined = "tr"): SpokenSlip[] {
  if (!isTurkish(language)) return [];
  const out: SpokenSlip[] = [];
  for (const line of sentencesOf(text))
    for (const r of SLIPS) {
      const m = line.match(r.re);
      if (m) out.push({ id: r.id, code: r.code, line, match: m[0], why: r.why, fix: r.fix });
    }
  return out;
}

/** A slip as a fix for a writer, in the shape the other known mistakes use. */
export function spokenSlipFix(s: SpokenSlip): string {
  return `"${s.line.length > 110 ? s.match : s.line}" — ${s.why}; ${s.fix} (known mistake ${s.id})`;
}

// ---------------------------------------------------------------------------
// The closing (KM-178)

/**
 * Anything that tells the viewer what to do: a second-person form, an infinitive as the subject, "yeter", "gerek",
 * "şart" with their endings ("şarttır", "gereklidir"), or "… nedeni değil" (not a reason to stop).
 */
const ADVICE = new RegExp(
  `n[ıiuü]z(?!${L})|m[ae]k(?!${L})|m[ae]l[ıi]|(?<!${L})(?:yeter|gerek|lazım|şart)${L}*|(?<!${L})neden${L}*\\s+değil|m[ae]y[ıi]n|[ıiuü]n(?!${L})`,
  "iu",
);
/** A sentence that ends on the copula: "… diş taşıdır.", "… mine değildir.", "… değil." */
const COPULA_END = new RegExp(`${L}{2,}(?:[dt][ıiuü]r)\\s*[.…]?\\s*$|(?<!${L})değil\\s*[.…]?\\s*$`, "iu");

/**
 * A Turkish closing that only states a fact ("Giden şey diş taşıdır."): short,
 * ends on the copula, and holds nothing the viewer is to do. Formal address
 * only: in the informal one a causative order ends the same way ("Kontrolünü
 * yaptır."). The brief asks for the tip itself (style.ts ctaGuide, KM-136).
 */
export function trBareFactClosing(cta: string | undefined, address: "formal" | "informal" | undefined = "formal"): boolean {
  const line = (cta ?? "").trim();
  if (!line || address === "informal") return false;
  if (line.split(/\s+/u).length > 6 || /[?]/u.test(line)) return false;
  return COPULA_END.test(line) && !ADVICE.test(line);
}

// ---------------------------------------------------------------------------
// Repairs: code says it again

/**
 * "-ince", "-ken", "-diğinde": where one of these opens its clause, "ise" after
 * it is written register, and leaving it out changes nothing ("…, iyileşince
 * ise çiğnemeye hazır olur"). Anywhere else "ise" can be the verb, and
 * dropping it drops the condition: "Sızı sadece yemek yerken ise o dişi
 * hekiminize gösterin.", "Ağrı yalnızca soğuk bir şey içtiğinizde ise…". Never
 * in a sentence with "eğer". Not after "sonra" or "önce" ("Randevunuz öğleden
 * sonra ise…"), "erken ise", "ince ise" or a noun ("Asıl etken ise…").
 */
const CONVERB = `${L}+(?:[ıiuü]nc[ae]|[aeıiuü]rken|yken|m[ıiuü]şken|[ıiuü]yorken|[dt][ıiuü]ğ[ıiuü]n(?:[ıiuü]z)?d[ae])|ardından`;
const CONVERB_ISE = new RegExp(`(^|[,:]\\s+)((?:(?:ama|fakat|sonra)\\s+)?(?:${CONVERB}))\\s+ise(?!${L})`, "giu");
const EGER = new RegExp(`(?<!${L})eğer(?!${L})`, "iu");
/**
 * "Sert çiğnemeyin": the adverb where Turkish needs the thing that is hard.
 * Only the bare order, at the start of its sentence or right after "o
 * tarafla": with an object already there ("Sakızı sert çiğnemeyin.", "Etleri
 * sert çiğnemeyin, çeneniz yorulur.") "sert" is how, and "bir şey" would break
 * the sentence. "İ" and "I" are written out: /i does not fold them.
 */
const SERT_CIGNE = new RegExp(`(^|[:]\\s+|(?<!${L})o taraf(?:la|ta|tan)\\s+)(sert)\\s+(ç[iİ]ğnemey[iİ]n(?:[iİ]z)?)(?!${L})`, "giu");
/** A word in the accusative before the order: the thing chewed. Number words and "şimdi" end the same way and are not objects. */
const HAS_OBJECT = new RegExp(`${L}{2,}[ıiuü](?!${L})`, "u");
const NOT_OBJECT = new RegExp(`(?<!${L})(?:iki|altı|yedi|yirmi|otuz iki|şimdi|önceki|sonraki|gibi|belki|yeni|eski|iyi|kötü|hangi|şu|bu)(?!${L})`, "giu");
/** "Çiğnemeyi denemeyin": "try not to chew". Everyday verbs only: "evde çıkarmayı denemeyin" is Turkish. */
const DENEMEYIN = new RegExp(`(?<!${L})(ç[iİ]ğne|[ıI]s[ıI]r|ye|[iİ]ç|tüket)m([ae])y[ıiİI]\\s+denemey[iİ]n([iİ]z)?(?!${L})`, "giu");

/**
 * The calques of KM-176 as one pattern, for the texts no repair touches. The
 * order only ("sert çiğnemeyin"): "çok sert çiğnemeden yiyin" and "sert
 * çiğnemesi zor yiyecekler" are Turkish.
 */
export const TR_CHEW_CALQUE = `sert\\s+ç[iİ]ğnemey[iİ]n(?:[iİ]z)?|(?:ç[iİ]ğne|[ıI]s[ıI]r|ye|[iİ]ç|tüket)m[ae]y[ıiİI]\\s+denemey[iİ]n(?:[iİ]z)?`;

/** A text with its sentence breaks kept, so a repair can look at one sentence at a time. */
const bySentence = (text: string, fn: (sentence: string) => string) =>
  text
    .split(/((?<=[.!?…])\s+|\n+)/u)
    .map((part, i) => (i % 2 ? part : fn(part)))
    .join("");

/**
 * What code can put right in a Turkish line without touching its meaning.
 * `semicolon`: the narration and a reviewer's replacement text; on-screen
 * lines keep theirs (a card is read, not heard).
 */
export function trSpokenRepair(text: string, language: string | undefined = "tr", opts: { semicolon?: boolean } = {}): string {
  if (!isTurkish(language) || !text) return text;
  let out = bySentence(text, (sentence) =>
    (EGER.test(sentence) ? sentence : sentence.replace(CONVERB_ISE, "$1$2"))
      // Not where the sentence already names what is chewed ("Lokmayı o tarafta sert çiğnemeyin."): there "sert" is how.
      .replace(SERT_CIGNE, (m, lead: string, sert: string, verb: string, at: number) => (HAS_OBJECT.test(sentence.slice(0, at).replace(NOT_OBJECT, " ")) ? m : `${lead}${sert} bir şey ${verb}`))
      .replace(DENEMEYIN, (_m, stem: string, v: string, iz: string | undefined) => `${stem}m${v}y${v === "e" ? "i" : "ı"}n${iz ? (v === "e" ? "iz" : "ız") : ""}`),
  );
  if (opts.semicolon)
    out = out
      .replace(/\s*;\s*$/u, ".")
      // The next sentence starts with a capital, also behind an opening quote or bracket.
      .replace(/\s*;\s*(["“‘'«(\[]*)(\p{L})/gu, (_m, open: string, next: string) => `. ${open}${next.toLocaleUpperCase("tr")}`)
      .replace(/\s*;\s*/gu, ". ");
  return out;
}

const QUOTED = /"([^"\n]+)"|“([^”\n]+)”/gu;
/** Words a reviewer's instruction is written in. A replacement with one of them is English around Turkish quotes, or English only. */
const ENGLISH = /(?<!\p{L})(?:the|and|or|if|say|use|with|without|not|never|remove|reword|keep|drop|instead|only|write|replace|add|unsure)(?!\p{L})/iu;

/**
 * A reviewer's fix (`"quote": problem → replacement`) with the replacement in
 * spoken form; the quote stays verbatim. A replacement that is an instruction
 * in English ('say "…"; if unsure, drop it') is repaired only inside its
 * quoted Turkish: the reviewer's own words are not Turkish text.
 */
export function trSpokenFix(fix: string, language: string | undefined): string {
  if (!isTurkish(language)) return fix;
  const at = fix.lastIndexOf("→");
  if (at < 0) return fix;
  const replacement = fix.slice(at + 1);
  const spoken = (t: string) => trSpokenRepair(t, language, { semicolon: true });
  if (!ENGLISH.test(replacement.replace(QUOTED, " "))) return fix.slice(0, at + 1) + spoken(replacement);
  return fix.slice(0, at + 1) + replacement.replace(QUOTED, (m, a: string | undefined, b: string | undefined) => m.replace(a ?? b ?? "", spoken(a ?? b ?? "")));
}
