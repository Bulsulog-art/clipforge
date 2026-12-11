/**
 * What "sounds like a dentist, not like AI" means, in patterns a machine can
 * check. Shared by the writers' prompts (told up front), the deterministic
 * post-checks in week.ts (before any paid reviewer runs) and the offline
 * rubric (rubric.ts). Every list here came from reading real output: the 30
 * baseline scripts in fixtures/baseline-scripts.json and docs/QUALITY.md.
 *
 * Pure and dependency-free so it is tested directly.
 */
import { hookLimit, isUnspaced, speechRate, speechSeconds, speechUnits } from "./locale.js";
import { isClickbait } from "./known-mistakes.js";

const L = "[\\p{L}\\p{N}]";
/** Word-bounded, case-insensitive, Unicode-aware (\b only knows ASCII). */
const w = (s: string) => new RegExp(`(?<!${L})(?:${s})(?!${L})`, "iu");

const lang2 = (l: string | undefined) => (l ?? "").toLowerCase().slice(0, 2);

/**
 * The language's speaking rate, in its speech unit per second (words;
 * characters for Japanese). ONE table for the length gate, the post-checks
 * and the rubric: locale.ts SPEECH_RATES, set from measured ElevenLabs audio
 * where there is any (KM-171). This file had its own table until 2026-12-07.
 */
export const spokenRate = (language: string | undefined) => speechRate(language).perSecond;

/** Estimated seconds to say `text` (the finished audio, at the language's measured rate). */
export const spokenSeconds = speechSeconds;

/** Narration length a Reel/Short holds: hard limits for the post-check, a sweet spot for the rubric. */
export const NARRATION_SECONDS = { min: 15, idealMin: 22, idealMax: 45, max: 60 } as const;

/** The hook has to land in the first ~2 seconds of speech, plus a breath before the answer starts. */
export function hookBudget(language: string | undefined): number {
  return Math.round(spokenRate(language) * 3.5);
}

// ---------------------------------------------------------------------------
// Hooks

export type HookShape = "question" | "moment" | "mistake" | "myth" | "fact" | "statement";

/** Openers the judge and the hook editor already reject, in every language. */
const DID_YOU_KNOW = w(
  "did you know|wussten sie|weißt du(?!,? was)|¿?sabías que|¿?sabía usted|¿?sabías|biliyor muydunuz|biliyor musunuz|biliyor muydun|saviez-vous|le saviez-vous|lo sapeva|lo sapevi|sapevi che|sabia que|sabias que|czy wiesz|czy wiedzą państwo|هل تعلم|هل تعلمون",
);
const TEXTBOOK = [
  /^what (is|are)\s/i,
  /^was (ist|sind)\s/iu,
  /^¿?qu[ée] (es|son) (el|la|los|las|un|una)\s/iu,
  /(?<![\p{L}])nedir\s*\?*\s*$/iu,
  w("^qu'est-ce que|^che cos'è|^o que é|^czym jest|^ما هو|^ما هي"),
  /とは(何|なに)/u,
  /\b(is|are) .{2,40} important\?$/i,
  /(önemli mi|wichtig\?|es importante\?|importante\?)\s*$/iu,
  // "How does X work?" / "X nasıl yapılır?" / "What should you watch for after X?"
  /^how (does|do|to) .{2,60}(work|done)\?$/i,
  /^wie (funktionier|läuft|verläuft)\p{L}* .{2,60}\?$/iu,
  /^¿?cómo (funciona|se hace|es el proceso)/iu,
  /nasıl (işler|çalışır|yapılır|uygulanır|takılıp çıkarılır|önlersiniz|önlenir)\s*\?\s*$/iu,
  /nelere dikkat etmel\p{L}*\s*\?\s*$/iu,
];
const LISTICLE = w("\\d+\\s+(tips?|things?|ways?|signs?|ipucu|şey|yol|işaret|tipps?|dinge|wege|anzeichen|consejos?|cosas|señales|trucos|astuces|choses|consigli|cose|dicas|coisas|porad|rzeczy|sposob\\p{L}*)");
/** "Topic: description" — a label, not a sentence. */
const LABEL = /^[^:?!.]{3,40}:\s+\S/u;
/** A flat "No!" — medicine is rarely absolute, and reviewers reject it. */
const FLAT_NO = w("no!|nein!|hayır!|hayır,? hayır|¡no!|non !|non!|nie!|لا!|いいえ!");
/** Words that hold a hook open: a contrast, a "than you think", a not-quite. */
const TENSION = w(
  "mistake|error|fehler|hata\\p{L}*|erreur|errore|erro|błąd|this\\.?$|esto\\.?$|ceci|das hier|işte|\\p{L}+m[ıiuü]yor|but|yet|though|than you think|not quite|not always|usually not|here's why|ama|ancak|fakat|aslında|sandığınızdan|sandığından|değil|aber|doch|obwohl|als sie denken|als du denkst|lieber nicht|nicht ganz|nicht immer|pero|aunque|de lo que crees|de lo que cree|no siempre|no del todo|mais|pourtant|pas (tout à fait|toujours|si vite)|però|eppure|non (sempre|proprio)|mas|porém|nem sempre|ale|jednak|nie zawsze|لكن|ليس دائماً|でも|実は|とは限らない",
);

