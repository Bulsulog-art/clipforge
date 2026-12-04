/**
 * What each fact-card range measures, as English and Turkish subject words
 * (Gate A, fact-wire.ts). A figure contradicts a range only when the sentence
 * (or, for "Bu süre…" / "It…", the sentence before it) names that range's
 * subject: "Gazlı bezi 5 dakika ısırın" is held to the gauze range, "Sıcak
 * içecekten 24 saat kaçının" to nothing on the implant-healing card.
 *
 * Keyed by `<fact id>:<range what>`, so a market variant with the same range
 * keeps its entry. `null` = the range is never enforced (counts and calendar
 * years: "389,846 cases", "in 2022"), only logged. A test fails if a range
 * on any card has no entry, and catches one typical Turkish sentence with a
 * wrong figure for every enforced range of a card that applies to `tr`.
 *
 * Words are matched case-insensitively anywhere in the sentence, so Turkish
 * suffixes need no listing ("kaynaş" covers kaynaşır, kaynaşması).
 */
const BRUSH = /brush|fırçala|fırçalam/iu;
const PASTE = /toothpaste|\bpaste\b|fluorid|\bppm\b|macun|florür|flor\b|florlu/iu;
const RECALL = /check-?ups?|recall|\bvisits?\b|\bexam|see (?:a |your |the )?dentist|see us|come (?:in|back)|go (?:in|back)|kontrol|muayene|diş hekimine gi[dt]|hekime gi[dt]/iu;
const HEAL = /\bheal|\bfus(?:e|es|ed|ing|ion)\b|\bbond|osseo|integrat|implant treatment|kaynaş|iyileş|tutun|bütünleş|implant tedavi/iu;
const LOAD = /\bload|yükle|fitted|placed on|tooth on|teeth on|diş tak|takıl/iu;
const SURVIVAL = /surviv|last|fail|lifespan|ömr|ömür|dayan|kullanıl|başarı|kayb/iu;
const VISITS = /\bvisits?\b|appointments?|sessions?|seans|randevu/iu;
const SYMPTOM = /tender|\bsore|sensitiv|\bpain|ache|swell|symptom|hassas|ağrı|sızla|şiş/iu;
const RISK = /\brisk|odds|likely|chance|olası|olasılı|riski|ihtimal|kat (?:daha|fazla)/iu;

