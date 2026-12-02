/**
 * Treatment families: which treatment a week's topic is about, so one week
 * never carries two videos of the same treatment (KM-92).
 *
 * The first Practice week (2026-12-02) made "Why a crown often follows a
 * root canal" (service "crowns") and "Is a root canal really painful?"
 * (service "root canal treatment") as videos 2 and 6 of seven. The services
 * differ, so the strategist's "at most two a service" cap passed both, but
 * the dentist saw the same treatment twice. A family is read from the
 * topic's service AND its title and question, in every pipeline language,
 * so the crown video is a crown video and a root-canal video at once.
 *
 * Deterministic and free (no model call). A topic whose words name no
 * family falls back to its service name, so two topics of one unrecognised
 * service are still one family.
 */

/** A topic as the week planner holds it (strategist.ts Topic, memory.ts PastTopic). */
export type FamilyTopic = { title?: string; question?: string; service?: string; request?: unknown };

/** Lowercase and strip accents so one pattern serves every spelling ("Diş" → "dis", "Füllung" → "fullung", "kanałowe" → "kanalowe"). */
function fold(text: string): string {
  return text
    .replace(/İ/g, "i")
    .replace(/I/g, "i")
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/ß/g, "ss")
    .replace(/ł/g, "l")
    .normalize("NFD")
    // Latin accents only: a Japanese voiced kana (ブ = フ + U+3099) must stay whole.
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .replace(/\s+/g, " ");
}

/**
 * Each family with the words that name it, folded (no accents, lower case).
 * Latin words are matched from the start of a word; Japanese and Arabic
 * anywhere. Words that are also everyday words in another pipeline language
 * are left out or qualified (Polish "most" for a bridge is English "most";
 * "gum" alone is chewing gum; "clean" alone is any cleaning).
 */
