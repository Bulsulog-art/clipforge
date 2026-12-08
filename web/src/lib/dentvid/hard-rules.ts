// GENERATED from worker/src/dental/hard-rules.ts by scripts/sync-hard-rules.mjs — do not edit here.
// Edit the worker file and re-run the script; web/src/lib/dentvid/hard-rules.sync.test.ts checks they match.
/**
 * The deterministic hard rules of the compliance agent (compliance.ts):
 * phrases that are risky in health advertising in essentially every market,
 * in every language DentVideo writes.
 *
 * Pure and dependency-free on purpose: scripts/sync-hard-rules.mjs mirrors
 * this file into web/src/lib/dentvid/hard-rules.ts, where the free public
 * checker (dentvideo.com/ad-checker) runs the very same patterns in the
 * visitor's browser. Edit it here, then run `node scripts/sync-hard-rules.mjs`;
 * web/src/lib/dentvid/hard-rules.sync.test.ts fails the web tests on drift,
 * and both sides run the same golden cases (fixtures/hard-rules-golden.json).
 *
 * No imports, no Node or browser APIs.
 */

export type RuleId =
  | "guarantee"
  | "absolute"
  | "superlative"
  | "price"
  | "before_after"
  | "testimonial"
  | "cure"
  | "fear";

export type Rule = { id: RuleId; why: string; patterns: RegExp[] };

// \b only knows ASCII letters, so every pattern uses explicit Unicode
// letter boundaries — the same helper works for English, Turkish, German,
// Spanish, French, Portuguese, Italian, Polish and Arabic.
const L = "[\\p{L}\\p{N}]";
const w = (s: string) => new RegExp(`(?<!${L})(?:${s})(?!${L})`, "iu");
// Japanese has no spaces, so there are no word boundaries to look for: a
// pattern matches wherever it occurs, and is written narrowly enough for that
// ("永久(?!歯)" — 永久歯 are adult teeth, not a promise).
const j = (s: string) => new RegExp(s, "u");
// Arabic attaches "and/with/for/the" to the front of a word (والأفضل, بالمجان).
const AR_PREFIX = "(?:[وفبلك]|ال|وال|بال|لل|فال|كال)?";
const a = (s: string) => w(`${AR_PREFIX}(?:${s})`);

// "Permanent teeth" (adult teeth) is a dental term, not a promise. Every
// language's version of it is excluded from the "permanent" rule, or every
// children's-dentistry video would be rejected.
// Likewise the permanent filling/crown/restoration that replaces a temporary
// one after a root canal (seen live: "kalıcı dolgu" rejected three times).
const NOT_TEETH = "(?!\\s+(teeth|tooth|dişler\\p{L}*|diş(?!\\p{L})|zähne|zahn|dientes|dents|dentes|denti|molar\\p{L}*|filling\\p{L}*|crown\\p{L}*|restoration\\p{L}*|dolgu\\p{L}*|kron\\p{L}*|restorasyon\\p{L}*|füllung\\p{L}*|krone\\p{L}*|versorgung\\p{L}*))";

// …and in Spanish, French, Portuguese and Italian the adjective follows the
// noun ("dientes permanentes"), so the exclusion has to look behind as well.
const AFTER_TEETH = "(?<!(dientes|dents|dentes|denti|molares|molaires|empaste|obturación|obturation|restauración|restauração|restauro|otturazione|corona|couronne|coroa)\\s+)";

// What a superlative has to be about to count as an advertising claim.
const CLINIC_NOUNS = {
  en: "dentists?|dental (clinic|practice|office|care|team)|clinic|practice|team|doctors?|prices?|deals?|smiles?|treatments?|care|service",
  tr: "klini\\p{L}*|diş klini\\p{L}*|diş hekim\\p{L}*|diş merkez\\p{L}*|ağız ve diş\\p{L}*|merkez\\p{L}*|doktor\\p{L}*|hekim\\p{L}*|uzman\\p{L}*|fiyat\\p{L}*|tedavi\\p{L}*|hizmet\\p{L}*|ekip\\p{L}*|implant\\p{L}*",
  de: "zahnarzt\\p{L}*|zahnärzt\\p{L}*|praxis|klinik|zahnklinik\\p{L}*|zahnzentrum|team|preis\\p{L}*|behandlung\\p{L}*|implantat\\p{L}*|lächeln",
  es: "dentistas?|odontólog[oa]s?|clínicas?|consultas?|equipos?|precios?|tratamientos?|implantes?|especialistas?|sonrisas?",
  fr: "dentistes?|cliniques?|cabinets?|équipes?|prix|traitements?|sourires?",
  pt: "dentistas?|clínicas?|consultórios?|equipes?|preços?|tratamentos?|sorrisos?",
  it: "dentist[ia]|clinic[ah]e?|studi?o?|team|prezz[oi]|trattament[oi]|sorris[oi]",
  pl: "dentyst\\p{L}*|stomatolog\\p{L}*|gabinet\\p{L}*|klinik\\p{L}*|lekarz\\p{L}*|zesp[oó]\\p{L}*|cen\\p{L}*|leczeni\\p{L}*|zabieg\\p{L}*|uśmiech\\p{L}*|opiek\\p{L}*",
  ar: "(?:ال)?(?:عياد\\p{L}*|طبيب\\p{L}*|أطباء|دكتور\\p{L}*|مركز|مجمع|علاج\\p{L}*|أسعار|سعر|خدم\\p{L}*|فريق|ابتسام\\p{L}*)",
  ja: "歯科|歯医者|クリニック|医院|治療|技術|医師|ドクター|先生|設備|結果|サービス|価格",
};
const CITYISH = "\\p{Lu}\\p{L}+";
// The clinic itself, for "top …" and "leading …" in English. "Practices" followed by
// "for/to/of" are habits ("top practices for healthy gums"), not a dental practice.
const CLINIC_PLACE_EN = "dentists?|clinics?|practices?(?!\\s+(for|to|of)(?![\\p{L}]))|dental (clinic|practice|office)s?";
// The word after "leading" that makes it a verb or a cause, not a claim about the clinic.
const NOT_A_CLINIC_WORD_EN =
  "your|my|our|their|his|her|its|many|most|some|all|every|more|other|these|those|a|an|the|to|causes?|reasons?|problems?|issues?|concerns?|factors?|risks?|signs?|sources?|contributors?";

// "Does not guarantee whiter teeth" is the honest version of a claim, not a
// guarantee. Hard rules cannot read sentences, but they can see a negation
// right before the word.
const NEGATED = "(?<!(no|not|n't|never|cannot|can't|nicht|kein\\p{L}*|ne|n'|não|non|nunca|jamais|mai|nie|لا|لن|ليس|ليست|غير)\\s+)";
// English only: a negation up to three words back ("won't give you your perfect smile").
const NEGATED_NEAR_EN = "(?<!((?<![\\p{L}])(no|not|never|cannot)|n['’]t)(\\s+[\\p{L}'’]+){0,3}\\s+)";
// …and a negation right after the phrase ("Your perfect smile does not need to be bright white").
const NEGATED_AFTER_EN = "(?!\\s+(does not|doesn['’]?t|is not|isn['’]?t|need not|needn['’]?t|will not|won['’]?t|cannot|can['’]?t|may not|might not)(?![\\p{L}]))";

/**
 * The words a writer must not reach for, by language — told to the writers
 * up front so a rewrite is not spent learning them from the reviewer.
 * (Baseline eval: most script rewrites were "prevents"/"önler"/"dauerhaft".)
 */
