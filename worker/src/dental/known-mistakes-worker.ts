/**
 * Known mistakes whose checks run in the worker only (docs/KNOWN_MISTAKES.md).
 *
 * Same idea as known-mistakes.ts — a row in the register, the verbatim text
 * in a regression test, a hit sends the draft back to the writer — but kept
 * out of that file on purpose: known-mistakes.ts is mirrored into the web app
 * (scripts/sync-hard-rules.mjs), whose tests run every rule over the live
 * preview library and fail on any hit not listed in LIVE_FLAWS. KM-47 hits the
 * live German aligner preview, so moving these rules there needs that list
 * (web/src/lib/dentvid/known-mistakes.test.ts) updated in the same change.
 * Until then they guard every new script here, which is what a clinic's week
 * goes through.
 *
 * Two kinds of rule:
 *  - sentence rules, like known-mistakes.ts (every pattern must match one
 *    sentence or on-screen line);
 *  - script rules, which look at the whole script: KM-47 is not a wrong
 *    sentence but a missing reason ("only water with aligners" said for the
 *    staining alone, the decay and erosion reason never given).
 *
 * Pure and dependency-free, like known-mistakes.ts.
 */
import type { KnownHit, KnownWhere } from "./known-mistakes.js";

const L = "[\\p{L}\\p{N}]";
/** Word-bounded (Unicode letters), case-insensitive. */
const w = (s: string) => `(?<!${L})(?:${s})(?!${L})`;
/** A bounded part for spaced scripts, plus an unbounded part for Arabic (clitics attach: "بالماء", "السكر") and Japanese (no spaces). */
const re = (bounded: string, unbounded?: string) => new RegExp(unbounded ? `${w(bounded)}|${unbounded}` : w(bounded), "iu");

type Rule = {
  id: string;
  code: string;
  languages: readonly string[] | "*";
  where: readonly KnownWhere[];
  /** Every pattern must match the sentence; the first one's match is reported. */
  all: readonly RegExp[];
  none?: readonly RegExp[];
  /** Must match somewhere in the script for the rule to apply. */
  context?: RegExp;
  /** Must NOT match anywhere in the script for the rule to apply (a reason that was never given). */
  absent?: RegExp;
  why: string;
  fix: string;
};

const ALL: readonly KnownWhere[] = ["hook", "screen", "narration", "caption"];

const ALIGNER = re(
  "aligner\\p{L}*|clear braces|şeffaf plak\\p{L}*|plağ\\p{L}*|invisalign|alineador\\p{L}*|gouttière\\p{L}*|aligneur\\p{L}*|schiene\\p{L}*|nakładk\\p{L}*|allineator\\p{L}*|alinhador\\p{L}*",
  "مصفف|التقويم الشفاف|マウスピース|アライナー",
);
/** "With aligners in, only water." */
const WATER_ONLY = re(
  "only (plain |tap )?water|(plain |tap )?water only|nothing but (plain )?water|just (plain )?water|nur (mit )?wasser|ausschließlich wasser|yalnızca su|sadece su|yalnız su|solo agua|sólo agua|únicamente agua|(que|uniquement|seulement) de l['’]eau|tylko wod\\p{L}*|wyłącznie wod\\p{L}*|solo acqua|soltanto acqua|apenas água|só água",
  "الماء فقط|فقط الماء|ماء فقط|水だけ|水のみ|お水だけ",
);
/** The main reason for water-only: sugar or acid held against the teeth (decay, erosion). */
const DECAY_REASON = re(
  "sugar\\p{L}*|sweet\\p{L}*|acid\\p{L}*|decay|cavit\\p{L}*|caries|erosion|zucker\\p{L}*|süß\\p{L}*|säure\\p{L}*|sauer\\p{L}*|karies|şeker\\p{L}*|asit\\p{L}*|çürü\\p{L}*|aşın\\p{L}*|azúcar\\p{L}*|azucarad\\p{L}*|ácid\\p{L}*|sucr\\p{L}*|acide\\p{L}*|carie\\p{L}*|érosion|cukier\\p{L}*|słodk\\p{L}*|kwas\\p{L}*|próchnic\\p{L}*|erozj\\p{L}*|zuccher\\p{L}*|açúcar\\p{L}*|açucar\\p{L}*|cárie\\p{L}*",
  "سكر|حمض|تسوس|تآكل|虫歯|糖|酸",
);
const BLEEDING = re(
  "bleed\\p{L}*|bled|blood\\p{L}*|saign\\p{L}*|sang|blut\\p{L}*|sangr\\p{L}*|kana\\p{L}*|krwaw\\p{L}*|krwi\\p{L}*|sanguin\\p{L}*|sangu\\p{L}*",
  "نزيف|نزف|تنزف|出血",
);

