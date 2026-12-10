import type { Locale } from "../dentvideo";
import type { GuideCategory } from "./types";

/**
 * Interface words for the guide pages, the guides index and the About page.
 * Independent of the landing copy, so either can change without the other.
 */
export type GuideUi = {
  guides: string;
  about: string;
  index: { title: string; description: string; h1: string; lead: string };
  categories: Record<GuideCategory, string>;
  breadcrumbGuides: string;
  onThisPage: string;
  updated: string;
  /** Who wrote and reviews the page (no personal credentials: a team at Bulsu Labs). */
  byline: string;
  /** "Last reviewed": the date the facts and sources were last checked. */
  lastReviewed: string;
  readingTime: (minutes: number) => string;
  sources: string;
  sourcesNote: string;
  notLegalAdvice: string;
  faq: string;
  related: string;
  allGuides: string;
  cta: { title: string; text: string; button: string; more: string };
};

export const GUIDE_UI: Record<Locale, GuideUi> = {
  en: {
    guides: "Guides",
    about: "About",
    index: {
      // At most 60 characters with the brand, like every guide title (it was 64).
      title: "Dentist guides: social media, video and ad rules · DentVideo",
      description:
        "Practical guides for dentists: what to post on Instagram and TikTok, how to film patient-education videos and what health-advertising rules allow.",
      h1: "Guides for dental clinics",
      lead: "Practical, hedged and sourced: what to post, how to film it in five minutes, and which advertising rules to check before you publish.",
    },
    categories: { rules: "Advertising rules and consent", ideas: "What to post", video: "Patient-education videos", tools: "Agency, freelancer or software", treatments: "By treatment" },
    breadcrumbGuides: "Guides",
    onThisPage: "On this page",
    updated: "Updated",
    byline: "By the DentVideo editorial team, Bulsu Labs",
    lastReviewed: "Last reviewed",
    readingTime: (m) => `${m} min read`,
    sources: "Sources and official texts",
    sourcesNote: "Rules change. Check the current text with your regulator or professional body before you rely on it.",
    notLegalAdvice: "General information, not legal advice.",
    faq: "Questions",
    related: "Related guides",
    allGuides: "All guides",
    cta: {
      title: "A week of patient-education videos, software-checked before you see them",
      text: "DentVideo writes, narrates and captions five short videos a week in your language and colors, software-checks each one for clinical accuracy and advertising rules, and waits for your approval. See a live preview with your own logo and colors before you pay.",
      button: "See your preview",
      more: "How DentVideo works",
    },
  },
  de: {
    guides: "Ratgeber",
    about: "Über DentVideo",
    index: {
      title: "Zahnarzt-Ratgeber: Social Media, Videos, Werbung · DentVideo",
      description:
        "Ratgeber für Zahnarztpraxen: was Sie auf Instagram posten, wie Sie Aufklärungsvideos drehen und was HWG und Berufsordnung in DACH erlauben.",
      h1: "Ratgeber für Zahnarztpraxen",
      lead: "Praktisch, vorsichtig formuliert und mit Quellen: was Sie posten, wie Sie es in fünf Minuten drehen und welche Werberegeln Sie vorher prüfen sollten.",
    },
    categories: { rules: "Werberecht und Einwilligung", ideas: "Was posten?", video: "Aufklärungsvideos", tools: "Agentur, Freelancer oder Software", treatments: "Nach Behandlung" },
    breadcrumbGuides: "Ratgeber",
    onThisPage: "Auf dieser Seite",
    updated: "Aktualisiert",
    byline: "Von der DentVideo-Redaktion, Bulsu Labs",
    lastReviewed: "Zuletzt geprüft",
    readingTime: (m) => `${m} Min. Lesezeit`,
    sources: "Quellen und amtliche Texte",
    sourcesNote: "Regeln ändern sich. Prüfen Sie den aktuellen Wortlaut bei Ihrer Kammer oder Behörde, bevor Sie sich darauf stützen.",
    notLegalAdvice: "Allgemeine Information, keine Rechtsberatung.",
    faq: "Häufige Fragen",
    related: "Weitere Ratgeber",
    allGuides: "Alle Ratgeber",
    cta: {
      title: "Eine Woche Aufklärungsvideos, softwaregestützt geprüft, bevor Sie sie sehen",
      text: "DentVideo schreibt, vertont und untertitelt fünf kurze Videos pro Woche in Ihrer Sprache und Ihren Farben, prüft jedes softwaregestützt auf fachliche Richtigkeit und Werberecht und wartet auf Ihre Freigabe. Sehen Sie vor der Zahlung eine Live-Vorschau mit Ihrem Logo und Ihren Farben.",
      button: "Ihre Vorschau ansehen",
      more: "So funktioniert DentVideo",
    },
  },
  es: {
    guides: "Guías",
    about: "Sobre DentVideo",
    index: {
      title: "Guías para dentistas: redes, vídeos y publicidad · DentVideo",
      description:
        "Guías para dentistas: qué publicar en Instagram y TikTok, cómo grabar vídeos para pacientes y qué permite la normativa de publicidad sanitaria en España.",
      h1: "Guías para clínicas dentales",
      lead: "Prácticas, prudentes y con fuentes: qué publicar, cómo grabarlo en cinco minutos y qué normas de publicidad revisar antes de publicar.",
    },
    categories: { rules: "Publicidad sanitaria y consentimiento", ideas: "Qué publicar", video: "Vídeos educativos", tools: "Agencia, freelance o herramienta", treatments: "Por tratamiento" },
    breadcrumbGuides: "Guías",
    onThisPage: "En esta página",
    updated: "Actualizado",
    byline: "Por el equipo editorial de DentVideo, Bulsu Labs",
    lastReviewed: "Última revisión",
    readingTime: (m) => `${m} min de lectura`,
    sources: "Fuentes y textos oficiales",
    sourcesNote: "Las normas cambian. Comprueba el texto vigente con tu colegio o la autoridad sanitaria antes de basarte en él.",
    notLegalAdvice: "Información general, no asesoramiento jurídico.",
    faq: "Preguntas frecuentes",
    related: "Guías relacionadas",
    allGuides: "Todas las guías",
    cta: {
      title: "Una semana de vídeos educativos, revisados por software antes de que los veas",
      text: "DentVideo escribe, pone voz y subtitula cinco vídeos cortos a la semana en tu idioma y tus colores, revisa cada uno con software en precisión clínica y normas de publicidad y espera tu aprobación. Antes de pagar, ves una vista previa en directo con tu logo y tus colores.",
      button: "Ver tu vista previa",
      more: "Cómo funciona DentVideo",
    },
  },
  tr: {
    guides: "Rehberler",
    about: "DentVideo hakkında",
    index: {
      title: "Diş kliniği sosyal medya ve reklam kuralları · DentVideo",
      description:
        "Diş hekimleri için rehberler: reklam yasağı ve cezaları, öncesi-sonrası onamı, Instagram'da ne paylaşılır, hasta bilgilendirme videosu nasıl hazırlanır.",
      h1: "Diş klinikleri için rehberler",
      lead: "Ne paylaşacağınızı, beş dakikada nasıl çekeceğinizi ve yayımlamadan önce hangi tanıtım kurallarına bakmanız gerektiğini kaynaklarıyla anlatan rehberler.",
    },
    categories: { rules: "Tanıtım kuralları ve onam", ideas: "Ne paylaşmalı", video: "Hasta bilgilendirme videoları", tools: "Ajans, serbest çalışan ya da yazılım", treatments: "Tedaviye göre" },
    breadcrumbGuides: "Rehberler",
    onThisPage: "Bu sayfada",
    updated: "Güncellendi",
    byline: "DentVideo editör ekibi, Bulsu Labs",
    lastReviewed: "Son kontrol",
    readingTime: (m) => `${m} dk okuma`,
    sources: "Kaynaklar ve resmî metinler",
    sourcesNote: "Kurallar değişir. Güvenmeden önce güncel metni Resmî Gazete'den, meslek odanızdan ya da il sağlık müdürlüğünden kontrol edin.",
    notLegalAdvice: "Genel bilgidir, hukuki danışmanlık değildir.",
    faq: "Sık sorulan sorular",
    related: "İlgili rehberler",
    allGuides: "Tüm rehberler",
    cta: {
      title: "Her hafta beş hasta bilgilendirme videosu, size gelmeden yazılımla kontrol edilir",
      text: "DentVideo, haftada beş kısa videoyu sizin dilinizde ve renklerinizde yazar, seslendirir ve altyazılar. Her birini klinik doğruluk ve tanıtım kurallarına göre yazılımla denetler, sonra onayınıza sunar. Ödeme yapmadan önce logonuz ve renklerinizle canlı önizlemeyi görün.",
      button: "Önizlemenizi görün",
      more: "DentVideo nasıl çalışır",
    },
  },
  fr: {
    guides: "Guides",
    about: "À propos de DentVideo",
    index: {
      title: "Guides pour dentistes : réseaux, vidéos, règles · DentVideo",
      description:
        "Guides pour chirurgiens-dentistes : quoi publier sur Instagram et TikTok, comment tourner des vidéos patient et ce que permet le code de déontologie.",
      h1: "Guides pour cabinets dentaires",
      lead: "Pratiques, prudents et sourcés : quoi publier, comment le tourner en cinq minutes et quelles règles de communication vérifier avant de publier.",
    },
    categories: { rules: "Règles de communication et consentement", ideas: "Quoi publier", video: "Vidéos d'information patient", tools: "Agence, freelance ou outil", treatments: "Par traitement" },
    breadcrumbGuides: "Guides",
    onThisPage: "Sur cette page",
    updated: "Mis à jour",
    byline: "Par l’équipe éditoriale de DentVideo, Bulsu Labs",
    lastReviewed: "Dernière vérification",
    readingTime: (m) => `${m} min de lecture`,
    sources: "Sources et textes officiels",
    sourcesNote: "Les règles évoluent. Vérifiez le texte en vigueur auprès de votre conseil de l'Ordre avant de vous y fier.",
    notLegalAdvice: "Information générale, pas un conseil juridique.",
    faq: "Questions fréquentes",
    related: "Guides associés",
    allGuides: "Tous les guides",
    cta: {
      title: "Une semaine de vidéos d'information patient, vérifiées par logiciel avant que vous les voyiez",
      text: "DentVideo rédige, met en voix et sous-titre cinq vidéos courtes par semaine dans votre langue et vos couleurs, vérifie chacune par logiciel pour l'exactitude clinique et les règles de communication, puis attend votre validation. Voyez un aperçu en direct à votre logo et vos couleurs avant de payer.",
      button: "Voir votre aperçu",
      more: "Comment fonctionne DentVideo",
    },
  },
  ja: {
    guides: "ガイド",
    about: "DentVideoについて",
    index: {
      title: "歯科医院のSNS発信と医療広告の実践ガイド · DentVideo",
      description: "歯科医院向けの実践ガイド：InstagramやTikTokで何を投稿するか、院内の承認手順、医療広告ガイドラインで気をつけたいことを、公式の出典つきで解説します。",
      h1: "歯科医院のためのガイド",
      lead: "実践的で、慎重に、出典とともに。何を投稿するか、院内でどう確認するか、公開前に確認したい広告のルールをまとめています。",
    },
    categories: { rules: "広告のルールと同意", ideas: "投稿のテーマ", video: "患者さん向けの説明動画", tools: "代理店、フリーランス、ソフトウェア", treatments: "治療別" },
    breadcrumbGuides: "ガイド",
    onThisPage: "このページの内容",
    updated: "更新日",
    byline: "DentVideo編集部（Bulsu Labs）",
    lastReviewed: "最終確認日",
    readingTime: (m) => `約${m}分で読めます`,
    sources: "出典と公的な資料",
    sourcesNote: "ルールは変わることがあります。参考にする前に、最新の内容を厚生労働省や管轄の保健所でご確認ください。",
    notLegalAdvice: "一般的な情報であり、法的助言ではありません。",
    faq: "よくあるご質問",
    related: "関連するガイド",
    allGuides: "すべてのガイド",
    cta: {
      title: "1週間分の患者さん向け動画を、ご覧になる前にソフトウェアでチェック済みで",
      text: "DentVideoは、医院の言語とカラーで短い動画を毎週5本、台本からナレーション、字幕まで仕上げ、臨床的な正確性と広告表現をソフトウェアでチェックしたうえで、院長先生の承認をお待ちします。お支払いの前に、医院のロゴとカラーでライブプレビューをご覧いただけます。",
      button: "自院のプレビューを見る",
      more: "DentVideoのしくみ",
    },
  },
  ar: {
    guides: "أدلة",
    about: "عن DentVideo",
    index: {
      title: "أدلة لعيادات الأسنان: التواصل وضوابط الإعلان · DentVideo",
      description: "أدلة عملية لعيادات الأسنان: ماذا تنشرون على إنستغرام وتيك توك وسناب شات، وكيف تعتمدون المنشورات، وما الذي تسمح به ضوابط الإعلان الصحي في الخليج.",
      h1: "أدلة لعيادات الأسنان",
      lead: "عملية وحذرة وموثّقة المصادر: ماذا تنشرون، وكيف تعتمدونه داخل العيادة، وأي ضوابط إعلانية تراجعونها قبل النشر.",
    },
    categories: { rules: "ضوابط الإعلان والموافقة", ideas: "ماذا ننشر", video: "فيديوهات توعوية للمرضى", tools: "وكالة أم مستقل أم برنامج", treatments: "حسب العلاج" },
    breadcrumbGuides: "أدلة",
    onThisPage: "في هذه الصفحة",
    updated: "آخر تحديث",
    byline: "فريق تحرير DentVideo، Bulsu Labs",
    lastReviewed: "آخر مراجعة",
    readingTime: (m) => `مدة القراءة: ${m} د`,
    sources: "المصادر والنصوص الرسمية",
    sourcesNote: "تتغيّر الضوابط. تحقّقوا من النص الساري لدى الجهة الصحية المختصة قبل الاعتماد عليه.",
    notLegalAdvice: "معلومات عامة، وليست استشارة قانونية.",
    faq: "أسئلة شائعة",
    related: "أدلة ذات صلة",
    allGuides: "كل الأدلة",
    cta: {
      title: "أسبوع من الفيديوهات التوعوية، تُراجَع آلياً قبل أن تصلكم",
      text: "يكتب DentVideo خمسة فيديوهات قصيرة أسبوعياً بلغتكم وألوانكم، ويسجّلها صوتياً ويضيف إليها النص، ويراجع كلاً منها آلياً للدقة السريرية وضوابط الإعلان، ثم ينتظر اعتمادكم. شاهدوا معاينة حية بشعاركم وألوانكم قبل الدفع.",
      button: "شاهدوا معاينة عيادتكم",
      more: "كيف يعمل DentVideo",
    },
  },
  pl: {
    guides: "Poradniki",
    about: "O DentVideo",
    index: {
      title: "Poradniki dla gabinetów: social media i reklama · DentVideo",
      description: "Poradniki dla lekarzy dentystów: co publikować na Instagramie, Facebooku i TikToku, jak akceptować posty i na co pozwala Kodeks Etyki Lekarskiej.",
      h1: "Poradniki dla gabinetów stomatologicznych",
      lead: "Praktycznie, ostrożnie i ze źródłami: co publikować, jak zorganizować akceptację w gabinecie i jakie zasady reklamy sprawdzić przed publikacją.",
    },
    categories: { rules: "Zasady reklamy i zgody", ideas: "Co publikować", video: "Filmy edukacyjne dla pacjentów", tools: "Agencja, freelancer czy oprogramowanie", treatments: "Według zabiegu" },
    breadcrumbGuides: "Poradniki",
    onThisPage: "Na tej stronie",
    updated: "Aktualizacja",
    byline: "Redakcja DentVideo, Bulsu Labs",
    lastReviewed: "Ostatnia weryfikacja",
    readingTime: (m) => `${m} min czytania`,
    sources: "Źródła i teksty urzędowe",
    sourcesNote: "Przepisy się zmieniają. Przed skorzystaniem z nich warto sprawdzić aktualny tekst w okręgowej izbie lekarskiej.",
    notLegalAdvice: "Informacja ogólna, nie porada prawna.",
    faq: "Częste pytania",
    related: "Powiązane poradniki",
    allGuides: "Wszystkie poradniki",
    cta: {
      title: "Tydzień filmów edukacyjnych, sprawdzonych przez oprogramowanie, zanim Państwo je zobaczą",
      text: "DentVideo pisze, nagrywa z lektorem i opatruje napisami pięć krótkich filmów tygodniowo w Państwa języku i kolorach, sprawdza każdy oprogramowaniem pod kątem poprawności klinicznej i zasad reklamy, a potem czeka na Państwa akceptację. Podgląd na żywo z logo i kolorami gabinetu zobaczą Państwo przed płatnością.",
      button: "Pokaż mój podgląd",
      more: "Jak działa DentVideo",
    },
  },
};

