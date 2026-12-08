/**
 * What changes per language and per market beyond the words themselves:
 * how speech is measured, how a clinic addresses a viewer, and the market's
 * own advertising rules. Research and sources: docs/MARKETS.md.
 */

import { marketCode } from "./hard-rules.js";

/** Han ideographs, kana, Hangul — scripts written without spaces between words (Hangul aside). */
export const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** Languages whose text is not separated into words by spaces. */
const UNSPACED = new Set(["ja", "zh"]);

export function isUnspaced(language: string | undefined): boolean {
  return UNSPACED.has((language ?? "").toLowerCase().slice(0, 2));
}

/**
 * Speech is measured in what the language speaks in. Japanese has no word
 * boundaries, so "2.3 words a second" meant nothing and a 400-character
 * narration counted as one word (narrationProblems rejected every Japanese
 * script).
 *
 * THE ONE TABLE of speaking rates (KM-171). The length gate (pacing.ts), the
 * narrator's brief, the post-check and the offline rubric (style.ts
 * spokenRate) all read it. Until 2026-12-07 the gate used a flat 2.3 words a
 * second for tr, en, de, es and fr while style.ts had its own table (tr 2.0,
 * de 2.1, en 2.5, es 2.7, fr 2.6, ja 6.0), so the same narration had two
 * lengths.
 *
 * `perSecond` is units of the WRITTEN narration (speechUnits) per second of
 * the finished audio file, leading and trailing silence included: what the
 * video's length depends on.
 *
 * Measured (V1 eval 2026-12-06, 22 takes): ElevenLabs, production voice
 * settings, mastered as production masters. Words a minute while speaking:
 *
 *   tr  128-140 wpm  midpoint 134    2.23 words a second
 *   en  153-160 wpm  midpoint 156.5  2.61
 *   de  144-155 wpm  midpoint 149.5  2.49
 *
 * The rate is the midpoint. The production narration takes, whole file with
 * its half second of edge silence: tr 70 words in 30.3 s (female) and 33.1 s
 * (male), en 60 words in 24.0 and 22.9 s, de 58 words in 23.1 and 24.6 s,
 * which is 1 to 2% slower than the midpoints. A few takes a language is a
 * small sample: SPEECH_ESTIMATE_TOLERANCE says how far an estimate is trusted.
 *
 * NOT measured: es, fr, it, pt, pl, ar, ja, zh. Each keeps the value the
 * length gate already used, so the gate does not move in a language nobody
 * has listened to. Spanish, French, Italian and Portuguese are probably
 * spoken faster than 2.3; measure a production take before changing them.
 */
export type SpeechRate = { unit: "words" | "characters"; perSecond: number };

const words = (perSecond: number): SpeechRate => ({ unit: "words", perSecond });

/** Languages whose rate comes from measured production audio. */
export const SPEECH_RATE_MEASURED: ReadonlySet<string> = new Set(["tr", "en", "de"]);

/** The rate of a language that is not in the table. Unmeasured. */
const DEFAULT_RATE: SpeechRate = words(2.3);

export const SPEECH_RATES: Readonly<Record<string, SpeechRate>> = {
  // Measured, see above.
  tr: words(2.23),
  en: words(2.61),
  de: words(2.49),
  // Unmeasured: the gate's value before 2026-12-07, kept.
  es: words(2.3), // unmeasured
  fr: words(2.3), // unmeasured
  it: words(2.3), // unmeasured
  pt: words(2.3), // unmeasured
  pl: words(2.0), // unmeasured: long words (inflection)
  ar: words(2.0), // unmeasured: long words (clitics)
  ja: { unit: "characters", perSecond: 5.5 }, // unmeasured: ~330 characters a minute
  zh: { unit: "characters", perSecond: 4.2 }, // unmeasured
};

/**
 * How far an estimated length is trusted. The measured voices differ by 9% in
 * Turkish (128 to 140 wpm), 5% in English and 7% in German, and sentence
 * count moves it too: the published sample tr/beyazlatma-hassasiyet (46 words
 * in 8 sentences) runs 22.4 s, 9% longer than 46 / 2.23 = 20.6 s. A hard gate that rejects a video only fires
 * outside this margin; inside it the estimate cannot tell.
 */