export type HookFinding = { code: "did_you_know" | "textbook" | "listicle" | "label" | "flat_no" | "gives_answer" | "flat_statement" | "too_long" | "clickbait"; detail: string };

/**
 * What is wrong with a hook, deterministically. Empty means "no known
 * failure", not "great" — the judge decides great.
 */
export function hookProblems(hook: string, language: string | undefined): HookFinding[] {
  const h = hook.trim();
  const out: HookFinding[] = [];
  if (DID_YOU_KNOW.test(h)) out.push({ code: "did_you_know", detail: `"Did you know" opener: ${h}` });
  if (TEXTBOOK.some((re) => re.test(h))) out.push({ code: "textbook", detail: `textbook question: ${h}` });
  if (LISTICLE.test(h)) out.push({ code: "listicle", detail: `listicle label: ${h}` });
  if (LABEL.test(h) && !/\?\s*$/.test(h.split(":")[0])) out.push({ code: "label", detail: `"Topic: description" label: ${h}` });
  if (FLAT_NO.test(h)) out.push({ code: "flat_no", detail: `flat "No!" — say "not quite" / "usually not": ${h}` });
  // "Der Grund überrascht." (DE aligner render, Nov 2026; docs/KNOWN_MISTAKES.md KM-10).
  if (isClickbait(h)) out.push({ code: "clickbait", detail: `clickbait — promises a surprise instead of naming the subject: ${h}` });
  const open = /[?？؟…]|\.\.\.|—|–/.test(h) || TENSION.test(h);
  if (!open) {
    // A number in a closed statement is usually the answer ("3 aşamada gerçekleşir.").
    if (/\d/.test(h)) out.push({ code: "gives_answer", detail: `states the answer instead of opening a question: ${h}` });
    else out.push({ code: "flat_statement", detail: `flat statement with nothing left open: ${h}` });
  }
  if (speechUnits(h, language) > hookLimit(language).max) out.push({ code: "too_long", detail: `${speechUnits(h, language)} ${isUnspaced(language) ? "characters" : "words"}, limit ${hookLimit(language).max}` });
  return out;
}

/** Problems that make a hook unusable (the editor drops such candidates; the post-check sends them back). */
export const BLOCKING_HOOK = new Set<HookFinding["code"]>(["did_you_know", "textbook", "listicle", "label", "flat_no", "too_long", "clickbait"]);

export function hookShape(hook: string): HookShape {
  const h = hook.trim();
  if (/^(that|this|ese|esa|aquel|aquella|o |a |jene|dieses?|bu |o an|şu |ce |cette|quella|quel|aquela|aquele|to |تلك|あの)/iu.test(h) || /…|\.\.\.$/.test(h)) return "moment";
  if (/\?[^?]*(not quite|usually not|lieber nicht|nicht ganz|no siempre|no del todo|pas si vite|değil|aslında)/iu.test(h) || /\?\s*\S+.*\.$/u.test(h)) return "myth";
  if (/[?？؟]\s*$/u.test(h)) return "question";
  if (w("mistake|wrong|error|fehler|falsch|hata|yanlış|equivoc\\p{L}*|erreur|errore|erro|błąd").test(h)) return "mistake";
  if (/\d/.test(h)) return "fact";
  return "statement";
}

// ---------------------------------------------------------------------------
// Generic AI filler and written register

/**
 * Phrases that mark a script as machine-written or leaflet-like, by
 * language. Each one was seen in real output or is a known model tic. They
 * are banned outright: the writers are told up front, the post-check sends
 * a script back if one slips through.
 */
