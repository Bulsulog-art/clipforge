/**
 * The standard, shown rather than described.
 *
 * Hand-written reference scripts for the launch markets (Türkiye, Spain,
 * Mexico, Germany), at the level a dentist reads and thinks "that is how I
 * would explain it, but better": one takeaway, a hook that opens a question
 * in the first two seconds, spoken (not written) register, hedged where
 * outcomes vary, a calm close that fits the market's advertising rules.
 *
 * The writers see ONE example in their language, on a different subject
 * from the video they are writing, and are told never to reuse its subject,
 * hook or sentences — the example is for sound and shape, not content.
 * Every example is graded by the offline rubric in the tests (rubric.ts):
 * it must pass the hard compliance rules and score 5 on every dimension a
 * pattern can check, or it teaches the wrong thing.
 *
 * Clinical content is mainstream guidance (NHS/ADA/national associations):
 * "spit, don't rinse" after brushing; wait after acidic drinks before
 * brushing; temporary filling after a root canal; gingival bleeding usually
 * means inflammation and improves with gentle cleaning; tongue coating and
 * morning breath; bruxism signs and night guards.
 */
import type { Pillar } from "./profile.js";

export type ExampleScene =
  | { kind: "hook"; text: string }
  | { kind: "statement"; text: string }
  | { kind: "list"; heading: string; items: string[] }
  | { kind: "compare"; left: { label: string; text: string }; right: { label: string; text: string } }
  | { kind: "cta"; text: string };

export type ScriptExample = {
  id: string;
  language: string;
  /** The market it was written for (the CTA follows that market's rules). */
  country: string;
  address: "formal" | "informal";
  service: string;
  pillar: Pillar;
  title: string;
  question: string;
  /** The one sentence the viewer should remember. */
  takeaway: string;
  hook: string;
  scenes: ExampleScene[];
  narration: string;
};