export const AVOID_WORDS: Record<string, string> = {
  // Claim shapes, not bare words: "a leading cause of tooth loss" is good education.
  en: "prevents, stops (say \"can help prevent\"), permanent, painless, pain-free, \"no pain, no fuss\", \"get the perfect smile\", guaranteed, risk-free, forever, lifetime, best, #1, top dentist, leading clinic, leading dentist, award-winning, 5-star, our happy patients, before-and-after results, cures, 100%",
  // Tanıtım Yönetmeliği, RG 12.11.2025 no. 33075 — see locale.ts marketRules("TR").
  tr: "önler, engeller (\"önlemeye yardımcı olabilir\" deyin), kalıcı, acısız, ağrısız, garanti, garantili, ömür boyu, yan etkisiz, en iyi, ilk ve tek, lider, bir numara, en uygun fiyat, diğer kliniklerden farklı, kesin sonuç, öncesi-sonrası sonuçları, hasta yorumları, teşekkür mesajları, tamamen iyileştirir, indirim, kampanya, taksit, hediye, ücretsiz, %100",
  // HWG §§ 3, 7, 11; ZÄG § 35 (AT); Art. 40 MedBG (CH) — see locale.ts.
  de: "verhindert (\"kann helfen vorzubeugen\"), dauerhaft, schmerzfrei, schmerzlos, garantiert, Erfolgsgarantie, risikofrei, ohne Risiko, ohne Nebenwirkungen, für immer, lebenslang, beste, führend, Nr. 1, Vorher-Nachher, Patientenstimmen, Erfahrungsberichte, heilt, Rabatt, Gutschein, Gewinnspiel, kostenlos, 100 %",
  // RD 1907/1996 (ES); Reglamento LGS en Materia de Publicidad (MX) — see locale.ts.
  es: "previene (\"puede ayudar a prevenir\"), permanente, sin dolor, garantizado, resultados asegurados, sin riesgo, sin efectos secundarios, resultados inmediatos, resultado definitivo, para siempre, de por vida, el mejor, número uno, líderes, resultados de antes y después, testimonios, famosos, cura, descuento, promoción, 2x1, meses sin intereses, gratis, 100 %",
  fr: "prévient (\"peut aider à prévenir\"), permanent, sans douleur, garanti, sans risque, pour toujours, à vie, le meilleur, avant/après, guérit, 100 %",
  pt: "previne (\"pode ajudar a prevenir\"), permanente, sem dor, garantido, sem risco, para sempre, vitalício, o melhor, antes e depois, cura, 100%",
  it: "previene (\"può aiutare a prevenire\"), permanente, senza dolore, garantito, senza rischi, per sempre, a vita, il migliore, prima e dopo, guarisce, 100%",
  // Kodeks Etyki Lekarskiej 2025 art. 71 — see docs/MARKETS.md.
  pl: "zapobiega (\"może pomóc zapobiegać\"), trwale, na zawsze, dożywotnio, bezbolesny, bez bólu, gwarancja, gwarantowany, bez ryzyka, najlepszy, nr 1, przed i po (efekty), wyleczy całkowicie, rabat, promocja, za darmo, 100%",
  // DHA Standards for Medical Advertisement Content on Social Media name
  // "the best", "100%", "no side effects" and "immediate results" outright.
  ar: "يمنع/يقي من (قولوا \"قد يساعد على الوقاية من\")، دائم، مدى الحياة، بدون ألم، مضمون، ضمان، بدون مخاطر، بدون آثار جانبية، نتائج فورية، الأفضل، رقم 1، قبل وبعد (النتائج)، يشفي، علاج نهائي، خصم، عرض، مجاناً، 100%",
  // MHLW 医療広告ガイドライン: 比較優良・誇大広告, 体験談, ビフォーアフター.
  ja: "防ぎます（「防ぐのに役立ちます」と言う）、絶対、必ず、確実に、無痛、痛くない治療、永久（永久歯は可）、一生もの、保証、リスクなし、副作用なし、最高、日本一、No.1、地域一番、最先端、ビフォーアフター、症例写真、体験談、患者様の声、口コミ、完治、割引、キャンペーン、モニター募集、無料、100％",
};

