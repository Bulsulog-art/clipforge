import type { FactCard } from "../types.js";
import { UNREVIEWED, CHECKED } from "./common.js";

export const CONDITION_AND_EMERGENCY_CARDS: readonly FactCard[] = [
  {
    id: "sensitive-teeth",
    prefix: "SEN",
    title: "Sensitive teeth",
    topic: "symptoms",
    services: ["sensitivity", "fillings and decay", "gums"],
    facts: [
      {
        id: "SEN-01",
        statement: "Sensitivity has many causes: decay, a cracked tooth, a worn filling, gum disease, worn enamel or an exposed root.",
        certainty: "established",
        sources: ["ada-sensitive"],
      },
      {
        id: "SEN-02",
        statement: "Desensitising toothpaste usually needs several applications before it helps.",
        certainty: "usually",
        sources: ["ada-sensitive"],
      },
      {
        id: "SEN-03",
        statement: "In the surgery the dentist may use fluoride gel or a bonding material, a gum graft for an exposed root, or root canal treatment if the pain is severe and does not settle.",
        certainty: "sometimes",
        individual: "Depends on the cause the dentist finds.",
        sources: ["ada-sensitive"],
      },
      {
        id: "SEN-04",
        statement: "Acidic food and drink wear enamel, and sensitivity can be one of the first signs of that wear.",
        certainty: "usually",
        sources: ["ada-acids"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Dişlerim soğuğa neden hassas?", answeredBy: ["SEN-01", "SEN-04"] },
        { q: "Hassasiyet macunu işe yarar mı?", answeredBy: ["SEN-02"] },
      ],
      "en-US": [
        { q: "Why are my teeth suddenly sensitive to cold?", answeredBy: ["SEN-01", "SEN-04"] },
        { q: "Does sensitive toothpaste actually work?", answeredBy: ["SEN-02"] },
      ],
      "en-GB": [
        { q: "Why do my teeth hurt when I drink something cold?", answeredBy: ["SEN-01", "SEN-04"] },
        { q: "How long does sensitive toothpaste take to work?", answeredBy: ["SEN-02"] },
      ],
      de: [
        { q: "Warum sind meine Zähne kälteempfindlich?", answeredBy: ["SEN-01", "SEN-04"] },
        { q: "Hilft Zahnpasta für empfindliche Zähne?", answeredBy: ["SEN-02"] },
      ],
      es: [
        { q: "¿Por qué tengo sensibilidad al frío?", answeredBy: ["SEN-01", "SEN-04"] },
        { q: "¿Funciona la pasta para dientes sensibles?", answeredBy: ["SEN-02"] },
      ],
      fr: [
        { q: "Pourquoi mes dents sont sensibles au froid ?", answeredBy: ["SEN-01", "SEN-04"] },
        { q: "Le dentifrice désensibilisant marche-t-il ?", answeredBy: ["SEN-02"] },
      ],
      pl: [
        { q: "Dlaczego zęby bolą od zimnego?", answeredBy: ["SEN-01", "SEN-04"] },
        { q: "Czy pasta na nadwrażliwość działa?", answeredBy: ["SEN-02"] },
      ],
      ja: [
        { q: "冷たいものがしみるのはなぜですか？", answeredBy: ["SEN-01", "SEN-04"] },
        { q: "知覚過敏用の歯みがき粉は効きますか？", answeredBy: ["SEN-02"] },
      ],
      ar: [
        { q: "لماذا أسناني حساسة للبارد؟", answeredBy: ["SEN-01", "SEN-04"] },
        { q: "هل معجون الأسنان الحساسة فعّال؟", answeredBy: ["SEN-02"] },
      ],
    },
    warningSigns: [
      { sign: "Pain that lingers after hot or cold, wakes you at night, or comes with swelling", urgency: "soon", sources: ["ada-sensitive", "nhs-abscess"] },
    ],
    doNotSay: [
      { pattern: /sensitivity is (just )?normal,? (nothing|no need)/i, why: "Sensitivity can be a sign of decay, a crack or gum disease.", example: "Sensitivity is normal, nothing to worry about." },
    ],
    usefulAngles: ["Sensitive toothpaste works with time: give it several uses, and see the dentist if it keeps coming back."],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "teeth-grinding",
    prefix: "BRX",
    title: "Teeth grinding (bruxism)",
    topic: "symptoms",
    services: ["grinding and jaw"],
    facts: [
      {
        id: "BRX-01",
        statement: "Grinding or clenching can happen awake or asleep; a partner may be the first to notice it during sleep.",
        certainty: "established",
        sources: ["nhs-grinding"],
      },
      {
        id: "BRX-02",
        statement: "Signs include jaw pain, worn or broken teeth, headaches and earache.",
        certainty: "established",
        sources: ["nhs-grinding"],
      },
      {
        id: "BRX-03",
        statement: "Studies report sleep bruxism in about 21% of people and awake bruxism in about 23%, with wide differences between countries and how it is measured.",
        outcomeStat: true,
        numbers: [
          { min: 21, max: 21, unit: "percent", what: "sleep bruxism prevalence" },
          { min: 23, max: 23, unit: "percent", what: "awake bruxism prevalence" },
        ],
        certainty: "uncertain",
        sources: ["bruxism-2024"],
      },
      {
        id: "BRX-04",
        statement: "It is often linked to stress and anxiety; smoking, alcohol, caffeine and some medicines can play a part.",
        certainty: "usually",
        sources: ["nhs-grinding"],
      },
      {
        id: "BRX-05",
        statement: "Treatment is not always needed; a dentist may make a mouth guard or splint to protect the teeth at night.",
        certainty: "usually",
        individual: "Whether a guard is needed depends on the damage and symptoms.",
        sources: ["nhs-grinding"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Uykuda diş gıcırdatmak zarar verir mi?", answeredBy: ["BRX-02"] },
        { q: "Gece plağı ne işe yarar?", answeredBy: ["BRX-05"] },
      ],
      "en-US": [
        { q: "Do I need a night guard for grinding?", answeredBy: ["BRX-05"] },
        { q: "Can grinding cause headaches?", answeredBy: ["BRX-02"] },
      ],
      "en-GB": [
        { q: "How do I stop grinding my teeth at night?", answeredBy: ["BRX-04", "BRX-05"] },
        { q: "Is a mouth guard for grinding worth it?", answeredBy: ["BRX-05"] },
      ],
      de: [
        { q: "Was hilft gegen nächtliches Zähneknirschen?", answeredBy: ["BRX-04", "BRX-05"] },
        { q: "Brauche ich eine Aufbissschiene?", answeredBy: ["BRX-05"] },
      ],
      es: [
        { q: "¿Qué hago si aprieto los dientes de noche?", answeredBy: ["BRX-05"] },
        { q: "¿Sirve la férula de descarga?", answeredBy: ["BRX-05"] },
      ],
      fr: [
        { q: "Que faire contre le bruxisme ?", answeredBy: ["BRX-05"] },
        { q: "Une gouttière contre le grincement, ça sert ?", answeredBy: ["BRX-05"] },
      ],
      pl: [
        { q: "Jak przestać zgrzytać zębami w nocy?", answeredBy: ["BRX-05"] },
        { q: "Czy szyna relaksacyjna pomaga?", answeredBy: ["BRX-05"] },
      ],
      ja: [
        { q: "歯ぎしりは歯に悪いですか？", answeredBy: ["BRX-02"] },
        { q: "ナイトガードは必要ですか？", answeredBy: ["BRX-05"] },
      ],
      ar: [
        { q: "هل صرير الأسنان أثناء النوم مضر؟", answeredBy: ["BRX-02"] },
        { q: "هل أحتاج واقي ليلي للأسنان؟", answeredBy: ["BRX-05"] },
      ],
    },
    warningSigns: [
      { sign: "Worn, chipped or broken teeth, or jaw, face or ear pain", urgency: "soon", sources: ["nhs-grinding"] },
    ],
    doNotSay: [
      { pattern: /(night ?guard|splint|mouth ?guard)s? (cures?|stops?|ends?) (grinding|bruxism)/i, why: "A splint protects teeth; it does not make grinding stop.", example: "A night guard cures grinding." },
    ],
    usefulAngles: ["A guard protects the teeth from the grinding; it does not make the grinding stop."],
    evidenceNote: "Prevalence varies a lot by method (43% with sleep studies vs lower with questionnaires).",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "dental-anxiety",
    prefix: "ANX",
    title: "Dental anxiety",
    topic: "anxiety",
    services: ["check-ups", "cleaning", "fillings and decay"],
    facts: [
      {
        id: "ANX-01",
        statement: "Dental fear is common: studies report it in about 15% of adults, and severe fear in about 3%.",
        outcomeStat: true,
        numbers: [
          { min: 15, max: 15, unit: "percent", what: "adults with dental fear (pooled 15.3%)" },
          { min: 3, max: 3, unit: "percent", what: "severe dental fear (pooled 3.3%)" },
        ],
        certainty: "usually",
        sources: ["silveira-2021"],
      },
      {
        id: "ANX-02",
        statement: "Tell the practice when you book and the team when you arrive, so they can plan around it.",
        certainty: "established",
        sources: ["ada-anxiety"],
      },
      {
        id: "ANX-03",
        statement: "Agreeing a signal such as raising a hand to pause, listening to music, holding a stress ball and slow counted breathing can help.",
        certainty: "usually",
        sources: ["ada-anxiety"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Diş hekiminden çok korkuyorum, ne yapabilirim?", answeredBy: ["ANX-02", "ANX-03"] },
        { q: "Tedavi sırasında mola isteyebilir miyim?", answeredBy: ["ANX-03"] },
      ],
      "en-US": [
        { q: "How do I tell my dentist I have anxiety?", answeredBy: ["ANX-02"] },
        { q: "Can I take breaks during a dental appointment?", answeredBy: ["ANX-03"] },
      ],
      "en-GB": [
        { q: "I'm scared of the dentist, what can I do?", answeredBy: ["ANX-02", "ANX-03"] },
        { q: "Can I listen to music during treatment?", answeredBy: ["ANX-03"] },
      ],
      de: [
        { q: "Ich habe Angst vor dem Zahnarzt, was hilft?", answeredBy: ["ANX-02", "ANX-03"] },
        { q: "Darf ich während der Behandlung Pausen machen?", answeredBy: ["ANX-03"] },
      ],
      es: [
        { q: "Tengo miedo al dentista, ¿qué hago?", answeredBy: ["ANX-02", "ANX-03"] },
        { q: "¿Puedo pedir pausas durante el tratamiento?", answeredBy: ["ANX-03"] },
      ],
      fr: [
        { q: "J'ai peur du dentiste, que faire ?", answeredBy: ["ANX-02", "ANX-03"] },
        { q: "Peut-on demander une pause pendant les soins ?", answeredBy: ["ANX-03"] },
      ],
      pl: [
        { q: "Boję się dentysty, co mogę zrobić?", answeredBy: ["ANX-02", "ANX-03"] },
        { q: "Czy mogę prosić o przerwę w trakcie leczenia?", answeredBy: ["ANX-03"] },
      ],
      ja: [
        { q: "歯医者が怖いです。どうすればいいですか？", answeredBy: ["ANX-02", "ANX-03"] },
        { q: "治療中に休憩をお願いできますか？", answeredBy: ["ANX-03"] },
      ],
      ar: [
        { q: "أخاف من طبيب الأسنان، ماذا أفعل؟", answeredBy: ["ANX-02", "ANX-03"] },
        { q: "هل يمكنني طلب استراحة أثناء العلاج؟", answeredBy: ["ANX-03"] },
      ],
    },
    warningSigns: [],
    doNotSay: [
      { pattern: /(nothing|no reason) to (be afraid|fear|worry) (of|about)/i, why: "Dismisses a real fear; the KM rules also reject fear-led framing either way.", example: "There is nothing to be afraid of." },
    ],
    usefulAngles: [
      "Saying it out loud at booking is the first step, and it is a normal thing to say.",
      "A stop signal agreed before starting gives the patient control.",
    ],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "abscess-swelling",
    prefix: "EMA",
    title: "Dental abscess and facial swelling",
    topic: "emergencies",
    services: ["root canal", "extractions", "gums"],
    facts: [
      {
        id: "EMA-01",
        statement: "Signs of a dental abscess include intense throbbing toothache, swelling, a bad taste and fever.",
        certainty: "established",
        sources: ["nhs-abscess"],
      },
      {
        id: "EMA-02",
        statement: "An abscess does not go away on its own: it needs a dentist even if the pain eases.",
        certainty: "established",
        sources: ["nhs-abscess"],
      },
      {
        id: "EMA-03",
        statement: "Swelling that makes it hard to breathe, speak, swallow or open the mouth, or that reaches the eye, is an emergency: call the emergency number or go to hospital.",
        certainty: "established",
        sources: ["nhs-abscess"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Diş apsesi kendiliğinden geçer mi?", answeredBy: ["EMA-02"] },
        { q: "Yüzüm şişti, acile gitmeli miyim?", answeredBy: ["EMA-03"] },
      ],
      "en-US": [
        { q: "Is a swollen face from a tooth an emergency?", answeredBy: ["EMA-03"] },
        { q: "Can a tooth abscess go away on its own?", answeredBy: ["EMA-02"] },
      ],
      "en-GB": [
        { q: "Should I go to A&E for a dental abscess?", answeredBy: ["EMA-03"] },
        { q: "Will a dental abscess go away on its own?", answeredBy: ["EMA-02"] },
      ],
      de: [
        { q: "Geht ein Zahnabszess von allein weg?", answeredBy: ["EMA-02"] },
        { q: "Wann muss ich mit dicker Backe ins Krankenhaus?", answeredBy: ["EMA-03"] },
      ],
      es: [
        { q: "¿Un flemón se cura solo?", answeredBy: ["EMA-02"] },
        { q: "¿Cuándo ir a urgencias por un absceso dental?", answeredBy: ["EMA-03"] },
      ],
      fr: [
        { q: "Un abcès dentaire peut-il guérir seul ?", answeredBy: ["EMA-02"] },
        { q: "Quand aller aux urgences pour une joue gonflée ?", answeredBy: ["EMA-03"] },
      ],
      pl: [
        { q: "Czy ropień zęba sam przejdzie?", answeredBy: ["EMA-02"] },
        { q: "Kiedy jechać na SOR z opuchniętą twarzą?", answeredBy: ["EMA-03"] },
      ],
      ja: [
        { q: "歯の膿は自然に治りますか？", answeredBy: ["EMA-02"] },
        { q: "顔が腫れたら救急に行くべきですか？", answeredBy: ["EMA-03"] },
      ],
      ar: [
        { q: "هل يزول خراج السن من تلقاء نفسه؟", answeredBy: ["EMA-02"] },
        { q: "متى أذهب للطوارئ بسبب تورم الوجه؟", answeredBy: ["EMA-03"] },
      ],
    },
    warningSigns: [
      { sign: "Swelling with difficulty breathing, speaking, swallowing or opening the mouth, or swelling around the eye", urgency: "emergency", sources: ["nhs-abscess"] },
      { sign: "Toothache with swelling or fever", urgency: "same-day", sources: ["nhs-abscess"] },
    ],
    doNotSay: [
      { pattern: /abscess(es)? (will |can )?(go away|clear up|heal) (on (its|their) own|by (it|them)sel(f|ves))/i, why: "An abscess needs treatment.", example: "An abscess will go away on its own." },
    ],
    usefulAngles: [
      "Less pain is not the same as better: an abscess does not go away on its own.",
      "Do not drive yourself to hospital: ask someone to drive you or call an ambulance.",
    ],
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "knocked-out-tooth",
    prefix: "EMK",
    title: "A knocked-out tooth",
    topic: "emergencies",
    services: ["children", "implants"],
    facts: [
      {
        id: "EMK-01",
        statement: "Pick an adult tooth up by the crown, the white part, not the root; if it is dirty, rinse it briefly without scrubbing.",
        certainty: "established",
        sources: ["nhs-knocked-out", "aae-knocked-out"],
        individual: "Sources differ on the rinse: NHS milk, saline or saliva; AAE water only. Both: hold by the crown, do not scrub.",
      },
      {
        id: "EMK-02",
        statement: "If it is an adult tooth, put it back in the socket if you can; if not, keep it in milk or in saliva spat into a clean container. Do not store it in tap water.",
        certainty: "established",
        sources: ["nhs-knocked-out", "aae-knocked-out", "aapd-faq"],
        individual: "Never put a baby tooth back in: it can damage the adult tooth growing underneath (NHS). The AAE also lists holding the tooth inside the cheek, which suits adults and older children only.",
      },
      {
        id: "EMK-03",
        statement: "Time matters: the trauma guideline says replanting within 15 minutes gives the tooth the greatest chance, and the AAE asks people to reach a dentist within 30 minutes.",
        numbers: [{ min: 15, max: 30, unit: "minute", what: "replant / reach a dentist" }],
        certainty: "usually",
        sources: ["dtg-iadt", "aae-knocked-out", "fouad-2020"],
        conflict: "IADT (Dental Trauma Guide): replant within 15 minutes; AAE: see a dentist within 30 minutes, and a tooth may still be saved after an hour or more.",
      },
      {
        id: "EMK-04",
        statement: "Do not put a baby tooth back in: it can damage the adult tooth growing underneath.",
        certainty: "established",
        sources: ["nhs-knocked-out"],
      },
      {
        id: "EMK-05",
        statement: "Ask for an emergency dental appointment straight away, even if the tooth cannot be found.",
        certainty: "established",
        sources: ["nhs-knocked-out"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Dişim tamamen çıktı, ne yapmalıyım?", answeredBy: ["EMK-01", "EMK-02", "EMK-05"] },
        { q: "Çıkan dişi sütte mi saklamalıyım?", answeredBy: ["EMK-02"] },
      ],
      "en-US": [
        { q: "What do I do if a tooth gets knocked out?", answeredBy: ["EMK-01", "EMK-02", "EMK-05"] },
        { q: "Can a knocked-out tooth be saved?", answeredBy: ["EMK-03"] },
      ],
      "en-GB": [
        { q: "My child's tooth was knocked out, what do I do?", answeredBy: ["EMK-01", "EMK-02", "EMK-04"] },
        { q: "Should I put a knocked-out tooth in milk?", answeredBy: ["EMK-02"] },
      ],
      de: [
        { q: "Zahn ausgeschlagen, was tun?", answeredBy: ["EMK-01", "EMK-02", "EMK-05"] },
        { q: "Zahn in Milch aufbewahren?", answeredBy: ["EMK-02"] },
      ],
      es: [
        { q: "¿Qué hago si se me cae un diente por un golpe?", answeredBy: ["EMK-01", "EMK-02", "EMK-05"] },
        { q: "¿Se guarda el diente en leche?", answeredBy: ["EMK-02"] },
      ],
      fr: [
        { q: "Que faire si une dent est tombée après un choc ?", answeredBy: ["EMK-01", "EMK-02", "EMK-05"] },
        { q: "Faut-il mettre la dent dans du lait ?", answeredBy: ["EMK-02"] },
      ],
      pl: [
        { q: "Co zrobić, gdy ząb wypadł po uderzeniu?", answeredBy: ["EMK-01", "EMK-02", "EMK-05"] },
        { q: "Czy przechowywać ząb w mleku?", answeredBy: ["EMK-02"] },
      ],
      ja: [
        { q: "歯が抜けてしまったらどうすればいいですか？", answeredBy: ["EMK-01", "EMK-02", "EMK-05"] },
        { q: "抜けた歯は牛乳に入れるべきですか？", answeredBy: ["EMK-02"] },
      ],
      ar: [
        { q: "ماذا أفعل إذا سقط سني بسبب ضربة؟", answeredBy: ["EMK-01", "EMK-02", "EMK-05"] },
        { q: "هل أحفظ السن في الحليب؟", answeredBy: ["EMK-02"] },
      ],
    },
    warningSigns: [
      { sign: "An adult tooth knocked out", urgency: "emergency", sources: ["aae-knocked-out", "nhs-knocked-out"] },
    ],
    doNotSay: [
      { pattern: /(scrub|wipe|clean) the root/i, why: "Touching or scrubbing the root damages the cells needed for it to reattach.", example: "Scrub the root clean before putting it back." },
      { pattern: /(?<!not )put (the |a )?baby tooth back/i, why: "Baby teeth are not replanted.", example: "Put the baby tooth back in the socket." },
    ],
    usefulAngles: ["Crown, rinse, back in, or milk: the minutes before the dentist decide the most."],
    evidenceNote: "Time window differs by source (15 vs 30 minutes) and so does rinse advice (NHS milk/saline/saliva vs AAE water). The full IADT guideline was not read (paywall): read it before sign-off. Reviewer: add head-injury first-aid advice from a source you have read.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "chipped-cracked-tooth",
    prefix: "EMC",
    title: "A chipped, cracked or broken tooth",
    topic: "emergencies",
    services: ["crowns and bridges", "veneers", "fillings and decay"],
    facts: [
      {
        id: "EMC-01",
        statement: "For a cracked or broken tooth, rinse the mouth with warm water and hold a cold compress on the face to keep swelling down, then see a dentist.",
        certainty: "established",
        sources: ["ada-emergencies"],
      },
      {
        id: "EMC-02",
        statement: "Do not put aspirin on the aching tooth or the gum.",
        certainty: "established",
        sources: ["ada-emergencies"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Dişim kırıldı, acil mi?", answeredBy: ["EMC-01"] },
        { q: "Diş kırılınca hemen ne yapmalıyım?", answeredBy: ["EMC-01", "EMC-02"] },
      ],
      "en-US": [
        { q: "Is a chipped tooth an emergency?", answeredBy: ["EMC-01"] },
        { q: "What should I do right away if I crack a tooth?", answeredBy: ["EMC-01", "EMC-02"] },
      ],
      "en-GB": [
        { q: "I've chipped my front tooth, what now?", answeredBy: ["EMC-01"] },
        { q: "What should I do straight away if I break a tooth?", answeredBy: ["EMC-01", "EMC-02"] },
      ],
      de: [
        { q: "Ist ein abgebrochener Zahn ein Notfall?", answeredBy: ["EMC-01"] },
        { q: "Was soll ich sofort tun, wenn ein Zahn abbricht?", answeredBy: ["EMC-01", "EMC-02"] },
      ],
      es: [
        { q: "¿Un diente roto es una urgencia?", answeredBy: ["EMC-01"] },
        { q: "¿Qué hago enseguida si se me rompe un diente?", answeredBy: ["EMC-01", "EMC-02"] },
      ],
      fr: [
        { q: "Une dent cassée, c'est une urgence ?", answeredBy: ["EMC-01"] },
        { q: "Que faire tout de suite si je me casse une dent ?", answeredBy: ["EMC-01", "EMC-02"] },
      ],
      pl: [
        { q: "Czy ukruszony ząb to nagły przypadek?", answeredBy: ["EMC-01"] },
        { q: "Co zrobić od razu, gdy ułamie się ząb?", answeredBy: ["EMC-01", "EMC-02"] },
      ],
      ja: [
        { q: "歯が欠けたら急いで受診すべきですか？", answeredBy: ["EMC-01"] },
        { q: "歯が欠けたらすぐ何をすればいいですか？", answeredBy: ["EMC-01", "EMC-02"] },
      ],
      ar: [
        { q: "هل كسر السن حالة طارئة؟", answeredBy: ["EMC-01"] },
        { q: "ماذا أفعل فورًا إذا انكسر سني؟", answeredBy: ["EMC-01", "EMC-02"] },
      ],
    },
    warningSigns: [
      { sign: "A broken tooth with severe pain, bleeding from inside the tooth or swelling", urgency: "same-day", sources: ["ada-emergencies", "nhs-abscess"] },
    ],
    doNotSay: [
      { pattern: /(?<!not )(put|rub|place) (an? )?aspirin (on|against) (the|your) gums?/i, why: "Aspirin on the gum can burn it (ADA).", example: "Put an aspirin on your gum next to the tooth." },
    ],
    usefulAngles: ["Rinse with warm water, hold a cold compress on the face, and call the dentist."],
    evidenceNote: "Repair options for a broken tooth (bonding, filling, veneer, crown, root canal) were removed: no source read covers fractured-tooth repair. Reviewer: add from the IADT crown-fracture guideline once read.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "pregnancy",
    prefix: "PRG",
    title: "Dental care in pregnancy",
    topic: "special-groups",
    services: ["gums", "check-ups", "cleaning"],
    facts: [
      {
        id: "PRG-01",
        statement: "Gums are more likely to be swollen and bleed in pregnancy, especially in the second and third trimesters.",
        certainty: "usually",
        sources: ["figuero-2013", "ada-pregnancy"],
      },
      {
        id: "PRG-02",
        statement: "Dental check-ups and needed treatment are encouraged in pregnancy, and local anaesthetics and dental X-rays are considered safe; in a high-risk pregnancy the dentist or doctor may postpone some treatments.",
        certainty: "established",
        sources: ["ada-pregnancy"],
      },
      {
        id: "PRG-03",
        statement: "After being sick, rinse with water or a teaspoon of baking soda in water, and wait at least 30 minutes before brushing.",
        numbers: [{ min: 30, max: 30, unit: "minute", what: "wait before brushing after vomiting" }],
        certainty: "usually",
        sources: ["ada-pregnancy", "healthdirect-erosion"],
      },
      {
        id: "PRG-04",
        statement: "In England, NHS dental care is free during pregnancy and for 1 year after the birth.",
        numbers: [{ min: 1, max: 1, unit: "year", what: "free care after birth (England)" }],
        certainty: "established",
        sources: ["nhs-gum-disease"],
        markets: ["en-GB"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Hamileyken diş tedavisi yaptırabilir miyim?", answeredBy: ["PRG-02"] },
        { q: "Hamilelikte diş röntgeni çekilir mi?", answeredBy: ["PRG-02"] },
      ],
      "en-US": [
        { q: "Is it safe to go to the dentist while pregnant?", answeredBy: ["PRG-02"] },
        { q: "Can I get a dental X-ray while pregnant?", answeredBy: ["PRG-02"] },
      ],
      "en-GB": [
        { q: "Is dental treatment free when pregnant?", answeredBy: ["PRG-04"] },
        { q: "Why do my gums bleed in pregnancy?", answeredBy: ["PRG-01"] },
      ],
      de: [
        { q: "Darf ich in der Schwangerschaft zum Zahnarzt?", answeredBy: ["PRG-02"] },
        { q: "Darf man in der Schwangerschaft Zähne röntgen?", answeredBy: ["PRG-02"] },
        { q: "Warum blutet mein Zahnfleisch in der Schwangerschaft?", answeredBy: ["PRG-01"] },
      ],
      es: [
        { q: "¿Puedo ir al dentista embarazada?", answeredBy: ["PRG-02"] },
        { q: "¿Es segura la anestesia dental en el embarazo?", answeredBy: ["PRG-02"] },
      ],
      fr: [
        { q: "Peut-on aller chez le dentiste enceinte ?", answeredBy: ["PRG-02"] },
        { q: "L'anesthésie dentaire est-elle sans risque enceinte ?", answeredBy: ["PRG-02"] },
      ],
      pl: [
        { q: "Czy w ciąży można leczyć zęby?", answeredBy: ["PRG-02"] },
        { q: "Czy znieczulenie u dentysty w ciąży jest bezpieczne?", answeredBy: ["PRG-02"] },
      ],
      ja: [
        { q: "妊娠中に歯の治療を受けても大丈夫ですか？", answeredBy: ["PRG-02"] },
        { q: "妊娠中に歯ぐきから血が出るのはなぜですか？", answeredBy: ["PRG-01"] },
      ],
      ar: [
        { q: "هل علاج الأسنان آمن أثناء الحمل؟", answeredBy: ["PRG-02"] },
        { q: "لماذا تنزف اللثة أثناء الحمل؟", answeredBy: ["PRG-01"] },
      ],
    },
    warningSigns: [
      { sign: "A lump on the gum during pregnancy", urgency: "soon", sources: ["ada-pregnancy"] },
      { sign: "Very sore, swollen gums or a loose tooth", urgency: "soon", sources: ["nhs-gum-disease"] },
    ],
    doNotSay: [
      { pattern: /(avoid|postpone|delay) (all )?(dental )?(treatment|the dentist|check-?ups) (until|till) after (the )?(birth|delivery|pregnancy)/i, why: "Care during pregnancy is encouraged.", example: "Avoid dental treatment until after the birth." },
      { pattern: /(a|one) tooth (lost )?(for )?every (baby|pregnancy|child)/i, why: "Folk saying; not a fact.", example: "You lose a tooth for every baby." },
    ],
    usefulAngles: ["Tell the dentist you are pregnant; it changes the plan, not whether you can come."],
    evidenceNote: "Free NHS care applies to England only; other markets must not reuse PRG-04.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "diabetes",
    prefix: "DIA",
    title: "Diabetes and gums",
    topic: "special-groups",
    services: ["gums", "check-ups"],
    facts: [
      {
        id: "DIA-01",
        statement: "The European Federation of Periodontology says people with diabetes are about 3 times more likely to develop periodontitis, and that the higher risk is when blood sugar is not managed: with well-managed blood sugar the risk is not higher.",
        numbers: [{ min: 3, max: 3, unit: "times", what: "relative likelihood of periodontitis" }],
        certainty: "usually",
        sources: ["efp-periodontitis"],
      },
      {
        id: "DIA-02",
        statement: "The link works both ways: serious gum disease can make blood sugar harder to control.",
        certainty: "usually",
        sources: ["ada-diabetes"],
      },
      {
        id: "DIA-03",
        statement: "In trials of people with diabetes and gum disease, gum treatment lowered HbA1c by about 0.43 percentage points at 3 to 4 months and 0.30 at 6 months compared with no treatment; it does not replace diabetes care.",
        numbers: [{ min: 0.3, max: 0.43, unit: "percent", what: "HbA1c reduction (percentage points)" }, { min: 3, max: 6, unit: "month", what: "follow-up", role: "follow-up" }],
        certainty: "usually",
        sources: ["simpson-2022"],
        outcomeStat: true,
      },
      {
        id: "DIA-04",
        statement: "Diabetes can also mean less saliva and a dry mouth, which raises the risk of decay.",
        certainty: "usually",
        sources: ["ada-diabetes"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Şeker hastalığı dişleri etkiler mi?", answeredBy: ["DIA-01", "DIA-02"] },
        { q: "Diş eti tedavisi şekeri düşürür mü?", answeredBy: ["DIA-02", "DIA-03"] },
      ],
      "en-US": [
        { q: "Does diabetes affect your gums?", answeredBy: ["DIA-01", "DIA-02"] },
        { q: "Can treating gum disease help my A1C?", answeredBy: ["DIA-03"] },
      ],
      "en-GB": [
        { q: "Why do diabetics get gum disease?", answeredBy: ["DIA-01", "DIA-02"] },
        { q: "Should I tell my dentist I have diabetes?", answeredBy: ["DIA-01", "DIA-02"] },
      ],
      de: [
        { q: "Beeinflusst Diabetes das Zahnfleisch?", answeredBy: ["DIA-01", "DIA-02"] },
        { q: "Hilft eine Parodontitis-Behandlung dem Blutzucker?", answeredBy: ["DIA-02", "DIA-03"] },
      ],
      es: [
        { q: "¿La diabetes afecta a las encías?", answeredBy: ["DIA-01", "DIA-02"] },
        { q: "¿Tratar las encías ayuda con el azúcar?", answeredBy: ["DIA-02", "DIA-03"] },
      ],
      fr: [
        { q: "Le diabète abîme-t-il les gencives ?", answeredBy: ["DIA-01", "DIA-02"] },
        { q: "Soigner les gencives aide-t-il la glycémie ?", answeredBy: ["DIA-02", "DIA-03"] },
      ],
      pl: [
        { q: "Czy cukrzyca wpływa na dziąsła?", answeredBy: ["DIA-01", "DIA-02"] },
        { q: "Czy leczenie dziąseł pomaga przy cukrzycy?", answeredBy: ["DIA-02", "DIA-03"] },
      ],
      ja: [
        { q: "糖尿病は歯ぐきに影響しますか？", answeredBy: ["DIA-01", "DIA-02"] },
        { q: "歯周病の治療で血糖値は下がりますか？", answeredBy: ["DIA-02", "DIA-03"] },
      ],
      ar: [
        { q: "هل يؤثر السكري على اللثة؟", answeredBy: ["DIA-01", "DIA-02"] },
        { q: "هل علاج اللثة يساعد في ضبط السكر؟", answeredBy: ["DIA-02", "DIA-03"] },
      ],
    },
    warningSigns: [
      { sign: "Bleeding, swollen gums or loose teeth in someone with diabetes", urgency: "soon", sources: ["nhs-gum-disease", "ada-diabetes"] },
    ],
    doNotSay: [
      { pattern: /gum treatment (will )?(lowers?|controls?|fix(es)?) (your )?(diabetes|blood sugar)/i, why: "The effect is modest and shown in trial averages; it is not diabetes treatment.", example: "Gum treatment lowers your blood sugar." },
    ],
    usefulAngles: ["Tell the dentist about diabetes and the doctor about gum disease: each affects the other."],
    evidenceNote: "HbA1c effect is moderate-certainty and modest; must not be framed as a diabetes treatment.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "smoking",
    prefix: "SMK",
    title: "Smoking and the mouth",
    topic: "special-groups",
    services: ["gums", "implants", "check-ups"],
    facts: [
      {
        id: "SMK-01",
        statement: "Smokers have about twice the risk of gum disease of non-smokers.",
        numbers: [{ min: 2, max: 2, unit: "times", what: "relative risk of gum disease" }],
        certainty: "established",
        sources: ["cdc-smoking-gums"],
      },
      {
        id: "SMK-02",
        statement: "Gum treatment may not work as well in smokers; studies report that about 90% of cases that do not respond to treatment are in smokers (EFP).",
        outcomeStat: true,
        numbers: [{ min: 90, max: 90, unit: "percent", what: "non-responding cases who smoke" }],
        certainty: "usually",
        sources: ["cdc-smoking-gums", "efp-periodontitis"],
      },
      {
        id: "SMK-03",
        statement: "Tobacco slows healing after implant surgery.",
        certainty: "usually",
        sources: ["ada-implants"],
      },
      {
        id: "SMK-04",
        statement: "Smoking and chewing tobacco are causes of mouth cancer.",
        certainty: "established",
        sources: ["nhs-mouth-cancer-causes"],
      },
      {
        id: "SMK-05",
        statement: "Stopping smoking helps the gums heal.",
        certainty: "usually",
        sources: ["cdc-smoking-gums"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Sigara diş etlerine zarar verir mi?", answeredBy: ["SMK-01"] },
        { q: "Sigara içenlere implant yapılır mı?", answeredBy: ["SMK-03"] },
      ],
      "en-US": [
        { q: "Does smoking cause gum disease?", answeredBy: ["SMK-01"] },
        { q: "Can smokers get dental implants?", answeredBy: ["SMK-03"] },
      ],
      "en-GB": [
        { q: "Does smoking cause gum disease?", answeredBy: ["SMK-01"] },
        { q: "Will my gums get better if I stop smoking?", answeredBy: ["SMK-05"] },
      ],
      de: [
        { q: "Schadet Rauchen dem Zahnfleisch?", answeredBy: ["SMK-01"] },
        { q: "Kann man als Raucher Implantate bekommen?", answeredBy: ["SMK-03"] },
      ],
      es: [
        { q: "¿Fumar daña las encías?", answeredBy: ["SMK-01"] },
        { q: "¿Un fumador puede ponerse implantes?", answeredBy: ["SMK-03"] },
      ],
      fr: [
        { q: "Le tabac abîme-t-il les gencives ?", answeredBy: ["SMK-01"] },
        { q: "Peut-on poser des implants chez un fumeur ?", answeredBy: ["SMK-03"] },
      ],
      pl: [
        { q: "Czy palenie szkodzi dziąsłom?", answeredBy: ["SMK-01"] },
        { q: "Czy palacz może mieć implanty?", answeredBy: ["SMK-03"] },
      ],
      ja: [
        { q: "タバコは歯ぐきに悪いですか？", answeredBy: ["SMK-01"] },
        { q: "喫煙者でもインプラントはできますか？", answeredBy: ["SMK-03"] },
      ],
      ar: [
        { q: "هل التدخين يضر اللثة؟", answeredBy: ["SMK-01"] },
        { q: "هل يمكن للمدخن زراعة الأسنان؟", answeredBy: ["SMK-03"] },
      ],
    },
    warningSigns: [
      { sign: "A mouth ulcer that has not healed after 3 weeks, or a red or white patch", urgency: "soon", sources: ["nhs-mouth-cancer-symptoms"] },
    ],
    doNotSay: [
      { pattern: /smokers? (can'?t|cannot|can never) (get|have) implants/i, why: "Smoking raises risk; the decision is individual.", example: "Smokers can't get implants." },
    ],
    usefulAngles: ["Stopping smoking helps the gums heal, and gum treatment tends to work better without it."],
    evidenceNote: "Smoking is widely taught to mask gum bleeding, but no source read here says so; not stated.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
  {
    id: "oral-cancer-check",
    prefix: "ORC",
    title: "Mouth cancer: what the dentist looks for",
    topic: "special-groups",
    services: ["check-ups"],
    facts: [
      {
        id: "ORC-01",
        statement: "See a doctor or dentist about a mouth ulcer that lasts more than 3 weeks, a lump, or a red or white patch.",
        numbers: [{ min: 3, max: 3, unit: "week", what: "ulcer duration" }],
        certainty: "established",
        sources: ["nhs-mouth-cancer-symptoms"],
      },
      {
        id: "ORC-02",
        statement: "Main risk factors are smoking or chewing tobacco, betel nut or paan, drinking a lot of alcohol, and some types of HPV.",
        certainty: "established",
        sources: ["nhs-mouth-cancer-causes", "who-oral-health"],
      },
      {
        id: "ORC-03",
        statement: "The WHO counted 389,846 new cancers of the lip and mouth worldwide in 2022.",
        numbers: [{ min: 389846, max: 389846, unit: "cases", what: "new lip and oral cavity cancers worldwide" }, { min: 2022, max: 2022, unit: "year", what: "year counted" }],
        certainty: "established",
        sources: ["who-oral-health"],
      },
    ],
    patientQuestions: {
      tr: [
        { q: "Geçmeyen ağız yarası tehlikeli mi?", answeredBy: ["ORC-01"] },
        { q: "Diş hekimi kontrolde ağız kanserine bakar mı?", answeredBy: ["ORC-01"] },
      ],
      "en-US": [
        { q: "Does my dentist check for oral cancer?", answeredBy: ["ORC-01"] },
        { q: "When should I worry about a mouth sore?", answeredBy: ["ORC-01"] },
      ],
      "en-GB": [
        { q: "How long should a mouth ulcer last before I see someone?", answeredBy: ["ORC-01"] },
        { q: "Who checks for mouth cancer, GP or dentist?", answeredBy: ["ORC-01"] },
      ],
      de: [
        { q: "Wann ist eine Wunde im Mund gefährlich?", answeredBy: ["ORC-01"] },
        { q: "Untersucht der Zahnarzt auf Mundkrebs?", answeredBy: ["ORC-01"] },
      ],
      es: [
        { q: "¿Cuándo preocuparse por una llaga en la boca?", answeredBy: ["ORC-01"] },
        { q: "¿El dentista revisa el cáncer oral?", answeredBy: ["ORC-01"] },
      ],
      fr: [
        { q: "Quand s'inquiéter d'un aphte qui ne guérit pas ?", answeredBy: ["ORC-01"] },
        { q: "Le dentiste dépiste-t-il le cancer de la bouche ?", answeredBy: ["ORC-01"] },
      ],
      pl: [
        { q: "Kiedy niegojąca się rana w ustach jest groźna?", answeredBy: ["ORC-01"] },
        { q: "Czy dentysta sprawdza raka jamy ustnej?", answeredBy: ["ORC-01"] },
      ],
      ja: [
        { q: "治らない口内炎は危険ですか？", answeredBy: ["ORC-01"] },
        { q: "歯科検診で口腔がんも見てもらえますか？", answeredBy: ["ORC-01"] },
      ],
      ar: [
        { q: "متى تكون قرحة الفم مقلقة؟", answeredBy: ["ORC-01"] },
        { q: "هل يفحص طبيب الأسنان سرطان الفم؟", answeredBy: ["ORC-01"] },
      ],
    },
    warningSigns: [
      { sign: "An ulcer that has not healed after 3 weeks", urgency: "soon", sources: ["nhs-mouth-cancer-symptoms"] },
      { sign: "A lump, or a red or white patch in the mouth", urgency: "soon", sources: ["nhs-mouth-cancer-symptoms"] },
    ],
    doNotSay: [
      { pattern: /(check-?ups?|screening) (will )?(catch|detect)e?s? (all|every|any) (mouth|oral) cancer/i, why: "No check finds every cancer.", example: "Check-ups catch every mouth cancer." },
    ],
    usefulAngles: ["A routine check-up also looks at the tongue, cheeks and gums, not only the teeth."],
    evidenceNote: "Keep tone calm: KM fear rules apply. The angle about the dentist looking at soft tissues is general practice; reviewer to confirm per market.",
    reviewedBy: UNREVIEWED,
    lastChecked: CHECKED,
  },
];