export const EXAMPLES: ScriptExample[] = [
  {
    id: "tr-spit-dont-rinse",
    language: "tr",
    country: "TR",
    address: "formal",
    service: "Diş taşı temizliği",
    pillar: "prevention",
    title: "Fırçaladıktan sonra çalkalamak",
    question: "Diş fırçaladıktan sonra ağzımı suyla çalkalamalı mıyım?",
    takeaway: "Fırçaladıktan sonra köpüğü tükürün, suyla çalkalamayın.",
    hook: "Fırçaladıktan sonra ağzınızı suyla çalkalıyor musunuz?",
    scenes: [
      { kind: "hook", text: "Fırçaladıktan sonra ağzınızı suyla çalkalıyor musunuz?" },
      { kind: "statement", text: "Macundaki florür, dişin üstünde biraz kalırsa daha çok işe yarayabilir." },
      { kind: "compare", left: { label: "Suyla çalkalamak", text: "Florürün çoğu akıp gider." }, right: { label: "Sadece tükürmek", text: "Florür dişte biraz daha kalır." } },
      { kind: "statement", text: "Köpüğü tükürün, suyla çalkalamayın. Hafif macun tadı normal." },
      { kind: "cta", text: "Akşam fırçasından sonra da yalnızca tükürüp bırakın." },
    ],
    narration:
      "Dişlerinizi fırçaladınız, sonra hemen ağzınızı suyla çalkaladınız. " +
      "Oysa macundaki florür, dişin üstünde biraz kalırsa daha çok işe yarayabilir. " +
      "Suyla çalkalayınca büyük kısmı akıp gidiyor, sadece tükürürseniz dişte biraz daha kalıyor. " +
      "O yüzden köpüğü tükürmeniz yeterli, ağzınızda hafif bir macun tadı kalırsa bu gayet normal. " +
      "Özellikle akşam, yatmadan önceki fırçalamadan sonra yalnızca tükürüp bırakın ki florür gece boyunca dişinizde kalsın.",
  },
  {
    id: "tr-root-canal-temporary",
    language: "tr",
    country: "TR",
    address: "formal",
    service: "Kanal tedavisi",
    pillar: "aftercare",
    title: "Kanal tedavisinden sonraki ilk günler",
    question: "Kanal tedavisinden sonra o dişle hemen yemek yiyebilir miyim?",
    takeaway: "Kalıcı dolgu yapılana kadar o taraftan sert şey çiğnemeyin.",
    hook: "Kanal bitti ama diş daha hazır değil.",
    scenes: [
      { kind: "hook", text: "Kanal bitti ama diş daha hazır değil." },
      { kind: "list", heading: "Kalıcı dolguya kadar", items: ["O taraftan sert şey çiğnemeyin.", "Birkaç gün hafif hassasiyet olabilir.", "Şişlik ya da artan ağrıda hekiminizi arayın."] },
      { kind: "statement", text: "Geçici dolgu uzun süre dayanmak için yapılmaz; sonraki randevuyu ertelemeyin." },
      { kind: "cta", text: "Sakız çiğnemeyin; geçici dolguyu yerinden oynatabilir." },
    ],
    narration:
      "Kanal tedavisi bitti, uyuşukluk geçti, ama diş daha hazır değil. " +
      "Üstünde çoğu zaman geçici bir dolgu var, o yüzden kalıcısı yapılana kadar o taraftan sert şey çiğnemeyin. " +
      "Birkaç gün hafif bir hassasiyet olabilir, bu normal. Şişlik olursa ya da ağrı giderek artarsa hekiminizi arayın. " +
      "Geçici dolgu uzun süre dayanmak için yapılmaz, sonraki randevuyu ertelemeyin. " +
      "Bu arada sakız da çiğnemeyin, yapışıp dolguyu yerinden oynatabilir.",
  },
  {
    id: "es-acid-then-brush",
    language: "es",
    country: "ES",
    address: "informal",
    service: "Limpieza dental",
    pillar: "prevention",
    title: "Cepillarte justo después de algo ácido",
    question: "¿Me cepillo los dientes justo después de tomar zumo de naranja?",
    takeaway: "Después de algo ácido, espera entre media hora y una hora antes de cepillarte.",
    hook: "¿Zumo de naranja y directo al cepillo?",
    scenes: [
      { kind: "hook", text: "¿Zumo de naranja y directo al cepillo?" },
      { kind: "statement", text: "Tras algo ácido, el esmalte queda más blando durante un rato." },
      { kind: "compare", left: { label: "Cepillarte al momento", text: "Puede desgastar más el esmalte." }, right: { label: "Esperar 30–60 minutos", text: "La saliva ayuda a que se recupere." } },
      { kind: "statement", text: "Mientras tanto, un trago de agua ya ayuda." },
      { kind: "cta", text: "¿Notas sensibilidad con lo ácido? Coméntalo en tu próxima revisión." },
    ],
    narration:
      "Te tomas un zumo de naranja y vas directo a lavarte los dientes. Parece lo lógico, pero tiene truco. " +
      "Después de algo ácido, el esmalte queda más blando durante un rato, y si te cepillas justo entonces puedes desgastarlo más. " +
      "Lo que se suele aconsejar es esperar entre 30 y 60 minutos, y que la saliva haga su trabajo. " +
      "Mientras tanto, un trago de agua ya ayuda. " +
      "Y si notas sensibilidad con lo ácido, coméntalo en tu próxima revisión.",
  },
  {
    id: "mx-bruxism-guard",
    language: "es",
    country: "MX",
    address: "formal",
    service: "Guardas oclusales",
    pillar: "education",
    title: "Rechinar los dientes dormido",
    question: "¿Por qué amanezco con la mandíbula cansada?",
    takeaway: "Si amanece con la mandíbula cansada, coménteselo a su dentista: puede ser bruxismo.",
    hook: "¿Amanece con la mandíbula cansada?",
    scenes: [
      { kind: "hook", text: "¿Amanece con la mandíbula cansada?" },
      { kind: "statement", text: "Apretar o rechinar los dientes dormido es más común de lo que parece." },
      { kind: "list", heading: "Señales frecuentes", items: ["Mandíbula cansada al despertar", "Dolor de cabeza por la mañana", "Dientes desgastados o sensibles"] },
      { kind: "statement", text: "Una guarda nocturna hecha a su medida puede ayudar a cuidar sus dientes." },
      { kind: "cta", text: "¿Le suena? Coménteselo a su dentista en su próxima consulta." },
    ],
    narration:
      "¿Se despierta con la mandíbula cansada, o con dolor de cabeza desde temprano? Puede que esté apretando o rechinando los dientes mientras duerme. " +
      "Es más común de lo que parece, y mucha gente ni se da cuenta. " +
      "Con el tiempo, los dientes se pueden desgastar o ponerse sensibles. " +
      "Su dentista revisa si hay desgaste y, si hace falta, le propone una guarda nocturna hecha a su medida. " +
      "Si le suena, coménteselo en su próxima consulta.",
  },
  {
    id: "de-bleeding-gums",
    language: "de",
    country: "DE",
    address: "formal",
    service: "Professionelle Zahnreinigung",
    pillar: "myth",
    title: "Zahnfleischbluten beim Putzen",
    question: "Soll ich weniger putzen, wenn mein Zahnfleisch blutet?",
    takeaway: "Blutet das Zahnfleisch, sanft weiterputzen statt die Stelle auszulassen.",
    hook: "Zahnfleischbluten? Bloß nicht die Stelle auslassen.",
    scenes: [
      { kind: "hook", text: "Zahnfleischbluten? Bloß nicht die Stelle auslassen." },
      { kind: "statement", text: "Oft steckt eine Entzündung durch Beläge dahinter." },
      { kind: "compare", left: { label: "Stelle auslassen", text: "Beläge bleiben länger liegen." }, right: { label: "Sanft weiterputzen", text: "Das Zahnfleisch kann sich beruhigen." } },
      { kind: "list", heading: "So geht's", items: ["Weiche Zahnbürste", "Zahnzwischenräume mitreinigen", "Nach 1–2 Wochen noch Blut? Zur Kontrolle"] },
      { kind: "cta", text: "Fragen Sie uns gern bei Ihrer nächsten Kontrolle." },
    ],
    narration:
      "Es blutet beim Putzen, also lieber die Stelle auslassen? Verständlich, aber meistens genau verkehrt. " +
      "Oft steckt eine Entzündung dahinter, und die kommt von Belägen genau an dieser Stelle. " +
      "Putzen Sie also sanft weiter, mit einer weichen Bürste, auch in den Zwischenräumen. " +
      "Meist beruhigt sich das Zahnfleisch dann in ein, zwei Wochen. Blutet es danach noch, schauen wir uns das bei der nächsten Kontrolle gern an.",
  },
  {
    id: "de-tongue-morning-breath",
    language: "de",
    country: "DE",
    address: "informal",
    service: "Professionelle Zahnreinigung",
    pillar: "prevention",
    title: "Mundgeruch am Morgen",
    question: "Warum habe ich morgens Mundgeruch, obwohl ich gründlich putze?",
    takeaway: "Bei Mundgeruch die Zunge mitreinigen: sanft, von hinten nach vorn.",
    hook: "Morgens Mundgeruch, obwohl du gründlich putzt?",
    scenes: [
      { kind: "hook", text: "Morgens Mundgeruch, obwohl du gründlich putzt?" },
      { kind: "statement", text: "Nachts bildet sich weniger Speichel. Bakterien haben leichtes Spiel." },
      { kind: "list", heading: "Oft vergessen: die Zunge", items: ["Beläge sitzen vor allem hinten", "Sanft von hinten nach vorn reinigen", "Zungenschaber oder Zahnbürste"] },
      { kind: "statement", text: "Bleibt der Geruch, kann auch etwas anderes dahinterstecken." },
      { kind: "cta", text: "Sprich es bei deiner nächsten Kontrolle einfach an." },
    ],
    narration:
      "Du putzt gründlich, und trotzdem riecht's morgens nicht ganz frisch? " +
      "Das ist erst mal normal, weil nachts weniger Speichel fließt und Bakterien leichtes Spiel haben. " +
      "Oft vergessen wird dabei die Zunge, denn vor allem hinten sammeln sich Beläge. " +
      "Reinige sie sanft von hinten nach vorn, mit einem Zungenschaber oder deiner Zahnbürste. " +
      "Bleibt der Geruch trotzdem, kann etwas anderes dahinterstecken. Sprich es bei deiner nächsten Kontrolle einfach an.",
  },
  // Poland and Japan had no reference until 2026-12 and scored lowest on
  // voice (pl 2.64, ja 3.50 of 5): the Polish one says "Państwo" twice, not
  // in every sentence; the Japanese one varies its sentence endings.
  // Mainstream guidance: a light grip and a soft brush (splayed bristles
  // are a sign of pressing too hard); after brushing, one small rinse at
  // most, so the fluoride stays on the teeth (the Japanese societies'
  // 2023 fluoride-toothpaste recommendation).
  {
    id: "pl-brushing-too-hard",
    language: "pl",
    country: "PL",
    address: "formal",
    service: "Profilaktyka",
    pillar: "myth",
    title: "Mocniej znaczy czyściej?",
    question: "Czy mocniejsze szczotkowanie lepiej czyści zęby?",
    takeaway: "Szczotkować delikatnie, miękką szczoteczką, bez dociskania.",
    hook: "Szczoteczka po kilku tygodniach wygląda jak miotła?",
    scenes: [
      { kind: "hook", text: "Szczoteczka po kilku tygodniach wygląda jak miotła?" },
      { kind: "statement", text: "Rozchylone włosie to często znak zbyt mocnego docisku." },
      { kind: "compare", left: { label: "Mocny docisk", text: "Może podrażniać dziąsła." }, right: { label: "Delikatnie", text: "Płytka i tak schodzi." } },
      { kind: "statement", text: "Miękka szczoteczka, małe ruchy, lekki nacisk." },
      { kind: "cta", text: "Technikę chętnie sprawdzimy na najbliższej kontroli." },
    ],
    narration:
      "Włosie rozchodzi się na boki już po kilku tygodniach? To zwykle znak, że szczoteczkę dociskają Państwo za mocno. " +
      "Wiem, wydaje się, że im mocniej, tym czyściej. Ale płytka jest miękka. " +
      "Schodzi przy lekkim ruchu, a mocny docisk niczego tu nie dodaje i z czasem może podrażniać dziąsła. " +
      "Wystarczy miękka szczoteczka, małe ruchy i nacisk jak przy pisaniu długopisem. " +
      "Jeśli chcą Państwo sprawdzić swoją technikę, chętnie obejrzę ją na najbliższej kontroli.",
  },
  {
    id: "ja-rinse-once",
    language: "ja",
    country: "JP",
    address: "formal",
    service: "予防歯科",
    pillar: "prevention",
    title: "歯みがき後のうがい",
    question: "歯みがきの後、何回もうがいしたほうがいいですか？",
    takeaway: "歯みがきの後のうがいは、少なめの水で1回にする。",
    hook: "歯みがきの後、何回もゆすいでいませんか？",
    scenes: [
      { kind: "hook", text: "歯みがきの後、何回もゆすいでいませんか？" },
      { kind: "statement", text: "歯みがき粉のフッ素は、歯に残るほど働きやすくなります。" },
      { kind: "compare", left: { label: "何回もゆすぐ", text: "フッ素が流れやすい" }, right: { label: "少なめの水で1回", text: "フッ素が歯に残りやすい" } },
      { kind: "statement", text: "少し味が残っても大丈夫です。" },
      { kind: "cta", text: "合う歯みがき粉は、次の検診で聞いてくださいね。" },
    ],
    narration:
      "すっきりするまで、何回もゆすぎたくなりますよね。" +
      "でも実は、そこが少しもったいないところなんです。" +
      "歯みがき粉に入っているフッ素は、歯の表面に残っているほど働きやすくなります。" +
      "何回もゆすぐと、そのぶん流れてしまいます。" +
      "うがいは少なめの水で1回、それで十分です。少し味が残っても、気にしなくて大丈夫ですよ。" +
      "どの歯みがき粉が合うかは、次の検診のときに聞いてくださいね。",
  },
  // 2026-12-10 (script guidance): English, French and Arabic had no
  // reference at all, and every language now has at least two, so the
  // writers see two shapes (a moment and a myth or mistake) instead of one.
  // Written natively, not translated. Clinical content is mainstream
  // guidance: short-lived sensitivity after whitening or scaling; a
  // rice-grain smear of fluoride toothpaste under 3 and a pea-sized amount
  // from 3 to 6 (ADA/AAP); aligners worn 20 to 22 hours, water only while in;
  // gums around an implant can become inflamed and are cleaned like a tooth's
  // (peri-implant mucositis); tartar cannot be brushed off; tenderness for a
  // few days after a root canal and a temporary filling that is not for hard
  // chewing; parents brushing after children until they write fluently (the
  // German "Nachputzen" rule of thumb, DGZMK/DGKiZ).
  {
    id: "en-whitening-sensitivity",
    language: "en",
    country: "US",
    address: "informal",
    service: "Teeth whitening",
    pillar: "aftercare",
    title: "Sensitive teeth after whitening",
    question: "Is it normal for my teeth to hurt after whitening?",
    takeaway: "Some sensitivity after whitening is common and usually fades within a few days.",
    hook: "Whitening done, and now ice water stings?",
    scenes: [
      { kind: "hook", text: "Whitening done, and now ice water stings?" },
      { kind: "statement", text: "Some sensitivity after whitening is common, and it usually fades within a few days." },
      { kind: "list", heading: "While it settles", items: ["Lukewarm drinks, not icy", "Toothpaste for sensitive teeth", "Easy on coffee and red wine"] },
      { kind: "statement", text: "Still sensitive after a few days? Have it checked soon." },
      { kind: "cta", text: "Whitening this week? Keep sensitive-teeth toothpaste by the sink." },
    ],
    narration:
      "One sip of ice water, and there's that sharp little zing. " +
      "It's common after whitening, and for most people it fades within a few days. " +
      "While it settles, go for lukewarm drinks and brush with a toothpaste for sensitive teeth. " +
      "Teeth also pick up stains more easily right after whitening, so go easy on coffee and red wine for now. " +
      "If it's still sensitive after a few days, have it checked soon. " +
      "And keep that toothpaste by the sink this week.",
  },
  {
    id: "en-toddler-toothpaste",
    language: "en",
    country: "US",
    address: "informal",
    service: "Children's dentistry",
    pillar: "prevention",
    title: "How much toothpaste for a toddler",
    question: "How much toothpaste should my toddler use?",
    takeaway: "Under 3, a smear of fluoride toothpaste the size of a grain of rice is enough.",
    hook: "A full stripe of toothpaste on a toddler's brush?",
    scenes: [
      { kind: "hook", text: "A full stripe of toothpaste on a toddler's brush?" },
      { kind: "statement", text: "Little kids swallow some of it, so the amount stays small." },
      { kind: "compare", left: { label: "Under 3", text: "A smear the size of a grain of rice" }, right: { label: "From 3 to 6", text: "A pea-sized amount" } },
      { kind: "statement", text: "Fluoride still helps protect new teeth: less paste, not no paste." },
      { kind: "cta", text: "Tonight, try the rice-grain amount and do the brushing for them." },
    ],
    narration:
      "A full stripe of toothpaste on that tiny brush? " +
      "That's more than a toddler needs, because little kids tend to swallow some of it. " +
      "Under 3, a smear about the size of a grain of rice is plenty, and from 3 to 6, a pea-sized amount. " +
      "But fluoride still helps protect those new teeth, so it's less paste, not no paste. " +
      "Tonight, try the rice-grain amount and do the brushing for them.",
  },
  {
    id: "en-aligners-coffee",
    language: "en",
    country: "US",
    address: "informal",
    service: "Clear aligners",
    pillar: "education",
    title: "Coffee with aligners in",
    question: "Can I drink coffee with my aligners in?",
    takeaway: "Aligners in, water only: take them out for anything else.",
    hook: "Sipping a latte with your aligners in?",
    scenes: [
      { kind: "hook", text: "Sipping a latte with your aligners in?" },
      { kind: "statement", text: "Drinks can pool inside the trays, right against your teeth." },
      { kind: "list", heading: "With aligners in", items: ["Plain water anytime", "Out for coffee, tea or soda", "Rinse before they go back in"] },
      { kind: "statement", text: "Most plans ask for 20 to 22 hours a day, so keep breaks short." },
      { kind: "cta", text: "Coffee habit? Plan your sips around your aligner breaks." },
    ],
    narration:
      "Video call, aligners in, latte in hand. Feels harmless. " +
      "The catch is that drinks can pool inside the trays and sit right against your teeth, sugar and acid included. " +
      "Coffee can stain the plastic too. " +
      "Plain water is fine anytime. " +
      "For coffee, tea or soda, take them out first, then rinse your mouth and the trays before they go back in. " +
      "Most plans ask for 20 to 22 hours a day, so plan your sips around those short breaks.",
  },
  {
    id: "fr-scaling-sensitivity",
    language: "fr",
    country: "FR",
    address: "formal",
    service: "Détartrage",
    pillar: "aftercare",
    title: "Dents sensibles après un détartrage",
    question: "Pourquoi mes dents sont sensibles après le détartrage ?",
    takeaway: "Une sensibilité après un détartrage passe en général en quelques jours.",
    hook: "Un détartrage, et maintenant le froid pique ?",
    scenes: [
      { kind: "hook", text: "Un détartrage, et maintenant le froid pique ?" },
      { kind: "statement", text: "Le tartre couvrait la dent près de la gencive. Sans lui, elle réagit plus au froid." },
      { kind: "list", heading: "Les jours suivants", items: ["Boissons tièdes plutôt que glacées", "Brosse souple, sans appuyer", "Dentifrice pour dents sensibles"] },
      { kind: "statement", text: "En général, ça passe en quelques jours. Après une semaine, on regarde." },
      { kind: "cta", text: "Ce soir, brossez en douceur, même là où c'est sensible." },
    ],
    narration:
      "Vous sortez du détartrage, vous buvez un verre d'eau fraîche, et ça pique. " +
      "Le tartre couvrait la dent près de la gencive, et sans lui, cette zone réagit davantage au froid. " +
      "Les jours suivants, préférez les boissons tièdes, une brosse souple sans appuyer, et un dentifrice pour dents sensibles. " +
      "En général, ça passe en quelques jours. Si c'est toujours là après une semaine, on regarde ensemble. " +
      "Et ce soir, brossez en douceur, même là où c'est sensible.",
  },
  {
    id: "fr-implant-gums",
    language: "fr",
    country: "FR",
    address: "formal",
    service: "Implants",
    pillar: "prevention",
    title: "Nettoyer autour d'un implant",
    question: "Un implant, ça se nettoie comme une dent ?",
    takeaway: "Un implant se brosse comme une dent, avec des brossettes entre les dents chaque jour.",
    hook: "Un implant, ça se nettoie aussi ?",
    scenes: [
      { kind: "hook", text: "Un implant, ça se nettoie aussi ?" },
      { kind: "statement", text: "Autour d'un implant, la gencive peut s'enflammer, comme autour d'une dent." },
      { kind: "list", heading: "Chaque jour", items: ["Brosse souple au ras de la gencive", "Brossettes entre les dents", "Saignements répétés ? À faire vérifier"] },
      { kind: "cta", text: "Ce soir, passez une brossette de chaque côté de l'implant." },
    ],
    narration:
      "Un implant ne fait pas de carie, c'est vrai. Mais la gencive autour, elle, peut s'enflammer, comme autour d'une dent naturelle. " +
      "On le nettoie donc avec le même soin. Une brosse souple au ras de la gencive, et chaque jour, des brossettes entre les dents. " +
      "Si la gencive saigne régulièrement autour de l'implant, faites-la vérifier bientôt, sans attendre le contrôle annuel. " +
      "Et ce soir, essayez une brossette de chaque côté.",
  },
  {
    id: "fr-aligners-coffee",
    language: "fr",
    country: "FR",
    address: "formal",
    service: "Aligneurs",
    pillar: "education",
    title: "Un café avec ses aligneurs",
    question: "Est-ce que je peux boire un café avec mes aligneurs ?",
    takeaway: "Aligneurs en bouche, seulement de l'eau. Pour le reste, on les retire.",
    hook: "Un café au bureau, aligneurs en bouche ?",
    scenes: [
      { kind: "hook", text: "Un café au bureau, aligneurs en bouche ?" },
      { kind: "statement", text: "La boisson peut rester piégée sous les gouttières, contre les dents." },
      { kind: "list", heading: "Aligneurs en bouche", items: ["L'eau, sans problème", "Café, thé, soda : on les retire", "On rince avant de les remettre"] },
      { kind: "statement", text: "En général, on les porte 20 à 22 heures par jour." },
      { kind: "cta", text: "Un café au bureau ? Gardez l'étui des aligneurs dans votre sac." },
    ],
    narration:
      "Un café au bureau, sans enlever vos aligneurs ? C'est tentant. " +
      "Le souci, c'est que la boisson se glisse sous les gouttières et reste contre les dents, avec son sucre et son acidité. " +
      "Le café peut aussi les tacher. L'eau, aucun problème. " +
      "Pour le reste, on les retire, puis on rince la bouche et les gouttières avant de les remettre. " +
      "On les porte en général 20 à 22 heures par jour, donc gardez l'étui dans votre sac.",
  },
  {
    id: "ar-whitening-coffee",
    language: "ar",
    country: "AE",
    address: "formal",
    service: "تبييض الأسنان",
    pillar: "aftercare",
    title: "القهوة بعد التبييض",
    question: "متى أستطيع شرب القهوة بعد تبييض الأسنان؟",
    takeaway: "في اليومين الأولين بعد التبييض، خففوا القهوة والمشروبات الداكنة.",
    hook: "أنهيتم جلسة التبييض، وفنجان القهوة ينتظر؟",
    scenes: [
      { kind: "hook", text: "أنهيتم جلسة التبييض، وفنجان القهوة ينتظر؟" },
      { kind: "statement", text: "بعد التبييض مباشرة، قد تلتقط الأسنان الألوان بسهولة أكبر." },
      { kind: "list", heading: "في أول يومين", items: ["الماء والحليب بدل القهوة", "شفاطة للمشروبات الملونة", "حساسية خفيفة أمر شائع"] },
      { kind: "statement", text: "إذا استمرت الحساسية أكثر من بضعة أيام، افحصوها قريباً." },
      { kind: "cta", text: "بعد الجلسة اليوم، اجعلوا الماء مشروبكم الأول." },
    ],
    narration:
      "رائحة القهوة بعد الجلسة مغرية، أعرف. " +
      "لكن في الأيام الأولى قد تلتقط الأسنان الألوان بسهولة أكبر، لذلك خففوا القهوة والشاي والمشروبات الداكنة لمدة يومين تقريباً. " +
      "الماء والحليب يناسبانكم الآن، وإذا شربتم شيئاً ملوناً فاستخدموا الشفاطة. " +
      "وقد تشعرون بحساسية خفيفة، وهذا أمر شائع يزول عادةً. " +
      "أما إذا استمرت أكثر من بضعة أيام، فافحصوها قريباً. " +
      "واليوم، اجعلوا الماء مشروبكم الأول.",
  },
  {
    id: "ar-tartar-brush",
    language: "ar",
    country: "AE",
    address: "formal",
    service: "تنظيف الأسنان",
    pillar: "education",
    title: "الجير لا يزول بالفرشاة",
    question: "هل يمكن إزالة الجير بالفرشاة في البيت؟",
    takeaway: "الجير المتصلب لا تزيله الفرشاة، ويزال بالتنظيف في العيادة.",
    hook: "بقعة صفراء خلف الأسنان لا تزول بالفرشاة؟",
    scenes: [
      { kind: "hook", text: "بقعة صفراء خلف الأسنان لا تزول بالفرشاة؟" },
      { kind: "statement", text: "غالباً هذا جير: بلاك بقي على السن حتى تصلب." },
      { kind: "compare", left: { label: "البلاك الطري", text: "تزيله الفرشاة والخيط يومياً." }, right: { label: "الجير المتصلب", text: "يزال بأدوات خاصة في العيادة." } },
      { kind: "statement", text: "كشطه بقوة في البيت قد يجرح اللثة." },
      { kind: "cta", text: "من اليوم، نظفوا خلف الأسنان الأمامية السفلية بعناية." },
    ],
    narration:
      "تفركون تلك البقعة الصفراء خلف الأسنان الأمامية، وهي لا تتحرك؟ " +
      "غالباً هذا جير، يعني طبقة بلاك بقيت على السن حتى تصلبت. " +
      "البلاك الطري تزيله الفرشاة والخيط كل يوم، أما الجير فيلتصق بالسن بقوة ويحتاج إلى أدوات خاصة في العيادة. " +
      "ولا تحاولوا كشطه بقوة في البيت، لأن ذلك قد يجرح اللثة. " +
      "ما يساعد فعلاً هو تنظيف ما خلف الأسنان الأمامية السفلية بعناية كل يوم.",
  },
  {
    id: "ar-root-canal-after",
    language: "ar",
    country: "AE",
    address: "formal",
    service: "علاج العصب",
    pillar: "aftercare",
    title: "الأيام الأولى بعد علاج العصب",
    question: "هل الألم بعد علاج العصب طبيعي؟",
    takeaway: "حتى الحشوة النهائية أو التاج، لا تمضغوا الأشياء الصلبة على ذلك الجانب.",
    hook: "انتهى علاج العصب، والعض ما زال يؤلم؟",
    scenes: [
      { kind: "hook", text: "انتهى علاج العصب، والعض ما زال يؤلم؟" },
      { kind: "statement", text: "ألم خفيف عند العض لبضعة أيام أمر شائع، ويخف عادةً." },
      { kind: "list", heading: "حتى الحشوة النهائية", items: ["لا أشياء صلبة على ذلك الجانب", "تجنبوا العلكة", "تورم أو ألم يزداد؟ افحصوه قريباً"] },
      { kind: "cta", text: "في هذه الأيام، امضغوا على الجانب الآخر." },
    ],
    narration:
      "انتهى علاج العصب، لكن السن ما زالت تؤلمكم قليلاً عند العض؟ " +
      "هذا شائع في الأيام الأولى، ويخف عادةً من يوم إلى آخر. " +
      "فوق السن غالباً حشوة مؤقتة لا تتحمل المضغ القوي، لذلك لا تمضغوا الأشياء الصلبة على ذلك الجانب. " +
      "وتجنبوا العلكة أيضاً، لأنها قد تسحب الحشوة. " +
      "أما إذا ظهر تورم أو صار الألم يزداد بدل أن يخف، فافحصوه قريباً. " +
      "وحتى الحشوة النهائية، امضغوا على الجانب الآخر.",
  },
  {
    id: "de-kids-brushing-after",
    language: "de",
    country: "DE",
    address: "formal",
    service: "Kinderzahnheilkunde",
    pillar: "prevention",
    title: "Nachputzen bei Kindern",
    question: "Ab wann kann mein Kind allein Zähne putzen?",
    takeaway: "Putzen Sie nach, bis Ihr Kind flüssig schreiben kann.",
    hook: "Ihr Kind putzt allein, nach zwanzig Sekunden fertig?",
    scenes: [
      { kind: "hook", text: "Ihr Kind putzt allein, nach zwanzig Sekunden fertig?" },
      { kind: "statement", text: "Für gründliches Putzen fehlt Kindern lange die Feinmotorik." },
      { kind: "compare", left: { label: "Allein putzen", text: "Die Backenzähne kommen oft zu kurz." }, right: { label: "Nachputzen", text: "Auch hinten wird es sauber." } },
      { kind: "statement", text: "Faustregel: nachputzen, bis Ihr Kind flüssig schreiben kann." },
      { kind: "cta", text: "Heute Abend erst Ihr Kind, dann Sie, ganz in Ruhe." },
    ],
    narration:
      "Ihr Kind putzt stolz allein und ist nach zwanzig Sekunden fertig. " +
      "Das ist gut für die Selbstständigkeit, aber für gründliches Putzen fehlt Kindern lange die Feinmotorik. " +
      "Vor allem die Backenzähne kommen dann oft zu kurz, und gerade dort sammeln sich gern Beläge. " +
      "Deshalb lohnt es sich, nachzuputzen. " +
      "Eine einfache Faustregel ist, so lange nachzuputzen, bis Ihr Kind flüssig schreiben kann. " +
      "Heute Abend also erst Ihr Kind, dann Sie, ganz in Ruhe.",
  },
  {
    id: "ja-tartar-brush",
    language: "ja",
    country: "JP",
    address: "formal",
    service: "歯のクリーニング",
    pillar: "education",
    title: "歯石は歯みがきで取れる？",
    question: "歯石は自分で取れますか？",
    takeaway: "固まった歯石は歯みがきでは取れないので、検診で取ってもらう。",
    hook: "下の前歯の裏、ざらざらしていませんか？",
    scenes: [
      { kind: "hook", text: "下の前歯の裏、ざらざらしていませんか？" },
      { kind: "statement", text: "それは歯石かもしれません。プラークが固まったものです。" },
      { kind: "compare", left: { label: "やわらかいプラーク", text: "歯みがきで落とせる" }, right: { label: "固まった歯石", text: "歯科医院で取る" } },
      { kind: "statement", text: "つまようじで削ると、歯ぐきを傷つけることがあります。" },
      { kind: "cta", text: "下の前歯の裏は、今夜から少していねいに。" },
    ],
    narration:
      "下の前歯の裏を舌でさわると、ざらっとすることはありませんか。" +
      "それは歯石かもしれません。歯みがきで落としきれなかったプラークが、固まったものです。" +
      "固まってしまうと、歯ブラシではもう取れないんですね。" +
      "つまようじなどで削ると歯ぐきを傷つけることもあるので、検診のときに取ってもらいましょう。" +
      "毎日の歯みがきでは、下の前歯の裏を少していねいにみがいてくださいね。",
  },
  {
    id: "pl-root-canal-after",
    language: "pl",
    country: "PL",
    address: "formal",
    service: "Leczenie kanałowe",
    pillar: "aftercare",
    title: "Pierwsze dni po leczeniu kanałowym",
    question: "Czy ząb może boleć po leczeniu kanałowym?",
    takeaway: "Do ostatecznej odbudowy nie gryźć tym zębem twardych rzeczy.",
    hook: "Po leczeniu kanałowym ząb wciąż czuć?",
    scenes: [
      { kind: "hook", text: "Po leczeniu kanałowym ząb wciąż czuć?" },
      { kind: "statement", text: "Lekka tkliwość przez kilka dni zdarza się często i zwykle mija." },
      { kind: "list", heading: "Do ostatecznej odbudowy", items: ["Twarde rzeczy po drugiej stronie", "Bez gumy do żucia", "Obrzęk lub narastający ból? Obejrzymy"] },
      { kind: "cta", text: "Na razie proszę gryźć po drugiej stronie." },
    ],
    narration:
      "Kanał wyleczony, a ząb wciąż czuć przy gryzieniu? " +
      "Przez kilka dni to się zdarza i zwykle z dnia na dzień jest lepiej. " +
      "Na zębie jest teraz najczęściej wypełnienie tymczasowe, a ono nie jest zrobione do mocnego gryzienia. " +
      "Twarde rzeczy lepiej więc jeść po drugiej stronie. Gumę do żucia też odłożyć, bo może ruszyć wypełnienie. " +
      "Gdyby pojawił się obrzęk albo ból zaczął narastać, proszę przyjść, obejrzę to bez czekania na kontrolę.",
  },
];