export const WORKER_KNOWN_RULES: readonly Rule[] = [
  {
    id: "KM-46",
    code: "frequent_bleeding_called_normal",
    languages: ["en", "fr", "de", "es", "tr", "pl", "it", "pt"],
    where: ALL,
    context: BLEEDING,
    // "Normal si cela revient souvent." (FR gum bleeding, sent back by the
    // accuracy reviewer, Nov 2026). Bleeding gums that keep bleeding are a sign
    // of gum inflammation, not normal; the reviewer caught it, now a pattern does.
    all: [
      re("normal|normale|normaldir|normal sayılır|normalne|normalny|normali"),
      re(
        "often|frequently|regularly|every time|each time|keeps? (coming back|happening|bleeding)|again and again|souvent|fréquemment|régulièrement|(à )?chaque fois|revient|oft|häufig|regelmäßig|jedes mal|immer wieder|a menudo|con frecuencia|frecuentemente|cada vez|siempre|sık( sık)?|sıkça|sürekli|her seferinde|tekrar\\p{L}*|często|regularnie|za każdym razem|ciągle|spesso|frequentemente|sempre|ogni volta|muitas vezes",
      ),
    ],
    none: [re("not|isn['’]t|never|pas|jamais|ne|n['’]est|nicht|kein\\p{L}*|nie|nunca|no|değil\\p{L}*|olmaz|sayılmaz|non|não")],
    why: "calls bleeding that keeps coming back normal — clinically wrong: gums that bleed often are a sign of inflammation to have checked",
    fix: "say the opposite: bleeding that keeps coming back is not normal and is worth mentioning at the next check-up",
  },
  {
    id: "KM-53",
    code: "strong_colours_other_languages",
    languages: ["ar", "de", "fr", "es", "tr", "pl", "it", "pt"],
    where: ALL,
    // "لذلك ننصح بتأجيل الألوان القوية لفترة قصيرة." (AR whitening sample
    // `ar/qahwa-baad-altabyid`, contact sheet 29.11.2026): KM-13, in Arabic.
    // "Strong colours" do not stain teeth; the drinks do, and the patient
    // can act only on the drinks' names. German also says it as "kräftige
    // Farben" and "stark gefärbte Getränke" (`de/bleaching-zahnschmelz`, spoken:
    // "Kräftige Farben sind kurz danach oft ungünstig.", 29.11.2026).
    all: [
      re(
        "starke\\p{L}* farbe\\p{L}*|kräftige\\p{L}* farbe\\p{L}*|stark färbend\\p{L}*|stark gefärbt\\p{L}*|couleurs? fortes?|fortement colorés?|colores fuertes|colores intensos|güçlü renk\\p{L}*|mocn\\p{L}* kolor\\p{L}*|colori forti|cores fortes",
        "الألوان القوية|الالوان القوية|ألوان قوية|الألوان الداكنة",
      ),
    ],
    none: [
      re(
        "kaffee|tee|rotwein|café|thé|vin rouge|vino|té|kahve|çay|şarap|kaw\\p{L}*|herbat\\p{L}*|win\\p{L}*|caffè|tè|vinho|chá|cola|curry",
        "قهوة|القهوة|شاي|الشاي|نبيذ|كولا",
      ),
    ],
    why: "\"strong colours\" are not what stains teeth; the viewer cannot act on it",
    fix: "name the drinks: coffee, tea, red wine (in the video's language) for a day or two",
  },
  {
    id: "KM-47",
    code: "aligner_water_only_for_staining_only",
    languages: "*",
    where: ALL,
    context: ALIGNER,
    // DE aligner scripts (Nov 2026) and the published `de/aligner-verfaerbung`:
    // "Mit Schiene nur Wasser" with staining as the only reason given. The
    // main reason (accuracy.ts AFTERCARE_GUIDE, AAO) is sugar or acid held
    // against the teeth under the tray: decay and erosion.
    all: [WATER_ONLY],
    absent: DECAY_REASON,
    why: "asks for water only with aligners in but gives staining as the only reason — misses the main one: sugar or acid held under the tray against the teeth (decay, erosion)",
    fix: "add the reason in one short line: sugary or acidic drinks stay under the tray against the teeth and raise the risk of decay (put it on screen too)",
  },
  {
    id: "KM-78",
    code: "en_orphan_clause",
    languages: ["en"],
    where: ["narration"],
    // "If something broke, a filling feels loose, or your bite's off, call
    // your dentist soon. Even if it doesn't hurt. Call sooner if there's pain
    // or swelling." (US week review 2026-12-01, cracked-tooth video). Heard
    // once, the dangling clause joins the next sentence: the transcription
    // came back "Even if it doesn't hurt, call sooner if there's pain or
    // swelling", which contradicts itself. A sentence that is only an
    // "even if / unless / although" clause has no main clause of its own.
    all: [/^(?:even if|even though|unless|although)\s[^,;:]{0,60}[.!…]?$/iu],
    why: "a sentence that is only an \"even if / unless / although\" clause: heard once, it attaches to the next sentence and changes its meaning",
    fix: "join it to the sentence it belongs to (\"…call your dentist soon, even if it doesn't hurt.\")",
  },
  {
    id: "KM-79",
    code: "en_calmly_in_instruction",
    languages: ["en"],
    where: ["narration", "caption", "screen"],
    // "If any sensitivity gets worse, have your own dentist take a look soon,
    // calmly, without waiting for a routine visit." (US caption, week review
    // 2026-12-01): the prompt's "say it calmly" copied into the text. Nobody
    // tells a patient to have a tooth looked at "calmly"; it reads translated.
    all: [re("calmly")],
    why: "\"calmly\" is an instruction to the writer about tone, copied into the text; it reads translated",
    fix: "drop \"calmly\"; a plain sentence already sounds calm (\"have it checked soon, without waiting for your next checkup\")",
  },
  {
    id: "KM-83",
    code: "en_dentists_own",
    languages: ["en"],
    where: ALL,
    // "Follow your dentist's own aftercare instructions first." (US whitening
    // card, week review 2026-12-01, with "dentist's own" as the highlighted
    // phrase): the Türkiye-only "their own dentist" bent into English. On a
    // practice's own post it reads as if the instructions came from someone else.
    all: [re("dentist['’]s own")],
    why: "\"your dentist's own …\" on the practice's own video reads as if someone else gave the instructions",
    fix: "say \"the aftercare instructions you were given\" (or \"your dentist's instructions\")",
  },
  {
    id: "KM-88",
    code: "en_mainstream_guidance",
    languages: ["en"],
    where: ALL,
    // "Mainstream guidance is a first visit when it appears, and no later than
    // the first birthday." (US baby-tooth narration, Practice week 2026-12-02):
    // the writer's brief ("accurate, mainstream dental guidance only") read
    // aloud. A dentist says what to do, not which body of guidance says it.
    all: [re("mainstream (?:dental |clinical |current |patient )?(?:guidance|advice|guidelines|consensus)")],
    why: "\"mainstream guidance\" is the writer's brief, copied into what the patient hears; it reads like a disclaimer",
    fix: "say the advice itself (\"Plan the first visit when the first tooth appears, and no later than the first birthday.\"), or \"dentists usually recommend…\"",
  },
  {
    id: "KM-89",
    code: "calm_in_caption",
    languages: ["en", "es"],
    where: ["caption", "narration"],
    // "If your pain gets worse, have it checked soon rather than waiting for your
    // routine checkup. Staying calm and acting early is the best approach."
    // (US root-canal caption, Practice week 2026-12-02): KM-79's "calmly" came
    // back as "staying calm" — the copywriter's "in a calm tone" again, plus a
    // "best" that says nothing.
    // Its Spanish version: "Mantener la calma y actuar a tiempo es lo más recomendable."
    all: [re("stay(?:ing)? calm|keep(?:ing)? calm|mantener la calma|mantenga la calma")],
    why: "\"staying calm\" is the writer's tone instruction turned into advice; next to a warning sign it reads as a platitude",
    fix: "drop the sentence; the line before it (\"have it checked soon\") is the advice",
  },
  {
    id: "KM-90",
    code: "trailing_hedge_on_card",
    languages: ["en", "es"],
    where: ["screen", "hook"],
    // List item "Teeth with big fillings, often" (US crown-after-root-canal
    // video, Practice week 2026-12-02): the reviewers' "keep the qualifier on
    // screen" (KM-07) glued onto the end of a card. Nobody writes a card like
    // that; the hedge belongs before the claim.
    // The Spanish version carried it over word for word: "Dientes con empastes grandes, a menudo".
    all: [/,\s*(?:often|usually|sometimes|typically|generally|mostly|a menudo|por lo general|normalmente|generalmente|a veces|casi siempre)\s*[.!]?$/iu],
    why: "a hedge tacked onto the end of a card (\", often\", \", a menudo\") reads as an afterthought, not as the language",
    fix: "put the qualifier where English puts it (\"Often: teeth with big fillings\", or a heading \"Crowns are often advised for\" and the item \"Teeth with big fillings\")",
  },
];

