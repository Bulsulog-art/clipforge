import type { Locale } from "./dentvideo-locales";
import type { LogoProblem, PreparedLogo } from "@/lib/dentvid/logo-prepare";
import type { LogoQuality } from "@/remotion/logo-normalise";

/**
 * What a clinic is told about the logo it just chose (lib/dentvid/logo-prepare.ts),
 * in its own language. Small on purpose: the landing's "try it with your logo"
 * loads it only once a file is chosen, together with the preparation code.
 */
export type LogoText = {
  /** While the file is decoded and cleaned. */
  reading: string;
  /** {mb}: the limit. */
  tooBig: string;
  heic: string;
  notImage: string;
  unreadable: string;
  /** The logo pipeline changed what is drawn (remotion/logo-normalise.ts). */
  cleaned: string;
  /** One line per fix. */
  fixBackground: string;
  fixSign: string;
  fixBadge: string;
  fixTrim: string;
  fixPlate: string;
  /** The before/after captions and the way back. */
  before: string;
  after: string;
  useOriginal: string;
  useCleaned: string;
  /** {score}: 0–100. */
  score: string;
  /** The hint for each grade. */
  great: string;
  good: string;
  fair: string;
  poor: string;
  /** The most important reason, when there is one. */
  photo: string;
  /** A background the logo brings (an illustration, a gradient, a photo) left as it is: said as a fact, never as a fault of the design. */
  busy: string;
  blurry: string;
  lowContrast: string;
  lowRes: string;
  /** {w}×{h}: the file's size in pixels. */
  small: string;
  animated: string;
  /** The live preview could not load: a button to try again. */
  retry: string;
};