export const FILLER: Record<string, string[]> = {
  en: ["your smile deserves", "your smile is our priority", "we're here to help", "we are here to help", "don't hesitate to", "in today's world", "game-changer", "game changer", "journey to a", "it is important to note", "it's important to note", "here's the thing", "for more information", "your oral health matters"],
  tr: ["daha fazla bilgi için", "bizimle iletişime geçin", "gülüşünüz bizim için önemli", "sağlıklı bir gülümseme için", "unutmayın,", "önem arz eder", "oldukça önemlidir", "ağız sağlığınız için gerekli adımları", "sağlıklı gülüşler"],
  de: ["ihr lächeln ist uns wichtig", "wissen sie was", "für weitere informationen", "kontaktieren sie uns", "entscheidend für ihre zahngesundheit", "ein strahlendes lächeln", "wir sind für sie da", "zögern sie nicht"],
  es: ["tu salud bucal es clave", "estamos aquí para ayudarte", "estamos aquí para ayudarle", "pues mira, la verdad es que", "un viaje hacia", "no dudes en", "no dude en", "para más información", "cabe destacar", "tu sonrisa merece", "¡nos vemos pronto!"],
  fr: ["n'hésitez pas", "pour plus d'informations", "votre sourire mérite", "il convient de noter", "nous sommes là pour vous"],
  it: ["non esiti a", "per maggiori informazioni", "il suo sorriso merita", "siamo qui per aiutarla"],
  pt: ["não hesite em", "para mais informações", "o teu sorriso merece", "estamos aqui para ajudar"],
  pl: ["nie wahaj się", "nie wahajcie się", "w celu uzyskania", "należy podkreślić", "państwa uśmiech zasługuje"],
  ar: ["لا تترددوا", "تجدر الإشارة إلى", "لمزيد من المعلومات", "ابتسامتكم تستحق"],
  ja: ["お気軽にお問い合わせください", "詳しくはお問い合わせください", "することが重要です"],
};

/** Written-register markers: correct grammar, wrong for speech. */
export const WRITTEN_REGISTER: Record<string, RegExp[]> = {
  tr: [w("gerçekleştiril\\p{L}*|gerçekleşir|sağlanmaktadır|mevcuttur|\\p{L}+(mekte|makta)(dır|dir)"), w("önem arz")],
  de: [w("erfolgt|gewährleistet|im rahmen (de[rsm]|eine[rs]?)|seitens"), w("es ist wichtig, (zu|dass)")],
  es: [w("se lleva a cabo|cabe destacar|cabe mencionar|es importante (que|destacar)|resulta fundamental")],
  en: [w("is carried out|it is important to|is performed by|in order to ensure")],
  fr: [w("il convient de|s'effectue|est réalisée? par")],
  it: [w("viene effettuat\\p{L}*|si raccomanda di|è importante sottolineare")],
  pt: [w("é realizad\\p{L}*|recomenda-se|é importante salientar")],
  pl: [w("dokonuje się|przeprowadzany jest|należy podkreślić|w celu")],
  ar: [/يتم إجراء|تجدر الإشارة|حيث إن/u],
  ja: [/を行います|となっております|に関しましては/u],
};

/** Stock openers the old spoken cues taught the narrator; one per week is a tic, two is a pattern. */
export const STOCK_OPENERS = w(
  "^(wissen sie was|weißt du was|pues mira|mira,? la verdad|here's the thing|bakın,|aslında,|vous savez|sa una cosa|sabe que mais|wiedzą państwo co|wiesz co|في الحقيقة|実は)",
);

export function fillerHits(text: string, language: string | undefined): string[] {
  const t = text.toLocaleLowerCase(lang2(language) || "en");
  const list = [...(FILLER[lang2(language)] ?? []), ...(lang2(language) === "en" ? [] : FILLER.en.filter((p) => p.length > 14))];
  return [...new Set(list.filter((p) => t.includes(p)))];
}

export function registerHits(text: string, language: string | undefined): string[] {
  const out: string[] = [];
  for (const re of WRITTEN_REGISTER[lang2(language)] ?? []) {
    const m = text.match(re);
    if (m) out.push(m[0]);
  }
  return out;
}

// ---------------------------------------------------------------------------
// The call to action

// The closing-line checks live in closing-line.ts, which the web app mirrors
// (scripts/sync-hard-rules.mjs) so a clinic's own closing line is judged by
// the same rules in the settings form as in the worker.
export { BLOCKING_CTA, ctaProblems, trSteering, urgencyPhrase, type CtaFinding } from "./closing-line.js";

/**
 * How the closing line should sound in this market, told to the writers.
 * Türkiye is strictest: the clinic may inform, not steer, so the close
 * always ends on the viewer's own dentist (locale.ts marketRules, the
 * narrator and the compliance reviewer all say so). The video's own move
 * comes from closingMoves (one per video of the week); this guide names the
 * family of moves so a rewrite stays in it.
 */