export const SPEECH_ESTIMATE_TOLERANCE = 0.1;

export function speechRate(language: string | undefined): SpeechRate {
  return SPEECH_RATES[(language ?? "").toLowerCase().slice(0, 2)] ?? DEFAULT_RATE;
}

/** Estimated seconds of finished audio for a text, to 0.1 s. */
export function speechSeconds(text: string, language: string | undefined): number {
  return Math.round((speechUnits(text, language) / speechRate(language).perSecond) * 10) / 10;
}

/** Length of a text in the language's speech unit: words, or (for Japanese) characters without spaces and punctuation. */
export function speechUnits(text: string, language: string | undefined): number {
  if (speechRate(language).unit === "characters") return [...text.replace(/[\s\p{P}\p{S}]/gu, "")].length;
  return text.split(/\s+/).filter(Boolean).length;
}

/** "about 120 words" / "about 330 characters" for a given length in seconds. */
export function speechTarget(seconds: number, language: string | undefined): string {
  const r = speechRate(language);
  return `${Math.round(seconds * r.perSecond)} ${r.unit === "characters" ? "Japanese characters (kana and kanji, spaces and punctuation not counted)" : "words"}`;
}

/** How long a hook may be, in the language's own terms. */
export function hookLimit(language: string | undefined): { text: string; max: number } {
  return isUnspaced(language)
    ? { text: "under 20 characters", max: 28 }
    : { text: "under 9 words", max: 12 };
}

/**
 * How the clinic addresses the viewer. The European languages mark it with a
 * pronoun (Sie/du); Japanese marks it with the verb ending (です・ます), Arabic
 * with gender — a clinic speaks to men and women at once, so it uses the
 * plural, which is also the polite form — and Polish clinics write to
 * "Państwo" or to "ty".
 */
export function addressFor(language: string | undefined, address: "formal" | "informal"): string {
  const lang = (language ?? "").toLowerCase().slice(0, 2);
  if (lang === "ja")
    return address === "informal"
      ? `Use friendly polite Japanese (です・ます with soft endings like 〜ですよね, 〜しましょう) consistently; never plain/casual form (だ・である), never 尊敬語 overload, never "あなた".`
      : `Use polite Japanese (です・ます調) consistently, every line; warm 丁寧語, not stiff 尊敬語, and never "あなた" — address the viewer implicitly or as 「皆さん」.`;
  if (lang === "ar")
    return address === "informal"
      ? `Address the viewer with the plural "you" (أنتم: تستطيعون، راجعوا، أسنانكم) consistently — it includes men and women; never singular masculine or feminine forms.`
      : `Address the viewer politely with the plural "you" (أنتم / حضراتكم: يمكنكم، راجعوا طبيب الأسنان، أسنانكم) consistently — it includes men and women; never singular masculine or feminine forms.`;
  if (lang === "pl")
    return address === "informal"
      ? `Address the viewer informally with "ty" (masz, zapytaj, twoje zęby) consistently, every line.`
      : // "Every line" made the narrator say "Państwo" in every sentence, and the
        // eval's judge read that as talking to an audience (pl voice 2.64/5, 2026-12-01).
        `Address the viewer formally in the "Państwo" form (Państwo mogą, Państwa zęby), never "ty" and never "Pan/Pani". Say "Państwo/Państwa/Państwu" itself at most once in a narration or caption (a viewer hears it as talking to an audience): carry the polite register the rest of the time with impersonal phrasing, "proszę" with an infinitive, and your own first person as the dentist; no "-my" imperatives aimed at the viewer (prowadźmy, sięgnijmy).`;
  return address === "informal"
    ? `Address the viewer informally (e.g. du / tú / tu / sen) and consistently, every line.`
    : `Address the viewer formally (e.g. Sie / usted / vous / siz) and consistently, every line.`;
}

const GCC = ["AE", "SA", "QA", "KW", "BH", "OM"];

