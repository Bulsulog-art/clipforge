/**
 * Download names for a clinic's videos and subtitle files:
 *
 *   <clinic>-<week>-<n>[-<title>][-<lang>].mp4     ornek-dis-klinigi-2026-11-30-2-dis-tasi-temizligi.mp4
 *                                                  dentvideo-2026-11-30-2.mp4 (a Japanese clinic and title)
 *                                                  sample-dental-2026-11-30-2-encias-que-sangran-es.mp4
 *   <clinic>-<day>-clip-<n>[-<title>].mp4          a recorded clip, numbered among that day's clips
 *
 * Unique: no two videos of a clinic share a week and number (a second-language version shares its
 * original's number and adds its language), so a phone never saves "dentvideo (1).mp4" again.
 * Meaningful in every language: the week and number always; the title too where it can be written in
 * plain letters (Latin scripts, accents and ı, ł, ß … transliterated). A Japanese or Arabic title is
 * not guessed at: the ASCII name stops at the number, and a server download also carries the title
 * itself as an RFC 5987 `filename*` (with the ASCII name as `filename`, for anything older).
 *
 * The numbers are the order the videos were made in (created_at, then id) within their week, over
 * every video of that week whatever its state, so a number never moves once a file was saved: the
 * library, the email's share page and the subtitle download all compute it from the same rows.
 * Pure: no I/O, no React.
 */

export type PlaceRow = {
  id: string;
  kind: string;
  week_of: string;
  created_at?: string | null;
  topic?: { translationOf?: unknown; language?: unknown } | null;
};

/** Where a video sits: its week (or a clip's day), its number there, and a second-language version's language. */
export type FilePlace = { date: string; n: number; clip?: boolean; lang?: string };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const LANG = /^[a-z]{2}$/;

const byMade = (a: PlaceRow, b: PlaceRow) => {
  const x = a.created_at ?? "";
  const y = b.created_at ?? "";
  if (x !== y) return x < y ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
};

/** Every row's place, from all the rows of its week (pass whole weeks: a missing row would renumber the rest). */
export function filePlaces(rows: readonly PlaceRow[]): Map<string, FilePlace> {
  const out = new Map<string, FilePlace>();
  const groups = new Map<string, PlaceRow[]>();
  const add = (key: string, r: PlaceRow) => {
    const g = groups.get(key);
    if (g) g.push(r);
    else groups.set(key, [r]);
  };
  const translations: PlaceRow[] = [];
  for (const r of rows) {
    const date = String(r.week_of ?? "").slice(0, 10);
    if (!DAY.test(date)) continue;
    if (r.kind === "translation") translations.push(r);
    else add(`${r.kind === "recording" ? "clip" : "video"}|${date}`, r);
  }
  const made = new Map<string, number>();
  for (const [key, group] of groups) {
    const [family, date] = key.split("|");
    group.sort(byMade).forEach((r, i) => out.set(r.id, { date, n: i + 1, ...(family === "clip" ? { clip: true } : {}) }));
    if (family === "video") made.set(date, group.length);
  }
  // A second-language version: its original's number and its language. One whose original is not
  // among the rows gets a number after the week's videos, so it can never take another's name.
  const orphans = new Map<string, number>();
  for (const r of [...translations].sort(byMade)) {
    const date = String(r.week_of).slice(0, 10);
    const lang = typeof r.topic?.language === "string" && LANG.test(r.topic.language) ? r.topic.language : "alt";
    const of = typeof r.topic?.translationOf === "string" ? out.get(r.topic.translationOf) : undefined;
    if (of && !of.clip && of.date === date) {
      out.set(r.id, { date, n: of.n, lang });
      continue;
    }
    const k = (orphans.get(date) ?? 0) + 1;
    orphans.set(date, k);
    out.set(r.id, { date, n: (made.get(date) ?? 0) + k, lang });
  }
  return out;
}

/** Letters a plain-letter name writes differently from "drop the accent". */
const LATIN: Record<string, string> = {
  ß: "ss", ẞ: "SS", æ: "ae", Æ: "AE", œ: "oe", Œ: "OE", ø: "o", Ø: "O", ł: "l", Ł: "L", đ: "d", Đ: "D",
  ð: "d", Ð: "D", þ: "th", Þ: "Th", ı: "i", İ: "I", ħ: "h", Ħ: "H",
};
/** German writes ä ö ü as ae oe ue when it has to (Zähne → zaehne); everyone else drops the dots. */
const GERMAN: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue", Ä: "Ae", Ö: "Oe", Ü: "Ue" };

/** True when most of the text's letters are not Latin (Japanese, Arabic …): no transliteration is attempted. */
function mostlyOtherScript(text: string): boolean {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  return letters > 0 && latin * 2 < letters;
}

