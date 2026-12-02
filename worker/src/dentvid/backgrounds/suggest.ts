import { BACKGROUND_LIBRARY, type LibraryImage } from "./library.js";

/**
 * Background-photo suggestions for a DentVideo video.
 *
 * The customer never generates images: we keep a curated stock library
 * (scripts/dentvideo-backgrounds/), and for each video this ranks 10–20 photos
 * by what the video is about. The clinic taps the ones it likes and they
 * rotate behind the text (remotion/background-layer.tsx).
 *
 * Pure and deterministic: the same plan always gets the same list, at zero API
 * cost. Non-English videos are mapped through per-language keyword stems
 * (tr, de, es, fr, it, pt, en), and the clinic's service name through the same
 * kind of regexes dental/footage.ts uses. Diversity is enforced across
 * categories, and the list is never empty.
 *
 * THIS FILE IS DUPLICATED, byte for byte apart from import extensions, in
 * web/src/lib/dentvid/backgrounds/suggest.ts so the browser preview ranks
 * exactly as the worker does. backgrounds.test.ts in both apps checks the
 * shared fixtures, and the web test checks the two files are identical.
 */

export type SuggestInput = {
  /** A scene plan, or anything shaped like one: every string in its scenes is read. */
  plan?: { title?: string; scenes?: unknown[]; voiceover?: { text?: string } };
  /** The topic title / angle the video was written for. */
  topic?: string;
  /** The clinic service the video promotes ("Implantologie", "Diş beyazlatma"…). */
  service?: string;
  /** ISO language of the video; only decides nothing on its own — stems for all languages are tried. */
  language?: string;
};

export const SUGGEST_MIN = 10;
export const SUGGEST_MAX = 20;
export const BACKGROUNDS_BASE_PATH = "/dentvideo/backgrounds";

/** Where an id's photo is served (web public folder; the worker resolves the same path). */
export function backgroundSrc(id: string): string {
  return `${BACKGROUNDS_BASE_PATH}/${id}.jpg`;
}

/** The library id back out of a src ("/dentvideo/backgrounds/implants-03.jpg" → "implants-03"). */
export function backgroundId(src: string): string | undefined {
  const m = /(?:^|\/)([a-z]+-\d{2})\.jpg$/.exec(src);
  return m && BACKGROUND_LIBRARY.some((i) => i.id === m[1]) ? m[1] : undefined;
}

type Concept = { cats: Partial<Record<string, number>>; tags: string[]; stems: string[] };

/**
 * Concepts with the word stems that signal them, in every pipeline language
 * (Japanese and Arabic stems match anywhere: no ASCII letter precedes them).
 * Stems are matched at the start of a word after folding accents
 * ("diş" → "dis", "Zähne" → "zahne"), so "beyazlat" catches "beyazlatma".
 */
