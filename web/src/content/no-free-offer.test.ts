import { describe, expect, it } from "vitest";
import { GUIDES, LANDING, LOCALES } from "./dentvideo";
import { ENTITY } from "./guides/entity";
import { GUIDE_UI } from "./guides/ui";
import { SOLUTIONS } from "./solutions";
import { SOLUTION_UI } from "./solutions/ui";
import { HELP } from "./help";
import { CHECKER } from "./dentvideo-checker";
import { EXAMPLES, EXAMPLES_UI } from "./dentvideo-examples";
import { llmsFullTxt, llmsTxt } from "@/lib/dentvid/llms";

/**
 * The owner's honesty rule (CLAUDE.md): no free offers. DentVideo is a paid plan; what a clinic gets
 * before paying is described as what it is ("Preview with your clinic's name, no sign-up needed to
 * see it"), never as "free". Found and fixed 2026-12-10: "see a free preview of your own videos" in
 * eight English guide links, "a free account" / "free and without an account" on the landing in every
 * language (some said it as "costs nothing", "sin pagar", "sans rien payer" …), and "free to create"
 * in llms.txt. no-free-trial.test.ts covers the older free-week wording.
 *
 * Two checks:
 * 1. OFFERS: wording that calls DentVideo's own preview, account or sign-up free, in all 8 languages.
 *    Always wrong, whatever is around it.
 * 2. Every other "free" word (free, kostenlos, gratis, ücretsiz, gratuit, bezpłatny, 無料, مجاني …,
 *    and the "costs nothing" phrasings) must sit in one of the ALLOWED contexts below, each with its
 *    reason. A new use fails until it is reviewed and either reworded or listed here.
 */

