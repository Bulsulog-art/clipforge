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
 * split into words, Turkish capitals), and once more loosely (loose(): without
 * accents or marks in any language, look-alike letters as letters, signs and
 * emoji between letters as a space, leetspeak, pieces of a claim joined; the
 * rules are read the same way). Claims glued into one token (a hashtag, a
 * handle, an address, "pain‑free") are read as their letters run together.
 * A rule match that our own text carries may stay only where the whole
 * sentence around it is ours, unchanged, between the same neighbours, and no
 * more often than ours has it (reviews of PR #349: a substring count let
 * "permanent teeth" pay for "permanent results"; a kept question let a new
 * answer through).
 *
 * Deterministic checks cannot catch every rewording. The clinic posts from its
 * own account, and the save message says what the text claims is theirs.
 *
 * Limits (caption-limits.ts): 2,200 characters per text, at most 5 hashtags in the Instagram text.
 */
import type { CaptionProblemCode } from "@/content/dentvideo-caption-edit";
import { FEAR_RULE, HARD_RULES, MARKET_HARD_RULES, findHardSpans, marketCode, trLower, type Rule } from "./hard-rules";
import { TR_STEERING } from "./closing-line";
import type { PostTexts } from "./posting";
import { CAPTION_EDIT_MAX, CAPTION_EDIT_MAX_TAGS, CAPTION_FIELDS, hashtagsIn, textHash, type CaptionField } from "./caption-limits";

export { CAPTION_EDIT_MAX, CAPTION_EDIT_MAX_TAGS, CAPTION_FIELDS, hashtagsIn, textHash, type CaptionField };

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

/*
 * The loose reading (second review of PR #349): what a phone shows as a word, whatever it is made
 * of. Small capitals, circled and squared letters and flag letters as letters; accents, combining
 * marks, Arabic tatweel and harakat dropped (and the rules read the same way, so "für" meets
 * "fuer" and "réduction" meets "reduction"); blank-looking letters, emoji, dashes, slashes and
 * dots between letters as one space; digits inside a word read as the letters they stand in for
 * ("gu4ranteed"); "1OO%" and "💯" as 100%; separators between Japanese characters dropped;
 * single letters ("g, u, a, r…") and short pieces of a claim ("gua ran teed") joined.
 */
const LOOK_ALIKE: Record<string, string> = Object.fromEntries(
  Array.from("ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘꞯʀꜱᴛᴜᴠᴡʏᴢ").map((c, i) => [c, "abcdefghijklmnopqrstuvwyz"[i]]),
);
const LEET: Record<string, string> = { "4": "a", "3": "e", "0": "o", "1": "i" };
const CJK = "\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}ー";
const CJK_GAP = new RegExp(`(?<=[${CJK}])[^\\p{L}\\p{N}\\n]+(?=[${CJK}])`, "gu");
const GERMAN = new Set(["DE", "AT", "CH"]);

/** Letters without accents or marks, for a text and for a rule's source alike. */
function bare(s: string, german: boolean): string {
  const out = s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ـ/g, "")
    .replace(/ı/g, "i")
    .replace(/ł/g, "l")
    .replace(/Ł/g, "L");
  return german ? out.replace(/([aou])e/gi, "$1") : out;
}

/**
 * Hard terms a clinic might split into pieces ("gua ran teed", "pain less", "guar-anteed"), as one
 * word, in the loose reading's letters. Pieces are joined only when together they are one of these.
 */
const PIECES =
  /^(guaranteed?|guarantees|painless|painfree|riskfree|risikofrei|schmerzfrei|schmerzlos|garantiert|garantizad[oa]s?|garantie|garantili|agrisiz|acisiz|indoloro|indolore|permanent|discount|indirim|bedava|ucretsiz|rabatt|cheapest|beforeafter|vorhernachher|oncesisonrasi|testimonials?)$/;

function joinPieces(line: string): string {
  const words = line.split(" ");
  const out: string[] = [];
  for (let i = 0; i < words.length; ) {
    let took = 1;
    for (let k = 4; k >= 2; k--) {
      const piece = words.slice(i, i + k);
      if (piece.length < k || piece.some((p) => p.length > 7 || !/^\p{L}+$/u.test(p))) continue;
      if (PIECES.test(piece.join(""))) {
        out.push(piece.join(""));
        took = k;
        break;
      }
    }
    if (took === 1) out.push(words[i]);
    i += took;
  }
  return out.join(" ");
}