export const RANGE_SUBJECTS: Record<string, RegExp | null> = {
  // Brushing and toothpaste
  "BRU-01:brushing frequency": BRUSH,
  "BRU-01:brushing time": BRUSH,
  "BRU-02:fluoride in toothpaste (WHO)": PASTE,
  "BRU-02:fluoride in adult toothpaste (UK)": PASTE,
  "BRU-05:prescription toothpaste": PASTE,
  "PTB-02:brushing": BRUSH,
  "IDC-03:interdental cleaning": /interdental|between (?:the |your )?teeth|floss|diş ara|diş ipi|arayüz|aralarını/iu,
  "MWH-02:no food or drink after fluoride mouthwash": /mouthwash|mouth rinse|gargara|ağız (?:suyu|çalkalama)|eat or drink|yemey|içmey|yiyip içme/iu,
  "ERO-02:wait before brushing after acid": /\bacid|asit|wait|bekle/iu,
  "HAL-02:tongue cleaning": /tongue|\bdil\p{L}*/iu,
  "HAL-02:brushing": BRUSH,
  "GUM-04:brushing": BRUSH,
  "DNT-01:denture cleaning": /denture|protez/iu,
  // Check-ups
  "CHK-01:recall intervals compared": RECALL,
  "CHK-02:fixed recall": RECALL,
  "CHK-03:gap without a check-up": RECALL,
  "CHK-03:under-18s": RECALL,
  "PER-04:supportive periodontal care interval": /supportive|maintenance|periodontal|gum (?:care|treatment)|diş eti (?:bakım|tedavi)|destekleyici|check-?ups?|\bvisits?\b|kontrol|seans/iu,
  // Whitening
  "WHD-01:upper estimate of whitening effect": /whiten|beyaz/iu,
  "WHD-02:home tray whitening course": /\btrays?\b|\bgel\b|\bjel|at home|evde|plak/iu,
  "WHD-02:laser whitening appointments": /laser|lazer|in the practice|klinikte|muayenehane/iu,
  "WHD-02:laser whitening appointment (NHS, reviewed Aug 2025)": /laser|lazer|in the practice|klinikte|muayenehane/iu,
  "WHT-01:hydrogen peroxide allowed under dental supervision": /peroxide|peroksit/iu,
  "WHT-02:minimum age for peroxide whitening (EU)": /whiten|beyaz|peroxide|peroksit/iu,
  // Implants
  "IMH-02:conventional load-free healing": HEAL,
  "IMH-02:typical healing before the crown (OHF)": HEAL,
  "IMH-03:immediate loading": LOAD,
  "IML-01:10-year implant survival": SURVIVAL,
  "IMC-02:patients with peri-implant mucositis": /mucositis|mukozit/iu,
  "IMC-02:patients with peri-implantitis": /peri-?implantit/iu,
  "IMC-04:odds of implant failure in smokers (OR 1.96, CI 1.68-2.30)": /smok|sigara|fail|kayb|başarısız|\brisk|odds|riski/iu,
  // Root canal, crowns, bridges, veneers, fillings
  "RCT-03:treatment visits (often more)": VISITS,
  "RCT-05:tooth survival after root canal treatment": SURVIVAL,
  "RCT-06:success on strict healing criteria": /success|heal|başarı|iyileş/iu,
  "RCA-01:tenderness usually improving": SYMPTOM,
  "RCC-04:rate of tooth loss without vs with a crown (one study)": /\bloss|\blost|lose|kayb|kaybı|kaybet/iu,
  "CRN-02:typical crown visits": VISITS,
  "CRN-03:5-year crown survival, common materials": SURVIVAL,
  "BRG-03:5-year survival of conventional bridges": SURVIVAL,
  "VEN-02:ceramic veneer survival (95% CI 84-94%)": SURVIVAL,
  "FIL-02:EU amalgam phase-out": null,
  // Orthodontics
  "ALN-01:aligner wear time": /aligner|plak|\bwear|tak[ıa]/iu,
  "ALN-04:time per aligner set": /aligner|\bsets?\b|plak|plağ|switch|next|değiştir|kullan/iu,
  "BRC-01:fixed brace treatment time": /\bbraces?\b|bracket|orthodont|\btel\b|tel tedavi|braket|ortodonti/iu,
  // Extractions
  "EXT-01:protect the clot": /\bclot|rins|pıhtı|çalkala|gargara/iu,
  "EXT-02:pressure on gauze": /gauze|gazlı bez|tampon|\bbite|ısır/iu,
  "EXT-04:upper duration of symptoms": SYMPTOM,
  // Children
  "KFV-01:latest first visit": /first (?:dental )?visit|dentist|ilk (?:diş hekimi )?ziyaret|diş hekimine|muayene/iu,
  "KFV-02:first tooth": /first (?:baby )?(?:tooth|teeth)|teeth come|erupt|come through|ilk (?:süt )?diş|çıkar|çıkma/iu,
  "KFT-01:upper age for smear": /smear|grain of rice|pirinç|sürme/iu,
  "KFT-01:minimum fluoride under 3": PASTE,
  "KFT-02:pea-sized amount": /\bpea|bezelye/iu,
  "KFT-03:fluoride from age 7 (UK)": PASTE,
  "KFT-03:from age": PASTE,
  "KFT-04:supervise at least until": /supervis|\bhelp|an adult|gözet|yardım|eşlik/iu,
  "KVA-01:start age (UK)": /varnish|vernik/iu,
  "KVA-01:applications": /varnish|vernik/iu,
  "KVA-02:baby teeth": /varnish|vernik|decay|cavit|çürük/iu,
  "KVA-02:adult teeth": /varnish|vernik|decay|cavit|çürük/iu,
  "KVA-03:no food or drink after varnish (approximate)": /varnish|vernik|eat or drink|yemey|içmey|yiyip içme/iu,
  "KSE-03:first molars": /molar|sealant|azı|fissür|örtücü|kapatıcı/iu,
  "KSE-03:second molars": /molar|sealant|azı|fissür|örtücü|kapatıcı/iu,
  "KSE-04:sealant lasts up to (NHS)": /sealant|fissür|örtücü|kapatıcı/iu,
  "KBT-03:age after which thumb sucking is assessed": /thumb|finger|suck|parmak|emzik|emme/iu,
  "KBT-04:permanent teeth erupted by": /permanent|adult teeth|kalıcı diş|yirmilik|wisdom/iu,
  // Emergencies
  "EMK-03:replant / reach a dentist": /replant|back in|put (?:it|the tooth) back|reimplant|reach a dentist|yerine tak|yerine koy|yerleştir|diş hekimine ulaş/iu,
  // Conditions and risk
  "PRG-03:wait before brushing after vomiting": /vomit|\bsick|kus|bulantı|wait|bekle/iu,
  "PRG-04:free care after birth (England)": null,
  "DIA-01:relative likelihood of periodontitis": RISK,
  "DIA-03:HbA1c reduction (percentage points)": /hba1c|blood sugar|kan şeker/iu,
  "SMK-01:relative risk of gum disease": RISK,
  "SMK-02:non-responding cases who smoke": /smok|sigara/iu,
  "BRX-03:sleep bruxism prevalence": /grind|clench|brux|gıcır|sık/iu,
  "BRX-03:awake bruxism prevalence": /grind|clench|brux|gıcır|sık/iu,
  "ANX-01:adults with dental fear (pooled 15.3%)": /fear|anxi|afraid|kork|kaygı/iu,
  "ANX-01:severe dental fear (pooled 3.3%)": /fear|anxi|afraid|kork|kaygı/iu,
  "ORC-01:ulcer duration": /ulcer|\bsore\b|yara|\baft/iu,
  // Counts and calendar years: logged, never enforced.
  "PER-05:severe periodontitis worldwide (WHO estimate, more than)": null,
  "ORC-03:new lip and oral cavity cancers worldwide": null,
  "ORC-03:year counted": null,
};

export const rangeKey = (factId: string, what: string) => `${factId}:${what}`;