const CONCEPTS: Concept[] = [
  { cats: { whitening: 3 }, tags: ["whitening", "white", "bright"], stems: ["whiten", "bleach", "white teeth", "beyazlat", "beyaz", "bleaching", "aufhell", "weiss", "blanque", "blanco", "blanchi", "blanc", "sbianc", "bianc", "clarea", "branquea", "branco", "ホワイトニング", "漂白", "تبييض", "wybiel"] },
  { cats: { whitening: 2, food: 1 }, tags: ["stain", "coffee"], stems: ["stain", "discolo", "yellow", "leke", "sarar", "verfarb", "flecken", "gelb", "mancha", "amarill", "tache", "jaun", "macchi", "giall", "amarel", "着色", "変色", "黄ばみ", "تصبغ", "اصفرار", "przebarwien", "zolte"] },
  { cats: { implants: 3 }, tags: ["implant", "titanium", "replacement", "crown"], stems: ["implant", "titan", "titanyum", "impianto", "implante", "インプラント", "زراع", "زرع"] },
  { cats: { implants: 2 }, tags: ["replacement", "missing tooth", "fit"], stems: ["missing tooth", "missing teeth", "gap", "eksik dis", "dis kaybi", "zahnluck", "zahnverlust", "fehlende", "diente perdid", "falta de diente", "dent manquant", "perte de dent", "dente mancant", "dente perdid", "bridge", "kopru", "brucke", "puente", "pont", "ponte", "denture", "protez", "prothes", "protesi", "dentadura", "crown", "kron", "krone", "corona", "couronne", "coroa", "入れ歯", "ブリッジ", "差し歯", "فقدان الأسنان", "طقم", "جسر", "تاج", "brak zeba", "proteza", "most ", "korona"] },
  { cats: { implants: 1, food: 1 }, tags: ["eating", "bite", "chewing", "apple", "bread"], stems: ["chew", "bite", "cigne", "isir", "kauen", "beiss", "mastic", "morder", "macher", "mordre", "mastica", "morde", "噛", "かむ", "مضغ", "zuc", "gryz"] },
  { cats: { implants: 1, calm: 1 }, tags: ["healing", "recovery", "growth", "stable", "foundation"], stems: ["heal", "recover", "bone", "iyiles", "kemik", "heil", "knochen", "cicatri", "hueso", "recupera", "guari", "osso", "治癒", "骨", "التئام", "عظم", "goj", "kosc"] },
  { cats: { aligners: 3 }, tags: ["aligner", "clear", "invisible", "case"], stems: ["aligner", "invisalign", "seffaf plak", "plak tedavi", "seffaf", "schiene", "aligneur", "gouttiere", "alineador", "allineator", "alinhador", "invisible", "unsichtbar", "gorunmez", "invisibil", "マウスピース", "تقويم شفاف", "nakładk", "nakladk"] },
  { cats: { aligners: 2 }, tags: ["straight", "aligned", "braces"], stems: ["brace", "orthodon", "ortodon", "straight", "crooked", "duzgun", "carpik", "tel ", "zahnspange", "kieferorthop", "gerade", "schief", "brackets", "ortodonc", "chueco", "torcid", "appareil", "redress", "apparecchio", "storti", "aparelho", "torto", "矯正", "歯並び", "تقويم", "اعوجاج", "aparat", "krzyw"] },
  { cats: { cleaning: 3 }, tags: ["cleaning", "polish", "scaling", "clean"], stems: ["tartar", "plaque", "scaling", "polish", "professional clean", "dis tasi", "temizl", "detartraj", "zahnstein", "zahnreinig", "reinigung", "belag", "sarro", "limpieza", "placa", "detartr", "nettoyage", "tartre", "pulizia", "tartaro", "ablazione", "limpeza", "polier", "pulido", "polissage", "歯石", "クリーニング", "歯垢", "جير", "تنظيف", "البلاك", "kamien nazebny", "kamień", "skaling", "higienizac", "osad"] },
  { cats: { cleaning: 2, clinic: 1 }, tags: ["check-up", "appointment", "clinic"], stems: ["check-up", "checkup", "check up", "control", "kontrol", "routine visit", "vorsorge", "untersuch", "revision", "revisao", "visita", "visite", "bilan", "muayene", "検診", "定期", "فحص", "przeglad"] },
  { cats: { cleaning: 1, hygiene: 1 }, tags: ["gum", "rinse"], stems: ["gum", "gingiv", "periodon", "bleed", "dis eti", "diseti", "kanama", "zahnfleisch", "parodont", "blut", "encia", "sangr", "gencive", "saign", "gengiv", "sanguin", "gengiva", "歯ぐき", "歯茎", "歯肉", "歯周", "出血", "لثة", "اللثة", "نزيف", "dziasł", "krwaw", "paradont"] },
  { cats: { rootcanal: 3 }, tags: ["root", "roots", "treatment"], stems: ["root canal", "endodon", "kanal tedavi", "kanal", "wurzel", "conducto", "endodonc", "canal", "devitali", "nerve", "sinir", "nerv", "nervio", "nerf", "nervo", "pulp", "pulpa", "pulpe", "polpa", "根管", "神経", "علاج العصب", "عصب", "kanał", "nerw", "miazg"] },
  { cats: { rootcanal: 3 }, tags: ["pain", "relief", "comfort"], stems: ["pain", "toothache", "ache", "hurt", "agri", "sizla", "schmerz", "zahnweh", "dolor", "duele", "douleur", "mal de dent", "dolore", "mal di dent", "dor de dente", "dores", "痛", "しみる", "ألم", "وجع", "boli", "bolesn"] },
  { cats: { rootcanal: 2 }, tags: ["swelling", "cold", "relief"], stems: ["swell", "abscess", "infect", "sislik", "apse", "enfeks", "schwell", "abszess", "entzund", "hinchaz", "absceso", "infecc", "gonfle", "abces", "gonfi", "ascess", "inchaco", "abscesso", "infecç", "腫れ", "膿", "تورم", "خراج", "التهاب", "obrzek", "ropien", "zapalen"] },
  { cats: { rootcanal: 1, calm: 1 }, tags: ["night", "rest"], stems: ["night", "sleep", "gece", "uyku", "nacht", "schlaf", "noche", "dorm", "nuit", "sommeil", "notte", "sonno", "noite", "sono", "夜", "睡眠", "ليل", "نوم", "noc", "sen "] },
  { cats: { kids: 5 }, tags: ["children", "kids", "toy", "first visit"], stems: ["child", "kid", "baby", "toddler", "pediatric", "paediatric", "cocuk", "cocug", "bebek", "pedodont", "kinder", "kind ", "kindes", "kleinkind", "nino", "nina", "infantil", "odontopediatr", "enfant", "pedodont", "bambin", "bimb", "pediatri", "crianc", "infantil", "milk teeth", "baby teeth", "sut dis", "milchzahn", "dientes de leche", "dents de lait", "denti da latte", "dentes de leite", "子ども", "子供", "小児", "乳歯", "أطفال", "طفل", "الطفل", "الأسنان اللبنية", "dzieci", "dziecko", "mleczn"] },
  { cats: { hygiene: 3 }, tags: ["toothbrush", "brushing", "electric toothbrush"], stems: ["brush", "toothbrush", "fircala", "fırca", "firca", "putz", "zahnburst", "burst", "cepill", "brosse", "spazzol", "escov", "歯ブラシ", "歯磨き", "歯みがき", "ブラッシング", "فرشاة", "تفريش", "szczotk", "mycie zebow"] },
  { cats: { hygiene: 3 }, tags: ["floss", "interdental", "water flosser"], stems: ["floss", "interdental", "dis ipi", "arayuz", "zahnseide", "zahnzwischen", "hilo dental", "seda dental", "fil dentaire", "brossette", "filo interdent", "scovolino", "fio dental", "フロス", "糸ようじ", "歯間", "خيط الأسنان", "nic dentyst", "nitk"] },
  { cats: { hygiene: 2 }, tags: ["toothpaste", "mouthwash", "routine"], stems: ["toothpaste", "fluorid", "fluor", "mouthwash", "macun", "gargara", "zahnpasta", "zahncreme", "mundspul", "pasta de dient", "pasta dental", "enjuague", "dentifric", "bain de bouche", "dentifricio", "collutorio", "pasta de dente", "enxagu", "routine", "rutin", "habit", "aliskanl", "gewohnheit", "rutina", "habito", "abitudin", "hábito", "歯磨き粉", "フッ素", "معجون", "فلورايد", "pasta do zebow", "plukank"] },
  { cats: { hygiene: 1 }, tags: ["morning", "routine"], stems: ["morning", "sabah", "morgen", "manana", "matin", "mattin", "manha", "朝", "صباح", "rano"] },
  { cats: { food: 3, whitening: 1 }, tags: ["coffee", "tea", "wine", "stain"], stems: ["coffee", "tea ", "tea,", "wine", "kahve", "cay ", "cayi", "sarap", "kaffee", "tee ", "tees", "teetrink", "wein", "cafe", "vino", "vin rouge", "caffe", "vinho", "cha ", "コーヒー", "紅茶", "ワイン", "قهوة", "شاي", "kaw", "herbat", "wino"] },
  { cats: { food: 3 }, tags: ["sugar", "sweets", "candy", "chocolate", "soda"], stems: ["sugar", "sweet", "candy", "chocolate", "soda", "cola", "fizzy", "seker", "tatli", "cikolata", "gazli", "zucker", "susses", "sussigkeit", "schokolad", "limonade", "azucar", "dulce", "golosina", "refresco", "sucre", "bonbon", "sucrer", "zucchero", "dolci", "caramell", "bibite", "acucar", "doce", "refrigerante", "cavit", "curuk", "karies", "caries", "carie", "cárie", "砂糖", "甘い", "虫歯", "سكر", "حلويات", "تسوس", "cukier", "slodycz", "prochnic"] },
  { cats: { food: 2, sensitivity: 1 }, tags: ["citrus", "acid", "juice"], stems: ["acid", "citrus", "lemon", "orange juice", "juice", "asit", "limon", "meyve suyu", "saure", "zitron", "saft", "acido", "zumo", "jugo", "acide", "citron", "jus", "succo", "suco", "酸", "レモン", "حمض", "ليمون", "kwas", "cytryn", "sok"] },
  { cats: { food: 2 }, tags: ["healthy", "calcium", "milk", "cheese", "vegetables", "diet", "food", "snack"], stems: ["food", "diet", "eat", "snack", "milk", "cheese", "calcium", "nutrition", "yiyecek", "beslen", "yemek", "sut", "peynir", "kalsiyum", "ernahr", "essen", "milch", "kase", "kalzium", "aliment", "comida", "leche", "queso", "calcio", "nourrit", "manger", "lait", "fromage", "cibo", "latte", "formaggio", "leite", "queijo", "食べ物", "食事", "カルシウム", "طعام", "غذاء", "حليب", "jedzen", "mleko"] },
  { cats: { sensitivity: 3 }, tags: ["cold", "ice", "sensitive", "enamel", "gentle"], stems: ["sensitiv", "hassas", "empfindlich", "sensib", "sensível", "enamel", "mine", "dis mine", "zahnschmelz", "schmelz", "esmalte", "email", "smalto", "zing", "知覚過敏", "エナメル", "حساسية", "المينا", "nadwrazliw", "szkliw"] },
  { cats: { sensitivity: 2, food: 1 }, tags: ["cold", "ice", "hot", "ice cream", "temperature", "winter"], stems: ["cold", "ice", "hot drink", "freez", "soguk", "buz", "dondurma", "kalt", "eis ", "eiswurf", "heiss", "frio", "hielo", "helado", "froid", "glace", "chaud", "freddo", "ghiaccio", "gelato", "caldo", "gelad", "sorvete", "quente", "winter", "kis ", "invierno", "hiver", "inverno", "冷たい", "アイス", "بارد", "مثلج", "zimn", "lod"] },
  { cats: { breath: 3 }, tags: ["breath", "fresh", "mint", "tongue"], stems: ["breath", "halitos", "fresh", "mint", "tongue", "nefes", "agiz kok", "kotu koku", "nane", "dil ", "atem", "mundgeruch", "frisch", "minze", "zunge", "aliento", "halitosis", "fresco", "menta", "lengua", "haleine", "mauvaise odeur", "menthe", "langue", "alito", "alitosi", "lingua", "halito", "hálito", "dry mouth", "agiz kurulug", "mundtrocken", "boca seca", "bouche seche", "bocca secca", "口臭", "رائحة الفم", "oddech"] },
  { cats: { clinic: 3 }, tags: ["clinic", "treatment room", "reception", "waiting room", "instruments"], stems: ["clinic", "practice", "appointment", "klinik", "randevu", "muayenehane", "praxis", "termin", "clinica", "cita", "consulta", "cabinet", "rendez-vous", "studio dentist", "appuntamento", "consultorio", "x-ray", "rontgen", "radiograf", "panoram", "waiting room", "bekleme", "wartezimmer", "sala de espera", "salle d'attente", "sala d'attesa", "歯科医院", "予約", "عيادة", "موعد", "gabinet"] },
  // Every dental video says "dentist" and "visit"; on their own they only lean toward the clinic.
  { cats: { clinic: 1 }, tags: ["clinic"], stems: ["dentist", "visit", "dis hekim", "dishekim", "zahnarzt", "dentista", "dentiste", "歯医者", "受診", "طبيب الأسنان", "dentyst", "wizyt"] },
  { cats: { calm: 4, clinic: 1 }, tags: ["calm", "relax", "comfort", "trust", "anxiety"], stems: ["fear", "anxi", "afraid", "nervous", "calm", "relax", "comfort", "korku", "kayg", "endise", "rahat", "sakin", "angst", "nervos", "ruhig", "entspann", "miedo", "ansiedad", "tranquil", "relaj", "comod", "peur", "anxiet", "calme", "detente", "paura", "ansia", "calma", "rilass", "medo", "ansiedade", "conforto", "怖", "不安", "خوف", "قلق", "strach", "stres", "obaw"] },
];

