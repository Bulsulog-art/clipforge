/**
 * How a good dentist sounds, said as positive craft rather than as another
 * list of prohibitions (2026-12-10, script guidance).
 *
 * Why this exists. Under the Opus judge the Sonnet scripts score about 3.5
 * on hooks and 3.2-3.3 on voice (docs/AUTONOMOUS_PLAN.md, "Text on Claude").
 * The judge's notes are about rhythm, not grammar: "short, even sentences",
 * "slightly list-like". Read as Sonnet reads them, the prompts explain why:
 * the narrator gets some twenty rules, almost all of them "never", plus a
 * per-language cue that is mostly a ban list (SPOKEN_CUES), and only one
 * reference narration (none at all for en, fr and ar). A careful model
 * that is told twenty things NOT to do and shown almost nothing to DO
 * writes the safest thing it can: one short, complete, self-contained
 * statement per card, in screen order. That is exactly "short, even
 * sentences, slightly list-like".
 *
 * So this module says what good sounds like, per language, and how a short
 * patient-education script is built (RHYTHM, HOOK_CRAFT). The ban lists
 * stay where they are (narrate.ts SPOKEN_CUES, each line tied to a known
 * mistake); this goes before them, so the model reads the target first and
 * the guard rails second.
 *
 * Only the GUIDED_LANGUAGES below get it (two blind A/B rounds: Turkish and
 * Polish won, the others were level or lost); every other language keeps the
 * 2026-12-09 prompts byte for byte.
 *
 * Everything here goes into the CACHED part of a prompt (the narrator's
 * system turn, the script brief's clinic part), and only the clinic's own
 * language is included, so the cost is a few hundred cached tokens a call.
 */

const lang2 = (l: string | undefined) => (l ?? "").toLowerCase().slice(0, 2);

/**
 * The languages whose writers, narrator and hook editor get the guidance
 * (voice guide, RHYTHM, two references, HOOK_CRAFT, the priorities line and the
 * narrator's resolved content rules). Every other language gets the prompt
 * text of 2026-12-09 unchanged, byte for byte (script-guidance-2026-12-10.test.ts).
 *
 * Decided on two blind A/B rounds in session (Sonnet writer + narrator on the
 * old and new prompts, blind Opus judges, 3 topics a language; docs/AUTONOMOUS_PLAN.md
 * "Script guidance"): Turkish won both (2-1, then 3-0, voice 3.00 -> 4.00),
 * Polish won its round (2-1). English, German and French were level, Spanish
 * won one round and lost the other, Japanese and Arabic lost both (0-3): for
 * those the extra prompt is cost and risk without a measured gain.
 * Add a language only with an A/B (or a paid eval) that shows it winning.
 */
export const GUIDED_LANGUAGES: readonly string[] = ["tr", "pl"];
export function guided(language: string | undefined): boolean {
  return GUIDED_LANGUAGES.includes(lang2(language));
}

/**
 * Per language: register, address, rhythm, the spoken connectors a native
 * speaker uses, and the tell-tale signs of translated or written text.
 * Written as a native speaker of each would brief a voice writer.
 */
export const VOICE_GUIDE: Record<string, string> = {
  tr: `Bir Türk diş hekiminin muayenede hastasına anlattığı gibi: "siz" saygısı fiillerde taşınır ("fark edersiniz", "yapın"), her cümlede "siz" ya da "sizin" demek gerekmez. Hekim "biz" der ("bakarız", "kontrol ederiz"). Kısa bir cümleyle durumu söyleyin, ardından nedeni "çünkü", "o yüzden", "-ince", "-diği için", "-ken" ile bağlanmış daha uzun bir cümleyle verin; fiil sonda, ağır isim öbekleri başta değil. "Aslında" ya da "yani" en fazla bir kez. Somut anlar: lavabo, ilk yudum çay, gece yatmadan. Çeviri ya da yazı kokar: "önemlidir", "sağlar", "gerçekleştirilir", "-mektedir", "Bu, … anlamına gelir".`,
  pl: `Mówiony polski, jak dentysta przy fotelu: forma grzecznościowa niesiona przez czasownik i konstrukcje bezosobowe ("warto", "wystarczy", "lepiej", "proszę" z bezokolicznikiem), a gabinet mówi "my" albo dentysta "ja" ("obejrzę", "sprawdzimy"). Krótkie zdanie stawia sprawę ("To normalne."), dłuższe tłumaczy dlaczego, z "bo", "więc", "ale", "a potem". "Czyli" albo "tak naprawdę" najwyżej raz. Konkretne obrazy: umywalka, pierwszy łyk kawy, wieczór przed snem. Brzmi jak tłumaczenie albo ulotka: "należy", "w celu", "dokonać", "upewnij się, że", "zdrowie jamy ustnej".`,
};

