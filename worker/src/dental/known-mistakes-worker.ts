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
  /** Markets where the rule is skipped: Türkiye may only inform, so it refers the viewer to a dentist, said as "hekiminize" (never "kendi hekiminize": owner decision 2026-12-07, KM-191, repaired in tr-spoken.ts). */
  notCountries?: readonly string[];
  /**
   * Only a statement of the claim counts (KM-101, review round 1): not a
   * question ("Does a root canal leave the tooth hollow?"), not a myth or belief
   * being set up ("Myth: …", "Many people think …"), and not a match negated in
   * its own clause ("doesn't leave it hollow", "ne reste pas creuse", Turkish
   * "içi boş kalmaz"). The writer brief tells writers to say exactly those.
   */
  claim?: boolean;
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
/**
 * The main reason for water-only: sugar or acid held against the teeth (decay, erosion).
 * German inflects and compounds (KM-145, paid eval E1): "Zuckriges und
 * Säuerliches erhöht das Kariesrisiko" names all three and matched none of
 * "zucker…", "säure…", "sauer…" or the bare word "karies", so the script was
 * rejected with the reason on screen. Hence "zuckr…", "gezuckert…", "säuer…",
 * "saure/saurem/sauren/saurer/saures" (saure Getränke) and "karies" inside a
 * compound. Turkish "asidik". The rule runs on every language, so a stem
 * must not be another language's everyday word (review of PR #339): "saur…"
 * also read French "vous saurez", and "asid…" Spanish "asidua", as the
 * reason, and let a staining-only script through.
 */
const DECAY_REASON = re(
  "sugar\\p{L}*|sweet\\p{L}*|acid\\p{L}*|decay|cavit\\p{L}*|caries|erosion\\p{L}*|(?:ge)?zucker\\p{L}*|zuckr\\p{L}*|süß\\p{L}*|säure\\p{L}*|säuer\\p{L}*|sauer\\p{L}*|saure[mnrs]?|\\p{L}*karies\\p{L}*|şeker\\p{L}*|asit\\p{L}*|asidi\\p{L}*|çürü\\p{L}*|aşın\\p{L}*|azúcar\\p{L}*|azucarad\\p{L}*|ácid\\p{L}*|sucr\\p{L}*|acide\\p{L}*|carie\\p{L}*|érosion|cukier\\p{L}*|słodk\\p{L}*|kwas\\p{L}*|próchnic\\p{L}*|erozj\\p{L}*|zuccher\\p{L}*|açúcar\\p{L}*|açucar\\p{L}*|cárie\\p{L}*",
  "سكر|حمض|تسوس|تآكل|虫歯|糖|酸",
);
/** A root canal named, in the pipeline's languages. */
const ROOT_CANAL = re(
  "root[- ]canals?|endodontic\\p{L}*|kanal tedavi\\p{L}*|wurzelbehandl\\p{L}*|wurzelkanal\\p{L}*|endodonci\\p{L}*|tratamiento de conducto\\p{L}*|traitement de canal|traitement des canaux|dévitalis\\p{L}*|leczeni\\p{L}* kanałow\\p{L}*|devitalizzazion\\p{L}*|tratamento de canal",
  "علاج العصب|علاج الجذور|根管",
);
const BLEEDING = re(
  "bleed\\p{L}*|bled|blood\\p{L}*|saign\\p{L}*|sang|blut\\p{L}*|sangr\\p{L}*|kana\\p{L}*|krwaw\\p{L}*|krwi\\p{L}*|sanguin\\p{L}*|sangu\\p{L}*",
  "نزيف|نزف|تنزف|出血",
);

/**
 * Urgency words in a Turkish referral (KM-160). Not "beklemeden": the briefs
 * themselves ask for "without waiting for the routine check-up" (week.ts,
 * narrate.ts, copywriter.ts), and "…artarsa (rutin kontrolü) beklemeden
 * hekiminize gösterin" is how that is said.
 */
const TR_URGENT = "hemen|derhal|acilen|en kısa (?:sürede|zamanda)|bir an önce|(?:vakit|zaman) kaybetmeden|gecikmeden|geciktirmeden|hiç beklemeden";
const TR_SEE = "göster|görün|başvur|git|gid|danış|ulaş";

/** The first urgency word of a Turkish text, by the referral rule's own list (KM-160), for the reviser's note (week.ts calmFixNote). */
export function trUrgencyWord(text: string): string | undefined {
  return text.match(re(TR_URGENT))?.[0];
}

/**
 * A real emergency named anywhere in a Turkish script: there "hemen" is the
 * advice, and the urgency rule (KM-160) is off. Review of PR #341: the first
 * list missed a swelling that spreads anywhere but "yüze" ("boyna doğru
 * yayılıyorsa", "göz çevresine yayılırsa"), a mouth that will not open and a
 * tooth that fell out ("düşen dişi sütün içine koyun"), so the rule asked the
 * writer to take "hemen" out of exactly the sentences that need it. It also
 * read "nefes" (bad breath: "nefes kokusu") and "yutma" ("macunu yutmasın") as
 * emergencies; those now need the difficulty with them.
 */
const TR_EMERGENCY = re(
  "yerinden çık\\p{L}*|kopt\\p{L}*|kopar\\p{L}*|kırıldı\\p{L}*|kırılırsa|kırılan|" +
    "düşen diş\\p{L}*|diş\\p{L}*\\s+(?:yerinden\\s+)?(?:çıkarsa|çıktıysa|düşerse|düştüyse)|" +
    "nefes\\s+al(?:am|mak)\\p{L}*|nefes\\p{L}*\\s+(?:darl|zorlaş|daral)\\p{L}*|yutkun\\p{L}*|yutam\\p{L}*|yutma\\p{L}*\\s+(?:güçlü|zor)\\p{L}*|" +
    "ateş\\p{L}*|yayıl\\p{L}*|ağ[zı]\\p{L}*\\s+(?:\\p{L}+\\s+)?aç(?:am|ılm)\\p{L}*|" +
    "durmuyor\\p{L}*|durmaz\\p{L}*|durdurulam\\p{L}*|acil durum\\p{L}*|travma\\p{L}*|darbe\\p{L}*",
);

