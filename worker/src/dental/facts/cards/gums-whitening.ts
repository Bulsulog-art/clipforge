import type { FactCard } from "../types.js";
import { UNREVIEWED, CHECKED } from "./common.js";

export const GUM_AND_WHITENING_CARDS: readonly FactCard[] = [
  {
    id: "bleeding-gums",
    prefix: "GUM",
    title: "Bleeding gums and gingivitis",
    topic: "gums",
    services: ["gums", "cleaning"],
    facts: [
      {
        id: "GUM-01",
        statement: "Gums that bleed when brushing or flossing, or look red and swollen, are a sign of gum inflammation caused by plaque.",
        certainty: "established",
        sources: ["nhs-gum-disease", "ada-gum-disease"],
      },
      {
        id: "GUM-02",
        statement: "Gum inflammation is neither normal nor inevitable.",
        certainty: "established",
        sources: ["efp-periodontitis"],
      },
      {
        id: "GUM-03",
        statement: "At the gingivitis stage the damage is reversible: professional cleaning and good daily cleaning usually bring the gums back to health.",
        certainty: "usually",
        sources: ["ada-gum-disease"],
      },
      {
        id: "GUM-04",
        statement: "Keep brushing twice a day and cleaning between the teeth daily, and see a dentist if your gums bleed.",
        numbers: [{ min: 2, max: 2, unit: "times-per-day", what: "brushing" }],
        certainty: "established",
        sources: ["nhs-gum-disease", "ada-gum-disease"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Diş etim fırçalarken kanıyor, normal mi?", answeredBy: ["GUM-01", "GUM-02"] },
        { q: "Diş etim kanıyorsa fırçalamayı bırakmalı mıyım?", answeredBy: ["GUM-04"] },
      ],
      "en-US": [
        { q: "Is it normal for my gums to bleed when I floss?", answeredBy: ["GUM-01", "GUM-02"] },
        { q: "Should I stop brushing if my gums bleed?", answeredBy: ["GUM-04"] },
      ],
      "en-GB": [
        { q: "Why do my gums bleed when I brush?", answeredBy: ["GUM-01", "GUM-02"] },
        { q: "Should I keep brushing if my gums bleed?", answeredBy: ["GUM-04"] },
      ],
      de: [
        { q: "Ist Zahnfleischbluten beim Putzen normal?", answeredBy: ["GUM-01", "GUM-02"] },
        { q: "Soll ich bei Zahnfleischbluten weniger putzen?", answeredBy: ["GUM-04"] },
      ],
      es: [
        { q: "¿Es normal que sangren las encías al cepillarme?", answeredBy: ["GUM-01", "GUM-02"] },
        { q: "¿Debo dejar de cepillar si sangra?", answeredBy: ["GUM-04"] },
      ],
      fr: [
        { q: "Est-ce normal que mes gencives saignent ?", answeredBy: ["GUM-01", "GUM-02"] },
        { q: "Faut-il arrêter de brosser quand ça saigne ?", answeredBy: ["GUM-04"] },
      ],
      pl: [
        { q: "Czy krwawienie dziąseł przy myciu jest normalne?", answeredBy: ["GUM-01", "GUM-02"] },
        { q: "Czy przestać myć, gdy dziąsła krwawią?", answeredBy: ["GUM-04"] },
      ],
      ja: [
        { q: "歯みがきで歯ぐきから血が出るのは普通ですか？", answeredBy: ["GUM-01", "GUM-02"] },
        { q: "血が出るなら歯みがきをやめたほうがいいですか？", answeredBy: ["GUM-04"] },
      ],
      ar: [
        { q: "هل نزيف اللثة عند التنظيف أمر طبيعي؟", answeredBy: ["GUM-01", "GUM-02"] },
        { q: "هل أتوقف عن التنظيف إذا نزفت اللثة؟", answeredBy: ["GUM-04"] },
      ],
    },
    warningSigns: [
      { sign: "Very sore, swollen gums, or teeth that feel loose", urgency: "same-day", sources: ["nhs-gum-disease"] },
      { sign: "Bleeding that keeps coming back despite good cleaning", urgency: "soon", sources: ["nhs-gum-disease", "ada-gum-disease"] },
    ],
    doNotSay: [
      { pattern: /bleeding gums (are|is) normal/i, why: "Bleeding is a sign of inflammation (KM-46).", example: "A little bleeding gums is normal." },
      { pattern: /stop (brushing|flossing) (the area )?(if|when|until) (it|they|your gums) (bleed|stop)/i, why: "Stopping lets plaque build up and the bleeding continue.", example: "Stop brushing the area until it stops bleeding." },
    ],
    usefulAngles: [
      "Bleeding usually settles once plaque is cleaned away daily; bleeding that does not settle is worth a check.",
      "Smokers can have gum disease with less visible bleeding.",
    ],
    evidenceNote: "The TR rewrite's 'bleeding usually settles in one to two weeks' is mainstream teaching but no source read gives a time; not stated as a fact here.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "periodontitis",
    prefix: "PER",
    title: "Periodontitis (advanced gum disease)",
    topic: "gums",
    services: ["gums", "cleaning"],
    facts: [
      {
        id: "PER-01",
        statement: "Periodontitis is a chronic inflammatory disease that destroys the gum and bone holding the teeth, and can loosen them.",
        certainty: "established",
        sources: ["efp-periodontitis", "ada-gum-disease"],
      },
      {
        id: "PER-02",
        statement: "It usually progresses slowly and often goes unnoticed for a long time.",
        certainty: "usually",
        sources: ["efp-periodontitis"],
      },
      {
        id: "PER-03",
        statement: "With treatment and good daily cleaning its progress can usually be stopped completely; in some cases surgery can rebuild some of the lost bone.",
        certainty: "usually",
        sources: ["efp-periodontitis", "nhs-gum-disease"],
      },
      {
        id: "PER-04",
        statement: "After treatment, supportive care visits are usually every 3 to 6 months.",
        numbers: [{ min: 3, max: 6, unit: "month", what: "supportive periodontal care interval" }],
        certainty: "usually",
        sources: ["efp-periodontitis"],
      },
      {
        id: "PER-05",
        statement: "Severe gum disease is among the most common conditions in the world: the WHO estimates more than a billion cases.",
        numbers: [{ min: 1e9, max: 1e9, unit: "cases", what: "severe periodontitis worldwide (WHO estimate, more than)" }],
        certainty: "established",
        sources: ["who-oral-health"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Diş eti hastalığı tedavi edilebilir mi?", answeredBy: ["PER-03"] },
        { q: "Dişlerim sallanıyor, kurtarılabilir mi?", answeredBy: ["PER-01", "PER-03"] },
      ],
      "en-US": [
        { q: "Can periodontal disease be reversed?", answeredBy: ["PER-03"] },
        { q: "How often do I need gum maintenance visits after treatment?", answeredBy: ["PER-04"] },
      ],
      "en-GB": [
        { q: "Is gum disease curable?", answeredBy: ["PER-03"] },
        { q: "Will I lose my teeth with periodontitis?", answeredBy: ["PER-01", "PER-03"] },
      ],
      de: [
        { q: "Ist Parodontitis heilbar?", answeredBy: ["PER-03"] },
        { q: "Was passiert bei einer Parodontitis-Behandlung?", answeredBy: ["PER-03", "PER-04"] },
      ],
      es: [
        { q: "¿La periodontitis tiene cura?", answeredBy: ["PER-03"] },
        { q: "¿Se me van a caer los dientes por piorrea?", answeredBy: ["PER-01", "PER-03"] },
      ],
      fr: [
        { q: "La parodontite se soigne-t-elle ?", answeredBy: ["PER-03"] },
        { q: "Vais-je perdre mes dents avec une parodontite ?", answeredBy: ["PER-01", "PER-03"] },
      ],
      pl: [
        { q: "Czy paradontozę da się wyleczyć?", answeredBy: ["PER-03"] },
        { q: "Czy przez paradontozę stracę zęby?", answeredBy: ["PER-01", "PER-03"] },
      ],
      ja: [
        { q: "歯周病は治りますか？", answeredBy: ["PER-03"] },
        { q: "歯がぐらぐらしても残せますか？", answeredBy: ["PER-01", "PER-03"] },
      ],
      ar: [
        { q: "هل يمكن علاج التهاب دواعم السن؟", answeredBy: ["PER-03"] },
        { q: "هل سأفقد أسناني بسبب أمراض اللثة؟", answeredBy: ["PER-01", "PER-03"] },
      ],
    },
    warningSigns: [
      { sign: "Teeth becoming loose or moving", urgency: "same-day", sources: ["nhs-gum-disease"] },
      { sign: "Receding gums, persistent bad breath or a changed bite", urgency: "soon", sources: ["ada-gum-disease"] },
    ],
    doNotSay: [
      { pattern: /periodontitis (can be )?(fully )?(cured|reversed)/i, why: "Periodontitis is managed and its progress halted; lost support is not simply reversed.", example: "Periodontitis can be fully reversed with a deep clean." },
    ],
    usefulAngles: [
      "Gum disease often causes no pain: bleeding and receding gums are the early clues.",
      "Smoking hides bleeding and makes treatment work less well.",
    ],
    evidenceNote: "Weak prevalence evidence: Kassebaum 2014 gave 11.2% severe periodontitis (1990 to 2010, ages 15+), now outdated; WHO 2025 gives only 'more than 1 billion cases'. The percentage was dropped.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "whitening-safety",
    prefix: "WHT",
    title: "Who may whiten teeth, and with what",
    topic: "whitening",
    services: ["whitening"],
    facts: [
      {
        id: "WHT-01",
        statement: "In the EU, whitening products with more than 0.1% and up to 6% hydrogen peroxide may be sold only to dental practitioners, and each course starts with a dental professional.",
        numbers: [{ min: 0.1, max: 6, unit: "percent", what: "hydrogen peroxide allowed under dental supervision" }],
        certainty: "established",
        sources: ["eu-2011-84"],
        markets: ["de", "es", "fr", "pl", "en-GB"],
      },
      {
        id: "WHT-02",
        statement: "Under EU rules these whitening products must not be used on anyone under 18.",
        numbers: [{ min: 18, max: 18, unit: "age-years", what: "minimum age for peroxide whitening (EU)" }],
        certainty: "established",
        sources: ["eu-2011-84", "nhs-whitening"],
        markets: ["de", "es", "fr", "pl", "en-GB"],
      },
      {
        id: "WHT-03",
        statement: "Whitening by beauticians or at kiosks is illegal in the UK and EU, and salon or online kits may harm teeth and gums.",
        certainty: "established",
        sources: ["ohf-whitening", "nhs-whitening"],
        markets: ["de", "es", "fr", "pl", "en-GB"],
      },
      {
        id: "WHT-04",
        statement: "Whitening only lightens natural teeth; it does not change the colour of crowns, veneers, dentures or implants.",
        certainty: "established",
        sources: ["nhs-whitening", "ohf-whitening"],
      },
      {
        id: "WHT-05",
        statement: "Whitening is not recommended during pregnancy or breastfeeding, or for people with unhealthy teeth or gums.",
        certainty: "established",
        sources: ["nhs-whitening"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Beyazlatma kaplamaları da beyazlatır mı?", answeredBy: ["WHT-04"] },
        { q: "Hamileyken diş beyazlatma yapılır mı?", answeredBy: ["WHT-05"] },
      ],
      "en-US": [
        { q: "Can I whiten my teeth while pregnant?", answeredBy: ["WHT-05"] },
        { q: "Do whitening strips work on crowns?", answeredBy: ["WHT-04"] },
      ],
      "en-GB": [
        { q: "Is it legal to have teeth whitening at a beauty salon?", answeredBy: ["WHT-03"] },
        { q: "Can I whiten my teeth at 16?", answeredBy: ["WHT-02"] },
      ],
      de: [
        { q: "Wer darf ein Bleaching machen?", answeredBy: ["WHT-01", "WHT-03"] },
        { q: "Werden Kronen beim Bleaching auch heller?", answeredBy: ["WHT-04"] },
      ],
      es: [
        { q: "¿Quién puede hacer un blanqueamiento dental?", answeredBy: ["WHT-01", "WHT-03"] },
        { q: "¿Se blanquean también las coronas?", answeredBy: ["WHT-04"] },
      ],
      fr: [
        { q: "Qui a le droit de faire un blanchiment des dents ?", answeredBy: ["WHT-01"] },
        { q: "Peut-on se faire blanchir les dents en institut ?", answeredBy: ["WHT-03"] },
      ],
      pl: [
        { q: "Kto może wykonywać wybielanie zębów?", answeredBy: ["WHT-01", "WHT-03"] },
        { q: "Czy korony też się wybielą?", answeredBy: ["WHT-04"] },
      ],
      ja: [
        { q: "妊娠中でもホワイトニングできますか？", answeredBy: ["WHT-05"] },
        { q: "被せ物も白くなりますか？", answeredBy: ["WHT-04"] },
      ],
      ar: [
        { q: "هل يمكن تبييض الأسنان أثناء الحمل؟", answeredBy: ["WHT-05"] },
        { q: "هل يتغير لون التيجان مع التبييض؟", answeredBy: ["WHT-04"] },
      ],
    },
    warningSigns: [
      { sign: "White patches or burning on the gums after a whitening product", urgency: "soon", sources: ["nhs-whitening"] },
    ],
    doNotSay: [
      { pattern: /whitening (protects|strengthens|improves the health of) (your )?teeth/i, why: "Whitening is cosmetic; it does not protect teeth (accuracy reviewer's first catch).", example: "Whitening strengthens your teeth." },
      { pattern: /(crowns?|veneers?|fillings?)( (and|or) (crowns?|veneers?|fillings?))? (will )?(also )?(whiten|get whiter|lighten)/i, why: "Restorations do not change colour.", example: "Your crowns will also get whiter." },
    ],
    usefulAngles: [
      "Plan crowns or veneers after whitening, so they can be matched to the new shade.",
      "A legal course starts with a dental check, not a kiosk.",
    ],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "whitening-sensitivity",
    prefix: "WHS",
    title: "Sensitivity after whitening",
    topic: "whitening",
    services: ["whitening", "sensitivity"],
    facts: [
      {
        id: "WHS-01",
        statement: "Teeth can become sensitive to cold or sweet food and drink during or after whitening, and gums can be sore.",
        certainty: "sometimes",
        sources: ["nhs-whitening", "ohf-whitening"],
      },
      {
        id: "WHS-02",
        statement: "This sensitivity is usually temporary and should settle within a few days of finishing treatment; see the dentist if it does not.",
        certainty: "usually",
        sources: ["ohf-whitening", "nhs-whitening"],
      },
      {
        id: "WHS-03",
        statement: "Desensitising toothpaste usually needs several applications before sensitivity eases.",
        certainty: "usually",
        sources: ["ada-sensitive"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Beyazlatmadan sonra dişlerim sızlıyor, ne kadar sürer?", answeredBy: ["WHS-02"] },
        { q: "Beyazlatma sonrası hassasiyet için ne yapabilirim?", answeredBy: ["WHS-02", "WHS-03"] },
      ],
      "en-US": [
        { q: "How long does sensitivity last after whitening?", answeredBy: ["WHS-02"] },
        { q: "Is it normal for teeth to hurt after whitening?", answeredBy: ["WHS-01", "WHS-02"] },
      ],
      "en-GB": [
        { q: "Why do my teeth hurt after whitening?", answeredBy: ["WHS-01"] },
        { q: "Does sensitivity from whitening go away?", answeredBy: ["WHS-02"] },
      ],
      de: [
        { q: "Wie lange sind die Zähne nach dem Bleaching empfindlich?", answeredBy: ["WHS-02"] },
        { q: "Was hilft gegen Schmerzen nach dem Bleaching?", answeredBy: ["WHS-02", "WHS-03"] },
      ],
      es: [
        { q: "¿Cuánto dura la sensibilidad tras el blanqueamiento?", answeredBy: ["WHS-02"] },
        { q: "¿Es normal que duelan los dientes después?", answeredBy: ["WHS-01", "WHS-02"] },
      ],
      fr: [
        { q: "Combien de temps dure la sensibilité après un blanchiment ?", answeredBy: ["WHS-02"] },
        { q: "Que faire contre la sensibilité ?", answeredBy: ["WHS-02", "WHS-03"] },
      ],
      pl: [
        { q: "Jak długo trwa nadwrażliwość po wybielaniu?", answeredBy: ["WHS-02"] },
        { q: "Co pomaga na ból zębów po wybielaniu?", answeredBy: ["WHS-02", "WHS-03"] },
      ],
      ja: [
        { q: "ホワイトニング後にしみるのはいつまで続きますか？", answeredBy: ["WHS-02"] },
        { q: "しみるときはどうすればいいですか？", answeredBy: ["WHS-02", "WHS-03"] },
      ],
      ar: [
        { q: "كم تستمر حساسية الأسنان بعد التبييض؟", answeredBy: ["WHS-02"] },
        { q: "ماذا أفعل لحساسية الأسنان بعد التبييض؟", answeredBy: ["WHS-02", "WHS-03"] },
      ],
    },
    warningSigns: [
      { sign: "Pain that keeps getting worse, throbs in one tooth, or lingers long after the cold is gone", urgency: "soon", sources: ["nhs-abscess", "ada-sensitive"] },
    ],
    doNotSay: [
      { pattern: /whitening (is|causes no) (painless|pain[- ]free|no sensitivity)/i, why: "Sensitivity is a known side effect; no-pain promises are also a hard-rule violation.", example: "Our whitening is painless." },
      { pattern: /enamel (thins|gets thinner|wears away) (from|with|after) whitening/i, why: "Sensitivity after whitening is temporary; it is not explained as thinned enamel (KM-72 family).", example: "Enamel thins with whitening, so the twinge starts." },
    ],
    usefulAngles: [
      "Sensitivity is a known, usually short side effect, not a sign that something went wrong.",
      "The questions to ask before whitening: existing sensitivity, gum recession, old fillings at the front.",
    ],
    evidenceNote: "Oral Health Foundation: symptoms are usually temporary and should disappear within a few days of the treatment finishing.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "whitening-results",
    prefix: "WHD",
    title: "How whitening is done and how long it lasts",
    topic: "whitening",
    services: ["whitening"],
    facts: [
      {
        id: "WHD-01",
        statement: "The effect of whitening fades over time; it is thought to last up to about 3 years.",
        numbers: [{ min: 3, max: 3, unit: "year", what: "upper estimate of whitening effect" }],
        certainty: "uncertain",
        individual: "Staining food and drink, smoking and the starting shade change how long it lasts.",
        sources: ["nhs-whitening", "ohf-whitening"],
        conflict: "NHS: 'around 3 years'; Oral Health Foundation: 'up to three years'. Use 'up to about three years'.",
      },
      {
        id: "WHD-02",
        statement: "With dentist-made trays the gel is worn at home for about 2 to 6 weeks; laser whitening in the practice is usually 1 appointment of about 1 to 2 hours.",
        numbers: [
          { min: 2, max: 6, unit: "week", what: "home tray whitening course" },
          { min: 1, max: 1, unit: "visit", what: "laser whitening appointments" },
          { min: 1, max: 2, unit: "hour", what: "laser whitening appointment (NHS, reviewed Aug 2025)" },
        ],
        certainty: "usually",
        sources: ["nhs-whitening", "nhs-dental-treatments"],
      },
      {
        id: "WHD-03",
        statement: "Coffee, tea and red wine stain teeth and shorten how long the result lasts.",
        certainty: "established",
        sources: ["nhs-whitening", "ohf-whitening"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Diş beyazlatma ne kadar kalıcı?", answeredBy: ["WHD-01"] },
        { q: "Beyazlatmadan sonra kahve içebilir miyim?", answeredBy: ["WHD-03"] },
      ],
      "en-US": [
        { q: "How long do whitening results last?", answeredBy: ["WHD-01"] },
        { q: "Can I drink coffee after whitening?", answeredBy: ["WHD-03"] },
      ],
      "en-GB": [
        { q: "How long does teeth whitening last?", answeredBy: ["WHD-01"] },
        { q: "Home whitening trays or in-surgery whitening?", answeredBy: ["WHD-02"] },
      ],
      de: [
        { q: "Wie lange hält ein Bleaching?", answeredBy: ["WHD-01"] },
        { q: "Darf ich nach dem Bleaching Kaffee trinken?", answeredBy: ["WHD-03"] },
      ],
      es: [
        { q: "¿Cuánto dura el blanqueamiento?", answeredBy: ["WHD-01"] },
        { q: "¿Puedo tomar café después del blanqueamiento?", answeredBy: ["WHD-03"] },
      ],
      fr: [
        { q: "Combien de temps dure un blanchiment ?", answeredBy: ["WHD-01"] },
        { q: "Peut-on boire du café après ?", answeredBy: ["WHD-03"] },
      ],
      pl: [
        { q: "Jak długo utrzymuje się efekt wybielania?", answeredBy: ["WHD-01"] },
        { q: "Czy po wybielaniu mogę pić kawę?", answeredBy: ["WHD-03"] },
      ],
      ja: [
        { q: "ホワイトニングの効果はどのくらい続きますか？", answeredBy: ["WHD-01"] },
        { q: "ホワイトニング後にコーヒーを飲んでもいいですか？", answeredBy: ["WHD-03"] },
      ],
      ar: [
        { q: "كم يدوم تبييض الأسنان؟", answeredBy: ["WHD-01"] },
        { q: "هل يمكنني شرب القهوة بعد التبييض؟", answeredBy: ["WHD-03"] },
      ],
    },
    warningSigns: [],
    doNotSay: [
      { pattern: /whitening (lasts|is) (permanent|for ever|forever)/i, why: "The effect fades; permanence is also a hard-rule violation.", example: "Professional whitening lasts forever." },
    ],
    usefulAngles: [
      "Whitening fades over time: 'up to about three years' is the honest answer, not 'for good'.",
      "Only natural teeth lighten: crowns and fillings keep their colour, which is worth knowing before starting.",
    ],
    evidenceNote: "Duration sources are vague ('around', 'up to'); certainty set to uncertain on purpose. Top-up schedules and how long to avoid staining drinks are common advice, but no source read gives them, so they are left out.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
];
