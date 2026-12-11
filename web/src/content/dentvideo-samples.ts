import type { Locale } from "./dentvideo";
import type { HeroLoop } from "@/lib/dentvid/hero-loop";

/**
 * The sample week on each landing: real output of the DentVideo pipeline
 * (worker/src/dental/cli.ts --render) for a fictional demo clinic that
 * writes in that landing's language, unedited apart from compression.
 * Files live in public/dentvideo/samples/<locale>/<slug>.{mp4,jpg}.
 *
 * `name` is the video's on-screen hook, verbatim; `seconds` its length.
 * The first entry is the hero video.
 *
 * Every landing shows its own language's videos, never another language's.
 */
export type SampleVideo = {
  slug: string;
  name: string;
  seconds: number;
  /**
   * The first entry, and any sample an ad can ask for as the hero: how the hero phone loops it, muted — from the hook
   * (the poster's frame), over the dark gradient scene (measured: mean luma
   * of the frame well under the video's own), back before the closing fade
   * (lib/dentvid/hero-loop.ts).
   */
  hero?: HeroLoop;
  /**
   * The topic in a few words, in the landing's language: the sample's label on
   * the landing and the "example week" chips. Not the hook (that is `name`).
   */
  topic: string;
  /**
   * Rendered by the older text-only template (no imagery, quieter narration).
   * Shown after the current-style samples, and never in the hero while the
   * week has a current one. Drop the flag when the file is re-rendered.
   */
  legacy?: true;
  /**
   * Where the demo clinic's name sits in the frame, for the "Your clinic" plate a paid visit sees over the hero
   * (hero-name.tsx ClinicBadgeOverlay). Unset: the older look's square logo plate, top right. "pill": the clinical
   * look (worker/src/remotion/clinical, #363), a white pill top left at 7.6 % / 13.2 % of the frame, 4.2 % high,
   * whose right edge (the demo name's length) is `right` % of the width, measured on the rendered file.
   */
  plate?: { kind: "pill"; right: number };
};
export type SampleWeek = readonly [SampleVideo, SampleVideo, SampleVideo];

