/**
 * A clinic's own version of a video's Instagram or TikTok / Shorts text: the
 * checks it must pass before it is saved, and how the stored edit is laid
 * over our text. Pure: no I/O, no model (caption-edit.test.ts).
 *
 * The checks are fixed phrase rules (worker/src/dental: hard-rules.ts
 * HARD_RULES, the fear-and-pressure rule and the clinic's market pack,
 * closing-line.ts Türkiye steering, mandatory-notice.ts's required notice).
 * They are NOT everything our own text goes through: the model review our
 * text also gets is not run on an edit (it would cost money on every save).
 * What a phrase shows is checked; what a sentence means is the clinic's to
 * stand behind, and the panel says so.
 *
 * The text is read as the viewer sees it (NFKC, without invisible format
 * characters, whitespace as one space, letter-spaced words joined, hashtags
 * split into words, Turkish capitals, and for Türkiye also without Turkish
 * letters). A rule match that our own text carries may stay only where the
 * whole sentence around it is ours, unchanged, and no more often than ours
 * has it (review of PR #349: a substring count let "permanent teeth" pay for
 * "permanent results").
 *
 * Limits (caption-limits.ts): 2,200 characters per text, at most 5 hashtags in the Instagram text.
 */
import type { CaptionProblemCode } from "@/content/dentvideo-caption-edit";
import { FEAR_RULE, HARD_RULES, MARKET_HARD_RULES, findHardSpans, marketCode, trLower, type Rule } from "./hard-rules";
import { TR_STEERING } from "./closing-line";
import type { PostTexts } from "./posting";
import { CAPTION_EDIT_MAX, CAPTION_EDIT_MAX_TAGS, CAPTION_FIELDS, hashtagsIn, type CaptionField } from "./caption-limits";

export { CAPTION_EDIT_MAX, CAPTION_EDIT_MAX_TAGS, CAPTION_FIELDS, hashtagsIn, type CaptionField };

/**
 * Türkiye's required sentence (RG 33075 md. 7/1-k), as worker/src/dental/
 * mandatory-notice.ts TR_MANDATORY_NOTICE writes it under every post.
 * caption-edit.test.ts reads the worker file and fails if the two differ.
 */
export const TR_CAPTION_NOTICE =
  "Her cerrahi veya girişimsel işlemde sonuçlar kişiden kişiye değişiklik gösterebilir. İşlem öncesinde hekiminizden detaylı görüş almanız önerilir.";

export type CaptionProblem = { code: CaptionProblemCode; phrase?: string; n?: number; max?: number; notice?: string };

/* ----------------------------------------------------------- invisible characters */

const lastSign = (s: string): string | undefined => {
  const a = Array.from(s.slice(-8));
  // Skip a variation selector or a skin tone: "👨🏽‍⚕️" joins after the tone.
  while (a.length && /[︎️\u{1F3FB}-\u{1F3FF}]/u.test(a[a.length - 1])) a.pop();
  return a[a.length - 1];
};
const EMOJI = /\p{Extended_Pictographic}/u;
const TAG_CHAR = /[\u{E0020}-\u{E007F}]/u;

/**
 * Without invisible format characters (\p{Cf}: zero-width spaces, soft
 * hyphens, U+202E right-to-left override, U+FEFF): they hide words from the
 * rules and can make the text read differently on the phone. Kept: the joiner
 * inside an emoji ("👨‍⚕️") and the tag letters of a subdivision flag ("🏴󠁧󠁢󠁳󠁣󠁴󠁿").
 */
function withoutFormat(text: string): string {
  return text.replace(/\p{Cf}/gu, (c: string, at: number, all: string) => {
    const before = all.slice(0, at);
    if (c === "‍") {
      const prev = lastSign(before);
      const next = Array.from(all.slice(at + 1, at + 3))[0];
      return prev && next && EMOJI.test(prev) && EMOJI.test(next) ? c : "";
    }
    if (TAG_CHAR.test(c)) {
      const prev = Array.from(before.slice(-2)).pop();
      return prev === "\u{1F3F4}" || (prev && TAG_CHAR.test(prev)) ? c : "";
    }
    return "";
  });
}

/** What is stored: the clinic's text as typed, with "\n" line ends, no control or format characters, no space at either end. */
export function cleanCaption(raw: string): string {
  return withoutFormat(
    raw
      .replace(/\r\n?/g, "\n")
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ""),
  ).trim();
}

/* ----------------------------------------------------------------- the market */

const TURKIYE = new Set(["tr", "tur", "turkiye", "turkey", "turkei", "turquie", "turquia", "turchia", "turcja"]);
const plain = (s: string) => trLower(s).normalize("NFD").replace(/\p{M}/gu, "").replace(/ı/g, "i").toLowerCase().trim();

