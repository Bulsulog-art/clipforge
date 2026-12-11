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
      "歯みがきが終わって、すっきりするまで何回もゆすぐ。よくありますよね。" +
      "でも実は、そこが少しもったいないところなんです。" +
      "歯みがき粉に入っているフッ素は、歯の表面に残っているほど働きやすくなります。" +
      "何回もゆすぐと、そのぶん流れてしまいます。" +
      "うがいは少なめの水で1回、それで十分です。少し味が残っても、気にしなくて大丈夫ですよ。" +
      "どの歯みがき粉が合うかは、次の検診のときに聞いてくださいね。",
  },
  // 2026-12-10 (script guidance, Polish): a second Polish reference, so the
  // guided writer sees two shapes. Mainstream aftercare: tenderness for a few
  // days after a root canal, a temporary filling that is not for hard chewing.
  // References for en, fr, ar, de, ja and es were written too and lost or tied
  // the blind A/B; they are in commit 89a77445 for a later round.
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
  de: ["Zahnfleischbluten? Bloß nicht die Stelle auslassen.", "Morgens Mundgeruch, obwohl Sie gründlich putzen?", "Dieses Ziehen beim ersten Schluck Eiswasser…", "Härter putzen heißt nicht sauberer."],
  es: ["¿Zumo de naranja y directo al cepillo?", "¿Amanece con la mandíbula cansada?", "Ese pinchazo al morder un helado…", "Cepillar más fuerte no limpia más."],
  en: ["Rinsing after you brush? Not so fast.", "That zing when you sip something cold…", "Brushing harder doesn't clean better.", "Your floss isn't the problem. The angle is."],
  fr: ["Vous rincez après le brossage ? Pas si vite.", "Ce petit pincement quand vous buvez froid…", "Brosser plus fort ne nettoie pas mieux."],
  it: ["Si sciacqua la bocca dopo lo spazzolino? Aspetti un attimo.", "Quella fitta quando beve qualcosa di freddo…", "Spazzolare più forte non pulisce di più."],
  pt: ["Bochechas depois de escovar? Espera aí.", "Aquela pontada quando bebes algo gelado…", "Escovar com mais força não limpa mais."],
  pl: ["Płuczą Państwo usta po myciu zębów? Chwileczkę.", "To ukłucie przy pierwszym łyku zimnej wody…", "Mocniejsze szczotkowanie nie znaczy czystsze.", "Pierwsza kawa po wybielaniu…", "Nakładki na zębach, kawa w ręce?"],
  ar: ["هل تشطفون أفواهكم مباشرة بعد التفريش؟ لحظة.", "تلك الوخزة عند شرب شيء بارد…", "التفريش بقوة لا يعني تنظيفاً أفضل."],
  ja: ["歯みがきの後、すぐうがいしていませんか？", "冷たい物で、歯がキーンとしませんか？", "強くみがくほど、きれいとは限りません。"],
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
function screenOf(e: ScriptExample, listSep = " | "): string {
  return e.scenes
    .map((s) => {
      switch (s.kind) {
        case "hook":
        case "statement":
        case "cta":
          return `  ${s.kind}: ${s.text}`;
        case "list":
          return `  list: ${s.heading}${listSep}${s.items.join(" / ")}`;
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
    `Screen:\n${screenOf(e, " — ")}`,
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
