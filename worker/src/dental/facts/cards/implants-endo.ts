import type { FactCard } from "../types.js";
import { UNREVIEWED, CHECKED } from "./common.js";

export const IMPLANT_AND_ENDO_CARDS: readonly FactCard[] = [
  {
    id: "implant-healing",
    prefix: "IMH",
    title: "Implant healing before the final tooth",
    topic: "implants",
    services: ["implants"],
    facts: [
      {
        id: "IMH-01",
        statement: "After an implant is placed, the bone grows onto it (osseointegration) before the final tooth takes full chewing load.",
        certainty: "established",
        sources: ["ada-implants", "ohf-implants"],
      },
      {
        id: "IMH-02",
        statement: "With the conventional approach the implant heals without load for about 3 to 8 months; around 4 months is common.",
        numbers: [
          { min: 3, max: 8, unit: "month", what: "conventional load-free healing" },
          { min: 4, max: 4, unit: "month", what: "typical healing before the crown (OHF)" },
        ],
        certainty: "usually",
        individual: "Bone quality, the site, bone grafting and the dentist's plan change the wait.",
        sources: ["esposito-2013", "ohf-implants", "ada-implants"],
        conflict: "Cochrane background: 3 to 8 months load-free; Oral Health Foundation: usually about four months; ADA: up to several months. The often-quoted 'three to six months' sits inside these but no source read states it.",
      },
      {
        id: "IMH-03",
        statement: "In suitable cases a tooth can be fitted on the implant the same day or within 1 week; trials found no clear difference in implant failure in the first year compared with waiting.",
        numbers: [
          {
            min: 0,
            max: 1,
            unit: "week",
            what: "immediate loading",
            // Only for a tooth fitted at once: "implants heal in 1 week" is not this fact.
            // Immediate loading by name, near the figure (fact-wire.ts checks ~4 words either side); "right away" or a bare "hemen" ("hemen hemen") is not enough.
            onlyWith: /\bimmediate(?:ly)?[- ]load|\bimmediately loaded|\bsame[- ]day (?:teeth|tooth|implants?|crowns?)|\bthe same day or\b|aynı gün (?:diş|kron|yükle|veya|ya da)|(?<!hemen )hemen yükle|anında yükle|sofortbelast|sofort belast|carga inmediata|mise en charge immédiate|natychmiastowe obciążenie|即時荷重|تحميل فوري/iu,
          },
        ],
        certainty: "sometimes",
        sources: ["esposito-2013", "gallucci-2018", "ohf-implants"],
        individual: "Only where the dentist judges the bone and the case suitable; the Cochrane trials followed patients for up to 1 year.",
      },
      {
        id: "IMH-04",
        statement: "During healing the dentist may fit a temporary crown, bridge or denture so the patient can eat and speak.",
        certainty: "sometimes",
        sources: ["ada-implants"],
      },
      {
        id: "IMH-05",
        statement: "Soft food and following the dentist's advice about chewing on that side are usual while the implant heals.",
        certainty: "usually",
        sources: ["ada-implants"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "İmplanttan sonra üst diş ne zaman takılır?", answeredBy: ["IMH-02", "IMH-03"] },
        { q: "İmplant iyileşirken geçici diş takılır mı?", answeredBy: ["IMH-04"] },
      ],
      "en-US": [
        { q: "How long after an implant do you get the crown?", answeredBy: ["IMH-02", "IMH-03"] },
        { q: "Will I have a gap while my implant heals?", answeredBy: ["IMH-04"] },
      ],
      "en-GB": [
        { q: "How long does an implant take to heal?", answeredBy: ["IMH-02", "IMH-03"] },
        { q: "Can I have a temporary tooth while I wait for my implant?", answeredBy: ["IMH-04"] },
      ],
      de: [
        { q: "Wie lange muss ein Implantat einheilen?", answeredBy: ["IMH-02", "IMH-03"] },
        { q: "Bekomme ich in der Zwischenzeit ein Provisorium?", answeredBy: ["IMH-04"] },
      ],
      es: [
        { q: "¿Cuánto tarda en integrarse un implante?", answeredBy: ["IMH-02", "IMH-03"] },
        { q: "¿Me ponen un diente provisional mientras cicatriza?", answeredBy: ["IMH-04"] },
      ],
      fr: [
        { q: "Combien de temps avant de poser la couronne sur l'implant ?", answeredBy: ["IMH-02", "IMH-03"] },
        { q: "Aurai-je une dent provisoire ?", answeredBy: ["IMH-04"] },
      ],
      pl: [
        { q: "Ile trwa wgajanie implantu?", answeredBy: ["IMH-02", "IMH-03"] },
        { q: "Czy dostanę tymczasowy ząb?", answeredBy: ["IMH-04"] },
      ],
      ja: [
        { q: "インプラントの上の歯が入るまでどれくらいかかりますか？", answeredBy: ["IMH-02", "IMH-03"] },
        { q: "治るまでの間、仮の歯は入りますか？", answeredBy: ["IMH-04"] },
      ],
      ar: [
        { q: "متى يتم تركيب التاج بعد زرع السن؟", answeredBy: ["IMH-02", "IMH-03"] },
        { q: "هل أحصل على سن مؤقت أثناء الالتئام؟", answeredBy: ["IMH-04"] },
      ],
    },
    warningSigns: [
      { sign: "Pain or swelling that gets worse instead of better in the days after surgery", urgency: "same-day", sources: ["nhs-wisdom", "ohf-extraction"] },
      { sign: "Bleeding that does not stop with firm pressure", urgency: "same-day", sources: ["ohf-extraction", "nhs-wisdom"] },
      { sign: "The implant or temporary tooth feels loose", urgency: "soon", sources: ["ohf-implants"] },
    ],
    doNotSay: [
      { pattern: /(final|permanent|real) (crown|tooth) (comes|goes on|is fitted) before (the )?(implant )?heal/i, why: "The final crown follows healing (KM-03).", example: "The final crown goes on before the implant heals." },
      { pattern: /always (takes|needs) (exactly )?(3|three) to (6|six) months/i, why: "Healing time varies (3 to 8 months conventional, or immediate loading); not a fixed number.", example: "Healing always takes three to six months." },
    ],
    usefulAngles: [
      "What the wait is for: the bone has to bond to the implant before it chews.",
      "Ask whether you will have a temporary tooth, especially at the front.",
      "What to do meanwhile: soft food on that side, keep the site clean, no smoking.",
    ],
    evidenceNote: "Healing time sources differ (3-8 months Cochrane background; ~4 months OHF; 'up to several months' ADA). KM: the TR rewrite's 'often three to six months' is not stated by any source read.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "implant-lifespan",
    prefix: "IML",
    title: "How long implants last (and the crown on top)",
    topic: "implants",
    services: ["implants", "crowns and bridges"],
    facts: [
      {
        id: "IML-01",
        statement: "In studies, about 93 to 96% of implants were still in place after 10 years.",
        numbers: [{ min: 93, max: 96, unit: "percent", what: "10-year implant survival" }, { min: 10, max: 10, unit: "year", what: "follow-up", role: "follow-up" }],
        certainty: "usually",
        sources: ["howe-2019", "moraschini-2016"],
        individual: "Lower in people aged 65 and over in the same review (about 91.5%), and implants fail more often in smokers (Moraschini 2016).",
        outcomeStat: true,
      },
      {
        id: "IML-02",
        statement: "The implant in the bone and the crown on top are separate parts: the crown can chip, loosen or need replacing while the implant itself stays.",
        certainty: "usually",
        sources: ["morton-2018", "ohf-implants"],
      },
      {
        id: "IML-03",
        statement: "Implants can last many years with good care, but how long one lasts differs from person to person.",
        certainty: "established",
        sources: ["ohf-implants"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "İmplant kaç yıl dayanır?", answeredBy: ["IML-01", "IML-03"] },
        { q: "İmplantın üstündeki diş değişir mi?", answeredBy: ["IML-02"] },
      ],
      "en-US": [
        { q: "How long do dental implants last?", answeredBy: ["IML-01", "IML-03"] },
        { q: "Will I ever need to replace my implant crown?", answeredBy: ["IML-02"] },
      ],
      "en-GB": [
        { q: "How long do dental implants last?", answeredBy: ["IML-01", "IML-03"] },
        { q: "How long does an implant crown last?", answeredBy: ["IML-02"] },
      ],
      de: [
        { q: "Wie lange hält ein Zahnimplantat?", answeredBy: ["IML-01", "IML-03"] },
        { q: "Muss die Krone auf dem Implantat irgendwann erneuert werden?", answeredBy: ["IML-02"] },
      ],
      es: [
        { q: "¿Cuántos años dura un implante?", answeredBy: ["IML-01", "IML-03"] },
        { q: "¿Hay que cambiar la corona del implante?", answeredBy: ["IML-02"] },
      ],
      fr: [
        { q: "Combien de temps dure un implant ?", answeredBy: ["IML-01", "IML-03"] },
        { q: "La couronne sur implant doit-elle être changée ?", answeredBy: ["IML-02"] },
      ],
      pl: [
        { q: "Ile lat wytrzymuje implant?", answeredBy: ["IML-01", "IML-03"] },
        { q: "Czy koronę na implancie trzeba wymieniać?", answeredBy: ["IML-02"] },
      ],
      ja: [
        { q: "インプラントは何年もちますか？", answeredBy: ["IML-01", "IML-03"] },
        { q: "インプラントの上の歯は交換が必要ですか？", answeredBy: ["IML-02"] },
      ],
      ar: [
        { q: "كم سنة يدوم زرع الأسنان؟", answeredBy: ["IML-01", "IML-03"] },
        { q: "هل يحتاج التاج فوق الزرعة إلى تغيير؟", answeredBy: ["IML-02"] },
      ],
    },
    warningSigns: [
      { sign: "Bleeding or swollen gum around an implant, or an implant that feels loose", urgency: "soon", sources: ["ohf-implants"] },
    ],
    doNotSay: [
      { pattern: /implants? (lasts?|last) (for )?(a )?(lifetime|forever|for life)/i, why: "No lifetime guarantee; also a hard-rule violation.", example: "Implants last a lifetime." },
      { pattern: /implants? (usually )?lasts? (about )?10[- –]15 years/i, why: "That figure is a crown lifespan mixed up with the implant (baseline db-9bc17970).", example: "An implant usually lasts 10-15 years." },
    ],
    usefulAngles: [
      "Separate the two parts: the implant in the bone and the crown you chew on age differently.",
      "Daily cleaning around the implant and check-ups are what keep the gum around it healthy.",
    ],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "implant-care",
    prefix: "IMC",
    title: "Looking after an implant: peri-implantitis",
    topic: "implants",
    services: ["implants", "gums", "cleaning"],
    facts: [
      {
        id: "IMC-01",
        statement: "Plaque around an implant can cause peri-implantitis: swollen, bleeding gum, infection and, in time, loosening of the implant.",
        certainty: "established",
        sources: ["ohf-implants"],
      },
      {
        id: "IMC-02",
        statement: "Inflammation of the gum around implants is common: in studies about 2 in 3 people with implants (63%) had mucositis and about 1 in 4 (25%) had peri-implantitis.",
        outcomeStat: true,
        numbers: [{ min: 63, max: 63, unit: "percent", what: "patients with peri-implant mucositis" }, { min: 25, max: 25, unit: "percent", what: "patients with peri-implantitis" }],
        ratios: [{ count: 2, outOf: 3, what: "people with implants who had mucositis" }, { count: 1, outOf: 4, what: "people with implants who had peri-implantitis" }],
        certainty: "usually",
        sources: ["periimplant-2025"],
        conflict: "Pooled prevalence; the risk of bias was high in half of the included studies.",
      },
      {
        id: "IMC-03",
        statement: "Implants are cleaned like natural teeth, including between them, with regular check-ups.",
        certainty: "established",
        sources: ["ohf-implants"],
      },
      {
        id: "IMC-04",
        statement: "Smokers have about 2 times the odds of implant failure, and more bone loss around implants.",
        numbers: [{ min: 2, max: 2, unit: "times", what: "odds of implant failure in smokers (OR 1.96, CI 1.68-2.30)" }],
        certainty: "usually",
        sources: ["moraschini-2016", "ada-implants"],
      },
      {
        id: "IMC-05",
        statement: "General health matters more than age for implants; long-term illnesses such as diabetes can interfere with healing.",
        certainty: "usually",
        sources: ["ada-implants"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "İmplantın etrafı kanıyor, ne yapmalıyım?", answeredBy: ["IMC-01", "IMC-03"] },
        { q: "Sigara içersem implant tutar mı?", answeredBy: ["IMC-04"] },
      ],
      "en-US": [
        { q: "How do I clean around my implant?", answeredBy: ["IMC-03"] },
        { q: "Can I get implants if I smoke?", answeredBy: ["IMC-04"] },
      ],
      "en-GB": [
        { q: "Can an implant get gum disease?", answeredBy: ["IMC-01", "IMC-02"] },
        { q: "Am I too old for implants?", answeredBy: ["IMC-05"] },
      ],
      de: [
        { q: "Wie pflege ich mein Implantat?", answeredBy: ["IMC-03"] },
        { q: "Kann ich als Raucher ein Implantat bekommen?", answeredBy: ["IMC-04"] },
      ],
      es: [
        { q: "¿Cómo se limpia un implante?", answeredBy: ["IMC-03"] },
        { q: "¿Puedo ponerme implantes si fumo?", answeredBy: ["IMC-04"] },
      ],
      fr: [
        { q: "Comment nettoyer autour d'un implant ?", answeredBy: ["IMC-03"] },
        { q: "Peut-on poser un implant chez un fumeur ?", answeredBy: ["IMC-04"] },
      ],
      pl: [
        { q: "Jak dbać o implant?", answeredBy: ["IMC-03"] },
        { q: "Czy palacz może mieć implant?", answeredBy: ["IMC-04"] },
      ],
      ja: [
        { q: "インプラントの周りはどうやって掃除しますか？", answeredBy: ["IMC-03"] },
        { q: "タバコを吸っていてもインプラントはできますか？", answeredBy: ["IMC-04"] },
      ],
      ar: [
        { q: "كيف أنظف حول زرعة الأسنان؟", answeredBy: ["IMC-03"] },
        { q: "هل يمكن عمل زراعة أسنان للمدخنين؟", answeredBy: ["IMC-04"] },
      ],
    },
    warningSigns: [
      { sign: "Bleeding, swelling or pus around an implant", urgency: "soon", sources: ["ohf-implants"] },
      { sign: "An implant that feels loose", urgency: "soon", sources: ["ohf-implants"] },
    ],
    doNotSay: [
      { pattern: /implants? (can(no|')t|cannot|do(es)?n['’]?t|never) get (gum disease|infected|decay)/i, why: "Implants cannot decay but the gum and bone around them can become diseased.", example: "Implants can't get gum disease." },
    ],
    usefulAngles: [
      "An implant cannot decay, but the gum and bone around it can still get diseased.",
      "Interdental brushes and floss reach under the implant crown where a toothbrush cannot.",
    ],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "root-canal-treatment",
    prefix: "RCT",
    title: "What happens in a root canal treatment",
    topic: "root-canal",
    services: ["root canal"],
    facts: [
      {
        id: "RCT-01",
        statement: "Root canal treatment removes the infected or inflamed pulp from inside the tooth; the canals are then cleaned, shaped, filled and sealed.",
        certainty: "established",
        sources: ["aae-root-canal", "nhs-root-canal", "ada-root-canals"],
      },
      {
        id: "RCT-02",
        statement: "It is done under local anaesthetic, so the patient is awake but should not feel pain during the treatment.",
        certainty: "usually",
        sources: ["nhs-root-canal", "ada-root-canals"],
      },
      {
        id: "RCT-03",
        statement: "It usually takes 1 to 2 visits or more, plus a visit for the final filling or crown.",
        numbers: [{ min: 1, max: 2, unit: "visit", what: "treatment visits (often more)" }],
        certainty: "usually",
        sources: ["ada-root-canals", "aae-root-canal", "nhs-root-canal"],
        conflict: "NHS: usually 2 or more appointments; ADA and AAE: 1 or 2 visits.",
      },
      {
        id: "RCT-04",
        statement: "The alternative for an infected tooth is usually taking it out.",
        certainty: "established",
        sources: ["nhs-root-canal", "ada-root-canals"],
      },
      {
        id: "RCT-05",
        statement: "In studies about 86 to 93% of root-canal-treated teeth were still in place after 2 to 10 years.",
        numbers: [
          { min: 86, max: 93, unit: "percent", what: "tooth survival after root canal treatment" },
          { min: 2, max: 10, unit: "year", what: "follow-up", role: "follow-up" },
        ],
        certainty: "usually",
        sources: ["ng-2010"],
        outcomeStat: true,
      },
      {
        id: "RCT-06",
        statement: "Judged on strict X-ray healing, studies report about 68 to 85% of first root canal treatments fully healed, a stricter measure than whether the tooth is kept.",
        numbers: [{ min: 68, max: 85, unit: "percent", what: "success on strict healing criteria" }],
        certainty: "usually",
        sources: ["ng-2007"],
        conflict: "Survival (tooth still in the mouth, 86-93%, Ng 2010) and strict healing (68-85%, Ng 2007) measure different things; a script must not mix them.",
        outcomeStat: true,
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Kanal tedavisi acıtır mı?", answeredBy: ["RCT-02"] },
        { q: "Kanal tedavisi kaç seans sürer?", answeredBy: ["RCT-03"] },
      ],
      "en-US": [
        { q: "Does a root canal hurt?", answeredBy: ["RCT-02"] },
        { q: "Is it better to pull the tooth or get a root canal?", answeredBy: ["RCT-04", "RCT-05"] },
      ],
      "en-GB": [
        { q: "How many appointments does root canal treatment take?", answeredBy: ["RCT-03"] },
        { q: "Is root canal treatment worth it?", answeredBy: ["RCT-04", "RCT-05"] },
      ],
      de: [
        { q: "Tut eine Wurzelbehandlung weh?", answeredBy: ["RCT-02"] },
        { q: "Wie viele Sitzungen braucht eine Wurzelbehandlung?", answeredBy: ["RCT-03"] },
      ],
      es: [
        { q: "¿Duele una endodoncia?", answeredBy: ["RCT-02"] },
        { q: "¿Es mejor sacar la muela o hacer endodoncia?", answeredBy: ["RCT-04", "RCT-05"] },
      ],
      fr: [
        { q: "Une dévitalisation, ça fait mal ?", answeredBy: ["RCT-02"] },
        { q: "Combien de séances pour un traitement de canal ?", answeredBy: ["RCT-03"] },
      ],
      pl: [
        { q: "Czy leczenie kanałowe boli?", answeredBy: ["RCT-02"] },
        { q: "Ile wizyt trwa leczenie kanałowe?", answeredBy: ["RCT-03"] },
      ],
      ja: [
        { q: "根管治療は痛いですか？", answeredBy: ["RCT-02"] },
        { q: "根管治療は何回通いますか？", answeredBy: ["RCT-03"] },
      ],
      ar: [
        { q: "هل علاج العصب مؤلم؟", answeredBy: ["RCT-02"] },
        { q: "كم جلسة يحتاج علاج العصب؟", answeredBy: ["RCT-03"] },
      ],
    },
    warningSigns: [
      { sign: "Facial swelling, fever, or difficulty opening the mouth or swallowing", urgency: "emergency", sources: ["nhs-abscess"] },
    ],
    doNotSay: [
      { pattern: /root canal(s| treatment)? (is|are) (painless|pain[- ]free)/i, why: "Absolute pain claims are a hard-rule violation; say local anaesthetic is used.", example: "A root canal is painless nowadays." },
      { pattern: /root canal (kills|deadens) the tooth/i, why: "The AAE states a root canal does not kill the tooth.", example: "A root canal kills the tooth." },
    ],
    usefulAngles: [
      "What is removed (the inflamed pulp) and what stays (the tooth and its roots).",
      "Why the tooth often needs a crown afterwards (see root-canal-crown).",
    ],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "root-canal-aftercare",
    prefix: "RCA",
    title: "After a root canal",
    topic: "root-canal",
    services: ["root canal"],
    facts: [
      {
        id: "RCA-01",
        statement: "The tooth may feel tender or sensitive for the first few days; this usually improves within 3 to 5 days.",
        numbers: [{ min: 3, max: 5, unit: "day", what: "tenderness usually improving" }],
        certainty: "usually",
        sources: ["aae-root-canal"],
        conflict: "NHS says the area may be swollen and sore but should get better in a couple of weeks; AAE says it usually improves within three to five days. Improving within days, settled within about two weeks.",
      },
      {
        id: "RCA-02",
        statement: "Until the tooth has its final filling or crown, avoid chewing or biting hard on it.",
        certainty: "established",
        sources: ["aae-root-canal"],
      },
      {
        id: "RCA-03",
        statement: "Over-the-counter painkillers such as paracetamol or ibuprofen are commonly advised for the soreness, at the recommended dose.",
        certainty: "usually",
        sources: ["nhs-root-canal"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Kanal tedavisinden sonra ağrı ne kadar sürer?", answeredBy: ["RCA-01"] },
        { q: "Kanal tedavisinden sonra o taraftan yemek yiyebilir miyim?", answeredBy: ["RCA-02"] },
      ],
      "en-US": [
        { q: "How long will my tooth hurt after a root canal?", answeredBy: ["RCA-01"] },
        { q: "Can I eat after a root canal?", answeredBy: ["RCA-02"] },
      ],
      "en-GB": [
        { q: "Is it normal for my tooth to ache after root canal treatment?", answeredBy: ["RCA-01"] },
        { q: "How long should I avoid chewing on it?", answeredBy: ["RCA-02"] },
      ],
      de: [
        { q: "Wie lange tut der Zahn nach der Wurzelbehandlung weh?", answeredBy: ["RCA-01"] },
        { q: "Darf ich nach der Wurzelbehandlung darauf kauen?", answeredBy: ["RCA-02"] },
      ],
      es: [
        { q: "¿Cuánto dura el dolor tras una endodoncia?", answeredBy: ["RCA-01"] },
        { q: "¿Puedo masticar con ese lado?", answeredBy: ["RCA-02"] },
      ],
      fr: [
        { q: "Combien de temps la dent reste sensible après une dévitalisation ?", answeredBy: ["RCA-01"] },
        { q: "Peut-on manger dessus ?", answeredBy: ["RCA-02"] },
      ],
      pl: [
        { q: "Jak długo boli ząb po leczeniu kanałowym?", answeredBy: ["RCA-01"] },
        { q: "Czy mogę gryźć tą stroną?", answeredBy: ["RCA-02"] },
      ],
      ja: [
        { q: "根管治療の後の痛みはどれくらい続きますか？", answeredBy: ["RCA-01"] },
        { q: "治療した歯で噛んでもいいですか？", answeredBy: ["RCA-02"] },
      ],
      ar: [
        { q: "كم يستمر الألم بعد علاج العصب؟", answeredBy: ["RCA-01"] },
        { q: "هل يمكنني المضغ على السن المعالج؟", answeredBy: ["RCA-02"] },
      ],
    },
    warningSigns: [
      { sign: "Pain or swelling that is severe or keeps getting worse instead of better", urgency: "same-day", sources: ["aae-root-canal", "nhs-abscess"] },
      { sign: "Pain that is severe, gets worse, or lasts more than a few days", urgency: "soon", sources: ["aae-root-canal"] },
    ],
    doNotSay: [
      { pattern: /salt[- ]?water rinse[^.]*root canal|root canal[^.]*salt[- ]?water rinse/i, why: "Salt-water rinses belong to extraction aftercare, not root canals (AFTERCARE_GUIDE).", example: "Use a salt-water rinse after your root canal." },
    ],
    usefulAngles: [
      "Tenderness for a few days is expected; pain that grows instead of easing is not.",
      "The temporary filling is a placeholder: the tooth is not finished until it is restored.",
    ],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "root-canal-crown",
    prefix: "RCC",
    title: "Why a crown often follows a root canal",
    topic: "root-canal",
    services: ["root canal", "crowns and bridges"],
    facts: [
      {
        id: "RCC-01",
        statement: "A root-canal-treated tooth is not hollow: the canals are filled and sealed, and in a lab study treated teeth were not more brittle than untreated ones.",
        certainty: "usually",
        sources: ["sedgley-1992", "aae-root-canal"],
        conflict: "One lab study of 23 tooth pairs; it found no difference in toughness or fracture load, though the dentine was 3.5% softer.",
      },
      {
        id: "RCC-02",
        statement: "What weakens the tooth is the structure already lost to decay, large fillings or cracks, especially when its side walls are gone.",
        certainty: "usually",
        sources: ["reeh-1989"],
      },
      {
        id: "RCC-03",
        statement: "Back teeth usually need a crown after a root canal, because they take the most chewing force.",
        certainty: "usually",
        sources: ["aae-root-canal", "ohf-crowns"],
      },
      {
        id: "RCC-04",
        statement: "In studies, a crown after root canal treatment was the factor most strongly linked to keeping the tooth; in one study teeth without a crown were lost about 6 times as often.",
        numbers: [{ min: 6, max: 6, unit: "times", what: "rate of tooth loss without vs with a crown (one study)" }],
        certainty: "usually",
        sources: ["ng-2010", "aquilino-2002"],
        outcomeStat: true,
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Kanal tedavisinden sonra kaplama şart mı?", answeredBy: ["RCC-03", "RCC-04"] },
        { q: "Kanal tedavili diş neden kırılır?", answeredBy: ["RCC-01", "RCC-02"] },
      ],
      "en-US": [
        { q: "Do I really need a crown after a root canal?", answeredBy: ["RCC-03", "RCC-04"] },
        { q: "Why does my dentist want a crown on a root canal tooth?", answeredBy: ["RCC-02", "RCC-03"] },
      ],
      "en-GB": [
        { q: "Is a crown necessary after root canal treatment?", answeredBy: ["RCC-03", "RCC-04"] },
        { q: "Can I just have a filling instead of a crown?", answeredBy: ["RCC-03", "RCC-04"] },
      ],
      de: [
        { q: "Brauche ich nach der Wurzelbehandlung eine Krone?", answeredBy: ["RCC-03", "RCC-04"] },
        { q: "Warum brechen wurzelbehandelte Zähne?", answeredBy: ["RCC-01", "RCC-02"] },
      ],
      es: [
        { q: "¿Es necesaria una corona después de la endodoncia?", answeredBy: ["RCC-03", "RCC-04"] },
        { q: "¿Por qué se rompen las muelas endodonciadas?", answeredBy: ["RCC-01", "RCC-02"] },
      ],
      fr: [
        { q: "Faut-il une couronne après une dévitalisation ?", answeredBy: ["RCC-03", "RCC-04"] },
        { q: "Pourquoi une dent dévitalisée casse-t-elle ?", answeredBy: ["RCC-01", "RCC-02"] },
      ],
      pl: [
        { q: "Czy po leczeniu kanałowym trzeba koronę?", answeredBy: ["RCC-03", "RCC-04"] },
        { q: "Dlaczego ząb po leczeniu kanałowym pęka?", answeredBy: ["RCC-01", "RCC-02"] },
      ],
      ja: [
        { q: "根管治療の後は被せ物が必要ですか？", answeredBy: ["RCC-03", "RCC-04"] },
        { q: "神経を取った歯はなぜ割れやすいのですか？", answeredBy: ["RCC-01", "RCC-02"] },
      ],
      ar: [
        { q: "هل يجب وضع تاج بعد علاج العصب؟", answeredBy: ["RCC-03", "RCC-04"] },
        { q: "لماذا ينكسر السن بعد علاج العصب؟", answeredBy: ["RCC-01", "RCC-02"] },
      ],
    },
    warningSigns: [
      { sign: "A crack, a piece breaking off, or pain on biting in a root-canal-treated tooth", urgency: "soon", sources: ["ada-emergencies", "aae-root-canal"] },
    ],
    doNotSay: [
      { pattern: /(tooth|it) is (now )?hollow/i, why: "The canals are filled and sealed (KM-101).", example: "The tooth is hollow now." },
      { pattern: /dri(es|ed|er) (out|and weaker)|brittle (after|from) (a |the )?root canal/i, why: "Drying out / becoming brittle is an outdated explanation (KM-101; Sedgley & Messer 1992).", example: "After a root canal the tooth dries out and becomes brittle." },
    ],
    usefulAngles: [
      "The real reason for the crown: how much tooth was lost before the root canal, not the root canal itself.",
      "Front teeth with little damage may only need a filling: the dentist decides tooth by tooth.",
    ],
    evidenceNote: "RCC-01 rests on one lab study (Sedgley 1992); certainty lowered to usually.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
];
