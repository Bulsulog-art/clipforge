import type OpenAI from "openai";
import { z } from "zod";
import { agentJson, REVIEW_EFFORT, REVIEW_MODEL } from "./llm.js";
import { addressRule, type ClinicProfile } from "./profile.js";
import { AVOID_WORDS } from "./compliance.js";
import { exampleFor, examplesFor, narratorExamplesBlock, referenceClash } from "./examples.js";
import { guided, RHYTHM, voiceGuide } from "./voice-guide.js";
import { japanesePlainForm, rhythmFixes } from "./rhythm.js";
import { weekVoiceBrief, type WeekVoice } from "./memory.js";
import { marketRules, variantRule } from "./locale.js";
import type { Topic } from "./strategist.js";
import { totalSeconds, type ScenePlan } from "../remotion/scene-plan.js";
import { choppyNarration, listReadAloud, sequenceToldTwice } from "./script-logic.js";
import { JOIN_WORDS, narrationRange, narrationTarget, pacingFor } from "./pacing.js";
import { spokenFormProblems } from "./speech-text.js";
import { spokenSlipFix, trSpokenSlips } from "./tr-spoken.js";
import { knownMistakeFix } from "./known-mistakes.js";
import { scanWorkerSoftMistakes } from "./known-mistakes-worker.js";
import { latinLetterInArabic, overlap } from "./style.js";

/**
 * The narrator.
 *
 * The scene planner writes the on-screen text well and the voice-over badly:
 * the eval's judge scored narration 2.8/5 — "a list read aloud", "stiff",
 * "repetitive" — in every language. So the narration gets its own agent,
 * on the stronger model, whose only job is to say what is on screen the way
 * a dentist would say it to one patient across the chair.
 *
 * It may not add facts: everything it says must already be on screen, so
 * the two reviewers that follow judge one story, not two.
 */
/**
 * How each language sounds spoken rather than written. The eval's judge kept
 * calling the Turkish narration "formal, a leaflet": written-register verbs
 * ("gerçekleştirilir", "sağlanmaktadır") read aloud. Formal address is the
 * clinic's choice and stays; the register is what changes.
 */
/** The Turkish cue's sentence band, from the one pacing table (KM-138: two numbers for one rule contradicted each other). */
const TR_BAND = `${pacingFor("tr").mean[0]}-${pacingFor("tr").mean[1]}`;