export const GUIDES_INDEX_PATH: Record<Locale, string> = {
  en: "/dentvideo/guides",
  de: "/dentvideo/de/guides",
  es: "/dentvideo/es/guides",
  tr: "/dentvideo/tr/guides",
  fr: "/dentvideo/fr/guides",
  ja: "/dentvideo/ja/guides",
  ar: "/dentvideo/ar/guides",
  pl: "/dentvideo/pl/guides",
};

export const ABOUT_PATH: Record<Locale, string> = {
  en: "/dentvideo/about",
  de: "/dentvideo/de/about",
  es: "/dentvideo/es/about",
  tr: "/dentvideo/tr/about",
  fr: "/dentvideo/fr/about",
  ja: "/dentvideo/ja/about",
  ar: "/dentvideo/ar/about",
  pl: "/dentvideo/pl/about",
};

/** The sample-video showcase (/examples), per language (in-app paths). Small, so the header, footer and landing can link to it. */
export const EXAMPLES_PATH: Record<Locale, string> = {
  en: "/dentvideo/examples",
  de: "/dentvideo/de/examples",
  es: "/dentvideo/es/examples",
  tr: "/dentvideo/tr/examples",
  fr: "/dentvideo/fr/examples",
  ja: "/dentvideo/ja/examples",
  ar: "/dentvideo/ar/examples",
  pl: "/dentvideo/pl/examples",
};

/** Where the checker lives, per language (in-app paths; dvHref/dvUrl make them public). Small, so the header and footer can link to it. */
export const CHECKER_PATH: Record<Locale, string> = {
  en: "/dentvideo/ad-checker",
  de: "/dentvideo/de/ad-checker",
  es: "/dentvideo/es/ad-checker",
  tr: "/dentvideo/tr/ad-checker",
  fr: "/dentvideo/fr/ad-checker",
  ja: "/dentvideo/ja/ad-checker",
  ar: "/dentvideo/ar/ad-checker",
  pl: "/dentvideo/pl/ad-checker",
};

