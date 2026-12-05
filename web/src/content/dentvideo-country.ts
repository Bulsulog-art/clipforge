import type { Locale } from "./dentvideo-locales";

/**
 * The clinic's country field (components/dentvid/clinic-form): the empty
 * choice a clinic outside the list starts with, and the line under the field
 * that says what the country decides — the advertising rules its scripts are
 * checked against and the currency it pays in. `{country}` is the country's
 * name, `{currency}` "USD", "EUR" or "TL".
 */
export type CountryText = {
  /** The select's empty first option. */
  choose: string;
  /** Under the empty field: why it matters, and what to do when the country is not listed. */
  prompt: string;
  /** A country with its own rules in the reviewer (lib/dentvid/rule-countries). */
  rules: string;
  /** Any other country: the general rules only. */
  generalRules: string;
  currency: string;
};

export const COUNTRY_TEXT: Record<Locale, CountryText> = {
  en: {
    choose: "Choose your clinic's country",
    prompt: "It sets the advertising rules your scripts are checked against and the currency you pay in. Not listed? Write to hello@dentvideo.com.",
    rules: "Scripts are checked against the health-advertising rules of this country ({country}).",
    generalRules: "Scripts are checked against general health-advertising rules; there is no specific set for this country ({country}).",
    currency: "You pay in {currency}.",
  },
  de: {
    choose: "Land Ihrer Praxis wählen",
    prompt: "Davon hängen die Werberegeln ab, nach denen Ihre Skripte geprüft werden, und die Währung, in der Sie zahlen. Nicht dabei? Schreiben Sie an hello@dentvideo.com.",
    rules: "Skripte werden nach den Regeln für Gesundheitswerbung in diesem Land geprüft ({country}).",
    generalRules: "Skripte werden nach allgemeinen Regeln für Gesundheitswerbung geprüft; für dieses Land ({country}) gibt es keine eigenen.",
    currency: "Sie zahlen in {currency}.",
  },
  es: {
    choose: "Elige el país de tu clínica",
    prompt: "De él dependen las normas de publicidad con las que se revisan tus guiones y la moneda en la que pagas. ¿No aparece? Escribe a hello@dentvideo.com.",
    rules: "Los guiones se revisan con las normas de publicidad sanitaria de este país ({country}).",
    generalRules: "Los guiones se revisan con normas generales de publicidad sanitaria; no hay normas propias para este país ({country}).",
    currency: "Pagas en {currency}.",
  },
  fr: {
    choose: "Choisissez le pays de votre cabinet",
    prompt: "Il détermine les règles publicitaires appliquées à vos scripts et la devise dans laquelle vous payez. Absent de la liste ? Écrivez à hello@dentvideo.com.",
    rules: "Les scripts sont vérifiés selon les règles de publicité santé de ce pays : {country}.",
    generalRules: "Les scripts sont vérifiés selon des règles générales de publicité santé (pas de règles propres à ce pays : {country}).",
    currency: "Vous payez en {currency}.",
  },
  tr: {
    choose: "Kliniğinizin ülkesini seçin",
    prompt: "Senaryolarınızın hangi tanıtım kurallarına göre denetleneceğini ve hangi para biriminde ödeyeceğinizi belirler. Listede yok mu? hello@dentvideo.com adresine yazın.",
    rules: "Senaryolar şu ülkenin sağlık tanıtım kurallarına göre denetlenir: {country}.",
    generalRules: "Senaryolar genel sağlık tanıtım kurallarına göre denetlenir (bu ülkeye özel kural seti yok: {country}).",
    currency: "Ödeme para birimi: {currency}.",
  },
  ja: {
    choose: "医院の所在国を選択してください",
    prompt: "台本をチェックする広告ルールと、お支払いの通貨が決まります。一覧にない場合は hello@dentvideo.com までご連絡ください。",
    rules: "台本は{country}の医療広告ルールに沿ってチェックされます。",
    generalRules: "台本は一般的な医療広告ルールでチェックされます（{country}固有のルールはありません）。",
    currency: "お支払い通貨：{currency}",
  },
  ar: {
    choose: "اختاروا دولة العيادة",
    prompt: "تحدد قواعد الإعلان التي تُراجَع بها نصوصكم والعملة التي تدفعون بها. دولتكم غير موجودة؟ راسلونا على hello@dentvideo.com.",
    rules: "تُراجَع النصوص وفق قواعد الإعلان الصحي في: {country}.",
    generalRules: "تُراجَع النصوص وفق القواعد العامة للإعلان الصحي (لا توجد قواعد خاصة بـ {country}).",
    currency: "تدفعون بعملة {currency}.",
  },
  pl: {
    choose: "Wybierz kraj gabinetu",
    prompt: "Od niego zależą zasady reklamy, według których sprawdzamy scenariusze, i waluta płatności. Nie ma go na liście? Prosimy napisać na hello@dentvideo.com.",
    rules: "Scenariusze są sprawdzane według zasad reklamy usług medycznych w kraju: {country}.",
    generalRules: "Scenariusze są sprawdzane według ogólnych zasad reklamy usług medycznych (bez osobnych zasad dla kraju {country}).",
    currency: "Płacą Państwo w {currency}.",
  },
};