/** Clinic service names → category, in the style of dental/footage.ts BY_SERVICE. */
const BY_SERVICE: [RegExp, string][] = [
  [/implant|インプラント|زراع/i, "implants"],
  [/whiten|bleach|blanque|beyazlat|blanchi|clare|sbianc|aufhell|branquea|ホワイトニング|تبييض|wybiel/i, "whitening"],
  [/align|alinead|alinhad|plak|aligneur|allinea|ortodon|orthodon|kieferorth|schiene|brace|矯正|マウスピース|تقويم|nakładk/i, "aligners"],
  [/root|wurzel|endodon|kanal|kanał|canal|devital|根管|عصب/i, "rootcanal"],
  [/child|kinder|niñ|nin[oa]|odontopedi|çocuk|cocuk|pédodont|pedodon|bambin|crian|pediatr|paediatr|小児|子ども|子供|أطفال|dzieci|dziec/i, "kids"],
  [/clean|reinig|limpieza|temizl|détartr|detartr|igiene|limpeza|hygien|prophyl|zahnstein|sarro|tartar|クリーニング|歯石|PMTC|تنظيف|جير|higienizac|skaling|kamień/i, "cleaning"],
  [/sensitiv|hassas|empfindl|sensib|知覚過敏|حساسية|nadwrażliw/i, "sensitivity"],
  [/breath|halito|nefes|atem|aliento|haleine|alito|口臭|رائحة|oddech/i, "breath"],
];