function loose(text: string, german: boolean): string {
  const t = text
    .replace(/💯/gu, "100%")
    .replace(/[\u{1F150}-\u{1F169}]/gu, (c) => String.fromCharCode(65 + c.codePointAt(0)! - 0x1f150))
    .replace(/[\u{1F170}-\u{1F189}]/gu, (c) => String.fromCharCode(65 + c.codePointAt(0)! - 0x1f170))
    .replace(/[\u{1F1E6}-\u{1F1FF}]/gu, (c) => String.fromCharCode(65 + c.codePointAt(0)! - 0x1f1e6))
    .replace(/[ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘꞯʀꜱᴛᴜᴠᴡʏᴢ]/gu, (c) => LOOK_ALIKE[c])
    // A capital I written for an l inside a lower-case word ("aIın").
    .replace(/(?<=\p{Ll})I(?=\p{Ll})/gu, "l")
    // Blank letters that show as a space.
    .replace(/[ㅤᅟᅠﾠ⠀]/g, " ");
  const lowered = bare(trLower(t).toLowerCase(), german)
    .replace(/(?<![\p{L}\p{N}])[\doO]*\d[\doO]*(?=\s?%)/gu, (m) => m.replace(/o/gi, "0"))
    .replace(/(?<=\p{L})[4310](?=\p{L})/gu, (d) => LEET[d])
    .replace(/(?<=\p{L})[!|](?=\p{L})/gu, "i")
    .replace(/(?<=\p{L})\$+(?![\p{N}])/gu, (m) => "s".repeat(m.length))
    .replace(CJK_GAP, "");
  return lowered
    .split("\n")
    .map((line) => {
      const spaced = line
        .replace(/[^\p{L}\p{N}\p{Sc}%]+/gu, (run) => (/[.!?。！？؟…]\s/.test(run) || /[.!?。！？؟…]$/.test(run) ? ". " : " "))
        .trim();
      return joinPieces(joinSpelled(spaced));
    })
    .join("\n");
}

/**
 * Claims glued into one token: a hashtag, a handle, an address or a word with its pieces held
 * together by dashes, dots or emoji ("#best-dentist", "@bestdentistbristol", "bestdentist.com",
 * "pain‑free", "p🦷a🦷i🦷n🦷l🦷e🦷s🦷s"), read as its letters run together. A single plain word
 * is left to the rules, except the few that are only ever claims ("painfree", "booknow").
 */
