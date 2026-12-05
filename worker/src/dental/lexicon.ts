/**
 * Dental terms per language, as the voice should read them (design §3.3).
 *
 * An entry with an `alias` is respelled in the text the voice reads (the
 * plan keeps the written form): ElevenLabs eleven_multilingual_v2 takes no
 * phoneme tags, and a respelling in our own text is free and testable. An
 * entry without an alias is a term we have checked reads correctly as
 * written, or have not checked yet (`verifiedBy: null`); it also tells the
 * spoken-form lint that an all-caps term is known (speech-text.ts
 * spokenFormProblems).
 *
 * `verifiedBy` says how we know: a local faster-whisper round trip of a real
 * take, the owner's ear, or nothing yet. The same list can later be published
 * as an ElevenLabs pronunciation dictionary (up to three per request); the
 * paid voice eval V1 hears the unverified ones.
 */

export type LexiconEntry = { term: string; alias?: string; verifiedBy: "whisper-roundtrip" | "owner-ear" | null; note?: string };

export const LEXICON: Record<string, LexiconEntry[]> = {
  tr: [
    // Respelled in the OpenAI tts-1 era; not yet heard on ElevenLabs.
    { term: "Invisalign", alias: "İnvizalayn", verifiedBy: null },
    { term: "implant", verifiedBy: "whisper-roundtrip", note: "TR samples, local faster-whisper 2026-12-03" },
    { term: "kanal tedavisi", verifiedBy: null },
    { term: "diş taşı", verifiedBy: "whisper-roundtrip", note: "TR samples, local faster-whisper 2026-12-03" },
    { term: "kuron", verifiedBy: null },
    { term: "DSÖ", verifiedBy: null, note: "expanded to Dünya Sağlık Örgütü (speech-text.ts ABBREVIATIONS)" },
  ],
  de: [
    { term: "Invisalign", alias: "Invisalein", verifiedBy: null },
    { term: "PZR", verifiedBy: "whisper-roundtrip", note: "expanded to professionelle Zahnreinigung: tts-1-hd misread it (Nov 2026)" },
    { term: "KFO", verifiedBy: null, note: "expanded to Kieferorthopädie" },
    { term: "Zahnstein", verifiedBy: null },
    { term: "Parodontitis", verifiedBy: null },
    { term: "Aligner", verifiedBy: "whisper-roundtrip", note: "read correctly as written; respelled it got worse (Nov 2026)" },
    { term: "Bleaching", verifiedBy: "whisper-roundtrip", note: "read correctly as written (Nov 2026)" },
    { term: "Veneers", verifiedBy: "whisper-roundtrip", note: "read correctly as written (Nov 2026)" },
    { term: "WHO", verifiedBy: null, note: "expanded to Weltgesundheitsorganisation" },
  ],
  es: [
    { term: "Invisalign", alias: "Invisalain", verifiedBy: null },
    { term: "endodoncia", verifiedBy: null },
    { term: "OMS", verifiedBy: null, note: "expanded to Organización Mundial de la Salud" },
  ],
  en: [
    { term: "Invisalign", verifiedBy: null },
    { term: "WHO", verifiedBy: null, note: "expanded to World Health Organization" },
  ],
  fr: [{ term: "détartrage", verifiedBy: null }],
  it: [{ term: "detartrasi", verifiedBy: null }],
  pt: [{ term: "destartarização", verifiedBy: null }],
  pl: [{ term: "skaling", verifiedBy: null }],
  ja: [{ term: "知覚過敏", verifiedBy: null, note: "Japanese runs on eleven_v3 (KM-69)" }],
  ar: [{ term: "التقويم الشفاف", verifiedBy: null }],
};

const lang2 = (l: string | undefined) => (l ?? "").toLowerCase().slice(0, 2);

/** Respellings for a language: written form → what the voice reads. */
export function respellings(language: string | undefined): Record<string, string> {
  return Object.fromEntries((LEXICON[lang2(language)] ?? []).filter((e) => e.alias).map((e) => [e.term, e.alias!]));
}

/** All-caps terms the voice handles (expanded or read as written): the lint does not flag them. */
export function knownAcronyms(language: string | undefined): Set<string> {
  return new Set((LEXICON[lang2(language)] ?? []).map((e) => e.term).filter((t) => /^\p{Lu}{2,}$/u.test(t)));
}