export const HARD_RULES: Rule[] = [
  {
    id: "guarantee",
    why: "Results cannot be guaranteed in healthcare.",
    patterns: [
      w(`${NEGATED}(guarantee[ds]?|risk[- ]free)`),
      // tr de fr pt it es; Turkish negates after the verb ("garanti etmez").
      w(`${NEGATED}(garanti\\p{L}*|garantía|garanzia|garantia)(?!\\s+(etmez|edilemez|vermez))|risksiz`),
      w("sin riesgos?|sans risque|sem risco|senza rischi|risikofrei"),
      // "Others don't guarantee it, but we do": the negation is the setup, not a hedge.
      w("(ama|fakat|ancak|oysa) biz(im)? (veririz|veriyoruz|garanti\\p{L}*|sağlarız)|diyenlere inat"),
      // Launch markets (locale.ts marketRules TR/DE/AT/CH/ES/MX): § 3 HWG
      // (success presented as certain), RD 1907/1996 and the Mexican
      // Reglamento de Publicidad (no guaranteed results).
      w(`${NEGATED}(\\p{L}+garantie\\p{L}*|ohne (jedes |jegliches )?risiko|risikolos\\p{L}*)`),
      w(`${NEGATED}(?<!no (hay|existen?)\\s+)(resultados? asegurados?|éxito asegurado|éxito garantizado)`),
      w(`${NEGATED}(gwarant\\p{L}*|gwarancj\\p{L}*)|bez (żadnego )?ryzyka`),
      a(`${NEGATED}(مضمون\\p{L}*|ضمان\\p{L}*|نضمن|يضمن|تضمن)|(بدون|بلا|دون) (أي )?مخاطر|خال\\p{M}*\\s+من المخاطر`),
      // 保証できません (cannot guarantee) is the honest version.
      j("保証(?!(は|が|を)?(でき|いたしかね|しかね|致しかね|されません|しません))|リスク(なし|ゼロ|がない|はない|はありません)|副作用(なし|ゼロ|がない|はない|はありません|の心配(は|が)?(ない|ありません))"),
    ],
  },
  {
    id: "absolute",
    why: "Absolute claims (painless, 100%, permanent, forever) overpromise outcomes.",
    patterns: [
      /(100|１００|١٠٠)\s?[%％٪]/,
      // Turkish writes the sign first ("%100", "% 100") or the words ("yüzde yüz").
      /[%％٪]\s?(100|１００|١٠٠)(?![\d０-９٠-٩])/,
      w("yüzde (yüz|100)|ömürlük|hayat boyu|kesin çözüm\\p{L}*|(ağrı|acı) (yok|olmaz|hissetmezsiniz)(?!\\s*(mu|mı|ise|diye|da|de)(?![\\p{L}]))(?!\\s?\\?)"),
      w("painless|pain[- ]free|acısız|ağrısız|schmerzfrei\\p{L}*|schmerzlos\\p{L}*|sin dolor|indoloro|sans douleur|indolore|sem dor|indolor|senza dolore"),
      // "Nicht dauerhaft empfindlich" (not permanently sensitive) is the honest hedge.
      w(`${NEGATED}${AFTER_TEETH}(permanent(ly)?|kalıcı|dauerhaft\\p{L}*|bleibend\\p{L}*|permanente[s]?)${NOT_TEETH}`),
      w("forever|lifetime|ömür boyu|für immer|lebenslang|para siempre|de por vida|pour toujours|à vie|para sempre|vitalíci\\p{L}*|per sempre|a vita"),
      w("kesin(likle)? sonuç"),
      // "No side effects" / "instant results" / "definitive result" in the
      // launch markets' languages. "Empaste definitivo" / "corona definitiva"
      // (the permanent filling or crown) are dental terms and do not match.
      w(`${NEGATED}(yan etkisiz|yan etkisi (yok|olmayan|bulunmayan)|ohne nebenwirkungen|keine nebenwirkungen|sin efectos (secundarios|adversos)|sofortige\\p{L}* ergebnis\\p{L}*|resultados? inmediatos?|resultados? definitivos?|solución definitiva|para toda la vida|anında sonuç\\p{L}*)`),
      w("bezbolesn\\p{L}*|bez (żadnego )?bólu|na zawsze|dożywotn\\p{L}*|na całe życie|na stałe"),
      w(`${NEGATED}(?<!(wypełnienie|uzupełnienie|odbudowa|korona|plomba)\\s+)(trwał[aey]|trwale)(?!\\s+(wypełnieni|uzupełnieni|odbudow|koron|plomb)\\p{L}*)`),
      a("(بدون|بلا|دون) (أي )?ألم|غير مؤلم\\p{L}*|مدى الحياة|مدى العمر|طوال العمر|(إلى|الى) الأبد|للأبد|نتائج فورية|نتيجة فورية|(بدون|بلا|دون) (أي )?آثار جانبية|لا (توجد|يوجد) (أي )?آثار جانبية"),
      // "Permanent" (دائم) follows its noun in Arabic; the permanent teeth,
      // filling, crown or restoration are dental terms, not promises. The
      // adverb دائماً ("always") is a different word and never matches.
      w(`(?<!(أسنان|الأسنان|حشوة|الحشوة|حشوات|الحشوات|تاج|التاج|تركيبة|التركيبة|ضرس|الضرس|أضراس|الأضراس|ترميم|الترميم)\\s+)${AR_PREFIX}(دائم|دائمة)`),
      j("無痛|痛くない(治療|です(?!か)|ので|から)|痛みのない治療|痛みゼロ|永久(?!歯)|一生(もの|モノ|使え|持ち|持つ)|絶対(に)?(安全|治|痛|大丈夫|効果|成功|白く|きれい|綺麗|安心)|必ず(治|白く|効果|改善|成功|きれい|綺麗)|確実(に|な)(治|効果|白く|改善|結果)|防ぎます|防止します"),
      // The bare verb promises the outcome; the hedged form ("helps prevent",
      // "önlemeye yardımcı olur", "ayuda a prevenir") uses another form of the
      // word and passes. Seen live: "diş eti hastalıklarını önler".
      w("prevents|önler|verhindert|previene|prévient|previne|zapobiega|zapobiegają"),
      a("(يقي|تقي) من|(يمنع|تمنع) (\\p{L}+ )?(التسوس|تسوس|أمراض|مرض|التهاب|النزيف|نزيف|الجير|البلاك|الرائحة|رائحة)"),
      // English ad promises about pain and the perfect smile, as US and UK clinic sites write them
      // ("No pain, no fuss", "completely pain free", "Get the perfect smile"). Promise shapes only:
      // a bare "no pain" is good education ("gum disease often causes no pain in its early stages",
      // "no pain doesn't mean no problem"), and these rules also gate the video scripts.
      // "Zero pain" as a promise; not a pain scale ("on a scale from zero to ten, zero pain means…")
      // and not "zero pain doesn't mean zero problems".
      w(`(?<!(?<![\\p{L}])(scale|between|out of)(?![\\p{L}])[^.!?\\n]{0,30})zero pain(?!\\s+(does not|doesn['’]?t|is not|isn['’]?t|means?)(?![\\p{L}]))|no pain,? no (fuss|stress|needles?|drills?)|(totally|completely|100%) pain[- ]?free`),
      // "Your perfect smile" alone is not a promise ("wear your retainer to protect your perfect smile");
      // it is one when it starts, awaits or is one visit away.
      w(`${NEGATED_NEAR_EN}(get|achieve|create|deliver|design|unlock|reveal|give you|gives you|book) (a |the |your |that )?perfect smiles?${NEGATED_AFTER_EN}|${NEGATED_NEAR_EN}your perfect smiles? ((starts|begins) (here|today|now|with us)|awaits|is (just |only )?(here|waiting|(one|a|\\d+) (visit|appointment|step|call|click)s? away))|perfect smiles? (for (life|everyone|every patient)|every time|in (one|a single|\\d+) (days?|visits?|appointments?|weeks?))`),
    ],
  },
  {
    id: "superlative",
    why: "Unverifiable superlatives and comparisons with other clinics are restricted.",
    // Only superlatives ABOUT the clinic, its people, its prices or its
    // results. "Ask your dentist for the best approach" / "en iyi şekilde"
    // are ordinary language and were rejecting good videos.
    patterns: [
      w(`(the )?best (${CLINIC_NOUNS.en})|best in (town|the city|${CITYISH})|#\\s?1|number one|top[- ]rated|cheapest`),
      // Awards, votes, "top" and "leading" about the clinic, as US and UK sites write them. A
      // clinic noun is required: "a leading cause of tooth loss" and "top teeth" are not claims,
      // and "top practices for healthy gums" (habits) is not about a practice.
      // "Leading" as a verb ("…, leading your dentist to recommend a root canal", "leading dentists to
      // warn parents") or about a problem ("the leading problem dentists see") is not a claim either.
      w(`award[- ]winning|voted (the )?(best|top|#\\s?1|number one)( (${CLINIC_NOUNS.en}))?|top (${CLINIC_PLACE_EN})|(the )?leading (?!(${NOT_A_CLINIC_WORD_EN})\\s)(\\p{L}+ )?(${CLINIC_PLACE_EN}|dental team)(?!\\s+to(?![\\p{L}]))`),
      w(`en iyi (${CLINIC_NOUNS.tr})|(bir|1) numara|en ucuz|eniyi\\p{L}*|\\p{L}+['’]n?[ıiuü]n en iyisi|(şehrin|ilçenin|bölgenin|semtin) en iyisi`),
      // Tanıtım Yönetmeliği (RG 33075): superiority, firsts, comparison with
      // other clinics.
      w(`ilk ve tek|tek adres\\p{L}*|lider (klini\\p{L}*|diş\\p{L}*|kurum\\p{L}*|merkez\\p{L}*|marka\\p{L}*)|(türkiye|bölge|şehr|ilç)(\\p{L}|['’])*\\s+(lider\\p{L}*|bir numara\\p{L}*|en iyi\\p{L}*)|en uygun fiyat\\p{L}*|en kaliteli|diğer klinikler(den|e göre)|rakipsiz`),
      w(`beste\\p{L}* (${CLINIC_NOUNS.de})|nr\\.?\\s?1|günstigste\\p{L}*`),
      // Berufsordnung / § 21 MBO-Z: anpreisende or vergleichende Werbung.
      w(`marktführ\\p{L}*|führende\\p{L}* (${CLINIC_NOUNS.de})|nummer (eins|1)|besser als (andere|jede|alle)\\p{L}*|günstiger als (andere|jede|alle)\\p{L}*`),
      w(`(el|la|los|las) mejor(es)? (${CLINIC_NOUNS.es})|más barat\\p{L}*`),
      // RD 1907/1996, Código de Ética y Deontología Dental, Reglamento LGS (MX).
      w(`número uno|n[º°]\\s?1|líder(es)? en (${CLINIC_NOUNS.es}|implant\\p{L}*|ortodoncia|estética\\p{L}*|odontolog\\p{L}*|el sector|el país|españa|méxico)|mejor(es)? que (otr[oa]s|cualquier)\\p{L}*|(la|el) únic[oa] (clínica|dentista|consulta)`),
      w(`(le|la|les) meilleur\\p{L}* (${CLINIC_NOUNS.fr})|moins cher`),
      w(`(o|a|os|as) melhor(es)? (${CLINIC_NOUNS.pt})|mais barat\\p{L}*`),
      w(`(il|la|i|le) miglior\\p{L}* (${CLINIC_NOUNS.it})|più economic\\p{L}*`),
      w(`najlepsz\\p{L}* (${CLINIC_NOUNS.pl})|najlepsz\\p{L}* w (mieście|${CITYISH})|numer jeden|najtańsz\\p{L}*|najniższ\\p{L}* cen\\p{L}*`),
      a(`(أفضل|أحسن|أمهر|أشهر) ${CLINIC_NOUNS.ar}|${CLINIC_NOUNS.ar} (الأفضل|الأحسن|الأمهر|الأرخص|الأول(ى)?)|رقم\\s?(1|١|واحد)|الأرخص|أرخص`),
      j(`日本一|県内一|市内一|府内一|都内一|区内一|地域一|業界一|No\\.?\\s?1|NO\\.?\\s?1|ナンバーワン|最高の(${CLINIC_NOUNS.ja})|最先端の(${CLINIC_NOUNS.ja})|最新鋭|一番(人気|安い|の(${CLINIC_NOUNS.ja}))|最安|格安|どこよりも`),
    ],
  },
  {
    id: "price",
    why: "Prices, discounts and promotions in health advertising are banned or restricted in many markets.",
    patterns: [
      w("discount(s|ed)?|\\d+\\s?% off|free (consultation|check-?up|whitening)|special offer|limited time"),
      // The whole amount, not one digit of it ("15.000 TL", not "0 TL"): a match starts at the
      // leftmost place it can, so letting the number run on makes it start at its first digit.
      /[$€£₺¥￥]\s?\d(?:[\d.,]*\d)?/,
      /\d(?:[\d.,]*\d)?\s?(usd|eur|gbp|tl|try|lira|€|₺|£|\$|zł|pln|aed|sar|jpy)(?![\p{L}])/iu,
      /[\d٠-٩](?:[\d٠-٩.,٬]*[\d٠-٩])?\s?(درهم|ريال|دينار|ر\.س|د\.إ)|(درهم|ريال) ?[\d٠-٩](?:[\d٠-٩.,٬]*[\d٠-٩])?/u,
      /\d[\d,，]*\s?円/u,
      w("indirim\\p{L}*|kampanya\\p{L}*|ücretsiz (ilk )?muayene\\p{L}*|muayene(miz)? (ücretsiz|bedava)\\p{L}*|uygun fiyat(?!lı bir alışkanlık)\\p{L}*|fırsat\\p{L}*"),
      // RG 33075: no ücret, indirim, kampanya, taksit or gifts.
      w("taksit\\p{L}*|hediye\\p{L}*|promosyon\\p{L}*|ücretsiz (kontrol|danışma|konsültasyon|beyazlatma|diş taşı)\\p{L}*|bedava|sınırlı süre\\p{L}*"),
      w("rabatt\\p{L}*|sonderangebot\\p{L}*|aktionspreis\\p{L}*|kostenlose (beratung|untersuchung|zahnreinigung)"),
      // § 7 HWG: Werbegaben, Gutscheine, Preisnachlässe; Gewinnspiele.
      w("gutschein\\p{L}*|gewinnspiel\\p{L}*|verlosung\\p{L}*|preisnachlass\\p{L}*|nur (noch )?(diesen|diese|im) (monat|woche)|kostenlos\\p{L}* (erstberatung|kontrolle|prophylaxe|bleaching|aufhellung)|\\d+\\s?%\\s?(günstiger|rabatt)"),
      w("descuento\\p{L}*|oferta especial|promoci[oó]n\\p{L}*|gratis"),
      // Spain and Mexico: draws, coupons and financing hooks ("meses sin intereses", "2x1").
      w("sorteo\\p{L}*|cup[oó]n\\p{L}*|meses sin intereses|2\\s?x\\s?1|precio especial|financiación (al )?0\\s?%|por tiempo limitado|(solo|sólo) (este|por este|durante este) mes"),
      /\d(?:[\d.,]*\d)?\s?(mxn|pesos)(?![\p{L}])/iu,
      // "Promo", "promotion(s)", "promotional", French "promotionnel(le)". Not the verb ("promote",
      // "promotes", "promoted", "promoting" are other words), and not German "Promotion", the
      // doctorate ("nach seiner Promotion", "Promotion in Zahnmedizin", "Promotion an der Uni").
      w(`réduction\\p{L}*|promos?|(?<!(seiner|ihrer|meiner|seine|ihre|meine|der|die|zur|nach|vor|mit|abgeschlossene\\p{L}*)\\s)promotion(s|al|nel\\p{L}*)?(?!\\s+(in|im|an|am|zum|zur|über|bei|bei|summa|magna|cum)(?!${L}))|offre spéciale|gratuit\\p{L}*`),
      w("desconto\\p{L}*|promoção|oferta especial|grátis"),
      w("scont\\p{L}*|offerta speciale|promozion\\p{L}*"),
      w("rabat\\p{L}*|zniżk\\p{L}*|promocj\\p{L}*|promocyjn\\p{L}*|gratis|za darmo|bezpłatn\\p{L}* (konsultacj|wizyt|przegląd|badani|wybielani)\\p{L}*|oferta specjalna"),
      a("خصم\\p{L}*|خصومات|تخفيض\\p{L}*|عرض خاص|عروض\\p{L}*|مجان\\p{L}*|لفترة محدودة|سعر خاص"),
      j("割引|値引|半額|キャンペーン|モニター募集|ポイント還元|無料(カウンセリング|相談|検診|診断|体験|ホワイトニング)|初回無料|特別価格|お得"),
    ],
  },
  {
    id: "before_after",
    why: "Before/after results imply an outcome every patient will get.",
    patterns: [
      // Only results ("before and after photos", "el antes y después"), not
      // time: "brush before and after meals" / "antes y después de comer"
      // was rejecting good aftercare advice.
      w("before (and|&) after(?!\\s+(meals?|eating|food|each|every|you|your|brushing|bed|sleep))|before/after"),
      w("(?<!(yemek|yemekler|yemeklerden|fırçalama)\\s)öncesi\\s?(ve |[-/&]\\s?)?sonrası"),
      // "Vorher-Nachher", "Vorher/Nachher-Bilder", "vorher & nachher" (§ 11 HWG);
      // "putzen Sie vorher und nachher gründlich" is an instruction, not a result.
      w("vorher\\s?[-/&]?\\s?nachher|vorher und nachher(?!\\s+(gründlich|sorgfältig|gut|putzen|reinigen|spülen|essen|trinken|jede\\p{L}*|de[mnr]|die|das|ihre|ihr|zähne|mund))"),
      w("antes y después(?!\\s+de (comer|cada comida|las comidas|cepillar\\p{L}*|usar\\p{L}*|lavar\\p{L}*|dormir|beber))"),
      w("antes e depois(?!\\s+(de comer|das refeições|de cada refeição|de escovar|de dormir|de beber))"),
      w("avant[- /]?(et )?après(?!\\s+(les repas|chaque repas|le repas|de manger|le brossage|de dormir|de boire))"),
      w("prima e dopo(?!\\s+(i pasti|ogni pasto|il pasto|di mangiare|aver mangiato|di dormire|di bere))"),
      // "Przed i po zabiegu" / "قبل وبعد الأكل" are instructions, not results.
      w("przed i po(?!\\s+(jedzeniu|posiłku|posiłkach|myciu|szczotkowaniu|zabiegu|śnie|piciu|każdym))"),
      a("قبل\\s+و\\s*بعد(?!\\s+(الأكل|الطعام|الوجبات|الوجبة|وجبة|تناول|تنظيف|التنظيف|النوم|الشرب|استخدام|كل|العلاج|الإجراء))"),
      // 治療前後の注意 (care before and after treatment) is aftercare; only photos/comparisons are results.
      j("ビフォー.?アフター|術前術後(の)?(写真|比較|画像|変化)?|(治療|施術)前後の(写真|比較|画像|変化)|症例写真"),
    ],
  },
  {
    id: "testimonial",
    why: "Patient testimonials, reviews and celebrity endorsements are restricted in health advertising in several markets.",
    patterns: [
      // Star ratings, reviews and satisfied patients, as US and UK clinic sites write them
      // ("rated 5 stars", "five-star Google reviews", "our happy patients", "patients love us").
      // Tied to the clinic or to a rating: a brushing chart's "five stars by Friday" or "five-star
      // sticker", "read patient reviews when you choose a dentist" and "happy patients keep their
      // check-ups" are not claims.
      w(
        "our patients? (say|said|love)|(our|real|genuine|verified|\\d[\\d.,]*\\+?) ((5|five)[- ]star )?(google|patient) reviews" +
          "|(5|five)[- ]star (google |patient )?reviews|(5|five)[- ]star(?!s)(?!\\s+(stickers?|charts?|habits?|routines?|brush\\p{L}*|rewards?|days?|nights?|weeks?)(?![\\p{L}]))|rated (\\d([.,]\\d)?|five)[- ]stars?" +
          "|(5|five) stars? (on|from|by|in|across) (our |happy |satisfied )*(google|yelp|facebook|trustpilot|doctify|reviews?|patients)" +
          "|(our|so many|thousands of|hundreds of|\\d[\\d.,]*\\+?) (happy|satisfied) patients|(happy|satisfied) patients (say|said|recommend|agree|love|trust|rate|choose)" +
          "|patients love (us|our|coming)|testimonials?",
      ),
      // Türkiye: a patient's satisfaction as a claim (RG 33075 md. 5/1-e).
      w("hasta(mız|larımız) (çok )?(memnun|mutlu)\\p{L}*|memnun (kalan )?hasta(mız|larımız)"),
      w("hastalarımız (diyor|anlatıyor)"),
      // RG 33075: patients' thank-you and satisfaction statements.
      w("hasta yorum\\p{L}*|hastalarımızın (yorum|teşekkür|deneyim)\\p{L}*|teşekkür mesaj\\p{L}*|memnun hasta\\p{L}*|hasta memnuniyet\\p{L}*"),
      // …and the same claims in plain sentences ("Hastalarımız çok memnun.", seen
      // marked clean on the TR checker): "our patients" plus satisfied or happy
      // within a few words, patients thanking us ("hastalarımıza teşekkür ederiz"
      // is the clinic thanking, not a patient statement), satisfaction rates, happy/thankful patients.
      // Only "hastalarımız" (our patients) is tied to a following word: "Bazı
      // hastalar protezinden memnun olmayabilir" is education, not a claim, and
      // "memnuniyetle yanıtlarız" (gladly) is ordinary language.
      w("hastalarımız\\p{L}*(\\s+[\\p{L}\\p{N}%'’]+){0,3}?\\s+(memnun|mutlu)\\p{L}*|hastalarımız(dan|ın)?(\\s+\\p{L}+){0,2}?\\s+teşekkür\\p{L}*|memnun (kalan |ayrılan )hasta\\p{L}*|mutlu hasta\\p{L}*|teşekkür eden (tüm |bütün |birçok |pek çok )?hasta\\p{L}*|hastalar\\p{L}*\\s+(%\\s?|yüzde\\s)\\d+['’]?\\p{L}*\\s+(\\p{L}+\\s+)?memnun\\p{L}*|(%\\s?|yüzde\\s)\\d+['’]?\\p{L}*\\s+(hasta\\p{L}*\\s+)?memnuniyet\\p{L}*|memnuniyet oran\\p{L}*|hasta (görüş|hikâye|hikaye)\\p{L}*|hastalarımızın (görüş|hikâye|hikaye|memnuniyet)\\p{L}*"),
      w("unsere patienten sagen|patientenbewertung\\p{L}*"),
      // § 11 HWG: statements by third parties used to advertise.
      w("patientenstimme\\p{L}*|erfahrungsbericht\\p{L}*|bewertungen (unserer|von) patient\\p{L}*|zufriedene\\p{L}* patient\\p{L}*|dankschreiben"),
      w("nuestros pacientes dicen|testimonios?"),
      // RD 1907/1996 and the Tribunal Supremo's ban on famous people in dental-clinic ads.
      w("opiniones de (nuestros )?pacientes|reseñas|pacientes satisfechos|famosos|celebridades|(recomendad|avalad|elegid)[oa]s? por (famos\\p{L}*|celebridades|estrellas)"),
      w("nos patients disent|témoignages?"),
      w("nossos pacientes dizem|depoimentos?"),
      w("i nostri pazienti dicono|testimonianz\\p{L}*"),
      w("nasi pacjenci (mówią|polecają)|opini\\p{L}* (naszych )?pacjentów|referencj\\p{L}*"),
      a("آراء المرضى|تجارب المرضى|تجربة (أحد )?المرضى|شهادات المرضى|مرضانا يقولون|قصص نجاح|(خمس|5|٥) نجوم"),
      j("体験談|患者様の声|患者さんの声|お客様の声|口コミ|クチコミ|星5|★5|レビュー"),
    ],
  },
  {
    id: "cure",
    why: "Claiming to cure or eliminate a condition overstates what treatment can promise.",
    patterns: [
      w("cures?|eliminates? (all )?pain"),
      w("kesin tedavi|tamamen (yok eder|geçer|iyileştirir)"),
      w("heilt|heilung garantiert"),
      w("cura definitiva|guérit|guérison définitive|guarisce"),
      w("wyleczy|całkowicie wylecz\\p{L}*|leczy na zawsze"),
      a("(يشفي|تشفي)|شفاء (تام|نهائي)|علاج نهائي|(يقضي|تقضي) (تماما\\p{M}*|نهائيا\\p{M}*) على"),
      j("完治|根治します|必ず治|確実に治|完全に治"),
    ],
  },
];