/** The shared craft of a short spoken explanation (guided languages). */
export const RHYTHM = `How a short spoken explanation is built (this is what "natural" means here):
- An arc, not a list: the moment the viewer knows, then the reason behind it, then what to do or expect, then one light closing nudge. Each sentence leads into the next; a listener should never hear where one card ends and the next begins.
- Vary the length on purpose: a short line that lands a point, then a longer one that carries the reason. Never three sentences in a row of about the same length, and never three that start the same way ("If… If… If…", "You… You… You…").
- Tie sentences together the way speech does: pick up a word or idea from the sentence before ("that", "so", "which is why", a pronoun), instead of starting every sentence from zero.
- Repeating the key noun once is fine; a pronoun is better on the third mention. Natural speech is not a thesaurus.`;

/**
 * What makes a patient-education hook work, without fear or ad-rule
 * trouble. Shapes, not sentences: the hook bank (examples.ts) has native
 * lines in each language. The market notes follow each market's
 * health-advertising rules (locale.ts marketRules has the full text).
 */
export const HOOK_CRAFT = `Hook craft (the first line, on screen and in the voice):
Shapes that work:
- The moment: a sensation, sound, object or time of day the viewer has lived ("That zing on the first sip of something cold…").
- The habit that backfires: something people do with good intent, without blame ("Rinsing right after you brush? Not so fast.").
- The belief, then a turn: a thing patients really believe, answered with "not quite" in the video, never a flat "No!".
- The timing or number from mainstream guidance, with the reason held back ("Your toothbrush is done sooner than you think.").
- The question patients ask at the chair, tied to the moment it comes up ("Aligners in, coffee in hand?").
Never: fear or threat ("Your teeth could fall out"), diagnosing the viewer ("Bleeding gums? You have gum disease."), a promise or result ("Whiter in one visit"), blaming dentists or other clinics, "Did you know…?" in any language, a listicle or a label, a textbook "What is X?", or a hook that already gives the takeaway.
The hook names the subject in the patient's words and makes sense heard once, with no context. The body answers it right away; the voice puts the viewer in the moment rather than reading the hook back.`;

/** Market notes for hooks, from each market's health-advertising rules. */
const HOOK_MARKET: Record<string, string> = {
  DE: `Germany (HWG § 11, MBO-Z): nothing that could stir fear or worry, no before/after, no "risk-free" or "harmless", no testimonials.`,
  AT: `Austria (ÄrzteG/ZÄG and the Standesrichtlinien): factual, no fear, no before/after, no testimonials.`,
  TR: `Türkiye (RG 33075): information only, no superlatives, no urgency, nothing that steers the viewer to book or to this clinic.`,
  JP: `Japan (医療広告ガイドライン): no 誇大 or 比較 wording, no 体験談, no before/after, no promise of 無痛 or 確実.`,
  PL: `Poland (Kodeks Etyki Lekarskiej art. 63): information only, nothing that reads as advertising the practice or the dentist.`,
  FR: `France (Code de la santé publique, R.4127-215-1 for dentists): information that is fair, measured and not comparative, no testimonials, no promise of result.`,
  GB: `United Kingdom (CAP Code, GDC): accurate and not misleading, no "painless" or "risk-free", nothing that frightens the viewer into treatment.`,
  US: `United States (FTC, state dental boards): truthful, no guarantees, no "painless", no fear, no unsubstantiated "best".`,
};
const GCC = ["AE", "SA", "QA", "KW", "BH", "OM"];

export function hookCraft(country?: string): string {
  const c = (country ?? "").trim().toUpperCase();
  const note = HOOK_MARKET[c === "UK" ? "GB" : c] ?? (GCC.includes(c) ? `Gulf (DHA, DoH, MOHAP, Saudi MOH): no "best", 100%, instant results or "no side effects", no testimonials, no fear.` : "");
  return note ? `${HOOK_CRAFT}\n${note}` : HOOK_CRAFT;
}

/** The clinic language's voice guide ("" for a language that is not guided). */
export function voiceGuide(language: string | undefined): string {
  return VOICE_GUIDE[lang2(language)] ?? "";
}