/**
 * Hooks that show the shapes in every language — a moment, a myth with
 * "not quite", a mistake, a surprising fact. For the strategist and the hook
 * editor, so a Polish or Japanese clinic gets native shapes too.
 */
export const HOOK_BANK: Record<string, string[]> = {
  tr: ["Fırçaladıktan sonra ağzınızı suyla çalkalıyor musunuz?", "Kanal bitti ama diş daha hazır değil.", "Soğuk bir şey içince gelen o sızı…", "Diş fırçanız sandığınızdan önce yoruluyor.", "Beyazlatmadan sonraki ilk kahve…", "Çocuğunuz dişini tek başına mı fırçalıyor?"],
  de: ["Zahnfleischbluten? Bloß nicht die Stelle auslassen.", "Morgens Mundgeruch, obwohl Sie gründlich putzen?", "Dieses Ziehen beim ersten Schluck Eiswasser…", "Härter putzen heißt nicht sauberer.", "Nach dem Bleaching der erste Kaffee…", "Aligner drin, Kaffee in der Hand?"],
  es: ["¿Zumo de naranja y directo al cepillo?", "¿Amanece con la mandíbula cansada?", "Ese pinchazo al morder un helado…", "Cepillar más fuerte no limpia más.", "¿Café con los alineadores puestos?", "Después del blanqueamiento, el primer café…"],
  en: ["Rinsing after you brush? Not so fast.", "That zing when you sip something cold…", "Brushing harder doesn't clean better.", "Your floss isn't the problem. The angle is.", "Aligners in, coffee in hand?", "That first coffee after whitening…"],
  fr: ["Vous rincez après le brossage ? Pas si vite.", "Ce petit pincement quand vous buvez froid…", "Brosser plus fort ne nettoie pas mieux.", "Le premier café après un blanchiment…", "Votre brosse à dents ressemble à un balai ?"],
  it: ["Si sciacqua la bocca dopo lo spazzolino? Aspetti un attimo.", "Quella fitta quando beve qualcosa di freddo…", "Spazzolare più forte non pulisce di più."],
  pt: ["Bochechas depois de escovar? Espera aí.", "Aquela pontada quando bebes algo gelado…", "Escovar com mais força não limpa mais."],
  pl: ["Płuczą Państwo usta po myciu zębów? Chwileczkę.", "To ukłucie przy pierwszym łyku zimnej wody…", "Mocniejsze szczotkowanie nie znaczy czystsze.", "Pierwsza kawa po wybielaniu…", "Nakładki na zębach, kawa w ręce?"],
  ar: ["هل تشطفون أفواهكم مباشرة بعد التفريش؟ لحظة.", "تلك الوخزة عند شرب شيء بارد…", "التفريش بقوة لا يعني تنظيفاً أفضل.", "أول فنجان قهوة بعد التبييض…", "فرشاة أسنانكم صارت مثل المكنسة؟"],
  ja: ["歯みがきの後、すぐうがいしていませんか？", "冷たい物で、歯がキーンとしませんか？", "強くみがくほど、きれいとは限りません。", "ホワイトニングの後、最初のコーヒー…", "下の前歯の裏、ざらざらしませんか？"],
};