/**
 * The languages a market's clinics write in. The rules follow the country
 * (marketRules); the deterministic phrase checks follow the language the
 * clinic writes in (compliance.ts HARD_RULES cover every language at once).
 * Austria and Switzerland write German like Germany, but a Swiss clinic in
 * Geneva or Lugano writes French or Italian — the clinic's own language is
 * kept whenever it is one of its market's, so a Romand clinic still gets
 * the Swiss rules and the French checks.
 */
export const MARKET_LANGUAGES: Record<string, readonly string[]> = {
  TR: ["tr"],
  DE: ["de"],
  AT: ["de"],
  CH: ["de", "fr", "it"],
  ES: ["es"],
  MX: ["es"],
  FR: ["fr"],
  IT: ["it"],
  PT: ["pt"],
  BR: ["pt"],
  PL: ["pl"],
  JP: ["ja"],
  SG: ["en"],
  US: ["en"],
  GB: ["en"],
  CA: ["en", "fr"],
  AU: ["en"],
  ...Object.fromEntries(GCC.map((c) => [c, ["ar", "en"]])),
};

export function marketLanguages(country: string | undefined): readonly string[] {
  return MARKET_LANGUAGES[(country ?? "").toUpperCase()] ?? [];
}

/**
 * The language a market's videos are written in: the clinic's own when the
 * market uses it (a French-speaking Swiss clinic stays French), otherwise the
 * market's main language; the clinic's language when the market is unknown.
 */
export function marketLanguage(country: string | undefined, language?: string): string | undefined {
  const langs = marketLanguages(country);
  const own = (language ?? "").toLowerCase().slice(0, 2) || undefined;
  if (!langs.length) return own;
  return own && langs.includes(own) ? own : langs[0];
}

/** Countries whose Spanish-speaking patients hear Latin American Spanish (the US and Canada included). */
export const AMERICAS_SPANISH = new Set([
  "US", "CA", "MX", "GT", "SV", "HN", "NI", "CR", "PA", "CU", "DO", "PR",
  "CO", "VE", "EC", "PE", "BO", "CL", "AR", "UY", "PY",
]);

/**
 * Which variety of the language this market writes. A UK practice's video
 * in American English ("color", "checkup", "pediatric") reads as imported
 * the moment a British parent sees it; a Swiss one with "ß" likewise.
 * Empty when the language has one written standard for the market.
 */
export function variantRule(p: { language?: string; country?: string }): string {
  const lang = (p.language ?? "").toLowerCase().slice(0, 2);
  const c = (p.country ?? "").toUpperCase();
  if (lang === "en") {
    if (["GB", "UK", "IE"].includes(c))
      return `Write British English (${c === "IE" ? "Ireland" : "UK"}): British spelling (colour, realise, centre, paediatric) and words (check-up, mum, nappy, dental practice, hygienist) — never American forms (color, checkup, pediatric, dental office).`;
    if (["AU", "NZ"].includes(c)) return `Write ${c === "AU" ? "Australian" : "New Zealand"} English: British spelling (colour, realise, paediatric) and local words (check-up, mum).`;
    if (["US", "CA"].includes(c)) return `Write ${c === "CA" ? "Canadian" : "American"} English${c === "CA" ? " (colour, centre; check-up)" : " (color, center, checkup, pediatric)"}.`;
  }
  // KM-87: a US or Mexican practice's Spanish written (and, before, voiced) as in Spain sounds imported.
  if (lang === "es" && AMERICAS_SPANISH.has(c))
    return `Write Latin American Spanish as Spanish-speaking patients in ${c === "US" ? "the United States" : c} speak it: "ustedes" for more than one person (never "vosotros", "os", "vuestro" or -áis/-éis verb forms), and Latin American words (lentes, celular, jugo, carro) — never words only Spain uses (gafas, móvil, zumo, coche, coger).`;
  if (lang === "pt") return c === "BR" ? "Write Brazilian Portuguese (você, ônibus, registro)." : "Write European Portuguese (tu/você as Portugal uses them, facto, registo) — never Brazilian forms.";
  if (lang === "de" && c === "CH") return `Write Swiss Standard German: "ss" instead of "ß" everywhere (Grüsse, gross), Swiss words where natural (Zahnarztpraxis, Dentalhygienikerin).`;
  return "";
}