export function ctaGuide(country: string | undefined, address: "formal" | "informal" = "formal"): string {
  const c = (country ?? "").toUpperCase();
  // The guide used to give ONE example sentence, and the planner copied it
  // word for word into every video of the week (live run, Nov 2026: three of
  // three Turkish closings were the example verbatim). So it describes the
  // move and names the subject-specific part; the post-check rejects a copy.
  const shared = `Write it fresh for THIS video: name its subject (the implant, the aligners, the bleeding gums…) so it could not close any other video. Never copy an example sentence, never the same wording as the clinic's other videos this week, never the clinic's name (the handle is shown on screen), no exclamation mark, no urgency.`;
  if (c === "TR")
    return `The closing line is the concrete tip itself: the one thing to do, keep doing or avoid for THIS subject, said plainly (owner decision 2026-12-03, known mistake KM-136). It never sends the viewer to a dentist with no reason ("hekiminize sorun", "size neyin uygun olduğunu hekiminiz söyler", KM-125): the notice under every Turkish video already says to consult the doctor. A referral to their dentist (hekiminiz) stays only for a real warning sign, with its trigger (the sign and this subject's own timeframe, as a plain sentence: "… ise hekiminize gösterin."), in the scene BEFORE the closing tip. A closing that only states a fact the body already gave is not a tip (KM-178): it names something the viewer does. Moves that work: the one thing to remember, a small step at home, the moment this matters and what to do then, the one mistake to avoid, the habit to keep while it heals. ${shared} Never "randevu alın/planlayın", "muayene planlayın", "bize ulaşın/yazın/sorun", "iletişime geçin", "kliniğimiz", and never ask viewers to like, comment on or share the post — Türkiye's rules (RG 33075) forbid steering viewers to book or to a clinic.`;
  const sign = address === "informal" ? "a sign worth mentioning at your next check-up" : "a sign worth mentioning at the next check-up";
  return `The closing line is one calm, specific sentence tied to THIS video's subject, in the clinic's language. Moves that work: the one thing to remember, a small step at home, ${sign}, passing the video on to someone it would help, keeping it for the moment it applies, or a plain invitation to ask the practice about this subject. It may invite the viewer to ask the practice or book a check-up, but never a generic "for more information, contact us". ${shared}`;
}

/**
 * The ways a video can close, in the order a week walks through them
 * (closingMove). All 18 published samples close with the same move (ask
 * the dentist, or bring it up at the next check-up), so a week of five read
 * like one video made five times. Each entry tells the writer the move, never a sentence to
 * copy, and none loosens a rule: ctaGuide, the post-check (scriptProblems)
 * and the reviewers judge the closing line exactly as before.
 *
 * Türkiye (RG 33075) gets information-only moves: nothing that sends the
 * viewer to this clinic, and no request to like, comment on or share the
 * post (md. 7/1-ğ). Since the owner's decision of 2026-12-03 (KM-136) a
 * Turkish video ends on the concrete tip itself: the RG 33075 notice under
 * every Turkish video already tells the viewer to consult their doctor, so a
 * closing "hekiminize sorun" only repeated it. A referral to their own
 * dentist stays for a real warning sign, with its trigger, before the tip. A
 * Turkish-language clinic with no country set gets the same, to be safe.
 *
 * The takeaway move names the recap openers on purpose: a short closing
 * that starts with one ("In short: brush gently.") is sent back by
 * repeatedScreen as a recap, which costs a paid revision round.
 */
export function closingMoves(country: string | undefined, language: string | undefined): string[] {
  const c = (country ?? "").trim().toUpperCase();
  const remember = `the one thing to remember: the closing line states this video's takeaway in a few plain words, as a plain statement, never opened with "in short", "Kısaca", "Özetle", "Kurz gesagt", "En bref" or another recap word. The closing may restate what the body said, but add no recap scene before it`;
  const step = `one small step at home: a concrete, everyday thing to do that fits THIS subject, said as plain advice and never as a promise of a result`;
  if (c === "TR" || (!c && lang2(language) === "tr"))
    return [
      // KM-178: "the takeaway as a plain statement" came back as "Giden şey diş taşıdır.", a fact the body had just given.
      `${remember}, as the tip itself: what the viewer does, keeps doing or avoids because of it, never a fact from the body said once more ("X is Y") (KM-178); no "ask your dentist" after it (KM-136).`,
      `${step}, and the step is the last thing said (KM-136).`,
      `the one mistake to avoid with THIS subject, said as plain advice ("Kanıyor diye fırçalamayı bırakmayın."), never as a scare.`,
      `the moment this matters: name when THIS applies to the viewer (after a whitening session, the first days with an implant…) and the one thing to do then, as information, not a call to act.`,
      `the habit to keep while it heals or settles (the first days, the healing months): one concrete thing, said plainly.`,
    ];
  const takeaway = `${remember}.`;
  const home = `${step}.`;
  return [
    takeaway,
    `ask us: a calm, plain invitation to ask the practice about THIS video's subject; no price, offer, amenity, opening hours or booking promise, and never a generic "contact us for more information".`,
    home,
    `pass it on: suggest sending the video to one person it would help, named by their situation (someone with new aligners, a parent whose toddler hates brushing…); never ask for likes, comments or follows.`,
    `a sign worth mentioning: one specific thing about THIS subject the viewer might notice, and that it is worth bringing up at the next check-up.`,
    `keep it for later: suggest saving the video for the moment it applies, and name that moment for THIS subject (the first evening with new aligners, the days after a whitening session…).`,
  ];
}