/** When nothing matches, or to round out a list: the general-purpose looks. */
const GENERAL_CATS = ["calm", "clinic", "hygiene", "whitening", "implants", "aligners"];

/** Lowercase and strip accents so stems match across scripts ("Diş" → "dis", "Zähne" → "zahne"). */
export function fold(text: string): string {
  return text
    .replace(/İ/g, "i")
    .replace(/I/g, "i")
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ");
}

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) if (k !== "kind" && k !== "type") strings(v, out);
  }
  return out;
}

function countStem(haystack: string, stem: string): number {
  const s = fold(stem);
  let n = 0;
  let from = 0;
  for (;;) {
    const i = haystack.indexOf(s, from);
    if (i < 0) return n;
    // Start of a word only: "tea" must not fire inside "steak".
    if (i === 0 || !/[a-z0-9]/.test(haystack[i - 1])) n++;
    from = i + s.length;
  }
}

/** Concept hit counts for a text, capped so one repeated word cannot dominate. */
function conceptHits(text: string): number[] {
  const hay = ` ${fold(text)} `;
  return CONCEPTS.map((c) => Math.min(3, c.stems.reduce((sum, st) => sum + countStem(hay, st), 0)));
}

/**
 * Ranked library ids for a video, best first: between SUGGEST_MIN and
 * SUGGEST_MAX (default 16), or the whole library when it is smaller.
 */