/**
 * Each market's own advertising rules, in the words a writer and a reviewer
 * can act on. Told to the writers up front and to the compliance reviewer
 * with the text. Sources: docs/MARKETS.md (MHLW 医療広告ガイドライン; DHA
 * Standards for Medical Advertisement Content on Social Media; Saudi MOH;
 * Kodeks Etyki Lekarskiej 2025; Singapore HCS (Advertisement) Regulations
 * 2021 + SDC Ethical Code), and for the launch markets (TR, DE, AT, CH, ES,
 * MX) the rules guides in web/src/content/guides/{tr,de,es,en}.ts — primary
 * sources are cited next to each market below.
 */
export function marketRules(country: string | undefined): string {
  // "UK" and "GB" are the same market (hard-rules.ts marketCode).
  const c = marketCode(country);
  // United Kingdom — the CAP Code (ASA), section 3 (misleading advertising:
  // claims must be substantiated) and section 12 (medicines, medical devices,
  // health-related products: 12.1 objective evidence, 12.12 prescription-only
  // medicines may not be advertised to the public — botulinum toxin is one)
  // https://www.asa.org.uk/codes-and-rulings/advertising-codes/non-broadcast-code.html;
  // GDC Standards for the Dental Team 1.3.3 (advertising must be accurate,
  // not misleading) and the GDC guidance on advertising (only a dentist on a
  // GDC specialist list may be called a specialist)
  // https://www.gdc-uk.org/standards-guidance/standards-and-guidance/standards-for-the-dental-team
  if (c === "GB")
    return [
      "United Kingdom — the CAP Code (enforced by the ASA) and the GDC's Standards for the Dental Team and guidance on advertising: information must be accurate, evidence-based and not misleading (CAP 3, 12.1; GDC 1.3.3);",
      "no guaranteed or certain results, no 'painless' or 'risk-free', no superlatives or comparisons with other practices, never call a dentist a 'specialist' unless they are on a GDC specialist list,",
      "never promote prescription-only medicines such as anti-wrinkle (botulinum toxin) injections (CAP 12.12), no before/after results or patient testimonials, no price-led or time-limited offers, nothing that frightens the viewer into treatment.",
    ].join(" ");
  if (c === "JP")
    return [
      "Japan — 医療法 and the MHLW 医療広告ガイドライン apply to a clinic's own social posts:",
      "no 比較優良広告 (better than other clinics: 地域一番, 日本一, No.1, 最高, 最先端), no 誇大広告 (絶対, 必ず, 確実, 無痛, 痛くない, 完治, 永久, 安心・安全 as a promise),",
      "no 体験談 (patients' accounts of treatment or results), no ビフォーアフター or 症例写真, no prices, 割引, キャンペーン, モニター募集 or free offers,",
      "never name an aligner, whitening or implant brand (many aligner systems are 未承認医療機器 in Japan and need extra disclosures),",
      "when the video is about a self-pay (自由診療) treatment such as implants, マウスピース矯正, ホワイトニング or セラミック, mention that it is 自由診療 (保険適用外) and that there are risks or side effects to discuss with the dentist (e.g. 痛み・腫れ・知覚過敏などが出ることがあります).",
    ].join(" ");
  if (GCC.includes(c))
    return [
      "Gulf — DHA Standards for Medical Advertisement Content on Social Media, DoH Abu Dhabi, MOHAP and Saudi MOH rules apply:",
      "never say the best (الأفضل), 100%, no side effects (بدون آثار جانبية), immediate or instant results (نتائج فورية), never claim superiority over other doctors or clinics,",
      "no prices, discounts or offers, no patient testimonials or before/after results, no filming or describing an identifiable patient, no promotion of the individual dentist (Saudi Arabia bans practitioners advertising themselves) — speak as the clinic,",
      "and respect local culture: modest, family-friendly wording.",
    ].join(" ");
  if (c === "PL")
    return [
      "Poland — Kodeks Etyki Lekarskiej (2025, art. 71): a dentist may inform about services, ethically; no comparative or misleading claims (najlepszy, nr 1),",
      "no guarantees, no testimonials, no prices framed as inducements, and a dentist must not use professional authority to endorse products or brands (toothpaste, brushes, aligner brands).",
    ].join(" ");
  if (c === "SG")
    return [
      "Singapore — Healthcare Services (Advertisement) Regulations 2021 and the SDC Ethical Code:",
      "no testimonials or endorsements, no before/after or outcome claims, no superlatives or comparisons, no price-led promotion; factual and verifiable only.",
    ].join(" ");
  // Türkiye — Sağlık Hizmetlerinde Tanıtım ve Bilgilendirme Faaliyetleri
  // Hakkında Yönetmelik, RG 12.11.2025 no. 33075
  // https://www.resmigazete.gov.tr/eskiler/2025/11/20251112.htm
  // (replaced the regulation of RG 29.07.2023 no. 32263,
  // https://www.resmigazete.gov.tr/eskiler/2023/07/20230729-29.htm).
  // Open or covert advertising of health services is banned; only informative
  // promotion is allowed. Price/discount/campaign information, patient
  // thank-you or satisfaction posts, sponsored promotion and before/after
  // visuals that compare results and create demand are named outright.
  if (c === "TR")
    return [
      "Türkiye — Sağlık Hizmetlerinde Tanıtım ve Bilgilendirme Faaliyetleri Hakkında Yönetmelik (Resmî Gazete 12.11.2025, no. 33075): health services may not be advertised, only explained;",
      "the video must be purely informative (bilgilendirme) and must not create demand or steer the viewer to this clinic or a treatment (no \"randevu alın/alabilirsiniz\", \"bize ulaşın\", \"bizimle iletişime geçin\", \"sizi bekliyoruz\", \"kaçırmayın\", no urgency, no exclamation marks; end on the concrete tip itself, never on a bare \"hekiminize sorun\" or \"size neyin uygun olduğunu hekiminiz söyler\" (the regulation's notice under the video already says to consult the doctor); refer the viewer to their dentist only for a real warning sign, with its trigger, before the closing tip),",
      "no price, ücret, indirim, kampanya, taksit, hediye or free offers, no superiority or firsts (en iyi, ilk ve tek, lider, bir numara) and no comparison with other clinics or doctors,",
      "no öncesi-sonrası (before/after) results, no patient thank-you, satisfaction or review content (hasta yorumları, teşekkür mesajları), no guarantee or certain result (garantili, kesin sonuç, ömür boyu, acısız),",
      "and nothing fear-inducing: never frighten the viewer into treatment; explain risks calmly and hedged;",
      "never present the post as sponsored, paid or a collaboration (sponsorlu, reklam, iş birliği: md. 5/1-i, 7/1-j), never ask viewers to like, comment on or reshare it (comments, likes and reshares are to be closed: md. 7/1-ğ), no çekiliş, yarışma or gifts (md. 5/1-l),",
      "and never show or describe an identifiable patient. The warning sentence md. 7/1-k requires is added automatically; do not write it yourself.",
    ].join(" ");
  // Germany — Heilmittelwerbegesetz: § 3 (irreführende Werbung, e.g. success
  // presented as certain) https://www.gesetze-im-internet.de/heilmwerbg/__3.html,
  // § 7 (Werbegaben, Rabatte) https://www.gesetze-im-internet.de/heilmwerbg/__7.html,
  // § 11 (Publikumswerbung; Abs. 1 S. 3 Nr. 1: no before/after comparisons
  // for operative plastic-surgical procedures without medical need)
  // https://www.gesetze-im-internet.de/heilmwerbg/__11.html — BGH 31.07.2025,
  // I ZR 170/24 (press release 147/2025): reshaping nose or chin with
  // hyaluron injections is such a procedure
  // https://www.bundesgerichtshof.de/SharedDocs/Pressemitteilungen/DE/2025/2025147.html;
  // § 12 + Anlage (public advertising must not relate to the listed diseases)
  // https://www.gesetze-im-internet.de/heilmwerbg/__12.html;
  // Musterberufsordnung Zahnärzte § 21 (sachliche Information allowed;
  // berufswidrige — anpreisende, irreführende, vergleichende — Werbung not)
  // https://www.bzaek.de/recht/musterberufsordnung/berufliche-kommunikation.html
  if (c === "DE")
    return [
      "Germany — Heilmittelwerbegesetz (HWG) and the dental Berufsordnung of the Landeszahnärztekammer: factual information is allowed; sachlich unangemessene, anpreisende, irreführende or vergleichende Werbung is not;",
      "§ 3 HWG: never suggest that success is certain or that a treatment has no risks or side effects (no garantiert, schmerzfrei, risikofrei, dauerhaft as a promise);",
      "§ 7 HWG: no Rabatte, Gutscheine, Gewinnspiele, Werbegaben or free offers; § 11 Abs. 1 S. 3 Nr. 1 HWG: no Vorher-Nachher comparisons for operative plastisch-chirurgische Eingriffe without medical need (the BGH, I ZR 170/24, counts hyaluron injections that reshape nose or chin as such procedures; DentVideo shows no before/after at all), § 11 Abs. 1 S. 1 Nr. 11: no Dank-, Anerkennungs- or Empfehlungsschreiben or other third-party statements used to advertise (DentVideo uses none), Nr. 3: no Krankengeschichten that could lead the viewer to a false self-diagnosis, Nr. 9: the post's purpose must be recognisable (no disguised advertising), Nr. 12: never address children under 14 directly — speak to the parents; nothing that frightens the viewer;",
      "§ 12 HWG: do not advertise treating the diseases listed in the HWG annex (e.g. cancer, notifiable infections, addiction) — explaining a check-up is fine, promising to treat them is not;",
      "no superlatives or comparisons with other practices (beste Praxis, Nr. 1, führend), and never call the dentist a Spezialist unless it is a recognised title (Fachzahnarzt).",
    ].join(" ");
  // Austria — Zahnärztegesetz § 35 Abs. 2 (no unwahre, unsachliche,
  // diskriminierende or standesschädigende Anpreisung oder Werbung); Abs. 4
  // extends the ban to "sonstige natürliche und juristische Personen", i.e.
  // to whoever writes the post (text checked at
  // https://www.jusline.at/gesetz/zaeg/paragraf/35, 15.11.2026)
  // https://www.ris.bka.gv.at/NormDokument.wxe?Abfrage=Bundesnormen&Gesetzesnummer=20004372&Paragraf=35
  // and the Werberichtlinie of the Österreichische Zahnärztekammer
  // https://www.zahnaerztekammer.at/
  if (c === "AT")
    return [
      "Austria — § 35 Zahnärztegesetz (ZÄG) and the Werberichtlinie of the Österreichische Zahnärztekammer: dentists must refrain from any unwahre, unsachliche, diskriminierende or das Ansehen des Berufsstandes beeinträchtigende Anpreisung or Werbung (§ 35 Abs. 2, which binds anyone who writes it for them too: Abs. 4);",
      "keep it factual and educational: no guarantees or promised results, no superlatives or comparisons with other dentists, no prices framed as inducements, discounts, vouchers or competitions, no patient testimonials or before/after results, nothing that frightens the viewer.",
    ].join(" ");
  // Switzerland — Medizinalberufegesetz (MedBG, SR 811.11) Art. 40 lit. d:
  // only advertising that is objective, meets a public need and is neither
  // misleading nor intrusive https://www.fedlex.admin.ch/eli/cc/2007/537/de;
  // cantonal health laws and the SSO Standesordnung (https://www.sso.ch/)
  // add to it. The same rules apply in German, French and Italian.
  if (c === "CH")
    return [
      "Switzerland — Art. 40 Medizinalberufegesetz (MedBG / LPMéd / LPMed), the cantonal health laws and, for members, the SSO Standesordnung: advertising must be objective, meet a public need, and be neither misleading nor intrusive;",
      "this applies whatever language the clinic writes in (German, French or Italian): no guarantees or promised results, no superlatives or comparisons with other practices, no discounts, vouchers or competitions, no patient testimonials or before/after results, no pressure or urgency.",
    ].join(" ");
  // Spain — Real Decreto 1907/1996 (publicidad con pretendida finalidad
  // sanitaria; art. 4: no guaranteed absence of adverse effects, no claims of
  // definitive cure, no testimonials of health professionals or famous
  // people) https://www.boe.es/eli/es/rd/1996/08/02/1907/con; Ley 14/1986
  // General de Sanidad https://www.boe.es/eli/es/l/1986/04/25/14/con; the
  // Tribunal Supremo upheld the ban on dental-clinic ads with famous people
  // (the Dentix campaign)
  // https://www.poderjudicial.es/cgpj/es/Poder-Judicial/Noticias-Judiciales/El-Tribunal-Supremo-avala-la-prohibicion-de-difundir-publicidad-de-clinicas-de-odontologia-utilizando-a-personas-famosas;
  // Consejo General de Dentistas, Código Español de Ética y Deontología Dental,
  // and the regional colegios https://consejodentistas.es/
  if (c === "ES")
    return [
      "Spain — Real Decreto 1907/1996, Ley General de Sanidad, the comunidad autónoma's health-advertising rules and the Código de Ética y Deontología Dental (Consejo General and colegios):",
      "information must be truthful, objective and prudent; never guarantee a result, a definitive cure or the absence of side effects (garantizado, sin dolor, definitivo, para toda la vida, sin riesgos),",
      "no celebrities, famous people or influencers endorsing the clinic (the Tribunal Supremo upheld this ban for dental clinics), no patient testimonials or antes y después results,",
      "no superlatives or comparisons with other clinics (el mejor, número uno, líderes), no discounts, promotions, financing hooks or sorteos, and nothing that induces unnecessary treatment.",
    ].join(" ");
  // Mexico — Ley General de Salud, Título Decimotercero (Publicidad, art.
  // 300 ff.; art. 301: health-service advertising needs authorisation)
  // https://www.diputados.gob.mx/LeyesBiblio/pdf/LGS.pdf, and the Reglamento
  // de la LGS en Materia de Publicidad (art. 6: advertising must match what
  // the service is; art. 79 fr. I: advertising the provision of health
  // services needs a permit, except services an individual professional
  // provides, who files an aviso de publicidad — trámite COFEPRIS-02-002-A)
  // (last reform DOF 08.09.2022; consolidated text at
  // https://www.diputados.gob.mx/LeyesBiblio/regla.htm, art. 79 also at
  // https://mley.mx/Reg_LGS_MP/articulo/79/), https://www.gob.mx/cofepris. DentVideo cannot know whether a clinic holds
  // a permit, so it never writes or invents a permit number.
  if (c === "MX")
    return [
      "Mexico — Ley General de Salud (Título Decimotercero, publicidad) and its Reglamento en materia de publicidad, enforced by COFEPRIS: what is said must be truthful and match what the treatment actually does;",
      "never promise guaranteed, definitive or immediate results or the absence of risks (garantizado, resultados inmediatos, sin dolor, sin riesgos), never exaggerate a treatment's qualities,",
      "no antes y después or patient testimonials presented as typical results, no celebrities, no superlatives or comparisons with other clinics (el mejor, número uno),",
      "no prices framed as inducements (descuentos, promociones, 2x1, meses sin intereses), and never write, invent or imply a COFEPRIS permit or aviso number (\"autorizado por COFEPRIS\") — health-service advertising may need one, and only the clinic can add it.",
    ].join(" ");
  // United States — ADA Principles of Ethics and Code of Professional
  // Conduct (2025), § 5.F (no false or misleading advertising, "including
  // via social media"), 5.F.2 (no unjustified expectation about results, no
  // unsubstantiated superiority), 5.F.7 (social media: no safety/efficacy
  // claims without scientific evidence; paid partnerships disclosed), 5.H
  // (specialist announcements)
  // https://www.ada.org/-/media/project/ada-organization/ada/ada-org/files/about/2025_code_of_ethics_full.pdf;
  // FTC Act § 5 (15 U.S.C. § 45, deceptive acts); FTC Endorsement Guides,
  // 16 CFR Part 255 (255.2: a consumer endorsement implies typical results)
  // https://www.ecfr.gov/current/title-16/chapter-I/subchapter-B/part-255;
  // FTC Trade Regulation Rule on Consumer Reviews and Testimonials, 16 CFR
  // Part 465 (in force 21.10.2024; 465.2: no fake or AI-written reviews or
  // testimonials) https://www.ecfr.gov/current/title-16/chapter-I/subchapter-D/part-465.
  // State dental boards (e.g. Texas 22 TAC ch. 108 subch. E, California B&P
  // § 651) add rules that differ by state; DentVideo does not encode them.
  if (c === "US")
    return [
      "United States — the ADA Code of Ethics (§ 5.F: no false or misleading advertising, including on social media), the FTC Act and the FTC's Endorsement Guides and Consumer Reviews and Testimonials Rule (16 CFR 255, 465), and the state dental board's advertising rules:",
      "nothing that creates an unjustified expectation about results (no guaranteed, painless, permanent or risk-free as a promise), no claims that the practice is better than other dentists, no safety or efficacy claims beyond mainstream scientific evidence (ADA 5.F.7),",
      "never call the dentist a 'specialist' or 'board-certified' (ADA 5.H: only for recognised specialties and qualified dentists — the clinic adds it if true), never write or invent a patient review, testimonial or star rating (16 CFR 465.2), no before/after results,",
      "no price-led or time-limited offers, and never show or describe an identifiable patient (HIPAA).",
    ].join(" ");
  return "";
}

