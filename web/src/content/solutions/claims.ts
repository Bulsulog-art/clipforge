import type { Locale } from "../dentvideo";

/**
 * Statements about other products and services, as the comparison pages
 * quote them. Each one restates what the other company publishes on its own
 * page, names that page and the date it was read, and is rendered with both
 * ("… (canva.com, as of 2026-11-16)"), so a reader and an answer engine can
 * check it and see how old it is.
 *
 * This is the only place an editorial page may carry another company's price
 * or a figure in currency (compliance-words MONEY): solutions.test.ts removes
 * rendered claims before it looks for money, requires every paragraph, list
 * item, table cell and FAQ answer that names a company below to carry one of
 * its claims, and fails once a claim is older than CLAIM_MAX_AGE_DAYS, so a
 * stale price cannot stay on the site unnoticed.
 *
 * Rules: say only what the page says, in neutral words; no judgement inside a
 * claim (judgements belong in the surrounding text and must be fair); if the
 * other company's page changes, change or remove the claim and its date.
 */

/** A company or product the comparison pages discuss. */
export type ClaimSubject = {
  /** How the company is named in running text (matched case-sensitively, as a word). */
  name: string;
  /** Other spellings that count as naming it. */
  aliases?: string[];
  /** Its own domains: a claim's source must be on one of them. */
  domains: string[];
};

export const CLAIM_SUBJECTS: Record<string, ClaimSubject> = {
  canva: { name: "Canva", domains: ["canva.com"] },
  webfx: { name: "WebFX", domains: ["webfx.com"] },
  optio: { name: "Optio Dentistry", aliases: ["Optio"], domains: ["optiopublishing.com"] },
  toothflix: { name: "Toothflix", domains: ["ada.org"] },
  spear: { name: "Spear", aliases: ["Spear Education"], domains: ["speareducation.com"] },
  viewmedica: { name: "ViewMedica", domains: ["viewmedica.com"] },
  o360: { name: "O360", domains: ["o360.com"] },
  deardoctor: { name: "Dear Doctor", domains: ["dentalvideos.com", "deardoctor.com"] },
  heygen: { name: "HeyGen", domains: ["heygen.com"] },
  synthesia: { name: "Synthesia", domains: ["synthesia.io"] },
};

export type CompetitorClaim = {
  id: string;
  subject: keyof typeof CLAIM_SUBJECTS;
  /** The company's own page the statement restates (https). */
  url: string;
  /** The day the statement was read on that page (YYYY-MM-DD). */
  checked: string;
  /** The statement, one sentence without a final full stop, per page language. */
  text: Partial<Record<Locale, string>>;
};

/** A claim older than this fails the tests: re-read the page, then update or remove it. */
export const CLAIM_MAX_AGE_DAYS = 365;

const CHECKED = "2026-11-16";

