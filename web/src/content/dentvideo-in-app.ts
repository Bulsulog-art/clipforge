import type { Locale } from "./dentvideo-locales";
import type { InAppBrowser } from "@/lib/dentvid/in-app-browser";

/**
 * What the save / share buttons say inside Instagram's, Facebook's,
 * Messenger's or TikTok's own browser (lib/dentvid/in-app-browser), where a
 * video cannot be saved: open this page in Safari or Chrome. `{app}` is the
 * app's name; the iOS line names the "…" menu those apps put top right, the
 * Android one the "⋮" menu.
 */
export type InAppText = {
  title: string;
  body: string;
  ios: string;
  android: string;
  copyLink: string;
  copied: string;
  copyFailed: string;
};

export const IN_APP_NAMES: Record<InAppBrowser, string> = { instagram: "Instagram", facebook: "Facebook", messenger: "Messenger", tiktok: "TikTok" };

const en: InAppText = {
  title: "Open this page in Safari or Chrome to save the video",
  body: "{app}'s built-in browser cannot save videos, so nothing was downloaded.",
  ios: "Tap ••• at the top right, then “Open in browser”. Or copy the link and paste it into Safari.",
  android: "Tap ⋮ at the top right, then “Open in browser”. Or copy the link and paste it into Chrome.",
  copyLink: "Copy link",
  copied: "Link copied",
  copyFailed: "Could not copy. Press and hold the address to copy it.",
};

const de: InAppText = {
  title: "Öffnen Sie diese Seite in Safari oder Chrome, um das Video zu speichern",
  body: "Der eingebaute Browser von {app} kann keine Videos speichern, daher wurde nichts heruntergeladen.",
  ios: "Tippen Sie oben rechts auf ••• und dann auf „Im Browser öffnen“. Oder kopieren Sie den Link und fügen Sie ihn in Safari ein.",
  android: "Tippen Sie oben rechts auf ⋮ und dann auf „Im Browser öffnen“. Oder kopieren Sie den Link und fügen Sie ihn in Chrome ein.",
  copyLink: "Link kopieren",
  copied: "Link kopiert",
  copyFailed: "Kopieren nicht möglich. Halten Sie die Adresse gedrückt, um sie zu kopieren.",
};

const es: InAppText = {
  title: "Abre esta página en Safari o Chrome para guardar el vídeo",
  body: "El navegador integrado de {app} no puede guardar vídeos, así que no se ha descargado nada.",
  ios: "Toca ••• arriba a la derecha y luego «Abrir en el navegador». O copia el enlace y pégalo en Safari.",
  android: "Toca ⋮ arriba a la derecha y luego «Abrir en el navegador». O copia el enlace y pégalo en Chrome.",
  copyLink: "Copiar enlace",
  copied: "Enlace copiado",
  copyFailed: "No se pudo copiar. Mantén pulsada la dirección para copiarla.",
};

const fr: InAppText = {
  title: "Ouvrez cette page dans Safari ou Chrome pour enregistrer la vidéo",
  body: "Le navigateur intégré à l'application {app} ne peut pas enregistrer de vidéos : rien n'a été téléchargé.",
  ios: "Touchez ••• en haut à droite, puis « Ouvrir dans le navigateur ». Ou copiez le lien et collez-le dans Safari.",
  android: "Touchez ⋮ en haut à droite, puis « Ouvrir dans le navigateur ». Ou copiez le lien et collez-le dans Chrome.",
  copyLink: "Copier le lien",
  copied: "Lien copié",
  copyFailed: "Copie impossible. Appuyez longuement sur l'adresse pour la copier.",
};

const tr: InAppText = {
  title: "Videoyu kaydetmek için bu sayfayı Safari veya Chrome'da açın",
  body: "{app} uygulamasının içindeki tarayıcı video kaydedemiyor, bu yüzden hiçbir şey indirilmedi.",
  ios: "Sağ üstteki ••• simgesine, ardından “Tarayıcıda aç” seçeneğine dokunun. Ya da bağlantıyı kopyalayıp Safari'ye yapıştırın.",
  android: "Sağ üstteki ⋮ simgesine, ardından “Tarayıcıda aç” seçeneğine dokunun. Ya da bağlantıyı kopyalayıp Chrome'a yapıştırın.",
  copyLink: "Bağlantıyı kopyala",
  copied: "Bağlantı kopyalandı",
  copyFailed: "Kopyalanamadı. Adrese basılı tutarak kopyalayabilirsiniz.",
};

const ja: InAppText = {
  title: "動画を保存するには、このページをSafariまたはChromeで開いてください",
  body: "{app}のアプリ内ブラウザでは動画を保存できないため、ダウンロードされていません。",
  ios: "右上の「•••」をタップし、「ブラウザで開く」を選んでください。またはリンクをコピーしてSafariに貼り付けてください。",
  android: "右上の「⋮」をタップし、「ブラウザで開く」を選んでください。またはリンクをコピーしてChromeに貼り付けてください。",
  copyLink: "リンクをコピー",
  copied: "リンクをコピーしました",
  copyFailed: "コピーできませんでした。アドレスを長押ししてコピーしてください。",
};

const ar: InAppText = {
  title: "افتحوا هذه الصفحة في Safari أو Chrome لحفظ الفيديو",
  body: "المتصفح المدمج في {app} لا يستطيع حفظ مقاطع الفيديو، لذلك لم يُنزَّل أي شيء.",
  ios: "اضغطوا على ••• في الأعلى ثم «فتح في المتصفح». أو انسخوا الرابط والصقوه في Safari.",
  android: "اضغطوا على ⋮ في الأعلى ثم «فتح في المتصفح». أو انسخوا الرابط والصقوه في Chrome.",
  copyLink: "نسخ الرابط",
  copied: "تم نسخ الرابط",
  copyFailed: "تعذّر النسخ. اضغطوا مطولاً على العنوان لنسخه.",
};

const pl: InAppText = {
  title: "Aby zapisać film, prosimy otworzyć tę stronę w Safari lub Chrome",
  body: "Wbudowana przeglądarka aplikacji {app} nie zapisuje filmów, więc nic nie zostało pobrane.",
  ios: "Prosimy stuknąć ••• w prawym górnym rogu, a potem „Otwórz w przeglądarce”. Można też skopiować link i wkleić go w Safari.",
  android: "Prosimy stuknąć ⋮ w prawym górnym rogu, a potem „Otwórz w przeglądarce”. Można też skopiować link i wkleić go w Chrome.",
  copyLink: "Kopiuj link",
  copied: "Link skopiowany",
  copyFailed: "Nie udało się skopiować. Prosimy przytrzymać adres, aby go skopiować.",
};

export const IN_APP_TEXT: Record<Locale, InAppText> = { en, de, es, fr, tr, ja, ar, pl };

export function inAppText(locale: string | null | undefined): InAppText {
  return IN_APP_TEXT[(locale ?? "en") as Locale] ?? en;
}