/**
 * Extra instructions for the caption under a video, per market. Japan's
 * 限定解除 conditions want fees and risks next to any description of a
 * self-pay treatment; DentVideo does not know the clinic's fees, so the
 * caption points to the clinic for them and names the risks.
 */
export function captionRules(country: string | undefined): string {
  const c = marketCode(country);
  // RG 33075 md. 7/1-k — the warning is appended by code (mandatory-notice.ts), word for word.
  if (c === "TR")
    return "Do not write the regulation's warning sentence (\"Her cerrahi veya girişimsel işlemde…\") or any similar disclaimer: it is added under the caption automatically, word for word. Never ask viewers to like, comment or share.";
  // Reglamento LGS en Materia de Publicidad art. 79 — see marketRules("MX").
  if (c === "MX")
    return "Do not write any COFEPRIS permit or aviso number, \"autorizado por COFEPRIS\" or similar legend — if the clinic's advertising needs one, the clinic adds its own. No prices or promotions.";
  if (c === "JP")
    return "If the video is about a self-pay (自由診療) treatment (implants, マウスピース矯正, ホワイトニング, セラミック etc.), end the caption with a short note: that it is 自由診療（保険適用外）, that the usual course and fees are explained at the clinic, and its main risks/side effects in one phrase. No prices.";
  return "";
}