/**
 * Urgency words in an English referral (KM-163). Not "soon": "have it
 * checked soon" is the wording every English brief asks for (week.ts
 * scriptBriefParts and calmFixNote, narrate.ts), the counterpart of the
 * Turkish "rutin kontrolü beklemeden", and the clinical guide's own word
 * ("should be seen by a dentist soon", accuracy.ts).
 */
const EN_URGENT = "right away|straight away|right now|immediately|at once|urgently|as soon as possible|as soon as you can|asap|without delay|today(?!['’])|now(?! and)";
const EN_REFERRED = "dentist\\p{L}*|doctor\\p{L}*|us|practice|clinic|office|surgery|hygienist";
const EN_EMERGENCY = re(
  "knocked[- ]out|avuls\\p{L}*|broken|broke|fractur\\p{L}*|breath(?:e|ing)|swallow\\p{L}*|fever\\p{L}*|(?:won't|will not|doesn't|does not|not) stop\\p{L}*|spread\\p{L}*|" +
    "(?:face|facial|eye|neck|jaw)\\p{L}*\\s+(?:\\p{L}+\\s+){0,2}swell\\p{L}*|swell\\p{L}*\\s+(?:\\p{L}+\\s+){0,3}(?:face|eye|neck|jaw)|open (?:your|the) mouth|emergenc\\p{L}*|trauma\\p{L}*|injur\\p{L}*|accident\\p{L}*|abscess\\p{L}*",
);

