/**
 * A clinic's own version of a video's Instagram or TikTok / Shorts text: the
 * checks it must pass before it is saved, and how the stored edit is laid
 * over our text. Pure: no I/O, no model (caption-edit.test.ts).
 *
 * The checks are the fixed ones our own caption passes (worker/src/dental:
 * hard-rules.ts scanHardRules + scanMarketRules for the clinic's country,
 * week.ts captionProblems' Türkiye steering check, post-kit.ts's required
 * notice), plus the fear-and-pressure rule the public ad checker runs. The
 * model review our text also gets is NOT run on an edit (it would cost money
 * on every save): what can be checked here is what a phrase shows.
 *
 * Limits (caption-limits.ts): 2,200 characters per text, at most 5 hashtags in the Instagram text.
 */
import type { CaptionProblemCode } from "@/content/dentvideo-caption-edit";
import { FEAR_RULE, scanHardRules, scanMarketRules, marketCode, type HardHit, type Rule } from "./hard-rules";
import { trSteering } from "./closing-line";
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

/** Line ends as "\n", no other control characters, no space at either end. */
export function cleanCaption(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
}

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
};

function scanRule(text: string, rule: Rule): HardHit | null {
  for (const re of rule.patterns) {
    const m = text.match(re);
    if (m) return { rule: rule.id, match: m[0], why: rule.why };
  }
  return null;
}

/**
 * Everything that stops this text from being saved, in a stable order (the
 * clinic is shown the first). `original` is our text for the same field: a
 * required notice in it must stay in the edit, word for word.
 */
export function captionEditProblems(
  raw: string,
  args: {
    field: CaptionField;
    country?: string | null;
    original?: string | null;
    /**
     * The clinic's name and city: our text names them on its "📍" line, and they are not a claim
     * ("Best Choice Dental" is a name). They are left out of the scan, as the worker never scans that line.
     */
    names?: readonly (string | null | undefined)[];
  },
): CaptionProblem[] {
  const text = cleanCaption(raw);
  if (!text) return [{ code: "empty" }];
  const out: CaptionProblem[] = [];
  if (text.length > CAPTION_EDIT_MAX) out.push({ code: "tooLong", n: text.length, max: CAPTION_EDIT_MAX });
  const tags = hashtagsIn(text).length;
  if (args.field === "instagram" && tags > CAPTION_EDIT_MAX_TAGS) out.push({ code: "tooManyTags", n: tags, max: CAPTION_EDIT_MAX_TAGS });
  const country = args.country ?? undefined;
  // A notice our text carries (Türkiye) cannot be edited away.
  if (marketCode(country) === "TR" && args.original?.includes(TR_CAPTION_NOTICE) && !text.includes(TR_CAPTION_NOTICE))
    out.push({ code: "notice", notice: TR_CAPTION_NOTICE });
  const words = scanned(text, args.names);
  const ours = args.original ? scanned(cleanCaption(args.original), args.names) : "";
  // A phrase our own text already carries as often passed our review there (with the model's, which an
  // edit does not get): keeping it is not a new claim. One more of it is.
  const added = (phrase: string) => count(words, phrase) > count(ours, phrase);
  const hits: HardHit[] = [...scanHardRules(words), ...[scanRule(words, FEAR_RULE)].filter((h): h is HardHit => !!h), ...scanMarketRules(words, country)];
  for (const h of hits) if (added(h.match)) out.push({ code: RULE_CODE[h.rule] ?? "market", phrase: h.match.trim() });
  if (marketCode(country) === "TR") {
    const s = trSteering(words);
    if (s && added(s) && !out.some((p) => p.code === "booking")) out.push({ code: "booking", phrase: s.trim() });
  }
  return out;
}

const fold = (s: string) => s.toLocaleLowerCase();

/** How often `phrase` occurs in `text`, ignoring case. */
function count(text: string, phrase: string): number {
  const t = fold(text);
  const p = fold(phrase);
  if (!p) return 0;
  let n = 0;
  for (let at = t.indexOf(p); at >= 0; at = t.indexOf(p, at + p.length)) n++;
  return n;
}

/**
 * The text the rules read: without the clinic's own name and city, and with every hashtag also
 * read as words ("#painless_whitening" says "painless").
 */
function scanned(text: string, names: readonly (string | null | undefined)[] = []): string {
  let t = text;
  for (const name of names) {
    const n = name?.replace(/\s+/g, " ").trim();
    if (n && n.length >= 2) t = t.split(n).join(" ");
  }
  return `${t}\n${hashtagsIn(t).map((tag) => tag.slice(1).replace(/_/g, " ")).join("\n")}`;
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