const lang2 = (l: string | undefined) => (l ?? "").toLowerCase().slice(0, 2);

/**
 * The reference script for a video: same language, preferably the same
 * market and form of address, on a different service from the video's
 * (so its content cannot leak in). Undefined for languages without one.
 */
export function exampleFor(
  profile: { language: string; country?: string; address?: "formal" | "informal" },
  topic?: { service?: string },
): ScriptExample | undefined {
  const pool = EXAMPLES.filter((e) => e.language === lang2(profile.language));
  if (!pool.length) return undefined;
  const service = (topic?.service ?? "").toLowerCase();
  const score = (e: ScriptExample) =>
    (e.country === (profile.country ?? "").toUpperCase() ? 2 : 0) +
    (e.address === profile.address ? 1 : 0) +
    (service && (e.service.toLowerCase().includes(service) || service.includes(e.service.toLowerCase())) ? -5 : 0);
  return [...pool].sort((a, b) => score(b) - score(a))[0];
}

/**
 * The two reference scripts a video's writers see (2026-12-10): same
 * language, the clinic's market and address first, never on the video's own
 * service. Two rather than one, so the writer sees two shapes (and cannot
 * mistake one script's structure for the only one). The pair depends only on
 * the clinic and on whether the topic's service clashes, so the five videos
 * of a week mostly send the same pair and the prompt cache holds: a cached
 * block costs 0.1x to read (CACHED_PROMPT in cost-model.ts).
 */