/**
 * The clinic's market for the rules. A country written out ("Türkiye",
 * "Turkey") counts as its code, and a Turkish clinic with no country set gets
 * Türkiye's rules: they must never fail open (review of PR #349).
 */
export function captionMarket(country?: string | null, language?: string | null): string {
  const c = (country ?? "").trim();
  if (TURKIYE.has(plain(c))) return "TR";
  if (c) return marketCode(c);
  return plain(language ?? "").startsWith("tr") ? "TR" : "";
}

/* ----------------------------------------------------------- how the text is read */

/** NFKC, no format characters, whitespace inside a line as one space, line breaks as one "\n". */
function readable(text: string): string {
  return withoutFormat(text.normalize("NFKC"))
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n[\s]*/g, "\n")
    .trim();
}

/** "p a i n l e s s", "p.a.i.n.l.e.s.s" → "painless". */
function joinSpelled(text: string): string {
  return text.replace(/(?<![\p{L}\p{N}])\p{L}(?:[ .\-_·•*|]\p{L}){2,}(?![\p{L}\p{N}])/gu, (m) => m.replace(/[^\p{L}]/gu, ""));
}

/** Each hashtag as words, one per line: "#BestDentistColumbus" → "Best Dentist Columbus", "#painless_whitening" → "painless whitening". */
function tagWords(text: string): string {
  return hashtagsIn(text)
    .map((tag) =>
      tag
        .slice(1)
        .replace(/_/g, " ")
        .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
        .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2")
        .replace(/(\p{L})(\p{N})/gu, "$1 $2")
        .replace(/(\p{N})(\p{L})/gu, "$1 $2"),
    )
    .join("\n");
}

/** Türkiye: the text and the rules without Turkish letters, so "agrisiz" or "ucretsiz muayene" read as what they are. */
const TR_FOLD: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" };
const fold = (s: string) => s.replace(/[çğıöşüâîû]/g, (c) => TR_FOLD[c]);
const foldText = (s: string) => fold(trLower(s));

/**
 * The clinic's name and city on a "📍" line (ours writes one) are not claims. They are left out of that
 * line only, only when 4 letters or longer, only as whole words, and only when the name is not a claim
 * on its own: "Painless Dental" stays a promise wherever it is written (review of PR #349).
 */