const GLUED_WORDS: [RegExp, CaptionProblemCode][] = [
  [/painfree|riskfree|100percent|guaranteedresults?|omurboyu|hayatboyu/, "promise"],
  [/(?:best|top|leading|cheapest|no1|number1|numberone)(?:dentist|dental|clinic|practice|doctor|orthodont|implant|smile)|eniyi(?:dis|klinik|hekim|doktor)/, "best"],
  [/specialoffer|percentoff|freeconsult|freewhitening|freecheckup/, "price"],
  [/beforeafter|beforeandafter|oncesisonrasi|vorhernachher/, "beforeAfter"],
  [/booknow|booktoday|bookonline|callnow|callustoday|randevual/, "booking"],
];
function gluedTerm(token: string, german: boolean): CaptionProblemCode | null {
  const runs = loose(token, german).match(/[\p{L}\p{N}]+/gu) ?? [];
  if (!runs.length) return null;
  const glued = runs.join("");
  const whole = runs.length > 1 || /^[#@]/.test(token) || /\.[a-z]{2,}/i.test(token);
  if (whole) {
    const code = tagTerm(glued);
    if (code) return code;
  }
  for (const [re, code] of GLUED_WORDS) if (re.test(glued)) return code;
  return null;
}

/** The clinic's name and city, when they are not claims on their own (review of PR #349: "Painless Dental" stays a promise). */
function cleanNames(names: readonly (string | null | undefined)[], rules: readonly Rule[]): { name: string; i: number }[] {
  return names
    .map((n, i) => ({ name: n?.normalize("NFKC").replace(/\s+/g, " ").trim() ?? "", i }))
    .filter(({ name }) => name.length >= 4 && findHardSpans(name, rules).length === 0 && !tagTerm(name.replace(/\s+/g, "")));
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wholeWord = (s: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(s)}(?![\\p{L}\\p{N}])`, "giu");

/**
 * Our "📍" line names the clinic and its city, and they are not claims. But the line is read with
 * the names in place, and twice more under it (second review of PR #349): with every word of the
 * names taken out ("📍 pain Bristol less" reads "pain less") and with each name as what it is
 * ("📍 Top Harbour Dental Clinic" reads "Top dental clinic", "📍 Best in Bristol" "Best in town").
 * A match in the line itself may stay only if it lies wholly inside a name (inName).
 */
function withPinReadings(text: string, names: { name: string; i: number }[]): string {
  if (!names.length) return text;
  const words = [...new Set(names.flatMap(({ name }) => name.split(" ")).filter((w) => w.length >= 3))].sort((a, b) => b.length - a.length);
  return text
    .split("\n")
    .flatMap((line) => {
      if (!line.trimStart().startsWith("📍")) return [line];
      let out = line;
      for (const w of words) out = out.replace(wholeWord(w), " ");
      let as = line;
      for (const { name, i } of [...names].sort((a, b) => b.name.length - a.name.length)) as = as.replace(wholeWord(name), i === 0 ? "dental clinic" : "town");
      return [line, out.replace(/ +/g, " ").trim(), as];
    })
    .join("\n");
}

/* --------------------------------------------------------------------- the rules */

const STEERING: Rule = { id: "steering" as Rule["id"], why: "", patterns: [TR_STEERING] };

/**
 * Edit-only wording: what the loose reading leaves of a claim once its signs are gone ("before /
 * after" reads "before after", "100 percent"). Kept here, not in the worker's rules, because our
 * own texts are written with the signs and the worker never reads them loosely.
 */
const LOOSE_EXTRA: Rule[] = [
  { id: "absolute", why: "", patterns: [/(?<![\p{L}\p{N}])(100|hundred) ?percent(?![\p{L}])/iu] },
  {
    id: "before_after",
    why: "",
    patterns: [/(?<![\p{L}])before ?(\+|vs\.?|n|x|→|->)? ?after(?!\s+(meals?|eating|food|each|every|you|your|brushing|bed|sleep))(?![\p{L}])/iu],
  },
];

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

/**
 * The markets whose rules a clinic's text is held to: its country's, and Türkiye's too for a
 * clinic that writes in Turkish, wherever it is (second review of PR #349).
 */
export function captionMarkets(country?: string | null, language?: string | null): string[] {
  const m = captionMarket(country, language);
  const out = m ? [m] : [];
  if (plain(language ?? "").startsWith("tr") && m !== "TR") out.push("TR");
  return out;
}

const ruleCache = new Map<string, Rule[]>();
function rulesFor(markets: readonly string[], loosely = false): Rule[] {
  const key = `${markets.join(",")}|${loosely}`;
  let r = ruleCache.get(key);
  if (r) return r;
  const base: Rule[] = [...HARD_RULES, FEAR_RULE];
  for (const m of markets) base.push(...((MARKET_HARD_RULES[m] ?? []) as unknown as Rule[]));
  if (markets.includes("TR")) base.push(STEERING);
  if (loosely) base.push(...LOOSE_EXTRA);
  const german = markets.some((m) => GERMAN.has(m));
  r = loosely
    ? base.map((rule) => ({
        ...rule,
        patterns: rule.patterns.map((re) => {
          try {
            return new RegExp(bare(re.source, german), re.flags);
          } catch {
            return re;
          }
        }),
      }))
    : base;
  ruleCache.set(key, r);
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
/** A sentence that is no neighbour: empty, or only hashtags (a clinic adds its own at the end). */
const noNeighbour = (s: string) => !s || /^(#[\p{L}\p{N}_]+\s*)+$/u.test(s);

/**
 * The sentence a match sits in, with the sentence before and after it (second review of PR #349:
 * "Is whitening permanent? Yes, with us." kept our question and changed its answer).
 */
function contextAt(text: string, ends: number[], start: number, end: number): string {
  const segs: string[] = [];
  let a = 0;
  let b = ends.length - 1;
  for (let i = 1; i < ends.length; i++) {
    if (ends[i] <= start) a = i;
    if (ends[i] >= end) {
      b = i;
      break;
    }
  }
  for (let i = 1; i < ends.length; i++) segs.push(norm(text.slice(ends[i - 1], ends[i])));
  const cur = norm(text.slice(ends[a], ends[b]));
  let prev = "";
  for (let i = a - 1; i >= 0 && !prev; i--) if (!noNeighbour(segs[i])) prev = segs[i];
  let next = "";
  for (let i = b; i < segs.length && !next; i++) if (!noNeighbour(segs[i])) next = segs[i];
  return `${prev}\u0001${cur}\u0001${next}`;
}

/* ------------------------------------------------------------------- the check */

/** One way of reading a text: `scan` is matched; `seg` (same length) is where its sentences are cut. */
type View = { scan: string; seg: string; rules: readonly Rule[] };

function viewsOf(text: string, markets: readonly string[]): View[] {
  const rules = rulesFor(markets);
  const loose_ = rulesFor(markets, true);
  const german = markets.some((m) => GERMAN.has(m));
  const lines = text;
  const flat = lines.replace(/\n/g, " ");
  const spelled = joinSpelled(lines);
  const tags = tagWords(lines);
  const looseLines = loose(lines, german);
  const looseTags = loose(tags, german);
  return [
    { scan: lines, seg: lines, rules },
    { scan: flat, seg: lines, rules },
    { scan: spelled, seg: spelled, rules },
    { scan: tags, seg: tags, rules },
    { scan: looseLines, seg: looseLines, rules: loose_ },
    { scan: looseLines.replace(/\n/g, " "), seg: looseLines, rules: loose_ },
    { scan: looseTags, seg: looseTags, rules: loose_ },
  ];
}

type Hit = { code: CaptionProblemCode; phrase: string; key: string; ctx: string; at: number };

function hitsIn(view: View): Hit[] {
  const ends = sentenceEnds(view.seg);
  const out: Hit[] = [];
  for (const rule of view.rules) {
    for (const s of findHardSpans(view.scan, [rule])) {
      const key = `${rule.id}|${norm(s.match)}`;
      const phrase = s.match.trim();
      out.push({ code: RULE_CODE[rule.id] ?? "market", phrase: phrase.length > 60 ? `${phrase.slice(0, 59)}…` : phrase, key, ctx: `${key}\u0002${contextAt(view.seg, ends, s.start, s.end)}`, at: s.start });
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
 * inside the same, unchanged sentence, between the same neighbours.
 */
export function captionEditProblems(
  raw: string,
  args: {
    field: CaptionField;
    country?: string | null;
    /** The clinic's language: a Turkish-writing clinic is held to Türkiye's rules too (captionMarkets). */
    language?: string | null;
    original?: string | null;
    /** The clinic's name and city, for our "📍" line (withPinReadings). */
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

  const markets = captionMarkets(args.country, args.language);
  const german = markets.some((m) => GERMAN.has(m));
  const original = args.original ? cleanCaption(args.original) : "";
  // A notice our text carries cannot be edited away, whatever the clinic's country says.
  const flat = (s: string) => readable(s).replace(/\s+/g, " ");
  if (original && flat(original).includes(flat(TR_CAPTION_NOTICE)) && !flat(text).includes(flat(TR_CAPTION_NOTICE)))
    out.push({ code: "notice", notice: TR_CAPTION_NOTICE });

  const names = cleanNames(args.names ?? [], rulesFor(markets));
  const mine = withPinReadings(readable(text), names);
  const ours = original ? withPinReadings(readable(original), names) : "";
  // A match wholly inside the clinic's name or city, on our "📍" line: the name is not a claim.
  const looseNames = names.map(({ name }) => loose(name, german));
  const inName = (h: Hit) => {
    const p = loose(h.phrase, german);
    return !!p && looseNames.some((n) => n.includes(p) && loose(h.ctx.split("\u0001")[1] ?? "", german).includes(n));
  };

  for (const word of mixedWords(readable(text))) out.push({ code: "mixedScript", phrase: word });

  const seen = new Set<string>();
  const add = (p: CaptionProblem) => {
    const k = `${p.code}|${norm(p.phrase ?? "")}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push(p);
  };

  const oursViews = ours ? viewsOf(ours, markets) : [];
  viewsOf(mine, markets).forEach((view, i) => {
    const hits = hitsIn(view);
    if (!hits.length) return;
    const have = tally(hits.map((h) => h.ctx));
    const allowed = tally(oursViews[i] ? hitsIn(oursViews[i]).map((h) => h.ctx) : []);
    for (const h of hits) {
      // Ours carries it, as often, in this very sentence between the same neighbours: it passed our review there (the model's too).
      if ((have.get(h.ctx) ?? 0) <= (allowed.get(h.ctx) ?? 0)) continue;
      if (names.length && inName(h)) continue;
      add({ code: h.code, phrase: h.phrase });
    }
  });

  // Claims glued into one token, and run together in one hashtag.
  const tokens = (s: string) => s.split(/\s+/).filter(Boolean);
  const ourTokens = tally(tokens(ours).map((t) => norm(t)));
  const myTokens = tally(tokens(mine).map((t) => norm(t)));
  for (const token of tokens(mine)) {
    const code = gluedTerm(token, german);
    if (code && (myTokens.get(norm(token)) ?? 0) > (ourTokens.get(norm(token)) ?? 0)) add({ code, phrase: token });
  }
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
  return textHash(`${texts.instagram}\u0000${texts.short}`);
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