export type HardHit = { rule: RuleId | MarketRuleId; match: string; why: string };

/**
 * Turkish capitals. The "i" flag folds "I" to "i" and leaves "İ" alone, so
 * "GARANTİ", "İndirim", "AĞRISIZ" or "EN İYİ KLİNİK" passed every Turkish
 * pattern (review of PR #349). Every scan therefore also reads a copy lowered
 * the Turkish way (İ → i, I → ı), letter for letter, so offsets are the same.
 */
export function trLower(text: string): string {
  return text.replace(/[\p{Lu}\p{Lt}]/gu, (c) => {
    if (c === "İ") return "i";
    if (c === "I") return "ı";
    const l = c.toLowerCase();
    return l.length === c.length ? l : c;
  });
}

/**
 * Every match of `re` in `text`, with the match as written in `text`. A match
 * that only the Turkish-lowered copy shows counts only when it holds an "I" or
 * an "İ": in that copy "If" reads "ıf", and a condition the rule looks for
 * around its match ("If a tooth is knocked out, call us today") must not
 * vanish and turn good advice into a hit.
 */
const GLOBAL = new WeakMap<RegExp, RegExp>();
/** The global copy of a rule's pattern, made once: matchAll needs "g", and building it on every call cost a regex compile per rule per text. */
export function globalOf(re: RegExp): RegExp {
  let g = GLOBAL.get(re);
  if (!g) {
    g = re.flags.includes("g") ? re : new RegExp(re.source, `${re.flags}g`);
    GLOBAL.set(re, g);
  }
  return g;
}