/**
 * Brand names a clinic may only use for what it offers (KM-77, US week review
 * 2026-12-01). A US family practice whose services say "Clear aligners" got a
 * video titled "Invisalign vs. clear aligners" with "Everyone calls them
 * Invisalign. Are they, though?" as its hook and #invisalign as a tag.
 * Invisalign, Sensodyne, Waterpik and the rest are registered trademarks: a
 * practice that does not offer or name the product implies it does, and brand
 * owners restrict how their marks appear in practice advertising (Align's
 * Invisalign provider rules). A clinic that lists the brand in its services
 * may use it. "Crest" and "Zoom" are left out: both are ordinary words too
 * (the bone crest, to zoom in).
 */
const BRANDS = re(
  "invisalign|clearcorrect|smiledirect\\p{L}*|sensodyne|colgate|oral-?b|sonicare|waterpik|opalescence|lumineers|philips",
);

/** Every brand name in the text that none of the clinic's services names. */
export function brandsNotOffered(text: string, services: readonly string[] = []): string[] {
  const all = new RegExp(BRANDS.source, "giu");
  const offered = services.join(" ").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const found = new Set<string>();
  // Each name is looked up in the services once: a text naming a brand hundreds of times against a long
  // services list was matches × list length (quadratic when both grow).
  const isOffered = new Map<string, boolean>();
  for (const m of text.matchAll(all)) {
    const key = m[0].toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
    let ok = isOffered.get(key);
    if (ok === undefined) isOffered.set(key, (ok = offered.includes(key)));
    if (!ok) found.add(m[0]);
  }
  return [...found];
}