/** A small stable string hash (FNV-1a, 32 bit), so a seed picks the same move on every run. */
function seedHash(seed: string): number {
  let h = 0x811c9dc5;
  for (const ch of seed) {
    h ^= ch.codePointAt(0) ?? 0;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * The closing move for the `nth` video of a week (counted by the closings
 * the week already has). `seed` is stable for one clinic and one week, so a
 * week starts at its own place in the list and the next videos take the
 * moves after it: five videos, five different moves.
 */
export function closingMove(country: string | undefined, language: string | undefined, seed: string, nth: number): string {
  const moves = closingMoves(country, language);
  return moves[(seedHash(seed) + Math.max(0, Math.floor(nth))) % moves.length];
}

/**
 * Closings the prompts used to give as examples, per market. A closing that
 * is one of them was copied, not written (Nov 2026: three of three Turkish
 * closings were the first one, verbatim); the post-check sends it back and
 * the rubric marks it down.
 */
export function ctaTemplates(country: string | undefined): string[] {
  return (country ?? "").toUpperCase() === "TR"
    ? ["Merak ettiğiniz bir şey varsa bir sonraki kontrolünüzde hekiminize sorabilirsiniz."]
    : ["Notice it too? Mention it at your next check-up.", "If this sounds familiar, mention it at your next check-up."];
}

// ---------------------------------------------------------------------------
// Repetition inside one script

const tok = (s: string) => new Set(s.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter((t) => t.length > 2));
/** Token overlap (Jaccard) of two lines, 0-1. */
export function overlap(a: string, b: string): number {
  const A = tok(a);
  const B = tok(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const t of A) if (B.has(t)) n++;
  return n / (A.size + B.size - n);
}

/**
 * A recap heading: the planner kept ending the body with a "Kısaca / Kurz
 * gesagt / What to do" list that restated the scenes above it (live run:
 * 7 of 9 scripts), which costs 4-6 seconds and says nothing new.
 */
const RECAP = w(
  "kısaca|kısa cevap|özetle|özet|sonuç olarak|kurz gesagt|zusammengefasst|zusammenfassung|fazit|auf einen blick|in short|in a nutshell|to sum up|summary|recap|the short answer|en resumen|resumiendo|en bref|en résumé|in breve|riassumendo|em resumo|resumindo|w skrócie|podsumowując|باختصار|まとめ",
);

/**
 * Lines on screen that say the same thing twice: two lines with most of their
 * words in common, or a recap heading. The takeaway restated as a scene, then
 * again as a list item, was the most common flaw of the Nov 2026 live run
 * ("Mit Alignern ist Wasser die sichere Wahl." / "Mit Alignern am besten nur
 * Wasser trinken." / "Nur Wasser mit Alignern").
 */
/** Long function words that would make two unrelated lines look alike. */
const FUNCTION_WORDS = new Set(
  (
    "your yours this that these those with from have will they them then than when what more also just into very been were about there their " +
    "eine einen einem einer nicht auch oder wenn dann sich sind wird kann ihre ihren ihrem ihrer ihnen mehr noch schon sehr beim nach über unter dass " +
    "daha için gibi kadar sonra önce bile veya ancak çünkü bunu olan olarak sizin sizi size " +
    "para como pero esto esta este tiene puede donde cuando"
  ).split(" "),
);

// Content words only (longer than 3 letters), so "die", "mit", "ve" do not make two lines look alike.
const contentWords = (s: string) => new Set([...tok(s)].filter((t) => t.length > 3 && !FUNCTION_WORDS.has(t)));
function contained(a: string, b: string): number {
  const A = contentWords(a);
  const B = contentWords(b);
  if (Math.min(A.size, B.size) < 2) return 0;
  let n = 0;
  for (const t of A) if (B.has(t)) n++;
  return n / Math.min(A.size, B.size);
}

/** Two on-screen lines that say the same thing (the measure repeatedScreen uses). */
export function linesEcho(a: string, b: string): boolean {
  return overlap(a, b) >= 0.5 || contained(a, b) >= 0.75;
}

export function repeatedScreen(lines: string[], skip: (string | undefined)[] = []): string[] {
  const out: string[] = [];
  const recap = lines.find((l) => RECAP.test(l) && l.split(/\s+/).length <= 4);
  if (recap) out.push(`"${recap}" is a recap of what the video already showed`);
  // The hook (which the body answers) and the closing are allowed to echo the
  // body; body lines are not allowed to echo each other. A paraphrase shares
  // most of the shorter line's words ("Nur Wasser mit Alignern" ⊂ "Mit
  // Alignern am besten nur Wasser trinken"), so either measure counts.
  const long = lines.filter((l) => tok(l).size >= 3 && !skip.includes(l));
  for (let i = 0; i < long.length; i++)
    for (let j = i + 1; j < long.length; j++)
      if (linesEcho(long[i], long[j])) {
        out.push(`"${long[j].slice(0, 60)}" repeats "${long[i].slice(0, 60)}"`);
        return out;
      }
  return out;
}

/**
 * Tag questions bolted onto a statement ("…olmaz, değil mi?", "…, oder?").
 * The Turkish spoken cues used to list "değil mi?" as a natural link, and the
 * narrator put it at the end of a closing claim — it sounds unsure of itself,
 * and on a medical fact it sounds like a trick question.
 */
const TAG_QUESTION = w("değil mi\\s*\\?|öyle değil mi\\s*\\?|oder\\s*\\?|nicht wahr\\s*\\?|gell\\s*\\?|right\\s*\\?|isn't it\\s*\\?|¿verdad\\s*\\?|verdad\\s*\\?|n'est-ce pas\\s*\\?|vero\\s*\\?|não é\\s*\\?|prawda\\s*\\?");
/** A bare "No." answering the hook: medicine is rarely absolute (the hook rules say "not quite"). */
const BARE_NO = /(^|[.!?]\s+)(no|nope|nein|hayır|non|nie|لا)\s*[.!]/iu;

export function spokenTics(text: string): string[] {
  const out: string[] = [];
  const t = text.match(TAG_QUESTION);
  if (t) out.push(`tag question "${t[0]}" — say it as a plain statement`);
  const n = text.match(BARE_NO);
  if (n) out.push(`a bare "${n[2]}." — medicine is rarely absolute; say "not quite" / "usually not" with the reason`);
  return out;
}

/** The clinic's name said in the closing (and so in every video's last line). */
export function namesClinic(text: string, clinicName: string): boolean {
  const flat = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const words = flat(clinicName).split(" ").filter(Boolean);
  const t = ` ${flat(text)} `;
  // Its first two words together ("elm tree", "bogazici implant"), or a long
  // proper name in it ("viktualienmarkt") — never a dental word on its own,
  // which every script says ("implant", "dental").
  // The other languages' dental words too (KM-60): "Cabinet Dentaire Exemple"
  // flagged every French closing line with "dentaire" in it, three drafts running.
  const generic = /^(dental|dentist\w*|clinic\w*|klinik\w*|praxis|zahnpraxis|zahnarzt\w*|zahnmedizin\w*|agiz|dis|sagligi|family|care|studio|center|centre|merkezi|implant\w*|smile\w*|dentaire\w*|dentari\w*|dentale|dentali|odontolog\w*|stomatolog\w*|gabinet\w*|cabinet|clinique\w*|clinica\w*)$/u;
  const phrase = words.length >= 2 ? `${words[0]} ${words[1]}` : "";
  const proper = words.filter((x) => x.length >= 8 && !generic.test(x));
  return (!!phrase && t.includes(` ${phrase} `)) || proper.some((x) => t.includes(` ${x}`));
}

/** Share of the caption's sentences lifted from the narration (the caption should add, not repeat). */
export function copiedShare(caption: string, narration: string): number {
  const split = (s: string) => s.split(/(?<=[.!?。？！])\s+|\n+/u).map((x) => x.trim()).filter((x) => tok(x).size >= 4);
  const cs = split(caption);
  const ns = split(narration);
  if (!cs.length || !ns.length) return 0;
  return cs.filter((c) => ns.some((n) => overlap(c, n) >= 0.7)).length / cs.length;
}

// ---------------------------------------------------------------------------
// Clinical red flags a pattern can see

/** Salt-water rinses belong to extractions and implant surgery, never to root canals (accuracy.ts AFTERCARE_GUIDE). */
const SALT = w("salt[- ]water|tuzlu su|salzwasser|agua (con|y) sal|eau salée|acqua e sale|água (com|e) sal|wod\\p{L}* z sol\\p{L}*|ماء (و|ب)ملح|塩水");
const ROOT_CANAL = w("root canal|kanal tedavi\\p{L}*|wurzel\\p{L}*|endodonc\\p{L}*|dévitalisation|traitement de canal|devitalizzazion\\p{L}*|tratamento de canal|leczeni\\p{L}* kanałow\\p{L}*|علاج العصب|根管");
const EXTRACTION = w("extraction|implant\\p{L}*|çekim|diş çeki\\p{L}*|extrakt\\p{L}*|zahnentfernung|extracci[oó]n|extraction|estrazion\\p{L}*|extração|ekstrakcj\\p{L}*|خلع|抜歯");
const MEDICATION = w("painkiller\\p{L}*|ibuprofen|paracetamol|antibiotic\\p{L}*|ağrı kesici\\p{L}*|antibiyoti\\p{L}*|schmerzmittel\\p{L}*|antibioti\\p{L}*|analgésic\\p{L}*|antibiótic\\p{L}*|antidolorifici|analgési\\p{L}*|leki przeciwbólowe|مسكن\\p{L}*|مضاد حيوي|痛み止め|抗生");
const DEFER = w("dentist\\p{L}*|hekim\\p{L}*|doktor\\p{L}*|zahnarzt\\p{L}*|zahnärzt\\p{L}*|dentista\\p{L}*|odontólog\\p{L}*|médic\\p{L}*|dentiste|medico|lekarz\\p{L}*|stomatolog\\p{L}*|طبيب\\p{L}*|歯科医|先生");
/** Made-up statistics: a percentage that is not a guideline (100% and "20% off" are compliance hits, caught by the hard rules). */
const PERCENT = /(?<![\d.,])(?!100\s?[%％])\d{1,2}([.,]\d)?\s?[%％](?!\s*(off|rabatt|indirim|descuento|de descuento|günstiger|sconto|réduction|de réduction|desconto|zniżk))/iu;

/**
 * A sentence that tells the viewer to take or use a medicine, or recommends
 * one ("a painkiller can help"), in any of the clinic languages. A sentence
 * that only names one ("Ağrı kesici sadece sinyali kısar": a painkiller only
 * quiets the signal) gives no advice and needs no deferral (eval run 6, the
 * Turkish false positive in docs/AUTONOMOUS_PLAN.md "Text on Claude").
 * Advice NOT to overuse one ("…fazla kullanmayın") is safety advice and is
 * not flagged either; a positive instruction or recommendation is.
 * Turkish forms are listed whole: a bare "al" prefix would hit "alır", "alan".
 */
const TAKE_MEDICINE = w(
  [
    // en
    "take|taking|use|using|try|reach for|pop|helps?|can help|works",
    // tr (positive forms only)
    "alın|alınız|alabilirsiniz|alınabilir|almanız|almalısınız|kullanın|kullanınız|kullanabilirsiniz|kullanılabilir|kullanmanız|kullanmalısınız|içebilirsiniz|yutun|işe yarar|yardımcı olur|yardımcı olabilir|rahatlatır|rahatlatabilir",
    // de
    "nehmen|nimm|einnehmen|eingenommen|einzunehmen|anwenden|verwenden|hilft|helfen|greifen sie",
    // es / pt / it
    "toma|tome|tomar|tómate|tómese|usa|use|usar|ayuda|ayudan|puede ayudar|prend[ai]|assum[ai]|aiuta|ajuda",
    // fr
    "prenez|prends|prendre|utilisez|aide|peut aider|soulage",
    // pl
    "weź|weźcie|bierz\\p{L}*|brać|przyjm\\p{L}*|zażyj\\p{L}*|zażyw\\p{L}*|stosuj\\p{L}*|sięgn\\p{L}*|pomaga|pomoże",
    // ar
    "تناول\\p{L}*|خذ|خذوا|خذي|استخدم\\p{L}*|استعمل\\p{L}*|يساعد|تساعد",
    // ja (no word boundaries in Japanese: matched as substrings below)
  ].join("|"),
);
const TAKE_MEDICINE_JA = /飲ん|飲み|飲む|服用|使っ|使い|使用|効き/u;
/** Japanese has no spaces, so the word-bounded MEDICATION never matched "痛み止めを…": matched as substrings. */
const MEDICATION_JA = /痛み止め|鎮痛剤|抗生/u;

export function medicationAdvice(sentence: string): boolean {
  if (MEDICATION_JA.test(sentence) && TAKE_MEDICINE_JA.test(sentence)) return true;
  return MEDICATION.test(sentence) && TAKE_MEDICINE.test(sentence);
}

export function clinicalFlags(text: string): string[] {
  const out: string[] = [];
  // KM-218 (A/B 2026-12-10, ja): "歯石が取れると歯の表面が出る" — after scaling or with receding gums it is the root surface that is bared.
  const bared = text.match(JA_SURFACE_BARED);
  if (bared) out.push(`"${bared[0]}": what is bared after tartar removal or with receding gums is the root surface (歯の根もと), not the tooth's surface`);
  if (SALT.test(text) && ROOT_CANAL.test(text) && !EXTRACTION.test(text)) out.push("salt-water rinse in a root-canal script (extraction/implant aftercare)");
  for (const sentence of text.split(/(?<=[.!?])\s+|(?<=[。？！])\s*|\n/u)) {
    if (medicationAdvice(sentence) && !DEFER.test(sentence)) out.push(`medication advice without "as your dentist advises": ${sentence.trim().slice(0, 80)}`);
  }
  const p = text.match(PERCENT);
  if (p) out.push(`a percentage statistic ("${p[0]}") — invented numbers are not allowed`);
  return out;
}

const JA_SURFACE_BARED = /歯の表面が(?:出|むき出し|露出|見え)/u;

/**
 * KM-217 (A/B 2026-12-10, ar): "على شكل حرف سي" — a Latin letter read aloud
 * in Arabic (floss "in a C shape"), on a card as "C". Arabic speakers do not
 * name the shape by a Latin letter; the voice reads "سي". Japanese is left
 * alone: 「Cの字」 is how Japanese dentists say it.
 */
const AR_LETTER_NAME = /حرف\s+(?:سي|بي|دي|إي|اي|إف|جي|إتش|آي|جاي|كي|إل|إم|إن|أو|كيو|آر|إس|تي|يو|في|دبليو|إكس|واي|زد|زي)(?![\p{L}])/u;
const LATIN_LETTER = /(?<![\p{L}\p{N}])[A-Za-z](?![\p{L}\p{N}])/u;
export function latinLetterInArabic(text: string, language: string | undefined): string | undefined {
  if ((language ?? "").toLowerCase().slice(0, 2) !== "ar") return undefined;
  return (text.match(AR_LETTER_NAME) ?? text.match(LATIN_LETTER))?.[0];
}

/** Digits (and digit ranges) in a text, for "the narration may not add numbers". */
export function numbersIn(text: string): Set<string> {
  return new Set((text.match(/\d+/g) ?? []).map((n) => String(Number(n))));
}

/**
 * An effect stated as certain ("Diş eti sağlığını korur.", "inceltmez") —
 * the reviewers send these back for a hedge; the rubric counts them so a
 * prompt change that reduces them shows up offline.
 */
const EFFECT: Record<string, RegExp> = {
  tr: /(?<![\p{L}])(korur|azaltır|neden olur|yol açar|güçlendirir|inceltmez|zarar vermez|iyileştirir|tehdit eder|giderir)(?![\p{L}])/iu,
  de: /(?<![\p{L}])(schützt|beseitigt|schadet nicht|schädigt nicht|stärkt|entfernt alle)(?![\p{L}])/iu,
  es: /(?<![\p{L}])(protege|elimina|no daña|fortalece|causa)(?![\p{L}])/iu,
  en: /(?<![\p{L}])(protects|eliminates|doesn't damage|does not damage|strengthens|causes)(?![\p{L}])/iu,
};
const HEDGE: Record<string, RegExp> = {
  tr: /(ebil|abil|genellikle|çoğu|olabilir|beklenmez|bazen|sıklıkla|yardımcı ol)/iu,
  de: /(?<![\p{L}])(kann|können|könnte|oft|meist\p{L}*|häufig|in der regel|manchmal|helfen)(?![\p{L}])/iu,
  es: /(?<![\p{L}])(puede\p{L}*|pueden|suele\p{L}*|generalmente|a menudo|normalmente|a veces|ayuda\p{L}*)(?![\p{L}])/iu,
  en: /(?<![\p{L}])(can|may|might|usually|often|most|typically|helps?)(?![\p{L}])/iu,
};

export function unhedgedClaims(text: string, language: string | undefined): string[] {
  const l = lang2(language);
  const effect = EFFECT[l];
  const hedge = HEDGE[l];
  if (!effect || !hedge) return [];
  return text
    .split(/(?<=[.!?。？！])\s+|\n/)
    .map((x) => x.trim())
    .filter((x) => effect.test(x) && !hedge.test(x) && !/[?¿？]/.test(x));
}
