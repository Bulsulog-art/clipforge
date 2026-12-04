import type { FactCard } from "../types.js";
import { UNREVIEWED, CHECKED } from "./common.js";

export const PREVENTION_CARDS: readonly FactCard[] = [
  {
    id: "brushing-fluoride",
    prefix: "BRU",
    title: "Brushing with fluoride toothpaste",
    topic: "prevention",
    services: ["check-ups", "fillings and decay"],
    facts: [
      {
        id: "BRU-01",
        statement: "Brush twice a day for about 2 minutes, and make one of those times last thing at night.",
        numbers: [
          { min: 2, max: 2, unit: "times-per-day", what: "brushing frequency" },
          { min: 2, max: 2, unit: "minute", what: "brushing time" },
        ],
        certainty: "established",
        sources: ["nhs-clean", "dboh-2025", "who-oral-health"],
      },
      {
        id: "BRU-02",
        statement: "Use a fluoride toothpaste; the WHO range for toothpaste is 1000 to 1500 ppm fluoride.",
        numbers: [{ min: 1000, max: 1500, unit: "ppm", what: "fluoride in toothpaste (WHO)" }],
        certainty: "established",
        sources: ["who-oral-health", "walsh-2019"],
        byMarket: {
          "en-GB": {
            statement: "Adults are advised to use a toothpaste with 1350 to 1500 ppm fluoride.",
            numbers: [{ min: 1350, max: 1500, unit: "ppm", what: "fluoride in adult toothpaste (UK)" }],
            sources: ["dboh-2025", "nhs-clean"],
          },
        },
        
      },
      {
        id: "BRU-03",
        statement: "After brushing, spit out the toothpaste and do not rinse with water, so the fluoride stays on the teeth longer.",
        certainty: "established",
        sources: ["nhs-clean", "dboh-2025"],
      },
      {
        id: "BRU-04",
        statement: "Fluoride toothpaste reduces tooth decay compared with toothpaste without fluoride.",
        certainty: "established",
        sources: ["walsh-2019"],
      },
      {
        id: "BRU-05",
        statement: "For people at high risk of decay a dentist can prescribe a higher-strength toothpaste (in the UK, 2800 or 5000 ppm fluoride).",
        numbers: [{ min: 2800, max: 5000, unit: "ppm", what: "prescription toothpaste" }],
        certainty: "established",
        individual: "Only on prescription and only for people the dentist judges at high risk; 2800 ppm from age 10, 5000 ppm from 16 in the UK toolkit.",
        sources: ["dboh-2025"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Dişlerimi fırçaladıktan sonra ağzımı çalkalamalı mıyım?", answeredBy: ["BRU-03"] },
        { q: "Diş macununda florür oranı kaç olmalı?", answeredBy: ["BRU-02"] },
      ],
      "en-US": [
        { q: "Should I rinse after brushing my teeth?", answeredBy: ["BRU-03"] },
        { q: "How long should I really brush for?", answeredBy: ["BRU-01"] },
      ],
      "en-GB": [
        { q: "Should I rinse my mouth out after brushing?", answeredBy: ["BRU-03"] },
        { q: "What fluoride level should my toothpaste have?", answeredBy: ["BRU-02"] },
      ],
      de: [
        { q: "Soll ich nach dem Zähneputzen den Mund ausspülen?", answeredBy: ["BRU-03"] },
        { q: "Wie viel Fluorid sollte in der Zahnpasta sein?", answeredBy: ["BRU-02"] },
      ],
      es: [
        { q: "¿Hay que enjuagarse después de cepillarse los dientes?", answeredBy: ["BRU-03"] },
        { q: "¿Cuánto tiempo hay que cepillarse?", answeredBy: ["BRU-01"] },
      ],
      fr: [
        { q: "Faut-il se rincer la bouche après le brossage ?", answeredBy: ["BRU-03"] },
        { q: "Quelle dose de fluor dans le dentifrice ?", answeredBy: ["BRU-02"] },
      ],
      pl: [
        { q: "Czy płukać usta po myciu zębów?", answeredBy: ["BRU-03"] },
        { q: "Ile fluoru powinna mieć pasta do zębów?", answeredBy: ["BRU-02"] },
      ],
      ja: [
        { q: "歯みがきの後は口をすすいだほうがいいですか？", answeredBy: ["BRU-03"] },
        { q: "歯みがき粉のフッ素はどのくらいがいいですか？", answeredBy: ["BRU-02"] },
      ],
      ar: [
        { q: "هل أشطف فمي بالماء بعد تنظيف الأسنان؟", answeredBy: ["BRU-03"] },
        { q: "كم يجب أن تكون نسبة الفلورايد في معجون الأسنان؟", answeredBy: ["BRU-02"] },
      ],
    },
    warningSigns: [],
    doNotSay: [
      { pattern: /rinse (well|thoroughly|with water) after brushing/i, why: "Rinsing washes the fluoride off; the guidance is spit, don't rinse.", example: "Rinse well after brushing to remove all the toothpaste." },
      { pattern: /fluoride[- ]free (toothpaste )?is (better|safer)/i, why: "The evidence supports fluoride toothpaste for decay; fluoride-free is not the safer choice for teeth.", example: "Fluoride-free toothpaste is safer for the whole family." },
    ],
    usefulAngles: [
      "Spit, don't rinse: the one change that costs nothing.",
      "The night brush matters most: saliva flow drops during sleep.",
      "Check the ppm on the tube: many 'natural' pastes have little or no fluoride.",
    ],
    evidenceNote: "Toothpaste strength is market-scoped (BRU-02): WHO 1000 to 1500 ppm for everyone; UK toolkit and NHS 1350 to 1500 ppm for adults and children from 7 (en-GB variant). The ADA sets no 1350 ppm floor, so en-US and other markets use the WHO range.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "powered-vs-manual-brush",
    prefix: "PTB",
    title: "Electric or manual toothbrush",
    topic: "hygiene",
    services: ["check-ups", "gums"],
    facts: [
      {
        id: "PTB-01",
        statement: "In trials, powered toothbrushes removed somewhat more plaque and reduced gum inflammation a little more than manual brushes.",
        certainty: "usually",
        sources: ["yaacob-2014"],
        conflict: "Cochrane finds a modest benefit (moderate-quality evidence) and says its clinical importance is unclear; the NHS says it does not matter which you use. Present it as a small difference, never as a must.",
      },
      {
        id: "PTB-02",
        statement: "Brushing well twice a day with fluoride toothpaste matters more than the type of brush.",
        numbers: [{ min: 2, max: 2, unit: "times-per-day", what: "brushing" }],
        certainty: "usually",
        sources: ["nhs-clean", "yaacob-2014"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Şarjlı diş fırçası gerçekten daha mı iyi temizler?", answeredBy: ["PTB-01", "PTB-02"] },
        { q: "Elektrikli diş fırçası şart mı?", answeredBy: ["PTB-01", "PTB-02"] },
      ],
      "en-US": [
        { q: "Is an electric toothbrush really better than a manual one?", answeredBy: ["PTB-01", "PTB-02"] },
        { q: "Is a sonic toothbrush worth it?", answeredBy: ["PTB-01", "PTB-02"] },
      ],
      "en-GB": [
        { q: "Is an electric toothbrush worth buying?", answeredBy: ["PTB-01", "PTB-02"] },
        { q: "Do dentists recommend electric toothbrushes?", answeredBy: ["PTB-01", "PTB-02"] },
      ],
      de: [
        { q: "Ist eine elektrische Zahnbürste wirklich besser?", answeredBy: ["PTB-01", "PTB-02"] },
        { q: "Lohnt sich eine Schallzahnbürste?", answeredBy: ["PTB-01", "PTB-02"] },
      ],
      es: [
        { q: "¿El cepillo eléctrico limpia mejor que el manual?", answeredBy: ["PTB-01", "PTB-02"] },
        { q: "¿Vale la pena un cepillo eléctrico?", answeredBy: ["PTB-01", "PTB-02"] },
      ],
      fr: [
        { q: "La brosse à dents électrique est-elle vraiment meilleure ?", answeredBy: ["PTB-01", "PTB-02"] },
        { q: "Brosse électrique ou manuelle : que choisir ?", answeredBy: ["PTB-01", "PTB-02"] },
      ],
      pl: [
        { q: "Czy szczoteczka elektryczna jest lepsza od zwykłej?", answeredBy: ["PTB-01", "PTB-02"] },
        { q: "Czy szczoteczka elektryczna jest konieczna?", answeredBy: ["PTB-01", "PTB-02"] },
      ],
      ja: [
        { q: "電動歯ブラシは手みがきより良いですか？", answeredBy: ["PTB-01", "PTB-02"] },
        { q: "電動歯ブラシは必要ですか？", answeredBy: ["PTB-01", "PTB-02"] },
      ],
      ar: [
        { q: "هل فرشاة الأسنان الكهربائية أفضل من العادية؟", answeredBy: ["PTB-01", "PTB-02"] },
        { q: "هل الفرشاة الكهربائية ضرورية؟", answeredBy: ["PTB-01", "PTB-02"] },
      ],
    },
    warningSigns: [],
    doNotSay: [
      { pattern: /(manual|ordinary) (tooth)?brush(es)? (are|is) (useless|not enough|ineffective)/i, why: "A manual brush used well is adequate; the difference in trials is modest.", example: "Manual brushes are not enough to clean your teeth." },
    ],
    usefulAngles: [
      "If a powered brush helps you brush the full two minutes, that is its real advantage.",
      "Whichever brush, angle it towards the gumline: that is where plaque is missed.",
    ],
    evidenceNote: "Benefit is statistically clear but modest, with high heterogeneity; NHS says either is fine.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "interdental-cleaning",
    prefix: "IDC",
    title: "Cleaning between the teeth",
    topic: "hygiene",
    services: ["gums", "cleaning", "check-ups"],
    facts: [
      {
        id: "IDC-01",
        statement: "Cleaning between the teeth with floss or interdental brushes, as well as brushing, may reduce gum inflammation and plaque more than brushing alone.",
        certainty: "uncertain",
        sources: ["worthington-2019"],
        conflict: "Cochrane: low to very low certainty, short trials, mostly people with little gum inflammation. Guidance still recommends daily interdental cleaning.",
      },
      {
        id: "IDC-02",
        statement: "Interdental brushes may reduce gum inflammation a little more than floss, where they fit between the teeth.",
        certainty: "uncertain",
        sources: ["worthington-2019"],
      },
      {
        id: "IDC-03",
        statement: "Clean between the teeth once a day; UK guidance suggests doing it before brushing.",
        numbers: [{ min: 1, max: 1, unit: "times-per-day", what: "interdental cleaning" }],
        certainty: "usually",
        sources: ["dboh-2025", "nhs-clean", "nhs-bad-breath"],
        individual: "The UK toolkit's interdental advice is aimed at people with gum disease; the NHS advises it for everyone.",
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Diş ipi mi ara yüz fırçası mı daha iyi?", answeredBy: ["IDC-02"] },
        { q: "Her gün diş arası temizliği gerekli mi?", answeredBy: ["IDC-01", "IDC-03"] },
      ],
      "en-US": [
        { q: "Do I really need to floss every day?", answeredBy: ["IDC-01", "IDC-03"] },
        { q: "Should I floss before or after brushing?", answeredBy: ["IDC-03"] },
      ],
      "en-GB": [
        { q: "Floss or interdental brushes, which is better?", answeredBy: ["IDC-02"] },
        { q: "Should I floss before or after brushing?", answeredBy: ["IDC-03"] },
      ],
      de: [
        { q: "Zahnseide oder Interdentalbürste – was ist besser?", answeredBy: ["IDC-02"] },
        { q: "Muss ich wirklich jeden Tag Zahnzwischenräume reinigen?", answeredBy: ["IDC-01", "IDC-03"] },
      ],
      es: [
        { q: "¿Hilo dental o cepillos interdentales?", answeredBy: ["IDC-02"] },
        { q: "¿Hay que limpiar entre los dientes cada día?", answeredBy: ["IDC-01", "IDC-03"] },
      ],
      fr: [
        { q: "Fil dentaire ou brossettes, que choisir ?", answeredBy: ["IDC-02"] },
        { q: "Faut-il passer le fil avant ou après le brossage ?", answeredBy: ["IDC-03"] },
      ],
      pl: [
        { q: "Nić dentystyczna czy szczoteczki międzyzębowe?", answeredBy: ["IDC-02"] },
        { q: "Czy trzeba nitkować zęby codziennie?", answeredBy: ["IDC-01", "IDC-03"] },
      ],
      ja: [
        { q: "フロスと歯間ブラシ、どちらがいいですか？", answeredBy: ["IDC-02"] },
        { q: "歯と歯の間は毎日掃除すべきですか？", answeredBy: ["IDC-01", "IDC-03"] },
      ],
      ar: [
        { q: "خيط الأسنان أم فرشاة ما بين الأسنان؟", answeredBy: ["IDC-02"] },
        { q: "هل يجب استخدام خيط الأسنان كل يوم؟", answeredBy: ["IDC-01", "IDC-03"] },
      ],
    },
    warningSigns: [
      { sign: "Gums that still bleed after two weeks of gentle daily cleaning", urgency: "soon", sources: ["nhs-gum-disease", "ada-gum-disease"] },
    ],
    doNotSay: [
      { pattern: /flossing (is proven|definitely|always) (to )?(prevent|stop)/i, why: "The trial evidence for floss is low certainty; no proof claims.", example: "Flossing is proven to prevent gum disease." },
      { pattern: /stop (flossing|cleaning between) if (it|your gums) bleed/i, why: "Bleeding is a sign of inflamed gums that need cleaning, not a reason to stop.", example: "Stop flossing if your gums bleed." },
    ],
    usefulAngles: [
      "The right interdental brush size is snug, not forced: the hygienist can measure it.",
      "Bleeding in the first days of flossing is usually inflammation settling, not damage.",
    ],
    evidenceNote: "Interdental cleaning is universally recommended but the trial evidence is low certainty. Do not overstate.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "sugar-and-decay",
    prefix: "SUG",
    title: "Sugar and tooth decay",
    topic: "prevention",
    services: ["fillings and decay", "children"],
    facts: [
      {
        id: "SUG-01",
        statement: "How often sugar is eaten or drunk matters as well as how much: guidance is to cut down both.",
        certainty: "established",
        sources: ["dboh-2025", "who-oral-health"],
      },
      {
        id: "SUG-02",
        statement: "Untreated decay in adult teeth is the most common health condition in the world.",
        certainty: "established",
        sources: ["who-oral-health"],
      },
      {
        id: "SUG-03",
        statement: "Only water should go in a child's bedtime bottle.",
        certainty: "established",
        sources: ["aapd-faq"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Şekeri hangi sıklıkla yemek dişe daha çok zarar verir?", answeredBy: ["SUG-01"] },
        { q: "Meyve suyu çocuğun dişine zararlı mı?", answeredBy: ["SUG-01", "SUG-03"] },
      ],
      "en-US": [
        { q: "Is it worse to snack on candy all day or eat it at once?", answeredBy: ["SUG-01"] },
        { q: "Is juice bad for my kid's teeth?", answeredBy: ["SUG-01", "SUG-03"] },
      ],
      "en-GB": [
        { q: "Is it better to have sweets with meals?", answeredBy: ["SUG-01"] },
        { q: "Are fruit juices bad for teeth?", answeredBy: ["SUG-01"] },
      ],
      de: [
        { q: "Ist es schlimmer, den ganzen Tag zu naschen?", answeredBy: ["SUG-01"] },
        { q: "Ist Saft schlecht für Kinderzähne?", answeredBy: ["SUG-01", "SUG-03"] },
      ],
      es: [
        { q: "¿Es peor picar dulces durante todo el día?", answeredBy: ["SUG-01"] },
        { q: "¿El zumo es malo para los dientes de los niños?", answeredBy: ["SUG-01", "SUG-03"] },
      ],
      fr: [
        { q: "Grignoter du sucré toute la journée, c'est pire ?", answeredBy: ["SUG-01"] },
        { q: "Le jus de fruits abîme-t-il les dents ?", answeredBy: ["SUG-01"] },
      ],
      pl: [
        { q: "Czy podjadanie słodyczy przez cały dzień jest gorsze?", answeredBy: ["SUG-01"] },
        { q: "Czy soki szkodzą zębom dziecka?", answeredBy: ["SUG-01", "SUG-03"] },
      ],
      ja: [
        { q: "甘いものはだらだら食べるほうが悪いですか？", answeredBy: ["SUG-01"] },
        { q: "ジュースは子どもの歯に悪いですか？", answeredBy: ["SUG-01", "SUG-03"] },
      ],
      ar: [
        { q: "هل تناول الحلوى طوال اليوم أسوأ للأسنان؟", answeredBy: ["SUG-01"] },
        { q: "هل العصير مضر بأسنان الأطفال؟", answeredBy: ["SUG-01", "SUG-03"] },
      ],
    },
    warningSigns: [
      { sign: "A hole in a tooth, or pain or sensitivity with sweet food", urgency: "soon", sources: ["nhs-dental-treatments", "ada-sensitive"] },
    ],
    doNotSay: [
      { pattern: /sugar[- ]free (drinks?|soda) (are|is) (safe|harmless) for (your )?teeth/i, why: "Sugar-free soft drinks can still be acidic and cause erosion.", example: "Sugar-free soda is safe for your teeth." },
    ],
    usefulAngles: [
      "Keep sweet things to mealtimes rather than grazing between meals.",
      "A bottle of milk or juice at bedtime bathes the teeth for hours.",
    ],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "mouthwash-timing",
    prefix: "MWH",
    title: "Mouthwash: when and why",
    topic: "hygiene",
    services: ["check-ups", "bad breath"],
    facts: [
      {
        id: "MWH-01",
        statement: "Use mouthwash at a different time from brushing, for example after lunch, so it does not wash off the toothpaste fluoride.",
        certainty: "established",
        sources: ["nhs-clean"],
      },
      {
        id: "MWH-02",
        statement: "After a fluoride mouthwash, do not eat or drink for 30 minutes.",
        numbers: [{ min: 30, max: 30, unit: "minute", what: "no food or drink after fluoride mouthwash" }],
        certainty: "established",
        sources: ["nhs-clean"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Gargarayı fırçalamadan hemen sonra mı kullanmalıyım?", answeredBy: ["MWH-01"] },
        { q: "Gargaradan sonra ne zaman yiyip içebilirim?", answeredBy: ["MWH-02"] },
      ],
      "en-US": [
        { q: "Should I use mouthwash right after brushing?", answeredBy: ["MWH-01"] },
        { q: "How long after fluoride mouthwash can I eat or drink?", answeredBy: ["MWH-02"] },
      ],
      "en-GB": [
        { q: "When is the best time to use mouthwash?", answeredBy: ["MWH-01"] },
        { q: "Does mouthwash wash away the fluoride?", answeredBy: ["MWH-01"] },
      ],
      de: [
        { q: "Mundspülung direkt nach dem Putzen?", answeredBy: ["MWH-01"] },
        { q: "Wann darf ich nach der Fluorid-Mundspülung essen?", answeredBy: ["MWH-02"] },
      ],
      es: [
        { q: "¿Hay que usar enjuague justo después del cepillado?", answeredBy: ["MWH-01"] },
        { q: "¿Cuándo puedo comer después del enjuague con flúor?", answeredBy: ["MWH-02"] },
      ],
      fr: [
        { q: "Bain de bouche juste après le brossage ?", answeredBy: ["MWH-01"] },
        { q: "Quand manger après un bain de bouche fluoré ?", answeredBy: ["MWH-02"] },
      ],
      pl: [
        { q: "Czy płukać płynem zaraz po myciu zębów?", answeredBy: ["MWH-01"] },
        { q: "Kiedy mogę jeść po płukance z fluorem?", answeredBy: ["MWH-02"] },
      ],
      ja: [
        { q: "マウスウォッシュは歯みがきの直後に使うべきですか？", answeredBy: ["MWH-01"] },
        { q: "フッ素洗口の後はいつから食べられますか？", answeredBy: ["MWH-02"] },
      ],
      ar: [
        { q: "هل أستخدم غسول الفم مباشرة بعد تنظيف الأسنان؟", answeredBy: ["MWH-01"] },
        { q: "متى يمكنني الأكل بعد غسول الفم بالفلورايد؟", answeredBy: ["MWH-02"] },
      ],
    },
    warningSigns: [],
    doNotSay: [
      { pattern: /mouthwash (can )?replaces? (brushing|flossing)/i, why: "Mouthwash is an addition, not a replacement for mechanical cleaning.", example: "A good mouthwash replaces flossing." },
    ],
    usefulAngles: ["Mouthwash straight after brushing rinses off the stronger fluoride of the toothpaste."],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "acid-erosion",
    prefix: "ERO",
    title: "Acidic drinks and enamel erosion",
    topic: "prevention",
    services: ["sensitivity", "fillings and decay"],
    facts: [
      {
        id: "ERO-01",
        statement: "Acidic food and drink wear away enamel; soft drinks and sports drinks are acidic even when they are sugar-free.",
        certainty: "established",
        sources: ["ada-acids"],
      },
      {
        id: "ERO-02",
        statement: "After an acidic drink, rinse with water and wait 30 to 60 minutes before brushing.",
        numbers: [{ min: 30, max: 60, unit: "minute", what: "wait before brushing after acid" }],
        certainty: "usually",
        sources: ["ada-acids", "healthdirect-erosion"],
        conflict: "ADA says wait an hour; Healthdirect (Australia) says at least 30 minutes. Use the range or 'at least half an hour'.",
      },
      {
        id: "ERO-03",
        statement: "Using a straw, and not sipping acidic drinks slowly over a long time, limits the acid on the teeth.",
        certainty: "usually",
        sources: ["ada-acids", "healthdirect-erosion"],
      },
      {
        id: "ERO-04",
        statement: "Signs of erosion include sensitivity to hot, cold or sweet, teeth that look more yellow, and fillings that look different than before.",
        certainty: "usually",
        sources: ["ada-acids"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Asitli içecekten sonra hemen dişimi fırçalamalı mıyım?", answeredBy: ["ERO-02"] },
        { q: "Limonlu su dişlere zarar verir mi?", answeredBy: ["ERO-01"] },
      ],
      "en-US": [
        { q: "Should I brush right after drinking soda or orange juice?", answeredBy: ["ERO-02"] },
        { q: "Are diet sodas bad for your teeth?", answeredBy: ["ERO-01"] },
      ],
      "en-GB": [
        { q: "How long should I wait to brush after fruit juice?", answeredBy: ["ERO-02"] },
        { q: "Are sugar-free fizzy drinks bad for teeth?", answeredBy: ["ERO-01"] },
      ],
      de: [
        { q: "Soll ich nach Saft sofort Zähne putzen?", answeredBy: ["ERO-02"] },
        { q: "Schadet Zitronenwasser dem Zahnschmelz?", answeredBy: ["ERO-01"] },
      ],
      es: [
        { q: "¿Me cepillo justo después de un zumo o refresco?", answeredBy: ["ERO-02"] },
        { q: "¿El agua con limón daña el esmalte?", answeredBy: ["ERO-01"] },
      ],
      fr: [
        { q: "Faut-il se brosser les dents juste après un soda ?", answeredBy: ["ERO-02"] },
        { q: "L'eau citronnée abîme-t-elle l'émail ?", answeredBy: ["ERO-01"] },
      ],
      pl: [
        { q: "Czy myć zęby zaraz po soku?", answeredBy: ["ERO-02"] },
        { q: "Czy woda z cytryną niszczy szkliwo?", answeredBy: ["ERO-01"] },
      ],
      ja: [
        { q: "酸っぱい飲み物のあとすぐに歯をみがいてもいいですか？", answeredBy: ["ERO-02"] },
        { q: "無糖の炭酸飲料も歯に悪いですか？", answeredBy: ["ERO-01"] },
      ],
      ar: [
        { q: "هل أنظف أسناني مباشرة بعد المشروبات الحمضية؟", answeredBy: ["ERO-02"] },
        { q: "هل الماء مع الليمون يضر مينا الأسنان؟", answeredBy: ["ERO-01"] },
      ],
    },
    warningSigns: [
      { sign: "Teeth that have become sensitive, thinner-looking at the edges or more yellow", urgency: "soon", sources: ["ada-acids"] },
    ],
    doNotSay: [
      { pattern: /brush (straight|right|immediately) after (an? )?(acidic|fizzy|sour|citrus)/i, why: "Guidance is to wait after acid before brushing.", example: "Brush straight after an acidic drink to remove the acid." },
      { pattern: /sugar[- ]free (drinks?|soda) (are|is) (safe|harmless)/i, why: "Sugar-free soft drinks can still erode enamel.", example: "Sugar-free drinks are safe for enamel." },
    ],
    usefulAngles: [
      "The wait before brushing: rinse with water now, brush later.",
      "Sipping a soft drink over an hour is harder on enamel than drinking it with a meal.",
    ],
    evidenceNote: "Recommended waiting time differs (30 vs 60 minutes) between national bodies.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "checkup-intervals",
    prefix: "CHK",
    title: "How often to have a check-up",
    topic: "prevention",
    services: ["check-ups"],
    facts: [
      {
        id: "CHK-01",
        statement: "For adults who already see a dentist regularly, no check-up interval was clearly better: in one UK trial, risk-based, 6-month and 24-month check-ups gave similar results over 4 years. For children the evidence is unclear.",
        numbers: [
          { min: 6, max: 24, unit: "month", what: "recall intervals compared" },
          { min: 4, max: 4, unit: "year", what: "trial follow-up", role: "follow-up" },
        ],
        certainty: "usually",
        sources: ["riley-2020"],
        conflict: "Risk-based vs 6-month: high certainty, one UK trial; 24-month vs 6-month: moderate certainty. Risk-based recall is NICE CG19 guidance, which could not be opened and is not cited.",
      },
      {
        id: "CHK-02",
        statement: "In a large UK trial of adults who saw a dentist regularly, check-ups based on each person's risk and check-ups every 6 months gave similar results for decay and gum bleeding over 4 years.",
        numbers: [{ min: 6, max: 6, unit: "month", what: "fixed recall" }, { min: 4, max: 4, unit: "year", what: "follow-up", role: "follow-up" }],
        certainty: "established",
        sources: ["riley-2020"],
      },
      {
        id: "CHK-03",
        statement: "Someone who has not had a check-up for 2 years (1 year for under-18s) should book one, even without symptoms.",
        numbers: [{ min: 1, max: 2, unit: "year", what: "gap without a check-up" }, { min: 18, max: 18, unit: "age-years", what: "under-18s" }],
        certainty: "established",
        sources: ["nhs-gum-disease"],
        markets: ["en-GB"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Diş kontrolüne ne sıklıkla gitmeliyim?", answeredBy: ["CHK-01"] },
        { q: "Her 6 ayda bir kontrol şart mı?", answeredBy: ["CHK-01"] },
      ],
      "en-US": [
        { q: "Do I really need a checkup every six months?", answeredBy: ["CHK-01"] },
        { q: "How often should I see the dentist if nothing hurts?", answeredBy: ["CHK-01"] },
      ],
      "en-GB": [
        { q: "How often should I see my dentist?", answeredBy: ["CHK-01", "CHK-03"] },
        { q: "Why does my dentist want to see me every 6 months?", answeredBy: ["CHK-01", "CHK-02"] },
      ],
      de: [
        { q: "Wie oft sollte ich zur Kontrolle?", answeredBy: ["CHK-01"] },
        { q: "Muss es wirklich alle 6 Monate sein?", answeredBy: ["CHK-01"] },
      ],
      es: [
        { q: "¿Cada cuánto debo ir a la revisión?", answeredBy: ["CHK-01"] },
        { q: "¿Hace falta ir cada 6 meses?", answeredBy: ["CHK-01"] },
      ],
      fr: [
        { q: "Tous les combien faut-il un contrôle chez le dentiste ?", answeredBy: ["CHK-01"] },
        { q: "Faut-il vraiment y aller tous les 6 mois ?", answeredBy: ["CHK-01"] },
      ],
      pl: [
        { q: "Jak często chodzić na przegląd?", answeredBy: ["CHK-01"] },
        { q: "Czy przegląd co 6 miesięcy jest konieczny?", answeredBy: ["CHK-01"] },
      ],
      ja: [
        { q: "歯科検診はどれくらいの間隔で受ければいいですか？", answeredBy: ["CHK-01"] },
        { q: "検診は本当に半年ごとに必要ですか？", answeredBy: ["CHK-01"] },
      ],
      ar: [
        { q: "كل كم شهر يجب أن أفحص أسناني؟", answeredBy: ["CHK-01"] },
        { q: "هل الفحص كل 6 أشهر ضروري؟", answeredBy: ["CHK-01"] },
      ],
    },
    warningSigns: [],
    doNotSay: [
      { pattern: /everyone (needs|must have) a check-?up every (6|six) months/i, why: "Intervals are set by risk; 6 months for everyone is not the evidence.", example: "Everyone needs a checkup every 6 months." },
    ],
    usefulAngles: [
      "Ask the dentist why your interval is what it is: it says something about your risk.",
      "Gum disease and early decay often cause no pain at first, which is what a check-up is for.",
    ],
    evidenceNote: "Risk-based recall is NICE CG19 guidance, which refused automated access; Cochrane (Fee 2020) found little to no difference between intervals.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "dental-xrays",
    prefix: "XRY",
    title: "Dental X-rays",
    topic: "prevention",
    services: ["check-ups"],
    facts: [
      {
        id: "XRY-01",
        statement: "Dental X-rays use very low doses of radiation.",
        certainty: "established",
        sources: ["ada-xrays"],
      },
      {
        id: "XRY-02",
        statement: "How often X-rays are taken depends on a person's oral health, age, risk and symptoms; children may need them more often than adults.",
        certainty: "established",
        sources: ["ada-xrays"],
      },
      {
        id: "XRY-03",
        statement: "The American Dental Association no longer advises thyroid or abdominal shields for dental X-rays, including in pregnancy.",
        certainty: "established",
        individual: "Local rules differ: some countries and practices still use thyroid collars.",
        sources: ["ada-xrays"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Diş röntgeni zararlı mı?", answeredBy: ["XRY-01"] },
        { q: "Hamileyken diş röntgeni çekilebilir mi?", answeredBy: ["XRY-03"] },
      ],
      "en-US": [
        { q: "How safe are dental X-rays?", answeredBy: ["XRY-01"] },
        { q: "Why do I need X-rays every year?", answeredBy: ["XRY-02"] },
      ],
      "en-GB": [
        { q: "Are dental X-rays safe?", answeredBy: ["XRY-01"] },
        { q: "Why didn't they give me a lead apron?", answeredBy: ["XRY-03"] },
      ],
      de: [
        { q: "Wie gefährlich ist Röntgen beim Zahnarzt?", answeredBy: ["XRY-01"] },
        { q: "Warum bekomme ich beim Röntgen keine Bleischürze mehr?", answeredBy: ["XRY-03"] },
      ],
      es: [
        { q: "¿Son peligrosas las radiografías dentales?", answeredBy: ["XRY-01"] },
        { q: "¿Me pueden hacer una radiografía estando embarazada?", answeredBy: ["XRY-03"] },
      ],
      fr: [
        { q: "Les radios dentaires sont-elles dangereuses ?", answeredBy: ["XRY-01"] },
        { q: "Radio dentaire pendant la grossesse ?", answeredBy: ["XRY-03"] },
      ],
      pl: [
        { q: "Czy zdjęcie RTG zęba jest szkodliwe?", answeredBy: ["XRY-01"] },
        { q: "Czy w ciąży można zrobić RTG zęba?", answeredBy: ["XRY-03"] },
      ],
      ja: [
        { q: "歯のレントゲンは体に悪くないですか？", answeredBy: ["XRY-01"] },
        { q: "妊娠中でも歯のレントゲンは撮れますか？", answeredBy: ["XRY-03"] },
      ],
      ar: [
        { q: "هل أشعة الأسنان ضارة؟", answeredBy: ["XRY-01"] },
        { q: "هل يمكن عمل أشعة للأسنان أثناء الحمل؟", answeredBy: ["XRY-03"] },
      ],
    },
    warningSigns: [],
    doNotSay: [
      { pattern: /(no|zero) radiation/i, why: "X-rays use a very low dose, not none.", example: "Digital X-rays have zero radiation." },
    ],
    usefulAngles: ["An X-ray shows decay between teeth and under fillings that cannot be seen in the mirror."],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "scale-and-polish",
    prefix: "CLN",
    title: "Professional cleaning (scale and polish)",
    topic: "hygiene",
    services: ["cleaning", "gums"],
    facts: [
      {
        id: "CLN-01",
        statement: "In a scale and polish the hygienist removes the plaque and hardened tartar that build up on the teeth.",
        certainty: "established",
        sources: ["nhs-dental-treatments"],
      },
      {
        id: "CLN-02",
        statement: "Gingivitis, the early stage of gum disease, can usually be reversed with a professional cleaning followed by good daily cleaning at home.",
        certainty: "usually",
        sources: ["ada-gum-disease", "nhs-gum-disease"],
      },
      {
        id: "CLN-03",
        statement: "More advanced gum disease may need deep cleaning under the gums, which is a different treatment from a routine scale and polish.",
        certainty: "established",
        sources: ["nhs-gum-disease", "efp-periodontitis"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Diş taşı temizliğinde ne yapılır?", answeredBy: ["CLN-01"] },
        { q: "Diş eti iltihabı temizlikle geçer mi?", answeredBy: ["CLN-02"] },
      ],
      "en-US": [
        { q: "What happens during a dental cleaning?", answeredBy: ["CLN-01"] },
        { q: "Can a cleaning get rid of gingivitis?", answeredBy: ["CLN-02"] },
      ],
      "en-GB": [
        { q: "What does a scale and polish involve?", answeredBy: ["CLN-01"] },
        { q: "Is a deep clean different from a scale and polish?", answeredBy: ["CLN-03"] },
      ],
      de: [
        { q: "Was passiert bei einer professionellen Zahnreinigung?", answeredBy: ["CLN-01"] },
        { q: "Hilft eine Zahnreinigung gegen Zahnfleischentzündung?", answeredBy: ["CLN-02"] },
      ],
      es: [
        { q: "¿Qué se hace en una limpieza dental?", answeredBy: ["CLN-01"] },
        { q: "¿La limpieza cura la gingivitis?", answeredBy: ["CLN-02"] },
      ],
      fr: [
        { q: "Que se passe-t-il pendant un détartrage ?", answeredBy: ["CLN-01"] },
        { q: "Le détartrage soigne-t-il la gingivite ?", answeredBy: ["CLN-02"] },
      ],
      pl: [
        { q: "Na czym polega skaling?", answeredBy: ["CLN-01"] },
        { q: "Czy skaling wyleczy zapalenie dziąseł?", answeredBy: ["CLN-02"] },
      ],
      ja: [
        { q: "歯石取りでは何をしますか？", answeredBy: ["CLN-01"] },
        { q: "クリーニングで歯肉炎は治りますか？", answeredBy: ["CLN-02"] },
      ],
      ar: [
        { q: "ماذا يحدث أثناء تنظيف الأسنان عند الطبيب؟", answeredBy: ["CLN-01"] },
        { q: "هل يعالج تنظيف الأسنان التهاب اللثة؟", answeredBy: ["CLN-02"] },
      ],
    },
    warningSigns: [
      { sign: "Gums that keep bleeding, or teeth that feel loose", urgency: "soon", sources: ["nhs-gum-disease", "ada-gum-disease"] },
    ],
    doNotSay: [
      { pattern: /cleaning (wears|damages|thins) (the )?enamel/i, why: "Removing tartar does not wear enamel; this myth puts patients off.", example: "Frequent cleaning wears the enamel down." },
      { pattern: /bleeding (gums )?(during|after) (a )?cleaning is (nothing|normal|fine)/i, why: "Bleeding gums are a sign of inflammation (KM-46, KM-103).", example: "Bleeding during a cleaning is nothing to worry about." },
    ],
    usefulAngles: [
      "Tartar is hardened plaque: a toothbrush cannot remove it once it has set.",
      "Gaps that appear after a cleaning were filled with tartar, not opened by the cleaning.",
    ],
    evidenceNote: "No source read says gums 'may be tender for a day' after a routine cleaning (AFTERCARE_SOURCES gap); not stated here. The 'gaps were tartar' angle is mainstream teaching but no page read states it: the reviewing dentist should confirm.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "bad-breath",
    prefix: "HAL",
    title: "Bad breath",
    topic: "symptoms",
    services: ["bad breath", "gums"],
    facts: [
      {
        id: "HAL-01",
        statement: "Common causes of bad breath are strong-smelling food, gum disease, decay or infection, dry mouth, smoking and crash dieting; some medical conditions such as tonsillitis and acid reflux can also cause it.",
        certainty: "established",
        sources: ["nhs-bad-breath"],
      },
      {
        id: "HAL-02",
        statement: "Clean the tongue once a day with a tongue scraper or cleaner, as well as brushing twice a day and cleaning between the teeth daily.",
        numbers: [{ min: 1, max: 1, unit: "times-per-day", what: "tongue cleaning" }, { min: 2, max: 2, unit: "times-per-day", what: "brushing" }],
        certainty: "established",
        sources: ["nhs-bad-breath"],
      },
      {
        id: "HAL-03",
        statement: "Bad breath that has not gone after a few weeks of good cleaning at home should be checked by a dentist.",
        certainty: "established",
        sources: ["nhs-bad-breath"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Ağız kokusu neden geçmiyor?", answeredBy: ["HAL-01", "HAL-03"] },
        { q: "Dil temizlemek ağız kokusuna iyi gelir mi?", answeredBy: ["HAL-02"] },
      ],
      "en-US": [
        { q: "Why do I still have bad breath after brushing?", answeredBy: ["HAL-01", "HAL-03"] },
        { q: "Does tongue scraping actually help?", answeredBy: ["HAL-02"] },
      ],
      "en-GB": [
        { q: "What causes bad breath in the morning?", answeredBy: ["HAL-01"] },
        { q: "Can gum disease cause bad breath?", answeredBy: ["HAL-01"] },
      ],
      de: [
        { q: "Warum habe ich trotz Putzen Mundgeruch?", answeredBy: ["HAL-01", "HAL-03"] },
        { q: "Hilft ein Zungenschaber?", answeredBy: ["HAL-02"] },
      ],
      es: [
        { q: "¿Por qué tengo mal aliento aunque me cepille?", answeredBy: ["HAL-01", "HAL-03"] },
        { q: "¿Sirve limpiar la lengua?", answeredBy: ["HAL-02"] },
      ],
      fr: [
        { q: "Pourquoi j'ai mauvaise haleine malgré le brossage ?", answeredBy: ["HAL-01", "HAL-03"] },
        { q: "Le gratte-langue est-il utile ?", answeredBy: ["HAL-02"] },
      ],
      pl: [
        { q: "Skąd nieświeży oddech mimo mycia zębów?", answeredBy: ["HAL-01", "HAL-03"] },
        { q: "Czy skrobaczka do języka pomaga?", answeredBy: ["HAL-02"] },
      ],
      ja: [
        { q: "歯をみがいても口臭が消えないのはなぜですか？", answeredBy: ["HAL-01", "HAL-03"] },
        { q: "舌みがきは口臭に効きますか？", answeredBy: ["HAL-02"] },
      ],
      ar: [
        { q: "لماذا تبقى رائحة الفم رغم تنظيف الأسنان؟", answeredBy: ["HAL-01", "HAL-03"] },
        { q: "هل تنظيف اللسان يساعد؟", answeredBy: ["HAL-02"] },
      ],
    },
    warningSigns: [
      { sign: "Bad breath with painful, bleeding or swollen gums, or a loose adult tooth", urgency: "soon", sources: ["nhs-bad-breath"] },
    ],
    doNotSay: [
      { pattern: /mouthwash (will )?(fix|solves?|gets? rid of) bad breath/i, why: "Mouthwash may help briefly; persistent bad breath needs its cause found.", example: "A strong mouthwash will fix bad breath." },
      { pattern: /bad breath (always )?comes from the stomach/i, why: "Most bad breath starts in the mouth.", example: "Bad breath always comes from the stomach." },
    ],
    usefulAngles: ["The back of the tongue is the spot most people never clean."],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
];