export const SPOKEN_CUES: Record<string, string> = {
  // Described, not listed: a cue that names a phrase gets that phrase in
  // every script. The old Turkish cue offered "değil mi?" and the Nov 2026
  // live run ended two of three narrations with a bolted-on "…, değil mi?".
  tr: `Konuşma Türkçesi, yıllardır hasta gören bir Türk diş hekiminin hastasına anlattığı gibi, Türkçe düşünülmüş, İngilizceden çevrilmiş gibi değil: kısa ve orta cümleler, gündelik kelimeler, "-ebilir/-abilir" yalnızca sonucun kişiden kişiye gerçekten değiştiği yerde (en fazla bir iki cümlede); tedavinin ne olduğu, yerleşik bilgiler ve yapılacaklar düz söylenir ("çıkmayabilir" değil "çıkmaz", "sınırlamak faydalı olabilir" değil "sınırlayın"). Düz söylemek kesin söz vermek değildir: "kesin", "garanti", "hiç ağrımaz" yok. Yazı dili ve çeviri kokan kalıplar yok: "gerçekleştirilir", "sağlanmaktadır", "mevcuttur", "önem arz eder", "oldukça önemlidir", "-mektedir", "söz konusu". Soru sadece açılışta, gerçek bir soru olarak, ardından "Çünkü" gelmez. "O yüzden" yalnızca gerçek sonuç için ("normal, o yüzden kompres yapın" olmaz). Hastanın kelimesi: "film" değil "röntgen", "bölge" değil "o taraf", "olağan" değil "normal"; "hassasiyet macunu", "dişiniz sallanıyorsa", "Soğuk su içtiniz", "kompres yapın". Cümleleri konuşur gibi bağlayın ("çünkü", "o yüzden", "ama", "-ince", "-diği için"): dört beş kelimelik cümleleri art arda dizmeyin, cümlelerin çoğu ${TR_BAND} kelime olsun. Hastanın gerçekten sorduğu bir şeyi söyleyin (ne kadar sürer, ne hisseder, o arada ne yapar); "Bu bekleme boşuna değildir", "Bir de size verilen önerilere uyun", "Amaç, … -dır", "Unutmayın", "Daha fazla bilgi için" gibi her videoya uyan boş cümleler yok. "diş etleri sakinleşir" değil "diş eti toparlanır"; diş "üşümez", sızlar; soğuk "kalkmaz", geçer ("soğuk kalktıktan sonra" değil "soğuk bir şey içtikten sonra da sürüyorsa"); "geniş hissettirir" değil "geniş gelir", "ağzınızı sakin tutun" ya da "şiddetle çalkalamayın" değil "çalkalamayın, tükürmeyin", "günler sonra" değil "birkaç gün geçtiği hâlde". Cümlenin öznesi insan olsun, eşya değil: "diş beklemelidir" değil "dişi kaynaşma bitince takarız". Hekim jargonu yok: "hızlı yükleme" değil "dişi aynı gün takmak", "çiğneme yüküne sokmayın" değil "o tarafla sert bir şey çiğnemeyin". Hekimin kararını hasta vermez: "beklerseniz", "yük bindirirseniz" değil "dişi erken takarsak". "Yardımcı olabilir" iki kez yumuşatır: "yardımcı olur" deyin ya da fiilin kendisini söyleyin. Açılıştaki anı ikinci cümlede yorumlamayın ("… çok tanıdık.", "Bunu çok duyuyoruz."): doğrudan nedene geçin. Aynı şeyi ya da aynı sırayı ("önce … sonra") iki kez söylemeyin ("önce verin" dedikten sonra "sonra vermeyin" tekrardır), "çoğu zaman"ı da art arda iki cümlede. "… diye" bahaneyi söyler ("kanıyor diye"), bitmemiş işi değil: "takılmadı diye" değil "takılana kadar". Kendi planınız koşul olmaz ("planlamadıysak"): çoğu zaman olanı söyleyin. Hastaya az önce gördüğünü sormayın ("aynaya baktınız, şişmiş mi?"). Tanım cümlesi ("diş yüzeyi ondan ayrı bir yapıdır") ve noktalı virgül yok. Video somut önerinin kendisiyle biter ("Kanıyor diye fırçalamayı bırakmayın."), "hekiminize sorun" ya da "size neyin uygun olduğunu hekiminiz söyler" ile değil. Uyarı işareti, tetikleyicisiyle ve son öneriden önce: "… ise hekiminize gösterin" ("kendi hekiminize" değil).`,
  de: `Gesprochenes Deutsch, wie eine Zahnärztin am Behandlungsstuhl erklärt: kurze und mittlere Sätze, Alltagswörter, Verben statt Substantivketten, ein Fachwort nur mit kurzer Erklärung. Keine angehängten Rückfragen ("…, oder?", "…, nicht wahr?") und kein Einstieg mit "Wissen Sie was?". Kein Behörden-, Prospekt- oder Übersetzungsdeutsch ("erfolgt", "gewährleistet", "im Rahmen von", "Es ist wichtig, dass", "Ihr Lächeln ist uns wichtig", schiefe Bilder wie "Kaffee pausiert").`,
  es: `Español hablado y cercano: frases cortas, alguna muletilla natural ("la verdad", "o sea") como mucho una vez y nunca para abrir. NUNCA empieces con "Pues mira, la verdad es que" ni con "¿Te has preguntado…?". Nada de folleto ("se lleva a cabo", "cabe destacar", "tu salud bucal es clave", "estamos aquí para ayudarte", "un viaje hacia tu nueva sonrisa").`,
  fr: `Français parlé : phrases courtes, un "en fait" ou "du coup" au plus une fois, jamais en ouverture. Pas de style brochure ("il convient de", "s'effectue", "n'hésitez pas").`,
  it: `Italiano parlato e vicino: frasi brevi, un "in pratica" o "quindi" al massimo una volta, mai in apertura. Niente stile da opuscolo ("viene effettuato", "si raccomanda di", "non esiti a").`,
  pt: `Português falado e próximo: frases curtas, um "na verdade" ou "então" no máximo uma vez, nunca a abrir. Nada de estilo de folheto ("é realizado", "recomenda-se", "não hesite em").`,
  en: `Spoken English with contractions and short sentences; a "so" or "honestly" at most once, never as the opener. Never open with "Here's the thing". No brochure phrases ("is carried out", "it is important to note", "your smile deserves", "don't hesitate to").`,
  // Polish and Japanese scored lowest on voice in the 2026-12-01 eval (2.64 and
  // 3.50 of 5). The judge's reasons, pl: the "Państwo" form in every sentence
  // ("addresses an audience, not one patient"), the dentist saying "swojemu
  // dentyście" about himself, one noun repeated sentence after sentence,
  // calques ("pokazać ból dentyście"), risks stacked into one clause.
  pl: `Mówiony polski, jak dentysta mówi do jednego pacjenta na fotelu: krótkie i średnie zdania, zwykłe słowa, szyk jak w rozmowie, a nie jak w tłumaczeniu z angielskiego. "Tak naprawdę" albo "czyli" najwyżej raz i nigdy na otwarcie. Bez języka ulotki i urzędu ("dokonuje się", "przeprowadzany jest", "należy podkreślić", "w celu", "nie wahaj się") i bez kalek ("upewnij się, że", "to ważne, aby", "pokazać ból"). Nie powtarzaj tego samego rzeczownika w kolejnych zdaniach: zastąp go zaimkiem albo pomiń, jak w rozmowie. Ryzyka i wyjątki nie w jednym ciągu po przecinku: jedno najważniejsze, prosto. Ty jesteś dentystą: mów o sobie w pierwszej osobie ("obejrzę", "sprawdzimy"), a nie "proszę iść do dentysty" czy "swojemu dentyście" z dystansu; przy niepokojącym objawie po prostu powiedz, żeby przyjść z tym szybko, bez czekania na kontrolę. Żadne słowo-wytrych ("warto", "proszę", "zwykle") nie więcej niż dwa razy. Na koniec przeczytaj każde zdanie jak polski redaktor: przypadki po przyimkach, "się", aspekt czasownika, do czego odnosi się "je" i "go".`,
  ar: `عربية فصحى مبسّطة كما يتكلّمها طبيب مع مريضه، لا لغة نشرات: جمل قصيرة، وروابط محكية مثل "يعني" أو "والمهم هنا" مرة واحدة على الأكثر ولا تبدأ بها. تجنّبوا "يتم إجراء"، "تجدر الإشارة إلى"، "حيث إن"، "لا تترددوا". لا عامية ثقيلة ولا تشكيل.`,
  // ja: the self-pay notice spliced in as a bracketed label or a row of short
  // disclaimers, "〜んです" on every other sentence, "歯科医師に相談してください"
  // twice from a speaker who is the dentist, bookish "〜とされています".
  ja: `話し言葉の日本語で、歯科医が診療台の患者さんに話すように。語尾を単調にしない：「〜んです」は全体で二回まで、「〜ます」「〜ですね」「〜ですよ」「〜ましょう」や体言止めを混ぜる。「実は」などのつなぎ言葉は一度まで、冒頭には使わない。書き言葉・パンフレット調（「〜を行います」「〜となっております」「〜とされています」「〜することが重要です」「〜に関しましては」「お気軽にお問い合わせください」）や英語の直訳調は避ける。話しているのは歯科医本人なので、「歯科医師に相談してください」「歯科医に聞いて」を繰り返さない（一度まで）。代わりに「診察のときに聞いてくださいね」「早めに診てもらってください」のように言う。注意点を短い文で次々に並べず、いちばん大事な一つを自然な一文で言う。`,
};