function withoutNames(text: string, names: readonly (string | null | undefined)[], rules: readonly Rule[]): string {
  const ok = names
    .map((n) => n?.normalize("NFKC").replace(/\s+/g, " ").trim() ?? "")
    .filter((n) => n.length >= 4 && findHardSpans(n, rules).length === 0 && !tagTerm(n.replace(/\s+/g, "")));
  if (!ok.length) return text;
  return text
    .split("\n")
    .map((line) => {
      if (!line.trimStart().startsWith("📍")) return line;
      let l = line;
      for (const n of ok) l = l.replace(new RegExp(`(?<![\\p{L}\\p{N}])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "giu"), " ");
      return l;
    })
    .join("\n");
}

/* --------------------------------------------------------------------- the rules */

const STEERING: Rule = { id: "steering" as Rule["id"], why: "", patterns: [TR_STEERING] };

const RULE_CODE: Record<string, CaptionProblemCode> = {
  guarantee: "promise",
  absolute: "promise",
  cure: "promise",
  superlative: "best",
  price: "price",
  before_after: "beforeAfter",
  testimonial: "testimonial",
  fear: "fear",
  booking: "booking",
  steering: "booking",
};

function rulesFor(market: string): Rule[] {
  const rules: Rule[] = [...HARD_RULES, FEAR_RULE, ...((MARKET_HARD_RULES[market] ?? []) as unknown as Rule[])];
  if (market === "TR") rules.push(STEERING);
  return rules;
}

const folded = new Map<string, Rule[]>();
function foldedRules(market: string): Rule[] {
  let r = folded.get(market);
  if (!r) {
    r = rulesFor(market).map((rule) => ({ ...rule, patterns: rule.patterns.map((re) => new RegExp(fold(re.source), re.flags)) }));
    folded.set(market, r);
  }
  return r;
}

/**
 * Claims run together inside one hashtag ("#bestdentist", "#painlessdentistry", "#guaranteedresults"),
 * which no word rule can see. Read in the tag's letters only, lower-cased.
 */
const TAG_TERMS: [RegExp, CaptionProblemCode][] = [
  [/painless|painfree|guarantee|garanti|riskfree|risikofrei|schmerzfrei|schmerzlos|sindolor|sansdouleur|senzadolore|semdor|acisiz|agrisiz|lifetimeresult|permanentresult|kesinsonuc|100percent/, "promise"],
  [/(?:best|top|leading|cheapest|no1|number1|numberone|(?<!\d)1)(?:dentist|dental|clinic|practice|doctor|orthodont|implant|smile)|eniyi(?:dis|klinik|hekim|doktor)|birnumara|enucuz|bestezahn|mejor(?:dentista|clinica)|meilleurdentiste/, "best"],
  [/discount|indirim|kampanya|taksit|hediye|bedava|ucretsiz|rabatt|gutschein|descuento|freeconsult|freewhitening|freecheckup|specialoffer|percentoff|promo(?!t)/, "price"],
  [/beforeandafter|beforeafter|oncesisonrasi|vorhernachher|antesydespues|avantapres|primaedopo|antesedepois/, "beforeAfter"],
  [/testimonial|fivestar|5star|happypatient|hastayorum/, "testimonial"],
];
function tagTerm(body: string): CaptionProblemCode | null {
  const b = body.replace(/[_\-]/g, "");
  for (const v of new Set([b.toLowerCase(), plain(b)])) for (const [re, code] of TAG_TERMS) if (re.test(v)) return code;
  return null;
}

/* -------------------------------------------------------------------- sentences */

/** Where sentences end: after ". ! ? …" (and their CJK and Arabic forms) before a space, and at every line break. */
function sentenceEnds(text: string): number[] {
  const ends = [0];
  for (const m of text.matchAll(/[.!?。！？؟…]+(?=\s)|\n/g)) ends.push((m.index ?? 0) + m[0].length);
  ends.push(text.length);
  return ends;
}
const norm = (s: string) => trLower(s).toLowerCase().replace(/\s+/g, " ").trim();

function sentenceAt(text: string, ends: number[], start: number, end: number): string {
  let a = 0;
  let b = text.length;
  for (const e of ends) {
    if (e <= start) a = e;
    if (e >= end) {
      b = e;
      break;
    }
  }
  return norm(text.slice(a, b));
}

function sentencesOf(text: string): Set<string> {
  const ends = sentenceEnds(text);
  const out = new Set<string>();
  for (let i = 1; i < ends.length; i++) out.add(norm(text.slice(ends[i - 1], ends[i])));
  return out;
}

/* ------------------------------------------------------------------- the check */

/** One way of reading a text: `scan` is matched; `seg` (same length) is where its sentences are cut. */
type View = { scan: string; seg: string; rules: readonly Rule[] };

function viewsOf(text: string, market: string): View[] {
  const rules = rulesFor(market);
  const lines = text;
  const flat = lines.replace(/\n/g, " ");
  const spelled = joinSpelled(lines);
  const tags = tagWords(lines);
  const out: View[] = [
    { scan: lines, seg: lines, rules },
    { scan: flat, seg: lines, rules },
    { scan: spelled, seg: spelled, rules },
    { scan: tags, seg: tags, rules },
  ];
  if (market === "TR") {
    const fr = foldedRules(market);
    for (const v of out.slice(0, 4)) out.push({ scan: foldText(v.scan), seg: foldText(v.seg), rules: fr });
  }
  return out;
}

type Hit = { code: CaptionProblemCode; phrase: string; key: string; sentence: string; at: number };

function hitsIn(view: View): Hit[] {
  const ends = sentenceEnds(view.seg);
  const out: Hit[] = [];
  for (const rule of view.rules) {
    for (const s of findHardSpans(view.scan, [rule])) {
      out.push({
        code: RULE_CODE[rule.id] ?? "market",
        phrase: s.match.trim(),
        key: `${rule.id}|${norm(s.match)}`,
        sentence: sentenceAt(view.seg, ends, s.start, s.end),
        at: s.start,
      });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

const tally = (keys: string[]) => keys.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>());

/** A word that mixes Latin letters with Cyrillic or Greek ones: a look-alike that hides a word from the rules. */
function mixedWords(text: string): string[] {
  return (text.match(/[\p{L}\p{M}]+/gu) ?? []).filter(
    (word) => /\p{Script=Latin}/u.test(word) && /[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(word.replace(/μ/g, "")),
  );
}

/**
 * Everything that stops this text from being saved, in a stable order (the
 * clinic is shown the first). `original` is our text for the same field: a
 * required notice in it must stay, and a rule match it carries may stay only
 * inside the same, unchanged sentence.
 */
export function captionEditProblems(
  raw: string,
  args: {
    field: CaptionField;
    country?: string | null;
    /** The clinic's language: a Turkish clinic with no country set is held to Türkiye's rules. */
    language?: string | null;
    original?: string | null;
    /** The clinic's name and city, for our "📍" line (withoutNames). */
    names?: readonly (string | null | undefined)[];
  },
): CaptionProblem[] {
  const text = cleanCaption(raw);
  if (!text) return [{ code: "empty" }];
  const out: CaptionProblem[] = [];
  // Too long to save: say so, and do not run the rules over it.
  if (text.length > CAPTION_EDIT_MAX) return [{ code: "tooLong", n: text.length, max: CAPTION_EDIT_MAX }];
  const tags = hashtagsIn(text).length;
  if (args.field === "instagram" && tags > CAPTION_EDIT_MAX_TAGS) out.push({ code: "tooManyTags", n: tags, max: CAPTION_EDIT_MAX_TAGS });

  const market = captionMarket(args.country, args.language);
  const original = args.original ? cleanCaption(args.original) : "";
  // A notice our text carries cannot be edited away, whatever the clinic's country says.
  const flat = (s: string) => readable(s).replace(/\s+/g, " ");
  if (original && flat(original).includes(flat(TR_CAPTION_NOTICE)) && !flat(text).includes(flat(TR_CAPTION_NOTICE)))
    out.push({ code: "notice", notice: TR_CAPTION_NOTICE });

  const rules = rulesFor(market);
  const mine = withoutNames(readable(text), args.names ?? [], rules);
  const ours = original ? withoutNames(readable(original), args.names ?? [], rules) : "";

  for (const word of mixedWords(mine)) out.push({ code: "mixedScript", phrase: word });

  const seen = new Set<string>();
  const add = (p: CaptionProblem) => {
    const k = `${p.code}|${norm(p.phrase ?? "")}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push(p);
  };

  const oursViews = ours ? viewsOf(ours, market) : [];
  viewsOf(mine, market).forEach((view, i) => {
    const hits = hitsIn(view);
    if (!hits.length) return;
    const theirs = oursViews[i] ? hitsIn(oursViews[i]) : [];
    const have = tally(hits.map((h) => h.key));
    const allowed = tally(theirs.map((h) => h.key));
    const ourSentences = oursViews[i] ? sentencesOf(oursViews[i].seg) : new Set<string>();
    for (const h of hits) {
      // Ours carries it, as often, in this very sentence: it passed our review there (the model's too).
      if ((have.get(h.key) ?? 0) <= (allowed.get(h.key) ?? 0) && ourSentences.has(h.sentence)) continue;
      add({ code: h.code, phrase: h.phrase });
    }
  });

  // Claims run together in one hashtag.
  const ourTags = tally(hashtagsIn(ours).map((t) => norm(t)));
  const myTags = tally(hashtagsIn(mine).map((t) => norm(t)));
  for (const tag of hashtagsIn(mine)) {
    const code = tagTerm(tag.slice(1));
    if (code && (myTags.get(norm(tag)) ?? 0) > (ourTags.get(norm(tag)) ?? 0)) add({ code, phrase: tag });
  }
  return out;
}

/** A stored edit as the app reads it: a text per field, or null where the clinic kept ours. */
export type CaptionEdit = { instagram: string | null; short: string | null };

/**
 * Which version of our text an edit was written against. When the worker
 * remakes the video (a change request), its text changes, and an edit of the
 * old text no longer applies: it is ignored, and our new text shows.
 */
export function captionBase(texts: PostTexts): string {
  // FNV-1a, 64 bits as two 32-bit halves: short, stable, the same in the browser and on the server.
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const s = `${texts.instagram}\u0000${texts.short}`;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x01000193 + 0x100) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

export type CaptionEditRow = { instagram?: unknown; short?: unknown; base?: unknown };

/**
 * Our texts with the clinic's edit laid over them, and which fields it
 * changed. An edit written against another version of our text, or a field
 * that is not a usable string, is left out.
 */
export function withCaptionEdit(ours: PostTexts, row: CaptionEditRow | null | undefined): { texts: PostTexts; edited: CaptionField[] } {
  if (!row || row.base !== captionBase(ours)) return { texts: ours, edited: [] };
  const texts = { ...ours };
  const edited: CaptionField[] = [];
  for (const f of CAPTION_FIELDS) {
    const v = row[f];
    if (typeof v === "string" && v.trim() && v.length <= CAPTION_EDIT_MAX && v !== ours[f]) {
      texts[f] = v;
      edited.push(f);
    }
  }
  return { texts, edited };
}

/** fmt-style filling of a problem's sentence. */
export function captionProblemText(problems: Record<CaptionProblemCode, string>, p: CaptionProblem): string {
  return problems[p.code]
    .replace("{phrase}", p.phrase ?? "")
    .replace("{n}", String(p.n ?? ""))
    .replace("{max}", String(p.max ?? ""))
    .replace("{notice}", p.notice ?? "");
}