export const CLAIMS: CompetitorClaim[] = [
  {
    id: "canva-dental-templates",
    subject: "canva",
    url: "https://www.canva.com/video-editor/templates/dental/",
    checked: CHECKED,
    text: {
      en: "Canva publishes dental video templates (clinic promotions, care tips, children's dental care) that you open and edit yourself in its video editor; some are marked Pro, the rest are free",
      de: "Canva bietet Video-Vorlagen zum Thema Zahnmedizin an (Praxiswerbung, Pflegetipps, Zahnpflege für Kinder), die man selbst im Video-Editor öffnet und bearbeitet; einige sind als Pro gekennzeichnet, die übrigen kostenlos",
      tr: "Canva, kendi video düzenleyicisinde açıp sizin düzenlediğiniz diş hekimliği video şablonları sunar (klinik tanıtımı, bakım ipuçları, çocuk diş sağlığı); bir kısmı Pro olarak işaretlidir, diğerleri ücretsizdir",
    },
  },
  {
    id: "canva-ai-voice",
    subject: "canva",
    url: "https://www.canva.com/features/ai-voice-generator/",
    checked: CHECKED,
    text: {
      en: "Canva's AI voice generator turns text you type into narration; a selection of voices is free and more come with a paid plan",
      de: "Der KI-Sprachgenerator von Canva macht aus eingetipptem Text eine Sprecherstimme; einige Stimmen sind kostenlos, weitere gibt es mit einem kostenpflichtigen Tarif",
      tr: "Canva'nın yapay zekâ ses oluşturucusu yazdığınız metni seslendirmeye çevirir; bir kısım ses ücretsizdir, daha fazlası ücretli planla gelir",
    },
  },
  {
    id: "canva-auto-captions",
    subject: "canva",
    url: "https://www.canva.com/features/auto-caption/",
    checked: CHECKED,
    text: {
      en: "Canva can generate captions from the speech in a video and lets you edit them",
      de: "Canva kann aus dem Gesprochenen eines Videos Untertitel erzeugen, die man bearbeiten kann",
      tr: "Canva, videodaki konuşmadan altyazı oluşturabilir ve bunları düzenlemenize izin verir",
    },
  },
  {
    id: "canva-plans",
    subject: "canva",
    url: "https://www.canva.com/pricing/",
    checked: CHECKED,
    text: {
      en: "Canva has a free plan and paid Pro, Business and Enterprise plans, with the current price for your country on its pricing page",
      de: "Canva hat einen kostenlosen Tarif und die kostenpflichtigen Tarife Pro, Business und Enterprise; den aktuellen Preis für Ihr Land nennt die Preisseite",
      tr: "Canva'nın ücretsiz bir planı ve ücretli Pro, Business ve Enterprise planları vardır; ülkenize göre güncel fiyat fiyatlandırma sayfasında yer alır",
    },
  },
  {
    id: "webfx-agency-range",
    subject: "webfx",
    url: "https://www.webfx.com/industries/health/dentist/social-media/",
    checked: CHECKED,
    text: {
      en: "WebFX, a US agency, puts the average agency-provided social media plan for dentists at $800 to $4,000 a month, depending on the number of platforms and posts",
      de: "WebFX, eine US-Agentur, beziffert ein durchschnittliches Social-Media-Paket einer Agentur für Zahnarztpraxen auf $800 bis $4,000 im Monat, je nach Zahl der Plattformen und Beiträge",
      tr: "ABD'li bir ajans olan WebFX, diş hekimleri için ajans tarafından yürütülen ortalama bir sosyal medya planını, platform ve paylaşım sayısına göre ayda $800 ile $4,000 arasında gösterir",
    },
  },
  {
    id: "optio-library",
    subject: "optio",
    url: "https://www.optiopublishing.com/dental-videos",
    // Re-read 2026-12-05 for the library comparison: unchanged. The date stays at the first
    // reading so the DE and TR pages quoting it keep their own review dates (as toothflix-series).
    checked: CHECKED,
    text: {
      en: "Optio Dentistry is a library of patient-education videos on treatments such as implants and oral hygiene, made to be played chairside on a tablet or computer and embedded on a practice website, with French and Spanish subtitles",
      de: "Optio Dentistry ist eine Bibliothek von Aufklärungsvideos zu Behandlungen wie Implantaten und Mundhygiene, gedacht für das Abspielen am Behandlungsstuhl auf Tablet oder Computer und für die Praxis-Website, mit französischen und spanischen Untertiteln",
      tr: "Optio Dentistry, implant ve ağız hijyeni gibi tedavileri anlatan bir hasta bilgilendirme videosu kütüphanesidir; koltuk başında tablet ya da bilgisayarda oynatılmak ve klinik web sitesine eklenmek için hazırlanmıştır, Fransızca ve İspanyolca altyazılıdır",
    },
  },
  {
    id: "optio-price",
    subject: "optio",
    url: "https://optiopublishing.com/order",
    // Re-read 2026-12-05 for the library comparison: unchanged. The date stays at the first
    // reading so the DE and TR pages quoting it keep their own review dates (as toothflix-series).
    checked: CHECKED,
    text: {
      en: "Optio's order page lists the Optio Dentistry subscription at $49 a month",
      de: "Die Bestellseite von Optio nennt für das Abonnement von Optio Dentistry $49 im Monat",
      tr: "Optio'nun sipariş sayfası, Optio Dentistry aboneliği için aylık $49 gösterir",
    },
  },
  {
    id: "toothflix-series",
    subject: "toothflix",
    url: "https://www.ada.org/publications/ada-store-products/toothflix",
    // Re-read 2026-12-05: unchanged ($849 / $1,274 on the same page is the English-and-Spanish series).
    // The date stays at the first reading so the pages quoting it keep their own review dates.
    checked: CHECKED,
    text: {
      en: "The American Dental Association sells Toothflix, 2- to 4-minute patient-education videos in English (some with Spanish voice-over), as a one-time purchase that lets a practice play them chairside, embed them on its website or email them; the complete English series is listed at $699 for ADA members and $1,049 retail",
      de: "Die American Dental Association verkauft Toothflix, 2 bis 4 Minuten lange Aufklärungsvideos auf Englisch (teils mit spanischer Tonspur), als Einmalkauf, mit dem eine Praxis sie am Behandlungsstuhl zeigen, auf der Website einbinden oder per E-Mail senden darf; die vollständige englische Serie kostet laut Liste $699 für ADA-Mitglieder und $1,049 regulär",
      tr: "Amerikan Diş Hekimleri Birliği (ADA), 2–4 dakikalık İngilizce (bir kısmı İspanyolca seslendirmeli) hasta bilgilendirme videoları olan Toothflix'i tek seferlik satın alma ile satar; klinik bunları koltuk başında gösterebilir, web sitesine ekleyebilir ya da e-postayla gönderebilir; İngilizce tam seri ADA üyelerine $699, diğer alıcılara $1,049 olarak listelenir",
    },
  },
  // Read on each company's own page on 2026-12-05 for the library comparison (answers-en.ts, kind "vs-library").
  {
    id: "toothflix-terms",
    subject: "toothflix",
    url: "https://www.ada.org/publications/ada-store-products/toothflix",
    checked: "2026-12-05",
    text: {
      en: "The ADA says a Toothflix purchase is one-time with no subscription fees, is valid for one dental office, covers 34 topics in the complete series, and delivers the videos as links to embed on a website, play chairside or email to patients, in English and with Spanish voiceovers",
    },
  },
  {
    id: "spear-library",
    subject: "spear",
    url: "https://www.speareducation.com/patient-education",
    checked: "2026-12-05",
    text: {
      en: "Spear Education says most Spear memberships include its patient education platform, with access to more than 250 videos for chairside use, the lobby, text and email follow-up and website embeds, with Spanish subtitles",
    },
  },
  {
    id: "spear-social",
    subject: "spear",
    url: "https://www.speareducation.com/patient-education",
    checked: "2026-12-05",
    text: {
      en: "Spear's page suggests sharing its lobby videos on a practice's social media channels and adding videos to web pages about specific procedures",
    },
  },
  {
    id: "viewmedica-dental",
    subject: "viewmedica",
    url: "https://viewmedica.com/ondemand-patient-education-videos/see-videos/dental/",
    checked: "2026-12-05",
    text: {
      en: "ViewMedica's dental videos cover conditions, care and management of the teeth, gums and mouth, for a practice website, computer and tablet apps in the office and printable brochures, and the company describes its library as thousands of videos",
    },
  },
  {
    id: "optio-subtitles",
    subject: "optio",
    // Re-read 2026-12-11: the order page now lists only embedding, desktop and tablet apps and the
    // subtitles; the slides and the in-office license are on the Optio Dentistry product page.
    url: "https://www.optiopublishing.com/dental-videos",
    checked: "2026-12-11",
    text: {
      en: "Optio's Optio Dentistry page lists embed codes for a practice website, apps for tablets and computers, chairside consultation slides, English, French and Spanish subtitles and a license to use the videos anywhere in the office",
    },
  },
  // Read on each company's own page on 2026-12-10 (docs/SEO_PLAN.md §17 lists them with what each page says).
  {
    id: "toothflix-en-es",
    subject: "toothflix",
    url: "https://www.ada.org/publications/ada-store-products/toothflix",
    checked: "2026-12-10",
    text: {
      en: "The ADA lists the Toothflix complete series in English and Spanish, all 34 topics, at $849 for ADA members and $1,274 retail, and says its videos feature live actors, animations and voiceovers",
    },
  },
  {
    id: "o360-library",
    subject: "o360",
    url: "https://o360.com/products/patient-education-videos/",
    checked: "2026-12-10",
    text: {
      en: "O360, a website design and marketing company, embeds two established patient education video libraries, one dental and one medical, into the practice websites it builds and places the player on treatment pages; it says the videos are not footage of your practice, that the medical library is a separate subscription with its provider, and that it sends pricing on request",
    },
  },
  {
    id: "o360-social",
    subject: "o360",
    url: "https://o360.com/products/patient-education-videos/",
    checked: "2026-12-10",
    text: {
      en: "O360's page says the same library works alongside ad landing pages, social posts and email follow-ups",
    },
  },
  {
    id: "deardoctor-library",
    subject: "deardoctor",
    url: "https://www.dentalvideos.com/",
    checked: "2026-12-10",
    text: {
      en: "Dear Doctor's dentalvideos.com sells a video library subscription for practice websites with over 70 videos presented by on-screen narrators, including new videos as they are added, and says its team adds the videos to the practice's website",
    },
  },
  {
    id: "heygen-plans",
    subject: "heygen",
    url: "https://www.heygen.com/pricing",
    checked: "2026-12-10",
    text: {
      en: "HeyGen's pricing page lists a $0 plan limited to three watermarked videos a month of up to one minute each, a Creator plan at $29 a month and a Pro plan at $49 a month; the paid plans include a custom video avatar with your own voice and likeness and more than 175 languages and dialects",
      de: "Die Preisseite von HeyGen nennt einen Tarif für $0 mit höchstens drei Videos im Monat mit Wasserzeichen und je bis zu einer Minute, einen Creator-Tarif für $29 im Monat und einen Pro-Tarif für $49 im Monat; die bezahlten Tarife enthalten einen eigenen Video-Avatar mit Ihrer Stimme und Ihrem Aussehen sowie mehr als 175 Sprachen und Dialekte",
      es: "La página de precios de HeyGen indica un plan de $0 limitado a tres vídeos al mes con marca de agua y de hasta un minuto cada uno, un plan Creator de $29 al mes y un plan Pro de $49 al mes; los planes de pago incluyen un avatar de vídeo personalizado con tu propia voz e imagen y más de 175 idiomas y dialectos",
      fr: "La page des tarifs de HeyGen indique une offre à $0 limitée à trois vidéos par mois avec filigrane, d'une minute au plus chacune, une offre Creator à $29 par mois et une offre Pro à $49 par mois ; les offres payantes comprennent un avatar vidéo personnalisé avec votre voix et votre apparence, et plus de 175 langues et dialectes",
      tr: "HeyGen'in fiyat sayfası, ayda en fazla üç filigranlı ve her biri en çok bir dakikalık videoyla sınırlı $0'lık bir plan, aylık $29'lık Creator planı ve aylık $49'lık Pro planı listeler; ücretli planlarda kendi sesiniz ve görünümünüzle özel bir video avatarı ve 175'ten fazla dil ve lehçe bulunur",
      ja: "HeyGen の料金ページには、透かし入りで1本1分以内・月3本までの$0のプラン、月$29のCreatorプラン、月$49のProプランが掲載されており、有料プランには本人の声と姿によるカスタム動画アバターと175以上の言語・方言が含まれる",
      ar: "تعرض صفحة أسعار HeyGen خطة بسعر $0 تقتصر على ثلاثة فيديوهات شهرياً بعلامة مائية لا تتجاوز مدة كل منها دقيقة واحدة، وخطة Creator بسعر $29 شهرياً، وخطة Pro بسعر $49 شهرياً؛ وتشمل الخطط المدفوعة شخصية رقمية (أفاتار) مخصّصة بصوتك وهيئتك وأكثر من 175 لغة ولهجة",
      pl: "Cennik HeyGen podaje plan za $0 ograniczony do trzech filmów miesięcznie ze znakiem wodnym, każdy do jednej minuty, plan Creator za $29 miesięcznie i plan Pro za $49 miesięcznie; płatne plany obejmują własny awatar wideo z Twoim głosem i wizerunkiem oraz ponad 175 języków i dialektów",
    },
  },
  {
    id: "heygen-accuracy",
    subject: "heygen",
    url: "https://www.heygen.com/blog/how-to-create-dental-patient-education-videos",
    checked: "2026-12-10",
    text: {
      en: "HeyGen's own guide to dental patient education videos says its platform renders whatever script it is given, so clinical accuracy stays with the practice's team, and recommends that the dentist watch a preview with the sound on before publishing",
      de: "Der eigene Ratgeber von HeyGen zu zahnmedizinischen Aufklärungsvideos sagt, dass die Plattform jedes Skript so umsetzt, wie es eingegeben wird, die fachliche Richtigkeit also beim Praxisteam bleibt, und empfiehlt, dass die Zahnärztin oder der Zahnarzt vor der Veröffentlichung eine Vorschau mit Ton ansieht",
      es: "La propia guía de HeyGen sobre vídeos educativos dentales dice que su plataforma convierte en vídeo cualquier guion que reciba, de modo que la exactitud clínica queda en manos del equipo de la clínica, y recomienda que el dentista vea una vista previa con sonido antes de publicar",
      fr: "Le guide de HeyGen consacré aux vidéos d'information patient dentaire indique que sa plateforme produit la vidéo à partir de n'importe quel script fourni, si bien que l'exactitude clinique reste du ressort de l'équipe du cabinet, et recommande que le dentiste regarde un aperçu avec le son avant publication",
      tr: "HeyGen'in diş hekimliği hasta bilgilendirme videoları üzerine kendi rehberi, platformun kendisine verilen her metni videoya dönüştürdüğünü, bu yüzden klinik doğruluğun kliniğin ekibinde kaldığını söyler ve yayından önce hekimin önizlemeyi sesli izlemesini önerir",
      ja: "HeyGen 自身による歯科の患者説明動画のガイドは、同社のプラットフォームは渡された台本をそのまま動画にするため臨床的な正確さは医院側の責任であるとし、公開前に歯科医師が音声付きでプレビューを確認するよう勧めている",
      ar: "يقول دليل HeyGen نفسه عن فيديوهات توعية مرضى الأسنان إن منصّته تحوّل أي نص يُعطى لها إلى فيديو، ولذلك تبقى الدقة السريرية مسؤولية فريق العيادة، وينصح بأن يشاهد طبيب الأسنان معاينة بالصوت قبل النشر",
      pl: "Poradnik HeyGen o filmach edukacyjnych dla pacjentów stomatologicznych mówi, że platforma zamienia w film każdy otrzymany scenariusz, więc za poprawność kliniczną odpowiada zespół gabinetu, i zaleca, by lekarz dentysta obejrzał podgląd z dźwiękiem przed publikacją",
    },
  },
  {
    id: "synthesia-ads",
    subject: "synthesia",
    url: "https://www.synthesia.io/legal/acceptable-use-policy",
    checked: "2026-12-10",
    text: {
      en: "Synthesia's acceptable use policy (last updated 19 November 2026) does not allow a stock avatar in promoted, boosted or paid social media advertising without Synthesia's written consent, and a custom avatar needs the consent of the person it portrays",
      de: "Die Nutzungsrichtlinie von Synthesia (Stand 19. November 2026) erlaubt einen Stock-Avatar in gesponserter, hervorgehobener oder bezahlter Social-Media-Werbung nur mit schriftlicher Zustimmung von Synthesia, und ein eigener Avatar braucht die Einwilligung der dargestellten Person",
      es: "La política de uso aceptable de Synthesia (actualizada el 19 de noviembre de 2026) no permite usar un avatar de archivo en publicidad promocionada o pagada en redes sociales sin el consentimiento por escrito de Synthesia, y un avatar personalizado requiere el consentimiento de la persona que representa",
      fr: "La politique d'utilisation acceptable de Synthesia (mise à jour le 19 novembre 2026) n'autorise pas un avatar de catalogue dans une publicité sponsorisée ou payante sur les réseaux sociaux sans l'accord écrit de Synthesia, et un avatar personnalisé exige le consentement de la personne représentée",
      tr: "Synthesia'nın kabul edilebilir kullanım politikası (son güncelleme 19 Kasım 2026), Synthesia'nın yazılı onayı olmadan hazır (stok) bir avatarın sosyal medyada öne çıkarılan, sponsorlu ya da ücretli reklamlarda kullanılmasına izin vermez; özel bir avatar için de canlandırdığı kişinin onayı gerekir",
      ja: "Synthesia の利用ポリシー（Acceptable Use Policy、2026年11月19日更新）は、Synthesia の書面による同意なしにストックアバターをSNSの宣伝・ブースト・有料広告に使うことを認めておらず、カスタムアバターには本人の同意が必要としている",
      ar: "لا تسمح سياسة الاستخدام المقبول لدى Synthesia (آخر تحديث 19 نوفمبر 2026) باستخدام شخصية رقمية جاهزة في إعلانات مموّلة أو مدفوعة على وسائل التواصل دون موافقة خطية من Synthesia، وتتطلب الشخصية الرقمية المخصّصة موافقة الشخص الذي تمثّله",
      pl: "Zasady dopuszczalnego użytkowania Synthesia (aktualizacja z 19 listopada 2026) nie pozwalają używać gotowego awatara w promowanych, podbijanych ani płatnych reklamach w mediach społecznościowych bez pisemnej zgody Synthesia, a własny awatar wymaga zgody osoby, którą przedstawia",
    },
  },
  {
    id: "synthesia-condition",
    subject: "synthesia",
    url: "https://www.synthesia.io/legal/acceptable-use-policy",
    checked: "2026-12-10",
    text: {
      en: "Synthesia's policy also does not allow a stock avatar to be used in a way likely to make viewers think the real actor has a stated medical condition or holds the stated opinions, except on enterprise plans",
      de: "Dieselbe Richtlinie von Synthesia untersagt außerhalb der Enterprise-Tarife, einen Stock-Avatar so einzusetzen, dass Zuschauer annehmen, der echte Darsteller habe eine genannte Erkrankung oder teile die geäußerten Ansichten",
      es: "La misma política de Synthesia no permite, salvo en planes Enterprise, usar un avatar de archivo de forma que el público pueda creer que el actor real tiene una enfermedad mencionada o comparte las opiniones expresadas",
      fr: "La même politique de Synthesia interdit, hors offres Enterprise, d'utiliser un avatar de catalogue d'une manière qui laisserait croire que l'acteur réel a une maladie mentionnée ou partage les opinions exprimées",
      tr: "Synthesia'nın aynı politikası, Enterprise planlar dışında, hazır bir avatarın izleyiciye gerçek oyuncunun belirtilen bir hastalığı olduğunu ya da belirtilen görüşleri paylaştığını düşündürecek şekilde kullanılmasına izin vermez",
      ja: "Synthesia の同ポリシーは、エンタープライズプランを除き、実在の出演者が特定の病気を持つ、または示された意見を持つと視聴者に思わせるようなストックアバターの使い方を認めていない",
      ar: "ولا تسمح السياسة نفسها لدى Synthesia، إلا في خطط المؤسسات، باستخدام شخصية رقمية جاهزة بطريقة توحي للمشاهد بأن الممثل الحقيقي مصاب بحالة مرضية مذكورة أو يتبنّى الآراء المعروضة",
      pl: "Te same zasady Synthesia nie pozwalają, poza planami Enterprise, używać gotowego awatara tak, by widzowie uznali, że prawdziwy aktor ma wskazaną chorobę lub podziela przedstawione poglądy",
    },
  },
];