export const LOGO_TEXT: Record<Locale, LogoText> = {
  en: {
    reading: "Reading your logo…",
    tooBig: "This file is larger than {mb} MB. Please choose a smaller logo file.",
    heic: "This is an iPhone photo format (HEIC) that this browser cannot open. Please choose a PNG or JPG version of your logo.",
    notImage: "This file is not an image. Please choose your logo as PNG, JPG, WebP or SVG.",
    unreadable: "This image could not be opened; the file may be damaged. Please try another copy of your logo.",
    small: "This logo is small ({w}×{h} px). A larger file will look sharper in your videos.",
    animated: "This is an animated image: the videos use its first frame.",
    cleaned: "We cleaned up your logo for the videos.",
    fixBackground: "Background removed.",
    fixSign: "Cropped to your sign.",
    fixBadge: "Shown as a neat badge.",
    fixTrim: "Empty margins trimmed.",
    fixPlate: "Placed on a plate so it stays readable on every frame.",
    before: "Before",
    after: "In your videos",
    useOriginal: "Use my original file",
    useCleaned: "Use the cleaned-up logo",
    score: "Logo quality: {score}/100",
    great: "Looks great: sharp and easy to read.",
    good: "Looks good in your videos.",
    fair: "Usable in your videos.",
    poor: "Usable, but it will not look its best.",
    photo: "This looks like a photo. A logo file (PNG or SVG) will look much cleaner.",
    busy: "Your logo comes with its own background, so the videos show it as a card, just as it is. If you have a version on a transparent background (PNG or SVG), it can sit directly on the video.",
    blurry: "The logo looks a little blurry. The original file from your designer will look sharper.",
    lowContrast: "Some parts of the logo are hard to see on any background.",
    lowRes: "A larger file (at least 500 px wide) will look sharper.",
    retry: "Try again",
  },
  de: {
    reading: "Ihr Logo wird gelesen…",
    tooBig: "Diese Datei ist größer als {mb} MB. Bitte wählen Sie eine kleinere Logodatei.",
    heic: "Das ist ein iPhone-Fotoformat (HEIC), das dieser Browser nicht öffnen kann. Bitte wählen Sie Ihr Logo als PNG oder JPG.",
    notImage: "Diese Datei ist kein Bild. Bitte wählen Sie Ihr Logo als PNG, JPG, WebP oder SVG.",
    unreadable: "Dieses Bild ließ sich nicht öffnen, die Datei ist vielleicht beschädigt. Bitte versuchen Sie eine andere Kopie Ihres Logos.",
    small: "Dieses Logo ist klein ({w}×{h} px). Eine größere Datei wirkt in Ihren Videos schärfer.",
    animated: "Das ist ein animiertes Bild: In den Videos erscheint sein erstes Bild.",
    cleaned: "Wir haben Ihr Logo für die Videos aufbereitet.",
    fixBackground: "Hintergrund entfernt.",
    fixSign: "Auf Ihr Schild zugeschnitten.",
    fixBadge: "Als saubere Kachel dargestellt.",
    fixTrim: "Leere Ränder entfernt.",
    fixPlate: "Auf eine Fläche gesetzt, damit es auf jedem Bild lesbar bleibt.",
    before: "Vorher",
    after: "In Ihren Videos",
    useOriginal: "Meine Originaldatei verwenden",
    useCleaned: "Aufbereitetes Logo verwenden",
    score: "Logo-Qualität: {score}/100",
    great: "Sieht sehr gut aus: scharf und gut lesbar.",
    good: "Sieht in Ihren Videos gut aus.",
    fair: "In Ihren Videos verwendbar.",
    poor: "Verwendbar, aber nicht in bester Qualität.",
    photo: "Das sieht nach einem Foto aus. Eine Logodatei (PNG oder SVG) wirkt deutlich sauberer.",
    busy: "Ihr Logo hat einen eigenen Hintergrund, daher zeigen die Videos es als Karte, genau so, wie es ist. Wenn Sie eine Version mit transparentem Hintergrund (PNG oder SVG) haben, kann sie direkt im Video stehen.",
    blurry: "Das Logo wirkt etwas unscharf. Die Originaldatei Ihres Designers wirkt schärfer.",
    lowContrast: "Manche Teile des Logos sind auf keinem Hintergrund gut zu sehen.",
    lowRes: "Eine größere Datei (mindestens 500 px breit) wirkt schärfer.",
    retry: "Erneut versuchen",
  },
  es: {
    reading: "Leyendo tu logo…",
    tooBig: "Este archivo pesa más de {mb} MB. Elige un archivo de logo más pequeño.",
    heic: "Es un formato de foto de iPhone (HEIC) que este navegador no puede abrir. Elige tu logo en PNG o JPG.",
    notImage: "Este archivo no es una imagen. Elige tu logo en PNG, JPG, WebP o SVG.",
    unreadable: "No pudimos abrir esta imagen; puede que el archivo esté dañado. Prueba con otra copia de tu logo.",
    small: "Este logo es pequeño ({w}×{h} px). Un archivo más grande se verá más nítido en tus vídeos.",
    animated: "Es una imagen animada: los vídeos usan su primer fotograma.",
    cleaned: "Hemos preparado tu logo para los vídeos.",
    fixBackground: "Fondo eliminado.",
    fixSign: "Recortado a tu letrero.",
    fixBadge: "Mostrado como una insignia limpia.",
    fixTrim: "Márgenes vacíos recortados.",
    fixPlate: "Colocado sobre una placa para que se lea bien en cada fotograma.",
    before: "Antes",
    after: "En tus vídeos",
    useOriginal: "Usar mi archivo original",
    useCleaned: "Usar el logo preparado",
    score: "Calidad del logo: {score}/100",
    great: "Se ve genial: nítido y fácil de leer.",
    good: "Se ve bien en tus vídeos.",
    fair: "Se puede usar en tus vídeos.",
    poor: "Se puede usar, pero no se verá en su mejor versión.",
    photo: "Parece una foto. Un archivo de logo (PNG o SVG) se verá mucho más limpio.",
    busy: "Tu logo tiene su propio fondo, así que los vídeos lo muestran como una tarjeta, tal cual. Si tienes una versión con fondo transparente (PNG o SVG), puede ir directamente sobre el vídeo.",
    blurry: "El logo se ve algo borroso. El archivo original de tu diseñador se verá más nítido.",
    lowContrast: "Algunas partes del logo se ven mal sobre cualquier fondo.",
    lowRes: "Un archivo más grande (de al menos 500 px de ancho) se verá más nítido.",
    retry: "Reintentar",
  },
  tr: {
    reading: "Logonuz okunuyor…",
    tooBig: "Bu dosya {mb} MB'tan büyük. Lütfen daha küçük bir logo dosyası seçin.",
    heic: "Bu, bu tarayıcının açamadığı bir iPhone fotoğraf biçimi (HEIC). Lütfen logonuzun PNG veya JPG halini seçin.",
    notImage: "Bu dosya bir görsel değil. Lütfen logonuzu PNG, JPG, WebP veya SVG olarak seçin.",
    unreadable: "Bu görsel açılamadı, dosya bozuk olabilir. Lütfen logonuzun başka bir kopyasını deneyin.",
    small: "Bu logo küçük ({w}×{h} px). Daha büyük bir dosya videolarınızda daha net görünür.",
    animated: "Bu hareketli bir görsel: videolarda ilk karesi kullanılır.",
    cleaned: "Logonuzu videolar için düzenledik.",
    fixBackground: "Arka plan kaldırıldı.",
    fixSign: "Tabelanıza göre kırpıldı.",
    fixBadge: "Düzgün bir rozet olarak gösteriliyor.",
    fixTrim: "Boş kenarlar kırpıldı.",
    fixPlate: "Her karede okunabilsin diye bir zemin üzerine yerleştirildi.",
    before: "Önce",
    after: "Videolarınızda",
    useOriginal: "Orijinal dosyamı kullan",
    useCleaned: "Düzenlenmiş logoyu kullan",
    score: "Logo kalitesi: {score}/100",
    great: "Harika görünüyor: net ve kolay okunuyor.",
    good: "Videolarınızda iyi görünüyor.",
    fair: "Videolarınızda kullanılabilir.",
    poor: "Kullanılabilir, ancak en iyi hâlinde görünmeyecek.",
    photo: "Bu bir fotoğraf gibi görünüyor. Bir logo dosyası (PNG veya SVG) çok daha temiz görünür.",
    busy: "Logonuz kendi arka planıyla geliyor, bu yüzden videolarda olduğu gibi bir kart olarak görünür. Şeffaf arka planlı bir sürümünüz (PNG veya SVG) varsa, doğrudan videonun üzerine yerleşebilir.",
    blurry: "Logo biraz bulanık görünüyor. Tasarımcınızdan alacağınız orijinal dosya daha net görünür.",
    lowContrast: "Logonun bazı kısımları hiçbir arka planda iyi seçilmiyor.",
    lowRes: "Daha büyük bir dosya (en az 500 px genişliğinde) daha net görünür.",
    retry: "Tekrar dene",
  },
  fr: {
    reading: "Lecture de votre logo…",
    tooBig: "Ce fichier dépasse {mb} Mo. Merci de choisir un fichier de logo plus léger.",
    heic: "C'est un format photo d'iPhone (HEIC) que ce navigateur ne sait pas ouvrir. Merci de choisir votre logo en PNG ou JPG.",
    notImage: "Ce fichier n'est pas une image. Merci de choisir votre logo en PNG, JPG, WebP ou SVG.",
    unreadable: "Cette image n'a pas pu être ouverte ; le fichier est peut-être abîmé. Essayez une autre copie de votre logo.",
    small: "Ce logo est petit ({w}×{h} px). Un fichier plus grand sera plus net dans vos vidéos.",
    animated: "C'est une image animée : les vidéos utilisent sa première image.",
    cleaned: "Nous avons préparé votre logo pour les vidéos.",
    fixBackground: "Fond retiré.",
    fixSign: "Recadré sur votre enseigne.",
    fixBadge: "Présenté sous forme de pastille soignée.",
    fixTrim: "Marges vides supprimées.",
    fixPlate: "Placé sur un fond uni pour rester lisible sur chaque image.",
    before: "Avant",
    after: "Dans vos vidéos",
    useOriginal: "Utiliser mon fichier d'origine",
    useCleaned: "Utiliser le logo préparé",
    score: "Qualité du logo : {score}/100",
    great: "Excellent rendu : net et facile à lire.",
    good: "Bon rendu dans vos vidéos.",
    fair: "Utilisable dans vos vidéos.",
    poor: "Utilisable, mais il ne sera pas à son meilleur.",
    photo: "Cela ressemble à une photo. Un fichier de logo (PNG ou SVG) sera bien plus net.",
    busy: "Votre logo a son propre arrière-plan : les vidéos le montrent comme une carte, tel quel. Si vous avez une version sur fond transparent (PNG ou SVG), elle peut se placer directement sur la vidéo.",
    blurry: "Le logo paraît un peu flou. Le fichier d'origine de votre graphiste sera plus net.",
    lowContrast: "Certaines parties du logo se voient mal sur n'importe quel fond.",
    lowRes: "Un fichier plus grand (au moins 500 px de large) sera plus net.",
    retry: "Réessayer",
  },
  ja: {
    reading: "ロゴを読み込んでいます…",
    tooBig: "このファイルは{mb}MBを超えています。もっと小さいロゴファイルを選んでください。",
    heic: "このブラウザでは開けないiPhoneの写真形式（HEIC）です。PNGまたはJPGのロゴを選んでください。",
    notImage: "このファイルは画像ではありません。PNG・JPG・WebP・SVGのロゴを選んでください。",
    unreadable: "この画像を開けませんでした。ファイルが壊れている可能性があります。別のロゴファイルをお試しください。",
    small: "このロゴは小さめです（{w}×{h} px）。大きいファイルのほうが動画で鮮明に見えます。",
    animated: "アニメーション画像のため、動画では最初のコマを使います。",
    cleaned: "動画用にロゴを整えました。",
    fixBackground: "背景を取り除きました。",
    fixSign: "看板の部分を切り抜きました。",
    fixBadge: "きれいなバッジとして表示します。",
    fixTrim: "周りの余白を切り詰めました。",
    fixPlate: "どの場面でも読みやすいよう、プレートの上に配置しました。",
    before: "元の画像",
    after: "動画での表示",
    useOriginal: "元のファイルを使う",
    useCleaned: "整えたロゴを使う",
    score: "ロゴの品質：{score}/100",
    great: "とてもきれいです。くっきりして読みやすいロゴです。",
    good: "動画できれいに表示されます。",
    fair: "動画で使用できます。",
    poor: "使用できますが、本来の見栄えにはなりません。",
    photo: "写真のようです。ロゴのファイル（PNGまたはSVG）のほうがずっときれいに見えます。",
    busy: "ロゴには独自の背景があるため、動画ではそのままカードとして表示されます。透明な背景のファイル（PNGまたはSVG）があれば、動画の上に直接配置できます。",
    blurry: "ロゴが少しぼやけています。デザイナーから受け取った元のファイルのほうが鮮明です。",
    lowContrast: "ロゴの一部が、どの背景の上でも見えにくくなっています。",
    lowRes: "大きいファイル（幅500px以上）のほうが鮮明に見えます。",
    retry: "もう一度試す",
  },
  ar: {
    reading: "جارٍ قراءة شعارك…",
    tooBig: "حجم هذا الملف أكبر من {mb} ميغابايت. يُرجى اختيار ملف شعار أصغر.",
    heic: "هذه صيغة صور من iPhone (HEIC) لا يستطيع هذا المتصفح فتحها. يُرجى اختيار شعارك بصيغة PNG أو JPG.",
    notImage: "هذا الملف ليس صورة. يُرجى اختيار شعارك بصيغة PNG أو JPG أو WebP أو SVG.",
    unreadable: "تعذّر فتح هذه الصورة، وقد يكون الملف تالفًا. يُرجى تجربة نسخة أخرى من شعارك.",
    small: "هذا الشعار صغير ({w}×{h} بكسل). سيبدو الملف الأكبر أوضح في فيديوهاتك.",
    animated: "هذه صورة متحركة: تستخدم الفيديوهات إطارها الأول.",
    cleaned: "جهّزنا شعارك للفيديوهات.",
    fixBackground: "أُزيلت الخلفية.",
    fixSign: "اقتُصّت الصورة على لافتتك.",
    fixBadge: "يُعرض كشارة أنيقة.",
    fixTrim: "أُزيلت الهوامش الفارغة.",
    fixPlate: "وُضع على لوحة ليبقى مقروءًا في كل لقطة.",
    before: "قبل",
    after: "في فيديوهاتك",
    useOriginal: "استخدام ملفي الأصلي",
    useCleaned: "استخدام الشعار المُجهَّز",
    score: "جودة الشعار: {score}/100",
    great: "يبدو رائعًا: واضح وسهل القراءة.",
    good: "يبدو جيدًا في فيديوهاتك.",
    fair: "صالح للاستخدام في فيديوهاتك.",
    poor: "صالح للاستخدام، لكنه لن يظهر بأفضل شكل.",
    photo: "يبدو أن هذه صورة فوتوغرافية. سيبدو ملف الشعار (PNG أو SVG) أنظف بكثير.",
    busy: "يأتي شعارك بخلفيته الخاصة، لذلك تعرضه الفيديوهات كبطاقة كما هو. إذا كانت لديك نسخة بخلفية شفافة (PNG أو SVG)، فيمكن وضعها مباشرة على الفيديو.",
    blurry: "يبدو الشعار ضبابيًا قليلًا. سيبدو الملف الأصلي من المصمم أوضح.",
    lowContrast: "بعض أجزاء الشعار يصعب رؤيتها على أي خلفية.",
    lowRes: "سيبدو الملف الأكبر (بعرض 500 بكسل على الأقل) أوضح.",
    retry: "إعادة المحاولة",
  },
  pl: {
    reading: "Wczytujemy logo…",
    tooBig: "Ten plik jest większy niż {mb} MB. Prosimy wybrać mniejszy plik z logo.",
    heic: "To format zdjęć z iPhone'a (HEIC), którego ta przeglądarka nie otworzy. Prosimy wybrać logo w PNG lub JPG.",
    notImage: "Ten plik nie jest obrazem. Prosimy wybrać logo w formacie PNG, JPG, WebP lub SVG.",
    unreadable: "Nie udało się otworzyć tego obrazu, plik może być uszkodzony. Prosimy spróbować innej kopii logo.",
    small: "To logo jest małe ({w}×{h} px). Większy plik będzie ostrzejszy w filmach.",
    animated: "To animowany obraz: w filmach użyta jest jego pierwsza klatka.",
    cleaned: "Przygotowaliśmy logo do filmów.",
    fixBackground: "Usunięto tło.",
    fixSign: "Przycięto do szyldu.",
    fixBadge: "Pokazane jako schludna plakietka.",
    fixTrim: "Przycięto puste marginesy.",
    fixPlate: "Umieszczone na podkładzie, żeby było czytelne w każdym kadrze.",
    before: "Przed",
    after: "W filmach",
    useOriginal: "Użyj mojego oryginalnego pliku",
    useCleaned: "Użyj przygotowanego logo",
    score: "Jakość logo: {score}/100",
    great: "Wygląda świetnie: ostre i czytelne.",
    good: "Dobrze wygląda w filmach.",
    fair: "Nadaje się do filmów.",
    poor: "Nadaje się, ale nie będzie wyglądać najlepiej.",
    photo: "To wygląda na zdjęcie. Plik z logo (PNG lub SVG) będzie wyglądać dużo czyściej.",
    busy: "Logo ma własne tło, więc filmy pokazują je jako kartę, w takiej postaci. Jeśli masz wersję na przezroczystym tle (PNG lub SVG), może ona stanąć bezpośrednio na filmie.",
    blurry: "Logo jest trochę rozmyte. Oryginalny plik od projektanta będzie ostrzejszy.",
    lowContrast: "Niektóre części logo są słabo widoczne na każdym tle.",
    lowRes: "Większy plik (co najmniej 500 px szerokości) będzie ostrzejszy.",
    retry: "Spróbuj ponownie",
  },
};

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));