/** The language and form of address, all the voice-slip checks need. */
export type VoiceProfile = { language?: string; address: "formal" | "informal" };

/**
 * Voice slips a pattern can see, for one more narrator pass (week.ts
 * smootherVoice). From the eval judge's reasons, 2026-12-01: Polish "Państwo"
 * in every sentence (KM-63), Japanese "〜んです" on every other sentence and
 * "歯科医師に相談してください" said again and again by the dentist (KM-64),
 * a bracketed label read aloud, 「自由診療（保険適用外）」 (KM-65).
 */
export function voiceSlips(text: string, profile: VoiceProfile, screen: readonly string[] = []): string[] {
  return slipCounts(text, profile, screen).map((c) => c.fix);
}

/** How far over the line a narration is, summed over the slips: the smaller narration wins. */
export function voiceSlipExcess(text: string, profile: VoiceProfile, screen: readonly string[] = []): number {
  return slipCounts(text, profile, screen).reduce((a, c) => a + c.excess, 0);
}

/** A spoken sentence is a card read aloud when it shares this much of its words with one on-screen line (Jaccard, style.ts overlap). */
export const READ_ALOUD_OVERLAP = 0.85;
/** More than this share of the narration read off the cards is a slip (KM-182). */
export const READ_ALOUD_SHARE = 1 / 3;