type Scores = { catScore: Record<string, number>; tagScore: Record<string, number> };

/** How strongly the video's own words point at each category and tag (no floor). */
function topicScores(input: SuggestInput): Scores {
  // The topic and the title say what the video is about; the scenes say it at length.
  const head = [input.topic ?? "", input.plan?.title ?? ""].join(" . ");
  const body = [...strings(input.plan?.scenes ?? []), input.plan?.voiceover?.text ?? ""].join(" . ");
  const headHits = conceptHits(head);
  const bodyHits = conceptHits(body);

  const catScore: Record<string, number> = {};
  const tagScore: Record<string, number> = {};
  CONCEPTS.forEach((c, i) => {
    const w = headHits[i] * 2 + bodyHits[i];
    if (!w) return;
    for (const [cat, cw] of Object.entries(c.cats)) catScore[cat] = (catScore[cat] ?? 0) + w * (cw ?? 0);
    for (const t of c.tags) tagScore[t] = (tagScore[t] ?? 0) + w;
  });
  const service = BY_SERVICE.find(([re]) => re.test(input.service ?? ""))?.[1];
  if (service) catScore[service] = (catScore[service] ?? 0) + 12;
  return { catScore, tagScore };
}

/**
 * The photos that are actually about this video: their category is named by
 * its topic, service or script. Only these go in by default — a root
 * canal video gets no photos rather than whitening ones; the clinic can still
 * pick any suggestion by hand.
 */
