/**
 * How a good dentist sounds, said as positive craft rather than as another
 * list of prohibitions (2026-12-10, script guidance).
 *
 * Why this exists. Under the Opus judge the Sonnet scripts score about 3.5
 * on hooks and 3.2-3.3 on voice (docs/AUTONOMOUS_PLAN.md, "Text on Claude").
 * The judge's notes are about rhythm, not grammar: "short, even sentences",
 * "slightly list-like". Read as Sonnet reads them, the prompts explain why:
 * the narrator gets some twenty rules, almost all of them "never", plus a
 * per-language cue that is mostly a ban list (SPOKEN_CUES), and only one
 * reference narration (none at all for en, fr and ar). A careful model
 * that is told twenty things NOT to do and shown almost nothing to DO
 * writes the safest thing it can: one short, complete, self-contained
 * statement per card, in screen order. That is exactly "short, even
 * sentences, slightly list-like".
 *
 * So this module says what good sounds like, per language, and how a short
 * patient-education script is built (RHYTHM, HOOK_CRAFT). The ban lists
 * stay where they are (narrate.ts SPOKEN_CUES, each line tied to a known
 * mistake); this goes before them, so the model reads the target first and
 * the guard rails second.
 *
 * Everything here goes into the CACHED part of a prompt (the narrator's
 * system turn, the script brief's clinic part), and only the clinic's own
 * language is included, so the cost is a few hundred cached tokens a call.
 */

const lang2 = (l: string | undefined) => (l ?? "").toLowerCase().slice(0, 2);

/**
 * Per language: register, address, rhythm, the spoken connectors a native
 * speaker uses, and the tell-tale signs of translated or written text.
 * Written as a native speaker of each would brief a voice writer.
 */