/** The refusal message for a logo that cannot be used. */
export function logoProblemText(t: LogoText, problem: LogoProblem, maxMb = 25): string {
  switch (problem) {
    case "too-big":
      return fill(t.tooBig, { mb: maxMb });
    case "heic":
      return t.heic;
    case "not-an-image":
      return t.notImage;
    default:
      return t.unreadable;
  }
}

/** Gentle notes about a logo that was accepted (not errors). */
export function logoNotes(t: LogoText, p: Pick<PreparedLogo, "small" | "animated" | "sourceWidth" | "sourceHeight">): string[] {
  const out: string[] = [];
  if (p.small) out.push(fill(t.small, { w: p.sourceWidth, h: p.sourceHeight }));
  if (p.animated) out.push(t.animated);
  return out;
}

/**
 * The logo's score as the clinic reads it: "Logo quality: 72/100", one hint
 * (the grade, plus the single most useful reason: a photo, then size, then
 * blur, then contrast, then a background the logo brings) and one line per thing that was fixed.
 */
export function logoQualityText(
  t: LogoText,
  q: Pick<LogoQuality, "score" | "grade" | "reasons" | "fixes">,
): { score: string; hint: string; fixes: string[] } {
  const reason = q.reasons.includes("photo")
    ? t.photo
    : q.reasons.includes("tiny") || q.reasons.includes("low-resolution")
      ? t.lowRes
      : q.reasons.includes("blurry")
        ? t.blurry
        : q.reasons.includes("low-contrast")
          ? t.lowContrast
          : q.reasons.includes("busy-background")
            ? t.busy
            : null;
  const hint = [t[q.grade], q.grade === "great" ? null : reason].filter(Boolean).join(" ");
  const fixes: string[] = [];
  if (q.fixes.includes("cropped-to-sign")) fixes.push(t.fixSign);
  if (q.fixes.includes("badge")) fixes.push(t.fixBadge);
  if (q.fixes.includes("background-removed")) fixes.push(t.fixBackground);
  else if (q.fixes.includes("trimmed")) fixes.push(t.fixTrim);
  if (q.fixes.includes("plate")) fixes.push(t.fixPlate);
  return { score: fill(t.score, { score: q.score }), hint, fixes };
}