const OFFERS: RegExp[] = [
  // en
  /\bfree (live )?preview/i,
  /\bpreview[^.\n"]{0,30}\bfree\b/i,
  /\bfree account/i,
  /free to create/i,
  /\bfree sign-?up/i,
  /\bfree and without an account/i,
  // de
  /kostenlos\w* (Live-)?Vorschau/i,
  /Vorschau[^.\n"]{0,30}kostenlos/i,
  /kostenlos\w* Konto/i,
  /kostenlos und ohne Konto/i,
  // es
  /vista previa gratu/i,
  /cuenta[^.\n"]{0,25}(no cuesta nada|gratis|gratuita)/i,
  /sin pagar y sin crear cuenta/i,
  // tr
  /ücretsiz (canlı )?önizleme/i,
  /önizleme[^.\n"]{0,30}ücretsiz/i,
  /ücretsiz (bir )?hesap/i,
  /videoda ücretsiz/i,
  // fr
  /aperçu gratuit/i,
  /compte[^.\n"]{0,10}(gratuit|sans frais)/i,
  /sans compte et sans rien payer/i,
  // pl
  /(bezpłatn|darmow)\w* (podgląd|kont)/i,
  /nic nie kosztuje/i,
  /bez płacenia/i,
  // ja
  /無料(の)?(プレビュー|アカウント|登録)/,
  /費用のかからない/,
  /料金も登録も不要/,
  // ar
  /معاينة مجانية/,
  /حساب مجاني/,
  /لا يكلّف إنشاؤه/,
  /دون دفع ودون/,
];

/** Any word or phrase that says "free" or "costs nothing", in the 8 languages. */
const FREE_WORD =
  /\bfree\b|kostenl\w*|kostenfrei\w*|\bgratis\b|gratuit\w*|ücretsiz\w*|bezpłatn\w*|darmow\w*|za darmo|無料|無償|مجان\w*|no cuesta nada|sin pagar|sans rien payer|sans frais|nic nie kosztuje|bez płacenia|費用のかからない|料金も.{0,4}不要|دون دفع|لا يكلّف|without paying|costs nothing|at no cost|no charge/gi;

/** Legitimate, non-offer uses. Each is tested against the text around one match (CONTEXT characters either side). */
const ALLOWED: { why: string; re: RegExp }[] = [
  {
    why: "The public ad checker is a tool anyone may use without an account; describing it is not an offer of the product (kept for the owner to decide, see the PR)",
    re: /checker|Werbe-Check|HWG-Check|Check für Zahnarztpraxen|vérificateur|Outil gratuit pour dentistes|comprobador|kontrol aracı|aracımız|aracımıza|aracımızla|aracımızdır|sprawdzark|チェッカー|لفحص الإعلانات/i,
  },
  {
    why: "Advertising rules quoted or explained: free offers/treatment are what the rules restrict (and the checker's bad sample texts)",
    re: /free (offers?|treatment|product|whitening|services?)|risk-free|Free or discounted|offres gratuites|consultation gratuite|Gratisangebote|ücretsiz teklif|ücretsiz tedavi|darmowe oferty|konsultacja za darmo|العروض المجانية|初回無料|割引、キャンペーン、無料|“gratis”/i,
  },
  {
    why: "Third-party facts with a source: Canva's free plan and voices, TikTok's music library, PPL PRS",
    re: /Canva|canva\.com|Ücretsiz plan ya da|Kostenloser Tarif oder|Free plan or a per-person|Einen kostenlosen Einstieg|Ücretsiz bir başlangıç|A free plan exists|pre-cleared and free|no charge to listen/i,
  },
  {
    why: "The guide about free public videos (NIDCR, MedlinePlus, YouTube) and what a practice may legally do with them",
    re: /free[- ](dental|patient|public|Spanish|videos?|waiting room|download|to (link|watch|repost|download))|free-dental-patient-education-videos|free sources|Free to watch|Wartezimmer-TV kostenlos/i,
  },
  {
    why: "'Free' meaning 'without', not a price: royalty-free, pain-free (quoted as a banned claim), free of errors/promises/details",
    re: /royalty-free|pain-free|free of /i,
  },
  {
    why: "DentVideo saying plainly that it has no free plan, trial or library (llms.txt Q&A, the free-videos guide)",
    re: /no free plan or trial|not a free library|Is there a free option\?|Is anything free\?|guides are free to read/i,
  },
  {
    why: "Facts in guides: a free chatbot as a privacy risk, AI labels cost nothing to add",
    re: /free, public version of ChatGPT|ücretsiz bir sohbet robotuna|costs nothing (and keeps|\. On YouTube)|labeling it costs nothing/i,
  },
  {
    why: "French 'sans frais de mise en service' (no setup fee): a plain statement of the price, not a free offer",
    re: /sans frais de mise en service/i,
  },
  {
    why: "Spanish checker tip: post from your own account without paying for reach (advice about ads, not an offer)",
    re: /sin pagar por más alcance/i,
  },
];

const CONTEXT = 90;

function corpus(): Record<string, string> {
  return {
    landing: JSON.stringify(LANDING),
    guides: JSON.stringify(GUIDES),
    "about facts": JSON.stringify(ENTITY),
    "guide interface": JSON.stringify(GUIDE_UI),
    "commercial pages": JSON.stringify(SOLUTIONS),
    "commercial interface": JSON.stringify(SOLUTION_UI),
    help: JSON.stringify(HELP),
    "ad checker": JSON.stringify(CHECKER),
    examples: JSON.stringify(EXAMPLES) + JSON.stringify(EXAMPLES_UI),
    "llms.txt": llmsTxt(),
    "llms-full.txt": llmsFullTxt(),
  };
}

function offersIn(text: string): string[] {
  return OFFERS.flatMap((re) => {
    const m = text.match(re);
    return m ? [`${re} → “${text.slice(Math.max(0, (m.index ?? 0) - 50), (m.index ?? 0) + m[0].length + 50)}”`] : [];
  });
}

function unreviewedIn(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(FREE_WORD)) {
    const at = m.index ?? 0;
    const around = text.slice(Math.max(0, at - CONTEXT), at + m[0].length + CONTEXT);
    if (!ALLOWED.some((a) => a.re.test(around))) out.push(`“${m[0]}” in “${around}”`);
  }
  return out;
}

describe("no free-offer wording in marketing copy", () => {
  it("the scanner catches the wording removed on 2026-12-10", () => {
    for (const old of [
      "You can [see a free preview of your own videos](start:) before choosing a plan.",
      "Next step: a free account and a live preview of your own videos",
      "Your logo on a real video, free and without an account.",
      "Then it creates an account (free to create) and describes the clinic",
      "Nächster Schritt: ein kostenloses Konto und eine Live-Vorschau",
      "Ihr Logo in einem echten Video, kostenlos und ohne Konto.",
      "Siguiente paso: una cuenta, que no cuesta nada, y una vista previa",
      "Tu logo en un vídeo real, sin pagar y sin crear cuenta.",
      "Sonraki adımda ücretsiz bir hesap açar",
      "Logonuzu gerçek bir videoda ücretsiz ve hesap açmadan görürsünüz.",
      "la création d'un compte, sans frais, et un aperçu",
      "Votre logo sur une vraie vidéo, sans compte et sans rien payer.",
      "Następny krok: konto, którego założenie nic nie kosztuje",
      "Państwa logo na prawdziwym filmie, bez płacenia i bez zakładania konta.",
      "次のステップは、費用のかからないアカウント作成と",
      "実際の動画に医院のロゴを。料金も登録も不要です。",
      "الخطوة التالية: حساب لا يكلّف إنشاؤه شيئاً",
      "شعاركم على فيديو حقيقي، دون دفع ودون إنشاء حساب.",
    ]) {
      expect(offersIn(old), old).not.toEqual([]);
      expect(unreviewedIn(old), old).not.toEqual([]);
    }
  });

  it("an allowed context does not hide an unrelated free offer far from it", () => {
    const text = `Our free [“Is my post allowed?” checker](checker:) helps.${" Plain filler sentence.".repeat(10)} Get a gratis welcome video today.`;
    expect(unreviewedIn(text)).toHaveLength(1);
  });

  it.each(Object.keys(corpus()))("%s: no free offer of DentVideo's preview, account or sign-up", (k) => {
    expect(offersIn(corpus()[k])).toEqual([]);
  });

  it.each(Object.keys(corpus()))("%s: every other 'free' word is a reviewed, non-offer use", (k) => {
    expect(unreviewedIn(corpus()[k])).toEqual([]);
  });

  it("every allowed context is still in use (the list does not grow stale)", () => {
    const all = Object.values(corpus()).join("\n");
    const used = new Set<number>();
    for (const m of all.matchAll(FREE_WORD)) {
      const at = m.index ?? 0;
      const around = all.slice(Math.max(0, at - CONTEXT), at + m[0].length + CONTEXT);
      ALLOWED.forEach((a, i) => a.re.test(around) && used.add(i));
    }
    for (const [i, a] of ALLOWED.entries()) expect(used.has(i), a.why).toBe(true);
  });

  it.each(LOCALES)("the landing (%s) describes the preview as needing no sign-up, as the hero hint does", (l) => {
    const c = LANDING[l];
    expect(c.hero.ctaHint.length).toBeGreaterThan(0);
    expect(offersIn(JSON.stringify(c.before ?? {})), l).toEqual([]);
    expect(offersIn(c.teaser.note), l).toEqual([]);
  });
});