export const FAMILIES: readonly (readonly [string, RegExp])[] = [
  [
    "root canal",
    /\broot canals?\b|\bendodon|\bkanal tedavi|\bwurzel(behandlung|kanal|spitzen)|\bconductos? (radicular|del diente)|\btratamientos? de conductos?|\bendodonc|\btraitements? (de|du) canal|\bdevitali[sz]|\btratamentos? de canal|\bleczeni\w* kanalow|\bkanalow|根管|神経を抜|علاج العصب|حشو العصب|سحب العصب/u,
  ],
  ["implants", /\bimplant|\bimpiant|インプラント|زراع|زرع الأسنان/u],
  [
    "crowns and bridges",
    /\bcrowns?\b|\bbridges?\b|\bkron\b|\bkronlar|\bkopru|\bzirkonyum|\bkaplama|\bkronen?\b|\bbrucken?\b|\bcoronas?\b|\bpuentes? dental|\bcouronnes?\b|\bbridges? dentaires?|\bcorone\b|\bponte (dentale|dentario|fixo)|\bcoroas?\b|\bkoron[ayi]\b|\bmost(y|u|ek)? protetyczn|クラウン|被せ物|かぶせ物|差し歯|ブリッジ|التاج|تاج الأسنان|تيجان|جسر الأسنان|جسور الأسنان/u,
  ],
  ["veneers", /\bveneers?\b|\blaminates?\b|\blamina\b|\byaprak porselen|\bcarillas?\b|\bfacettes?\b|\bfaccett|\bfacetas?\b|\blicowk|ベニア|فينير|قشور الأسنان/u],
  ["whitening", /\bwhiten|\bbleach|\baufhell|\bbeyazlat|\bblanque|\bblanchi|\bsbianc|\bclarea|\bbranquea|\bwybiel|ホワイトニング|تبييض/u],
  [
    "orthodontics",
    /\baligners?\b|\binvisalign|\bbraces\b|\bbrackets\b|\bretainers?\b|\borthodon|\bortodon|\bkieferorthop|\bzahnspange|\bseffaf plak|\bplak tedavi|\btel tedavi|\balineador|\baligneur|\bgouttieres? (d'alignement|transparentes?)|\ballineator|\bapparecchio\b|\balinhador|\baparelho\b|\bnakladk|\baparat ortodont|矯正|マウスピース|تقويم/u,
  ],
  [
    "cleaning",
    /\bcleanings?\b|\bscaling\b|\btartar\b|\bprophyla|\bhygienists?\b|\bzahnreinigung|\bpzr\b|\bzahnstein|\bdis tasi|\bdis temizl|\blimpiezas? (dental|bucal|profesional|de boca)|\bsarro\b|\bdetartr|\bnettoyage|\btartre\b|\bpulizi\w* (dei denti|dentale|professionale)|\bablazione|\btartaro\b|\blimpeza (dentaria|dental|profissional)|\bhigienizac|\bskaling|\bkamien nazebny|歯石|クリーニング|pmtc|تنظيف الأسنان|جير الأسنان|الجير/u,
  ],
  [
    "check-ups",
    /\bcheck-?ups?\b|\bexams?\b|\bdental exam|\bkontrol|\bmuayene|\bvorsorge|\buntersuchung|\brevision(es)? (dental|periodica)|\brevision(es)?\b|\bchequeo|\bbilan|\bvisite de controle|\bcontroll[oi] (dentale|periodic)|\bconsulta de rotina|\bprzeglad|定期検診|検診|الفحص الدوري|فحص دوري/u,
  ],
  [
    "gums",
    /\bgums\b|\bgum (disease|line|health|care|recession|infection|bleeding|pockets?)\b|\bgingiv|\bperiodon|\bparodont|\bparadont|\bpyorrh|\bdis eti|\bdiseti|\bzahnfleisch|\bencias?\b|\bgencives?\b|\bgengiv|\bdziasl|歯周|歯ぐき|歯茎|歯肉|اللثة|لثة/u,
  ],
  [
    "children",
    /\bkids?\b|\bchild|\bbaby teeth|\bpa?ediatric|\btoddlers?\b|\bcocuk|\bpedodont|\bsut dis|\bkinder|\bmilchz|\bnin[oa]s?\b|\binfantil|\bodontopediatr|\bdientes de leche|\benfants?\b|\bdents de lait|\bbambin|\bdenti da latte|\bcrianc|\bdentes de leite|\bdzieci|\bdziecko|\bmleczn|小児|子ども|子供|乳歯|أطفال|طفل|الأسنان اللبنية/u,
  ],
  [
    "extractions",
    /\bwisdom (teeth|tooth)|\bextractions?\b|\btooth (removal|pulled)|\bpulled\b|\bdis cekim|\bcekim|\byirmi yas|\bweisheitsz|\bextraktion|\bzahn ziehen|\bmuelas? del juicio|\bextraccion|\bdents? de sagesse|\bdenti del giudizio|\bestrazion|\bdentes? do siso|\bextracao|\bekstrakcj|\bosemk|\busuwanie zeba|親知らず|抜歯|ضرس العقل|خلع الأسنان|خلع الضرس|خلع السن/u,
  ],
  [
    "fillings and decay",
    /\bfillings?\b|\bcavit(y|ies)\b|\btooth decay\b|\bdecay\b|\bcaries\b|\bkaries\b|\bdolgu|\bcuruk|\bfullung|\bempastes?\b|\bplombages?\b|\bobturation|\bcarie\b|\botturazion|\bobturac|\brestauracao|\bplomb|\bwypelnien|\bprochnic|虫歯|詰め物|تسوس|حشو/u,
  ],
  ["dentures", /\bdentures?\b|\bprotez|\bprothes|\bdentaduras?\b|\bdentiers?\b|\bprotesi\b|\bproteza|\bprotesis|入れ歯|義歯|طقم الأسنان|أطقم الأسنان/u],
  [
    "grinding and jaw",
    /\bnight ?guards?\b|\bmouth ?guards?\b|\bbruxism|\bgrinding\b|\bclench|\btmj\b|\btmd\b|\bjaw (pain|joint|tension)|\bsore jaw|\bgicirdat|\bbruksizm|\bknirsch|\bcmd\b|\bbruxismo|\bferula de descarga|\bgouttiere (de protection|occlusale)|\bbite plate|\bzgrzyt|\bszyna relaksac|歯ぎしり|食いしばり|صرير الأسنان/u,
  ],
  ["sensitivity", /\bsensitiv|\bhassas|\bempfindlich|\bsensib|\bsensivel|\bnadwrazliw|知覚過敏|حساسية/u],
  ["bad breath", /\bbad breath|\bhalitos|\bagiz koku|\bkotu koku|\bmundgeruch|\bmal aliento|\bmauvaise haleine|\balito cattivo|\bmau halito|\bnieswiez\w* oddech|口臭|رائحة الفم/u],
];

/** A service as the planner compares it ("Implants" and " implants" are one service). */
const serviceKey = (s: string) => fold(s).trim();

/**
 * The treatment families a topic is about: every family its service, title
 * or question names; when none is named, its service (as `service:<name>`),
 * so two topics of one unrecognised service still count as one family. A
 * topic with neither has no family and never conflicts.
 */
export function serviceFamilies(t: FamilyTopic): string[] {
  const text = fold([t.service, t.title, t.question].filter((x): x is string => typeof x === "string").join(" . "));
  const named = FAMILIES.filter(([, re]) => re.test(text)).map(([name]) => name);
  if (named.length) return named;
  const svc = typeof t.service === "string" ? serviceKey(t.service) : "";
  return svc ? [`service:${svc}`] : [];
}

/**
 * The week's topics in the strategist's order, except that a topic of a
 * treatment family an earlier topic already has (serviceFamilies) moves
 * behind every topic that has not: the spares take its place. Applied in
 * rounds, so when the spares run out too (few services, many videos) the
 * repeats come back one per family at a time, never two of one treatment
 * while another is still unused, and the week is never made short.
 *
 * - A clinic's own suggestion (`request`) never moves: the clinic asked for
 *   exactly that topic. It does take its family, so the planner's own topic
 *   on the same treatment goes behind it.
 * - `already`: this week's videos made by an earlier run (a top-up, the
 *   "make this week" button, a re-run of a short week); their families count
 *   as taken, so the rest of the week does not repeat them either.
 */
export function spreadServiceFamilies<T extends FamilyTopic>(topics: T[], already: FamilyTopic[] = []): T[] {
  const out: T[] = [];
  let taken = new Set(already.flatMap(serviceFamilies));
  let rest = topics.map((t) => ({ t, fams: serviceFamilies(t) }));
  for (let round = 0; rest.length; round++) {
    const later: typeof rest = [];
    for (const r of rest) {
      const asked = round === 0 && r.t.request !== undefined;
      if (asked || !r.fams.some((f) => taken.has(f))) {
        for (const f of r.fams) taken.add(f);
        out.push(r.t);
      } else later.push(r);
    }
    rest = later;
    // The next round lets each family back once (its first topic always fits, so every round places one).
    taken = new Set();
  }
  return out;
}