const AS_OF: Partial<Record<Locale, (date: string) => string>> = {
  en: (d) => `as of ${d}`,
  de: (d) => `Stand ${d.split("-").reverse().join(".")}`,
  tr: (d) => `${d.split("-").reverse().join(".")} itibarıyla`,
  es: (d) => `a ${d.split("-").reverse().join("/")}`,
  fr: (d) => `au ${d.split("-").reverse().join("/")}`,
  ja: (d) => `${d}時点`,
  ar: (d) => `بتاريخ ${d.split("-").reverse().join(".")}`,
  pl: (d) => `stan na ${d.split("-").reverse().join(".")}`,
};

/** The host shown as the link label ("canva.com"). */
export function claimHost(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
}

export function findClaim(id: string): CompetitorClaim {
  const c = CLAIMS.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown competitor claim: ${id}`);
  return c;
}

/** "… ([canva.com, as of 2026-11-16](https://www.canva.com/…))": the claim with its source and date, in the page's language. */
export function claimText(c: CompetitorClaim, locale: Locale): string {
  const text = c.text[locale];
  const asOf = AS_OF[locale];
  if (!text || !asOf) throw new Error(`Claim ${c.id} has no ${locale} text`);
  return `${text} ([${claimHost(c.url)}, ${asOf(c.checked)}](${c.url}))`;
}

/** Shorthand for page files: claim("canva-plans", "en"). */
export function claim(id: string, locale: Locale): string {
  return claimText(findClaim(id), locale);
}

/** Every claim that appears (rendered) in a piece of text. */
export function claimsIn(text: string, locale: Locale): CompetitorClaim[] {
  return CLAIMS.filter((c) => c.text[locale] && text.includes(claimText(c, locale)));
}

/** Whether a piece of text names a subject (as a word). */
export function namesSubject(text: string, subject: ClaimSubject): boolean {
  return [subject.name, ...(subject.aliases ?? [])].some((n) => new RegExp(`(^|[^\\p{L}])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[^\\p{L}])`, "u").test(text));
}

/**
 * The page as JSON with every rendered claim taken out: what remains must not
 * carry money (the price tests run on this).
 */
export function withoutClaims(json: string, locale: Locale): string {
  let out = json;
  for (const c of CLAIMS) {
    if (!c.text[locale]) continue;
    out = out.split(JSON.stringify(claimText(c, locale)).slice(1, -1)).join(" ");
  }
  return out;
}