export function examplesFor(
  profile: { language: string; country?: string; address?: "formal" | "informal" },
  n = 2,
): ScriptExample[] {
  // The same pair for every video of a clinic, so it sits in the cached part of
  // the prompt (prompt-cache.test: the clinic part never depends on the topic).
  // A reference on the video's own service is handled by referenceClash, in the uncached part.
  const pool = EXAMPLES.filter((e) => e.language === lang2(profile.language));
  const score = (e: ScriptExample) => (e.country === (profile.country ?? "").toUpperCase() ? 2 : 0) + (e.address === profile.address ? 1 : 0);
  // Stable order: by score, then by position in EXAMPLES (sort is stable).
  return [...pool].sort((a, b) => score(b) - score(a)).slice(0, n);
}

/**
 * When a reference is on the video's own service, the line that keeps its facts
 * and wording out of the new script (the old exampleFor dropped such an example;
 * the pair now stays fixed for the cache, so the note goes in the uncached part).
 */
export function referenceClash(examples: readonly ScriptExample[], topic: { service?: string }): string {
  const service = (topic.service ?? "").toLowerCase().trim();
  if (!service) return "";
  const hit = examples
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => e.service.toLowerCase().includes(service) || service.includes(e.service.toLowerCase()));
  if (!hit.length) return "";
  const which = hit.map(({ i }) => `Reference ${i + 1}`).join(" and ");
  return `${which} ${hit.length > 1 ? "are" : "is"} on this video's own service: take only ${hit.length > 1 ? "their" : "its"} rhythm. Not one of ${hit.length > 1 ? "their" : "its"} sentences, facts or hooks goes into this script.`;
}

