import type { Locale } from "@/content/dentvideo-locales";

/**
 * Where a line may not break, as a native reader of each language expects, written into the copy as
 * no-break spaces (U+00A0) on the server. CSS has no switch for these, and a phone's narrow column
 * meets every one of them (docs/SITE_RESEARCH.md, mobile pass 2026-12-03):
 *
 * - every language: a size never splits ("1080 × 1920" stayed "1080 ×" at a Japanese line's end);
 * - Polish: a one-letter word (a, i, o, u, w, z) never ends a line, it goes down with the next word
 *   ("w / każdy poniedziałek" in the hero headline at 360 px);
 * - French: ? ! : ; and » never start a line, nor does « end one ("Dois-je filmer quelque chose / ?").
 *
 * Only spaces change: the words, and so every test, search and structured-data copy that compares
 * them with spaces normalised, stay the same.
 */
const NBSP = " ";

export function typeset(locale: Locale, text: string): string {
  let t = text.replace(/(\d) ([×x]) (\d)/g, `$1${NBSP}$2${NBSP}$3`);
  if (locale === "pl") t = t.replace(/(?<=^|[\s(„"«])([aiouwzAIOUWZ]) (?=\S)/g, `$1${NBSP}`);
  if (locale === "fr") t = t.replace(/ ([?!:;»])/g, `${NBSP}$1`).replace(/« /g, `«${NBSP}`);
  return t;
}

/** typeset() over every string in a content object (arrays and plain objects; anything else as is). */
export function typesetAll<T>(locale: Locale, value: T): T {
  if (typeof value === "string") return typeset(locale, value) as T;
  if (Array.isArray(value)) return value.map((v) => typesetAll(locale, v)) as T;
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, typesetAll(locale, v)])) as T;
  }
  return value;
}