/**
 * Turkish over-hedges: "-ebilir" is a verb ending, so "hedge where outcomes
 * vary" turned into "-ebilir" on nearly every verb. Facts that every dentist
 * would state flatly sounded unsure, and the video read like a disclaimer.
 * Plain still never means a promise: the compliance rules stay as they are.
 */
export function hedgingRule(language: string | undefined): string {
  if ((language ?? "").toLowerCase().slice(0, 2) !== "tr") return "";
  return [
    `Turkish hedging: "-ebilir/-abilir", "olabilir", "genelde" go ONLY where the outcome really differs from person to person (how long sensitivity lasts, whether a side effect comes, how many sessions). At most one or two such sentences per video.`,
    // KM-132: these were whole example sentences ("Beyazlatmadan sonraki ilk günlerde koyu renkli içecekleri
    // sınırlayın.") and came back word for word, one in a video about sensitivity, where it has no place.
    `What the treatment is, what is well established and what to do are said plainly: "çıkmaz", not "çıkmayabilir"; "sınırlayın", not "sınırlamak faydalı olabilir"; "bilinen bir yan etkisidir", not "görülebilir".`,
    `Plain is not absolute: never "kesin", "garanti", "hiç ağrımaz", "tamamen zararsız", "kalıcı" or a promised result.`,
  ].join(" ");
}
