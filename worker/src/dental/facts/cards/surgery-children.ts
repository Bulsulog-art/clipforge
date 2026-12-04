import type { FactCard } from "../types.js";
import { UNREVIEWED, CHECKED } from "./common.js";

export const SURGERY_AND_CHILDREN_CARDS: readonly FactCard[] = [
  {
    id: "extraction-aftercare",
    prefix: "EXT",
    title: "After a tooth extraction",
    topic: "surgery",
    services: ["extractions", "implants"],
    facts: [
      {
        id: "EXT-01",
        statement: "In the first 24 hours, avoid rinsing and do not disturb the blood clot in the socket.",
        numbers: [{ min: 24, max: 24, unit: "hour", what: "protect the clot" }],
        certainty: "established",
        sources: ["ohf-extraction"],
      },
      {
        id: "EXT-02",
        statement: "If the socket bleeds, bite firmly on a clean gauze pad or handkerchief for 20 minutes.",
        numbers: [{ min: 20, max: 20, unit: "minute", what: "pressure on gauze" }],
        certainty: "established",
        sources: ["ohf-extraction"],
      },
      {
        id: "EXT-03",
        statement: "Avoid smoking, alcohol, heavy exercise and very hot drinks at first; once your dentist says you can start rinsing, gentle warm salt-water rinses help keep the area clean.",
        certainty: "usually",
        sources: ["ohf-extraction", "nhs-wisdom"],
      },
      {
        id: "EXT-04",
        statement: "Most people are back to normal activities the next day; some soreness can last up to 2 weeks after a harder extraction.",
        numbers: [{ min: 2, max: 2, unit: "week", what: "upper duration of symptoms" }],
        certainty: "usually",
        sources: ["nhs-wisdom"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Çekimden sonra kanama olursa ne yapmalıyım?", answeredBy: ["EXT-02"] },
        { q: "Çekimden sonra ağzımı ne zaman çalkalayabilirim?", answeredBy: ["EXT-01", "EXT-03"] },
      ],
      "en-US": [
        { q: "What should I avoid after a tooth extraction?", answeredBy: ["EXT-03"] },
        { q: "How long does it take for a tooth extraction to heal?", answeredBy: ["EXT-04"] },
      ],
      "en-GB": [
        { q: "When can I rinse with salt water after an extraction?", answeredBy: ["EXT-01", "EXT-03"] },
        { q: "Can I smoke after having a tooth out?", answeredBy: ["EXT-03"] },
      ],
      de: [
        { q: "Was tun, wenn es nach dem Zahnziehen blutet?", answeredBy: ["EXT-02"] },
        { q: "Wann darf ich den Mund ausspülen?", answeredBy: ["EXT-01", "EXT-03"] },
      ],
      es: [
        { q: "¿Cuándo puedo enjuagarme después de una extracción?", answeredBy: ["EXT-01", "EXT-03"] },
        { q: "¿Puedo fumar después de sacarme una muela?", answeredBy: ["EXT-03"] },
      ],
      fr: [
        { q: "Quand peut-on se rincer après une extraction ?", answeredBy: ["EXT-01", "EXT-03"] },
        { q: "Peut-on fumer après une extraction ?", answeredBy: ["EXT-03"] },
      ],
      pl: [
        { q: "Kiedy mogę płukać usta po ekstrakcji?", answeredBy: ["EXT-01", "EXT-03"] },
        { q: "Czy mogę palić po wyrwaniu zęba?", answeredBy: ["EXT-03"] },
      ],
      ja: [
        { q: "抜歯の後、いつからうがいしていいですか？", answeredBy: ["EXT-01", "EXT-03"] },
        { q: "抜歯後にタバコを吸ってもいいですか？", answeredBy: ["EXT-03"] },
      ],
      ar: [
        { q: "متى يمكنني المضمضة بعد خلع السن؟", answeredBy: ["EXT-01", "EXT-03"] },
        { q: "هل يمكنني التدخين بعد خلع السن؟", answeredBy: ["EXT-03"] },
      ],
    },
    warningSigns: [
      { sign: "Bleeding that does not stop with firm pressure", urgency: "same-day", sources: ["ohf-extraction", "nhs-wisdom"] },
      { sign: "Pain or swelling that is severe or keeps getting worse, or a bad taste with a fever", urgency: "same-day", sources: ["nhs-wisdom", "ohf-extraction"] },
    ],
    doNotSay: [
      { pattern: /rinse (well |vigorously |hard )?(right away |immediately |straight away )?after (an |the |your )?extraction/i, why: "Rinsing in the first 24 hours can dislodge the clot.", example: "Rinse well after your extraction." },
    ],
    usefulAngles: [
      "The clot is the dressing: everything in the first day is about not disturbing it.",
      "Salt-water rinses start after the first day, gently.",
    ],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "dry-socket",
    prefix: "DRY",
    title: "Dry socket",
    topic: "surgery",
    services: ["extractions"],
    facts: [
      {
        id: "DRY-01",
        statement: "A dry socket happens when the blood clot does not form properly or is lost too early.",
        certainty: "established",
        sources: ["ohf-extraction", "nhs-wisdom"],
      },
      {
        id: "DRY-02",
        statement: "The typical sign is pain that increases a few days after the extraction instead of easing, often spreading to the ear, with a bad taste or smell.",
        certainty: "usually",
        sources: ["ohf-extraction"],
      },
      {
        id: "DRY-03",
        statement: "Smoking, a difficult extraction and previous infection at the site are among the risk factors.",
        certainty: "usually",
        sources: ["tarakji-2015"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Kuru soket nasıl anlaşılır?", answeredBy: ["DRY-02"] },
        { q: "Çekimden sonra ağrı neden arttı?", answeredBy: ["DRY-01", "DRY-02"] },
      ],
      "en-US": [
        { q: "How do I know if I have dry socket?", answeredBy: ["DRY-02"] },
        { q: "What increases the risk of dry socket?", answeredBy: ["DRY-03"] },
      ],
      "en-GB": [
        { q: "What does dry socket feel like?", answeredBy: ["DRY-02"] },
        { q: "Can smoking cause dry socket?", answeredBy: ["DRY-03"] },
      ],
      de: [
        { q: "Woran erkenne ich eine trockene Alveole?", answeredBy: ["DRY-02"] },
        { q: "Warum werden die Schmerzen nach dem Zahnziehen stärker?", answeredBy: ["DRY-02"] },
      ],
      es: [
        { q: "¿Cómo sé si tengo alveolitis seca?", answeredBy: ["DRY-02"] },
        { q: "¿Fumar causa alveolitis?", answeredBy: ["DRY-03"] },
      ],
      fr: [
        { q: "Comment reconnaître une alvéolite ?", answeredBy: ["DRY-02"] },
        { q: "Pourquoi la douleur augmente après l'extraction ?", answeredBy: ["DRY-02"] },
      ],
      pl: [
        { q: "Jak rozpoznać suchy zębodół?", answeredBy: ["DRY-02"] },
        { q: "Czy palenie powoduje suchy zębodół?", answeredBy: ["DRY-03"] },
      ],
      ja: [
        { q: "ドライソケットはどうやって分かりますか？", answeredBy: ["DRY-02"] },
        { q: "抜歯後に痛みが強くなったのはなぜですか？", answeredBy: ["DRY-02"] },
      ],
      ar: [
        { q: "كيف أعرف أن لدي سنخًا جافًا؟", answeredBy: ["DRY-02"] },
        { q: "لماذا زاد الألم بعد خلع السن؟", answeredBy: ["DRY-02"] },
      ],
    },
    warningSigns: [
      { sign: "Pain getting worse a few days after an extraction, spreading to the ear, with a bad taste or smell", urgency: "same-day", sources: ["ohf-extraction"] },
    ],
    doNotSay: [],
    usefulAngles: ["Pain that rises a few days later, instead of falling, is the clue to call."],
    evidenceNote: "No source read gives a dry-socket incidence or an exact day range ('a few days' only). Reviewer: add a figure only from a source you have read.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "wisdom-teeth",
    prefix: "WIS",
    title: "Wisdom teeth",
    topic: "surgery",
    services: ["extractions"],
    facts: [
      {
        id: "WIS-01",
        statement: "Wisdom teeth usually come through in the late teens or early twenties, but can cause problems at any age.",
        certainty: "usually",
        sources: ["nhs-wisdom"],
      },
      {
        id: "WIS-02",
        statement: "A wisdom tooth that is causing no problems is usually left in place and checked at routine visits.",
        certainty: "usually",
        sources: ["nhs-wisdom"],
      },
      {
        id: "WIS-03",
        statement: "There is not enough evidence to say whether healthy, symptom-free impacted wisdom teeth should be removed or kept.",
        certainty: "uncertain",
        sources: ["ghaeminia-2020"],
      },
      {
        id: "WIS-04",
        statement: "They may need removing when there is not enough room and they cause problems such as infection or decay.",
        certainty: "usually",
        sources: ["nhs-wisdom"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Yirmilik dişler mutlaka çekilmeli mi?", answeredBy: ["WIS-02", "WIS-03", "WIS-04"] },
        { q: "Gömülü yirmilik diş zarar verir mi?", answeredBy: ["WIS-03", "WIS-04"] },
      ],
      "en-US": [
        { q: "Do wisdom teeth always need to be removed?", answeredBy: ["WIS-02", "WIS-03", "WIS-04"] },
        { q: "What age should wisdom teeth come out?", answeredBy: ["WIS-01"] },
      ],
      "en-GB": [
        { q: "Will my wisdom teeth need to come out?", answeredBy: ["WIS-02", "WIS-04"] },
        { q: "When do wisdom teeth come through?", answeredBy: ["WIS-01"] },
      ],
      de: [
        { q: "Müssen Weisheitszähne immer raus?", answeredBy: ["WIS-02", "WIS-03", "WIS-04"] },
        { q: "Wann kommen Weisheitszähne durch?", answeredBy: ["WIS-01"] },
      ],
      es: [
        { q: "¿Hay que sacar siempre las muelas del juicio?", answeredBy: ["WIS-02", "WIS-03", "WIS-04"] },
        { q: "¿A qué edad salen las muelas del juicio?", answeredBy: ["WIS-01"] },
      ],
      fr: [
        { q: "Faut-il toujours enlever les dents de sagesse ?", answeredBy: ["WIS-02", "WIS-03", "WIS-04"] },
        { q: "À quel âge sortent les dents de sagesse ?", answeredBy: ["WIS-01"] },
      ],
      pl: [
        { q: "Czy ósemki zawsze trzeba usuwać?", answeredBy: ["WIS-02", "WIS-03", "WIS-04"] },
        { q: "Kiedy wyrastają ósemki?", answeredBy: ["WIS-01"] },
      ],
      ja: [
        { q: "親知らずは必ず抜くべきですか？", answeredBy: ["WIS-02", "WIS-03", "WIS-04"] },
        { q: "親知らずはいつ生えてきますか？", answeredBy: ["WIS-01"] },
      ],
      ar: [
        { q: "هل يجب خلع ضرس العقل دائمًا؟", answeredBy: ["WIS-02", "WIS-03", "WIS-04"] },
        { q: "متى يظهر ضرس العقل؟", answeredBy: ["WIS-01"] },
      ],
    },
    warningSigns: [
      { sign: "Swelling at the back of the jaw with difficulty opening the mouth or swallowing", urgency: "emergency", sources: ["nhs-abscess"] },
      { sign: "Pain and swollen gum around a wisdom tooth", urgency: "soon", sources: ["nhs-wisdom"] },
    ],
    doNotSay: [
      { pattern: /(all|every(one'?s)?) wisdom teeth (must|should|need to) (be removed|come out)/i, why: "Symptom-free wisdom teeth are usually left and monitored.", example: "All wisdom teeth should be removed by 20." },
    ],
    usefulAngles: ["'Impacted' alone is not a reason to remove: problems are."],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "first-dental-visit",
    prefix: "KFV",
    title: "A child's first dental visit",
    topic: "children",
    services: ["children"],
    facts: [
      {
        id: "KFV-01",
        statement: "Take a child to the dentist when the first tooth appears, and no later than the first birthday (12 months).",
        numbers: [{ min: 12, max: 12, unit: "age-months", what: "latest first visit" }],
        certainty: "established",
        sources: ["aapd-faq", "ada-fluoride-kids", "nhs-childrens-teeth"],
      },
      {
        id: "KFV-02",
        statement: "The first baby teeth usually start to come through at about 6 months of age.",
        numbers: [{ min: 6, max: 6, unit: "age-months", what: "first tooth" }],
        certainty: "usually",
        sources: ["ada-eruption"],
      },
      {
        id: "KFV-03",
        statement: "Start brushing as soon as the first tooth comes through.",
        certainty: "established",
        sources: ["nhs-childrens-teeth", "dboh-2025"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Çocuğumu ilk kez diş hekimine ne zaman götürmeliyim?", answeredBy: ["KFV-01"] },
        { q: "Bebeğin dişleri ne zaman fırçalanmaya başlanır?", answeredBy: ["KFV-03"] },
      ],
      "en-US": [
        { q: "When should my baby first see a dentist?", answeredBy: ["KFV-01"] },
        { q: "Is one year old too early for the dentist?", answeredBy: ["KFV-01"] },
      ],
      "en-GB": [
        { q: "When should I take my baby to the dentist?", answeredBy: ["KFV-01"] },
        { q: "When do I start brushing my baby's teeth?", answeredBy: ["KFV-03"] },
      ],
      de: [
        { q: "Wann zum ersten Mal mit dem Baby zum Zahnarzt?", answeredBy: ["KFV-01"] },
        { q: "Ab wann Zähne putzen beim Baby?", answeredBy: ["KFV-03"] },
      ],
      es: [
        { q: "¿Cuándo es la primera visita al dentista del bebé?", answeredBy: ["KFV-01"] },
        { q: "¿Cuándo empiezo a cepillar sus dientes?", answeredBy: ["KFV-03"] },
      ],
      fr: [
        { q: "Quand emmener bébé chez le dentiste ?", answeredBy: ["KFV-01"] },
        { q: "À quel âge brosser les dents de bébé ?", answeredBy: ["KFV-03"] },
      ],
      pl: [
        { q: "Kiedy pierwsza wizyta dziecka u dentysty?", answeredBy: ["KFV-01"] },
        { q: "Kiedy zacząć myć zęby niemowlęciu?", answeredBy: ["KFV-03"] },
      ],
      ja: [
        { q: "子どもの初めての歯医者はいつがいいですか？", answeredBy: ["KFV-01"] },
        { q: "赤ちゃんの歯みがきはいつから始めますか？", answeredBy: ["KFV-03"] },
      ],
      ar: [
        { q: "متى أول زيارة لطبيب الأسنان للطفل؟", answeredBy: ["KFV-01"] },
        { q: "متى أبدأ بتنظيف أسنان الرضيع؟", answeredBy: ["KFV-03"] },
      ],
    },
    warningSigns: [
      { sign: "White or brown spots on a young child's teeth", urgency: "soon", sources: ["nhs-childrens-teeth", "aapd-faq"] },
    ],
    doNotSay: [
      { pattern: /(no need|don'?t need) to (see|visit) (a |the )?dentist until (age )?(3|three|all (the )?teeth)/i, why: "Guidance is first tooth / first birthday (KM-88 family).", example: "There is no need to see a dentist until age three." },
    ],
    usefulAngles: ["The first visit is mostly for the parent: brushing, toothpaste amount, bottles at night."],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "children-toothpaste",
    prefix: "KFT",
    title: "Toothpaste for children",
    topic: "children",
    services: ["children"],
    facts: [
      {
        id: "KFT-01",
        statement: "Under 3, use a smear (about a grain of rice) of toothpaste with at least 1000 ppm fluoride.",
        numbers: [
          { min: 3, max: 3, unit: "age-years", what: "upper age for smear" },
          { min: 1000, max: 1000, unit: "ppm", what: "minimum fluoride under 3" },
        ],
        certainty: "established",
        sources: ["nhs-childrens-teeth", "dboh-2025", "ada-fluoride-kids", "aapd-faq"],
      },
      {
        id: "KFT-02",
        statement: "From 3 to 6, use a pea-sized amount; children should spit out and not rinse.",
        numbers: [{ min: 3, max: 6, unit: "age-years", what: "pea-sized amount" }],
        certainty: "established",
        sources: ["nhs-childrens-teeth", "dboh-2025", "aapd-faq"],
      },
      {
        id: "KFT-03",
        statement: "From 7, children use toothpaste with 1350 to 1500 ppm fluoride, like adults.",
        numbers: [{ min: 1350, max: 1500, unit: "ppm", what: "fluoride from age 7 (UK)" }, { min: 7, max: 7, unit: "age-years", what: "from age" }],
        markets: ["en-GB"],
        certainty: "established",
        sources: ["nhs-childrens-teeth", "dboh-2025"],
      },
      {
        id: "KFT-04",
        statement: "Children need an adult to brush or supervise their brushing until at least age 6 or 7 (NHS: at least 7).",
        numbers: [{ min: 6, max: 7, unit: "age-years", what: "supervise at least until" }],
        certainty: "usually",
        sources: ["nhs-clean", "ada-fluoride-kids"],
        conflict: "NHS: until at least 7; ADA: until at least 5 or 6. Both are minimums, not an age to stop.",
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Bebeğime florürlü diş macunu kullanabilir miyim?", answeredBy: ["KFT-01"] },
        { q: "Çocuğuma ne kadar diş macunu sürmeliyim?", answeredBy: ["KFT-01", "KFT-02"] },
      ],
      "en-US": [
        { q: "When can my child use fluoride toothpaste?", answeredBy: ["KFT-01"] },
        { q: "How much toothpaste should my child use?", answeredBy: ["KFT-01", "KFT-02"] },
      ],
      "en-GB": [
        { q: "How much toothpaste should a toddler use?", answeredBy: ["KFT-01", "KFT-02"] },
        { q: "Can my child use adult toothpaste?", answeredBy: ["KFT-03"] },
      ],
      de: [
        { q: "Ab wann fluoridhaltige Zahnpasta fürs Kind?", answeredBy: ["KFT-01"] },
        { q: "Wie viel Zahnpasta für Kleinkinder?", answeredBy: ["KFT-01", "KFT-02"] },
      ],
      es: [
        { q: "¿Desde cuándo pasta con flúor para niños?", answeredBy: ["KFT-01"] },
        { q: "¿Cuánta pasta le pongo a mi hijo?", answeredBy: ["KFT-01", "KFT-02"] },
      ],
      fr: [
        { q: "Dès quel âge un dentifrice fluoré pour l'enfant ?", answeredBy: ["KFT-01"] },
        { q: "Quelle quantité de dentifrice ?", answeredBy: ["KFT-01", "KFT-02"] },
      ],
      pl: [
        { q: "Od kiedy pasta z fluorem dla dziecka?", answeredBy: ["KFT-01"] },
        { q: "Ile pasty nakładać dziecku?", answeredBy: ["KFT-01", "KFT-02"] },
      ],
      ja: [
        { q: "子どもにフッ素入り歯みがき粉はいつから使えますか？", answeredBy: ["KFT-01"] },
        { q: "子どもの歯みがき粉の量はどれくらいですか？", answeredBy: ["KFT-01", "KFT-02"] },
      ],
      ar: [
        { q: "متى يستخدم الطفل معجونًا بالفلورايد؟", answeredBy: ["KFT-01"] },
        { q: "كم كمية المعجون المناسبة للطفل؟", answeredBy: ["KFT-01", "KFT-02"] },
      ],
    },
    warningSigns: [],
    doNotSay: [
      { pattern: /(babies|toddlers|children under (3|three)) (should(n'?t| not)|must not) (use|have) fluoride/i, why: "A smear of fluoride toothpaste is recommended from the first tooth.", example: "Toddlers should not use fluoride toothpaste." },
    ],
    usefulAngles: ["The amount is the safety measure: a smear under 3, a pea from 3."],
    evidenceNote: "Supervision age differs (ADA 5-6, NHS 7).",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "fluoride-varnish",
    prefix: "KVA",
    title: "Fluoride varnish",
    topic: "children",
    services: ["children", "check-ups"],
    facts: [
      {
        id: "KVA-01",
        statement: "In the UK, fluoride varnish is offered to children from age 3 at least twice a year.",
        numbers: [
          { min: 3, max: 3, unit: "age-years", what: "start age (UK)" },
          { min: 2, max: 2, unit: "times-per-year", what: "applications" },
        ],
        certainty: "established",
        sources: ["nhs-childrens-teeth", "dboh-2025"],
        markets: ["en-GB"],
      },
      {
        id: "KVA-02",
        statement: "In trials, children who had fluoride varnish had about 37% fewer decayed surfaces in baby teeth and 43% fewer in adult teeth (moderate-quality evidence).",
        numbers: [
          { min: 37, max: 37, unit: "percent", what: "baby teeth" },
          { min: 43, max: 43, unit: "percent", what: "adult teeth" },
        ],
        certainty: "usually",
        sources: ["marinho-2013"],
        outcomeStat: true,
      },
      {
        id: "KVA-03",
        statement: "After varnish, children may be asked not to eat or drink for a short time, maybe about 30 minutes; the dental team says how long.",
        numbers: [{ min: 30, max: 30, unit: "minute", what: "no food or drink after varnish (approximate)" }],
        certainty: "usually",
        sources: ["ada-fluoride-kids"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Florür uygulamasından sonra ne zaman yiyebilir?", answeredBy: ["KVA-03"] },
      ],
      "en-US": [
        { q: "Does fluoride varnish work?", answeredBy: ["KVA-02"] },
        { q: "How long after fluoride varnish can my child eat?", answeredBy: ["KVA-03"] },
      ],
      "en-GB": [
        { q: "What is fluoride varnish and does my child need it?", answeredBy: ["KVA-01", "KVA-02"] },
        { q: "How often should children have fluoride varnish?", answeredBy: ["KVA-01"] },
      ],
      de: [
        { q: "Hilft Fluoridlack gegen Karies?", answeredBy: ["KVA-02"] },
        { q: "Wann darf mein Kind nach dem Fluoridieren essen?", answeredBy: ["KVA-03"] },
      ],
      es: [
        { q: "¿El barniz de flúor ayuda contra las caries?", answeredBy: ["KVA-02"] },
        { q: "¿Cuándo puede comer después del flúor?", answeredBy: ["KVA-03"] },
      ],
      fr: [
        { q: "Le vernis fluoré protège-t-il des caries ?", answeredBy: ["KVA-02"] },
        { q: "Quand mon enfant peut-il manger après ?", answeredBy: ["KVA-03"] },
      ],
      pl: [
        { q: "Czy lakier fluorowy chroni przed próchnicą?", answeredBy: ["KVA-02"] },
        { q: "Kiedy dziecko może jeść po fluoryzacji?", answeredBy: ["KVA-03"] },
      ],
      ja: [
        { q: "フッ素塗布は虫歯に効きますか？", answeredBy: ["KVA-02"] },
        { q: "フッ素塗布の後いつから食べられますか？", answeredBy: ["KVA-03"] },
      ],
      ar: [
        { q: "هل يساعد ورنيش الفلورايد ضد التسوس؟", answeredBy: ["KVA-02"] },
        { q: "متى يمكن للطفل الأكل بعد الفلورايد؟", answeredBy: ["KVA-03"] },
      ],
    },
    warningSigns: [],
    doNotSay: [
      { pattern: /fluoride varnish (stops|blocks) (all )?(decay|cavities)/i, why: "Varnish reduces decay; it does not stop all of it.", example: "Fluoride varnish stops cavities." },
    ],
    usefulAngles: ["The short no-eating wait belongs to varnish, not to every check-up or cleaning."],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "fissure-sealants",
    prefix: "KSE",
    title: "Fissure sealants",
    topic: "children",
    services: ["children"],
    facts: [
      {
        id: "KSE-01",
        statement: "A sealant fills the grooves on the chewing surface of the back teeth so food and bacteria are not trapped there.",
        certainty: "established",
        sources: ["aapd-faq", "nhs-childrens-teeth"],
      },
      {
        id: "KSE-02",
        statement: "In trials in children, sealed back teeth got decay much less often over 2 years than unsealed ones.",
        numbers: [{ min: 2, max: 2, unit: "year", what: "follow-up (24 months)", role: "follow-up" }],
        certainty: "usually",
        sources: ["ahovuo-2017"],
        outcomeStat: true,
        individual: "The size of the benefit depended on how much decay the group had (Cochrane: 11% to 51% at 24 months, an absolute difference that is easy to misread).",
      },
      {
        id: "KSE-03",
        statement: "Sealants are usually placed when the adult back teeth come through, around 6 or 7 and again between 11 and 14, and are checked at visits.",
        numbers: [{ min: 6, max: 7, unit: "age-years", what: "first molars" }, { min: 11, max: 14, unit: "age-years", what: "second molars" }],
        certainty: "usually",
        sources: ["nhs-childrens-teeth"],
      },
      {
        id: "KSE-04",
        statement: "Sealants can protect the teeth for years: the NHS says up to 4 years, the AAPD says many years, and a worn sealant can be checked and topped up.",
        numbers: [{ min: 4, max: 4, unit: "year", what: "sealant lasts up to (NHS)" }],
        certainty: "usually",
        sources: ["nhs-childrens-teeth", "aapd-faq"],
        conflict: "NHS: lasts up to 4 years; AAPD: can protect teeth for many years.",
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Fissür örtücü nedir, gerekli mi?", answeredBy: ["KSE-01", "KSE-03"] },
        { q: "Fissür örtücü ne kadar dayanır?", answeredBy: ["KSE-04"] },
      ],
      "en-US": [
        { q: "Are dental sealants worth it for my kid?", answeredBy: ["KSE-01", "KSE-02"] },
        { q: "How long do sealants last?", answeredBy: ["KSE-04"] },
      ],
      "en-GB": [
        { q: "What are fissure sealants?", answeredBy: ["KSE-01"] },
        { q: "Does my child need fissure sealants?", answeredBy: ["KSE-01", "KSE-03"] },
      ],
      de: [
        { q: "Lohnt sich eine Fissurenversiegelung?", answeredBy: ["KSE-01", "KSE-02"] },
        { q: "Wie lange hält die Versiegelung?", answeredBy: ["KSE-04"] },
      ],
      es: [
        { q: "¿Sirven los selladores de fisuras?", answeredBy: ["KSE-01", "KSE-02"] },
        { q: "¿Cuánto duran los selladores?", answeredBy: ["KSE-04"] },
      ],
      fr: [
        { q: "Le scellement des sillons est-il utile ?", answeredBy: ["KSE-01", "KSE-02"] },
        { q: "Combien de temps dure un scellement ?", answeredBy: ["KSE-04"] },
      ],
      pl: [
        { q: "Czy lakowanie zębów ma sens?", answeredBy: ["KSE-01", "KSE-02"] },
        { q: "Jak długo trzyma się lak?", answeredBy: ["KSE-04"] },
      ],
      ja: [
        { q: "シーラントは必要ですか？", answeredBy: ["KSE-01", "KSE-03"] },
        { q: "シーラントはどれくらいもちますか？", answeredBy: ["KSE-04"] },
      ],
      ar: [
        { q: "هل سدادات الشقوق مفيدة للأطفال؟", answeredBy: ["KSE-01", "KSE-02"] },
        { q: "كم تدوم سدادات الشقوق؟", answeredBy: ["KSE-04"] },
      ],
    },
    warningSigns: [],
    doNotSay: [
      { pattern: /sealants? (make|makes) (teeth|molars) (cavity|decay)[- ]proof/i, why: "Sealants reduce decay; brushing and diet still matter.", example: "Sealants make molars cavity-proof." },
    ],
    usefulAngles: ["Sealants are checked at each visit: a worn sealant can be topped up."],
    evidenceNote: "Benefit depends on the group's decay rate; most trials are old (1970s) with a few from the 2010s. Duration differs: NHS up to 4 years, AAPD many years.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "baby-teeth-habits",
    prefix: "KBT",
    title: "Baby teeth, bottles and thumb sucking",
    topic: "children",
    services: ["children"],
    facts: [
      {
        id: "KBT-01",
        statement: "Nothing but water should go in a bedtime bottle.",
        certainty: "established",
        sources: ["aapd-faq"],
      },
      {
        id: "KBT-02",
        statement: "Baby teeth help children chew and speak clearly, and help guide the adult teeth into place.",
        certainty: "established",
        sources: ["aapd-faq"],
      },
      {
        id: "KBT-03",
        statement: "Thumb or finger sucking is usually only a problem if it goes on for a long time; if it continues past age 3 the dentist may suggest a mouth appliance.",
        numbers: [{ min: 3, max: 3, unit: "age-years", what: "age after which thumb sucking is assessed" }],
        certainty: "usually",
        sources: ["aapd-faq"],
      },
      {
        id: "KBT-04",
        statement: "By about age 21 the adult teeth have usually come through, including the wisdom teeth where there is room for them.",
        numbers: [{ min: 21, max: 21, unit: "age-years", what: "permanent teeth erupted by" }],
        certainty: "usually",
        sources: ["ada-eruption", "nhs-wisdom"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Süt dişleri nasıl olsa düşecek, tedavi etmek gerekir mi?", answeredBy: ["KBT-02"] },
        { q: "Parmak emmek dişleri bozar mı?", answeredBy: ["KBT-03"] },
      ],
      "en-US": [
        { q: "Do cavities in baby teeth really need fillings?", answeredBy: ["KBT-02"] },
        { q: "When should my child stop sucking their thumb?", answeredBy: ["KBT-03"] },
      ],
      "en-GB": [
        { q: "Why treat baby teeth if they fall out anyway?", answeredBy: ["KBT-02"] },
        { q: "Is thumb sucking bad for my child's teeth?", answeredBy: ["KBT-03"] },
      ],
      de: [
        { q: "Muss man Milchzähne behandeln?", answeredBy: ["KBT-02"] },
        { q: "Schadet Daumenlutschen den Zähnen?", answeredBy: ["KBT-03"] },
      ],
      es: [
        { q: "¿Hay que tratar las caries de los dientes de leche?", answeredBy: ["KBT-02"] },
        { q: "¿Chuparse el dedo deforma los dientes?", answeredBy: ["KBT-03"] },
      ],
      fr: [
        { q: "Faut-il soigner les dents de lait ?", answeredBy: ["KBT-02"] },
        { q: "Le pouce abîme-t-il les dents ?", answeredBy: ["KBT-03"] },
      ],
      pl: [
        { q: "Czy trzeba leczyć mleczaki?", answeredBy: ["KBT-02"] },
        { q: "Czy ssanie kciuka psuje zęby?", answeredBy: ["KBT-03"] },
      ],
      ja: [
        { q: "乳歯の虫歯は治療が必要ですか？", answeredBy: ["KBT-02"] },
        { q: "指しゃぶりはいつまでなら大丈夫ですか？", answeredBy: ["KBT-03"] },
      ],
      ar: [
        { q: "هل يجب علاج تسوس الأسنان اللبنية؟", answeredBy: ["KBT-02"] },
        { q: "هل مص الإبهام يضر الأسنان؟", answeredBy: ["KBT-03"] },
      ],
    },
    warningSigns: [
      { sign: "A child with toothache, facial swelling or fever", urgency: "same-day", sources: ["nhs-abscess"] },
    ],
    doNotSay: [
      { pattern: /baby teeth (don'?t|do not) (matter|need (treatment|fillings))/i, why: "Baby teeth guide the adult teeth and can hurt and get infected.", example: "Baby teeth don't matter because they fall out." },
    ],
    usefulAngles: ["Milk or juice in a bedtime bottle bathes the teeth in sugar all night."],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "sports-mouthguards",
    prefix: "MGD",
    title: "Sports mouthguards",
    topic: "emergencies",
    services: ["children", "orthodontics"],
    facts: [
      {
        id: "MGD-01",
        statement: "A mouthguard helps cushion a blow to the face and lowers the risk of broken teeth; it is worth wearing in contact sports and in others with a risk of falls, such as skating or gymnastics.",
        certainty: "established",
        sources: ["ada-mouthguards"],
      },
      {
        id: "MGD-02",
        statement: "A custom-made mouthguard is made to fit the mouth; ready-made stock mouthguards often fit poorly.",
        certainty: "usually",
        sources: ["ada-mouthguards"],
      },
      {
        id: "MGD-03",
        statement: "Replace a mouthguard when it is worn, damaged or loose; children need new ones more often because their mouths are growing.",
        certainty: "established",
        sources: ["ada-mouthguards"],
      },
      {
        id: "MGD-04",
        statement: "People with braces can wear a mouthguard; the orthodontist advises which type.",
        certainty: "established",
        sources: ["aao-living"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Çocuğum spor yaparken ağız koruyucu takmalı mı?", answeredBy: ["MGD-01"] },
        { q: "Hazır ağız koruyucu yeterli mi?", answeredBy: ["MGD-02"] },
      ],
      "en-US": [
        { q: "Does my kid need a mouthguard for basketball?", answeredBy: ["MGD-01"] },
        { q: "Are boil-and-bite mouthguards good enough?", answeredBy: ["MGD-02"] },
      ],
      "en-GB": [
        { q: "Should my child wear a gum shield for rugby?", answeredBy: ["MGD-01"] },
        { q: "Is a custom gum shield worth it?", answeredBy: ["MGD-02"] },
      ],
      de: [
        { q: "Braucht mein Kind beim Sport einen Zahnschutz?", answeredBy: ["MGD-01"] },
        { q: "Reicht ein Zahnschutz aus dem Laden?", answeredBy: ["MGD-02"] },
      ],
      es: [
        { q: "¿Mi hijo necesita protector bucal para deporte?", answeredBy: ["MGD-01"] },
        { q: "¿Sirven los protectores de farmacia?", answeredBy: ["MGD-02"] },
      ],
      fr: [
        { q: "Faut-il un protège-dents pour le sport ?", answeredBy: ["MGD-01"] },
        { q: "Un protège-dents du commerce suffit-il ?", answeredBy: ["MGD-02"] },
      ],
      pl: [
        { q: "Czy dziecko potrzebuje ochraniacza na zęby?", answeredBy: ["MGD-01"] },
        { q: "Czy ochraniacz ze sklepu wystarczy?", answeredBy: ["MGD-02"] },
      ],
      ja: [
        { q: "スポーツ用マウスガードは必要ですか？", answeredBy: ["MGD-01"] },
        { q: "市販のマウスガードで十分ですか？", answeredBy: ["MGD-02"] },
      ],
      ar: [
        { q: "هل يحتاج طفلي واقي أسنان أثناء الرياضة؟", answeredBy: ["MGD-01"] },
        { q: "هل الواقي الجاهز كافٍ؟", answeredBy: ["MGD-02"] },
      ],
    },
    warningSigns: [],
    doNotSay: [
      { pattern: /mouthguards? (prevents?|eliminates?) (all )?(dental )?injur/i, why: "They reduce risk; they do not prevent all injuries.", example: "A mouthguard prevents all dental injuries." },
    ],
    usefulAngles: ["Skating and gymnastics count too, not only contact sports."],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
];