export const VOICE_GUIDE: Record<string, string> = {
  en: `Spoken American or British English, the way a dentist talks while the patient is still in the chair: "you", contractions (it's, you'll, don't), plain verbs ("it heals", not "healing occurs"). Land a point in a few words ("That's normal."), then give the reason in a longer sentence joined with "because", "so" or "and". Let each sentence pick up the last one ("That film is plaque. And plaque…"). Concrete pictures beat abstractions: the sink, the first sip of coffee, the drive home. Sounds written or translated: "It is important to…", "ensure", "in order to", "oral health plays a key role", "dental hygiene".`,
  tr: `Bir Türk diş hekiminin muayenede hastasına anlattığı gibi: "siz" saygısı fiillerde taşınır ("fark edersiniz", "yapın"), her cümlede "siz" ya da "sizin" demek gerekmez. Hekim "biz" der ("bakarız", "kontrol ederiz"). Kısa bir cümleyle durumu söyleyin, ardından nedeni "çünkü", "o yüzden", "-ince", "-diği için", "-ken" ile bağlanmış daha uzun bir cümleyle verin; fiil sonda, ağır isim öbekleri başta değil. "Aslında" ya da "yani" en fazla bir kez. Somut anlar: lavabo, ilk yudum çay, gece yatmadan. Çeviri ya da yazı kokar: "önemlidir", "sağlar", "gerçekleştirilir", "-mektedir", "Bu, … anlamına gelir".`,
  de: `Gesprochenes Deutsch, wie eine Zahnärztin am Stuhl erklärt: "Sie", die Praxis als "wir" ("schauen wir uns an"). Hauptsatz plus kurzer Nebensatz mit "weil", "dann", "deshalb", "und"; keine Schachtelsätze, kein Nominalstil ("Durchführung", "Anwendung", "erfolgt"). Ein kurzer Satz setzt den Punkt ("Das ist normal."), der nächste erklärt. Eine Partikel wie "ruhig", "einfach" oder "eben" darf vorkommen, einmal. Konkrete Bilder: das Waschbecken, der erste Schluck Kaffee, der Abend vor dem Schlafengehen. Klingt übersetzt: "Es ist wichtig, dass…", "sicherstellen", "Ihre Mundgesundheit spielt eine Rolle".`,
  es: `Español hablado, como un dentista que explica en el sillón: tú o usted según la clínica, y "nosotros" para la clínica ("lo revisamos"). Una frase corta para el dato ("Es normal."), otra más larga para el porqué, unida con "porque", "así que", "pero", "y". "La verdad" u "o sea" como mucho una vez, nunca al empezar. Imágenes concretas: el lavabo, el primer sorbo de café, antes de dormir. Suena a traducción o a folleto: "es importante que", "asegúrate de que", "se lleva a cabo", "tu salud bucal", cadenas de gerundios.`,
  fr: `Français parlé, comme un dentiste qui explique au fauteuil : "vous", et "on" pour le geste général ("on rince, on attend"), "nous" pour le cabinet. Une phrase courte pour poser le point ("C'est fréquent."), puis une plus longue pour la raison, avec "parce que", "donc", "alors", "et". "En fait" ou "du coup" une fois au plus, jamais en ouverture. On garde le "ne" de la négation. Images concrètes : le lavabo, la première gorgée de café, le soir avant de dormir. Sonne traduit ou brochure : "il est important de", "veillez à", "afin de", "assurez-vous de", "votre santé bucco-dentaire".`,
  ja: `歯科医が診療台で患者さんに話すような話し言葉。最初の一文から最後まで、です・ます調で話す（「〜ますよね」「〜ですよ」「〜ましょう」「〜てくださいね」）。「冷たい水がしみて、あれっと思った。」「ざらざらする。」のような常体の言い切りは、ナレーションでは独り言に聞こえるので使わない。「〜んです」は二回まで。要点を言ったら、次の文で理由を「〜ので」「〜から」「でも」「それで」「〜と」でつなぐ。同じ言い回し（「骨とくっつく」など）を三回言わない：二回目からは、その結果や次に起きることを言う。「それ」「これ」で二文以上前のものを指さない。医院は「私たち」より、主語を省いた自然な言い方で。具体的な場面（洗面台、冷たい飲み物の一口目、寝る前）を使う。書き言葉・翻訳調に聞こえる：「〜を行います」「〜することが重要です」「〜とされています」、カタカナ語の多用。`,
  ar: `عربية فصحى مبسّطة كما يشرح طبيب الأسنان لمريضه على الكرسي في عيادة خليجية: خطاب الجمع المهذّب تحمله الأفعال ("تلاحظون"، "اشربوا")، والعيادة تتكلم بصيغة "نحن" ("نفحصها"). الجملة الأولى تضع المشاهد في لحظته، ما يراه أو يشعر به ("ترون لوناً وردياً في المغسلة بعد الخيط؟")، لا الجواب ولا أمراً؛ ثم جملة أطول تشرح السبب، تربطها "لأنّ" و"لذلك" و"لكن" و"ثم"، و"يعني" مرة واحدة على الأكثر. الضمير المتصل (ـه، ـها، ـهم) يعود على أقرب اسم يطابقه، فإذا احتمل اسمين (القالب والأسنان، الفنجان والعلبة) فاذكروا الاسم نفسه. لا حروف لاتينية ولا أسماؤها منطوقة ("حرف سي"): صفوا الشكل بالعربية ("لفّوه حول السن كنصف دائرة"). صور ملموسة: المغسلة، أول رشفة قهوة، قبل النوم. يبدو مترجماً أو كلغة نشرات: "يتم + مصدر"، "من المهم أن"، "تأكدوا من أن"، "صحة الفم"، والجمل الاسمية المتتالية.`,
  pl: `Mówiony polski, jak dentysta przy fotelu: forma grzecznościowa niesiona przez czasownik i konstrukcje bezosobowe ("warto", "wystarczy", "lepiej", "proszę" z bezokolicznikiem), a gabinet mówi "my" albo dentysta "ja" ("obejrzę", "sprawdzimy"). Krótkie zdanie stawia sprawę ("To normalne."), dłuższe tłumaczy dlaczego, z "bo", "więc", "ale", "a potem". "Czyli" albo "tak naprawdę" najwyżej raz. Konkretne obrazy: umywalka, pierwszy łyk kawy, wieczór przed snem. Brzmi jak tłumaczenie albo ulotka: "należy", "w celu", "dokonać", "upewnij się, że", "zdrowie jamy ustnej".`,
};

/**
 * How a short spoken explanation is built. The last two lines are per language:
 * the A/B of 2026-12-10 showed the English advice ("a pronoun on the third
 * mention") made Japanese repeat itself and Arabic point a pronoun at two nouns.
 */
