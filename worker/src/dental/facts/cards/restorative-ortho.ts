import type { FactCard } from "../types.js";
import { UNREVIEWED, CHECKED } from "./common.js";

export const RESTORATIVE_AND_ORTHO_CARDS: readonly FactCard[] = [
  {
    id: "crowns",
    prefix: "CRN",
    title: "Crowns",
    topic: "restorative",
    services: ["crowns and bridges"],
    facts: [
      {
        id: "CRN-01",
        statement: "A crown is a custom-made cover over the whole tooth, used for example after root canal treatment or when a large filling has weakened the tooth.",
        certainty: "established",
        sources: ["ohf-crowns", "nhs-dental-treatments"],
      },
      {
        id: "CRN-02",
        statement: "It usually takes two visits; a temporary crown protects the tooth while the crown is made.",
        numbers: [{ min: 2, max: 2, unit: "visit", what: "typical crown visits" }],
        certainty: "usually",
        individual: "Some ceramic crowns can be made and fitted on the same day.",
        sources: ["ohf-crowns", "nhs-dental-treatments"],
      },
      {
        id: "CRN-03",
        statement: "In studies, about 92 to 97% of crowns of the most common materials were still in use after 5 years.",
        numbers: [{ min: 92, max: 97, unit: "percent", what: "5-year crown survival, common materials" }, { min: 5, max: 5, unit: "year", what: "follow-up", role: "follow-up" }],
        certainty: "usually",
        sources: ["sailer-2015-sc"],
        conflict: "Feldspathic and silica-based ceramic crowns survived significantly less well and are not in the range.",
        outcomeStat: true,
      },
      {
        id: "CRN-04",
        statement: "To help a crown last, clean between the teeth daily and avoid biting very hard objects such as ice.",
        certainty: "established",
        sources: ["ohf-crowns"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Kaplamanın uzun süre dayanması için ne yapmalıyım?", answeredBy: ["CRN-04"] },
        { q: "Kaplama kaç seansta yapılır?", answeredBy: ["CRN-02"] },
      ],
      "en-US": [
        { q: "How long does a dental crown last?", answeredBy: ["CRN-03", "CRN-04"] },
        { q: "How many visits does a crown take?", answeredBy: ["CRN-02"] },
      ],
      "en-GB": [
        { q: "How long does a crown take to fit?", answeredBy: ["CRN-02"] },
        { q: "How do I look after a crown?", answeredBy: ["CRN-04"] },
      ],
      de: [
        { q: "Wie lange hält eine Zahnkrone?", answeredBy: ["CRN-03", "CRN-04"] },
        { q: "Wie viele Termine braucht eine Krone?", answeredBy: ["CRN-02"] },
      ],
      es: [
        { q: "¿Cuánto dura una corona dental?", answeredBy: ["CRN-03", "CRN-04"] },
        { q: "¿Cuántas citas se necesitan para una corona?", answeredBy: ["CRN-02"] },
      ],
      fr: [
        { q: "Combien de temps dure une couronne ?", answeredBy: ["CRN-03", "CRN-04"] },
        { q: "Combien de rendez-vous pour une couronne ?", answeredBy: ["CRN-02"] },
      ],
      pl: [
        { q: "Ile lat wytrzymuje korona?", answeredBy: ["CRN-03", "CRN-04"] },
        { q: "Ile wizyt trwa robienie korony?", answeredBy: ["CRN-02"] },
      ],
      ja: [
        { q: "被せ物はどれくらいもちますか？", answeredBy: ["CRN-03", "CRN-04"] },
        { q: "被せ物は何回の通院で入りますか？", answeredBy: ["CRN-02"] },
      ],
      ar: [
        { q: "كم سنة يدوم تاج الأسنان؟", answeredBy: ["CRN-03", "CRN-04"] },
        { q: "كم زيارة يحتاج تركيب التاج؟", answeredBy: ["CRN-02"] },
      ],
    },
    warningSigns: [
      { sign: "A crown that is loose, has come off, or a sharp edge or pain when biting", urgency: "soon", sources: ["ohf-crowns", "ada-emergencies"] },
    ],
    doNotSay: [
      { pattern: /crowns? (last|lasts) (a lifetime|forever|for life)/i, why: "No restoration lasts for life; also a hard-rule violation.", example: "A zirconia crown lasts a lifetime." },
    ],
    usefulAngles: ["Keep the temporary crown clean and avoid sticky food on it until the final crown."],
    evidenceNote: "Survival figures are 5-year pooled estimates from studies; longer-term crown figures were not read.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "bridges",
    prefix: "BRG",
    title: "Bridges",
    topic: "restorative",
    services: ["crowns and bridges"],
    facts: [
      {
        id: "BRG-01",
        statement: "A conventional bridge replaces a missing tooth by fixing a false tooth to crowns on the teeth either side of the gap.",
        certainty: "established",
        sources: ["ohf-bridges", "nhs-dental-treatments"],
      },
      {
        id: "BRG-02",
        statement: "An adhesive bridge is glued to the back of a neighbouring tooth and needs very little drilling.",
        certainty: "established",
        sources: ["ohf-bridges"],
      },
      {
        id: "BRG-03",
        statement: "In studies, about 86 to 94% of conventional bridges (crowns on the teeth either side) were still in use after 5 years, depending on the material.",
        numbers: [{ min: 86, max: 94, unit: "percent", what: "5-year survival of conventional bridges" }, { min: 5, max: 5, unit: "year", what: "follow-up", role: "follow-up" }],
        certainty: "usually",
        sources: ["pjetursson-2015-fdp"],
        individual: "The review covered conventional tooth-supported bridges only, not adhesive bridges.",
        outcomeStat: true,
      },
      {
        id: "BRG-04",
        statement: "Food collects under the false tooth, so it needs cleaning under it every day with special floss or interdental aids.",
        certainty: "established",
        sources: ["ohf-bridges"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Köprü için yan dişler küçültülür mü?", answeredBy: ["BRG-01", "BRG-02"] },
        { q: "Köprünün altı nasıl temizlenir?", answeredBy: ["BRG-04"] },
      ],
      "en-US": [
        { q: "Do they have to file down the teeth next to the gap for a bridge?", answeredBy: ["BRG-01", "BRG-02"] },
        { q: "How do you floss under a bridge?", answeredBy: ["BRG-04"] },
      ],
      "en-GB": [
        { q: "How long does a bridge last?", answeredBy: ["BRG-03"] },
        { q: "Do they have to file down my good teeth for a bridge?", answeredBy: ["BRG-01", "BRG-02"] },
      ],
      de: [
        { q: "Werden für eine Brücke die Nachbarzähne beschliffen?", answeredBy: ["BRG-01", "BRG-02"] },
        { q: "Wie reinige ich unter einer Brücke?", answeredBy: ["BRG-04"] },
      ],
      es: [
        { q: "¿Hay que tallar los dientes vecinos para un puente?", answeredBy: ["BRG-01", "BRG-02"] },
        { q: "¿Cómo se limpia debajo de un puente?", answeredBy: ["BRG-04"] },
      ],
      fr: [
        { q: "Faut-il tailler les dents voisines pour un bridge ?", answeredBy: ["BRG-01", "BRG-02"] },
        { q: "Comment nettoyer sous un bridge ?", answeredBy: ["BRG-04"] },
      ],
      pl: [
        { q: "Czy pod most szlifuje się sąsiednie zęby?", answeredBy: ["BRG-01", "BRG-02"] },
        { q: "Jak czyścić pod mostem?", answeredBy: ["BRG-04"] },
      ],
      ja: [
        { q: "ブリッジのために隣の歯を削りますか？", answeredBy: ["BRG-01", "BRG-02"] },
        { q: "ブリッジの下はどう掃除しますか？", answeredBy: ["BRG-04"] },
      ],
      ar: [
        { q: "هل تُبرد الأسنان المجاورة لتركيب الجسر؟", answeredBy: ["BRG-01", "BRG-02"] },
        { q: "كيف أنظف تحت جسر الأسنان؟", answeredBy: ["BRG-04"] },
      ],
    },
    warningSigns: [
      { sign: "A bridge that moves, or pain or swelling at one of its supporting teeth", urgency: "soon", sources: ["ohf-bridges", "ohf-crowns"] },
    ],
    doNotSay: [
      { pattern: /bridges? (last|lasts) (a lifetime|forever)/i, why: "No restoration lasts for life.", example: "A bridge lasts forever." },
    ],
    usefulAngles: ["The daily job most bridge wearers miss: threading floss under the false tooth."],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "veneers",
    prefix: "VEN",
    title: "Veneers",
    topic: "restorative",
    services: ["veneers"],
    facts: [
      {
        id: "VEN-01",
        statement: "A veneer is a thin covering fixed to the front of a tooth; usually a small amount of enamel is removed first.",
        certainty: "usually",
        sources: ["ohf-veneers"],
      },
      {
        id: "VEN-02",
        statement: "In studies, about 89% of ceramic veneers were still in place after a median of 9 years.",
        numbers: [
          { min: 89, max: 89, unit: "percent", what: "ceramic veneer survival (95% CI 84-94%)" },
          { min: 9, max: 9, unit: "year", what: "median follow-up", role: "follow-up" },
        ],
        certainty: "usually",
        sources: ["morimoto-2016"],
        outcomeStat: true,
      },
      {
        id: "VEN-03",
        statement: "Veneers can chip, crack or come loose; chipping is the most common problem.",
        certainty: "sometimes",
        sources: ["ohf-veneers", "morimoto-2016"],
      },
      {
        id: "VEN-04",
        statement: "Veneers do not change colour with whitening.",
        certainty: "established",
        sources: ["ohf-whitening", "nhs-whitening"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Yaprak porselen için dişler kesilir mi?", answeredBy: ["VEN-01"] },
        { q: "Lamina kırılır mı?", answeredBy: ["VEN-03"] },
      ],
      "en-US": [
        { q: "Do veneers ruin your natural teeth?", answeredBy: ["VEN-01"] },
        { q: "How long do porcelain veneers last?", answeredBy: ["VEN-02", "VEN-03"] },
      ],
      "en-GB": [
        { q: "Are veneers reversible?", answeredBy: ["VEN-01"] },
        { q: "Veneers or whitening?", answeredBy: ["VEN-04"] },
      ],
      de: [
        { q: "Werden für Veneers die Zähne abgeschliffen?", answeredBy: ["VEN-01"] },
        { q: "Wie lange halten Veneers?", answeredBy: ["VEN-02", "VEN-03"] },
      ],
      es: [
        { q: "¿Hay que limar los dientes para las carillas?", answeredBy: ["VEN-01"] },
        { q: "¿Cuánto duran las carillas?", answeredBy: ["VEN-02", "VEN-03"] },
      ],
      fr: [
        { q: "Faut-il limer les dents pour des facettes ?", answeredBy: ["VEN-01"] },
        { q: "Combien de temps durent les facettes ?", answeredBy: ["VEN-02", "VEN-03"] },
      ],
      pl: [
        { q: "Czy pod licówki szlifuje się zęby?", answeredBy: ["VEN-01"] },
        { q: "Ile wytrzymują licówki?", answeredBy: ["VEN-02", "VEN-03"] },
      ],
      ja: [
        { q: "ラミネートベニアは歯を削りますか？", answeredBy: ["VEN-01"] },
        { q: "ベニアはどれくらいもちますか？", answeredBy: ["VEN-02", "VEN-03"] },
      ],
      ar: [
        { q: "هل تُبرد الأسنان لتركيب الفينير؟", answeredBy: ["VEN-01"] },
        { q: "كم تدوم قشور الأسنان؟", answeredBy: ["VEN-02", "VEN-03"] },
      ],
    },
    warningSigns: [
      { sign: "A veneer that has chipped, cracked or come off", urgency: "soon", sources: ["ohf-veneers"] },
    ],
    doNotSay: [
      { pattern: /veneers? (need|needs|require|requires) no (drilling|preparation)/i, why: "Usually some enamel is removed; 'no-prep' is a specific case, not the rule.", example: "Veneers need no drilling at all." },
      { pattern: /veneers? (last|lasts) (a lifetime|forever)/i, why: "No restoration lasts for life.", example: "Veneers last a lifetime." },
    ],
    usefulAngles: ["Removing enamel is not undone: the decision is long-term."],
    evidenceNote: "Survival is for ceramic laminate veneers; composite veneer figures were not read. Whitening before veneers are made is common advice, but no source read states it; not stated as a fact.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "fillings",
    prefix: "FIL",
    title: "Fillings and amalgam",
    topic: "restorative",
    services: ["fillings and decay"],
    facts: [
      {
        id: "FIL-01",
        statement: "A filling repairs a hole in a tooth caused by decay.",
        certainty: "established",
        sources: ["nhs-dental-treatments"],
      },
      {
        id: "FIL-02",
        statement: "Since January 2025 dental amalgam is no longer used in the EU, except where it is judged strictly necessary for a patient's specific medical needs.",
        numbers: [{ min: 2025, max: 2025, unit: "year", what: "EU amalgam phase-out" }],
        certainty: "established",
        individual: "A temporary derogation in some member states ended on 30 June 2026; outside the EU the rules differ.",
        sources: ["ec-mercury"],
        markets: ["de", "es", "fr", "pl"],
      },
      {
        id: "FIL-03",
        statement: "A worn or broken filling can cause sensitivity and should be checked.",
        certainty: "usually",
        sources: ["ada-sensitive"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Dolgu ne işe yarar?", answeredBy: ["FIL-01"] },
        { q: "Eski dolgu hassasiyet yapar mı?", answeredBy: ["FIL-03"] },
      ],
      "en-US": [
        { q: "Do I need a filling for a cavity?", answeredBy: ["FIL-01"] },
        { q: "Can an old filling make my tooth sensitive?", answeredBy: ["FIL-03"] },
      ],
      "en-GB": [
        { q: "What does a filling fix?", answeredBy: ["FIL-01"] },
        { q: "Can a worn filling cause sensitivity?", answeredBy: ["FIL-03"] },
      ],
      de: [
        { q: "Werden noch Amalgamfüllungen gemacht?", answeredBy: ["FIL-02"] },
        { q: "Kann eine alte Füllung den Zahn empfindlich machen?", answeredBy: ["FIL-03"] },
      ],
      es: [
        { q: "¿Todavía se usan empastes de amalgama?", answeredBy: ["FIL-02"] },
        { q: "¿Un empaste viejo puede causar sensibilidad?", answeredBy: ["FIL-03"] },
      ],
      fr: [
        { q: "Les plombages à l'amalgame sont-ils encore utilisés ?", answeredBy: ["FIL-02"] },
        { q: "Un vieux plombage peut-il rendre la dent sensible ?", answeredBy: ["FIL-03"] },
      ],
      pl: [
        { q: "Czy nadal zakłada się plomby amalgamatowe?", answeredBy: ["FIL-02"] },
        { q: "Czy stara plomba może powodować nadwrażliwość?", answeredBy: ["FIL-03"] },
      ],
      ja: [
        { q: "虫歯の詰め物は何のためにしますか？", answeredBy: ["FIL-01"] },
        { q: "古い詰め物でしみることはありますか？", answeredBy: ["FIL-03"] },
      ],
      ar: [
        { q: "ما فائدة حشوة الأسنان؟", answeredBy: ["FIL-01"] },
        { q: "هل يمكن أن تسبب الحشوة القديمة حساسية؟", answeredBy: ["FIL-03"] },
      ],
    },
    warningSigns: [
      { sign: "A filling that has fallen out, a sharp edge, or pain on biting", urgency: "soon", sources: ["ada-sensitive", "ada-emergencies"] },
    ],
    doNotSay: [
      { pattern: /amalgam fillings? (are|is) (poisonous|toxic|dangerous)/i, why: "The EU phase-out is environmental and precautionary; scaring patients with intact fillings is not supported by the sources read.", example: "Amalgam fillings are poisonous and must come out." },
    ],
    usefulAngles: ["An intact old filling does not need replacing just because of its material: ask what the dentist sees."],
    evidenceNote: "No source read gives filling lifespans; none stated. Whether intact amalgams should be replaced is a reviewer question (the angle reflects mainstream advice, not a source read).",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "clear-aligners",
    prefix: "ALN",
    title: "Clear aligners: wear and drinks",
    topic: "orthodontics",
    services: ["orthodontics"],
    facts: [
      {
        id: "ALN-01",
        statement: "Aligners are worn 20 to 22 hours a day, or as the orthodontist prescribes.",
        numbers: [{ min: 20, max: 22, unit: "hours-per-day", what: "aligner wear time" }],
        certainty: "established",
        sources: ["aao-aligners"],
      },
      {
        id: "ALN-02",
        statement: "With aligners in, drink only water: other drinks trapped under the tray can cause decay and stain the aligner and teeth.",
        certainty: "established",
        sources: ["aao-aligners"],
      },
      {
        id: "ALN-03",
        statement: "Take the aligners out to eat, and clean the teeth before putting them back.",
        certainty: "established",
        sources: ["aao-living", "aao-aligners"],
      },
      {
        id: "ALN-04",
        statement: "Each set of aligners is usually worn for 1 to 2 weeks before the next.",
        numbers: [{ min: 1, max: 2, unit: "week", what: "time per aligner set" }],
        certainty: "usually",
        sources: ["aao-aligners"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Şeffaf plakla çay ya da kahve içebilir miyim?", answeredBy: ["ALN-02"] },
        { q: "Plakları günde kaç saat takmalıyım?", answeredBy: ["ALN-01"] },
      ],
      "en-US": [
        { q: "Can I drink coffee with my aligners in?", answeredBy: ["ALN-02"] },
        { q: "How many hours a day do I need to wear aligners?", answeredBy: ["ALN-01"] },
      ],
      "en-GB": [
        { q: "Can I drink tea with my aligners in?", answeredBy: ["ALN-02"] },
        { q: "How many hours a day do I need to wear aligners?", answeredBy: ["ALN-01"] },
      ],
      de: [
        { q: "Darf ich mit Alignern Kaffee trinken?", answeredBy: ["ALN-02"] },
        { q: "Wie viele Stunden am Tag muss ich die Schienen tragen?", answeredBy: ["ALN-01"] },
      ],
      es: [
        { q: "¿Puedo beber café con los alineadores puestos?", answeredBy: ["ALN-02"] },
        { q: "¿Cuántas horas al día hay que llevarlos?", answeredBy: ["ALN-01"] },
      ],
      fr: [
        { q: "Peut-on boire du café avec les gouttières ?", answeredBy: ["ALN-02"] },
        { q: "Combien d'heures par jour faut-il les porter ?", answeredBy: ["ALN-01"] },
      ],
      pl: [
        { q: "Czy mogę pić kawę w nakładkach?", answeredBy: ["ALN-02"] },
        { q: "Ile godzin dziennie nosić nakładki?", answeredBy: ["ALN-01"] },
      ],
      ja: [
        { q: "マウスピース矯正中にコーヒーを飲んでもいいですか？", answeredBy: ["ALN-02"] },
        { q: "1日何時間つける必要がありますか？", answeredBy: ["ALN-01"] },
      ],
      ar: [
        { q: "هل يمكنني شرب القهوة مع التقويم الشفاف؟", answeredBy: ["ALN-02"] },
        { q: "كم ساعة يجب ارتداء التقويم الشفاف يوميًا؟", answeredBy: ["ALN-01"] },
      ],
    },
    warningSigns: [
      { sign: "An aligner that cracks, no longer fits, or rubs a sore that does not heal", urgency: "soon", sources: ["aao-aligners", "aao-living"] },
    ],
    doNotSay: [
      { pattern: /only (water|stains?)\b.*\bbecause (it|they|coffee|tea) stains?/i, why: "Staining alone is not the main reason; decay from trapped sugar or acid is (KM-47).", example: "Only water with aligners in, because coffee stains them." },
      { pattern: /take the drinks? out/i, why: "The aligners come out, not the drinks (KM-36).", example: "Take the drinks out before wearing aligners." },
    ],
    usefulAngles: [
      "Why water only: a sugary drink under the tray is held against the teeth.",
      "The hours count: time out of the mouth is time the teeth are not being moved.",
    ],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "braces",
    prefix: "BRC",
    title: "Fixed braces",
    topic: "orthodontics",
    services: ["orthodontics", "children"],
    facts: [
      {
        id: "BRC-01",
        statement: "A fixed brace usually stays on for 1 to 2 years.",
        numbers: [{ min: 1, max: 2, unit: "year", what: "fixed brace treatment time" }],
        certainty: "usually",
        sources: ["nhs-braces"],
      },
      {
        id: "BRC-02",
        statement: "With braces, brush after meals and at night, and clean under the wire with an interdental brush every day.",
        certainty: "established",
        sources: ["nhs-braces", "aao-living"],
      },
      {
        id: "BRC-03",
        statement: "Hard and sticky food can damage brackets and should be avoided during treatment; sugary food and drink raise the risk of decay around them.",
        certainty: "established",
        sources: ["aao-living", "nhs-braces"],
      },
      {
        id: "BRC-04",
        statement: "Some soreness after the brace is fitted is common and temporary.",
        certainty: "usually",
        sources: ["aao-living"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Tel tedavisi ne kadar sürer?", answeredBy: ["BRC-01"] },
        { q: "Tellerle neler yenmez?", answeredBy: ["BRC-03"] },
      ],
      "en-US": [
        { q: "How long will I have to wear braces?", answeredBy: ["BRC-01"] },
        { q: "What foods can't you eat with braces?", answeredBy: ["BRC-03"] },
      ],
      "en-GB": [
        { q: "How long do braces stay on?", answeredBy: ["BRC-01"] },
        { q: "How do I clean my teeth with a fixed brace?", answeredBy: ["BRC-02"] },
      ],
      de: [
        { q: "Wie lange muss man eine feste Zahnspange tragen?", answeredBy: ["BRC-01"] },
        { q: "Was darf man mit Zahnspange nicht essen?", answeredBy: ["BRC-03"] },
      ],
      es: [
        { q: "¿Cuánto tiempo se llevan los brackets?", answeredBy: ["BRC-01"] },
        { q: "¿Qué no se puede comer con brackets?", answeredBy: ["BRC-03"] },
      ],
      fr: [
        { q: "Combien de temps dure un appareil dentaire ?", answeredBy: ["BRC-01"] },
        { q: "Que ne pas manger avec des bagues ?", answeredBy: ["BRC-03"] },
      ],
      pl: [
        { q: "Jak długo nosi się aparat stały?", answeredBy: ["BRC-01"] },
        { q: "Czego nie jeść z aparatem?", answeredBy: ["BRC-03"] },
      ],
      ja: [
        { q: "ワイヤー矯正はどれくらいかかりますか？", answeredBy: ["BRC-01"] },
        { q: "矯正中に食べてはいけないものは？", answeredBy: ["BRC-03"] },
      ],
      ar: [
        { q: "كم مدة تقويم الأسنان الثابت؟", answeredBy: ["BRC-01"] },
        { q: "ما الأطعمة الممنوعة مع التقويم؟", answeredBy: ["BRC-03"] },
      ],
    },
    warningSigns: [
      { sign: "A broken bracket or a wire that pokes and cuts the cheek", urgency: "soon", sources: ["aao-living"] },
    ],
    doNotSay: [],
    usefulAngles: ["White marks around brackets are decay starting: the cleaning under the wire is what keeps them away."],
    evidenceNote: "The 'white marks' angle is mainstream orthodontic teaching but not stated in a source read; reviewer to confirm.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "retainers",
    prefix: "RET",
    title: "Retainers after orthodontic treatment",
    topic: "orthodontics",
    services: ["orthodontics"],
    facts: [
      {
        id: "RET-01",
        statement: "Without a retainer after treatment, teeth tend to move back towards their old position.",
        certainty: "established",
        sources: ["littlewood-2023"],
      },
      {
        id: "RET-02",
        statement: "The orthodontist decides which retainer and how long to wear it; the evidence does not show one type of retainer is better than another.",
        certainty: "uncertain",
        sources: ["nhs-braces", "littlewood-2023"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Pekiştirme plağını ne kadar süre takmalıyım?", answeredBy: ["RET-02"] },
        { q: "Sabit retainer mı hareketli plak mı?", answeredBy: ["RET-02"] },
      ],
      "en-US": [
        { q: "Do I have to wear my retainer forever?", answeredBy: ["RET-02"] },
        { q: "What happens if I stop wearing my retainer?", answeredBy: ["RET-01"] },
      ],
      "en-GB": [
        { q: "How long do I need to wear a retainer?", answeredBy: ["RET-02"] },
        { q: "Fixed or removable retainer?", answeredBy: ["RET-02"] },
      ],
      de: [
        { q: "Wie lange muss ich den Retainer tragen?", answeredBy: ["RET-02"] },
        { q: "Was passiert, wenn ich den Retainer weglasse?", answeredBy: ["RET-01"] },
      ],
      es: [
        { q: "¿Cuánto tiempo hay que llevar el retenedor?", answeredBy: ["RET-02"] },
        { q: "¿Qué pasa si dejo de usarlo?", answeredBy: ["RET-01"] },
      ],
      fr: [
        { q: "Combien de temps porter la contention ?", answeredBy: ["RET-02"] },
        { q: "Contention fixe ou amovible ?", answeredBy: ["RET-02"] },
      ],
      pl: [
        { q: "Jak długo nosić retainer?", answeredBy: ["RET-02"] },
        { q: "Co się stanie, jak przestanę go nosić?", answeredBy: ["RET-01"] },
      ],
      ja: [
        { q: "リテーナーはいつまでつける必要がありますか？", answeredBy: ["RET-02"] },
        { q: "リテーナーをやめると歯は戻りますか？", answeredBy: ["RET-01"] },
      ],
      ar: [
        { q: "كم مدة ارتداء المثبت بعد التقويم؟", answeredBy: ["RET-02"] },
        { q: "ماذا يحدث إذا توقفت عن ارتداء المثبت؟", answeredBy: ["RET-01"] },
      ],
    },
    warningSigns: [{ sign: "A fixed retainer wire that has come loose", urgency: "soon", sources: ["littlewood-2023", "nhs-braces"] }],
    doNotSay: [
      { pattern: /teeth (will )?(stay|remain) straight (for ever|forever|without (a )?retainer)/i, why: "Teeth tend to relapse without retention.", example: "After braces, teeth stay straight forever." },
    ],
    usefulAngles: ["The retainer is part of the treatment, not an optional extra."],
    evidenceNote: "Which retainer and for how long: low to very low certainty (Cochrane 2023).",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "dentures",
    prefix: "DNT",
    title: "Living with dentures",
    topic: "restorative",
    services: ["dentures"],
    facts: [
      {
        id: "DNT-01",
        statement: "Brush dentures twice a day, morning and evening, with soft soap or washing-up liquid rather than toothpaste.",
        numbers: [{ min: 2, max: 2, unit: "times-per-day", what: "denture cleaning" }],
        certainty: "established",
        sources: ["nhs-dentures"],
      },
      {
        id: "DNT-02",
        statement: "Take dentures out at night unless the dentist advises otherwise.",
        certainty: "established",
        sources: ["nhs-dentures"],
      },
      {
        id: "DNT-03",
        statement: "It can take a few weeks to get used to new dentures.",
        certainty: "usually",
        sources: ["nhs-dentures"],
      },
      {
        id: "DNT-04",
        statement: "Dentures can loosen over the years as the gums and jawbone change shape, so they still need regular check-ups.",
        certainty: "usually",
        sources: ["nhs-dentures"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Protezle uyunur mu?", answeredBy: ["DNT-02"] },
        { q: "Protez neden zamanla gevşer?", answeredBy: ["DNT-04"] },
      ],
      "en-US": [
        { q: "Should I sleep with my dentures in?", answeredBy: ["DNT-02"] },
        { q: "How do I clean my dentures?", answeredBy: ["DNT-01"] },
      ],
      "en-GB": [
        { q: "Can I use toothpaste on my dentures?", answeredBy: ["DNT-01"] },
        { q: "Why are my dentures loose?", answeredBy: ["DNT-04"] },
      ],
      de: [
        { q: "Soll ich die Prothese nachts herausnehmen?", answeredBy: ["DNT-02"] },
        { q: "Warum sitzt meine Prothese locker?", answeredBy: ["DNT-04"] },
      ],
      es: [
        { q: "¿Hay que quitarse la dentadura para dormir?", answeredBy: ["DNT-02"] },
        { q: "¿Por qué se mueve la dentadura?", answeredBy: ["DNT-04"] },
      ],
      fr: [
        { q: "Faut-il enlever son dentier la nuit ?", answeredBy: ["DNT-02"] },
        { q: "Pourquoi mon dentier bouge-t-il ?", answeredBy: ["DNT-04"] },
      ],
      pl: [
        { q: "Czy wyjmować protezę na noc?", answeredBy: ["DNT-02"] },
        { q: "Dlaczego proteza się rusza?", answeredBy: ["DNT-04"] },
      ],
      ja: [
        { q: "入れ歯は寝るときに外すべきですか？", answeredBy: ["DNT-02"] },
        { q: "入れ歯がゆるくなるのはなぜですか？", answeredBy: ["DNT-04"] },
      ],
      ar: [
        { q: "هل أنزع طقم الأسنان أثناء النوم؟", answeredBy: ["DNT-02"] },
        { q: "لماذا أصبح طقم الأسنان غير ثابت؟", answeredBy: ["DNT-04"] },
      ],
    },
    warningSigns: [
      { sign: "A sore spot that does not heal, or a denture that causes pain", urgency: "soon", sources: ["nhs-dentures"] },
      { sign: "A mouth ulcer under a denture lasting more than 3 weeks", urgency: "soon", sources: ["nhs-mouth-cancer-symptoms"] },
    ],
    doNotSay: [
      { pattern: /clean (your )?dentures? with (regular )?toothpaste/i, why: "Toothpaste can damage dentures (NHS).", example: "Clean your dentures with toothpaste twice a day." },
    ],
    usefulAngles: ["Denture wearers still need check-ups: the gums, bone and the rest of the mouth change."],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
];
