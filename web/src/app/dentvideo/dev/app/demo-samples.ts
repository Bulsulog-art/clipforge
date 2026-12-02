import type { Locale } from "@/content/dentvideo";
import { SAMPLE_VIDEOS } from "@/content/dentvideo-samples";

/**
 * What the dev app's demo week shows. These screens become the landing's app
 * shots (web/public/dentvideo/landing/<locale>/*.webp), so they show approved
 * photos only (KM-86).
 *
 *  - DEMO_SAMPLES: the language's real sample videos (mp4 + poster) whose every
 *    photo is approved. scripts/dentvideo-backgrounds/sample-photos.json records
 *    what each published sample shows, and worker audit.test.ts checks this
 *    list against it. Each card carries the sample's own topic, paired by slug:
 *    titles paired by position put one video under another's title (KM-82
 *    class, independent review of 2026-12-02).
 *  - EXTRA_TOPICS: the rest of the week, other topics with an approved photo
 *    that fits each as the thumbnail and the English demo video behind it.
 */
export const DEMO_SAMPLES: Record<Locale, readonly string[]> = {
  en: ["proper-brushing-technique", "whitening-myths-debunked"],
  de: ["bleaching-zahnschmelz", "kinder-zahnarztangst"],
  es: ["limpieza-dental", "cuidado-encias", "primer-diente"],
  fr: ["detartrage", "blanchiment-email", "gencives-qui-saignent"],
  tr: ["dis-tasi-temizligi", "beyazlatma-hassasiyet", "implant-asamalari"],
  ja: ["ha-ga-nuketa-mama"],
  ar: ["qahwa-baad-altabyid"],
  pl: ["wybielanie-przed-slubem", "pierwsza-wizyta-dziecka"],
};

export const EXTRA_TOPICS: Record<Locale, readonly { title: string; photo: string }[]> = {
  en: [
    { title: "What happens at a check-up", photo: "clinic-01" },
    { title: "Bleeding gums: when to come in", photo: "hygiene-13" },
    { title: "Caring for clear aligners", photo: "aligners-02" },
  ],
  de: [
    { title: "Was bei der Kontrolle passiert", photo: "clinic-01" },
    { title: "Zahnfleischbluten: wann zu uns?", photo: "hygiene-13" },
    { title: "Richtig Zähne putzen", photo: "hygiene-01" },
  ],
  es: [
    { title: "Qué pasa en una revisión", photo: "clinic-01" },
    { title: "Cuidar tus alineadores", photo: "aligners-02" },
  ],
  fr: [
    { title: "Ce qui se passe au contrôle", photo: "clinic-01" },
    { title: "Entretenir ses aligneurs", photo: "aligners-02" },
  ],
  tr: [
    { title: "Kontrolde neler oluyor?", photo: "clinic-01" },
    { title: "Diş eti kanaması: ne zaman gelmeli?", photo: "hygiene-13" },
  ],
  ja: [
    { title: "定期検診で行うこと", photo: "clinic-01" },
    { title: "正しい歯みがきの方法", photo: "hygiene-13" },
    { title: "子どもの仕上げみがき", photo: "kids-01" },
    { title: "歯ぐきからの出血", photo: "hygiene-26" },
  ],
  ar: [
    { title: "ماذا يحدث في الفحص الدوري؟", photo: "clinic-01" },
    { title: "الطريقة الصحيحة للتفريش", photo: "hygiene-13" },
    { title: "تفريش أسنان الأطفال", photo: "kids-01" },
    { title: "نزيف اللثة", photo: "hygiene-26" },
  ],
  pl: [
    { title: "Co dzieje się na przeglądzie", photo: "clinic-01" },
    { title: "Jak dobrze szczotkować zęby", photo: "hygiene-13" },
    { title: "Krwawienie dziąseł", photo: "hygiene-26" },
  ],
};

/** The English sample that plays behind an extra topic's card. */
export const DEMO_FALLBACK_VIDEO = "proper-brushing-technique";

export type DemoTopic = { title: string; videoUrl: string; thumbUrl: string };

/** The week's five topics: the language's approved samples first, each under its own topic, then the extra topics. */
export function demoWeek(locale: Locale): DemoTopic[] {
  const own = SAMPLE_VIDEOS[locale] ?? [];
  const samples = DEMO_SAMPLES[locale].map((slug) => ({
    title: own.find((v) => v.slug === slug)?.topic ?? slug,
    videoUrl: `/dentvideo/samples/${locale}/${slug}.mp4`,
    thumbUrl: `/dentvideo/samples/${locale}/${slug}.jpg`,
  }));
  const extras = EXTRA_TOPICS[locale].map((t) => ({
    title: t.title,
    videoUrl: `/dentvideo/samples/en/${DEMO_FALLBACK_VIDEO}.mp4`,
    thumbUrl: `/dentvideo/backgrounds/${t.photo}.jpg`,
  }));
  return [...samples, ...extras].slice(0, 5);
}