/** The first urgency word of an English text, by the referral rule's own list (KM-163), for the reviser's note (week.ts calmFixNote). */
export function enUrgencyWord(text: string): string | undefined {
  return text.match(re(`${EN_URGENT}|don't wait|do not wait`))?.[0];
}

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
    id: "KM-151",
    code: "tr_sakin_bir_sekilde",
    languages: ["tr"],
    where: ["narration", "caption", "screen"],
    // "…rutin kontrolü beklemeden kendi hekiminize sakin bir şekilde gösterin."
    // and "Sakin bir şekilde, en kısa sürede bunu yapmanız yerinde olur."
    // (two TR captions, paid eval E1, 2026-12-06): KM-79's "calmly" in
    // Turkish, the brief's "say calmly" translated into the text. Nobody tells
    // a patient to show a tooth to the dentist "in a calm manner". Calm that
    // is the advice itself stays: telling a child about the visit, breathing,
    // sitting.
    all: [re("sakin bir (?:şekilde|biçimde)|sakince")],
    none: [re("anlat\\p{L}*|konuş\\p{L}*|açıkla\\p{L}*|söyle\\p{L}*|nefes\\p{L}*|otur\\p{L}*|çocu\\p{L}*")],
    why: "\"sakin bir şekilde\" is the writer's tone instruction translated into the text (\"calmly\"); in an instruction to see the dentist it reads translated",
    fix: "drop \"sakin bir şekilde\"; the plain sentence is already calm (\"…rutin kontrolü beklemeden hekiminize gösterin.\")",
  },
  {
    id: "KM-154",
    code: "tr_soguk_kalkmak",
    languages: ["tr"],
    where: ALL,
    // "Sızı soğuk kalktıktan sonra da sürüyorsa…" (tr-cold-sensitivity, paid
    // eval E1 on PR #339, 2026-12-06): "after the cold is removed", word for
    // word. In Turkish a cold does not "kalkmak". "Ortadan kalkınca" is
    // Turkish and stays.
    all: [re("(?:soğuk|soğuğun|sıcak|sıcağın)\\s+kalk(?:tık|tığ|ınca|ar|sa|ması|mış)\\p{L}*")],
    why: "\"soğuk kalktıktan sonra\" is English word for word (\"after the cold is removed\"); nobody says a cold \"kalkar\" in Turkish",
    fix: "say what the patient notices: \"soğuk bir şey yiyip içtikten sonra da sürüyorsa\", \"soğuk geçtikten sonra da sızlıyorsa\"",
  },
  {
    id: "KM-155",
    code: "tr_hizli_yukleme",
    languages: ["tr"],
    where: ALL,
    // Card and narration "Hekim hızlı yükleme planlamadıysa diş beklemelidir."
    // (tr-implant-wait, the same run): the reviewer's guide says "unless the
    // dentist has planned immediate loading", and the writer translated the
    // term. A patient has never heard "yükleme"; and a tooth does not "wait".
    all: [re("(?:hızlı|erken|hemen|anında|[iİ]mmediat)\\s+yükleme\\p{L}*|diş\\p{L}*\\s+bekleme(?:li|k zorunda|si gerek)\\p{L}*")],
    why: "\"hızlı yükleme\" is the clinician's term (immediate loading) and \"diş beklemelidir\" makes the tooth the one who waits: both read translated to a patient",
    // The fix offered here until 2026-12-07 was "Hekiminiz dişi aynı gün takmayı planlamadıysa, diş kaynaşma
    // bitince takılır."; the writer copied it ("Dişi aynı gün takmayı planlamadıysak, kaynaşma bitince
    // takarız."): a condition on the dentist's own plan (KM-174). "Çoğu zaman" carries the exception.
    fix: "say it in the patient's words, without a condition on the plan: \"Dişi çoğu zaman kaynaşma bitince takarız.\"",
  },
  {
    id: "KM-156",
    code: "tr_yuke_sokmak",
    languages: ["tr"],
    where: ALL,
    // Closing card and narration "İyileşirken implantı çiğneme yüküne erken
    // sokmayın." (tr-implant-wait, the same run): "put it under chewing load".
    all: [re("yük(?:e|üne)\\s+(?:\\p{L}+\\s+)?sok\\p{L}*")],
    why: "\"çiğneme yüküne sokmak\" is \"put under chewing load\" word for word; no dentist says it to a patient",
    fix: "say what to do: \"O tarafla sert bir şey çiğnemeyin.\", \"İyileşene kadar o tarafı yormayın.\"",
  },
  {
    id: "KM-157",
    code: "tr_dis_usumek",
    languages: ["tr"],
    where: ALL,
    // "Temizlikten sonra diş eti hassas olabilir, dişler de kısa süre üşür"
    // (tr-scaling, paid eval E1, 2026-12-06). A person "üşür"; a tooth "sızlar".
    all: [re("diş\\p{L}*\\s+(?:\\p{L}+\\s+){0,3}üşü\\p{L}*")],
    // The person who is cold, or who caught a chill, in a sentence that starts with the tooth
    // (review of PR #341): "Diş ağrısı kışın üşüdüğünüzde artabilir.", "Diş eti üşüttüğünüzde de şişebilir."
    none: [re("üşü(?:düğünüz\\p{L}*|dünüz|düyseniz|rseniz|yorsanız|t\\p{L}*)")],
    why: "teeth do not \"üşümek\" in Turkish (a person does); a sensitive tooth \"sızlar\"",
    fix: "\"dişler kısa bir süre sızlayabilir\", \"soğukta sızlar\"",
  },
  {
    id: "KM-158",
    code: "tr_cok_tanidik",
    languages: ["tr"],
    where: ["screen", "narration", "caption"],
    // "Çocuk yatmadan önce süt istiyor ve fırça çoktan bitmiş. Süt isteği çok
    // tanıdık." (tr-children-night, paid eval E1): the second sentence says
    // only that the first is familiar. A whole short sentence, not "tanıdık
    // geldi mi?" or a longer sentence that goes on to say something.
    all: [/^(?:\p{L}+\s+){0,4}(?:çok|pek|gayet|oldukça|hayli|epey)\s+tanıdık(?:tır)?(?:\s+(?:bir\s+)?(?:durum|his|sahne|an|istek|şey)\p{L}*)?\s*[.!…]*$/iu],
    why: "a sentence that only says the moment is familiar gives the viewer nothing; it is filler after an opening that already showed the moment",
    fix: "cut the sentence and go straight to the reason",
  },
  {
    id: "KM-160",
    code: "tr_hekime_acele",
    languages: ["tr"],
    where: ["screen", "narration", "caption"],
    // Card and narration "Şişlik ya da ağrı günlerce artıyorsa hekiminize hemen
    // gösterin." (tr-implant-wait, paid eval E1) and "En kısa sürede diş
    // hekiminize görünün." (tr-cold-sensitivity, PR #339 run: the accuracy
    // reviewer's own wording, copied). The Turkish briefs ask for a warning
    // sign said with its trigger and no urgency words, and the closing line
    // has always refused them (closing-line.ts PRESSURE); the body had no
    // check. "(Rutin kontrolü) beklemeden" is the briefs' own wording and stays.
    // A real emergency (a knocked-out or broken tooth, trouble breathing or
    // swallowing, fever, bleeding that will not stop) anywhere in the script
    // switches the rule off: there, "hemen" is the advice.
    // The urgency word has to belong to the referral: right before the dentist
    // ("en kısa sürede diş hekiminize görünün") or between the dentist and the
    // verb ("hekiminize hemen gösterin"). "Hemen geçmezse hekiminize gösterin"
    // is a trigger, not urgency.
    all: [
      re(
        `(?:${TR_URGENT})\\s+(?:(?:diş|kendi|bir)\\s+)*(?:hekim|doktor)\\p{L}*\\s+(?:\\p{L}+\\s+){0,2}?(?:${TR_SEE})\\p{L}*|(?:hekim|doktor)\\p{L}*\\s+(?:\\p{L}+\\s+){0,2}?(?:${TR_URGENT})\\s+(?:${TR_SEE})\\p{L}*`,
      ),
    ],
    // "Hekiminiz hemen görünen bir sorun bulmazsa…": "görünen" is what shows, not "görünün".
    none: [re("görün(?:en|ür|üyor|mez|müyor)\\p{L}*")],
    absent: TR_EMERGENCY,
    why: "an urgency word in the referral (\"hemen\", \"en kısa sürede\", \"bir an önce\") reads as pressure; the Turkish briefs ask for a warning sign said with its trigger and no urgency, and the closing-line check refuses \"hemen\" and \"beklemeyin\" the same way",
    fix: "keep the advice and its trigger, drop the urgency word: \"…ise hekiminize gösterin.\" or \"…ise rutin kontrolü beklemeden hekiminize gösterin.\"",
  },
  {
    id: "KM-163",
    code: "en_dentist_urgency",
    languages: ["en"],
    where: ["screen", "narration", "caption"],
    // The English counterpart of KM-160 (review of PR #341): the closing line
    // has always refused "now", "today", "don't wait" and "right away"
    // (closing-line.ts PRESSURE), and every English brief asks for a warning
    // sign said calmly ("have it checked soon"); the body had no check, so
    // "see your dentist right away" passed one scene before a closing line
    // that may not say it. Only an urgency word that belongs to the referral
    // counts: after the dentist or the practice ("call us today"), after the
    // check ("have it looked at immediately"), or "don't wait" before either.
    // "Soon" is the briefs' own word and stays; "if it doesn't ease right
    // away, have it checked" is a trigger; a real emergency anywhere in the
    // script switches the rule off.
    all: [
      re(
        `(?:see|call|contact|visit|ring|phone|ask|tell)\\s+(?:\\p{L}+\\s+){0,3}?(?:${EN_REFERRED})\\s+(?:${EN_URGENT})` +
          `|(?:checked|looked at|seen|examined)\\s+(?:by\\s+(?:\\p{L}+\\s+){1,3}?)?(?:${EN_URGENT})` +
          `|book\\s+(?:\\p{L}+\\s+){0,3}?(?:visit|appointment|check-?up|exam)\\s+(?:${EN_URGENT})` +
          `|(?:immediately|urgently)\\s+(?:see|call|contact|visit|book)` +
          `|(?:don't|do not) wait\\P{L}+(?:\\p{L}+\\P{L}+){0,4}?(?:see|call|contact|book|checked|looked at|seen)`,
      ),
    ],
    // "Don't wait for your next check-up to have it looked at" is the briefs' own advice ("without waiting for the routine check-up").
    none: [re("(?:don't|do not) wait (?:for|until|till)")],
    absent: EN_EMERGENCY,
    why: "an urgency word in the referral (\"right away\", \"immediately\", \"as soon as possible\", \"today\", \"don't wait\") reads as pressure; the briefs ask for a warning sign said calmly, and the closing-line check refuses the same words",
    fix: "keep the advice and its trigger, drop the urgency word: \"…have it checked soon.\" or \"…have it looked at without waiting for your next check-up.\"",
  },
  {
    id: "KM-164",
    code: "tr_nazik_cignemek",
    languages: ["tr"],
    where: ALL,
    // "O tarafta nazik çiğneyin." (PR #341, the author's read of the paid
    // check, 2026-12-07): "chew gently on that side", word for word. One is
    // "nazik" to a person; one does not chew "nazik". "Nazikçe fırçalayın"
    // is not touched.
    all: [re("nazik(?:çe)?\\s+(?:bir (?:şekilde|biçimde)\\s+)?çiğne\\p{L}*")],
    why: "\"nazik çiğneyin\" is \"chew gently\" word for word; in Turkish one is \"nazik\" to a person, not to food",
    fix: "say what to do: \"O tarafla sert bir şey çiğnemeyin.\", \"Birkaç gün yumuşak şeyler yiyin.\"",
  },
  {
    id: "KM-165",
    code: "tr_soguk_taraf",
    languages: ["tr"],
    where: ALL,
    // "Soğuk tarafı fırçalamayı bırakmayın." (the same read): "the cold side"
    // for the side that is sensitive to cold. A side of the mouth is not cold.
    all: [re("soğuk taraf\\p{L}*")],
    why: "\"soğuk taraf\" is \"the cold side\" word for word; the side is not cold, it is the one that twinges",
    fix: "name the side by what the patient feels: \"Sızlayan tarafı fırçalamayı bırakmayın.\"",
  },
  {
    id: "KM-166",
    code: "tr_ustte_kalmak",
    languages: ["tr"],
    where: ALL,
    // "Macun üstte kalır." (the same read): "stays on top", with nothing it is on top of.
    all: [re("(?:macun|florür|jel|köpük)\\p{L}*\\s+üstte\\s+kal\\p{L}*")],
    why: "\"üstte kalır\" is \"stays on top\" with the tooth left out; in Turkish it has to say on top of what",
    fix: "\"macun dişin üstünde kalır\", \"florür dişte biraz daha kalır\"",
  },
  {
    id: "KM-101",
    code: "root_canal_tooth_hollow",
    where: ALL,
    context: ROOT_CANAL,
    // Compare card "After: A hollow tooth that's drier and weaker", narration
    // "Inside, it's hollow now, and usually drier and weaker than before." and
    // caption "The tooth is hollow inside now and usually drier and weaker than
    // before." (US crown-after-root-canal video, paid quality week 2026-12-03).
    // After a root canal the canals are cleaned, filled and sealed: the tooth is
    // not hollow. "Dries out" as the reason it weakens is outdated (no meaningful
    // moisture or dentine change from the treatment itself); the risk is the tooth
    // structure already lost to the cavity, filling or crack.
    // Review round 1: a word list sent back the corrective sentences the brief
    // asks for ("doesn't leave your tooth hollow", "dişin içi boş kalmaz"), myth
    // hooks, and anatomy words (Hohlraum, "hollow space", el hueco, le creux,
    // içi boşaltılan, تجفيف). Now: claim-shaped words only, and `claim` skips
    // questions, myths and negated clauses. Japanese, Italian and Portuguese
    // are left to the accuracy reviewer.
    languages: ["en", "de", "es", "fr", "tr", "pl", "ar"],
    claim: true,
    all: [
      re(
        [
          "hollow(?:ed)?(?!\\s+(?:space|spaces|chamber|area|part|cent(?:er|re)|core|middle|canals?|tube|interior|inside\\s+of)(?!\\p{L}))",
          // "dried out" only with the tooth as its subject: "the canals are cleaned, dried out and sealed" is a step of the treatment (review round 2).
          "empty inside|empty on the inside|drier(?!\\s+mouth)|dries out|(?:tooth|teeth|it)(?:\\s+(?:is|are|was|were|gets?|becomes?|has|have|been|got))+\\s+(?:\\p{L}+\\s+)?dried out|dry and brittle|brittle and dry|dries up",
          "hohl|hohle[nmrs]?|ausgehöhlt|ausgetrocknet\\p{L}*|trocknet aus",
          "(?:queda|quedan|quede|quedará|está|es|se vuelve|se queda)\\s+(?:\\p{L}+\\s+)?huec[oa]s?|dientes? huec[oa]s?|vací[oa] por dentro|(?<!boca )más sec[oa]s?|(?:el|tu|su) diente se seca|se seca(?:rá)? (?:el|tu|su) diente",
          "(?:est|devient|reste|restera|sera|deviendra|devenue?)\\s+(?:\\p{L}+\\s+)?creu(?:x|se)s?|dents? creu(?:x|se)s?|vide à l['’]intérieur|(?<!bouche )plus s(?:ec|èche)s?|se dessèche",
          "içi boş(?!alt)\\p{L}*|diş\\p{L}* (?:\\p{L}+ )?kuru(?:r|muş|yor)|kurumuş diş\\p{L}*",
          "pust\\p{L}* w środku|wysycha\\p{L}*",
        ].join("|"),
        "مجوف",
      ),
    ],
    why: "says a root-canal-treated tooth is hollow, empty or dried out — wrong: the canals are filled and sealed, and the treatment itself does not dry the tooth out; it is weaker because tooth structure was already lost (a big cavity, filling or crack)",
    fix: "say why it is weaker the way the guidance does: a tooth that needs a root canal often has a big cavity or filling already, so less tooth is left and it can crack more easily; the canals are filled and sealed",
  },
  {
    id: "KM-102",
    code: "your_own_dentist_outside_tr",
    languages: ["en", "de", "es", "fr", "pl", "it", "pt"],
    notCountries: ["TR"],
    where: ALL,
    // Card "Pain or swelling that keeps getting worse? Call your own dentist
    // soon." and the same words spoken (US implant-recovery video, paid quality
    // week 2026-12-03): KM-79's "your own dentist", written for Türkiye's
    // information-only rule, came back through the writer and narration briefs.
    // On a US practice's own post-surgery video it sends the patient to someone
    // else. Türkiye still refers the viewer to a dentist, as "hekiminize" (KM-191: never "kendi hekiminize").
    all: [
      re(
        "(?:your|their|his|her) own dentists?|(?:ihr|dein)\\p{L}* eigen\\p{L}* zahn(?:arzt|ärzt)\\p{L}*|(?:su|tu) propi[oa] dentista|(?:votre|ton|leur) propre dentiste|własn\\p{L}* (?:dentyst|stomatolog)\\p{L}*|(?:seu|teu) próprio dentista",
      ),
    ],
    why: "\"your own dentist\" (Türkiye's information-only wording) on a practice's own post tells its patients to see someone else",
    fix: "say \"have it checked soon, without waiting for your routine check-up\" (or \"call us\" after a treatment this practice did)",
  },
  {
    id: "KM-103",
    code: "inflamed_gums_nothing_wrong",
    languages: ["en", "de", "es", "fr"],
    where: ALL,
    // Caption opener, also the whole TikTok/Shorts text: "A sting at the gumline
    // during a cleaning often means your gums are inflamed, not that something
    // is wrong with you." (US cleaning video, paid quality week 2026-12-03).
    // Inflamed gums that sting and bleed are gingivitis, early gum disease
    // (reversible); the sentence names the condition and then says nothing is
    // wrong. KM-46's family: gum inflammation played down.
    // Review round 1: "nothing to worry about", "nothing serious", "rien de
    // grave" and bare Spanish "no es nada" sent back normal aftercare ("a little
    // bleeding on the first day is nothing to worry about"), the corrective
    // sentence itself ("doesn't mean nothing is wrong") and "no es nada raro"
    // (= it is not unusual). Now: the reported shape only ("not that something
    // is wrong", "nothing is wrong with you"), next to the gums themselves, not
    // blood or swelling after a procedure.
    all: [
      re(
        [
          "not that (?:something|anything)(?: is|['’]s)? wrong",
          "nothing(?: is|['’]s)? wrong(?:\\s+with\\s+(?:you|your gums|them))?(?!\\s+with)",
          "doesn['’]t mean (?:something|anything)(?: is|['’]s)? wrong",
          "nicht,? dass (?:etwas|was) (?:mit (?:dir|ihnen) )?nicht stimmt",
          "no (?:es|significa) que (?:algo|haya algo) (?:esté|ande|vaya) mal",
          "(?:pas|non) (?:parce )?que quelque chose (?:ne )?(?:va|aille) mal",
        ].join("|"),
      ),
      re(
        "gums?|gumline|gingiv\\p{L}*|inflam\\p{L}*|zahnfleisch\\p{L}*|entzünd\\p{L}*|encías?|inflamad\\p{L}*|gencives?|enflamm\\p{L}*",
      ),
    ],
    // The corrective sentence: "doesn't mean nothing is wrong", "don't assume nothing's wrong".
    none: [/(?:n['’]t|not|never)\s+(?:\p{L}+\s+)?(?:mean|means|assume|think|say|believe)\s+(?:that\s+)?nothing/iu],
    claim: true,
    why: "calls inflamed or bleeding gums \"nothing wrong\" — they are gingivitis, early (reversible) gum disease, and the sentence contradicts itself",
    fix: "say it is common and usually improves with daily brushing and flossing (and nothing to be embarrassed about), never that nothing is wrong",
  },
  {
    id: "KM-104",
    code: "en_means_bare_imperative",
    languages: ["en"],
    where: ALL,
    // "A sharp edge, pain when you bite, or a loose filling means have your
    // dentist look soon." (US fillings video, paid quality week 2026-12-03,
    // spoken with no pause after "means"): an order after "means" sounds like
    // words were dropped. "By all means call us" is English and passes.
    all: [/(?<!\bby (?:all|no) )\bmeans\s+(?:have|call|see|get|ask|tell|book|go|let|make|give|try)\b/iu],
    why: "\"… means have your dentist look\": an instruction straight after \"means\" is not English — it sounds like words were dropped",
    fix: "\"If you notice X, Y or Z, have your dentist take a look soon.\" (or \"… means it's time to have it checked\")",
  },
  {
    id: "KM-105",
    code: "en_go_gently_on",
    languages: ["en"],
    where: ALL,
    // "Enjoy the season, and go gently on the tough stuff." (narration) and
    // "…so go gently on the tough stuff this season." (caption, Instagram and
    // TikTok text), same video. The English idiom is "go easy on".
    all: [re("go(?:ing|es)? gently on")],
    why: "\"go gently on\" is not the English idiom",
    fix: "say \"go easy on\" (\"go easy on the hard stuff\")",
  },
  {
    id: "KM-108",
    code: "hedge_label_after_label",
    languages: ["en", "es"],
    where: ["screen"],
    // Compare card "Days after" / "Usually: tender, swollen, a bit bruised."
    // (US implant-recovery video, paid quality week 2026-12-03): a hedge written
    // as a second label under the side's own label. Say it as a sentence.
    all: [/^[^:]{1,30}:\s*(?:usually|often|typically|generally|mostly|sometimes|por lo general|a menudo|normalmente|generalmente)\s*:/iu],
    why: "a hedge written as a second label (\"Days after: Usually: …\") stacks two labels on one card",
    fix: "put the qualifier in the sentence (\"Usually tender, swollen and a bit bruised\")",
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
  {
    id: "KM-125",
    code: "tr_empty_deferral",
    languages: ["tr"],
    where: ["screen", "narration", "caption"],
    // All three Turkish samples on dentvideo.com/tr closed on the same empty
    // sentence (owner, 2026-12-03: "bilgiler çok mantıksız ve gereksiz"):
    // "Sizde hangi aşamanın geçerli olduğunu kontrolünüzde hekiminiz söyler.",
    // "Diş taşı ve kanama için size neyin uygun olduğunu kontrolünüzde
    // hekiminize sorun.", "Sizin durumunuzda neyin normal olduğunu
    // kontrolünüzde hekiminiz açıklar.", card "Beyazlatma sonrası sizin için
    // normal olanı hekiminiz söyler." The video's last spoken words teach
    // nothing, and the RG 33075 notice under the video already says to ask the
    // doctor. "neyin", "hangi aşama", "normal olanı" name no question.
    all: [
      re(
        "(?:neyin|nelerin|hangi (?:aşama|adım|süre|yöntem|seçenek|yol|durum)\\p{L}*)(?: [\\p{L}]+){0,3}? (?:uygun|normal|geçerli|doğru) olduğunu|(?:uygun|normal|geçerli) olan(?:ı|ları)",
      ),
      re("hekim\\p{L}*|diş hekim\\p{L}*|doktor\\p{L}*"),
    ],
    why: "an empty deferral (\"size neyin uygun olduğunu hekiminiz söyler\"): it names no question, teaches nothing, and repeats the notice under the video",
    fix: "close on something concrete: the one question to ask (\"Geçici diş takılıp takılmayacağını hekiminize sorun.\"), or the sign to show them (\"Sızı bir haftayı geçerse hekiminize gösterin.\")",
  },
  {
    id: "KM-126",
    code: "tr_filler_sentence",
    languages: ["tr"],
    where: ALL,
    // TR samples, 2026-12-03: "Bu bekleme boşuna değildir." (implant),
    // "Bir de size verilen önerilere uyun." and the list item "Hekiminizin
    // talimatını izleyin" (cleaning). A sentence that would fit any video:
    // which wait, which advice? Plus the stock lines models reach for in
    // Turkish health copy.
    all: [
      re(
        "boşuna değil\\p{L}*|^(?:bir de\\s+)?(?:size verilen\\s+|hekiminizin\\s+|doktorunuzun\\s+)?(?:önerilere|önerilerine|talimat\\p{L}*)\\s+(?:uyun|izleyin|uygulayın)[.!]?$|unutmayın|unutmamak gerek\\p{L}*|çok önemli(?:dir)?|büyük önem taşı\\p{L}*|önemli bir rol oynar|ihmal etmeyin|göz ardı etmeyin|sağlığınız için önemli\\p{L}*",
      ),
    ],
    why: "filler: it fits any video and tells the viewer nothing (which wait, which advice?)",
    fix: "cut it, or say the specific thing (\"Kemiğin implantı sarması birkaç ay sürer.\", \"İlk gün sert fırçalamayın.\")",
  },
  {
    id: "KM-127",
    code: "tr_calque",
    languages: ["tr"],
    where: ALL,
    // TR samples, 2026-12-03: "Soğukla sıcak daha çok hissettirir." (cold-with-
    // hot makes-feel-more), "sonra diş etleri sakinleşir" (gums calm down),
    // "Amaç, kemiğin implantı taşımasıdır." (the aim is…), "İlk günlerde kısa
    // sürer." (lasts short in the first days: says nothing). Each is English
    // grammar in Turkish words; no Turkish dentist says it.
    all: [
      re(
        "soğukla sıcak|(?:diş ?eti|diş ?etleri|diş ?etiniz|dişler\\p{L}*|bölge)\\s+sakinleş\\p{L}*|daha (?:çok|fazla) hissettirir|[iİ]lk günlerde kısa sürer|^amaç,",
      ),
    ],
    why: "reads as translated from English, not as spoken Turkish",
    fix: "say it the way a Turkish dentist would: \"Özellikle soğukta ve sıcakta sızlar.\", \"Diş eti birkaç günde toparlanır.\", \"Kemiğin implantı sarması için beklenir.\", \"Genelde ilk birkaç gün sürer.\"",
  },
  {
    id: "KM-192",
    code: "premise_contradicts_answer",
    languages: ["en", "de", "es", "fr"],
    where: ALL,
    // "Thinking about whitening because it might wear down enamel?" (spoken hook of
    // en/whitening-myths-debunked, the EN homepage hero; review 2026-12-09). The worry
    // is given as the reason to want the treatment, so the question makes no sense, and
    // the answer ("…it doesn't thin enamel") answers a question nobody asked. Said as
    // a worry it is right: "Worried whitening might wear down enamel?".
    all: [
      re(
        "thinking (about|of)|considering|planning (on|to)|want(ing)? to (try|get|have|do|start)|looking into|interested in|tempted (by|to)|ready (for|to)|überlegen|denken sie (an|über)|planen sie|möchten sie|pensando en|piensas en|planeas|quieres (hacer|probar)|vous pensez (à|au|aux)|vous envisagez|envie de|vous songez à",
      ),
      re(
        "because\\s[^.?!]{0,30}\\s(might|may|could|can|will|would)\\s(\\p{L}+\\s)?(wear|thin|damage|harm|hurt|weaken|ruin|crack|break|erode|stain|loosen|destroy|irritate)\\p{L}*|weil\\s[^.?!]{0,40}(schädig|schwäch|angreif|abtrag|beschädig)\\p{L}*|porque\\s[^.?!]{0,40}(dañ|desgast|debilit|perjudic)\\p{L}*|parce qu\\S*\\s?[^.?!]{0,40}(abîm|endommag|affaibl|fragilis|attaqu|user|usure)\\p{L}*",
      ),
    ],
    // A worry or a reason NOT to go ahead makes the same clause logical.
    none: [re("avoid\\p{L}*|skip\\p{L}*|putting (it )?off|put off|delay\\p{L}*|worried|afraid|scared|nervous|hesita\\p{L}*|not|never|vermeid\\p{L}*|verzicht\\p{L}*|zöger\\p{L}*|angst|sorge|nicht|evit\\p{L}*|miedo|no|évit\\p{L}*|peur|hésit\\p{L}*|renonc\\p{L}*|pas")],
    why: "the question gives the worry as the reason to want the treatment, so its premise contradicts the answer that follows",
    fix: "ask it as the worry the video answers (\"Worried whitening might wear down enamel?\"), then answer it",
  },
];

/**
 * Soft rules: wording a Turkish dentist would not say, which must never cost
 * the clinic a video (owner rule, second sample run of 2026-12-07). They are
 * NOT in WORKER_KNOWN_RULES, so scanWorkerKnownMistakes (the hard gate of the
 * script, the caption and the shoot card, and the golden set) never sees
 * them. scanWorkerSoftMistakes reads them for the narrator's one extra pass
 * (narrate.ts voiceSlips: the version with fewer slips is kept) and the first
 * draft's wording note (week.ts softScriptProblems). KM-180 extends KM-127
 * (tr_calque), KM-181 extends KM-155 (tr_hizli_yukleme).
 */
export const WORKER_SOFT_RULES: readonly Rule[] = [
  {
    id: "KM-180",
    code: "tr_calque_soft",
    languages: ["tr"],
    where: ALL,
    // The sample run on main e8548ee (2026-12-07): "Aralar geniş hissettirse de diş ipiyle temizlemeyi
    // bırakmayın." (feels wide), "İlk 24 saat ağzınızı sakin tutun" (keep your mouth calm), "Günler sonra
    // azalmıyorsa" (days later), "şiddetle çalkalamayın" (rinse vigorously), "Bu bekleme çoğu zaman birkaç ay
    // sürer." (this wait), "Bölgede şişlik giderek artıyor" (in the area). English under Turkish words.
    // What stays: "kendinizi iyi hissettirir" (a person feels), "ağzınızı temiz tutun", "birkaç gün sonra
    // azalır" (a count), "implant bölgesini fırçalayın" and "ön bölgede" (a named place), "bu bekleme süresi".
    all: [
      re(
        "(?:geniş|dar|farklı|tuhaf|garip|pürüzlü|kaba)\\s+hissettir\\p{L}*" +
          "|(?:ağz|ağız|bölge)\\p{L}*\\s+sakin\\s+(?:tut|bırak)\\p{L}*" +
          "|günler\\s+sonra\\s+(?:da\\s+|bile\\s+|hâlâ\\s+|hala\\s+)?(?:azal|art|geç|sür|devam)\\p{L}*" +
          "|şiddetl[ei]\\s+çalkala\\p{L}*" +
          // "This wait lasts…": the wait named with nothing waited for. "Bu bekleme, kemiğin implantı taşıması içindir." (published) stays.
          "|bu\\s+bekleme(?=\\s+(?!süre)[^.,!?]*sür)",
        "(?:^|[,:]\\s+)bölge(?:de|deki)(?!\\p{L})",
      ),
    ],
    why: "reads as translated from English, not as spoken Turkish",
    fix: "say it the way a Turkish dentist would: \"aralar geniş gelse de\", \"ağzınızı çalkalamayın, tükürmeyin\", \"birkaç gün geçtiği hâlde azalmıyorsa\", \"çalkalamayın\" (no \"şiddetle\"), name what is waited for (\"Kaynaşma çoğu zaman birkaç ay sürer.\"), \"o tarafta\" not \"bölgede\"",
  },
  {
    id: "KM-181",
    code: "tr_yuk_bindirmek",
    languages: ["tr"],
    where: ALL,
    // Card "Erken yük bindirirseniz: Vida kemiğe tam tutunmadan oynayabilir.", shoot card "Dişi erken
    // yüklerseniz…" (the same run): "load it early", and as if the patient decided when the tooth goes on.
    // The noun ("erken yükleme") is KM-155 and stays a hard rule; "o tarafa yüklenmeyin" (lean on) is Turkish.
    all: [re("yük\\s+bindir\\p{L}*|erken\\s+yükle(?!n|me)\\p{L}*")],
    why: "\"yük bindirmek / erken yüklemek\" is the clinician's \"loading\" word for word, and when the tooth goes on is the dentist's decision, not the patient's",
    fix: "say it as the dentist's own decision, in the patient's words: \"Dişi erken takarsak vida kemiğe tam tutunmadan oynayabilir.\"",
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

const nb = (s: string) => new RegExp(`(?<![\\p{L}])(?:${s})(?![\\p{L}])`, "iu");
/** A negation in the clause before the match. */
const NEGATION: Record<string, RegExp> = {
  en: /(?<![\p{L}])(?:not|no|never|nor|without)(?![\p{L}])|n['’]t(?![\p{L}])/iu,
  de: nb("nicht|kein\\p{L}*|nie|niemals|ohne"),
  es: nb("no|ni|nunca|jamás|sin"),
  fr: /(?<![\p{L}])(?:ne|pas|jamais|sans)(?![\p{L}])|(?<![\p{L}])n['’](?=\p{L})/iu,
  pl: nb("nie|bez"),
  tr: nb("asla|hiç|hiçbir"),
  ar: /(?:^|\s)(?:لا|ليس|ليست|لن|لم|غير)(?:\s|$)/u,
};
/** Turkish negates after the word: "içi boş kalmaz", "boş değildir". */
const NEGATION_AFTER: Record<string, RegExp> = {
  // The negative stem with any suffix (review round 2): kalmaz, kalmayacaktır,
  // kalmamaktadır, kalmadı, olmayan, olmadığı; never kalması / olmalı (positive).
  tr: /^\s*(?:\p{L}+\s+)?(?:kalma[zymd]\p{L}*|kalmıyor\p{L}*|değil\p{L}*|olma[zymd]\p{L}*|olmuyor\p{L}*)(?![\p{L}])/iu,
};
/** A myth or belief being set up, not stated: "Myth: …", "Many people think …". */
const BELIEF: Record<string, RegExp> = {
  en: nb("myths?|think|thinks|believe|believes|assume|assumes|heard|worry|worries|worried|fear|fears|afraid|say|says|told"),
  de: nb("mythos|glaub\\p{L}*|denke|denkst|denkt|denken|meinen|meint"),
  es: nb("mitos?|cree|crees|creen|creer|piensa|piensas|piensan"),
  fr: nb("mythes?|croi\\p{L}*|pense|penses|pensent|penser"),
  tr: nb("efsane\\p{L}*|sanı\\p{L}*|sanar|sanır|düşünü\\p{L}*"),
  pl: nb("mit|mity|myśl\\p{L}*|sądz\\p{L}*"),
  ar: /خرافة|يعتقد|يظن/u,
};
/** Where a clause starts, within a sentence. */
const CLAUSE = /[,;:—–(]|(?<![\p{L}])(?:but|aber|pero|mais|ama|fakat|ale|لكن)(?![\p{L}])/giu;

/**
 * KM-101 review rounds 2–3: "hollow" / "hohl" is anatomy, not a claim about the treated tooth, only when the
 * line says outright that it speaks of every (healthy) tooth or of the space where the nerve lives
 * ("Jeder Zahn ist innen hohl, dort sitzt der Nerv", "Inside, every tooth is hollow: that is where the
 * nerve lives"), or uses "the hollow inside of" as a noun ("A root canal cleans out the hollow inside of
 * the tooth"). Fail-closed: a line that also mentions the treatment, its aftermath or the nerve being gone
 * anywhere ("After a root canal, the inside of the tooth is hollow", "Without its nerve, the tooth is
 * hollow", "Once the nerve is removed, …") stays a claim. Round 2 tested only the match's own clause and let
 * those through (recheck 2026-12-03, blocker).
 */
const HOLLOW_WORD = /^(?:hollow|hohl)/iu;
const UNIVERSAL: Record<string, RegExp> = {
  en: nb("every tooth|each tooth|all teeth|a healthy tooth|healthy teeth|naturally|by nature|where the nerve lives|where the nerve sits|that is where"),
  de: /(?<![\p{L}])(?:jeder zahn|jeder gesunde zahn|alle zähne|ein gesunder zahn|gesunde zähne|von natur aus|natürlicherweise|dort sitzt|dort liegt|dort befindet|wo der nerv)(?![\p{L}])/iu,
};
const TREATED: Record<string, RegExp> = {
  en: nb("root[- ]canals?|treated|treatment|after|afterwards|now|then|anymore|any more|becomes?|left|leaves?|turns?|removed|removes?|gone|without|once|lost|dead|died|extracted|filled"),
  de: /wurzel\p{L}*|behandl\p{L}*|behandelt\p{L}*|(?<![\p{L}])(?:nach|danach|jetzt|nun|dann|wird|bleibt|ohne|entfernt\p{L}*|abgestorben\p{L}*|tot|einmal|sobald|gefüllt\p{L}*)(?![\p{L}])/iu,
};
function isAnatomy(line: string, at: number, length: number, language: string): boolean {
  if (!HOLLOW_WORD.test(line.slice(at, at + length))) return false;
  // "the hollow inside of the tooth": a noun, describing the space a treatment cleans, not the tooth's state.
  if (language === "en" && /(?<![\p{L}])the\s+$/iu.test(line.slice(0, at)) && /^\s+(?:inside|interior|space|centre|center|core|part)(?![\p{L}])/iu.test(line.slice(at + length))) {
    return true;
  }
  return Boolean(UNIVERSAL[language]?.test(line)) && !TREATED[language]?.test(line);
}

/** Whether the match at `at` is stated as a claim (see Rule.claim). */
function isClaim(line: string, at: number, length: number, language: string): boolean {
  const before = line.slice(0, at);
  // A question (the hook "Does a root canal leave your tooth hollow?") sets the claim up to answer it.
  if (/^[^.!。]*?[?？؟]/u.test(line.slice(at))) return false;
  if (BELIEF[language]?.test(before)) return false;
  let start = 0;
  for (const c of before.matchAll(CLAUSE)) start = (c.index ?? 0) + c[0].length;
  const clause = before.slice(start);
  if (NEGATION[language]?.test(clause)) return false;
  if (NEGATION_AFTER[language]?.test(line.slice(at + length))) return false;
  if (isAnatomy(line, at, length, language)) return false;
  return true;
}

function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.!?。？！؟…])\s*|\n+/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
}

/** The soft rules' hits (WORKER_SOFT_RULES): wording for one edit, never a reason to send a draft back twice or to reject it. */
export function scanWorkerSoftMistakes(parts: { hook?: string; screen?: readonly string[]; narration?: string; caption?: string }, language: string | undefined): KnownHit[] {
  return scanRules(WORKER_SOFT_RULES, parts, language);
}

/** Same contract as known-mistakes.ts scanKnownMistakes, for the worker-only rules. */
export function scanWorkerKnownMistakes(
  parts: { hook?: string; screen?: readonly string[]; narration?: string; caption?: string },
  language: string | undefined,
  /** The whole script, when only a part is scanned (the caption is checked against the approved script's reasons). */
  script?: string,
  /** The clinic's market: a rule that is right wording there (notCountries) is skipped. */
  country?: string,
): KnownHit[] {
  return scanRules(WORKER_KNOWN_RULES, parts, language, script, country);
}

function scanRules(
  rules: readonly Rule[],
  parts: { hook?: string; screen?: readonly string[]; narration?: string; caption?: string },
  language: string | undefined,
  script?: string,
  country?: string,
): KnownHit[] {
  const l = lang2(language);
  const market = (country ?? "").toUpperCase();
  const whole = [parts.hook ?? "", ...(parts.screen ?? []), parts.narration ?? "", parts.caption ?? "", script ?? ""].join("\n");
  const units: [KnownWhere, string][] = [
    ...(parts.hook?.trim() ? ([["hook", parts.hook.trim()]] as [KnownWhere, string][]) : []),
    ...(parts.screen ?? []).filter((s) => s.trim()).map((s) => ["screen", s.trim()] as [KnownWhere, string]),
    ...sentencesOf(parts.narration ?? "").map((s) => ["narration", s] as [KnownWhere, string]),
    ...sentencesOf(parts.caption ?? "").map((s) => ["caption", s] as [KnownWhere, string]),
  ];
  const out: KnownHit[] = [];
  for (const rule of rules) {
    if (rule.languages !== "*" && !rule.languages.includes(l)) continue;
    if (market && rule.notCountries?.includes(market)) continue;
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
      if (rule.claim && !isClaim(line, m.index ?? 0, m[0].length, l)) continue;
      out.push({ id: rule.id, code: rule.code, where, line, match: m[0], why: rule.why, fix: rule.fix });
      // A missing reason is one problem, however many lines ask for water.
      if (rule.absent) break;
    }
  }
  return out;
}