export function matchingBackgrounds(input: SuggestInput, library: LibraryImage[] = BACKGROUND_LIBRARY): Set<string> {
  const { catScore } = topicScores(input);
  return new Set(usable(library).filter((img) => (catScore[img.category] ?? 0) > 0).map((img) => img.id));
}

export function suggestBackgrounds(input: SuggestInput, count = 16, all: LibraryImage[] = BACKGROUND_LIBRARY): string[] {
  const library = usable(all);
  const want = Math.min(library.length, Math.max(SUGGEST_MIN, Math.min(SUGGEST_MAX, Math.round(count))));
  if (!want) return [];

  const { catScore, tagScore } = topicScores(input);

  // A small, fixed floor for the general looks so a plan that matches nothing
  // still gets a sensible, stable list.
  GENERAL_CATS.forEach((cat, i) => (catScore[cat] = (catScore[cat] ?? 0) + 0.6 - i * 0.05));

  const scored = library.map((img) => {
    const tags = img.tags.reduce((s, t) => s + Math.min(2, tagScore[t] ?? 0), 0);
    return { img, score: (catScore[img.category] ?? 0) + tags * 0.35 };
  });

  // Greedy pick with a per-category penalty: the best photos lead, but a list
  // of sixteen is not sixteen variations of one idea.
  const picked: string[] = [];
  const perCat: Record<string, number> = {};
  const pool = [...scored];
  while (picked.length < want && pool.length) {
    let best = -1;
    let bestValue = -Infinity;
    pool.forEach((s, i) => {
      const value = s.score * Math.pow(0.82, perCat[s.img.category] ?? 0);
      if (value > bestValue + 1e-9 || (Math.abs(value - bestValue) <= 1e-9 && s.img.id < pool[best].img.id)) {
        best = i;
        bestValue = value;
      }
    });
    const [s] = pool.splice(best, 1);
    picked.push(s.img.id);
    perCat[s.img.category] = (perCat[s.img.category] ?? 0) + 1;
  }
  return picked;
}


/**
 * Photos withdrawn from the library after a full-size audit (2026-12-02,
 * scripts/dentvideo-backgrounds/audit-2026-12-02.json, docs/KNOWN_MISTAKES.md
 * KM-85): AI-wrong equipment or objects (clinic-07 is an office chair under a
 * camera lens, cleaning-02's "mouth mirror" a vanity hand mirror, hygiene-04's
 * "interdental brushes" are not, implants-04 is a hardware screw), fused or
 * impossible objects (bristles fused to a cap, a shadow of brushes that are
 * not there, a ribbon growing out of toothpaste), pseudo-text, generic
 * furniture tagged as a clinic, spa pebbles, and home remedies dentists
 * advise against. Their
 * files are deleted and nothing may offer them again: not the suggestions,
 * not a default, not a clinic's pick (cleanPhotoIds), not a changed video
 * (keptPhotos). The renderer refuses them too, so a plan stored before the
 * audit never draws one (remotion/scene-plan.ts isRetiredBackground, which a
 * test keeps equal to this list).
 */
export const RETIRED_BACKGROUNDS: ReadonlySet<string> = new Set([
  "calm-03", "cleaning-02", "cleaning-09", "cleaning-12", "clinic-04", "clinic-06", "clinic-07", "clinic-14",
  "clinic-17", "hygiene-04", "hygiene-05", "hygiene-08", "implants-02", "implants-03", "implants-04", "implants-06",
  "implants-14", "implants-16", "implants-18", "kids-02", "kids-18", "rootcanal-12", "rootcanal-16", "whitening-02",
  "whitening-04", "whitening-05", "whitening-14",
]);

/** The library without retired photos, whatever library a caller passes. */
function usable(library: LibraryImage[]): LibraryImage[] {
  return library.filter((img) => !RETIRED_BACKGROUNDS.has(img.id));
}

/**
 * Photos in which a viewer recognises dentistry at a glance and nothing is
 * wrong at the size a video shows them: the treatment room, a treatment
 * chair, toothbrushes, an aligner case. This is
 * the "approved" list of the audit (audit-2026-12-02.json; a test keeps the
 * two equal): the only photos a new video starts with, and the only ones an
 * ad creative may use (KM-86). The rest of the library is mood (stones,
 * plants, light on a wall) or food, and a dentist reviewing the samples read
 * those as filler: "an apple, a bread loaf and a stone arch in the implant
 * video; a sink and towels in the tartar video; an ice-cream bowl for
 * whitening". Mood photos stay in the suggestions for a clinic to pick by
 * hand; a new video only starts with these.
 */