const lang2 = (l: string | undefined) => (l ?? "").toLowerCase().slice(0, 2);

function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.!?。？！؟…])\s*|\n+/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
}

/** Same contract as known-mistakes.ts scanKnownMistakes, for the worker-only rules. */
export function scanWorkerKnownMistakes(
  parts: { hook?: string; screen?: readonly string[]; narration?: string; caption?: string },
  language: string | undefined,
  /** The whole script, when only a part is scanned (the caption is checked against the approved script's reasons). */
  script?: string,
): KnownHit[] {
  const l = lang2(language);
  const whole = [parts.hook ?? "", ...(parts.screen ?? []), parts.narration ?? "", parts.caption ?? "", script ?? ""].join("\n");
  const units: [KnownWhere, string][] = [
    ...(parts.hook?.trim() ? ([["hook", parts.hook.trim()]] as [KnownWhere, string][]) : []),
    ...(parts.screen ?? []).filter((s) => s.trim()).map((s) => ["screen", s.trim()] as [KnownWhere, string]),
    ...sentencesOf(parts.narration ?? "").map((s) => ["narration", s] as [KnownWhere, string]),
    ...sentencesOf(parts.caption ?? "").map((s) => ["caption", s] as [KnownWhere, string]),
  ];
  const out: KnownHit[] = [];
  for (const rule of WORKER_KNOWN_RULES) {
    if (rule.languages !== "*" && !rule.languages.includes(l)) continue;
    if (rule.context && !rule.context.test(whole)) continue;
    if (rule.absent && rule.absent.test(whole)) continue;
    // A missing reason is judged on a script: a caption alone, without the
    // script it goes with, may leave the reason to the video.
    if (rule.absent && script === undefined && !parts.hook && !parts.screen?.length && !parts.narration) continue;
    for (const [where, line] of units) {
      if (!rule.where.includes(where)) continue;
      const m = line.match(rule.all[0]);
      if (!m || !rule.all.slice(1).every((r) => r.test(line))) continue;
      if (rule.none?.some((r) => r.test(line))) continue;
      out.push({ id: rule.id, code: rule.code, where, line, match: m[0], why: rule.why, fix: rule.fix });
      // A missing reason is one problem, however many lines ask for water.
      if (rule.absent) break;
    }
  }
  return out;
}