/** One example's screen, scene by scene, as the writers see it. */
function screenOf(e: ScriptExample): string {
  return e.scenes
    .map((s) => {
      switch (s.kind) {
        case "hook":
        case "statement":
        case "cta":
          return `  ${s.kind}: ${s.text}`;
        case "list":
          return `  list: ${s.heading} | ${s.items.join(" / ")}`;
        case "compare":
          return `  compare: ${s.left.label}: ${s.left.text} | ${s.right.label}: ${s.right.text}`;
      }
    })
    .join("\n");
}

/** The example as the writers see it: shape and sound, with the instruction not to copy it. */
export function exampleBlock(e: ScriptExample): string {
  return [
    `REFERENCE — the standard to match (a different subject: never reuse its subject, hook, sentences or closing line; copy only how it sounds and how it is built):`,
    `One takeaway: ${e.takeaway}`,
    `Screen:\n${screenOf(e)}`,
    `Narration: ${e.narration}`,
  ].join("\n");
}

/** Two or more references for the writer's cached brief, one block. */
export function examplesBlock(examples: ScriptExample[]): string {
  if (!examples.length) return "";
  if (examples.length === 1) return exampleBlock(examples[0]);
  return [
    `REFERENCE — the standard to match: ${examples.length} scripts in this language. Never reuse their hooks, sentences, facts or closing lines; copy only how they sound and how they are built (notice that they are built differently).`,
    ...examples.map((e, i) => [`Reference ${i + 1}. One takeaway: ${e.takeaway}`, `Screen:\n${screenOf(e)}`, `Narration: ${e.narration}`].join("\n")),
  ].join("\n\n");
}

/**
 * The references as the narrator sees them: the hook on screen and what the
 * voice says, so it can hear how the first sentence answers the hook
 * without reading it back, and how the middle flows instead of listing.
 */
export function narratorExamplesBlock(examples: ScriptExample[]): string {
  if (!examples.length) return "";
  return [
    `How it should sound: ${examples.length === 1 ? "a reference" : `${examples.length} references`} in this language (never reuse their sentences, facts or hooks; listen to the rhythm: how the first sentence answers the on-screen hook without repeating it, how each sentence leads into the next, how the length varies).`,
    ...examples.map((e, i) => `Reference ${i + 1}. On-screen hook: ${e.hook}\nNarration: ${e.narration}`),
  ].join("\n");
}

export function hookExamples(language: string | undefined): string[] {
  return HOOK_BANK[lang2(language)] ?? HOOK_BANK.en;
}