export const DENTAL_PHOTOS: ReadonlySet<string> = new Set([
  "aligners-02", "aligners-03", "aligners-21", "aligners-26", "aligners-29", "cleaning-21", "clinic-01", "clinic-13",
  "clinic-19", "clinic-20", "clinic-26", "hygiene-01", "hygiene-13", "hygiene-26", "hygiene-27", "hygiene-29",
  "hygiene-31", "implants-22", "implants-24", "kids-01", "kids-19", "kids-20", "kids-24", "kids-26", "rootcanal-22",
  "sensitivity-21", "sensitivity-22", "whitening-23", "whitening-24", "whitening-27",
]);

/**
 * When nothing dental matches the topic: the treatment room, toothbrushes, a
 * treatment chair, a toothbrush — in that order. clinic-01 leads: the one
 * photo that shows a whole, correct dental unit (chair, light, delivery
 * unit). Until Dec 2026 an any-topic video could open on clinic-07, an office
 * chair under a camera lens (KM-85).
 */
export const DENTAL_FALLBACK: readonly string[] = ["clinic-01", "hygiene-13", "clinic-13", "hygiene-01"];

/**
 * Dental photos that sit well behind a video on any subject: the treatment
 * room and chair, toothbrushes. The two aligner cases are one treatment's own
 * object and only go behind their own topic: an aligner case behind a
 * children's video reads as a mistake, for the same reason the mood photos
 * did. The order mixes the looks (a room, brushes, a chair…) so a run of
 * three from a rotated start is not three toothbrushes, and it starts with
 * DENTAL_FALLBACK so an unrotated list tops up exactly as the fallback does.
 * Sixteen photos (since round 2 of the library, 2026-12-02; five before): a week reuses
 * them less (week-variety.test.ts); more variety needs more approved photos, not a looser approval.
 */
export const ANY_TOPIC_PHOTOS: readonly string[] = [
  ...DENTAL_FALLBACK,
  "kids-01",
  // Round 2 (2026-12-02, 23 more approved photos): treatment rooms and chairs, and plain toothbrushes in a cup or on a tray.
  // The aligner cases, the children's, whitening and sensitivity toothbrushes stay behind their own topic.
  "clinic-19", "clinic-26", "clinic-20", "cleaning-21", "implants-22", "hygiene-26", "implants-24", "hygiene-27", "rootcanal-22", "hygiene-29", "hygiene-31",
];

/** Categories whose dental photos suit every topic: a topic owns them only when no treatment photo leads. */
const GENERAL_LOOKS = new Set(["clinic", "cleaning", "hygiene"]);

/**
 * How a week varies its photos (worker dental/week.ts produceWeek).
 *  - avoid: photos the clinic's recent videos already used (this week's and
 *    the last two weeks'). A soft preference: they go last, never out, and
 *    among them the one used longest ago comes first. That is the set's own
 *    iteration order, so a caller deletes and re-adds a photo it has just
 *    used to move it to the end.
 *  - seed: stable for one clinic and one week; decides where the run of
 *    any-topic photos starts, so two weeks with the same topics still look
 *    different.
 */
export type BackgroundOptions = { avoid?: ReadonlySet<string>; seed?: string };

