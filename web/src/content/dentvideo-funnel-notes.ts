import type { Locale } from "./dentvideo-locales";

/**
 * Two funnel notes, kept out of dentvideo-app.ts so the sign-up page (which
 * ships that file whole) does not carry them: they are read only by the live
 * preview player and the wizard's plan step, both loaded later.
 */

/**
 * Under the wizard's preview when a service the clinic listed has no sample
 * in its language yet (e.g. "Implants" in English). It says the weekly videos
 * still cover it — true: videos are made about the services the clinic lists
 * (clinic form: "Videos are only ever made about these").
 */
export const NO_SAMPLE: Readonly<Record<Locale, string>> = {
  en: "Your weekly videos are made about the services you list, {services} included. This preview has no sample on it in this language yet, so it shows other topics.",
  de: "Ihre wöchentlichen Videos entstehen zu den Leistungen, die Sie angeben, auch zu {services}. Diese Vorschau hat dazu in dieser Sprache noch kein Beispiel und zeigt daher andere Themen.",
  es: "Tus vídeos semanales tratan los servicios que indicas, también {services}. Esta vista previa aún no tiene un ejemplo sobre ello en este idioma, así que muestra otros temas.",
  tr: "Haftalık videolarınız yazdığınız hizmetler hakkında hazırlanır, {services} de dahil. Bu önizlemede bu dilde henüz o konuda bir örnek yok, bu yüzden başka konular gösteriliyor.",
  fr: "Vos vidéos de la semaine portent sur les soins que vous indiquez, {services} compris. Cet aperçu n'a pas encore d'exemple sur ce sujet dans cette langue : il montre donc d'autres sujets.",
  ja: "毎週の動画は、ご入力いただいた診療内容（{services}を含む）について作られます。このプレビューにはこの言語でのサンプルがまだないため、別のテーマを表示しています。",
  ar: "تُصنع فيديوهاتكم الأسبوعية عن الخدمات التي تذكرونها، ومنها {services}. لا تحتوي هذه المعاينة بعدُ على مثال عنها بهذه اللغة، لذلك تعرض مواضيع أخرى.",
  pl: "Cotygodniowe filmy powstają o usługach, które Państwo podają, także o {services}. Ten podgląd nie ma jeszcze przykładu na ten temat w tym języku, dlatego pokazuje inne tematy.",
};

/**
 * Over the plan step's code card once the clinic pressed "Choose …" before
 * confirming its address: checkout opens by itself after the code
 * (lib/dentvid/checkout-resume). {plan} is the plan's name.
 */
export const PLAN_AFTER_CODE: Readonly<Record<Locale, string>> = {
  en: "Confirm your email below and checkout for {plan} opens right after.",
  de: "Bestätigen Sie unten Ihre E-Mail-Adresse, dann öffnet sich die Zahlung für {plan} direkt.",
  es: "Confirma tu correo aquí abajo y el pago de {plan} se abrirá justo después.",
  tr: "Aşağıda e-postanızı onaylayın; {plan} için ödeme sayfası hemen ardından açılır.",
  fr: "Confirmez votre e-mail ci-dessous : le paiement de {plan} s'ouvre juste après.",
  ja: "下でメールアドレスを確認すると、すぐに{plan}のお支払い画面が開きます。",
  ar: "أكّدوا بريدكم الإلكتروني أدناه، وستُفتح صفحة الدفع لخطة {plan} مباشرةً بعد ذلك.",
  pl: "Proszę potwierdzić adres e-mail poniżej, a płatność za plan {plan} otworzy się od razu.",
};

/** The table's entry for `language`, English for a language the site does not speak (it, pt). */
export function funnelNote(table: Readonly<Record<Locale, string>>, language: string | undefined): string {
  return (table as Record<string, string>)[language ?? ""] ?? table.en;
}