/**
 * The narration's sentences that are an on-screen line said again, nearly
 * word for word (KM-182). Seen in the sample run of 2026-12-07: after a
 * revision, five of tr-implant-wait's eight sentences were its cards, because
 * the narrator kept the reviewer's replacement sentence, which the writer had
 * also put on the card. Sentences of four words or more, like copiedShare
 * (style.ts): a three-word line shares its words with anything.
 */
export function cardsReadAloud(narration: string, screen: readonly string[]): { copied: string[]; sentences: number } {
  const words = (s: string) => (s.toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).length;
  const said = narration
    .split(/(?<=[.!?。？！…])\s+|\n+/u)
    .map((s) => s.trim())
    .filter((s) => words(s) >= 4);
  // A card can hold two sentences ("Şişlik ilk 2-3 gün artabilir, bu olağandır. 3. günden sonra…"): each is a line.
  const lines = screen.flatMap((l) => [l, ...l.split(/(?<=[.!?。？！…])\s+|\s[|/—–]\s|:\s+/u)]).map((l) => l.trim()).filter(Boolean);
  return { copied: said.filter((s) => lines.some((l) => overlap(s, l) >= READ_ALOUD_OVERLAP)), sentences: said.length };
}

function slipCounts(text: string, profile: VoiceProfile, screen: readonly string[] = []): { fix: string; excess: number }[] {
  const lang = (profile.language ?? "").toLowerCase().slice(0, 2);
  const out: { fix: string; excess: number }[] = [];
  // 2026-12-10 (rhythm.ts): sentences all of one length, the same opener again and again.
  for (const fix of rhythmFixes(text, lang)) out.push({ excess: 1, fix });
  // KM-199 (A/B 2026-12-10): a plain-form sentence in a Japanese voice-over sounds like talking to oneself.
  const plain = japanesePlainForm(text, lang);
  if (plain.length)
    out.push({ excess: plain.length, fix: `${plain.map((p) => `「${p}」`).join("")} ends in plain form — a dentist speaking to a patient says it with です・ます (「〜ますよね」「〜ですよ」) (known mistake KM-199)` });
  // KM-198 (A/B 2026-12-10): "على شكل حرف سي" — the voice reads a Latin letter's name.
  const letter = latinLetterInArabic(text, lang);
  if (letter) out.push({ excess: 1, fix: `"${letter}" names a shape by a Latin letter — describe the shape in Arabic words ("لفّوه حول السن كنصف دائرة") (known mistake KM-198)` });
  const brackets = (text.match(/[(（]/gu) ?? []).length;
  if (brackets) out.push({ excess: brackets, fix: `a voice reads this: no brackets — say what is in them as part of a normal sentence, or leave it out` });
  // KM-129: "Süreç genelde böyle ilerler: muayene ve planlama, yerleştirme, iyileşme ve üst yapı."
  const list = lang === "ja" ? undefined : listReadAloud(text);
  if (list) out.push({ excess: 1, fix: `"${list}" reads a list aloud — say the one step that matters most in a normal sentence (the screen already shows the list) (known mistake KM-129)` });
  // KM-130: the TR samples, 5.6-6.6 words a sentence; every full stop is a falling cadence and a pause.
  // KM-137: every language, against its own band.
  const choppy = choppyNarration(text, lang);
  if (choppy) {
    const p = pacingFor(lang);
    out.push({
      excess: 1,
      fix: `the narration is chopped into short statements (${choppy.sentences} sentences, ${choppy.mean} ${p.unit} on average${choppy.run >= 3 ? `, ${choppy.run} very short ones in a row` : ""}), so the voice stops and drops after every few words — join related points the way people speak (${JOIN_WORDS[lang] ?? JOIN_WORDS.en}), most sentences ${p.mean[0]} to ${p.mean[1]} ${p.unit}, none over ${p.longest} (known mistake KM-130)`,
    });
  }
  // KM-139: what the voice would misread, or what speech-text drops although it was meant to be heard.
  const spoken = spokenFormProblems(text, lang);
  if (spoken.length) {
    const seen = [...new Set(spoken.map((p) => `"${p.text}"`))].slice(0, 4).join(", ");
    out.push({
      excess: spoken.length,
      fix: `a voice reads this: ${seen} would be misread or dropped — say it the way you would aloud (numbers with your language's decimal mark or as people say them; abbreviations in full; no links, handles, hashtags, emoji or symbols) (known mistake KM-139)`,
    });
  }
  // KM-131: "İmplant önce kemiğe tutunur, sonra…" and again "Önce implant… Ardından…".
  if (sequenceToldTwice(text, lang))
    out.push({ excess: 1, fix: `the order of events ("önce … sonra") is told twice — say it once and use the time for something new (how long it takes, what the patient feels or does) (known mistake KM-131)` });
  // KM-159: "Kuron ise dişin kalan yapısını çatlamaya karşı korumaya yardımcı olabilir." "Helps" is already a hedge; "may help" is two.
  if (lang === "tr") {
    const n = (text.match(/yardımcı\s+ol(?:abilir|abiliyor)/giu) ?? []).length;
    if (n)
      out.push({
        excess: n,
        fix: `"yardımcı olabilir" hedges twice ("helps" and "may") — say "yardımcı olur", or the verb itself where it is what the treatment does (known mistake KM-159)`,
      });
  }
  // KM-167: "Hassasiyet olabilir, hafif bir sızı da olabilir." One "may" a sentence: two make the whole sentence sound unsure.
  if (lang === "tr") {
    const n = text.split(/(?<=[.!?…])\s+/u).filter((s) => (s.match(/(?<!\p{L})olabilir(?!\p{L})/giu) ?? []).length >= 2).length;
    if (n)
      out.push({
        excess: n,
        fix: `"olabilir" twice in one sentence — say it once for both ("hassasiyet ve sızı olabilir"), or say plainly the part that is well established (known mistake KM-167)`,
      });
  }
  // KM-173, KM-174, KM-177, KM-179: a reason that is not the reason, a condition on the dentist's own plan,
  // a question about what the viewer has just seen, two qualifiers on one claim (tr-spoken.ts).
  // KM-182, KM-183, KM-187 (tr-spoken.ts): one frequency word twice running, "Çünkü" after a yes-or-no question,
  // "o yüzden" after "it is normal", an opening that is a definition.
  for (const s of trSpokenSlips(text, lang, { narration: true, address: profile.address })) out.push({ excess: 1, fix: spokenSlipFix(s) });
  // KM-180, KM-181: calques a Turkish dentist would not say; soft, so never in the hard gate (known-mistakes-worker.ts).
  for (const k of scanWorkerSoftMistakes({ narration: text }, lang)) out.push({ excess: 1, fix: knownMistakeFix(k) });
  // KM-182: the viewer reads the card while the voice says the same words. Turkish only: the run that showed it
  // was Turkish, and no other language's reviewed scripts were measured against the threshold.
  if (lang === "tr" && screen.length) {
    const read = cardsReadAloud(text, screen);
    if (read.sentences && read.copied.length / read.sentences > READ_ALOUD_SHARE)
      out.push({
        excess: read.copied.length,
        fix: `${read.copied.length} of ${read.sentences} sentences read a card aloud, nearly word for word (${read.copied.slice(0, 3).map((c) => `"${c}"`).join(", ")}) — the viewer is reading that card: say the same fact in your own spoken words, joined to the sentence before or after it, and change nothing else (known mistake KM-182)`,
      });
  }
  if (lang === "pl" && profile.address === "formal") {
    const n = (text.match(/(?<!\p{L})Państw(?:o|a|u|em)(?!\p{L})/giu) ?? []).length;
    if (n > 2)
      out.push({
        excess: n - 2,
        fix: `"Państwo" is said ${n} times — say it at most twice; carry the polite form with impersonal phrasing (warto, wystarczy, lepiej), "proszę" with an infinitive, or your own first person as the dentist, so it sounds like talking to one patient, not an audience`,
      });
  }
  if (lang === "ja") {
    const n = (text.match(/んです(?:よ|ね|よね)?[。！？]/gu) ?? []).length;
    if (n > 2)
      out.push({ excess: n - 2, fix: `「〜んです」 ends ${n} sentences — keep it to two at most and vary the endings (〜ます, 〜ですね, 〜ですよ, 〜ましょう, a noun ending) so it does not sound monotonous` });
    const m = (text.match(/歯科医師に(?:よく)?相談/gu) ?? []).length;
    if (m > 1)
      out.push({ excess: m - 1, fix: `「歯科医師に相談」 is said ${m} times — you are the dentist: say it once at most, and otherwise just say what to do (「診察のときに聞いてくださいね」)` });
  }
  return out;
}

/**
 * The sentence-length rule, from the one pacing table (pacing.ts). It used to
 * be a cap alone ("none longer than about 12/14/15 words"), below the pacing
 * ceiling and with no floor, while the Turkish cue asked for 8-14: two rules
 * for one thing, and the cap pushed toward the choppy narrations KM-130 is
 * about (KM-138).
 */
export function sentenceRule(language: string | undefined): string {
  const p = pacingFor(language);
  return `Sentences of about ${p.mean[0]} to ${p.mean[1]} ${p.unit} on average, mixed short and medium, none longer than ${p.longest} ${p.unit}`;
}

const narrationSchema = z.object({ text: z.string().min(20).max(1200) });

/** Every point on screen, in order — the only material the narrator may use. */
function screenPoints(plan: ScenePlan): string[] {
  const out: string[] = [];
  for (const s of plan.scenes) {
    const scene = s as Record<string, unknown>;
    for (const key of ["text", "sub", "heading", "label", "value", "context", "caption", "attribution"]) {
      if (typeof scene[key] === "string" && scene[key]) out.push(`${s.kind}: ${scene[key]}`);
    }
    for (const key of ["items", "left", "right", "rows"]) {
      const v = scene[key];
      if (Array.isArray(v)) out.push(`${s.kind}: ${v.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" / ")}`);
      else if (v && typeof v === "object") out.push(`${s.kind}: ${JSON.stringify(v)}`);
    }
  }
  return out;
}

export function narrationBrief(profile: ClinicProfile, topic: Topic, plan: ScenePlan, fixes: string[] = [], previous?: string, week?: WeekVoice): string {
  // The length is the gate's (pacing.ts lengthProblem, KM-152), not the plan's
  // alone: a 35-second Turkish plan used to ask for "about 82 words, never
  // more than 90", which is 570 to 630 characters against a ceiling of 480.
  const range = narrationRange(profile.language);
  const unit = range.unit === "characters" ? "Japanese characters (kana and kanji, spaces and punctuation not counted)" : "words";
  return [
    `Clinic: ${profile.name}${profile.city ? `, ${profile.city}` : ""} (never say its name in the narration).`,
    `Video: "${topic.title}" — answers the patient question "${topic.question}".` + (topic.takeaway ? ` The one thing the viewer should remember: "${topic.takeaway}"` : ""),
    `On screen, in order:\n${screenPoints(plan).map((p) => `- ${p}`).join("\n")}`,
    guided(profile.language) ? referenceClash(examplesFor(profile), topic) : "",
    `Write about ${narrationTarget(totalSeconds(plan), profile.language)} ${unit} — never fewer than ${range.min} and never more than ${range.max}` +
      (range.unit === "words" ? `, and never more than ${range.chars} characters in all, spaces included` : "") +
      `. Count before you answer: a narration outside these limits is sent back. If the screen holds more than fits, say the points that matter most and leave the rest to the screen.`,
    weekVoiceBrief(week),
    fixes.length ? `A reviewer required: ${fixes.join(" | ")}` : "",
    // KM-182: the replacement sentence after "→" came back in the narration word for word, and it is the card's sentence too.
    previous && fixes.length
      ? `A reviewer's replacement sentence (after "→") is written for the card. Take the correction, and say the same fact in your own spoken words, never the card's sentence word for word.`
      : "",
    previous && fixes.length ? `Your previous narration — keep it and change only what the reviewer required:\n${previous}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export async function narrate(
  client: OpenAI,
  profile: ClinicProfile,
  topic: Topic,
  plan: ScenePlan,
  fixes: string[] = [],
  previous?: string,
  week?: WeekVoice,
): Promise<string> {
  // Guided languages (voice-guide.ts GUIDED_LANGUAGES) get the guidance and two
  // cached references; every other language gets the 2026-12-09 prompt, byte for byte.
  const g = guided(profile.language);
  const examples = g ? examplesFor(profile) : [];
  const example = g ? undefined : exampleFor(profile, topic);
  const { text } = await agentJson(client, {
    model: REVIEW_MODEL,
    effort: REVIEW_EFFORT,
    temperature: 0.7,
    system: `You are the dentist at a dental clinic (named in the brief), recording the voice-over for a short educational video. You speak native, everyday ${profile.language}.
${g ? `What good sounds like (read this first; the rules after it are guard rails, not the goal):\n${voiceGuide(profile.language)}\n${RHYTHM}\n${narratorExamplesBlock(examples)}\n` : ""}How it must sound:
- One person talking to one patient across the chair. Tone: ${profile.tone}. ${addressRule(profile)} Formal address can still be warm: everyday words, not brochure language.
- ${SPOKEN_CUES[profile.language] ?? SPOKEN_CUES.en}
- Open by saying the hook in your own spoken words, in the first sentence (it must land in the first two seconds) — as a question or a moment the viewer recognises, not as a headline. Do not repeat the on-screen hook word for word, and do not say it twice: the viewer already reads the hook, so your first sentence puts them in the moment or reacts to it ("You bite down, and there it is."). Never open with a stock filler phrase.
- ${sentenceRule(profile.language)} — a voice reads this: long sentences lose the listener, and a row of very short ones sounds like a list read out. Vary the rhythm so it flows like speech, not a row of equally short statements: join related points with the spoken links people use ("and", "so", "because", "but" in your language). Never "firstly/secondly", and never read a list as a list, even when the screen shows one.
- Each sentence adds something new. ${g ? "Do not repeat an idea you already said, and do not restate the takeaway at the end. Saying the key noun again once is natural; use a pronoun on the third mention." : "Do not repeat a word or idea you already said, and do not restate the takeaway at the end."}
- No tag questions bolted onto statements ("…, right?", "…, değil mi?", "…, oder?") and never a bare "No." — say "not quite" / "usually not" in your language and why.
- Never say the clinic's name; say "we" / "us" if you need to.${variantRule(profile) ? `\n- ${variantRule(profile)}` : ""}
- Do not read the screen out: say each point differently from how it is written on screen.${g ? " You do not have to voice every card: the viewer reads them. Tell the cards as one thread, in their order, the way you would explain it, not card by card." : ""}
- The middle is a conversation, not a checklist: give the one reason ("because…") behind the takeaway, and if the screen shows several signs, steps or rules, say the one that matters most and fold the rest into a single sentence. Never a run of parallel sentences ("If X… If Y… If Z…", "Do this. Do that. Avoid this.").
- You ARE the dentist: speak as "I" or "we". Refer to "your dentist" in the third person at most once (the warning-sign line); elsewhere just say what to do ("have it checked", "get it looked at").
- Never let the form of address take over: use the polite pronoun or title ("Państwo", "حضراتكم") where the sentence needs it, not in every sentence; verb forms and impersonal phrasing carry it the rest of the time, so it still sounds like one person talking to the one in front of them.
- Choose the plain, common word a patient uses at home; if you are unsure a word or form is idiomatic in ${profile.language}, use a simpler one.
- End with the closing line's idea in your own words — a light, friendly nudge, no pressure, no urgency, no exclamation mark. If the closing line is about keeping the video for later, say it the way you would across the chair: name that moment and the one thing to do then, with no reference to this video or this talk ("save this video", "watch it again", "remember this").${profile.country.toUpperCase() === "TR" ? " In Türkiye, end on the concrete tip itself (the one thing to do, keep doing or avoid), never on \"hekiminize sorun\" or \"size neyin uygun olduğunu hekiminiz söyler\": the notice under every Turkish video already says to consult the doctor. A warning sign (with its trigger: the sign itself and how long is too long for THIS subject, taken from the screen, never a timeframe from another subject) is said calmly as one sentence BEFORE the closing tip: have it looked at by their dentist, without waiting for the routine check-up, with no urgency words (never \"hemen\", \"en kısa sürede\", \"bir an önce\"). Never tell viewers to contact or book with this clinic." : ""}
Content rules (a clinical and a compliance reviewer read this next):
- ${g ? `Every fact, number, product and claim you say is on screen; say it in your own words, with no new ones. What you add is only the spoken glue: the viewer's moment from the hook, and the links between the points ("because", "so", "which is why") when the screen already gives the reason.` : "Say ONLY what is on screen, in your own words. No new facts, numbers, products or claims."}
- A warning sign (bleeding that keeps coming back, pain or swelling that gets worse, something loose) is to be ${profile.country.toUpperCase() === "TR" ? "looked at by their dentist" : 'checked ("have it checked soon"; never "your own dentist": you are their dentist)'} soon, without waiting for the routine check-up; never "mention it at your next check-up". Say it calmly${profile.country.toUpperCase() === "TR" ? "" : ', without "right away", "immediately" or "as soon as possible" unless the screen names a real emergency'}: that is safety advice, not pressure, and never a reason to contact this clinic.
- Voice the scenes in the order they appear on screen: never say a later card's point before an earlier one's.
- Keep each card's strength: when a card forbids something ("No straws"), say it as firmly ("don't use a straw"), never softer ("go easy on straws").
- Hedge where outcomes vary ("usually", "can", "for most people"), once per claim. What the treatment is, well-established facts and instructions are said plainly, not hedged; plain never means a promise or a guarantee.
- Never use: ${AVOID_WORDS[profile.language] ?? AVOID_WORDS.en}. No prices, discounts or patient stories.${marketRules(profile.country) ? `\n- ${marketRules(profile.country)}` : ""}${profile.country.toUpperCase() === "JP" ? `\n- When the self-pay (自由診療) note applies, say it ONCE, as one natural spoken sentence inside the explanation and before the closing, joined to its main risk (for example 「保険のきかない自由診療で、しみることもあるので、始める前に説明しますね。」). Never a bracketed label such as 「自由診療（保険適用外）」, never a row of short disclaimer sentences, never after the closing. A device's approval status (未承認医療機器) and the full self-pay details belong in the caption, never in the narration.` : ""}
${example ? `How it should sound — a reference narration in this language on a different subject (never reuse its subject or sentences):\n${example.narration}\n` : ""}Return JSON: { "text": "<the full narration>" }`,
    user: narrationBrief(profile, topic, plan, fixes, previous, week),
    schema: narrationSchema,
  });
  return text.trim();
}