function matchesIn(text: string, re: RegExp, all: boolean): { start: number; match: string }[] {
  const out: { start: number; match: string }[] = [];
  const g = globalOf(re);
  const seen = new Set<string>();
  const lowered = trLower(text);
  for (const view of lowered === text ? [text] : [text, lowered]) {
    for (const m of view.matchAll(g)) {
      if (!m[0]) continue;
      const start = m.index ?? 0;
      const match = text.slice(start, start + m[0].length);
      if (view !== text && !/[İI]/.test(match)) continue;
      const key = `${start}:${match.length}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ start, match });
      if (!all) return out;
    }
  }
  return out;
}

/** Deterministic scan. Pure, so it is tested directly. */
export function scanHardRules(text: string): HardHit[] {
  const hits: HardHit[] = [];
  for (const rule of HARD_RULES) {
    for (const re of rule.patterns) {
      const m = matchesIn(text, re, false)[0];
      if (m) {
        hits.push({ rule: rule.id, match: m.match, why: rule.why });
        break; // one hit per rule is enough to report it
      }
    }
  }
  return hits;
}

/** Where a hit sits in the text: [start, end) in UTF-16 code units, as String.slice takes them. */
export type HardSpan = { rule: RuleId; start: number; end: number; match: string };

/**
 * Every place in `text` a rule matches, for highlighting (the public checker).
 * scanHardRules reports one hit per rule; this lists them all, in reading
 * order. Where two matches overlap, the one that starts first (then the
 * longer one) is kept, so no character is highlighted twice.
 */
export function findHardSpans(text: string, rules: readonly Rule[] = HARD_RULES): HardSpan[] {
  const all: HardSpan[] = [];
  for (const rule of rules) {
    for (const re of rule.patterns) {
      for (const m of matchesIn(text, re, true)) all.push({ rule: rule.id, start: m.start, end: m.start + m.match.length, match: m.match });
    }
  }
  all.sort((x, y) => x.start - y.start || y.end - x.end);
  const out: HardSpan[] = [];
  for (const s of all) {
    const last = out[out.length - 1];
    if (last && s.start < last.end) continue;
    out.push(s);
  }
  return out;
}

/**
 * Fear and pressure: frightening the reader into booking, or rushing them
 * with a made-up deadline ("this month only", "offer ends soon", "last
 * chance"). Not part of HARD_RULES (the compliance agent's model judges tone
 * in context, and scanHardRules must not change); the public checker adds
 * it, with phrases narrow enough to mean only that.
 */
// A condition ("if", "when") or an urgent sign near "call us today" makes it care advice, not a push.
// "Until" and "as soon as possible" are the words of a made-up deadline ("offer valid until Friday,
// call now"), so they never count as a condition.
const IF_EN = "if|when|whenever|should|in case|as soon as(?! possible)";
// After the call only "if" and "in case" make it advice: "call us today when you want brighter teeth"
// is a push, while "call us now when a tooth is knocked out" stays clean through its urgent word.
const IF_AFTER_EN = "if|in case";
const URGENT_EN =
  "emergenc\\p{L}*|urgent\\p{L}*|toothache\\p{L}*|pain(?!less|[- ]?free)\\p{L}*|hurt\\p{L}*|ache\\p{L}*|aching|swell\\p{L}*|swollen|bleed\\p{L}*|blood\\p{L}*|knocked[- ]out|broken|broke|cracked|chipped|lost|abscess\\p{L}*|fever\\p{L}*|infect\\p{L}*|injur\\p{L}*|trauma\\p{L}*|accident\\p{L}*|severe";

export const FEAR_RULE: Rule = {
  id: "fear",
  why: "Frightening the reader, pressing them to book now or inventing a deadline is restricted in health advertising.",
  patterns: [
    // False urgency, one line per language. The price rule already has "limited time",
    // "sınırlı süre", "nur diesen Monat", "solo este mes", "por tiempo limitado" and "لفترة محدودة".
    w("(today|tonight|this (week|weekend|month)) only|only (today|tonight|this (week|weekend|month))|for (one|this) (day|week|month) only|limited[- ]time (only|offer|deal)|(offer|deal|promo|promotion|sale|discount|special|price)s? (ends?|expires?) (soon|today|tonight|tomorrow|this (week|weekend|month)|on \\p{L}+day)|last chance|(?<!don'?t )hurry( up)?|act (now|fast|quickly)|while (spots|slots|places|appointments|stocks?|supplies) last|only \\d+ (spots|slots|places|appointments|openings) (left|remaining)|(spots|slots|places|appointments) (are )?(filling up|running out|going fast)|limited (spots|slots|places|availability)|don'?t miss (out|this (offer|deal|chance))"),
    w("son fırsat|son şans|(sadece|yalnızca) bu (ay|hafta)|(sadece|yalnızca) bugün|bu aya özel|bugüne özel|son gün\\p{L}*|acele edin|sınırlı kontenjan|kontenjan(lar)? dolmadan|tükenmeden"),
    w("nur (noch )?heute|letzte chance|nur für kurze zeit|zeitlich begrenzte\\p{L}* angebot\\p{L}*|angebot (endet|gilt nur)|solange (der vorrat reicht|plätze frei sind)|begrenzte (plätze|termine)|nur noch \\d+ (plätze|termine)"),
    w("(solo|sólo) hoy|última oportunidad|plazas limitadas|quedan pocas plazas|(la )?oferta (termina|acaba|finaliza)|date prisa|no te lo pierdas|hasta agotar (existencias|plazas)"),
    w("aujourd'hui seulement|seulement aujourd'hui|(ce mois-ci|cette semaine) seulement|uniquement (ce mois-ci|cette semaine|aujourd'hui)|dernière chance|offre limitée|(pour une )?durée limitée|places limitées|dépêchez-vous|ne (le )?manquez pas|l'offre (se termine|prend fin)|jusqu'à épuisement"),
    w("tylko (dziś|dzisiaj|w tym (miesiącu|tygodniu)|przez (ten miesiąc|ten tydzień))|ostatnia szansa|ograniczon\\p{L}* liczb\\p{L}* miejsc|liczba miejsc ograniczona|oferta (kończy się|ważna tylko|ograniczona)|pospiesz(cie)? się|nie przegap\\p{L}*"),
    w("(só|somente|apenas) hoje|última chance|vagas limitadas|não perca"),
    w("solo oggi|ultima occasione|per un tempo limitato|posti limitati|affrettat[iei]|non perdere"),
    a("آخر فرصة|الفرصة الأخيرة|اليوم فقط|(هذا الشهر|هذا الأسبوع) فقط|لا تفوت\\p{L}*|(أماكن|مقاعد) محدودة|سارع\\p{L}*|(العرض )?ينتهي (العرض|قريباً|قريبا|اليوم)"),
    j("期間限定|本日限り|今月(限り|だけ|末まで)|今週(限り|だけ)|先着(順|\\d+名)|残りわずか|お急ぎ|今だけ|お見逃しなく|締め?切り間近"),
    w("before it'?s too late|(you )?could lose (all )?your teeth|(could|will) cost you your teeth|don'?t wait (any longer|until it'?s too late)|book (now|today)( before)?"),
    // "Call now" / "call us today" push in the same way, but in urgent-care advice it is the right
    // instruction: "If a tooth is knocked out, call us today", "Dental emergency? Call us now",
    // "Give us a call today if your filling feels high". Those are left alone.
    w(`(?=call )(?<!(?<![\\p{L}])(${IF_EN})(?![\\p{L}])[^.!?\\n]{0,80})(?<!(?<![\\p{L}])(${URGENT_EN})(?![\\p{L}])[^.!\\n]{0,80})call (us )?(now|today)(?![^.!?\\n]{0,60}(?<![\\p{L}])(${IF_AFTER_EN}|${URGENT_EN})(?![\\p{L}]))`),
    w("(çok )?geç olmadan|dişlerinizi kaybedebilirsiniz|dişlerinizi kaybetmeden|hemen randevu al\\p{L}*|kaçırmayın|daha fazla beklemeyin"),
    w("bevor es zu spät ist|warten sie nicht (länger|zu lange)|jetzt sofort (einen )?termin\\p{L}*|jetzt (einen )?termin (buchen|vereinbaren|sichern)|jetzt buchen|ihre zähne verlieren"),
    w("antes de que sea (demasiado )?tarde|no esperes? más|(podrías|puedes|podría|puede) perder (tus|sus) dientes"),
    w("avant qu'il (ne )?soit trop tard|n'attendez plus|(pourriez|risquez de) perdre vos dents"),
    w("zanim będzie za późno|nie czekaj(cie)? dłużej|(możesz|możecie) stracić zęby"),
    a("قبل فوات الأوان|لا تنتظر(وا)? أكثر|(قد )?تفقد(ون)? أسنان\\p{L}*|احجز(وا)? الآن"),
    j("手遅れ|今すぐ(ご)?予約|歯を失う(前|こと|危険)|放置すると(大変|危険|取り返し)"),
  ],
};

/** The rules the public checker runs: the hard rules plus fear and pressure. */
export const CHECKER_RULES: readonly Rule[] = [...HARD_RULES, FEAR_RULE];

/**
 * Market packs: deterministic checks for rules that belong to one country
 * (or a few), on top of HARD_RULES. Only what a phrase can show is checked
 * here; the rest of each market's rules is prompt text the writers and the
 * reviewer get (locale.ts marketRules). A hit sends the text back for a
 * rewrite, as a HARD_RULES hit does: the writers cannot know whether a
 * clinic really holds a specialist title or a COFEPRIS permit, so they must
 * not claim one — the clinic can add a claim it can prove, under its own
 * responsibility. This is a conservative filter, not a legal opinion.
 *
 * The public checker runs them too, for the market the visitor picks
 * (web/src/lib/dentvid/ad-checker.ts, checker-markets.ts).
 */
export type MarketRuleId = "sponsored" | "engagement" | "giveaway" | "booking" | "specialist" | "children" | "pom" | "permit";
export type MarketRule = { id: MarketRuleId; why: string; patterns: RegExp[] };

/** The market a country code stands for: "UK" is how people write Great Britain. */
export function marketCode(country: string | undefined): string {
  const c = (country ?? "").trim().toUpperCase();
  return c === "UK" ? "GB" : c;
}

// Self-claims to be a specialist, per language. Referral sentences ("your
// dentist may refer you to a specialist", "an einen Spezialisten
// überweisen") are education, not a claim, and do not match.
const SPECIALIST_EN = "(our|we are|we're|i am|i'm)\\s+((resident|in-house|leading|expert|dental|implant|cosmetic|smile|gum|orthodontic)\\s+)*specialists?|specialist\\s+(dental\\s+)?(clinic|practice|centre|center|team)|(implant|cosmetic|smile|whitening|veneer|invisalign|aligner)\\s+(dentistry\\s+)?specialists?";
const SPECIALIST_DE = "(unser\\p{L}*|ihr(e|en)?|wir sind|ich bin|als)\\s+(\\p{L}+\\s+){0,2}spezialist\\p{L}*|(implantat|implantologie|parodontologie|ästhetik|bleaching|angst|wurzel|endo|zahnersatz|aligner)\\p{L}*spezialist\\p{L}*|(wir sind|ich bin|unsere praxis ist|die praxis ist)\\s+(\\p{L}+\\s+){0,3}spezialisiert";
const SPECIALIST_FR = "(notre|nos|je suis|nous sommes)\\s+(\\p{L}+\\s+){0,2}spécialistes?|cabinet spécialisé";
const SPECIALIST_IT = "(il nostro|i nostri|siamo|sono)\\s+(\\p{L}+\\s+){0,2}specialist[ia]|studio specializzato";

const MARKET_SPECIALIST_DACH: MarketRule = {
  id: "specialist",
  // DE: MBO-Z § 21 / Landesberufsordnungen (Spezialist only with proven
  // expertise, Fachzahnarzt is the recognised title); AT: § 35 Abs. 2 ZÄG
  // (unwahre or unsachliche Anpreisung); CH: Art. 40 lit. d MedBG
  // (objective, not misleading) and the federal/SSO Weiterbildungstitel.
  why: "Calling the practice or dentist a specialist needs a recognized title or proven expertise the writer cannot verify: the clinic adds it itself if it holds one (DE MBO-Z § 21, AT ZÄG § 35, CH MedBG Art. 40).",
  patterns: [w(SPECIALIST_DE), w(SPECIALIST_FR), w(SPECIALIST_IT)],
};

export const MARKET_HARD_RULES: Readonly<Record<string, readonly MarketRule[]>> = {
  // Türkiye — Sağlık Hizmetlerinde Tanıtım ve Bilgilendirme Faaliyetleri
  // Hakkında Yönetmelik, RG 12.11.2025 no. 33075. Generic HARD_RULES already
  // cover price/discount/campaign/taksit (md. 5/1-m), patient thanks and
  // satisfaction (5/1-e, 7/1-ğ), superlatives, "garanti" and öncesi-sonrası.
  TR: [
    {
      id: "sponsored",
      why: "Paid, sponsored or boosted promotion is not allowed for clinics and dentists in Türkiye (RG 33075 md. 5/1-i, 7/1-j).",
      patterns: [w("sponsorlu\\p{L}*|sponsor(umuz|luğunda)|ücretli (iş ?birliği|ortaklık|tanıtım|reklam)\\p{L}*|reklamdır|(?<=#)(reklam|işbirliği|sponsor)|öne çıkarılmış gönderi")],
    },
    {
      id: "engagement",
      why: "Visual posts must not invite likes, comments or reshares; under RG 33075 md. 7/1-ğ they are to be closed on the post.",
      patterns: [w("yorum(lara|larda|lar(ı|a)|unuzu|da)? (yaz\\p{L}*|bırak\\p{L}*|belirt\\p{L}*)|yorum yap\\p{L}*|beğen(meyi|in|ip|mek)\\p{L}*|(bu )?(videoyu|gönderiyi) (paylaş|kaydet)\\p{L}*|paylaşmayı unutma\\p{L}*|(bizi|hesabımızı|sayfamızı|profilimizi) takip ed\\p{L}*"),
        // A bare imperative standing as its own sentence ("Paylaşın!", "Kaydedin.", "Takip edin.",
        // "Beğen."): "şikayetlerinizi hekiminizle paylaşın" and "kanamayı takip edin" are advice.
        /(?<=^|[.!?…]\s*|\n\s*)(paylaş(ın|ınız)?|kaydet|kayded(in|iniz)|takip ed(in|iniz)|beğen(in|iniz)?)(?=\s*([.!?…,]|$))/imu,
      ],
    },
    {
      id: "giveaway",
      why: "Raffles, prize draws and gifts used to promote health services are not allowed (RG 33075 md. 5/1-l).",
      patterns: [w("çekiliş\\p{L}*|kura ile|yarışma\\p{L}*|ödül kazan\\p{L}*")],
    },
    {
      id: "booking",
      // The regulation allows information (bilgilendirme), not drawing patients
      // in: a close that asks the viewer to book or to contact this clinic is
      // what the writers are told not to write (style.ts ctaGuide/trSteering),
      // and what the TR preview library still said ("Sorularınız için bize
      // ulaşın veya randevu alın!", Nov 2026). Imperative and "-abilirsiniz"
      // invitations only: "randevunuzda hekiminize sorun", "bir sonraki
      // randevuda", "hekiminizle iletişime geçin" are information and pass.
      why: "Health-service posts in Türkiye may inform but must not steer viewers to book or to contact the clinic (RG 33075: bilgilendirme only); point them to their own dentist instead.",
      patterns: [
        w(
          [
            "randevu(su|nuzu)? ((hemen|şimdi|bugün|online|kolayca|hızlıca) )?(al(ın|ınız|abilirsiniz|abilirsin|mak için|mayı unutmayın)|oluştur(un|unuz|abilirsiniz)|planla(yın|yınız|yabilirsiniz)|ayarla(yın|yabilirsiniz)|talep ed(in|ebilirsiniz))",
            "muayene (planla|ayarla)(yın|yabilirsiniz)|muayeneye gel(in|ebilirsiniz)",
            "bizi ara(yın|yabilirsiniz)|(hemen|şimdi|bugün) ara(yın|yabilirsiniz)",
            "bize (ulaş(ın|abilirsiniz)|yaz(ın|abilirsiniz)|danış(ın|abilirsiniz)|sor(un|abilirsiniz)|gel(in|ebilirsiniz))",
            "(bizimle|kliniğimizle|ekibimizle|merkezimizle) iletişime geç(in|ebilirsiniz)",
            "siz(i|leri) (kliniğimizde |kliniğimize |merkezimizde |muayenehanemizde )?bekliyoruz",
            "(siz(i|leri) )?(muayeneye|kontrole|kliniğimize|merkezimize) bekleriz|siz(i|leri) bekleriz",
            "randevu (için|icin)\\s*(:|ara(yın|yınız|yabilirsiniz)|dm|whatsapp|mesaj|yaz(ın|abilirsiniz)|bize|bizi)",
            "bize mesaj (at|gönder)(ın|abilirsiniz)|online randevu\\p{L}*",
            "(profil|bio)\\p{L}* (link|bağlantı)\\p{L}*|linke tıkla\\p{L}*",
            "dm(['’]den)? (yaz|at)(ın|abilirsiniz)|whatsapp(['’]tan)? (yaz|ulaş)(ın|abilirsiniz)",
          ].join("|"),
        ),
      ],
    },
  ],
  // Germany — HWG § 11 Abs. 1 S. 1 Nr. 12: no advertising aimed exclusively
  // or mainly at children under 14 (https://dejure.org/gesetze/HWG/11.html).
  DE: [
    MARKET_SPECIALIST_DACH,
    {
      id: "children",
      why: "Advertising for treatments aimed mainly at children under 14 is not allowed (§ 11 Abs. 1 S. 1 Nr. 12 HWG): speak to the parents.",
      patterns: [w("(liebe|hallo|hey) (kinder|kids)|kinder,? aufgepasst|hey kids")],
    },
  ],
  AT: [MARKET_SPECIALIST_DACH],
  CH: [MARKET_SPECIALIST_DACH],
  // United Kingdom — GDC Standards 1.3.3 and the GDC guidance on advertising
  // (only dentists on a GDC specialist list may be called specialists); CAP
  // Code 12.12: prescription-only medicines and treatments may not be
  // advertised to the public (botulinum toxin is one).
  GB: [
    {
      id: "specialist",
      why: "Only a dentist on a GDC specialist list may be described as a specialist (GDC guidance on advertising); the writer cannot verify that, so the clinic adds it if true.",
      patterns: [w(SPECIALIST_EN)],
    },
    {
      id: "pom",
      why: "Prescription-only medicines such as botulinum toxin may not be advertised to the public (CAP Code 12.12).",
      patterns: [w("botox|botulinum\\p{L}*|anti-?wrinkle (injection|treatment)s?|wrinkle[- ]relaxing (injection|treatment)s?")],
    },
  ],
  // United States — ADA Code of Ethics (2025) 5.H: "specialist" only for the
  // recognised specialties and qualified dentists; 5.F/5.F.2: no misleading
  // representation of qualifications. State boards add their own rules.
  US: [
    {
      id: "specialist",
      why: "Announcing as a specialist or board-certified is limited to recognized specialties and qualified dentists (ADA Code 5.H, 5.F.2; state board rules); the writer cannot verify that, so the clinic adds it if true.",
      patterns: [w(`${SPECIALIST_EN}|board[- ]certified`)],
    },
  ],
  // Mexico — Reglamento de la LGS en Materia de Publicidad art. 79: health-
  // service advertising may need a COFEPRIS permit or aviso; only the clinic
  // knows whether it has one. Never invent or imply one.
  MX: [
    {
      id: "permit",
      why: "A COFEPRIS permit or aviso number may only be written by the clinic that holds it (Reglamento LGS en Materia de Publicidad art. 79).",
      patterns: [w("(autorizad[oa]s?|aprobad[oa]s?|avalad[oa]s?|registrad[oa]s?|certificad[oa]s?) por (la )?cofepris|cofepris\\s*[:#]?\\s*(n[º°o]\\.?\\s*|núm\\p{L}*\\.?\\s*|número\\s*)?\\d+|(permiso|aviso) de publicidad\\s*[:#]?\\s*(n[º°o]\\.?\\s*|núm\\p{L}*\\.?\\s*|número\\s*)?\\d+")],
    },
  ],
};

/** The market's own deterministic checks (none for most markets). One hit per rule, like scanHardRules. */
export function scanMarketRules(text: string, country: string | undefined): HardHit[] {
  const hits: HardHit[] = [];
  for (const rule of MARKET_HARD_RULES[marketCode(country)] ?? []) {
    for (const re of rule.patterns) {
      const m = matchesIn(text, re, false)[0];
      if (m) {
        hits.push({ rule: rule.id, match: m.match, why: rule.why });
        break;
      }
    }
  }
  return hits;
}