export const SAMPLE_VIDEOS: Partial<Record<Locale, SampleWeek>> = {
  // Demo Dental Studio (US)
  en: [
    { slug: "whitening-myths-debunked", name: "Worried whitening might wear down enamel?", seconds: 25, hero: { start: 0.9, skip: [] }, topic: "Whitening and enamel", plate: { kind: "pill", right: 50.6 } },
    // These two can be the hero too, for a visitor from the ad that showed them (lib/dentvid/hero-ad-sample). The
    // 2026-12-09 renders have no dark scene (worker/src/remotion/fixtures/en-samples-2026-12-09/luma-5fps.json).
    { slug: "caring-for-clear-aligners", name: "Do your aligners start smelling off by evening?", seconds: 22, hero: { start: 0.9, skip: [] }, topic: "Caring for clear aligners", plate: { kind: "pill", right: 50.7 } },
    { slug: "proper-brushing-technique", name: "Ever feel your brush misses the same spot?", seconds: 27, hero: { start: 0.9, skip: [] }, topic: "Brushing technique", plate: { kind: "pill", right: 50.6 } },
  ],
  // Demo Zahnarztpraxis (DE), Sie
  de: [
    { slug: "bleaching-zahnschmelz", name: "Bleaching heißt nicht gleich schwacher Zahnschmelz.", seconds: 28, hero: { start: 0.9, skip: [[7.2, 10.8]] }, topic: "Bleaching und Zahnschmelz" },
    { slug: "aligner-verfaerbung", name: "Kaffee macht Aligner schneller gelb als gedacht.", seconds: 28, topic: "Verfärbungen bei Alignern" },
    { slug: "kinder-zahnarztangst", name: "Ihr Kind spürt Ihre Nervosität sofort.", seconds: 30, topic: "Kinder mit Zahnarztangst" },
  ],
  // Clínica Dental Demo (ES), tú
  es: [
    { slug: "limpieza-dental", name: "Ese sarro junto a la encía…", seconds: 24, hero: { start: 0.9, skip: [[4.3, 7.6]] }, topic: "Limpieza dental profesional" },
    { slug: "primer-diente", name: "Asoma el primer diente… ¿ya lo cepillas?", seconds: 24, topic: "El primer diente" },
    { slug: "cuidado-encias", name: "Tus encías tratadas también necesitan cepillo.", seconds: 28, topic: "Cuidado de las encías" },
  ],
  // Demo Diş Kliniği (TR), siz
  tr: [
    { slug: "implant-asamalari", name: "İmplant yapıldı ama diş hemen hazır olmaz.", seconds: 30, hero: { start: 0.9, skip: [] }, topic: "İmplant aşamaları", plate: { kind: "pill", right: 44.6 } },
    { slug: "dis-tasi-temizligi", name: "Diş eti kanaması bazen diş taşıyla başlar.", seconds: 26, topic: "Diş taşı temizliği" },
    { slug: "beyazlatma-hassasiyet", name: "Beyazlatmadan sonra gelen o diş sızısı…", seconds: 24, topic: "Beyazlatma ve hassasiyet" },
  ],
  // Cabinet Dentaire Démo (FR), vous
  fr: [
    { slug: "gencives-qui-saignent", name: "Ce saignement quand vous vous brossez les dents…", seconds: 27, hero: { start: 0.9, skip: [[10.4, 14.5]] }, topic: "Gencives qui saignent" },
    { slug: "blanchiment-email", name: "Le blanchiment fragilise vraiment l’émail ?", seconds: 27, topic: "Blanchiment et émail" },
    { slug: "detartrage", name: "Vous brossez bien, mais le tartre reste.", seconds: 21, topic: "Le détartrage" },
  ],
  // デモ歯科クリニック (Tokyo), です・ます
  ja: [
    { slug: "tsumetai-mono-de-shimiru", name: "冷たい水だけしみます", seconds: 34, hero: { start: 0.9, skip: [[3.1, 8.0]] }, topic: "冷たいものがしみる" },
    { slug: "mouthpiece-shokuji", name: "おやつのたびに外します？", seconds: 32, topic: "マウスピースと食事" },
    { slug: "ha-ga-nuketa-mama", name: "1本ないまま噛んでいます", seconds: 31, topic: "歯を失ったままにしない" },
  ],
  // عيادة ديمو لطب الأسنان (Dubai), formal plural
  ar: [
    { slug: "qahwa-baad-altabyid", name: "بعد التبييض، القهوة من أول يوم؟", seconds: 37, hero: { start: 0.9, skip: [[3.2, 8.3]] }, topic: "القهوة بعد التبييض" },
    { slug: "nazif-allitha", name: "إذا نزل دم، تكملون أم توقفون؟", seconds: 34, topic: "نزيف اللثة" },
    { slug: "tafrish-qawi", name: "تضغطون بالفرشاة؟ الحساسية قد تبدأ هكذا.", seconds: 37, topic: "التفريش بقوة والحساسية" },
  ],
  // Gabinet Stomatologiczny Demo (Kraków), Państwo
  pl: [
    { slug: "wybielanie-przed-slubem", name: "Biały uśmiech na ślub? Termin ma znaczenie.", seconds: 24, hero: { start: 0.9, skip: [[6.6, 9.3]] }, topic: "Wybielanie przed ważnym dniem" },
    { slug: "bol-po-lodach", name: "Ten ząb kłuje przy lodach?", seconds: 31, topic: "Nadwrażliwość na zimno" },
    { slug: "pierwsza-wizyta-dziecka", name: "Przed wizytą mówią Państwo „nie bój się”?", seconds: 32, topic: "Pierwsza wizyta dziecka" },
  ],
};

/** The sample week for a landing, if that language has one. */
export function samplesFor(locale: Locale): SampleWeek | undefined {
  return SAMPLE_VIDEOS[locale];
}

/**
 * The landing's order: current-style samples first, the older text-only ones
 * after them (stable otherwise). The first one is the hero video.
 */
export function landingSamples(locale: Locale): SampleVideo[] {
  const week = SAMPLE_VIDEOS[locale];
  if (!week) return [];
  return [...week.filter((v) => !v.legacy), ...week.filter((v) => v.legacy)];
}

export function sampleSrc(locale: Locale, slug: string, ext: "mp4" | "jpg"): string {
  return `/dentvideo/samples/${locale}/${slug}.${ext}`;
}