const TIE: Record<string, string> = {
  en: `- Tie sentences together the way speech does: pick up a word or idea from the sentence before ("that", "so", "which is why", a pronoun), instead of starting every sentence from zero.
- Repeating the key noun once is fine; a pronoun is better on the third mention. Natural speech is not a thesaurus.`,
  ja: `- Tie sentences together the way Japanese speech does: leave out what is already clear (the subject, the tooth) and link with 「〜ので」「それで」「でも」, never with それ／これ pointing two sentences back.
- Say the key phrase once more at most; the third time, say what it leads to (「骨とくっつく」→「しっかり固まったら」), not the same phrase again.`,
  ar: `- Tie sentences together the way speech does: pick up the idea of the sentence before ("لذلك"، "لأنّ"، "وهذا"), instead of starting every sentence from zero.
- A pronoun only where it can point to one noun: when two nouns of the same gender came before (the aligner and the cup, the teeth and the drinks), say the noun again. A clear repeat is better than a pronoun that could mean either.`,
};
export function rhythmFor(language: string | undefined): string {
  return `How a short spoken explanation is built (this is what "natural" means here):
- An arc, not a list: the moment the viewer knows, then the reason behind it, then what to do or expect, then one light closing nudge. Each sentence leads into the next; a listener should never hear where one card ends and the next begins.
- Vary the length on purpose: a short line that lands a point, then a longer one that carries the reason. Never three sentences in a row of about the same length, and never three that start the same way ("If… If… If…", "You… You… You…").
${TIE[lang2(language)] ?? TIE.en}`;
}

/** The shared craft, as English and most languages get it. */
export const RHYTHM = rhythmFor("en");

/**
 * What makes a patient-education hook work, without fear or ad-rule
 * trouble. Shapes, not sentences: the hook bank (examples.ts) has native
 * lines in each language. The market notes follow each market's
 * health-advertising rules (locale.ts marketRules has the full text).
 */
export const HOOK_CRAFT = `Hook craft (the first line, on screen and in the voice):
Shapes that work:
- The moment: a sensation, sound, object or time of day the viewer has lived ("That zing on the first sip of something cold…").
- The habit that backfires: something people do with good intent, without blame ("Rinsing right after you brush? Not so fast.").
- The belief, then a turn: a thing patients really believe, answered with "not quite" in the video, never a flat "No!".
- The timing or number from mainstream guidance, with the reason held back ("Your toothbrush is done sooner than you think.").
- The question patients ask at the chair, tied to the moment it comes up ("Aligners in, coffee in hand?").
Never: fear or threat ("Your teeth could fall out"), diagnosing the viewer ("Bleeding gums? You have gum disease."), a promise or result ("Whiter in one visit"), blaming dentists or other clinics, "Did you know…?" in any language, a listicle or a label, a textbook "What is X?", or a hook that already gives the takeaway.
The hook names the subject in the patient's words and makes sense heard once, with no context. The body answers it right away; the voice puts the viewer in the moment rather than reading the hook back.`;

/** Market notes for hooks, from each market's health-advertising rules. */
const HOOK_MARKET: Record<string, string> = {
  DE: `Germany (HWG § 11, MBO-Z): nothing that could stir fear or worry, no before/after, no "risk-free" or "harmless", no testimonials.`,
  AT: `Austria (ÄrzteG/ZÄG and the Standesrichtlinien): factual, no fear, no before/after, no testimonials.`,
  TR: `Türkiye (RG 33075): information only, no superlatives, no urgency, nothing that steers the viewer to book or to this clinic.`,
  JP: `Japan (医療広告ガイドライン): no 誇大 or 比較 wording, no 体験談, no before/after, no promise of 無痛 or 確実.`,
  PL: `Poland (Kodeks Etyki Lekarskiej art. 63): information only, nothing that reads as advertising the practice or the dentist.`,
  FR: `France (Code de la santé publique, R.4127-215-1 for dentists): information that is fair, measured and not comparative, no testimonials, no promise of result.`,
  GB: `United Kingdom (CAP Code, GDC): accurate and not misleading, no "painless" or "risk-free", nothing that frightens the viewer into treatment.`,
  US: `United States (FTC, state dental boards): truthful, no guarantees, no "painless", no fear, no unsubstantiated "best".`,
};
const GCC = ["AE", "SA", "QA", "KW", "BH", "OM"];

export function hookCraft(country?: string): string {
  const c = (country ?? "").trim().toUpperCase();
  const note = HOOK_MARKET[c === "UK" ? "GB" : c] ?? (GCC.includes(c) ? `Gulf (DHA, DoH, MOHAP, Saudi MOH): no "best", 100%, instant results or "no side effects", no testimonials, no fear.` : "");
  return note ? `${HOOK_CRAFT}\n${note}` : HOOK_CRAFT;
}

/** The clinic language's voice guide (English when the language has none of its own). */
export function voiceGuide(language: string | undefined): string {
  return VOICE_GUIDE[lang2(language)] ?? VOICE_GUIDE.en;
}