/**
 * "Diş taşı temizliği" → "dis-tasi-temizligi": lower-case ASCII letters, digits and single hyphens,
 * at most `max` characters, never ending in a hyphen. "" when nothing plain is left, or when the text
 * is mostly in another script (a stray "Q&A" in a Japanese title would mislead more than it says).
 */
export function asciiSlug(text: string | null | undefined, opts: { max?: number; lang?: string | null } = {}): string {
  const max = opts.max ?? 40;
  let s = String(text ?? "").normalize("NFKC");
  if (mostlyOtherScript(s)) return "";
  // Arabic-Indic and Persian digits are digits.
  s = s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
  if (opts.lang === "de") s = s.replace(/[äöüÄÖÜ]/g, (c) => GERMAN[c]);
  s = s.replace(/[ßẞæÆœŒøØłŁđĐðÐþÞıİħĦ]/g, (c) => LATIN[c]);
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
}

/** The text cut to at most `maxBytes` of UTF-8, on a code point. */
function capBytes(text: string, maxBytes: number): string {
  const utf8 = new TextEncoder();
  let bytes = 0;
  let out = "";
  for (const ch of text) {
    const b = utf8.encode(ch).length;
    if (bytes + b > maxBytes) break;
    bytes += b;
    out += ch;
  }
  return out;
}

/**
 * The text as it is, made safe for a file name: no control, format (bidi overrides that could make
 * "evil‮4pm.exe" read as an mp4), private-use or unassigned characters, none of \ / : * ? " < > |
 * or the header's own ; , ' ` %, spaces as hyphens, no leading dot, at most `maxBytes` of UTF-8.
 */
export function unicodeSlug(text: string | null | undefined, opts: { maxBytes?: number; lang?: string | null } = {}): string {
  const lower = (s: string) => {
    try {
      return opts.lang ? s.toLocaleLowerCase(opts.lang) : s.toLowerCase();
    } catch {
      return s.toLowerCase();
    }
  };
  const s = lower(String(text ?? "").normalize("NFC"))
    .replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Cs}]/gu, "")
    .replace(/[\\/:*?"<>|;,'`%]+/g, " ")
    .replace(/[\s\p{Z}]+/gu, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-.]+|-+$/g, "");
  return capBytes(s, opts.maxBytes ?? 90).replace(/[-.\s]+$/u, "");
}

export type DownloadParts = {
  /** The clinic's name ("Sample Dental Practice"); "dentvideo" when it has none or none in plain letters. */
  clinic?: string | null;
  /** From filePlaces; without one the name falls back to the title and the video's id. */
  place?: FilePlace | null;
  title?: string | null;
  /** The language the title and clinic name are written in (German transliterates ä as ae). */
  language?: string | null;
  /** A second-language version's language, when there is no place to carry it. */
  lang?: string | null;
  /** The video's id: keeps a name without a place unique. */
  id?: string | null;
};

function parts(p: DownloadParts, slug: (text: string | null | undefined, max: number) => string, clinicMax: number, titleMax: number): string {
  const clinic = slug(p.clinic, clinicMax) || "dentvideo";
  const title = slug(p.title, titleMax);
  const lang = p.place?.lang ?? (p.lang && LANG.test(p.lang) ? p.lang : undefined);
  const where = p.place ? `${p.place.date}-${p.place.clip ? "clip-" : ""}${p.place.n}` : "";
  // Without a place, the id's start keeps the name unique (two "Bleeding gums" in different weeks).
  const id = !p.place && p.id ? p.id.replace(/[^0-9a-z]/gi, "").slice(0, 8).toLowerCase() : "";
  return [clinic, where, title, id, lang].filter(Boolean).join("-");
}

/** The ASCII download name without its extension: what `a.download`, a shared File and `filename=` use. */
export function downloadBase(p: DownloadParts): string {
  return parts(p, (t, max) => asciiSlug(t, { max, lang: p.language }), 32, 40);
}

/** The same name in the clinic's own script (Japanese, Arabic, Turkish letters …), for `filename*`. */
export function downloadBaseUnicode(p: DownloadParts): string {
  return parts(p, (t, maxBytes) => unicodeSlug(t, { maxBytes, lang: p.language }), 60, 120);
}

/** RFC 5987 value characters: everything else is percent-encoded (encodeURIComponent leaves ' ( ) * as they are). */
const rfc5987 = (s: string) => encodeURIComponent(s).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/**
 * `Content-Disposition: attachment` for a download: `filename` in plain ASCII always, and `filename*`
 * (UTF-8, RFC 5987/6266) with the name in the clinic's script when that differs. Browsers that know
 * `filename*` use it; the rest fall back to the ASCII name.
 */
export function attachmentHeader(asciiName: string, unicodeName?: string | null): string {
  const ascii = asciiName.replace(/[^A-Za-z0-9._-]+/g, "-") || "dentvideo";
  const head = `attachment; filename="${ascii}"`;
  return unicodeName && unicodeName !== ascii ? `${head}; filename*=UTF-8''${rfc5987(unicodeName)}` : head;
}