/** A small stable string hash (FNV-1a, 32 bit): the same seed gives the same rotation in the browser and the worker. */
function seedHash(seed: string): number {
  let h = 0x811c9dc5;
  for (const ch of seed) {
    h ^= ch.codePointAt(0) ?? 0;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * The photos a new video starts with, from a ranked list of on-topic
 * suggestions: only recognisably dental ones (see DENTAL_PHOTOS), the
 * topic's own first, topped up with general dental photos so a video is
 * never only text on a gradient. Three for a short video, four from 45
 * seconds, so each photo holds for roughly ten to fifteen seconds.
 *
 * The web live preview calls this with the same ranked list the worker
 * builds (suggestBackgrounds filtered by matchingBackgrounds), so the
 * preview shows the photos a real week would get. Before Nov 2026 it was
 * the top three suggestions, mood and food photos included.
 *
 * With `opts` (a week of videos, see BackgroundOptions) the candidates are,
 * in order: the on-topic dental photos not avoided; then the any-topic
 * dental photos not avoided, rotated by the seed; then the avoided ones, the
 * least recently used first. Whatever that gives, a topic with photos of its
 * own (aligners: the two aligner cases; brushing: the toothbrushes; children:
 * the children's toothbrushes) opens on one of them, the least recently used
 * when all are avoided. Implant and whitening videos have none since the
 * audit (KM-85) and open on a general dental photo. Without `opts` the result is exactly
 * what it was before weeks were varied: one fixed list per topic, so a
 * clinic's weeks kept showing the same few photos.
 */
export function defaultBackgrounds(
  suggested: string[],
  totalSeconds = 30,
  library: LibraryImage[] = BACKGROUND_LIBRARY,
  opts?: BackgroundOptions,
): string[] {
  const n = totalSeconds >= 45 ? 4 : 3;
  const known = new Set(usable(library).map((i) => i.id));
  const onTopic = suggested.filter((s) => DENTAL_PHOTOS.has(s));
  const take = (candidates: string[], out: string[] = []) => {
    for (const id of candidates) {
      if (out.length >= n) break;
      if (known.has(id) && !out.includes(id)) out.push(id);
    }
    return out;
  };
  if (!opts) return take([...onTopic, ...DENTAL_FALLBACK]);

  const avoid = opts.avoid ?? new Set<string>();
  const free = (id: string) => !avoid.has(id);
  const shift = opts.seed ? seedHash(opts.seed) % ANY_TOPIC_PHOTOS.length : 0;
  const anyTopic = [...ANY_TOPIC_PHOTOS.slice(shift), ...ANY_TOPIC_PHOTOS.slice(0, shift)];
  const candidates = new Set([...onTopic, ...anyTopic]);
  // Least recently used first: the order the caller put them in the set.
  const avoided = [...avoid].filter((id) => candidates.has(id));
  const out = take([...onTopic.filter(free), ...anyTopic.filter(free), ...avoided, ...DENTAL_FALLBACK]);

  // The topic's own photos: the dental photos whose category leads the
  // ranking, a treatment's (aligner, children) before the general looks when
  // a treatment photo is the first dental photo of the ranking. "Coffee
  // stains aligners" ranks food and aligner photos first, so its own photos
  // are the aligner cases, not a toothbrush further down; a brushing video's
  // are the toothbrushes, even when a weak match pulls a treatment into the
  // top four: an English "kinder to your gums" hits the German stem "kinder"
  // (children), and with three toothbrush photos left after the audit
  // (KM-85) the children's toothbrushes reached the top four and opened an
  // adult's brushing video.
  const categoryOf = new Map(library.map((i) => [i.id, i.category]));
  const isGeneral = (id: string) => GENERAL_LOOKS.has(categoryOf.get(id) ?? "");
  const leading = new Set(suggested.slice(0, 4).map((id) => categoryOf.get(id) ?? ""));
  const inLeading = onTopic.filter((id) => known.has(id) && leading.has(categoryOf.get(id) ?? ""));
  const firstDental = onTopic.find((id) => known.has(id));
  const treatment = firstDental && !isGeneral(firstDental) ? inLeading.filter((id) => !isGeneral(id)) : [];
  const general = inLeading.filter(isGeneral);
  const own = treatment.length ? treatment : general.length ? general : inLeading;
  if (!own.length) return out;
  // It leads, so the hook already shows what the video is about.
  const anchor = out.find((id) => own.includes(id)) ?? own.find(free) ?? avoided.find((id) => own.includes(id)) ?? own[0];
  return [anchor, ...out.filter((id) => id !== anchor)].slice(0, n);
}

/**
 * The photos a new video starts with (worker dental/week.ts): the ranked
 * on-topic suggestions through defaultBackgrounds. Deterministic; `opts`
 * varies a week (see defaultBackgrounds).
 */
export function startingBackgrounds(input: SuggestInput, totalSeconds = 30, library: LibraryImage[] = BACKGROUND_LIBRARY, opts?: BackgroundOptions): string[] {
  const relevant = matchingBackgrounds(input, library);
  return defaultBackgrounds(suggestBackgrounds(input, undefined, library).filter((id) => relevant.has(id)), totalSeconds, library, opts);
}
